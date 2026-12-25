"""
Which run status may follow which. Python counterpart of
packages/shared/src/run-states.ts; tests/test_parity.py fails if they drift.
Every status change goes through transition_run().
"""

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "queued": {"triaging", "failed", "cancelled"},
    "triaging": {"needs_human", "running", "failed", "cancelled"},
    "needs_human": {"closed"},
    "running": {"checking", "failed", "cancelled"},
    "checking": {"running", "pr_open", "needs_human", "failed", "cancelled"},
    "pr_open": {"merged", "closed", "cancelled"},
    "merged": set(),
    "closed": set(),
    "failed": set(),
    "cancelled": set(),
}

ACTIVE = ("queued", "triaging", "running", "checking")


class InvalidRunTransition(Exception):
    pass


def transition_run(current: str, to: str) -> str:
    if to not in ALLOWED_TRANSITIONS[current]:
        raise InvalidRunTransition(f"{current} -> {to}")
    return to
