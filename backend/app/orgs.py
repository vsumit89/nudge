"""Who am I, organizations, members and invites."""

from uuid import UUID

from fastapi import APIRouter

from app.auth.deps import Admin, CurrentUser, Member, active_membership
from app.auth.sessions import set_active_org
from app.db import Conn, fetch_all, fetch_one
from app.errors import ApiError
from app.schemas import CreateInvite, CreateOrg, UpdateMember

router = APIRouter(prefix="/v1")


@router.get("/me")
async def me(user: CurrentUser, conn: Conn) -> dict:
    orgs = await fetch_all(
        conn,
        """
        select o.id, o.name, m.role
        from memberships m join orgs o on o.id = m.org_id
        where m.user_id = %s order by m.created_at
        """,
        (user["id"],),
    )
    invites = await fetch_all(
        conn,
        """
        select i.id, o.name as "orgName", i.role, coalesce(nullif(u.name, ''), u.email) as "invitedBy"
        from invites i join orgs o on o.id = i.org_id left join users u on u.id = i.invited_by
        where i.email = %s order by i.created_at
        """,
        (user["email"],),
    )
    active = await active_membership(conn, user)
    return {
        "user": {"id": user["id"], "email": user["email"], "name": user["name"], "avatarUrl": user["avatar_url"]},
        "org": next((o for o in orgs if active and o["id"] == active["org_id"]), None),
        "orgs": orgs,
        "invites": invites,
    }


@router.post("/orgs", status_code=201)
async def create_org(body: CreateOrg, user: CurrentUser, conn: Conn) -> dict:
    """The creator becomes its Admin, and it becomes the active org."""
    org = await fetch_one(
        conn, "insert into orgs (name, created_by) values (%s, %s) returning id, name", (body.name, user["id"])
    )
    await conn.execute(
        "insert into memberships (org_id, user_id, role) values (%s, %s, 'Admin')", (org["id"], user["id"])
    )
    await set_active_org(conn, user["session_id"], org["id"])
    return org


@router.post("/orgs/{org_id}/activate", status_code=204)
async def activate_org(org_id: UUID, user: CurrentUser, conn: Conn) -> None:
    # "Doesn't exist" and "not yours" look the same, so outsiders learn nothing.
    if not await fetch_one(
        conn, "select 1 from memberships where org_id = %s and user_id = %s", (org_id, user["id"])
    ):
        raise ApiError(404, "org_not_found", "Organization not found.")
    await set_active_org(conn, user["session_id"], org_id)


@router.post("/invites/{invite_id}/accept", status_code=204)
async def accept_invite(invite_id: UUID, user: CurrentUser, conn: Conn) -> None:
    # Matching on email is safe: Google verified it before we created the account.
    invite = await fetch_one(
        conn,
        "delete from invites where id = %s and email = %s returning org_id, role",
        (invite_id, user["email"]),
    )
    if invite is None:
        raise ApiError(404, "invite_not_found", "That invite is no longer valid.")
    await conn.execute(
        "insert into memberships (org_id, user_id, role) values (%s, %s, %s) on conflict do nothing",
        (invite["org_id"], user["id"], invite["role"]),
    )
    await set_active_org(conn, user["session_id"], invite["org_id"])


@router.get("/members")
async def list_members(member: Member, conn: Conn) -> dict:
    members = await fetch_all(
        conn,
        """
        select u.id, coalesce(nullif(u.name, ''), u.email) as name, u.email, u.avatar_url as "avatarUrl", m.role,
               (select count(*) from requests r where r.org_id = m.org_id and r.created_by = u.id) as "requestsCount"
        from memberships m join users u on u.id = m.user_id
        where m.org_id = %s order by m.created_at
        """,
        (member.org_id,),
    )
    invites = await fetch_all(
        conn,
        'select id, email, role, created_at as "createdAt" from invites where org_id = %s order by created_at',
        (member.org_id,),
    )
    return {"members": members, "invites": invites}


@router.post("/members/invites", status_code=201)
async def invite_member(body: CreateInvite, admin: Admin, conn: Conn) -> dict:
    """Records the invite. It shows up when that person signs in with this address; no email is sent yet."""
    if await fetch_one(
        conn,
        "select 1 from memberships m join users u on u.id = m.user_id where m.org_id = %s and u.email = %s",
        (admin.org_id, body.email),
    ):
        raise ApiError(409, "already_member", f"{body.email} is already a member.")
    return await fetch_one(
        conn,
        """
        insert into invites (org_id, email, role, invited_by) values (%s, %s, %s, %s)
        on conflict (org_id, email) do update set role = excluded.role, invited_by = excluded.invited_by
        returning id, email, role, created_at as "createdAt"
        """,
        (admin.org_id, body.email, body.role, admin.user_id),
    )


@router.delete("/members/invites/{invite_id}", status_code=204)
async def cancel_invite(invite_id: UUID, admin: Admin, conn: Conn) -> None:
    await conn.execute("delete from invites where id = %s and org_id = %s", (invite_id, admin.org_id))


async def _check_admin_remains(conn, org_id: UUID, user_id: UUID) -> None:
    # Locking the org makes two admins demoting each other take turns.
    await conn.execute("select 1 from orgs where id = %s for update", (org_id,))
    if not await fetch_one(
        conn,
        "select 1 from memberships where org_id = %s and role = 'Admin' and user_id <> %s limit 1",
        (org_id, user_id),
    ):
        raise ApiError(409, "last_admin", "An organization needs at least one Admin.")


@router.patch("/members/{user_id}", status_code=204)
async def update_member(user_id: UUID, body: UpdateMember, admin: Admin, conn: Conn) -> None:
    if body.role != "Admin":
        await _check_admin_remains(conn, admin.org_id, user_id)
    result = await conn.execute(
        "update memberships set role = %s where org_id = %s and user_id = %s", (body.role, admin.org_id, user_id)
    )
    if result.rowcount == 0:
        raise ApiError(404, "member_not_found", "Member not found.")


@router.delete("/members/{user_id}", status_code=204)
async def remove_member(user_id: UUID, admin: Admin, conn: Conn) -> None:
    await _check_admin_remains(conn, admin.org_id, user_id)
    await conn.execute("delete from memberships where org_id = %s and user_id = %s", (admin.org_id, user_id))
