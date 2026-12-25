"""
The swappable coding-agent worker. Python counterpart of AgentHarness and
HARNESS_PROVIDERS in packages/shared/src/harness.ts.

A harness only yields events; app/runner.py turns them into saved state, so a
real worker plugs in without touching the API or the dashboard.
"""

import asyncio
import re
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Protocol


@dataclass(frozen=True)
class HarnessEvent:
    kind: str
    label: str
    step_key: str | None = None
    elapsed_sec: int | None = None
    data: dict = field(default_factory=dict)


@dataclass(frozen=True)
class RunContext:
    repo: str
    request_number: int
    branch: str
    pr_number: int | None
    notes: list[dict]  # rows of the notes table, in order
    max_files: int
    model: str


class AgentHarness(Protocol):
    id: str
    name: str

    def run(self, ctx: RunContext) -> AsyncIterator[HarnessEvent]: ...


def _provider(id_, name, description, hint, status, models) -> dict:
    return {
        "id": id_,
        "name": name,
        "description": description,
        "commandHint": hint,
        "status": status,
        "models": models,
        "supportsLocalSandbox": True,
    }


PROVIDERS = [
    _provider("simulated", "Simulated runner", "Streams realistic steps, diffs, checks, and preview updates so you can test the full product flow with zero setup.", "built-in simulator", "ready", ["nudge-sim-v1"]),
    _provider("claude-code", "Claude Code", "Runs claude -p inside a warm Docker worktree with AGENTS.md and design tokens.", "claude -p --output-format stream-json", "planned", ["Claude Sonnet", "Claude Opus", "Claude Haiku"]),
    _provider("codex-cli", "Codex CLI", "Runs OpenAI Codex CLI headless in workspace-write sandbox mode.", "codex exec --sandbox workspace-write", "planned", ["Codex", "GPT-5"]),
    _provider("gemini-cli", "Gemini CLI", "Runs Gemini CLI headless against the checked-out worktree.", "gemini -p", "planned", ["Gemini Pro", "Gemini Flash"]),
    _provider("opencode", "OpenCode", "Provider-agnostic open-source coding agent harness (MIT).", "opencode run", "planned", ["Any configured model"]),
    _provider("custom", "Custom Nudge harness", "Plug in your own internal worker loop over the same HarnessEvent stream.", "custom adapter", "planned", ["Custom"]),
]

STEP_SECONDS = 0.8  # real time per simulated step; tests set it to 0
PLAYGROUND_URL = "http://localhost:5184"

_TOO_BIG = re.compile(
    r"\b(redesign|rewrite|new page|new feature|dashboard|onboarding flow|entire app|database|backend|api endpoint|auth flow)\b",
    re.I,
)


def _files(n: int) -> str:
    return f"{n} {'file' if n == 1 else 'files'}"


def triage(notes: list[dict], max_files: int) -> dict:
    """A keyword heuristic, until an LLM does this."""
    if len(notes) <= 6 and not any(_TOO_BIG.search(n["text"]) for n in notes):
        touched = {(n["source"] or "").split(":")[0] for n in notes}
        return {"verdict": "fix", "estimatedFiles": max(1, min(max_files, len(touched)))}
    estimated = max(max_files + 3, 8)
    return {
        "verdict": "needs_human",
        "reason": "Your notes ask for a larger change across multiple areas. That is more than the agent is allowed to change in one run.",
        "reasons": [
            f"About {estimated} files would change. The limit is {max_files}.",
            f'"{notes[0]["text"][:60]}" reads like a feature or redesign, not a small UI fix.',
        ],
        "estimatedFiles": estimated,
    }


def _simulated_diff(notes: list[dict]) -> list[dict]:
    files: dict[str, dict] = {}
    for note in notes:
        path, _, rest = (note["source"] or "src/billing/PlanCard.tsx:42").partition(":")
        line_text = rest.split(":")[0]
        line = int(line_text) if line_text.isdigit() else 42
        payload = note["payload"] or {}
        lower = note["text"].lower()
        if note["kind"] == "edit" and payload.get("changes"):
            pairs = [
                (c["from"], c["to"])
                if c["property"] == "text"
                else (f'className="{c["from"]}"', f'className="{c["to"]}"')
                if c["property"] == "class"
                else (
                    f"{c['property']}: {c['from']};",
                    f"{c['property']}: " + (f"var(--{c['to']});" if c["isToken"] else f"{c['to']};"),
                )
                for c in payload["changes"]
            ]
        elif re.search(r"cramp|padding|bigger|match|size|height", lower):
            pairs = [('<Button size="xs" variant="solid">', '<Button size="md" variant="solid">')]
        elif re.search(r"align|baseline|low|center|centre", lower):
            pairs = [('className="mt-1.5 text-sm"', 'className="text-sm"')]
        elif re.search(r"contrast|faint|readable|color|colour|token", lower):
            pairs = [("color: #3E4250;", "color: var(--color-action-primary);")]
        else:
            pairs = [(f"/* {note['tag'] or 'element'} before nudge */", f"/* updated: {note['text'][:64]} */")]
        file = files.setdefault(path, {"path": path, "additions": 0, "deletions": 0, "lines": []})
        for before, after in pairs:
            file["lines"].append({"kind": "removed", "lineNumber": line, "text": before})
            file["lines"].append({"kind": "added", "lineNumber": line, "text": after})
            file["additions"] += 1
            file["deletions"] += 1
    return list(files.values())


class SimulatedHarness:
    """Plays through a believable run without Docker, GitHub or an LLM."""

    id = "simulated"
    name = "Simulated runner"

    async def run(self, ctx: RunContext) -> AsyncIterator[HarnessEvent]:
        first_file = (ctx.notes[0]["source"] or "src/billing/PlanCard.tsx").split(":")[0].split("/")[-1]
        diff = _simulated_diff(ctx.notes)

        yield HarnessEvent("step_start", "Preparing sandbox from warm image", "sandbox", 4)
        await asyncio.sleep(STEP_SECONDS)
        yield HarnessEvent("step_done", "Sandbox ready from warm image", "sandbox", 9)

        yield HarnessEvent("step_start", "Read AGENTS.md and design tokens", "agents", 11)
        await asyncio.sleep(STEP_SECONDS)
        yield HarnessEvent("step_done", "Read AGENTS.md and design tokens", "agents", 13)

        verdict = triage(ctx.notes, ctx.max_files)
        if verdict["verdict"] == "needs_human":
            yield HarnessEvent("needs_human", verdict["reason"], "triage", 15, {"triage": verdict})
            return

        yield HarnessEvent("step_start", f"Opening {first_file} from the source map", "files", 16)
        await asyncio.sleep(STEP_SECONDS)
        yield HarnessEvent("step_done", f"Opened {first_file} from the source map", "files", 21)

        yield HarnessEvent("step_start", f"Editing {_files(len(diff))}", "edit", 28)
        await asyncio.sleep(STEP_SECONDS)
        yield HarnessEvent("diff_ready", "Draft diff ready", elapsed_sec=48, data={"diffFiles": diff})
        yield HarnessEvent("step_done", f"Edited {_files(len(diff))}", "edit", 48)

        yield HarnessEvent("step_start", "Running lint and typecheck", "checks", 55)
        await asyncio.sleep(STEP_SECONDS)
        checks = [
            {"id": "lint", "label": "Lint", "status": "passed"},
            {"id": "typecheck", "label": "Typecheck", "status": "passed"},
            {"id": "scope", "label": "Scope rules", "status": "passed", "detail": f"{_files(len(diff))}, inside allowed paths"},
        ]
        yield HarnessEvent("check_result", "Lint and typecheck passed", elapsed_sec=81, data={"checks": checks})
        yield HarnessEvent("step_done", "Lint and typecheck passed", "checks", 81)

        yield HarnessEvent("step_start", "Screenshot and compare with your notes", "visual", 95)
        await asyncio.sleep(STEP_SECONDS)
        visual = {"id": "visual", "label": "Visual check", "status": "passed", "detail": "all notes addressed, nothing else moved"}
        yield HarnessEvent("check_result", "Visual check passed", elapsed_sec=111, data={"checks": [visual]})
        yield HarnessEvent("step_done", "Visual check passed", "visual", 111)

        yield HarnessEvent("step_start", "Open pull request", "pr", 118)
        await asyncio.sleep(STEP_SECONDS)
        n = len(ctx.notes)
        usage = {"tokensIn": 38400 + n * 4200, "tokensOut": 8900 + n * 1400, "costUsd": round(0.19 + n * 0.08, 2)}
        yield HarnessEvent("usage", "Token usage recorded", data=usage)

        pr = ctx.pr_number or 2290 + ctx.request_number
        edited = any(note["kind"] == "edit" for note in ctx.notes)
        yield HarnessEvent(
            "done",
            f"Opened pull request #{pr}",
            "pr",
            125,
            {
                "prNumber": pr,
                "prUrl": f"https://github.com/{ctx.repo}/pull/{pr}",
                "previewUrl": f"{PLAYGROUND_URL}/?preview={ctx.request_number}",
                "summary": "Applied your direct token swaps in code form and verified against the preview."
                if edited
                else "Used existing design tokens and components, following AGENTS.md.",
            },
        )


class PlannedHarness:
    """Stands in for a provider that isn't connected yet."""

    def __init__(self, id_: str, name: str):
        self.id, self.name = id_, name

    async def run(self, ctx: RunContext) -> AsyncIterator[HarnessEvent]:
        yield HarnessEvent("log", f"{self.name} isn't connected yet, using the simulated runner instead.")
        async for event in SimulatedHarness().run(ctx):
            yield event


def harness_for(provider: str) -> AgentHarness:
    meta = next((p for p in PROVIDERS if p["id"] == provider), None)
    if meta is None or meta["status"] == "ready":
        return SimulatedHarness()
    return PlannedHarness(meta["id"], meta["name"])
