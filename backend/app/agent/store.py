"""Saves one run's chat, model calls and sandbox log as they happen."""

from collections.abc import Awaitable, Callable

from psycopg.types.json import Jsonb

from app.agent import models
from app.agent.models import Model, Usage
from app.db import fetch_all, fetch_one, pool

SYMBOL = {"USD": "$", "INR": "₹"}
OUTSIDE = "outside the chat"  # the finish reason of model calls the loop never told us about


def _clean(value):
    """Postgres refuses the null character in text and jsonb, and agents do read odd files."""
    if isinstance(value, str):
        return value.replace("\x00", "")
    if isinstance(value, dict):
        return {_clean(k): _clean(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_clean(v) for v in value]
    return value


async def add_message(conn, run_id: str, role: str, content: dict) -> int:
    row = await fetch_one(
        conn,
        """
        insert into run_messages (run_id, position, role, content)
        select %s, coalesce(max(position), 0) + 1, %s, %s from run_messages where run_id = %s returning position
        """,
        (run_id, role, Jsonb(_clean(content)), run_id),
    )
    return row["position"]


class Store:
    def __init__(self, run_id: str):
        self.run_id = run_id

    async def begin(self, base_sha: str) -> None:
        async with pool.connection() as conn:
            await conn.execute("update runs set base_sha = %s where id = %s", (base_sha, self.run_id))

    async def message(self, role: str, content: dict) -> int:
        async with pool.connection() as conn:
            return await add_message(conn, self.run_id, role, content)

    async def model_call(self, model: Model, usage: Usage, duration_ms: int | None, finish_reason: str | None) -> dict:
        """Saves the call, links the messages it wrote, and returns the run's totals so far."""
        price, cost = models.cost(model, usage)
        async with pool.connection() as conn:
            call = await fetch_one(
                conn,
                """
                insert into model_calls (run_id, model, tokens_in, tokens_cached, tokens_out, tokens_reasoning,
                                         price, cost, duration_ms, finish_reason)
                values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) returning id
                """,
                (
                    self.run_id, model.id, usage.tokens_in, usage.cached, usage.tokens_out, usage.reasoning,
                    Jsonb(price) if price else None, cost, duration_ms, finish_reason,
                ),
            )  # fmt: skip
            if finish_reason != OUTSIDE:
                await conn.execute(
                    """
                    update run_messages set model_call_id = %s
                    where run_id = %s and model_call_id is null and role in ('ai', 'tool_call')
                    """,
                    (call["id"], self.run_id),
                )
            total = await fetch_one(
                conn,
                """
                select sum(tokens_in) as tokens_in, sum(tokens_out) as tokens_out, count(*) as calls,
                       coalesce(sum(cost), 0) as cost, bool_and(cost is not null) as known,
                       max(price->>'currency') as currency
                from model_calls where run_id = %s
                """,
                (self.run_id,),
            )
            # Here as well as in the usage event: a run that fails or is cancelled still cost this much.
            await conn.execute(
                "update runs set tokens_in = %s, tokens_out = %s, cost = %s, currency = %s, cost_known = %s where id = %s",
                (
                    total["tokens_in"], total["tokens_out"], total["cost"], total["currency"], total["known"],
                    self.run_id,
                ),
            )
        return {
            "tokensIn": int(total["tokens_in"]),
            "tokensOut": int(total["tokens_out"]),
            "cost": float(total["cost"]),
            "currency": total["currency"],
            "costKnown": total["known"],
            "calls": total["calls"],
        }

    async def over_budget(self) -> str | None:
        """The org's monthly limit, if it's been reached and the org wants to stop there. Only counts its own currency."""
        async with pool.connection() as conn:
            row = await fetch_one(
                conn,
                """
                select org.monthly_limit as budget, org.budget_currency as currency, org.pause_at_limit as stops,
                       (select coalesce(sum(run.cost), 0) from runs run join requests req on req.id = run.request_id
                        where req.org_id = org.id and run.currency = org.budget_currency and run.created_at >= date_trunc('month', now())) as used
                from orgs org join requests r on r.org_id = org.id join runs on runs.request_id = r.id where runs.id = %s
                """,
                (self.run_id,),
            )
        return f"{SYMBOL[row['currency']]}{row['budget']:,.2f}" if row["stops"] and row["used"] >= row["budget"] else None

    async def sandbox(
        self,
        kind: str,
        detail: str,
        *,
        call_id: str | None = None,
        exit_code: int | None = None,
        output: str = "",
        truncated: bool = False,
        ms: int | None = None,
        open_ended: bool = False,
    ) -> Callable[..., Awaitable[None]] | None:
        """
        Adds a line to the sandbox log. With `open_ended` it's saved before the work starts, so a crash
        still leaves a trace, and returns a function to call with the result.
        """
        async with pool.connection() as conn:
            row = await fetch_one(
                conn,
                """
                insert into sandbox_events (run_id, position, kind, call_id, detail, exit_code, output, truncated, duration_ms)
                select %s, coalesce(max(position), 0) + 1, %s, %s, %s, %s, %s, %s, %s from sandbox_events where run_id = %s
                returning position
                """,
                (
                    self.run_id, kind, call_id, _clean(detail), exit_code, _clean(output), truncated,
                    None if open_ended else ms or 0, self.run_id,
                ),
            )  # fmt: skip
        if not open_ended:
            return None

        async def finish(*, exit_code: int, output: str, truncated: bool, ms: int) -> None:
            async with pool.connection() as conn:
                await conn.execute(
                    """
                    update sandbox_events set exit_code = %s, output = %s, truncated = %s, duration_ms = %s
                    where run_id = %s and position = %s
                    """,
                    (exit_code, _clean(output), truncated, ms, self.run_id, row["position"]),
                )

        return finish

    async def checkpoint(self, snapshot: bytes, loop_state: str | None) -> None:
        """The code and the loop's memory, together, so they always match. An answer already passed on is done with."""
        async with pool.connection() as conn:
            await conn.execute(
                """
                update runs set snapshot = %s, loop_state = coalesce(%s, loop_state),
                                question = case when question ? 'answer' then null else question end
                where id = %s
                """,
                (snapshot, loop_state, self.run_id),
            )

    async def picture(self, key: str) -> tuple[str, bytes] | None:
        async with pool.connection() as conn:
            row = await fetch_one(conn, "select key, bytes from uploads where key = %s and bytes is not null", (key,))
        return (row["key"], bytes(row["bytes"])) if row else None


async def messages_json(conn, run_id: str, after: int) -> dict:
    """GET /v1/runs/{id}/messages. Leaves out what only the loop understands."""
    messages = await fetch_all(
        conn, "select * from run_messages where run_id = %s and position > %s order by position", (run_id, after)
    )
    calls = await fetch_all(conn, "select * from model_calls where run_id = %s order by id", (run_id,))
    return {
        "messages": [
            {"position": m["position"], "role": m["role"], "modelCallId": m["model_call_id"], "at": m["at"], **m["content"]}
            for m in messages
        ],
        "modelCalls": [
            {
                "id": c["id"],
                "model": c["model"],
                "tokensIn": c["tokens_in"],
                "tokensCached": c["tokens_cached"],
                "tokensOut": c["tokens_out"],
                "tokensReasoning": c["tokens_reasoning"],
                "cost": None if c["cost"] is None else float(c["cost"]),
                "currency": c["price"] and c["price"]["currency"],
                "estimated": bool(c["price"] and c["price"]["estimated"]),
                "durationMs": c["duration_ms"],
                "finishReason": c["finish_reason"],
            }
            for c in calls
        ],
    }


async def sandbox_json(conn, run_id: str, after: int) -> dict:
    """GET /v1/runs/{id}/sandbox"""
    events = await fetch_all(
        conn, "select * from sandbox_events where run_id = %s and position > %s order by position", (run_id, after)
    )
    return {
        "events": [
            {
                "position": e["position"],
                "kind": e["kind"],
                "callId": e["call_id"],
                "detail": e["detail"],
                "exitCode": e["exit_code"],
                "output": e["output"],
                "truncated": e["truncated"],
                "durationMs": e["duration_ms"],
                "at": e["at"],
            }
            for e in events
        ]
    }


class Feed:
    """What one open page has been sent of a run's chat or sandbox log."""

    def __init__(self, lines: str, load: Callable[..., Awaitable[dict]]):
        self.lines, self.load = lines, load
        self.run_id, self.after = "", 0

    async def read(self, conn, run_id: str) -> dict | None:
        """The lines after the last finished one, or None if there aren't any."""
        if run_id != self.run_id:
            self.run_id, self.after = run_id, 0
            found = await self.load(conn, run_id, 0)  # even if it's empty, so the page can say so
        else:
            found = await self.load(conn, run_id, self.after)
            if not found[self.lines]:
                return None
        for line in found[self.lines]:
            if not _is_final(line):
                break  # it's read again next time, with everything after it
            self.after = line["position"]
        return {"runId": run_id} | found


def _is_final(line: dict) -> bool:
    if "role" in line:  # what the model wrote gets its cost once the call ends
        return line["role"] in ("user", "tool_result") or line["modelCallId"] is not None
    return line["durationMs"] is not None
