"""
Sessions: the browser holds a random token in an HttpOnly cookie; we store only
its SHA-256 hash. Signing out deletes the row, which ends the session at once.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Response
from psycopg import AsyncConnection

from app.config import settings
from app.db import fetch_one

COOKIE_NAME = "nudge_session"
LIFETIME = timedelta(days=30)


def _hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


async def create_session(conn: AsyncConnection, user_id, user_agent: str | None) -> str:
    """Returns the raw token for the cookie. It's never stored."""
    token = secrets.token_urlsafe(32)
    await conn.execute(
        "insert into sessions (user_id, token_hash, expires_at, user_agent) values (%s, %s, %s, %s)",
        (user_id, _hash(token), datetime.now(UTC) + LIFETIME, (user_agent or "")[:300]),
    )
    return token


async def user_for_token(conn: AsyncConnection, token: str) -> dict | None:
    row = await fetch_one(
        conn,
        """
        select u.id, u.email, u.name, u.avatar_url, s.id as session_id, s.active_org_id, s.last_seen_at
        from sessions s join users u on u.id = s.user_id
        where s.token_hash = %s and s.expires_at > now()
        """,
        (_hash(token),),
    )
    # Record activity, but at most every 5 minutes.
    if row and datetime.now(UTC) - row["last_seen_at"] > timedelta(minutes=5):
        await conn.execute("update sessions set last_seen_at = now() where id = %s", (row["session_id"],))
    return row


async def set_active_org(conn: AsyncConnection, session_id, org_id) -> None:
    await conn.execute("update sessions set active_org_id = %s where id = %s", (org_id, session_id))


async def delete_session(conn: AsyncConnection, token: str) -> None:
    await conn.execute("delete from sessions where token_hash = %s", (_hash(token),))


def set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=int(LIFETIME.total_seconds()),
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


def clear_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=settings.cookie_secure)
