"""
The contract every code host implements. The rest of Nudge only uses this, so
GitLab or Bitbucket means one new file here plus a line in __init__.py.

Connecting always goes: authorize_url -> the person agrees -> read_access.
What they granted is identified by a connection_id that only the host understands.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Protocol


class CodeHostError(Exception):
    """The host refused or couldn't be reached. Runs show the message, so never put a token in it."""


@dataclass(frozen=True)
class HostRepo:
    name: str  # 'acme/web'
    private: bool
    default_branch: str

    def to_json(self) -> dict:
        return {"name": self.name, "private": self.private, "defaultBranch": self.default_branch}


@dataclass(frozen=True)
class Access:
    connection_id: str
    account: str
    repos: list[HostRepo]


# (path, git file mode, new text), where a text of None deletes the file
FileChange = tuple[str, str, str | None]


@dataclass(frozen=True)
class PullRequest:
    number: int
    url: str


class CodeHost(Protocol):
    id: str
    name: str

    @property
    def configured(self) -> bool:
        """Whether this server has the credentials it needs."""

    def authorize_url(self, state: str) -> str:
        """Where a person proves who they are on the host."""

    def install_url(self, state: str) -> str:
        """Where they choose which repos Nudge may use."""

    def early_result(self, query: Mapping[str, str]) -> str | None:
        """Reads the callback's query: 'requested', 'cancelled', or None when there's a code to exchange."""

    async def read_access(self, code: str) -> list[Access]:
        """Trades the callback's one-time code for the repos this person can push to."""

    async def read_file(self, connection_id: str, repo: str, path: str, *, ref: str | None = None) -> str | None:
        """A text file from a branch (the default one if not said), or None if there isn't one."""

    async def commit_file(
        self, connection_id: str, repo: str, *, branch: str, base: str, path: str, text: str, message: str
    ) -> None:
        """Commits one file to `branch`, starting the branch from `base` if it's new."""

    async def head(self, connection_id: str, repo: str, branch: str) -> str | None:
        """The latest commit of a branch, or None if there's no such branch."""

    async def download(self, connection_id: str, repo: str, sha: str) -> bytes:
        """The whole repo at one commit, as a .tar.gz with everything inside one top folder."""

    async def commit_files(
        self, connection_id: str, repo: str, *, branch: str, parent: str, files: list[FileChange], message: str
    ) -> None:
        """
        One commit with all the files on top of `parent`, starting the branch if it's new. Refuses if the
        branch has other work since `parent`. Doing the same thing twice makes one commit.
        """

    async def open_pull(
        self, connection_id: str, repo: str, *, branch: str, base: str, title: str, body: str
    ) -> PullRequest:
        """Opens a pull request, or returns the one already open for this branch."""
