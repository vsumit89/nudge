"""
Guards for endpoints. Declare one as a parameter and FastAPI runs it first:

    CurrentUser  signed in (401 otherwise)
    Member       signed in, with an org selected
    Reviewer     a Reviewer or Admin of that org (403 otherwise)
    Admin        an Admin of that org

Everything below Member must filter its queries by member.org_id.
"""

from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Depends, Request

from app.auth.sessions import COOKIE_NAME, user_for_token
from app.db import Conn, fetch_one
from app.errors import ApiError


async def current_user(request: Request, conn: Conn) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    user = await user_for_token(conn, token) if token else None
    if user is None:
        raise ApiError(401, "not_signed_in", "Please sign in to Nudge.")
    return user


CurrentUser = Annotated[dict, Depends(current_user)]


APPROVERS = ("Reviewer", "Admin")  # who may start a run, and merge


@dataclass(frozen=True)
class OrgMember:
    org_id: UUID
    user_id: UUID
    name: str
    role: str

    @property
    def can_approve(self) -> bool:
        return self.role in APPROVERS


async def active_membership(conn, user: dict) -> dict | None:
    """The org this session selected, or else the first one the user joined."""
    return await fetch_one(
        conn,
        """
        select org_id, role from memberships where user_id = %s
        order by (org_id = %s) desc nulls last, created_at limit 1
        """,
        (user["id"], user["active_org_id"]),
    )


async def current_member(user: CurrentUser, conn: Conn) -> OrgMember:
    row = await active_membership(conn, user)
    if row is None:
        raise ApiError(403, "no_org", "Create or join an organization first.")
    return OrgMember(row["org_id"], user["id"], user["name"] or user["email"], row["role"])


Member = Annotated[OrgMember, Depends(current_member)]


def _require(*roles: str):
    async def check(member: Member) -> OrgMember:
        if member.role not in roles:
            raise ApiError(403, "forbidden", f"Only {' or '.join(roles)} members can do that.")
        return member

    return Depends(check)


Reviewer = Annotated[OrgMember, _require(*APPROVERS)]
Admin = Annotated[OrgMember, _require("Admin")]
