import asyncio
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from test_auth_orgs import make_org

from app.code_hosts import HOSTS, Access, CodeHostError, HostRepo, github
from app.config import GithubSettings, settings

CALLBACK = "http://localhost:5183/api/v1/github/callback"
HOST = HOSTS["github"]


@pytest.fixture
def app_config(tmp_path):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = tmp_path / "app.pem"
    pem.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption()
        )
    )
    object.__setattr__(settings, "github", GithubSettings("nudge-test", "cid", "secret", str(pem), CALLBACK))
    yield key.public_key()
    object.__setattr__(settings, "github", None)


def access(*names, id="7", account="acme"):
    return Access(id, account, [HostRepo(n, True, "develop") for n in names])


@pytest.fixture
def github_says(monkeypatch):
    """github_says([access(...)], agents_md="...") sets what the fake GitHub returns."""

    def _set(result, agents_md=None):
        async def read_access(code):
            if isinstance(result, Exception):
                raise result
            return result

        async def read_file(connection_id, repo, path, *, ref=None):
            if isinstance(agents_md, Exception):
                raise agents_md
            return agents_md

        monkeypatch.setattr(HOST, "read_access", read_access)
        monkeypatch.setattr(HOST, "read_file", read_file)

    return _set


def go(client, query="next=/repos?connect=1"):
    """Starts the flow; returns where it went and the state the host would send back."""
    res = client.get(f"/v1/github/start?{query}")
    assert res.status_code == 302, res.text
    url = urlsplit(res.headers["location"])
    return url, parse_qs(url.query)["state"][0]


def back(client, **params):
    return client.get("/v1/github/callback", params=params).headers["location"]


def connect(client):
    return back(client, code="x", state=go(client)[1])


def add(client, name="acme/web", id="7", **extra):
    return client.post("/v1/repos", json={"id": name, "stagingUrl": f"{name.lower().replace('/', '-')}.app", "connection": {"host": "github", "connectionId": id}, **extra})


def accounts(client):
    return client.get("/v1/code-hosts").json()["hosts"][0]["accounts"]


def test_not_configured(sign_in):
    c = sign_in("nogh@gh.com")
    make_org(c)
    assert c.get("/v1/code-hosts").json() == {
        "hosts": [{"id": "github", "name": "GitHub", "configured": False, "accounts": []}]
    }
    assert c.get("/v1/github/start").status_code == 503
    assert c.get("/v1/gitlab/start").status_code == 404


def test_connect_and_pick_a_repo(sign_in, app_config, github_says):
    c = sign_in("ann@gh.com")
    make_org(c)
    github_says([access("acme/web", "acme/docs")], agents_md="# House rules")
    url, state = go(c)
    assert (url.netloc, url.path) == ("github.com", "/login/oauth/authorize")
    assert parse_qs(url.query)["redirect_uri"] == [CALLBACK]
    assert back(c, code="x", state=state) == "http://localhost:5183/repos?connect=1&connected=ok"

    repo = add(c, "Acme/Web", stagingUrl="s.acme.app/*").json()
    assert (repo["id"], repo["codeHost"], repo["defaultBranch"]) == ("acme/web", "github", "develop")
    assert [s["done"] for s in repo["setupSteps"]] == [True, True, False, True]
    assert repo["agentsMd"] == "# House rules"
    assert c.get("/v1/repos/acme/web/agents-md-file").json() == {"text": "# House rules"}
    [account] = accounts(c)
    assert [(r["name"], r["connected"]) for r in account["repos"]] == [("acme/web", True), ("acme/docs", False)]
    assert add(c).status_code == 409


def test_typed_repo_can_be_connected_later(sign_in, app_config, github_says):
    c = sign_in("typed@gh.com")
    make_org(c, repo="acme/web")
    c.patch("/v1/repos/acme/web/setup", json={"stepId": "staging_url", "done": True, "value": "s.acme.app/*"})
    assert c.get("/v1/repos/acme/web/agents-md-file").status_code == 409
    c.patch("/v1/repos/acme/web/rules", json={"agentsMd": "Mine", "agentsMdBefore": ""})
    github_says([access("acme/web")], agents_md="Theirs")
    connect(c)
    repo = add(c, stagingUrl="new.acme.app").json()
    assert repo["agentsMd"] == "Mine"  # what someone wrote here isn't replaced
    assert repo["codeHost"] == "github" and repo["urlPatterns"] == ["new.acme.app"]
    assert len(c.get("/v1/repos").json()["repos"]) == 1


def test_only_your_own_access_counts(sign_in, app_config, github_says):
    ann, eve = sign_in("ann2@gh.com"), sign_in("eve2@gh.com")
    make_org(ann), make_org(eve)
    github_says([access("acme/web")])
    connect(ann)
    # Eve knows the connection id and repo name, but GitHub never said she has access.
    assert accounts(eve) == []
    res = add(eve)
    assert (res.status_code, res.json()["code"]) == (404, "no_access")
    assert eve.get("/v1/repos").json()["repos"] == []
    assert add(ann, "acme/other").status_code == 404
    # Access lost on GitHub is gone after the next refresh.
    github_says([access("beta/app", id="8", account="beta")])
    connect(ann)
    assert add(ann).status_code == 404


def test_first_time_goes_on_to_install(sign_in, app_config, github_says):
    c = sign_in("new@gh.com")
    make_org(c)
    github_says([])
    url = urlsplit(connect(c))
    assert url.path == "/apps/nudge-test/installations/new"
    # Still nothing after installing: stop, don't loop.
    assert back(c, code="x", state=parse_qs(url.query)["state"][0]).endswith("connected=cancelled")
    url, state = go(c, "next=/repos&install=true")
    assert url.path.endswith("/installations/new")
    assert back(c, state=state, setup_action="request").endswith("/repos?connected=requested")


def test_bad_callbacks(sign_in, app_config, github_says):
    c = sign_in("bad@gh.com")
    make_org(c)
    github_says([access("acme/web")])
    assert back(c, code="x", state="y").endswith("/repos?connect=1&connected=state")  # we never started
    go(c)
    assert back(c, code="x", state="wröng").endswith("connected=state")
    _, state = go(c, "next=//evil.com")
    assert back(c, error="access_denied", state=state) == "http://localhost:5183/?connected=cancelled"
    assert accounts(c) == []
    github_says(CodeHostError("down"))
    assert connect(c).endswith("connected=failed")


def test_agents_md_failure_doesnt_block_connecting(sign_in, app_config, github_says):
    c = sign_in("slow@gh.com")
    make_org(c)
    github_says([access("acme/web")], agents_md=CodeHostError("down"))
    connect(c)
    repo = add(c).json()
    assert repo["codeHost"] == "github" and repo["agentsMd"] == ""


def test_members_cant_connect(sign_in, app_config):
    admin, bob = sign_in("boss@gh.com"), sign_in("bob@gh.com")
    make_org(admin)
    admin.post("/v1/members/invites", json={"email": "bob@gh.com", "role": "Reviewer"})
    bob.post(f"/v1/invites/{bob.get('/v1/me').json()['invites'][0]['id']}/accept")
    assert bob.get("/v1/code-hosts").status_code == 403
    assert bob.get("/v1/github/start").status_code == 403


def test_github_client(app_config, monkeypatch):
    """The real client against a fake GitHub: write access only, narrow tokens, a valid signature."""
    seen = {}

    def respond(req: httpx.Request) -> httpx.Response:
        path = req.url.path
        if path == "/login/oauth/access_token":
            return httpx.Response(200, json={"access_token": "u"} if b"code=good" in req.content else {"error": "bad"})
        if path == "/user/installations":
            assert req.headers["authorization"] == "Bearer u"
            on = {"id": 7, "account": {"login": "acme"}, "suspended_at": None}
            return httpx.Response(200, json={"installations": [on, {**on, "id": 9, "suspended_at": "2026-01-01"}]})
        if path == "/user/installations/7/repositories":
            base = {"private": False, "default_branch": "main", "permissions": {"push": True}}
            many = [{**base, "full_name": f"acme/r{i}"} for i in range(100)]
            last = [
                {**base, "full_name": "acme/readonly", "permissions": {"push": False}},
                {**base, "full_name": "acme/old", "archived": True},
                {**base, "full_name": "acme/web"},
            ]
            return httpx.Response(200, json={"repositories": many if req.url.params["page"] == "1" else last})
        if path == "/app/installations/7/access_tokens":
            seen["jwt"] = jwt.decode(req.headers["authorization"][7:], app_config, algorithms=["RS256"])
            seen["body"] = req.read()
            return httpx.Response(201, json={"token": "i"})
        if path == "/repos/acme/web/contents/AGENTS.md":
            assert req.headers["authorization"] == "Bearer i"
            return httpx.Response(200, text="# Hi")
        return httpx.Response(404)

    real = httpx.AsyncClient
    monkeypatch.setattr(github.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(respond), **kw))
    [found] = asyncio.run(HOST.read_access("good"))
    names = [r.name for r in found.repos]
    assert found.connection_id == "7" and len(names) == 101 and names[-1] == "acme/web"
    with pytest.raises(CodeHostError):
        asyncio.run(HOST.read_access("stale"))
    assert asyncio.run(HOST.read_file("7", "acme/web", "AGENTS.md")) == "# Hi"
    assert asyncio.run(HOST.read_file("7", "acme/web", "NOPE.md")) is None
    assert seen["jwt"]["iss"] == "cid"
    assert seen["body"] == b'{"repositories":["web"],"permissions":{"contents":"read"}}'
