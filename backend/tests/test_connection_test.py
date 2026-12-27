"""The worker that opens a real pull request without an agent, against a fake GitHub that remembers."""

import base64
import re

import httpx
import pytest
from test_code_hosts import access, add, app_config, connect, github_says  # noqa: F401
from test_requests import payload, wait

from app import connection_test
from app.code_hosts import github
from app.connection_test import PATH, diff_file, swap_columns
from app.scope import path_problem


def column(field):
    return f"    {{\n      ...fixed,\n      field: '{field}',\n      renderCell: () => (\n        <X\n        />\n      ),\n    }},\n"


FILE = "const columns = [\n" + "".join(map(column, ("subject", "threats", "requestedBy", "status", "action"))) + "  ];\n"


def order(text):
    return re.findall(r"field: '(\w+)'", text)


class FakeGithub:
    def __init__(self):
        self.branches = {"develop": {PATH: FILE}}
        self.pulls, self.commits, self.refuse = [], 0, None

    def __call__(self, req: httpx.Request) -> httpx.Response:
        path, body = req.url.path, req.read()
        data = httpx.Response(200, content=body).json() if body else {}
        if path.endswith("/access_tokens"):
            if self.refuse == "token":
                return httpx.Response(422, json={"message": "The permissions requested are not granted"})
            return httpx.Response(201, json={"token": ",".join(f"{k}:{v}" for k, v in data["permissions"].items())})
        may = req.headers["authorization"]
        if "/git/ref/heads/" in path:
            name = path.split("/heads/")[1]
            return httpx.Response(200, json={"object": {"sha": name}}) if name in self.branches else httpx.Response(404)
        if path.endswith("/git/refs"):
            assert may == "Bearer contents:write"
            self.branches[data["ref"].removeprefix("refs/heads/")] = dict(self.branches[data["sha"]])
            return httpx.Response(201, json={})
        if "/contents/" in path:
            name = path.split("/contents/")[1]
            files = self.branches.get(req.url.params.get("ref") or data.get("branch"), {})
            if req.method == "PUT":
                assert may == "Bearer contents:write" and data["sha"] == str(hash(files[name]))
                files[name] = base64.b64decode(data["content"]).decode()
                self.commits += 1
                return httpx.Response(200, json={})
            if name not in files:
                return httpx.Response(404)
            raw = "raw" in req.headers["accept"]
            return httpx.Response(200, text=files[name]) if raw else httpx.Response(200, json={"sha": str(hash(files[name]))})
        if path.endswith("/pulls"):
            assert "pull_requests:write" in may
            if req.method == "GET":
                return httpx.Response(200, json=[p for p in self.pulls if req.url.params["head"] == f"acme:{p['head']}"])
            if "contents:read" not in may or self.refuse == "pull":  # as GitHub does for private repos
                errors = [{"resource": "PullRequest", "code": "custom", "message": "not all refs are readable"}]
                return httpx.Response(422, json={"message": "Validation Failed", "errors": errors})
            self.pulls.append(data | {"number": 7 + len(self.pulls), "html_url": "https://github.com/acme/web/pull/7"})
            return httpx.Response(201, json=self.pulls[-1])
        raise AssertionError(f"unexpected {req.method} {path}")


@pytest.fixture
def client(sign_in, app_config, github_says, request, monkeypatch):  # noqa: F811
    """Someone whose repo is connected and set to the connection test."""
    c = sign_in(f"{request.node.name}@pr.com")
    c.post("/v1/orgs", json={"name": "Pr"})
    github_says([access("acme/web")])
    connect(c)
    add(c, stagingUrl="staging.acme.app")
    monkeypatch.undo()  # from here on it's the real client, talking to `hub`
    use_worker(c)
    return c


@pytest.fixture
def hub(client, monkeypatch):
    fake, real = FakeGithub(), httpx.AsyncClient
    monkeypatch.setattr(github.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(fake), **kw))
    return fake


def use_worker(c):
    triage = c.get("/v1/repos/acme/web").json()["rules"]["triage"]
    c.patch("/v1/repos/acme/web/rules", json={"triage": triage | {"workerProvider": "connection-test"}})


def send(c, *statuses, text="Swap `these` for @bob, fixes #3"):
    made = c.post("/v1/requests", json=payload(text)).json()
    return wait(c, made["requestId"], *statuses)


def test_opens_a_pull_request(client, hub):
    client.patch("/v1/repos/acme/web/rules", json={"agentsMd": "a\nb", "agentsMdBefore": ""})
    req = send(client, "pr_open", "failed")
    [run] = req["runs"]
    assert run.get("error") is None and req["prNumber"] == 7 and req["prUrl"].endswith("/pull/7") and "previewUrl" not in req
    assert [s["status"] for s in run["steps"]] == ["done"] * 5 and run["steps"][0]["label"] == "Read AGENTS.md, 2 lines"
    assert [c["status"] for c in run["checks"]] == ["passed", "skipped"] and run["cost"] == 0
    assert order(hub.branches[req["branch"]][PATH]) == ["subject", "status", "requestedBy", "threats", "action"]
    assert hub.branches["develop"][PATH] == FILE
    [pull] = hub.pulls
    assert (pull["head"], pull["base"]) == (req["branch"], "develop")
    assert "`Swap 'these' for @bob, fixes #3`" in pull["body"]

    # Again on the same request: same pull request, and no second commit.
    client.post(f"/v1/requests/{req['id']}/followups", json={"text": "More"})
    req = wait(client, req["id"], "pr_open", "failed")
    assert (len(req["runs"]), req["status"], req["prNumber"], len(hub.pulls), hub.commits) == (2, "pr_open", 7, 1, 1)


def test_rules_are_followed(client, hub):
    def failed(**rules):
        client.patch("/v1/repos/acme/web/rules", json=rules)
        [run] = send(client, "pr_open", "failed")["runs"]
        return run["error"]

    limits = {"maxFiles": 5, "maxLines": 3, "maxTries": 3, "maxMinutes": 10}
    assert "The limit is 3." in failed(limits=limits)
    limits["maxLines"] = None
    assert "Never touch" in failed(limits=limits, blockedPaths=["RestoreRequestsV2"])
    assert "outside the paths" in failed(blockedPaths=[], allowedPaths=["src/pages/**"])
    assert hub.pulls == [] and list(hub.branches) == ["develop"]


def test_clear_reasons_when_it_cant(client, hub):
    def error():
        return send(client, "pr_open", "failed")["runs"][0]["error"]

    hub.refuse = "token"
    assert error() == "GitHub refused getting access to acme/web: 422 The permissions requested are not granted"
    hub.refuse = "pull"
    assert error() == "GitHub refused opening the pull request: 422 Validation Failed (not all refs are readable)"
    hub.refuse = None
    hub.branches["develop"][PATH] = swap_columns(FILE)
    assert "already left of Threats on develop" in error()
    hub.branches["develop"][PATH] = "nothing here"
    assert "no longer has" in error()
    del hub.branches["develop"][PATH]
    assert "only works on the RavenMail demo" in error()
    client.post("/v1/repos", json={"id": "acme/typed", "stagingUrl": "typed.app"})
    triage = client.get("/v1/repos/acme/typed").json()["rules"]["triage"] | {"workerProvider": "connection-test"}
    client.patch("/v1/repos/acme/typed/rules", json={"triage": triage})
    made = client.post("/v1/requests", json=payload(repo="acme/typed")).json()
    assert "isn't connected to GitHub" in wait(client, made["requestId"], "failed")["runs"][0]["error"]


def test_cancel_before_the_change(client, hub, monkeypatch):
    monkeypatch.setattr(connection_test, "WAIT_SECONDS", 10)
    made = client.post("/v1/requests", json=payload()).json()
    wait(client, made["requestId"], "running")
    assert client.post(f"/v1/runs/{made['runId']}/cancel").status_code == 200
    assert wait(client, made["requestId"], "cancelled")["runs"][0]["diffFiles"] == []
    assert hub.pulls == [] and list(hub.branches) == ["develop"]


def test_swap_and_diff():
    once = swap_columns(FILE)
    assert swap_columns(once) == once and sorted(once.splitlines()) == sorted(FILE.splitlines())
    crlf = FILE.replace("\n", "\r\n")
    assert swap_columns(crlf) == once.replace("\n", "\r\n")
    diff = diff_file(PATH, FILE, once)
    assert diff["additions"] == diff["deletions"] > 0
    assert {line["kind"] for line in diff["lines"]} == {"added", "removed", "context"}


@pytest.mark.parametrize(
    ("path", "ok"),
    [
        ("src/a/B.tsx", True), ("src/a/b/C.tsx", True), ("lib/x.ts", False), ("package.json", False), ("src/a/package.json", False),
        ("src/a/.env.local", False), (".github/workflows/x.ts", False), ("src/a/../../x.ts", False), ("/src/a/x.ts", False), ("docs/a.ts", True),
    ],
)  # fmt: skip
def test_paths(path, ok):
    rules = {"allowedPaths": ["src/a/**", "docs/"], "blockedPaths": ["package.json", ".github/**", ".env*", " "]}
    assert (path_problem(path, rules) is None) is ok
