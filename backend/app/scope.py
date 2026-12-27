"""What one run may change: the paths and size limits on a repo's Rules tab. A limit of None is no limit."""

from pathlib import PurePosixPath


def _matches(path: PurePosixPath, pattern: str) -> bool:
    pattern = pattern.strip().strip("/")
    if not pattern:
        return False
    # Like .gitignore: a bare name counts in any folder, and naming a folder covers what's in it.
    anywhere = "" if "/" in pattern else "**/"
    return path.full_match(anywhere + pattern) or path.full_match(f"{anywhere}{pattern}/**")


def path_problem(path: str, rules: dict) -> str | None:
    """Why this file may not be opened or changed, or None when it may."""
    p = PurePosixPath(path)
    if p.is_absolute() or ".." in p.parts:
        return f"{path} isn't a file in this repo."
    if any(_matches(p, pattern) for pattern in rules["blockedPaths"]):
        return f"{path} is under “Never touch” in this repo's Rules."
    if not any(_matches(p, pattern) for pattern in rules["allowedPaths"]):
        return f"{path} is outside the paths the agent may change. Add it under Rules, then re-run."
    return None


def size_problem(diff_files: list[dict], limits: dict) -> str | None:
    lines = sum(f["additions"] + f["deletions"] for f in diff_files)
    for count, what, limit in ((len(diff_files), "files", limits["maxFiles"]), (lines, "lines", limits["maxLines"])):
        if limit is not None and count > limit:
            return f"{count} {what} would change. The limit is {limit}."
    return None
