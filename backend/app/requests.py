"""Requests (a batch of UI notes), the runs that work on them, live events and screenshots."""

import asyncio
import json
import re
import secrets
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Header, Request
from fastapi.responses import Response, StreamingResponse
from psycopg.types.json import Jsonb

from app import runner
from app.auth.deps import Member, OrgMember, Reviewer
from app.db import Conn, fetch_all, fetch_one, pool
from app.errors import ApiError
from app.repos import get_repo
from app.run_states import ACTIVE, InvalidRunTransition
from app.schemas import CreateRequest, CreateUpload, Followup

router = APIRouter(prefix="/v1")

MAX_UPLOAD_BYTES = 10_000_000


def _compact(d: dict) -> dict:
    """Optional fields in api-types.ts are absent, not null."""
    return {k: v for k, v in d.items() if v is not None}


def _note_json(n: dict) -> dict:
    return _compact(
        {
            "id": str(n["id"]),
            "position": n["position"],
            "kind": n["kind"],
            "text": n["text"],
            "source": n["source"],
            "tag": n["tag"],
            "component": n["component"],
            "payload": n["payload"],
            "createdAt": n["created_at"],
        }
    )


def _run_json(r: dict, events: list[dict]) -> dict:
    return _compact(
        {
            "id": r["id"],
            "requestId": r["request_id"],
            "status": r["status"],
            "attempt": r["number"],
            "provider": r["provider"],
            "model": r["model"],
            "steps": r["steps"],
            "diffFiles": r["diff_files"],
            "checks": r["checks"],
            "summary": r["summary"],
            "error": r["error"],
            "tokensIn": r["tokens_in"],
            "tokensOut": r["tokens_out"],
            "costUsd": float(r["cost_usd"]),
            "elapsedSec": r["elapsed_sec"],
            "triggeredBy": r["triggered_by_name"],
            "createdAt": r["created_at"],
            "startedAt": r["started_at"],
            "finishedAt": r["finished_at"],
            "events": events,
        }
    )


def _event_json(e: dict) -> dict:
    return {"id": e["id"], "runId": e["run_id"], "type": e["type"], "data": e["data"], "at": e["at"].isoformat()}


async def _requests_json(conn, rows: list[dict], *, with_events: bool = False) -> list[dict]:
    """RequestRecord in api-types.ts, with notes and runs loaded in one query each."""
    ids = [r["id"] for r in rows]
    notes = await fetch_all(conn, "select * from notes where request_id = any(%s) order by position", (ids,))
    runs = await fetch_all(conn, "select * from runs where request_id = any(%s) order by number", (ids,))
    events = []
    if with_events:
        run_ids = [r["id"] for r in runs]
        events = await fetch_all(conn, "select * from run_events where run_id = any(%s) order by id", (run_ids,))
    return [
        _compact(
            {
                "id": r["id"],
                "number": r["number"],
                "title": r["title"],
                "repoId": r["repo_name"],
                "createdBy": r["created_by_name"],
                "pageUrl": r["page_url"],
                "pagePath": r["page_path"],
                "buildSha": r["build_sha"],
                "viewport": r["viewport"],
                "screenshotKey": r["screenshot_key"],
                "annotatedScreenshotKey": r["annotated_screenshot_key"],
                "status": r["status"],
                "triage": r["triage"],
                "branch": r["branch"],
                "prNumber": r["pr_number"],
                "prUrl": r["pr_url"],
                "previewUrl": r["preview_url"],
                "mergedWithoutEdits": r["merged_without_edits"],
                "mergedBy": r["merged_by_name"],
                "filesSummary": r["files_summary"],
                "notes": [_note_json(n) for n in notes if n["request_id"] == r["id"]],
                "runs": [
                    _run_json(run, [_event_json(e) for e in events if e["run_id"] == run["id"]])
                    for run in runs
                    if run["request_id"] == r["id"]
                ],
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
        )
        for r in rows
    ]


SELECT_REQUEST = "select r.*, repo.name as repo_name from requests r join repos repo on repo.id = r.repo_id"


async def _get_request(conn, org_id, request_id: str, *, lock: bool = False) -> dict:
    """By id, or by number ('148')."""
    row = await fetch_one(
        conn,
        f"{SELECT_REQUEST} where r.org_id = %s and (r.id = %s or r.number::text = %s)"
        + (" for update of r" if lock else ""),
        (org_id, request_id, request_id),
    )
    if row is None:
        raise ApiError(404, "request_not_found", "Request not found.")
    return row


async def _get_run(conn, org_id, run_id: str) -> dict:
    row = await fetch_one(
        conn,
        "select run.* from runs run join requests r on r.id = run.request_id where run.id = %s and r.org_id = %s",
        (run_id, org_id),
    )
    if row is None:
        raise ApiError(404, "run_not_found", "Run not found.")
    return row


def _metrics(rows: list[dict], durations: list[int]) -> dict:
    merged = [r for r in rows if r["status"] == "merged"]
    clean = [r for r in merged if r["merged_without_edits"] is not False]
    durations = sorted(durations)
    return {
        "mergedWithoutEditsPct": round(100 * len(clean) / len(merged)) if merged else 0,
        "medianRunSec": durations[len(durations) // 2] if durations else 0,
        "openRequests": sum(r["status"] in (*ACTIVE, "pr_open") for r in rows),
        "sentToHuman": sum(r["status"] == "needs_human" for r in rows),
    }


@router.get("/requests")
async def list_requests(
    member: Member, conn: Conn, repo: str = "", filter: Literal["all", "needs_review", "mine"] = "all"
) -> dict:
    rows = await fetch_all(
        conn,
        f"{SELECT_REQUEST} where r.org_id = %s and (%s = '' or lower(repo.name) = lower(%s)) order by r.number desc",
        (member.org_id, repo, repo),
    )
    finished = await fetch_all(
        conn,
        "select elapsed_sec from runs where request_id = any(%s) and status = any(%s)",
        ([r["id"] for r in rows], ["pr_open", "merged", "closed"]),
    )
    shown = rows
    if filter == "needs_review":
        shown = [r for r in rows if r["status"] in ("pr_open", "needs_human")]
    elif filter == "mine":
        shown = [r for r in rows if r["created_by"] == member.user_id]
    return {
        "metrics": _metrics(rows, [r["elapsed_sec"] for r in finished]),
        "requests": await _requests_json(conn, shown),
    }


async def _add_run(conn, request_id: str, repo: dict, by: OrgMember) -> str:
    run_id = f"run_{secrets.token_hex(8)}"
    rules = repo["rules"]["triage"]
    await conn.execute(
        """
        insert into runs (id, request_id, number, status, provider, model, triggered_by_name)
        select %s, %s, coalesce(max(number), 0) + 1, 'queued', %s, %s, %s from runs where request_id = %s
        """,
        (run_id, request_id, rules["workerProvider"], rules["agentModel"], by.name, request_id),
    )
    return run_id


@router.post("/requests", status_code=202)
async def create_request(
    body: CreateRequest,
    member: Member,
    conn: Conn,
    idempotency_key: Annotated[str | None, Header(max_length=200)] = None,
) -> dict:
    repo = await get_repo(conn, member.org_id, body.repo)
    # Taking the number locks the org row, so a retried submit waits here and then finds the first one.
    org = await fetch_one(
        conn,
        "update orgs set next_request_number = next_request_number + 1 where id = %s returning next_request_number - 1 as n",
        (member.org_id,),
    )
    if idempotency_key:
        existing = await fetch_one(
            conn,
            """
            select r.id, r.number, run.id as run_id from requests r join runs run on run.request_id = r.id and run.number = 1
            where r.org_id = %s and r.idempotency_key = %s
            """,
            (member.org_id, idempotency_key),
        )
        if existing:
            await conn.rollback()  # give the number back
            return {"requestId": existing["id"], "runId": existing["run_id"], "requestNumber": existing["number"]}

    number = org["n"]
    request_id = f"req_{secrets.token_hex(8)}"
    page_path = urlsplit(body.page_url).path or "/"

    notes = []
    for note in body.notes:
        element = (note.elements_inside or [None])[0] if note.kind == "box" else note.element
        text = (note.text or "").strip()
        if not text:  # an edit made only with the token controls
            text = "Update " + ", ".join(f"{c.property}: {c.from_} → {c.to}" for c in note.changes)
        notes.append((note, element, text))

    title = notes[0][2]
    source = notes[0][1].source if notes[0][1] else ""
    slug = re.sub(r"[^a-z0-9]+", "-", page_path, flags=re.I).strip("-") or "ui-fix"
    await conn.execute(
        """
        insert into requests (id, org_id, repo_id, number, title, created_by, created_by_name, page_url, page_path,
                              build_sha, viewport, screenshot_key, annotated_screenshot_key, status, branch,
                              files_summary, idempotency_key)
        values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'queued', %s, %s, %s)
        """,
        (
            request_id, member.org_id, repo["id"], number,
            title if len(title) <= 58 else title[:55] + "…",
            member.user_id, member.name, body.page_url, page_path, body.build.sha,
            Jsonb(body.viewport.json_dict()), body.screenshot_key, body.annotated_screenshot_key,
            f"nudge/{number}-{slug}",
            source.split(":")[0].split("/")[-1] or f"{len(notes)} notes",
            idempotency_key,
        ),
    )
    for position, (note, element, text) in enumerate(notes, 1):
        await conn.execute(
            """
            insert into notes (request_id, position, kind, text, source, tag, component, payload)
            values (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                request_id, position, note.kind, text,
                element.source if element else None, element.tag if element else None,
                getattr(element, "component", None), Jsonb(note.json_dict()),
            ),
        )
    run_id = await _add_run(conn, request_id, repo, member)
    [request] = await _requests_json(conn, [await _get_request(conn, member.org_id, request_id)])
    await conn.commit()
    runner.start(run_id)
    return {"requestId": request_id, "runId": run_id, "requestNumber": number, "request": request}


@router.get("/requests/{request_id}")
async def read_request(request_id: str, member: Member, conn: Conn) -> dict:
    [request] = await _requests_json(conn, [await _get_request(conn, member.org_id, request_id)], with_events=True)
    return request


async def _new_run(conn, req: dict, member: OrgMember) -> dict:
    """Queue another run on the same branch. `req` must be locked."""
    if req["status"] in ("merged", "closed"):
        raise ApiError(409, "request_finished", "This request is already finished. Send a new one from the extension.")
    latest = await fetch_one(
        conn, "select * from runs where request_id = %s order by number desc limit 1", (req["id"],)
    )
    if latest["status"] == "queued" and latest["started_at"] is None:
        run_id = latest["id"]  # never picked up: start that one instead of queueing a second
    elif latest["status"] in ACTIVE:
        raise ApiError(409, "run_active", "A run is already in progress. Wait for it to finish.")
    else:
        repo = await get_repo(conn, member.org_id, req["repo_name"])
        run_id = await _add_run(conn, req["id"], repo, member)
        # A new run starts a new state machine; the request always mirrors its latest run.
        await conn.execute(
            "update requests set status = 'queued', triage = null, updated_at = now() where id = %s", (req["id"],)
        )
    await conn.commit()
    runner.start(run_id)
    return {"requestId": req["id"], "runId": run_id}


@router.post("/requests/{request_id}/rerun", status_code=202)
async def rerun(request_id: str, member: Member, conn: Conn) -> dict:
    return await _new_run(conn, await _get_request(conn, member.org_id, request_id, lock=True), member)


@router.post("/requests/{request_id}/followups", status_code=202)
async def add_followup(request_id: str, body: Followup, member: Member, conn: Conn) -> dict:
    req = await _get_request(conn, member.org_id, request_id, lock=True)
    await conn.execute(
        """
        insert into notes (request_id, position, kind, text, source, tag)
        select request_id, (select max(position) + 1 from notes where request_id = %s), 'followup', %s, source, tag
        from notes where request_id = %s order by position limit 1
        """,
        (req["id"], body.text, req["id"]),
    )
    return await _new_run(conn, req, member)  # raising here also undoes the note


@router.post("/requests/{request_id}/merge")
async def merge(request_id: str, member: Reviewer, conn: Conn) -> dict:
    req = await _get_request(conn, member.org_id, request_id, lock=True)
    run = await fetch_one(
        conn, "select * from runs where request_id = %s order by number desc limit 1 for update", (req["id"],)
    )
    try:
        await runner.set_status(conn, run, "merged", message=f"Merged by {member.name}")
    except InvalidRunTransition:
        raise ApiError(409, "not_mergeable", "Only a request with an open PR can be merged.") from None
    await conn.execute(
        "update requests set merged_without_edits = true, merged_by_name = %s where id = %s", (member.name, req["id"])
    )
    [request] = await _requests_json(conn, [await _get_request(conn, member.org_id, req["id"])], with_events=True)
    return request


@router.get("/runs/{run_id}")
async def read_run(run_id: str, member: Member, conn: Conn) -> dict:
    run = await _get_run(conn, member.org_id, run_id)
    request = await read_request(run["request_id"], member, conn)
    return {"run": next(r for r in request["runs"] if r["id"] == run_id), "request": request}


@router.post("/runs/{run_id}/cancel")
async def cancel_run(run_id: str, member: Member, conn: Conn) -> dict:
    await _get_run(conn, member.org_id, run_id)
    run = await runner.lock_run(conn, run_id)
    try:
        await runner.set_status(conn, run, "cancelled", message=f"Cancelled by {member.name}")
    except InvalidRunTransition:
        raise ApiError(409, "run_finished", "That run has already finished.") from None
    await runner.add_event(conn, run_id, "cancelled", {"message": f"Run cancelled by {member.name}"})
    await conn.commit()
    runner.stop(run_id)
    return {"status": "cancelled"}


@router.get("/runs/{run_id}/events")
async def run_events(
    run_id: str,
    request: Request,
    member: Member,
    conn: Conn,
    last_event_id: Annotated[int, Header()] = 0,
) -> StreamingResponse:
    """Server-sent events. Reconnecting browsers send Last-Event-ID, so nothing is missed or repeated."""
    await _get_run(conn, member.org_id, run_id)

    async def stream():
        last = last_event_id
        while not await request.is_disconnected():
            # Status first: if it's already final, the query after it sees every event.
            async with pool.connection() as c:
                run = await fetch_one(c, "select status from runs where id = %s", (run_id,))
                events = await fetch_all(
                    c, "select * from run_events where run_id = %s and id > %s order by id", (run_id, last)
                )
            for e in events:
                last = e["id"]
                yield f"id: {last}\nevent: {e['type']}\ndata: {json.dumps(_event_json(e))}\n\n"
            if run is None or run["status"] not in ACTIVE:
                return
            await asyncio.sleep(0.4)

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


# Screenshots. Same three-step shape as an S3 presigned upload, so storage can move there later.


@router.post("/uploads")
async def create_upload(body: CreateUpload, request: Request, member: Member, conn: Conn) -> dict:
    ext = "jpg" if body.content_type == "image/jpeg" else "png"
    key = f"shot_{secrets.token_urlsafe(16)}.{ext}"
    await conn.execute(
        "insert into uploads (key, org_id, content_type) values (%s, %s, %s)", (key, member.org_id, body.content_type)
    )
    return {"key": key, "url": f"{request.base_url}v1/uploads/{key}", "expiresInSec": 300}


@router.put("/uploads/{key}", status_code=204)
async def put_upload(key: str, request: Request, member: Member, conn: Conn) -> None:
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_UPLOAD_BYTES:
            raise ApiError(413, "too_large", "Screenshots must be under 10 MB.")
    result = await conn.execute(
        """
        update uploads set bytes = %s
        where key = %s and org_id = %s and bytes is null and created_at > now() - interval '5 minutes'
        """,
        (bytes(data), key, member.org_id),
    )
    if result.rowcount == 0:
        raise ApiError(404, "upload_not_found", "That upload link has expired.")


@router.get("/uploads/{key}")
async def get_upload(key: str, member: Member, conn: Conn) -> Response:
    row = await fetch_one(
        conn, "select * from uploads where key = %s and org_id = %s and bytes is not null", (key, member.org_id)
    )
    if row is None:
        raise ApiError(404, "upload_not_found", "Screenshot not found.")
    return Response(row["bytes"], media_type=row["content_type"], headers={"X-Content-Type-Options": "nosniff"})
