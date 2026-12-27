"""
GitHub, through the Nudge GitHub App. It uses two kinds of credentials:

- A user token says what a *person* can access. We use it once, right after
  they come back from GitHub, and never store it.
- An installation token acts as the app. It lasts an hour, and we ask for one
  repo and only the permissions needed.
"""

import time
from base64 import b64encode
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import quote, urlencode

import httpx
import jwt

from app.code_hosts.base import Access, CodeHostError, FileChange, HostRepo, PullRequest
from app.config import GithubSettings, settings

API = "https://api.github.com"
HEADERS = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
MAX_PAGES = 10  # of 100
MAX_DOWNLOAD = 300_000_000  # bytes, compressed


def _app() -> GithubSettings:
    if settings.github is None:
        raise CodeHostError("the GitHub App isn't configured")
    return settings.github


def _client(**kwargs) -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=10, **kwargs)


async def _send(client: httpx.AsyncClient, method: str, url: str, **kwargs) -> httpx.Response:
    try:
        return await client.request(method, url, **kwargs)
    except httpx.HTTPError as e:
        raise CodeHostError(f"couldn't reach GitHub: {type(e).__name__}") from e


async def _pages(client: httpx.AsyncClient, url: str, key: str) -> list[dict]:
    items: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        res = await _send(client, "GET", url, params={"per_page": 100, "page": page})
        if res.status_code != 200:
            raise CodeHostError(f"{url} said {res.status_code}")
        batch = res.json()[key]
        items += batch
        if len(batch) < 100:
            break
    return items


def _app_jwt() -> str:
    now = int(time.time())
    try:
        key = Path(_app().private_key_path).expanduser().read_text()
    except OSError as e:
        raise CodeHostError("can't read the GitHub private key file") from e
    # Back-dated a minute in case our clock runs ahead of GitHub's.
    return jwt.encode({"iat": now - 60, "exp": now + 540, "iss": _app().client_id}, key, algorithm="RS256")


async def _installation_token(installation_id: str, repo: str, permissions: dict[str, str]) -> str:
    """A one-hour token for one repo, limited to `permissions`, e.g. {"contents": "read"}."""
    async with _client(base_url=API, headers=HEADERS) as client:
        res = await _send(
            client,
            "POST",
            f"/app/installations/{installation_id}/access_tokens",
            headers={"Authorization": f"Bearer {_app_jwt()}"},
            json={"repositories": [repo.split("/")[1]], "permissions": permissions},
        )
    if res.status_code != 201:
        raise _refused(f"getting access to {repo}", res)
    return res.json()["token"]


def _refused(doing: str, res: httpx.Response) -> CodeHostError:
    try:
        said = res.json()
        why = said.get("message", "")
        # The useful part of a "Validation Failed" is in here: objects with a message or a code, or plain text.
        details = [e if isinstance(e, str) else e.get("message") or e.get("code") for e in said.get("errors") or []]
        if any(details):
            why += f" ({'; '.join(d for d in details if d)})"
    except (ValueError, AttributeError, TypeError):
        why = ""
    return CodeHostError(f"GitHub refused {doing}: {res.status_code} {why}".strip())


@asynccontextmanager
async def _as_app(installation_id: str, repo: str, permissions: dict[str, str]) -> AsyncIterator[httpx.AsyncClient]:
    token = await _installation_token(installation_id, repo, permissions)
    async with _client(base_url=API, headers={**HEADERS, "Authorization": f"Bearer {token}"}) as client:
        yield client


async def _head(client: httpx.AsyncClient, repo: str, branch: str) -> str | None:
    res = await _send(client, "GET", f"/repos/{repo}/git/ref/heads/{quote(branch)}")
    if res.status_code == 404:
        return None
    if res.status_code != 200:
        raise _refused(f"looking for {branch}", res)
    return res.json()["object"]["sha"]


async def _ensure_branch(client: httpx.AsyncClient, repo: str, branch: str, base: str) -> None:
    if await _head(client, repo, branch):
        return
    res = await _send(client, "GET", f"/repos/{repo}/git/ref/heads/{quote(base)}")
    if res.status_code != 200:
        raise _refused(f"reading {base}", res)
    new = {"ref": f"refs/heads/{branch}", "sha": res.json()["object"]["sha"]}
    res = await _send(client, "POST", f"/repos/{repo}/git/refs", json=new)
    if res.status_code != 201:
        raise _refused(f"creating {branch}", res)


async def _user_token(code: str) -> str:
    async with _client() as client:
        res = await _send(
            client,
            "POST",
            "https://github.com/login/oauth/access_token",
            headers={"Accept": "application/json"},
            data={
                "client_id": _app().client_id,
                "client_secret": _app().client_secret,
                "code": code,
                "redirect_uri": _app().redirect_uri,
            },
        )
    if res.status_code != 200:
        raise CodeHostError(f"code exchange said {res.status_code}")
    body = res.json()  # GitHub answers 200 even when it refuses, with an "error" field
    if not body.get("access_token"):
        raise CodeHostError(f"code exchange refused: {body.get('error')}")
    return body["access_token"]


class Github:
    id = "github"
    name = "GitHub"

    @property
    def configured(self) -> bool:
        return settings.github is not None

    def authorize_url(self, state: str) -> str:
        params = {"client_id": _app().client_id, "redirect_uri": _app().redirect_uri, "state": state}
        return f"https://github.com/login/oauth/authorize?{urlencode(params)}"

    def install_url(self, state: str) -> str:
        return f"https://github.com/apps/{_app().slug}/installations/new?{urlencode({'state': state})}"

    def early_result(self, query: Mapping[str, str]) -> str | None:
        if query.get("setup_action") == "request":
            return "requested"  # they can't install apps for that organization; an owner has to approve
        if query.get("error") or not query.get("code"):
            return "cancelled"
        return None

    async def read_access(self, code: str) -> list[Access]:
        # Asking GitHub as the person is the security check: an installation id
        # in a URL proves nothing, and someone with read-only access mustn't get
        # Nudge to write for them.
        headers = {**HEADERS, "Authorization": f"Bearer {await _user_token(code)}"}
        access = []
        async with _client(base_url=API, headers=headers) as client:
            for inst in await _pages(client, "/user/installations", "installations"):
                if inst.get("suspended_at"):
                    continue
                repos = await _pages(client, f"/user/installations/{inst['id']}/repositories", "repositories")
                writable = [
                    HostRepo(r["full_name"], r["private"], r["default_branch"])
                    for r in repos
                    if r.get("permissions", {}).get("push") and not r.get("archived")
                ]
                access.append(Access(str(inst["id"]), inst["account"]["login"], writable))
        return access

    async def read_file(self, connection_id: str, repo: str, path: str, *, ref: str | None = None) -> str | None:
        async with _as_app(connection_id, repo, {"contents": "read"}) as client:
            res = await _send(
                client,
                "GET",
                f"/repos/{repo}/contents/{quote(path)}",
                headers={"Accept": "application/vnd.github.raw+json"},
                params={"ref": ref} if ref else None,
            )
        if res.status_code == 404:
            return None
        if res.status_code != 200:
            raise _refused(f"reading {path}", res)
        try:
            return res.content.decode()
        except UnicodeDecodeError as e:
            raise CodeHostError(f"{path} isn't a text file") from e

    async def commit_file(
        self, connection_id: str, repo: str, *, branch: str, base: str, path: str, text: str, message: str
    ) -> None:
        async with _as_app(connection_id, repo, {"contents": "write"}) as client:
            await _ensure_branch(client, repo, branch, base)
            url = f"/repos/{repo}/contents/{quote(path)}"
            now = await _send(client, "GET", url, params={"ref": branch})
            if now.status_code not in (200, 404):
                raise _refused(f"reading {path}", now)
            body = {"message": message, "content": b64encode(text.encode()).decode(), "branch": branch}
            if now.status_code == 200:
                body["sha"] = now.json()["sha"]  # says which version we're replacing
            res = await _send(client, "PUT", url, json=body)
            if res.status_code not in (200, 201):
                raise _refused(f"committing {path}", res)

    async def head(self, connection_id: str, repo: str, branch: str) -> str | None:
        async with _as_app(connection_id, repo, {"contents": "read"}) as client:
            return await _head(client, repo, branch)

    async def download(self, connection_id: str, repo: str, sha: str) -> bytes:
        async with _as_app(connection_id, repo, {"contents": "read"}) as client:
            data = bytearray()
            try:
                # GitHub answers with a redirect to a short-lived link; httpx drops our token on the way there.
                async with client.stream("GET", f"/repos/{repo}/tarball/{sha}", follow_redirects=True, timeout=120) as res:
                    if res.status_code != 200:
                        await res.aread()
                        raise _refused(f"downloading {repo}", res)
                    async for chunk in res.aiter_bytes():
                        data += chunk
                        if len(data) > MAX_DOWNLOAD:
                            raise CodeHostError(f"{repo} is larger than 300 MB, which is too big for a sandbox")
            except httpx.HTTPError as e:
                raise CodeHostError(f"couldn't download {repo}: {type(e).__name__}") from e
            return bytes(data)

    async def commit_files(
        self, connection_id: str, repo: str, *, branch: str, parent: str, files: list[FileChange], message: str
    ) -> None:
        async with _as_app(connection_id, repo, {"contents": "write"}) as client:
            git = f"/repos/{repo}/git"

            async def call(method: str, url: str, doing: str, **kwargs) -> dict:
                res = await _send(client, method, f"{git}/{url}", timeout=60, **kwargs)
                if res.status_code not in (200, 201):
                    raise _refused(doing, res)
                return res.json()

            old_tree = (await call("GET", f"commits/{parent}", "reading the starting commit"))["tree"]["sha"]
            tree = [
                {"path": path, "mode": "100644", "type": "blob", "sha": None}
                if text is None
                else {"path": path, "mode": mode, "type": "blob", "content": text}
                for path, mode, text in files
            ]
            body = {"base_tree": old_tree, "tree": tree}
            new_tree = (await call("POST", "trees", "saving the files", json=body))["sha"]
            head = await _head(client, repo, branch)
            if head and head != parent:
                now = await call("GET", f"commits/{head}", f"reading {branch}")
                if now["tree"]["sha"] == new_tree:
                    return  # an interrupted run got this far already
                raise CodeHostError(f"{branch} has new commits since this run started. Re-run to work on top of them")
            body = {"message": message, "tree": new_tree, "parents": [parent]}
            commit = (await call("POST", "commits", "committing", json=body))["sha"]
            if head:
                await call("PATCH", f"refs/heads/{quote(branch)}", f"updating {branch}", json={"sha": commit})
            else:
                new = {"ref": f"refs/heads/{branch}", "sha": commit}
                await call("POST", "refs", f"creating {branch}", json=new)

    async def open_pull(
        self, connection_id: str, repo: str, *, branch: str, base: str, title: str, body: str
    ) -> PullRequest:
        # Without contents:read, GitHub can't see a private repo's branches and refuses the pull request.
        async with _as_app(connection_id, repo, {"contents": "read", "pull_requests": "write"}) as client:
            url = f"/repos/{repo}/pulls"
            res = await _send(
                client, "GET", url, params={"head": f"{repo.split('/')[0]}:{branch}", "base": base, "state": "open"}
            )
            if res.status_code != 200:
                raise _refused("looking for pull requests", res)
            if res.json():
                return PullRequest(res.json()[0]["number"], res.json()[0]["html_url"])
            res = await _send(client, "POST", url, json={"title": title, "head": branch, "base": base, "body": body})
            if res.status_code != 201:
                raise _refused("opening the pull request", res)
            return PullRequest(res.json()["number"], res.json()["html_url"])
