"""
The Nudge agent: a real fix, from notes to pull request.

    download the code -> sandbox -> [ agent loop ] -> enforce the rules -> lint and types -> pull request
                                         ^                                      |
                                         └────────── what failed ───────────────┘

The part in brackets can be swapped (see loop.py). Everything else is the same whichever loop runs.
A run can stop at any point and carry on in a new sandbox: the code changes and the loop's memory are
saved together, and it always starts again from the same commit.
"""

import asyncio
import time
from collections.abc import AsyncIterator
from contextlib import aclosing

from app.agent import changes, context, models
from app.agent.changes import Change
from app.agent.loop import AgentLoop, Finished, Message, ModelCall, Question, SandboxAction
from app.agent.models import Model, Usage
from app.agent.opencode import OpenCode
from app.agent.sandbox import Sandbox, clip
from app.agent.store import OUTSIDE, Store
from app.code_hosts import HOSTS
from app.config import settings
from app.connection_test import as_code, diff_file
from app.harness import HarnessEvent, RunContext, WorkerError
from app.scope import size_problem

LOOPS: dict[str, type[AgentLoop]] = {"opencode": OpenCode}
LOOP = "opencode"

MAX_MODEL_CALLS = 100
MAX_TRIES = 3  # when the repo's Rules set no limit
CHECK_SECONDS = 300
SAVE_EVERY = 20  # seconds between saves while it works
SHOW_AGENT = 8_000  # characters of a failed check it gets to see

_slots = asyncio.Semaphore(settings.max_sandboxes)


def size_line(count: int, files: int) -> str:
    return f"{files} {'file' if files == 1 else 'files'}, {count} lines, inside your rules"


class NudgeAgent:
    id = "custom"
    name = "Nudge agent"
    resumable = True
    steps = (
        ("sandbox", "Prepare a sandbox"),
        ("files", "Read the code around your notes"),
        ("edit", "Make the change"),
        ("checks", "Run your checks"),
        ("pr", "Open pull request"),
    )

    async def run(self, ctx: RunContext) -> AsyncIterator[HarnessEvent]:
        started = time.monotonic()

        def event(kind: str, label: str, step: str | None = None, **data) -> HarnessEvent:
            return HarnessEvent(kind, label, step, ctx.elapsed_sec + round(time.monotonic() - started), data)

        store = Store(ctx.run_id)
        model = models.get(ctx.model)
        if ctx.code_host is None:
            raise WorkerError(f"{ctx.repo} isn't connected to GitHub yet. Connect it under Setup, then re-run.")
        host = HOSTS[ctx.code_host]

        yield event("step_start", "Waiting for a free sandbox" if _slots.locked() else "Preparing a sandbox", "sandbox")
        async with _slots:
            sha = ctx.base_sha or await self._start_commit(ctx, host)
            await store.begin(sha)
            code = await host.download(ctx.connection_id, ctx.repo, sha)
            async with Sandbox(ctx.run_id, f"{ctx.code_host}/{ctx.repo}", model, store.sandbox) as box:
                await box.load(code)
                del code
                yield event("step_start", "Installing the repo's packages", "sandbox")
                installed = await box.install()
                await box.go_offline()
                await changes.restore(box, ctx.snapshot)
                yield event("step_done", "Sandbox ready", "sandbox")

                yield event("step_start", "Reading the code around your notes", "files")
                loop = LOOPS[LOOP]()
                await loop.prepare(box, model, ctx.rules, ctx.loop_state)
                prompt, images = await self._prompt(box, ctx, store, installed)
                yield event("step_done", "Read the code around your notes", "files")
                yield event("step_start", "Making the change", "edit")

                tries, max_tries = 0, ctx.rules["limits"]["maxTries"] or MAX_TRIES
                already_failing: dict[str, bool] = {}
                counted = [Usage(0, 0, 0, 0)]  # what's been paid for so far in this sandbox
                while True:
                    text = ""
                    saved_at = time.monotonic()
                    # aclosing: the calls are counted while the sandbox is still there, also when we stop for a question.
                    counting = self._counted(loop.run(prompt, images), box, store, model, counted)
                    async with aclosing(counting) as events:
                        async for out in events:
                            match out:
                                case Message(role, content):
                                    position = await store.message(role, content)
                                    yield event("message", _headline(out), position=position)
                                case SandboxAction():
                                    await store.sandbox(
                                        out.kind, out.detail, call_id=out.call_id, exit_code=out.exit_code,
                                        output=out.output, truncated=out.truncated, ms=out.duration_ms,
                                    )  # fmt: skip
                                    yield event("sandbox", out.detail[:200])
                                case ModelCall():
                                    total = await store.model_call(model, out.usage, out.duration_ms, out.finish_reason)
                                    yield event("usage", "Model replied", **total)
                                    if total["calls"] >= MAX_MODEL_CALLS:
                                        raise WorkerError(f"Stopped after {MAX_MODEL_CALLS} model calls without finishing.")
                                    await self._check_budget(store)
                                    if time.monotonic() - saved_at > SAVE_EVERY:
                                        await store.checkpoint(await changes.snapshot(box), await loop.save())
                                        saved_at = time.monotonic()
                                case Question():
                                    await changes.enforce(box, ctx.rules)
                                    await store.checkpoint(await changes.snapshot(box), await loop.save())
                                    yield event("question", "Waiting for an answer", id=out.id, text=out.text, options=out.options)
                                    return
                                case Finished():
                                    text = out.text

                    images = []
                    undone = await changes.enforce(box, ctx.rules)
                    await store.checkpoint(await changes.snapshot(box), await loop.save())
                    changed = await changes.collect(box, ctx.rules)
                    diff = [diff_file(c.path, c.before or "", c.after or "") for c in changed]
                    yield event("diff_ready", f"{len(diff)} files changed", diffFiles=diff)

                    problem = _problem(undone, changed, diff, ctx.rules)
                    if problem is None and not changed:
                        # It looked and decided there's nothing to do. A person should hear why, and can say more.
                        said = text.strip() or "It didn't say why."
                        yield event(
                            "question", "Waiting for an answer", id=f"nothing-{tries}",
                            text=f"I didn't change anything.\n\n{said}\n\nWhat should I do?", options=[],
                        )  # fmt: skip
                        return
                    if problem is None:
                        yield event("step_done", "Made the change", "edit")
                        yield event("step_start", "Running your checks", "checks")
                        results, problem = await self._run_checks(box, ctx, changed, diff, already_failing)
                        yield event("check_result", problem and "A check failed" or "Checks passed", checks=results)
                    if problem is None:
                        yield event("step_done", "Your checks are done", "checks")
                        break
                    tries += 1
                    if tries >= max_tries:
                        raise WorkerError(f"It couldn't get this right in {max_tries} tries. {problem.splitlines()[0]}")
                    prompt = f"{problem}\n\nFix this, then finish with the title and summary again, for the whole change."
                    await store.message("user", {"text": prompt, "auto": True})
                    yield event("step_start", "Fixing what the checks found", "edit")

                yield event("step_start", "Opening a pull request", "pr")
                title, summary = split_title(text, ctx)
                files = [(c.path, c.mode, None if c.mode == changes.GONE else c.after) for c in changed]
                where = {"branch": ctx.branch, "message": title}
                await host.commit_files(ctx.connection_id, ctx.repo, **where, parent=sha, files=files)
                pull = await host.open_pull(
                    ctx.connection_id, ctx.repo, branch=ctx.branch, base=ctx.default_branch,
                    title=title, body=pull_body(ctx, summary, results),
                )  # fmt: skip
                yield event(
                    "done", f"Opened pull request #{pull.number}", "pr",
                    prNumber=pull.number, prUrl=pull.url, summary=summary or title,
                )  # fmt: skip

    async def _start_commit(self, ctx: RunContext, host) -> str:
        """The request's own branch if an earlier run made one, otherwise the default branch."""
        for branch in (ctx.branch, ctx.default_branch):
            if sha := await host.head(ctx.connection_id, ctx.repo, branch):
                return sha
        raise WorkerError(f"{ctx.repo} has no {ctx.default_branch} branch. Check its default branch, then re-run.")

    async def _prompt(self, box, ctx: RunContext, store: Store, installed: bool) -> tuple[str, list]:
        """What to say first: the request, the answer to a question, or just "carry on"."""
        answered = ctx.question if ctx.question and "answer" in ctx.question else None
        if ctx.loop_state and answered:  # the answer is already in the saved chat, from the API
            text = (
                f"You asked: {answered['text']}\n\nThe answer from a person: {answered['answer']}\n\n"
                "The question tool said it was cancelled only because you were paused. Use this answer and carry on."
            )
            return text, []
        if ctx.loop_state:
            text = "You were interrupted and are now in a new sandbox, with your changes so far. Check them, then carry on."
            await store.message("user", {"text": text, "auto": True})
            return text, []
        await self._check_budget(store)
        text = await context.first_prompt(box, ctx, installed=installed)
        picture = await store.picture(ctx.screenshot_key) if ctx.screenshot_key and models.get(ctx.model).images else None
        if picture:
            text += "\n\nThe attached screenshot shows the page as they saw it."
        await store.message("user", {"text": text} | ({"images": [picture[0]]} if picture else {}))
        return text, [picture] if picture else []

    async def _counted(self, events, box: Sandbox, store: Store, model: Model, counted: list[Usage]):
        """
        Passes events on. When the loop stops, for whatever reason, it adds the model calls it never told us
        about: OpenCode writes a title for its chat, and a command could call the model by itself.
        """
        try:
            async with aclosing(events):
                async for out in events:
                    if isinstance(out, ModelCall):
                        counted[0] += out.usage
                    yield out
        finally:
            rest = (await box.model_usage()).beyond(counted[0])
            if rest.tokens_in or rest.tokens_out:
                counted[0] += rest
                await store.model_call(model, rest, None, OUTSIDE)

    async def _check_budget(self, store: Store) -> None:
        if (limit := await store.over_budget()) is not None:
            raise WorkerError(f"This month's budget of {limit} is used up. An admin can raise it under Settings.")

    async def _run_checks(
        self, box: Sandbox, ctx: RunContext, changed: list[Change], diff: list[dict], already_failing: dict[str, bool]
    ) -> tuple[list[dict], str | None]:
        """CheckResults in api-types.ts, and what the agent should fix, if anything."""
        lines = sum(d["additions"] + d["deletions"] for d in diff)
        results = [{"id": "scope", "label": "Paths and limits", "status": "passed", "detail": size_line(lines, len(diff))}]
        problem = None
        for check in ctx.rules["checks"]:
            if not check["enabled"]:
                continue
            result = {"id": check["id"], "label": check["label"]}
            if not check.get("command"):
                results.append(result | {"status": "skipped", "detail": "the agent can't do this yet"})
                continue
            ran = await box.command(check["command"], CHECK_SECONDS, kind="check")
            if ran.code == 0:
                results.append(result | {"status": "passed"})
                continue
            if check["id"] not in already_failing:
                already_failing[check["id"]] = await self._fails_without(box, check["command"], changed)
            if already_failing[check["id"]]:
                results.append(result | {"status": "skipped", "detail": "already failing before this change"})
                continue
            results.append(result | {"status": "failed", "detail": check["command"]})
            output, _ = clip(ran.text.strip(), SHOW_AGENT)
            problem = problem or f"{check['label']} failed (`{check['command']}`).\n```\n{output}\n```"
        await changes.enforce(box, ctx.rules)  # checks can write files too
        return results, problem

    async def _fails_without(self, box: Sandbox, command: str, changed: list[Change]) -> bool:
        """Whether a check fails on the original code too, so it isn't the agent's to fix."""
        patch = await changes.snapshot(box)
        await changes.undo(box, [c.path for c in changed])
        ran = await box.command(command, CHECK_SECONDS, kind="check")
        await changes.undo(box, [path for path, *_ in await changes.changed_files(box)])
        await changes.restore(box, patch)
        return ran.code != 0


def _problem(undone: list[str], changed: list[Change], diff: list[dict], rules: dict) -> str | None:
    """What stops this change from being checked at all."""
    if undone:
        return "Some of your changes were undone because the repo's Rules don't allow them:\n" + "\n".join(f"- {w}" for w in undone)
    if bad := [c.problem for c in changed if c.problem]:
        return "These changes can't be kept:\n" + "\n".join(f"- {w}" for w in bad)
    if too_big := size_problem(diff, rules["limits"]):
        return f"{too_big} Make a smaller change that still does what the notes ask."
    return None


def _headline(message: Message) -> str:
    content = message.content
    match message.role:
        case "tool_call":
            detail = next((str(v) for k, v in content["args"].items() if k in ("path", "command", "pattern")), "")
            return f"{content['name']} {detail}".strip()[:200]
        case "tool_result":
            return "Done" if content["ok"] else "That didn't work"
    return (content["text"] or "Thinking")[:200]


def _plain(text: str) -> str:
    """The model read notes and code that anyone could have written, so it can't mention people or close issues."""
    return text.replace("@", "@\u200b").replace("#", "#\u200b")


def split_title(text: str, ctx: RunContext) -> tuple[str, str]:
    """(title, summary) from the agent's last message."""
    lines = [line.strip() for line in text.strip().splitlines()]
    title = lines[0].strip("#*` ") if lines else ""
    summary = "\n".join(lines[1:]).strip()
    if not title:
        title = f"UI fix for request {ctx.request_number}"
    if len(title) > 100:  # it skipped the title and went straight to the summary
        title, summary = title[:69] + "…", "\n".join(lines)
    return _plain(title), summary


def pull_body(ctx: RunContext, summary: str, checks: list[dict]) -> str:
    notes = "\n".join(f"{n['position']}. {as_code(n['text'])}" for n in ctx.notes)
    ran = "\n".join(f"- {c['label']}: {c['status']}" + (f" ({c['detail']})" if c.get("detail") else "") for c in checks)
    return (
        f"{_plain(summary)}\n\n**Notes**\n\n{notes}\n\n**Checks**\n\n{ran}\n\n"
        f"Made by the Nudge agent ({ctx.model}) for request {ctx.request_number}. Please review it like any other change.\n"
    ).lstrip()
