"""
Connecting a code host. The browser goes:

  GET /v1/github/start?next=/repos?connect=1
      -> the host's "authorize" page, then our callback
  GET /v1/github/callback?code=...&state=...
      -> save what this person can push to, back to `next` with ?connected=<result>
      -> or, if Nudge isn't installed anywhere yet, on to the host's page for
         choosing repos, which returns to this same callback

Results: ok, requested (an owner has to approve), cancelled, state, failed.
"""

import json
import logging
import secrets
from typing import Annotated
from urllib.parse import parse_qsl, urlencode, urlsplit

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from psycopg.types.json import Jsonb

from app.auth.deps import Admin, CurrentUser
from app.auth.routes import safe_next
from app.code_hosts import HOSTS, CodeHost, CodeHostError
from app.config import settings
from app.db import Conn, fetch_all
from app.errors import ApiError

log = logging.getLogger("nudge.connect")
router = APIRouter(prefix="/v1")

FLOW_COOKIE = "nudge_connect"
FLOW_TTL_SECONDS = 3600  # choosing repos can take a while


def _host(host: str) -> CodeHost:
    if host not in HOSTS:
        raise ApiError(404, "not_found", "Not found.")
    return HOSTS[host]


Host = Annotated[CodeHost, Depends(_host)]


def _leave(host: CodeHost, next_path: str, *, install: bool) -> RedirectResponse:
    state = secrets.token_urlsafe(32)
    response = RedirectResponse(host.install_url(state) if install else host.authorize_url(state), status_code=302)
    response.set_cookie(
        FLOW_COOKIE,
        json.dumps({"host": host.id, "state": state, "next": next_path, "installing": install}),
        max_age=FLOW_TTL_SECONDS,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return response


def _finish(next_path: str, result: str) -> RedirectResponse:
    url = urlsplit(next_path)
    query = urlencode({**dict(parse_qsl(url.query)), "connected": result})
    response = RedirectResponse(f"{settings.dashboard_url}{url.path}?{query}", status_code=302)
    response.delete_cookie(FLOW_COOKIE, path="/")
    return response


@router.get("/code-hosts")
async def list_hosts(admin: Admin, conn: Conn) -> dict:
    """Each host, with the repos this person can connect and which of them the org already has."""
    rows = await fetch_all(
        conn, "select * from code_host_access where user_id = %s order by host, account", (admin.user_id,)
    )
    linked = await fetch_all(
        conn, "select code_host, lower(name) as name from repos where org_id = %s and code_host is not null", (admin.org_id,)
    )
    taken = {(r["code_host"], r["name"]) for r in linked}
    return {
        "hosts": [
            {
                "id": host.id,
                "name": host.name,
                "configured": host.configured,
                "accounts": [
                    {
                        "connectionId": row["connection_id"],
                        "account": row["account"],
                        "repos": [{**r, "connected": (host.id, r["name"].lower()) in taken} for r in row["repos"]],
                    }
                    for row in rows
                    if row["host"] == host.id
                ],
            }
            for host in HOSTS.values()
        ]
    }


@router.get("/{host}/start")
async def start(host: Host, admin: Admin, next: str | None = None, install: bool = False):
    if not host.configured:
        raise ApiError(503, "host_not_configured", f"{host.name} isn't set up on this server yet.")
    return _leave(host, safe_next(next), install=install)


@router.get("/{host}/callback")
async def callback(host: Host, request: Request, user: CurrentUser, conn: Conn):
    query = request.query_params
    try:
        saved = json.loads(request.cookies.get(FLOW_COOKIE, ""))
        next_path, state = safe_next(saved["next"]), saved["state"]
    except (ValueError, KeyError):
        # E.g. they installed the app from GitHub's own pages. Connecting again finds it.
        return _finish("/repos?connect=1", "state")
    if saved.get("host") != host.id or not secrets.compare_digest(query.get("state", "").encode(), state.encode()):
        return _finish(next_path, "state")
    if result := host.early_result(query):
        return _finish(next_path, result)

    try:
        access = await host.read_access(query["code"])
    except CodeHostError as e:
        log.warning("connecting %s failed: %s", host.id, e)
        return _finish(next_path, "failed")

    # Replace, so access they lost on the host disappears here too.
    await conn.execute("delete from code_host_access where user_id = %s and host = %s", (user["id"], host.id))
    for a in access:
        await conn.execute(
            "insert into code_host_access (user_id, host, connection_id, account, repos) values (%s, %s, %s, %s, %s)",
            (user["id"], host.id, a.connection_id, a.account, Jsonb([r.to_json() for r in a.repos])),
        )
    if not access and not saved.get("installing"):
        return _leave(host, next_path, install=True)
    return _finish(next_path, "ok" if access else "cancelled")
