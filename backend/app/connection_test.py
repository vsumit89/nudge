"""
A worker without an agent. It always makes the same change to the RavenMail demo,
whatever the note says, and opens a real pull request. That proves the extension,
the rules, the run and the code host work together before an agent is involved.
"""

import asyncio
import difflib
import re
import time
from collections.abc import AsyncIterator

from app import scope
from app.code_hosts import HOSTS
from app.harness import HarnessEvent, RunContext, WorkerError

PATH = "src/components/RestoreRequestsV2/RestoreRequestsColumns.tsx"
CHANGE = "Move Status left and Threats right in restore requests"
WAIT_SECONDS = 10  # before the change, so there is a run to watch or cancel; tests set it to 0

_COLUMN = re.compile(r"^    \{\r?\n(?:(?!    \},).*\n)*?    \},\r?\n", re.M)


def swap_columns(text: str) -> str:
    """Puts the Status column where Threats is, and the other way round. Unchanged if Status already comes first."""
    columns = {
        name: next((m for m in _COLUMN.finditer(text) if f"field: '{name}'" in m[0]), None)
        for name in ("threats", "status")
    }
    threats, status = columns["threats"], columns["status"]
    if not threats or not status:
        raise WorkerError(f"{PATH} no longer has the Threats and Status columns this test swaps.")
    if status.start() < threats.start():
        return text
    return text[: threats.start()] + status[0] + text[threats.end() : status.start()] + threats[0] + text[status.end() :]


def diff_file(path: str, before: str, after: str) -> dict:
    """DiffFile in api-types.ts."""
    old, new = before.splitlines(), after.splitlines()
    lines = []
    for group in difflib.SequenceMatcher(None, old, new, autojunk=False).get_grouped_opcodes(2):
        for tag, a1, a2, b1, b2 in group:
            if tag == "equal":
                lines += [{"kind": "context", "lineNumber": n + 1, "text": new[n]} for n in range(b1, b2)]
            else:
                lines += [{"kind": "removed", "lineNumber": n + 1, "text": old[n]} for n in range(a1, a2)]
                lines += [{"kind": "added", "lineNumber": n + 1, "text": new[n]} for n in range(b1, b2)]
    count = {kind: sum(line["kind"] == kind for line in lines) for kind in ("added", "removed")}
    return {"path": path, "additions": count["added"], "deletions": count["removed"], "lines": lines}


def as_code(text: str) -> str:
    """As inline code, so a note can't mention people or close issues on the code host."""
    return "`" + re.sub(r"\s+", " ", text.replace("`", "'")).strip() + "`"


def _pull_body(ctx: RunContext) -> str:
    notes = "\n".join(f"{i}. {as_code(n['text'])}" for i, n in enumerate(ctx.notes, 1))
    return (
        f"{CHANGE}.\n\nThis is a connection test from Nudge, for request {ctx.request_number}. The change is "
        "hard-coded: no AI read the notes below. Lint, types and visual checks were not run.\n\n"
        f"**Notes sent with it**\n\n{notes}\n"
    )


class ConnectionTestHarness:
    id = "connection-test"
    name = "Connection test"
    steps = (
        ("agents", "Read AGENTS.md"),
        ("files", "Open the file from GitHub"),
        ("edit", "Swap the columns"),
        ("checks", "Check it against your rules"),
        ("pr", "Open pull request"),
    )

    async def run(self, ctx: RunContext) -> AsyncIterator[HarnessEvent]:
        started = time.monotonic()

        def event(kind: str, label: str, step: str | None = None, **data) -> HarnessEvent:
            return HarnessEvent(kind, label, step, round(time.monotonic() - started), data)

        yield event("step_start", "Reading AGENTS.md", "agents")
        if ctx.code_host is None:
            raise WorkerError(f"{ctx.repo} isn't connected to GitHub yet. Connect it under Setup, then re-run.")
        host = HOSTS[ctx.code_host]
        count = len(ctx.agents_md.splitlines())
        found = f"Read AGENTS.md, {count} {'line' if count == 1 else 'lines'}" if count else "No AGENTS.md written yet"
        yield event("step_done", found, "agents")

        yield event("step_start", "Opening the file from GitHub", "files")
        if problem := scope.path_problem(PATH, ctx.rules):
            raise WorkerError(problem)
        base = await host.read_file(ctx.connection_id, ctx.repo, PATH, ref=ctx.default_branch)
        if base is None:
            raise WorkerError(f"The connection test only works on the RavenMail demo. {ctx.repo} has no {PATH}.")
        # An earlier run of this request may have started the branch, and people may have added to it.
        current = await host.read_file(ctx.connection_id, ctx.repo, PATH, ref=ctx.branch) or base
        yield event("step_done", "Opened RestoreRequestsColumns.tsx", "files")

        yield event("step_start", "Swapping the columns", "edit")
        for _ in range(WAIT_SECONDS):
            await asyncio.sleep(1)
            yield event("log", "Swapping the columns")  # keeps the timer moving, and notices a cancel
        changed = swap_columns(current)
        if changed == base:
            raise WorkerError(f"Status is already left of Threats on {ctx.default_branch}, so there's nothing to change.")
        diff = diff_file(PATH, base, changed)
        yield event("diff_ready", "Columns swapped", diffFiles=[diff])
        yield event("step_done", "Moved Status left and Threats right", "edit")

        yield event("step_start", "Checking it against your rules", "checks")
        problem = scope.size_problem([diff], ctx.rules["limits"])
        size = f"1 file, {diff['additions'] + diff['deletions']} lines, inside your rules"
        checks = [
            {"id": "scope", "label": "Paths and limits", "status": "failed" if problem else "passed", "detail": problem or size},
            {"id": "code", "label": "Lint, types, visual", "status": "skipped", "detail": "not run in a connection test"},
        ]
        yield event("check_result", problem or size, checks=checks)
        if problem:
            raise WorkerError(f"{problem} You can change it under Rules, then re-run.")
        yield event("step_done", "Inside your paths and limits", "checks")

        yield event("step_start", "Opening a pull request", "pr")
        where = {"branch": ctx.branch, "base": ctx.default_branch}
        if changed != current:
            await host.commit_file(ctx.connection_id, ctx.repo, **where, path=PATH, text=changed, message=CHANGE)
        pull = await host.open_pull(ctx.connection_id, ctx.repo, **where, title=CHANGE, body=_pull_body(ctx))
        yield event(
            "done",
            f"Opened pull request #{pull.number}",
            "pr",
            prNumber=pull.number,
            prUrl=pull.url,
            summary="Connection test: a hard-coded change, no AI used.",
        )
