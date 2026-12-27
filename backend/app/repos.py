"""Repos: connect, setup steps, rules and design tokens."""

import logging
import re
import secrets
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter
from psycopg.types.json import Jsonb

from app.auth.deps import Admin, Member
from app.code_hosts import HOSTS, CodeHostError
from app.db import Conn, fetch_all, fetch_one
from app.errors import ApiError
from app.schemas import CreateRepo, RepoConnection, SaveTokens, SourceCheck, UpdateRules, UpdateSetup, UploadTokens
from app.tokens import TokenParseError, group_tokens, parse_tokens

log = logging.getLogger("nudge.repos")
router = APIRouter(prefix="/v1/repos")

AGENTS_MD_CHARS = 100_000  # as in UpdateRules

# Not on npm yet, so it installs from the file `npm run pack:source` makes on this computer.
SOURCE_PLUGIN = Path(__file__).resolve().parents[2] / "packages/source/nudge-source-0.1.0.tgz"


def to_json(row: dict) -> dict:
    """RepoRecord in api-types.ts. `status` and the found/installed flags follow from the setup steps."""
    labels = row["source_labels"]
    seen = {"source_plugin": bool(labels and labels["found"]), "agents_md": bool(row["agents_md"].strip())}
    steps = [s | {"done": seen.get(s["id"], s["done"])} for s in row["setup_steps"]]
    done = {s["id"] for s in steps if s["done"]}
    status = "ready" if len(done) == len(steps) else "setting_up" if done else "not_set_up"
    repo = {
        "id": row["name"],
        "urlPatterns": row["url_patterns"],
        "defaultBranch": row["default_branch"],
        "codeHost": row["code_host"],
        "sourceLabels": labels,
        "agentsMd": row["agents_md"],
        "status": status,
        "setupSteps": steps,
        "rules": row["rules"],
        "tokens": group_tokens(row["tokens"]),
    }
    if row["tokens_source"]:
        repo["tokensSource"] = row["tokens_source"]
    return repo


async def get_repo(conn, org_id, name: str, *, lock: bool = False) -> dict:
    row = await fetch_one(
        conn,
        "select * from repos where org_id = %s and lower(name) = lower(%s)" + (" for update" if lock else ""),
        (org_id, name),
    )
    if row is None:
        raise ApiError(404, "repo_not_found", "Repo not found.")
    return row


def _setup_steps(staging_url: str) -> list[dict]:
    return [
        {
            "id": "github_app",
            "title": "Install the GitHub App",
            "description": "Lets Nudge read the repo, push branches and open PRs.",
            "done": False,
        },
        {
            "id": "agents_md",
            "title": "Add AGENTS.md",
            "description": "Your conventions, commands and design tokens.",
            "done": False,
        },
        {
            "id": "source_plugin",
            "title": "Add the Vite plugin",
            "description": "Labels each element with its file and line. On in dev. For staging, build with NUDGE=1. Production builds stay clean.",
            "done": False,
            "codeSnippet": (
                f'npm i -D "{SOURCE_PLUGIN}"\n\n'
                "// vite.config.ts\n"
                "import nudge from '@nudge/source/vite'\n"
                "plugins: [nudge(), react()]"
            ),
        },
        {
            "id": "staging_url",
            "title": "Set its address",
            "description": "Changes made on pages here go to this repo.",
            "done": True,
            "value": staging_url,
        },
    ]


def _default_rules(provider: str) -> dict:
    return {
        "allowedPaths": ["src/components/**", "src/styles/**"],
        "blockedPaths": ["package.json", ".github/**", ".env*"],
        "limits": {"maxFiles": 5, "maxLines": 80, "maxTries": 3, "maxMinutes": 10},
        "checks": [
            {"id": "lint", "label": "Lint", "command": "npm run lint", "enabled": True},
            {"id": "typecheck", "label": "Typecheck", "command": "tsc --noEmit", "enabled": True},
            {"id": "visual_match", "label": "Visual check against the notes", "enabled": True},
            {"id": "visual_regression", "label": "Fail if other parts of the page change", "enabled": True},
        ],
        "triage": {
            "guidance": "Spacing, alignment, colour, type size, copy changes and swapping one existing component for another.",
            "triageModel": "Claude Haiku",
            "agentModel": "Claude Sonnet",
            "workerProvider": provider,
        },
    }


@router.get("")
async def list_repos(member: Member, conn: Conn) -> dict:
    rows = await fetch_all(conn, "select * from repos where org_id = %s order by created_at, name", (member.org_id,))
    return {"repos": [to_json(r) for r in rows]}


ADDRESS = re.compile(r"[\w*-]+(\.[\w*-]+)*(:(\d+|\*))?(/\S*)?", re.I)


def clean_address(typed: str) -> str:
    """'https://staging.acme.app/' -> 'staging.acme.app'. Refuses what couldn't match any page, or would match them all."""
    address = re.sub(r"^https?://", "", typed.strip(), flags=re.I).rstrip("/")
    host = address.split("/")[0]
    if not ADDRESS.fullmatch(address) or not re.search(r"\w", host.split(":")[0]):
        raise ApiError(422, "bad_address", "Enter where it runs, like staging.acme.app or localhost:3000.")
    return address


async def _check_free(conn, org_id, address: str, repo_name: str) -> None:
    """Two repos on one address would leave us guessing which one to change."""

    def same(pattern: str) -> str:
        return re.sub(r"^https?://", "", pattern, flags=re.I).rstrip("/*").lower()

    rows = await fetch_all(conn, "select name, url_patterns from repos where org_id = %s", (org_id,))
    for row in rows:
        if row["name"].lower() != repo_name.lower() and same(address) in map(same, row["url_patterns"]):
            raise ApiError(
                409, "address_taken", f"{address} already belongs to {row['name']}. Add a path to tell them apart, like {address}/admin."
            )


def _match_length(pattern: str, url: str) -> int:
    """How much of the pattern matched, or 0. The longest match wins, so /admin can be its own repo."""
    clean = re.sub(r"^https?://", "", pattern.strip(), flags=re.I)
    if "*" in clean:
        found = re.fullmatch(re.escape(clean).replace(r"\*", ".*"), url, re.I | re.S)
    else:  # "localhost:3000" means every page there
        found = clean and re.match(re.escape(clean.rstrip("/")) + r"(?=[/?#]|$)", url, re.I)
    return len(clean.replace("*", "")) if found else 0


@router.get("/resolve")
async def resolve_repo(url: str, member: Member, conn: Conn) -> dict:
    """Which repo serves this page? The extension asks on every page it opens on."""
    page = re.sub(r"^https?://", "", url.strip(), flags=re.I)
    rows = await fetch_all(conn, "select * from repos where org_id = %s order by created_at, name", (member.org_id,))
    length, row = max(
        ((max((_match_length(p, page) for p in r["url_patterns"]), default=0), r) for r in rows),
        key=lambda match: match[0],
        default=(0, None),
    )
    repo = to_json(row) if length else None
    return {
        "matched": repo is not None,
        "repo": repo,
        "ready": repo is not None and repo["status"] == "ready",
        "missingSteps": [s["title"] for s in repo["setupSteps"] if not s["done"]] if repo else [],
    }


async def _granted_repo(conn, user_id, connection: RepoConnection, name: str) -> dict:
    """The repo from this person's own list. Never trust the ids the browser sends."""
    row = await fetch_one(
        conn,
        "select repos from code_host_access where user_id = %s and host = %s and connection_id = %s",
        (user_id, connection.host, connection.connection_id),
    )
    found = next((r for r in (row["repos"] if row else []) if r["name"].lower() == name.lower()), None)
    if found is None:
        raise ApiError(404, "no_access", f"Nudge can't reach {name}. Refresh the list and try again.")
    return found


async def _set_address(conn, row: dict, address: str) -> None:
    """Replaces the address in the setup step, and keeps any others."""
    step = next(s for s in row["setup_steps"] if s["id"] == "staging_url")
    row["url_patterns"] = [address, *(p for p in row["url_patterns"] if p not in (address, step.get("value")))]
    if step.get("value") != address:
        row["source_labels"] = None  # seen at the old address
    step |= {"done": True, "value": address}
    await conn.execute(
        "update repos set setup_steps = %s, url_patterns = %s, source_labels = %s where id = %s",
        (Jsonb(row["setup_steps"]), row["url_patterns"], row["source_labels"] and Jsonb(row["source_labels"]), row["id"]),
    )


async def _agents_md_file(host: str, connection_id: str, repo: str) -> str | None:
    text = await HOSTS[host].read_file(connection_id, repo, "AGENTS.md")
    return text and text.replace("\r\n", "\n").replace("\0", "")[:AGENTS_MD_CHARS]


async def _link(conn, row: dict, connection: RepoConnection, default_branch: str) -> None:
    """Records the connection, and starts from the repo's own AGENTS.md unless one was written here."""
    if not row["agents_md"].strip():
        try:
            row["agents_md"] = await _agents_md_file(connection.host, connection.connection_id, row["name"]) or ""
        except CodeHostError as e:
            log.warning("reading AGENTS.md from %s failed: %s", row["name"], e)  # not worth blocking on
    for step in row["setup_steps"]:
        step["done"] = step["done"] or step["id"] == "github_app"
    await conn.execute(
        """
        update repos set code_host = %s, connection_id = %s, default_branch = %s, setup_steps = %s, agents_md = %s
        where id = %s
        """,
        (
            connection.host, connection.connection_id, default_branch,
            Jsonb(row["setup_steps"]), row["agents_md"], row["id"],
        ),
    )


@router.post("", status_code=201)
async def create_repo(body: CreateRepo, admin: Admin, conn: Conn) -> dict:
    granted = await _granted_repo(conn, admin.user_id, body.connection, body.id) if body.connection else None
    name = granted["name"] if granted else body.id
    org = await fetch_one(conn, "select default_worker_provider from orgs where id = %s", (admin.org_id,))
    url = clean_address(body.staging_url)
    await _check_free(conn, admin.org_id, url, name)
    created = await fetch_one(
        conn,
        """
        insert into repos (org_id, name, url_patterns, default_branch, setup_steps, rules)
        values (%s, %s, %s, %s, %s, %s) on conflict do nothing returning id
        """,
        (
            admin.org_id,
            name,
            [url],
            body.default_branch,
            Jsonb(_setup_steps(url)),
            Jsonb(_default_rules(org["default_worker_provider"])),
        ),
    )
    row = await get_repo(conn, admin.org_id, name, lock=True)
    # A repo that was typed in by hand can still be connected for real later.
    if created is None and (not granted or row["code_host"]):
        raise ApiError(409, "repo_exists", f"Repository {name} is already connected.")
    if created is None:
        await _set_address(conn, row, url)
    if granted:
        await _link(conn, row, body.connection, granted["defaultBranch"])
    return to_json(await get_repo(conn, admin.org_id, name))


@router.get("/{owner}/{name}")
async def read_repo(owner: str, name: str, member: Member, conn: Conn) -> dict:
    return to_json(await get_repo(conn, member.org_id, f"{owner}/{name}"))


@router.get("/{owner}/{name}/tokens")
async def read_tokens(owner: str, name: str, member: Member, conn: Conn) -> dict:
    row = await get_repo(conn, member.org_id, f"{owner}/{name}")
    return {"tokens": group_tokens(row["tokens"]), "source": row["tokens_source"]}


@router.put("/{owner}/{name}/tokens")
async def save_tokens(owner: str, name: str, body: SaveTokens, admin: Admin, conn: Conn) -> dict:
    row = await get_repo(conn, admin.org_id, f"{owner}/{name}", lock=True)
    old = row["tokens_source"] or {}
    if body.base_id != old.get("tokenSetId"):
        raise ApiError(409, "tokens_changed", "Someone else just changed these tokens. Reload the page and try again.")
    return await _store_tokens(
        conn, row, [t.json_dict() for t in body.tokens],
        kind=body.kind or old.get("kind", "css"), file_name=body.file_name or old.get("fileName", "Added in Nudge"),
    )


async def _store_tokens(conn, row: dict, raw: list[dict], *, kind: str, file_name: str) -> dict:
    tokens = group_tokens(raw)
    source = {
        "kind": kind,
        "fileName": file_name,
        "uploadedAt": datetime.now(UTC).isoformat(),
        "tokenSetId": f"tok_{secrets.token_hex(8)}",
    }
    await conn.execute(
        "update repos set tokens = %s, tokens_source = %s where id = %s", (Jsonb(tokens), Jsonb(source), row["id"])
    )
    return {"tokens": tokens, "source": source, "count": len(tokens)}


@router.post("/{owner}/{name}/tokens")
async def upload_tokens(owner: str, name: str, body: UploadTokens, admin: Admin, conn: Conn) -> dict:
    row = await get_repo(conn, admin.org_id, f"{owner}/{name}", lock=True)
    try:
        tokens = parse_tokens(body.content, body.kind)
    except TokenParseError as e:
        raise ApiError(400, "bad_tokens", str(e)) from None
    return await _store_tokens(conn, row, tokens, kind=body.kind, file_name=body.file_name)


@router.post("/{owner}/{name}/source-check", status_code=204)
async def record_source_check(owner: str, name: str, body: SourceCheck, member: Member, conn: Conn) -> None:
    """The extension tells us whether the page it's on has source labels."""
    row = await get_repo(conn, member.org_id, f"{owner}/{name}", lock=True)
    page = re.sub(r"^https?://", "", body.page_url, flags=re.I)
    if not any(_match_length(p, page) for p in row["url_patterns"]):
        raise ApiError(409, "other_page", f"That page doesn't belong to {row['name']}.")
    seen = {"found": body.found, "page": re.split(r"[?#]", page)[0], "checkedAt": datetime.now(UTC).isoformat()}
    await conn.execute("update repos set source_labels = %s where id = %s", (Jsonb(seen), row["id"]))


@router.patch("/{owner}/{name}/rules")
async def update_rules(owner: str, name: str, body: UpdateRules, admin: Admin, conn: Conn) -> dict:
    row = await get_repo(conn, admin.org_id, f"{owner}/{name}", lock=True)
    row["rules"] = {**row["rules"], **body.rules_json()}
    if body.agents_md is not None:
        if body.agents_md_before != row["agents_md"]:
            raise ApiError(409, "agents_md_changed", "Someone else just changed AGENTS.md. Copy your text, then reload the page.")
        row["agents_md"] = body.agents_md
    await conn.execute(
        "update repos set rules = %s, agents_md = %s where id = %s", (Jsonb(row["rules"]), row["agents_md"], row["id"])
    )
    return to_json(row)


@router.get("/{owner}/{name}/agents-md-file")
async def read_agents_md_file(owner: str, name: str, admin: Admin, conn: Conn) -> dict:
    """The AGENTS.md that's in the repo itself, to start from. Null if it has none."""
    row = await get_repo(conn, admin.org_id, f"{owner}/{name}")
    if row["code_host"] is None:
        raise ApiError(409, "not_connected", f"Connect {row['name']} to GitHub first, under Setup.")
    try:
        return {"text": await _agents_md_file(row["code_host"], row["connection_id"], row["name"])}
    except CodeHostError as e:
        log.warning("reading AGENTS.md from %s failed: %s", row["name"], e)
        raise ApiError(502, "host_failed", "GitHub didn't answer as expected. Please try again.") from None


@router.patch("/{owner}/{name}/setup")
async def update_setup(owner: str, name: str, body: UpdateSetup, admin: Admin, conn: Conn) -> dict:
    row = await get_repo(conn, admin.org_id, f"{owner}/{name}", lock=True)
    if body.step_id == "staging_url":
        address = clean_address(body.value or "")  # can be changed, but not removed
        await _check_free(conn, admin.org_id, address, row["name"])
        await _set_address(conn, row, address)
        return to_json(row)
    step = next(s for s in row["setup_steps"] if s["id"] == body.step_id)
    step["done"] = body.done
    await conn.execute("update repos set setup_steps = %s where id = %s", (Jsonb(row["setup_steps"]), row["id"]))
    return to_json(row)
