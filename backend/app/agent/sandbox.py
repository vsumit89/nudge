"""
A throwaway Linux machine for one run, made with Docker.

    run network (no internet) ──┬── sandbox: the code, Node, the agent
                                └── proxy: holds the model key, forwards chat requests only

The sandbox has the internet only while packages are installed, before the agent starts. It never
gets a key or a GitHub token, no folder of the host is mounted, and it's deleted when the run stops.
Everything goes through the `docker` command, so there's one place to log and limit it.
"""

import asyncio
import hashlib
import json
import os
import re
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Self

from app.agent.models import Model, Usage
from app.config import settings
from app.harness import WorkerError

FOLDER = Path(__file__).resolve().parents[2] / "sandbox"
# Only ever clean up after ourselves: tests and other databases can share this Docker.
OWNER = "nudge.owner=" + hashlib.sha256(settings.database_url.encode()).hexdigest()[:12]

KEEP_OUTPUT = 200_000  # characters of a command's output in the log
HARD_LIMIT = 50_000_000  # bytes; more than this is never real output
LINE_LIMIT = 64 * 1024 * 1024  # one event of an agent can carry a whole file
INSTALL_SECONDS = 600
MAX_MODEL_CALLS = 150  # in one sandbox, whoever makes them; the worker has its own lower limit per run
LOCKED_DOWN = ("--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--init")

# Never copied in, even if someone committed them.
SECRET_FILES = (".env", ".env.local", ".env.*.local", ".env.development", ".env.staging", ".env.production", "*.pem", "*.key", "*.p12")  # fmt: skip

# The agent's user. `sh -c` finds the repo's own tools, like tsc and eslint.
AGENT = ("-u", "node", "-e", "HOME=/home/node", "-e", "CI=1", "-e", "PATH=/work/node_modules/.bin:/usr/local/bin:/usr/bin:/bin")  # fmt: skip

Log = Callable[..., Awaitable[None]]  # Store.sandbox


@dataclass(frozen=True)
class Result:
    code: int
    out: bytes

    @property
    def text(self) -> str:
        return self.out.decode(errors="replace")


def clip(text: str, limit: int = KEEP_OUTPUT) -> tuple[str, bool]:
    """Keeps the start and the end, where the useful parts of long output usually are."""
    text = text.replace("\x00", "")  # Postgres can't store these
    if len(text) <= limit:
        return text, False
    half = limit // 2
    return f"{text[:half]}\n… {len(text) - 2 * half} characters left out …\n{text[-half:]}", True


async def docker(*args: str, stdin: bytes | None = None, env: dict | None = None, merge: bool = False) -> Result:
    """Runs one docker command. With `merge`, errors are part of the output; without, they're only used if it fails."""
    try:
        process = await asyncio.create_subprocess_exec(
            "docker", *args,
            stdin=asyncio.subprocess.PIPE if stdin is not None else asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT if merge else asyncio.subprocess.PIPE,
            env={**os.environ, **(env or {})},
        )  # fmt: skip
    except FileNotFoundError as e:
        raise WorkerError("Docker isn't installed on the machine that runs the Nudge API.") from e
    try:
        out, err = await process.communicate(stdin)
    finally:
        if process.returncode is None:  # cancelled
            process.kill()
    if len(out) > HARD_LIMIT:
        raise WorkerError("A command in the sandbox printed more than 50 MB.")
    return Result(process.returncode, out if merge or process.returncode == 0 else err)


async def must(*args: str, doing: str, **kwargs) -> bytes:
    result = await docker(*args, **kwargs)
    if result.code != 0:
        if "docker daemon" in result.text or "docker API" in result.text:
            raise WorkerError("Docker isn't running on the machine that runs the Nudge API. Start it, then re-run.")
        raise WorkerError(f"The sandbox failed while {doing}: {result.text.strip()[-300:]}")
    return result.out


async def ensure_image() -> str:
    """Builds the image the first time, and again after its files change."""
    files = sorted(p for p in FOLDER.iterdir() if p.is_file())
    digest = hashlib.sha256(b"".join(p.name.encode() + p.read_bytes() for p in files)).hexdigest()[:12]
    image = f"nudge-sandbox:{digest}"
    if not (await must("image", "ls", "-q", image, doing="looking for its image")).strip():
        await must("build", "-q", "-t", image, str(FOLDER), doing="building its image")
    return image


async def clean_up() -> None:
    """Removes what a stopped API left behind."""
    for kind, remove in (("ps", ("rm", "-f")), ("network", ("network", "rm"))):
        listing = ("ps", "-aq") if kind == "ps" else ("network", "ls", "-q")
        found = await docker(*listing, "--filter", f"label={OWNER}")
        if found.code == 0 and (ids := found.text.split()):
            await docker(*remove, *ids)


class Sandbox:
    """async with Sandbox(...) as box: a machine that's gone afterwards, whatever happened."""

    def __init__(self, run_id: str, repo: str, model: Model, log: Log):
        # A new name each time: the one from before a restart may still be shutting down.
        self.name = f"nudge-{re.sub(r'[^a-z0-9]', '', run_id.lower())[-16:]}-{os.urandom(3).hex()}"
        self.cache = f"nudge-npm-{hashlib.sha256(repo.lower().encode()).hexdigest()[:16]}"  # per repo, never shared
        self.run_id, self.model, self.log = run_id, model, log

    async def __aenter__(self) -> Self:
        key = self.model.key  # before anything is made: a missing key is the likeliest mistake
        self.image = await ensure_image()
        try:
            started = time.monotonic()
            # "isolated" also takes away the address the network would have had on the host itself.
            await must(
                "network", "create", "--internal", "--label", OWNER,
                "-o", "com.docker.network.bridge.gateway_mode_ipv4=isolated", self.name,
                doing="making its network",
            )  # fmt: skip
            await must(
                "run", "-d", "--name", f"{self.name}-proxy", "--label", OWNER, *LOCKED_DOWN,
                "--memory", "256m", "--pids-limit", "128", "--read-only",
                "-e", "MODEL_BASE_URL", "-e", "MODEL_API_KEY", "-e", "SESSION_ID",
                "-e", f"MODEL_ID={self.model.id}", "-e", f"MAX_CALLS={MAX_MODEL_CALLS}",
                self.image, "python3", "/nudge/model_proxy.py",
                doing="starting the model proxy",
                env={"MODEL_BASE_URL": self.model.base_url, "MODEL_API_KEY": key, "SESSION_ID": self.run_id},
            )  # fmt: skip
            await must("network", "connect", "--alias", "model", self.name, f"{self.name}-proxy", doing="connecting the proxy")
            await self._proxy_ready()
            await must(
                "run", "-d", "--name", self.name, "--label", OWNER, *LOCKED_DOWN,
                "--memory", "4g", "--memory-swap", "4g", "--cpus", "2", "--pids-limit", "512",
                "-v", f"{self.cache}:/home/node/.npm", self.image,
                doing="starting",
            )  # fmt: skip
            await self.log("created", f"{self.name} from {self.image}", ms=_since(started))
        except BaseException:
            await self._remove()
            raise
        return self

    async def _proxy_ready(self) -> None:
        """Without this, a proxy that can't start looks like a model that's thinking for a very long time."""
        for _ in range(100):
            logs = await docker("logs", f"{self.name}-proxy", merge=True)
            if b"ready" in logs.out:
                return
            if (await docker("inspect", "-f", "{{.State.Running}}", f"{self.name}-proxy")).text.strip() != "true":
                break
            await asyncio.sleep(0.1)
        raise WorkerError(f"The model proxy didn't start: {logs.text.strip()[-300:] or 'no reason given'}")

    async def __aexit__(self, *_) -> None:
        started = time.monotonic()
        await self._remove()
        await self.log("removed", self.name, ms=_since(started))

    async def _remove(self) -> None:
        # shield: a cancelled run must still take its machine with it.
        await asyncio.shield(self._remove_now())

    async def _remove_now(self) -> None:
        await docker("rm", "-f", "-v", self.name, f"{self.name}-proxy")
        await docker("network", "rm", self.name)

    # Running things

    async def data(self, *argv: str, user: str = "node", stdin: bytes | None = None, doing: str = "reading files") -> bytes:
        """For our own housekeeping: raw output, and an error if it fails."""
        flags = AGENT if user == "node" else ("-u", "root", "-e", "GIT_DIR=/nudge/git", "-e", "GIT_WORK_TREE=/work")
        return await must("exec", *(("-i",) if stdin is not None else ()), *flags, self.name, *argv, stdin=stdin, doing=doing)

    async def command(self, line: str, seconds: int, *, kind: str = "command") -> Result:
        """Runs a shell command as the agent's user, and logs it with its output."""
        started = time.monotonic()
        finish = await self.log(kind, line, open_ended=True)
        result = await docker("exec", *AGENT, self.name, "timeout", "-k", "5", str(seconds), "bash", "-c", line, merge=True)
        note = {124: f"\n[stopped after {seconds} s]", 137: "\n[killed: out of time or memory]"}.get(result.code, "")
        result = Result(result.code, result.out + note.encode())
        text, cut = clip(result.text)
        await finish(exit_code=result.code, output=text, truncated=cut, ms=_since(started))
        return result

    async def lines(self, *argv: str, quiet_seconds: int) -> AsyncIterator[bytes]:
        """Each line of a long-running command as it's printed. Raises if it fails or goes quiet."""
        process = await asyncio.create_subprocess_exec(
            "docker", "exec", *AGENT, self.name, *argv,
            stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
            limit=LINE_LIMIT,
        )  # fmt: skip
        errors = asyncio.create_task(process.stderr.read())
        try:
            while True:
                try:
                    async with asyncio.timeout(quiet_seconds):
                        line = await process.stdout.readline()
                except TimeoutError as e:
                    raise WorkerError(f"The agent did nothing for {quiet_seconds // 60} minutes, so it was stopped.") from e
                if not line:
                    break
                yield line
            if await process.wait() != 0:
                said = (await errors).decode(errors="replace").strip()[-300:]
                raise WorkerError(f"The agent stopped unexpectedly. {said}".strip())
        finally:
            errors.cancel()
            if process.returncode is None:
                process.kill()

    async def stop_everything(self) -> None:
        """Ends whatever the agent's user is running, including what it left in the background."""
        await docker("exec", *AGENT, self.name, "bash", "-c", "kill -9 -1")

    async def model_usage(self) -> Usage:
        """What every model call from this sandbox used, as the proxy saw it, including ones the loop never mentioned."""
        total = Usage(0, 0, 0, 0)
        for line in (await must("logs", f"{self.name}-proxy", doing="reading the model use")).splitlines():
            if not line.startswith(b"{") or not (used := json.loads(line)["usage"]):
                continue
            cached = (used.get("prompt_tokens_details") or {}).get("cached_tokens") or 0
            reasoning = (used.get("completion_tokens_details") or {}).get("reasoning_tokens") or 0
            total += Usage(used.get("prompt_tokens") or 0, cached, used.get("completion_tokens") or 0, reasoning)
        return total

    # Getting ready

    async def load(self, tarball: bytes) -> None:
        """Unpacks the repo, and keeps an original the agent can compare against but not change."""
        started = time.monotonic()
        skip = [f"--exclude={name}" for name in SECRET_FILES]
        await self.data("tar", "xz", "--strip-components=1", *skip, "-C", "/work", stdin=tarball, doing="unpacking the code")
        script = (
            "git init -q && echo node_modules >> /nudge/git/info/exclude && git add -A -f"
            " && git -c user.name=Nudge -c user.email=nudge@localhost commit -q --allow-empty -m start && git tag nudge-start"
        )
        await self.data("bash", "-c", script, user="root", doing="saving the original code")
        count = len((await self.data("git", "ls-files", user="root")).splitlines())
        await self.log("code_loaded", f"{count} files", ms=_since(started))

    async def install(self) -> bool:
        """Installs the repo's packages, without running any of their scripts. False if that didn't work."""
        found = set((await self.data("ls", "-A", "/work")).decode().split("\n"))
        if "package.json" not in found:
            return True
        if "pnpm-lock.yaml" in found:
            line = "pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile"
        elif "yarn.lock" in found:
            line = "YARN_IGNORE_PATH=1 yarn install --frozen-lockfile --ignore-scripts --non-interactive"
        elif "package-lock.json" in found:
            line = "npm ci --ignore-scripts --no-audit --no-fund"
        else:
            line = "npm install --ignore-scripts --no-package-lock --no-audit --no-fund"
        return (await self.command(line, INSTALL_SECONDS, kind="install")).code == 0

    async def go_offline(self) -> None:
        """From here on the only thing it can reach is the model proxy."""
        await must("network", "connect", self.name, self.name, doing="joining its network")
        await must("network", "disconnect", "bridge", self.name, doing="going offline")
        await self.log("network_off", "Only the model proxy can be reached")


def _since(started: float) -> int:
    return round((time.monotonic() - started) * 1000)
