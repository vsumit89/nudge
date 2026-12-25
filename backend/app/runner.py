"""
Runs a harness and saves what it reports.

Each event is one short transaction that locks the run row and checks it is
still active, so a cancel (or a second process) always wins cleanly: the next
event finds the run finished and the worker stops.
"""

import asyncio
import logging

from psycopg.types.json import Jsonb

from app.db import fetch_all, fetch_one, pool
from app.harness import HarnessEvent, RunContext, harness_for
from app.run_states import ACTIVE, transition_run

log = logging.getLogger("nudge.runner")

_tasks: dict[str, asyncio.Task] = {}

WAITING_STEPS = [
    ("sandbox", "Sandbox ready from warm image"),
    ("agents", "Read AGENTS.md and design tokens"),
    ("files", "Opened files from the source map"),
    ("edit", "Edited files"),
    ("checks", "Lint and typecheck passed"),
    ("visual", "Screenshot and compare with your notes"),
    ("pr", "Open pull request"),
]


async def add_event(conn, run_id: str, type_: str, data: dict) -> None:
    await conn.execute(
        "insert into run_events (run_id, type, data) values (%s, %s, %s)", (run_id, type_, Jsonb(data))
    )


async def set_status(conn, run: dict, to: str, **data) -> None:
    """The only place a run's status changes. `run` must be a locked row."""
    run["status"] = transition_run(run["status"], to)
    finished = to not in ACTIVE
    await conn.execute(
        "update runs set status = %s, finished_at = case when %s then coalesce(finished_at, now()) end where id = %s",
        (to, finished, run["id"]),
    )
    await conn.execute("update requests set status = %s, updated_at = now() where id = %s", (to, run["request_id"]))
    await add_event(conn, run["id"], "status", {"status": to, "elapsedSec": run["elapsed_sec"], **data})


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


async def fail_interrupted_runs() -> None:
    """Runs that were mid-flight when the server stopped have no worker any more."""
    async with pool.connection() as conn:
        rows = await fetch_all(
            conn,
            "select * from runs where status = any(%s) and started_at is not null for update",
            (list(ACTIVE),),
        )
        for run in rows:
            await _fail(conn, run, "The server restarted during this run. Re-run it to try again.")


async def _fail(conn, run: dict, message: str) -> None:
    await conn.execute("update runs set error = %s where id = %s", (message, run["id"]))
    await set_status(conn, run, "failed", message=message)
    await add_event(conn, run["id"], "error", {"message": message})


async def _begin(run_id: str) -> tuple[str, RunContext] | None:
    async with pool.connection() as conn:
        run = await lock_run(conn, run_id)
        if run is None or run["status"] != "queued":
            return None
        steps = [{"key": k, "label": label, "status": "waiting"} for k, label in WAITING_STEPS]
        await conn.execute("update runs set started_at = now(), steps = %s where id = %s", (Jsonb(steps), run_id))
        await set_status(conn, run, "triaging", message="Request picked up for triage")
        req = await fetch_one(
            conn,
            """
            select r.*, repo.name as repo_name, (repo.rules->'limits'->>'maxFiles')::int as max_files
            from requests r join repos repo on repo.id = r.repo_id where r.id = %s
            """,
            (run["request_id"],),
        )
        notes = await fetch_all(conn, "select * from notes where request_id = %s order by position", (req["id"],))
    ctx = RunContext(
        repo=req["repo_name"],
        request_number=req["number"],
        branch=req["branch"] or "",
        pr_number=req["pr_number"],
        notes=notes,
        max_files=req["max_files"],
        model=run["model"],
    )
    return run["provider"], ctx


async def _work(run_id: str) -> None:
    try:
        begun = await _begin(run_id)
        if begun is None:
            return
        provider, ctx = begun
        async for event in harness_for(provider).run(ctx):
            if not await _apply(run_id, event):
                return
    except Exception as e:
        log.exception("run %s failed", run_id)
        async with pool.connection() as conn:
            run = await lock_run(conn, run_id)
            if run and run["status"] in ACTIVE:
                await _fail(conn, run, str(e) or "Run failed")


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
            run["cost_usd"] = ev.data["costUsd"]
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
                (ev.data["prNumber"], ev.data["prUrl"], ev.data["previewUrl"], run["request_id"]),
            )

        await conn.execute(
            """
            update runs set steps = %s, diff_files = %s, checks = %s, summary = %s, elapsed_sec = %s,
                            tokens_in = %s, tokens_out = %s, cost_usd = %s
            where id = %s
            """,
            (
                Jsonb(run["steps"]), Jsonb(run["diff_files"]), Jsonb(run["checks"]), run["summary"],
                run["elapsed_sec"], run["tokens_in"], run["tokens_out"], run["cost_usd"], run_id,
            ),
        )
        if next_status:
            await set_status(conn, run, next_status, message=ev.label)
        await add_event(conn, run_id, ev.kind, data)
        return True
