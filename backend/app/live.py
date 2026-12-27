"""Keeps open pages up to date with server-sent events: only what changed, checked every few seconds."""

import asyncio
import time
from collections.abc import AsyncIterator, Awaitable, Callable

from fastapi.responses import StreamingResponse
from pydantic_core import to_json

EVERY = 5  # seconds
# Then the browser reconnects by itself and its session is checked again, so someone who was removed stops getting updates.
LONGEST = 600


def message(event: str, data, id: int | None = None) -> str:
    """to_json is what FastAPI answers with too, so times look the same everywhere."""
    head = "" if id is None else f"id: {id}\n"
    return f"{head}event: {event}\ndata: {to_json(data).decode()}\n\n"


def stream(read: Callable[[], Awaitable[tuple[list[str], bool]]]) -> StreamingResponse:
    """`read` returns the messages to send now, and whether there can be more later."""

    async def send() -> AsyncIterator[str]:
        ends = time.monotonic() + LONGEST
        sent: dict[str, str] = {}  # the last message of each kind: the same one isn't sent twice
        while time.monotonic() < ends:
            messages, more = await read()
            for text in messages:
                kind = text.split("\n", 1)[0]
                if sent.get(kind) != text:
                    sent[kind] = text
                    yield text
            if not more:
                return
            yield ": still here\n\n"  # so nothing in between closes a quiet connection
            await asyncio.sleep(EVERY)

    headers = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    return StreamingResponse(send(), media_type="text/event-stream", headers=headers)
