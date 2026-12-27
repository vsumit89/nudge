"""Org-wide settings: notifications and budget."""

from fastapi import APIRouter

from app.auth.deps import Admin, Member
from app.db import Conn, fetch_all, fetch_one
from app.schemas import UpdateSettings

router = APIRouter(prefix="/v1/settings")


async def _read(conn, org_id) -> dict:
    org = await fetch_one(conn, "select * from orgs where id = %s", (org_id,))
    used = await fetch_all(
        conn,
        """
        select run.currency, sum(run.cost) as cost
        from runs run join requests r on r.id = run.request_id
        where r.org_id = %s and run.created_at >= date_trunc('month', now()) and run.currency is not null
        group by run.currency
        """,
        (org_id,),
    )
    return {
        "notifications": {
            "slackChannel": org["slack_channel"],
            "onPrReady": org["notify_pr_ready"],
            "onNeedsHuman": org["notify_needs_human"],
            "onEveryRun": org["notify_every_run"],
        },
        "budget": {
            "monthlyLimit": float(org["monthly_limit"]),
            "currency": org["budget_currency"],
            "usedThisMonth": {u["currency"]: round(float(u["cost"]), 2) for u in used},
            "pauseAtLimit": org["pause_at_limit"],
        },
        "defaultWorkerProvider": org["default_worker_provider"],
    }


@router.get("")
async def get_settings(member: Member, conn: Conn) -> dict:
    return await _read(conn, member.org_id)


@router.patch("")
async def update_settings(body: UpdateSettings, admin: Admin, conn: Conn) -> dict:
    if n := body.notifications:
        await conn.execute(
            """
            update orgs set slack_channel = %s, notify_pr_ready = %s, notify_needs_human = %s, notify_every_run = %s
            where id = %s
            """,
            (n.slack_channel.strip(), n.on_pr_ready, n.on_needs_human, n.on_every_run, admin.org_id),
        )
    if b := body.budget:
        await conn.execute(
            "update orgs set monthly_limit = %s, budget_currency = %s, pause_at_limit = %s where id = %s",
            (b.monthly_limit, b.currency, b.pause_at_limit, admin.org_id),
        )
    return await _read(conn, admin.org_id)
