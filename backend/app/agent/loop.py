"""
The agent loop: the part that talks to a model, runs the tools it asks for, and repeats.

It's a layer you can swap. app/agent/worker.py does everything around it (the code, the sandbox,
the rules, the checks, the pull request) and only knows this contract. OpenCode is the first loop
(opencode.py). Another one is a new file with these three methods, plus a line in LOOPS in worker.py.
"""

from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Literal, Protocol

from app.agent.models import Model, Usage
from app.agent.sandbox import Sandbox


@dataclass(frozen=True)
class Message:
    """
    One item of the chat. Every loop translates into this format:

        user         {"text", "images"?}
        ai           {"text", "reasoning"?}
        tool_call    {"callId", "name", "args"}
        tool_result  {"callId", "ok", "text"}
    """

    role: Literal["user", "ai", "tool_call", "tool_result"]
    content: dict


@dataclass(frozen=True)
class ModelCall:
    """One reply from the model, sent after the messages it produced."""

    usage: Usage
    duration_ms: int | None = None
    finish_reason: str | None = None


@dataclass(frozen=True)
class SandboxAction:
    """Something a tool did in the sandbox, for the log."""

    kind: Literal["command", "file_changed"]
    detail: str
    call_id: str
    exit_code: int | None = None
    output: str = ""
    truncated: bool = False
    duration_ms: int | None = None


@dataclass(frozen=True)
class Question:
    """The agent needs a person. The loop stops after this; the answer is the next prompt."""

    id: str
    text: str
    options: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Finished:
    """The agent thinks it's done. `text` is the last thing it said."""

    text: str


LoopEvent = Message | ModelCall | SandboxAction | Question | Finished


class AgentLoop(Protocol):
    """One object per run."""

    async def prepare(self, box: Sandbox, model: Model, rules: dict, state: str | None) -> None:
        """Gets ready in a new sandbox. `state` is what save() returned before a pause, if there was one."""

    def run(self, prompt: str, images: list[tuple[str, bytes]]) -> AsyncIterator[LoopEvent]:
        """Works on the prompt until it ends with Question or Finished. Later prompts continue the same chat."""

    async def save(self) -> str | None:
        """Everything the loop needs to carry on in another sandbox."""
