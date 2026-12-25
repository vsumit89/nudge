"""
Sign-in endpoints. The whole flow, step by step:

  (The browser reaches these through the dashboard's /api proxy, so the cookies
  belong to the dashboard's origin.)

  GET /v1/auth/google/start?next=/somewhere
      make fresh state/nonce/verifier, keep them in a short-lived cookie,
      redirect the browser to Google
  ... user picks an account at Google ...
  GET /v1/auth/google/callback?code=...&state=...
      check state, exchange code for identity, upsert user, create session,
      set the session cookie, redirect back into the dashboard
  POST /v1/auth/logout
      delete the session

Failures redirect to /login?error=<code>; the dashboard's LoginPage shows a message per code.
"""

import json
from urllib.parse import quote

from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse, Response

from app.auth import google, sessions
from app.config import settings
from app.db import Conn

router = APIRouter(prefix="/v1/auth")

FLOW_COOKIE = "nudge_oauth"  # holds the per-attempt secrets for ~10 minutes
FLOW_TTL_SECONDS = 600


def safe_next(next_path: str | None) -> str:
    """Only allow paths on our own site. Stops ?next=https://evil.com (open redirect)."""
    if not next_path or not next_path.startswith("/") or next_path.startswith("//") or "\\" in next_path:
        return "/"
    return next_path


def _to_dashboard(path: str) -> RedirectResponse:
    return RedirectResponse(f"{settings.dashboard_url}{path}", status_code=302)


def _fail(code: str) -> RedirectResponse:
    response = _to_dashboard(f"/login?error={quote(code)}")
    response.delete_cookie(FLOW_COOKIE, path="/")
    return response


@router.get("/google/start")
async def google_start(next: str | None = None):
    flow = google.FlowSecrets.new()
    response = RedirectResponse(google.authorize_url(flow), status_code=302)
    # The secrets are random, HttpOnly and short-lived, so storing them plainly
    # is fine: an attacker can't read them and can't guess them.
    response.set_cookie(
        FLOW_COOKIE,
        json.dumps({"state": flow.state, "nonce": flow.nonce, "verifier": flow.verifier, "next": safe_next(next)}),
        max_age=FLOW_TTL_SECONDS,
        path="/",
        httponly=True,
        samesite="lax",  # must be lax, not strict: Google's redirect back is a cross-site navigation
        secure=settings.cookie_secure,
    )
    return response


@router.get("/google/callback")
async def google_callback(
    request: Request,
    conn: Conn,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
):
    if error:  # e.g. the user pressed Cancel at Google: error=access_denied
        return _fail("cancelled")

    try:
        saved = json.loads(request.cookies.get(FLOW_COOKIE, ""))
        flow = google.FlowSecrets(saved["state"], saved["nonce"], saved["verifier"])
    except (ValueError, KeyError):
        return _fail("state")  # no cookie: expired, or a callback this browser didn't start

    if not code or state != flow.state:
        return _fail("state")

    try:
        identity = await google.exchange_code(code, flow)
    except google.GoogleAuthError:
        return _fail("failed")

    if not identity.email_verified:
        return _fail("unverified")

    # Insert on first sign-in; on later ones refresh email/name in case they changed at Google.
    user = await (
        await conn.execute(
            """
            insert into users (google_sub, email, name, avatar_url)
            values (%s, %s, %s, %s)
            on conflict (google_sub) do update
              set email = excluded.email, name = excluded.name,
                  avatar_url = excluded.avatar_url, updated_at = now()
            returning id
            """,
            (identity.sub, identity.email.lower(), identity.name, identity.picture),
        )
    ).fetchone()

    # If this browser already had a session, end it: a sign-in always gets a fresh token.
    if old := request.cookies.get(sessions.COOKIE_NAME):
        await sessions.delete_session(conn, old)

    token = await sessions.create_session(conn, user["id"], request.headers.get("user-agent"))

    response = _to_dashboard(saved.get("next", "/"))
    sessions.set_cookie(response, token)
    response.delete_cookie(FLOW_COOKIE, path="/")
    return response


@router.post("/logout", status_code=204)
async def logout(request: Request, conn: Conn):
    if token := request.cookies.get(sessions.COOKIE_NAME):
        await sessions.delete_session(conn, token)
    response = Response(status_code=204)
    sessions.clear_cookie(response)
    return response
