"""
Which run status may follow which. Python counterpart of
packages/shared/src/run-states.ts; tests/test_parity.py fails if they drift.
Every status change goes through transition_run().
"""

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "awaiting_approval": {"queued", "cancelled"},
    "queued": {"triaging", "failed", "cancelled"},
    "triaging": {"needs_human", "running", "failed", "cancelled"},
    "needs_human": {"closed"},
    "running": {"checking", "waiting_for_input", "failed", "cancelled"},
    "waiting_for_input": {"running", "failed", "cancelled"},
    "checking": {"running", "pr_open", "needs_human", "failed", "cancelled"},
    "pr_open": {"merged", "closed", "cancelled"},
    "merged": set(),
    "closed": set(),
    "failed": set(),
    "cancelled": set(),
}

ACTIVE = ("queued", "triaging", "running", "checking")

# Not finished, but nothing is working on it: the agent asked something and needs a person.
WAITING = "waiting_for_input"

# A Requester asked for it. Nothing starts, and nothing is spent, until a Reviewer or Admin says yes.
UNAPPROVED = "awaiting_approval"


class InvalidRunTransition(Exception):
    pass


def transition_run(current: str, to: str) -> str:
    if to not in ALLOWED_TRANSITIONS[current]:
        raise InvalidRunTransition(f"{current} -> {to}")
    return to
