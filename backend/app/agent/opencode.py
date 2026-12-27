"""
The first agent loop: OpenCode, running inside the sandbox.

`opencode run --format json` prints one JSON object per step; this file turns those into our own events.
It can't wait for a person in that mode: it cancels the question and carries on. So we stop it the moment
it asks, save its session, and start it again later with the answer as the next message.

Written for the version pinned in sandbox/Dockerfile. backend/tests/test_agent.py runs the real thing.
"""

import json
from collections.abc import AsyncIterator

from app.agent.loop import Finished, LoopEvent, Message, ModelCall, Question, SandboxAction
from app.agent.models import Model, Usage
from app.agent.sandbox import Sandbox, clip
from app.harness import WorkerError

CONFIG = "/etc/opencode/opencode.json"  # the system one: a repo's own config can't override it
QUIET_SECONDS = 600  # a long think is fine; ten minutes without a word isn't
KEEP_RESULT = 50_000  # characters of a tool's answer in the chat
OFF = ("webfetch", "websearch", "subagent", "skill", "execute", "generate_image")  # no internet, and one agent is easier to follow


def _patterns(paths: list[str]) -> list[str]:
    """
    Our path rules as OpenCode wildcards, where * also matches slashes. They're a little looser than
    app/scope.py. That's fine: this only gives the agent a quick answer, and changes.py decides.
    """
    found = []
    for raw in paths:
        path = raw.strip().strip("/")
        if not path:
            continue
        star = path.replace("**", "*")
        found += [star, f"{star}/*"]
        if "/" not in path:  # a bare name counts in any folder
            found += [f"*/{star}", f"*/{star}/*"]
    return found


def config(model: Model, rules: dict) -> dict:
    def tool(resource: str, effect: str) -> dict:
        return {"action": "tool.use", "resource": resource, "effect": effect}

    return {
        "$schema": "https://opencode.ai/config.json",
        "update": "disable",
        "model": f"nudge/{model.id}",
        "providers": {
            "nudge": {
                "name": "Nudge",
                "package": "@opencode/ai/providers/openai-compatible",
                "settings": {"baseURL": "http://model:8080/v1", "apiKey": "held-by-the-proxy"},
                "models": {
                    model.id: {
                        "name": model.id,
                        "capabilities": {
                            "tools": True,
                            "input": ["text", "image"] if model.images else ["text"],
                            "output": ["text"],
                        },
                        "compatibility": {"reasoningField": "reasoning_content"},
                        "limit": {"context": model.context, "output": model.max_output},
                    }
                },
            }
        },
        "permissions": [
            {"action": "*", "resource": "*", "effect": "allow"},
            *({"action": name, "resource": "*", "effect": "deny"} for name in OFF),
        ],
        # Policies outrank permissions, and the last one that matches wins.
        "policies": [
            tool("edit:*", "deny"),
            *(tool(f"edit:{p}", "allow") for p in _patterns(rules["allowedPaths"])),
            *(tool(f"edit:{p}", "deny") for p in _patterns(rules["blockedPaths"])),
            *(tool(f"{name}:*", "deny") for name in OFF),
            {"action": "provider.use", "resource": "*", "effect": "deny"},
            {"action": "provider.use", "resource": "nudge", "effect": "allow"},
            {"action": "plugin.use", "resource": "*", "effect": "deny"},
            {"action": "mcp.use", "resource": "*", "effect": "deny"},
        ],
    }


class OpenCode:
    def __init__(self):
        self.session: str | None = None

    async def prepare(self, box: Sandbox, model: Model, rules: dict, state: str | None) -> None:
        self.box, self.model = box, model
        text = json.dumps(config(model, rules)).encode()
        script = f"mkdir -p /etc/opencode && cat > {CONFIG}"
        await box.data("bash", "-c", script, user="root", stdin=text, doing="setting up OpenCode")
        if state:
            saved = json.loads(state)
            self.session = saved["session"]
            script = "cat > /tmp/session.json && opencode session import --directory /work /tmp/session.json"
            await box.data("bash", "-c", script, stdin=json.dumps(saved["export"]).encode(), doing="restoring the chat")

    async def run(self, prompt: str, images: list[tuple[str, bytes]]) -> AsyncIterator[LoopEvent]:
        # Through files: a long prompt doesn't fit in a command's arguments.
        await self.box.data("bash", "-c", "cat > /tmp/prompt.txt", stdin=prompt.encode(), doing="passing on the request")
        files = []
        for i, (name, data) in enumerate(images):
            path = f"/tmp/image-{i}.{name.rsplit('.', 1)[-1]}"
            await self.box.data("bash", "-c", f"cat > {path}", stdin=data, doing="passing on the screenshot")
            files += ["-f", path]
        session = ["-s", self.session] if self.session else []
        # The prompt arrives on stdin, which `opencode run` reads when it isn't a terminal.
        line = 'exec opencode run --standalone --auto --thinking --format json -m "$1" "${@:2}" < /tmp/prompt.txt'
        argv = ("bash", "-c", line, "_", f"nudge/{self.model.id}", *session, *files)

        started = last_text = finished = None
        thinking: list[str] = []
        async for raw in self.box.lines(*argv, quiet_seconds=QUIET_SECONDS):
            try:
                event = json.loads(raw)
            except ValueError:
                continue  # a stray print, not an event
            self.session = event.get("sessionID") or self.session
            part = event.get("part") or {}
            match event.get("type"):
                case "step_start":
                    started, last_text = event["timestamp"], None
                case "reasoning":
                    thinking.append(part["text"])
                case "text":
                    last_text = part["text"]
                    yield Message("ai", _ai(last_text, thinking))
                    thinking = []
                case "tool_use":
                    if thinking:
                        yield Message("ai", _ai("", thinking))
                        thinking = []
                    for out in _tool(part):
                        yield out
                        if isinstance(out, Question):
                            await self.box.stop_everything()
                            return
                case "step_finish":
                    if thinking:
                        yield Message("ai", _ai("", thinking))
                        thinking = []
                    finished = part.get("reason")
                    yield ModelCall(_usage(part["tokens"]), started and event["timestamp"] - started, finished)
                case "error":
                    raise WorkerError(f"The model or agent failed: {_error(event.get('error'))}")
        if finished is None:
            raise WorkerError("The agent stopped without doing anything.")
        yield Finished(last_text or "")

    async def save(self) -> str | None:
        if self.session is None:
            return None
        exported = await self.box.data("opencode", "session", "export", self.session, doing="saving the chat")
        return json.dumps({"session": self.session, "export": json.loads(exported)})


def _ai(text: str, thinking: list[str]) -> dict:
    return {"text": text} | ({"reasoning": "\n".join(thinking)} if thinking else {})


def _usage(tokens: dict) -> Usage:
    """OpenCode counts cached and reasoning tokens apart; we count them as part of the totals."""
    cache = tokens.get("cache") or {}
    cached, reasoning = cache.get("read", 0), tokens.get("reasoning", 0)
    return Usage(tokens["input"] + cached + cache.get("write", 0), cached, tokens["output"] + reasoning, reasoning)


def _error(error) -> str:
    if isinstance(error, dict):
        data = error.get("data") or {}
        error = error.get("message") or data.get("message") or error.get("name") or json.dumps(error)
    return str(error or "no reason given")[:300]


def _tool(part: dict) -> list[LoopEvent]:
    """OpenCode reports a tool once it's done, so the call and its result come together."""
    state, name, call_id = part["state"], part["tool"], part["id"]
    args = state.get("input") or {}
    call = Message("tool_call", {"callId": call_id, "name": name, "args": args})
    if name == "question" and args.get("questions"):
        asked = args["questions"]
        text = "\n".join(q["question"] for q in asked)
        # Options only make sense when there's one thing to choose.
        options = [o["label"] for o in asked[0].get("options") or []] if len(asked) == 1 else []
        return [call, Question(call_id, text, options)]

    ok = state["status"] == "completed"
    text, _ = clip(str(state.get("output") if ok else state.get("error")) or "", KEEP_RESULT)
    out: list[LoopEvent] = [call]
    time = state.get("time") or {}
    ms = time["end"] - time["start"] if "end" in time and "start" in time else None
    if name == "shell":
        details = (state.get("metadata") or {}).get("metadata") or {}
        code = details.get("exit", 0 if ok else None)
        output, cut = clip(str(state.get("output") or state.get("error") or ""))
        out.append(
            SandboxAction("command", args.get("command", ""), call_id, code, output, cut or bool(details.get("truncated")), ms)
        )
        if ok and code:
            text += f"\nExit code: {code}"
    elif name in ("edit", "write", "patch") and ok:
        files = ((state.get("metadata") or {}).get("metadata") or {}).get("files") or [{"file": args.get("path", "")}]
        out += [SandboxAction("file_changed", f["file"], call_id, output=f.get("patch", ""), duration_ms=ms) for f in files]
    out.append(Message("tool_result", {"callId": call_id, "ok": ok, "text": text}))
    return out
