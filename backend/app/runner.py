"""
Runs a harness and saves what it reports.

Each event is one short transaction that locks the run row and checks it is
still active, so a cancel (or a second process) always wins cleanly: the next
event finds the run finished and the worker stops.
"""

import asyncio
import logging
from contextlib import aclosing
from datetime import UTC, datetime

from psycopg.types.json import Jsonb

from app.agent import sandbox
from app.code_hosts import CodeHostError
from app.db import fetch_all, fetch_one, pool
from app.harness import AgentHarness, HarnessEvent, RunContext, WorkerError
from app.run_states import ACTIVE, UNAPPROVED, WAITING, transition_run
from app.workers import harness_for

log = logging.getLogger("nudge.runner")

MINUTE = 60  # seconds; tests make it shorter
MAX_RESUMES = 5  # a run that keeps being there when the server dies may be the reason

_tasks: dict[str, asyncio.Task] = {}


async def add_event(conn, run_id: str, type_: str, data: dict) -> None:
    await conn.execute(
        "insert into run_events (run_id, type, data) values (%s, %s, %s)", (run_id, type_, Jsonb(data))
    )


async def set_status(conn, run: dict, to: str, **data) -> None:
    """The only place a run's status changes. `run` must be a locked row."""
    run["status"] = transition_run(run["status"], to)
    finished = to not in (*ACTIVE, WAITING, UNAPPROVED)
    if finished:  # whatever was going on when it stopped didn't finish
        run["steps"] = [s | {"status": "failed"} if s["status"] == "active" else s for s in run["steps"]]
    await conn.execute(
        """
        update runs set status = %s, steps = %s, finished_at = case when %s then coalesce(finished_at, now()) end
        where id = %s
        """,
        (to, Jsonb(run["steps"]), finished, run["id"]),
    )
    await conn.execute("update requests set status = %s, updated_at = now() where id = %s", (to, run["request_id"]))
    await add_event(conn, run["id"], "status", {"status": to, "elapsedSec": run["elapsed_sec"], **data})


async def count_time(conn, run: dict) -> None:
    """Adds the time since the worker last reported, for a run that's stopped from outside."""
    if run["started_at"] is None or run["status"] not in ACTIVE:
        return
    row = await fetch_one(
        conn,
        """
        update runs set elapsed_sec = elapsed_sec + coalesce(
            (select extract(epoch from now() - max(at)) from run_events where run_id = runs.id), 0)
        where id = %s returning elapsed_sec
        """,
        (run["id"],),
    )
    run["elapsed_sec"] = row["elapsed_sec"]


async def lock_run(conn, run_id: str) -> dict | None:
    return await fetch_one(conn, "select * from runs where id = %s for update", (run_id,))


def start(run_id: str) -> None:
    """Call only after the run is committed: the worker reads it on its own connection."""
    task = asyncio.create_task(_work(run_id))
    _tasks[run_id] = task
    task.add_done_callback(lambda _: _tasks.pop(run_id, None))


def stop(run_id: str) -> None:
    if task := _tasks.get(run_id):
        task.cancel()


async def shutdown() -> None:
    tasks = list(_tasks.values())
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)


async def recover() -> None:
    """Runs that were mid-flight when the server stopped have no worker any more. Carry on with those that can."""
    await sandbox.clean_up()
    carry_on = []
    async with pool.connection() as conn:
        rows = await fetch_all(
            conn,
            "select * from runs where status = any(%s) and started_at is not null for update",
            (list(ACTIVE),),
        )
        for run in rows:
            if harness_for(run["provider"]).resumable and run["resumes"] < MAX_RESUMES:
                await conn.execute("update runs set resumes = resumes + 1 where id = %s", (run["id"],))
                carry_on.append(run["id"])
            else:
                await _fail(conn, run, "The server restarted during this run. Re-run it to try again.")
    for run_id in carry_on:
        start(run_id)


async def _fail(conn, run: dict, message: str) -> None:
    await conn.execute("update runs set error = %s where id = %s", (message, run["id"]))
    await set_status(conn, run, "failed", message=message)
    await add_event(conn, run["id"], "error", {"message": message})


async def _begin(run_id: str) -> tuple[AgentHarness, RunContext] | None:
    async with pool.connection() as conn:
        run = await lock_run(conn, run_id)
        if run is None or run["status"] not in ACTIVE:
            return None
        harness = harness_for(run["provider"])
        if run["status"] == "queued":
            run["steps"] = [{"key": k, "label": label, "status": "waiting"} for k, label in harness.steps]
            await conn.execute("update runs set started_at = now() where id = %s", (run_id,))
            await set_status(conn, run, "triaging", message="Request picked up for triage")
        elif not harness.resumable:
            return None
        req = await fetch_one(
            conn,
            """
            select r.*, repo.name as repo_name, repo.rules, repo.agents_md, repo.code_host, repo.connection_id,
                   repo.default_branch, repo.tokens
            from requests r join repos repo on repo.id = r.repo_id where r.id = %s
            """,
            (run["request_id"],),
        )
        notes = await fetch_all(conn, "select * from notes where request_id = %s order by position", (req["id"],))
        before = await fetch_one(
            conn,
            """
            select summary from runs where request_id = %s and number < %s and status = 'pr_open' and provider = %s
            order by number desc limit 1
            """,
            (req["id"], run["number"], run["provider"]),
        )
    ctx = RunContext(
        repo=req["repo_name"],
        request_number=req["number"],
        branch=req["branch"] or "",
        pr_number=req["pr_number"],
        notes=notes,
        model=run["model"],
        rules=req["rules"],
        agents_md=req["agents_md"],
        code_host=req["code_host"],
        connection_id=req["connection_id"],
        default_branch=req["default_branch"],
        run_id=run_id,
        page_path=req["page_path"],
        screenshot_key=req["annotated_screenshot_key"] or req["screenshot_key"],
        tokens=req["tokens"],
        previous_summary=before and before["summary"],
        elapsed_sec=run["elapsed_sec"],
        base_sha=run["base_sha"],
        snapshot=run["snapshot"],
        loop_state=run["loop_state"],
        question=run["question"],
    )
    return harness, ctx


async def _work(run_id: str) -> None:
    limit = None
    try:
        begun = await _begin(run_id)
        if begun is None:
            return
        harness, ctx = begun
        minutes = ctx.rules["limits"]["maxMinutes"]
        left = minutes and max(1, minutes * MINUTE - ctx.elapsed_sec)  # time spent waiting for people doesn't count
        # aclosing: when we stop early, the worker cleans up now, not whenever Python gets to it.
        async with asyncio.timeout(left) as limit, aclosing(harness.run(ctx)) as events:
            async for event in events:
                if not await _apply(run_id, event):
                    return
    except (WorkerError, CodeHostError) as e:
        log.warning("run %s stopped: %s", run_id, e)
        await _stop_with(run_id, str(e))
    except Exception as e:
        if limit and limit.expired():
            await _stop_with(run_id, f"Stopped at the time limit of {minutes} min. You can change it under Rules.")
            return
        log.exception("run %s failed", run_id)
        await _stop_with(run_id, str(e) or "Run failed")


async def _stop_with(run_id: str, message: str) -> None:
    async with pool.connection() as conn:
        run = await lock_run(conn, run_id)
        if run and run["status"] in ACTIVE:
            await count_time(conn, run)
            await _fail(conn, run, message)


def _set_step(steps: list[dict], key: str, label: str, status: str, elapsed: int) -> None:
    step = next((s for s in steps if s["key"] == key), None)
    if step is None:
        step = {"key": key}
        steps.append(step)
    step |= {"label": label, "status": status, "elapsedSec": elapsed}


async def _apply(run_id: str, ev: HarnessEvent) -> bool:
    """Saves one event. False means the run is over and the worker should stop."""
    async with pool.connection() as conn:
        run = await lock_run(conn, run_id)
        if run is None or run["status"] not in ACTIVE:
            return False
        if ev.elapsed_sec is not None:
            run["elapsed_sec"] = ev.elapsed_sec
        data: dict = {"message": ev.label, "elapsedSec": run["elapsed_sec"]}
        next_status = None

        if ev.kind in ("step_start", "step_done"):
            if ev.kind == "step_start" and ev.step_key == "files" and run["status"] == "triaging":
                next_status = "running"
            elif ev.kind == "step_start" and ev.step_key == "checks" and run["status"] == "running":
                next_status = "checking"
            elif ev.kind == "step_start" and ev.step_key == "edit" and run["status"] == "checking":
                next_status = "running"
            state = "active" if ev.kind == "step_start" else "done"
            _set_step(run["steps"], ev.step_key, ev.label, state, run["elapsed_sec"])
            data |= {"stepKey": ev.step_key, "steps": run["steps"]}
        elif ev.kind == "diff_ready":
            run["diff_files"] = data["diffFiles"] = ev.data["diffFiles"]
        elif ev.kind == "check_result":
            new = {c["id"]: c for c in ev.data["checks"]}
            run["checks"] = data["checks"] = [c for c in run["checks"] if c["id"] not in new] + list(new.values())
        elif ev.kind == "usage":
            run["tokens_in"], run["tokens_out"] = ev.data["tokensIn"], ev.data["tokensOut"]
            run["cost"], run["currency"] = ev.data["cost"], ev.data["currency"]
            run["cost_known"] = ev.data.get("costKnown", True)
            data |= {k: ev.data[k] for k in ("tokensIn", "tokensOut", "cost", "currency")}
        elif ev.kind == "question":
            next_status = WAITING
            question = {"id": ev.data["id"], "text": ev.data["text"], "options": ev.data["options"]}
            data["question"] = question
            _set_step(run["steps"], "edit", ev.label, "active", run["elapsed_sec"])
            asked = question | {"askedAt": datetime.now(UTC).isoformat()}
            await conn.execute("update runs set question = %s where id = %s", (Jsonb(asked), run_id))
        elif ev.kind == "message":
            data["position"] = ev.data["position"]
        elif ev.kind == "needs_human":
            next_status = "needs_human"
            run["summary"] = ev.label
            _set_step(run["steps"], "triage", ev.label, "failed", run["elapsed_sec"])
            data["triage"] = ev.data["triage"]
            await conn.execute(
                "update requests set triage = %s where id = %s", (Jsonb(ev.data["triage"]), run["request_id"])
            )
        elif ev.kind == "done":
            next_status = "pr_open"
            run["summary"] = ev.data["summary"]
            _set_step(run["steps"], "pr", ev.label, "done", run["elapsed_sec"])
            data |= {**ev.data, "steps": run["steps"], "diffFiles": run["diff_files"], "checks": run["checks"]}
            await conn.execute(
                "update requests set pr_number = %s, pr_url = %s, preview_url = %s where id = %s",
                (ev.data["prNumber"], ev.data["prUrl"], ev.data.get("previewUrl"), run["request_id"]),
            )

        await conn.execute(
            """
            update runs set steps = %s, diff_files = %s, checks = %s, summary = %s, elapsed_sec = %s,
                            tokens_in = %s, tokens_out = %s, cost = %s, currency = %s, cost_known = %s
            where id = %s
            """,
            (
                Jsonb(run["steps"]), Jsonb(run["diff_files"]), Jsonb(run["checks"]), run["summary"],
                run["elapsed_sec"], run["tokens_in"], run["tokens_out"], run["cost"], run["currency"],
                run["cost_known"], run_id,
            ),
        )
        if next_status:
            await set_status(conn, run, next_status, message=ev.label)
        await add_event(conn, run_id, ev.kind, data)
        return True
