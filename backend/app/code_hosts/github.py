"""
GitHub, through the Nudge GitHub App. It uses two kinds of credentials:

- A user token says what a *person* can access. We use it once, right after
  they come back from GitHub, and never store it.
- An installation token acts as the app. It lasts an hour, and we ask for one
  repo and only the permissions needed.
"""

import time
from collections.abc import Mapping
from pathlib import Path
from urllib.parse import urlencode

import httpx
import jwt

from app.code_hosts.base import Access, CodeHostError, HostRepo
from app.config import GithubSettings, settings

API = "https://api.github.com"
HEADERS = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
MAX_PAGES = 10  # of 100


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
        raise CodeHostError(f"installation token refused: {res.status_code}")
    return res.json()["token"]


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

    async def read_file(self, connection_id: str, repo: str, path: str) -> str | None:
        token = await _installation_token(connection_id, repo, {"contents": "read"})
        async with _client(base_url=API, headers=HEADERS) as client:
            res = await _send(
                client,
                "GET",
                f"/repos/{repo}/contents/{path}",
                headers={"Accept": "application/vnd.github.raw+json", "Authorization": f"Bearer {token}"},
            )
        if res.status_code == 404:
            return None
        if res.status_code != 200:
            raise CodeHostError(f"reading {path} said {res.status_code}")
        return res.text
