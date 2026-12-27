"""
What the agent changed, and whether the repo's Rules allow it.

The agent may run any command, so nothing it says is trusted. The code is compared with an original
it can't write to, and the rules are checked here, outside the sandbox. Only what passes is ever
sent to the code host.
"""

import re
from dataclasses import dataclass

from app.agent.sandbox import Sandbox
from app.harness import WorkerError
from app.scope import path_problem

START = "nudge-start"  # the original commit
MAX_SNAPSHOT = 5_000_000
NORMAL_FILES = {"100644", "100755"}
GONE = "000000"

# Some tools write files only the agent's user can read, and git reads them as root.
READABLE = "find . -name node_modules -prune -o -type f ! -perm -o=r -exec chmod go+r {} + -o -type d ! -perm -o=rx -exec chmod go+rx {} +"


@dataclass(frozen=True)
class Change:
    path: str
    mode: str  # GONE when it was deleted
    before: str | None
    after: str | None
    problem: str | None  # why it can't be kept


async def changed_files(box: Sandbox) -> list[tuple[str, str, bool, bool]]:
    """(path, mode, whether it was there before, whether it's there now)"""
    await box.data("bash", "-c", READABLE, doing="reading the changes")
    await box.data("git", "add", "-A", user="root", doing="reading the changes")
    raw = await box.data("git", "diff", "--cached", "--raw", "-z", "--no-renames", START, user="root")
    parts = raw.decode(errors="surrogateescape").split("\0")
    found = []
    for header, path in zip(parts[::2], parts[1::2], strict=False):
        old_mode, new_mode, *_ = header.removeprefix(":").split(" ")
        found.append((path, new_mode, old_mode != GONE, new_mode != GONE))
    return found


async def _text(box: Sandbox, ref: str) -> str | None:
    data = await box.data("git", "cat-file", "blob", ref, user="root")
    try:
        text = data.decode()
    except UnicodeDecodeError:
        return None
    return None if "\0" in text else text


def _quick_problem(path: str, mode: str, rules: dict) -> str | None:
    if re.search(r"[\x00-\x1f\ud800-\udfff]", path):
        return "A file has a name Nudge can't save."
    if mode not in NORMAL_FILES and mode != GONE:
        return f"{path} is a link, not a file. Links can't be added."
    return path_problem(path, rules)


async def collect(box: Sandbox, rules: dict) -> list[Change]:
    """Every change since the start, each with the reason it can't be kept, if there is one."""
    changes = []
    for path, mode, was, now in await changed_files(box):
        problem = _quick_problem(path, mode, rules)
        before = after = None
        if not problem:
            before = await _text(box, f"{START}:{path}") if was else ""
            after = await _text(box, f":{path}") if now else ""
            if before is None or after is None:
                problem = f"{path} isn't a text file."
        changes.append(Change(path, mode, before, after, problem))
    return changes


async def undo(box: Sandbox, paths: list[str]) -> None:
    """Puts files back as they were at the start. New ones are removed."""
    if not paths:
        return
    listed = "\0".join(paths).encode(errors="surrogateescape")
    await box.data("xargs", "-0", "rm", "-rf", "--", stdin=listed, doing="undoing changes")
    original = set((await box.data("git", "ls-tree", "-r", "-z", "--name-only", START, user="root")).split(b"\0"))
    back = b"\0".join(p for p in listed.split(b"\0") if p in original)
    if back:
        tar = await box.data(
            "xargs", "-0", "git", "--literal-pathspecs", "archive", START, "--", user="root", stdin=back, doing="undoing changes"
        )
        await box.data("tar", "xi", "-C", "/work", stdin=tar, doing="undoing changes")


async def enforce(box: Sandbox, rules: dict) -> list[str]:
    """Undoes whatever the rules don't allow. Returns why, one line per file."""
    bad = {path: why for path, mode, *_ in await changed_files(box) if (why := _quick_problem(path, mode, rules))}
    await undo(box, list(bad))
    for why in bad.values():
        await box.log("change_undone", why)
    return list(bad.values())


async def snapshot(box: Sandbox) -> bytes:
    """All changes so far as one patch, to put back in another sandbox."""
    await changed_files(box)
    patch = await box.data("git", "diff", "--cached", "--binary", "--no-renames", START, user="root")
    if len(patch) > MAX_SNAPSHOT:
        raise WorkerError("The agent's changes are too large to save. Ask for something smaller.")
    return patch


async def restore(box: Sandbox, patch: bytes | None) -> None:
    if patch:
        await box.data("git", "apply", "--binary", "--whitespace=nowarn", "-", stdin=patch, doing="putting earlier changes back")
