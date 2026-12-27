"""
The Nudge agent for real: Docker, OpenCode and the API, with a scripted model and a fake GitHub.
Tests that need Docker are skipped when it isn't running.
"""

import asyncio
import io
import json
import subprocess
import tarfile
import threading
import time
from dataclasses import replace
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx
import pytest
from test_code_hosts import access, add, app_config, connect, github_says  # noqa: F401
from test_requests import payload

from app import runner
from app.agent import models, sandbox
from app.agent.models import Price, Usage
from app.agent.worker import split_title
from app.code_hosts import github
from app.harness import RunContext


def ask_docker(*args):
    return subprocess.run(["docker", *args], capture_output=True, text=True, check=False)


docker = pytest.mark.skipif(ask_docker("info").returncode != 0, reason="Docker isn't running")

MODEL = "deepseekv4.1-flash-1214"
SECRET = "sk-test-never-in-the-sandbox"
FILES = {
    "src/A.tsx": "export function A() {\n  return <button>Hello</button>;\n}\n",
    "src/Page.tsx": "import { A } from './A';\nexport const Page = () => <A />;\n",
    "lib/other.ts": "export const other = 1;\n",
    "package.json": '{"name": "demo", "private": true}\n',
    ".env": "SECRET=1\n",
}
ELEMENT = {"source": "src/A.tsx:2:10", "selector": "#a", "tag": "button", "rect": {"x": 0, "y": 0, "w": 1, "h": 1}}


def edit(old, new, path="src/A.tsx"):
    return ["edit", {"path": path, "oldString": old, "newString": new}]


def shell(line):
    return ["shell", {"command": line}]


def ask(text, *options):
    q = {"header": "Q", "question": text, "options": [{"label": o, "description": o} for o in options]}
    return ["question", {"questions": [q]}]


DONE = "Say hi\n\nChanged the button's text."


class FakeModel:
    """Answers with the next step of a script: (text, [tool calls]). Remembers what it was sent."""

    def __init__(self):
        self.steps, self.seen, self.keys, self.calls = [], [], set(), 0
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                fake.keys.add(self.headers["api-subscription-key"])
                fake.calls += 1
                text, calls = "A title", []
                if body.get("tools"):
                    fake.seen.append(body)
                    text, calls = fake.steps.pop(0) if fake.steps else ("Out of script\n\nNothing left.", [])
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()

                def send(delta, finish=None, **more):
                    choices = [] if delta is None else [{"index": 0, "delta": delta, "finish_reason": finish}]
                    chunk = {"id": "x", "object": "chat.completion.chunk", "created": 1, "model": MODEL, "choices": choices}
                    self.wfile.write(f"data: {json.dumps(chunk | more)}\n\n".encode())

                send({"role": "assistant", "reasoning_content": "Thinking about it."})
                if text:
                    send({"content": text})
                for i, (name, args) in enumerate(calls):
                    function = {"name": name, "arguments": json.dumps(args)}
                    send({"tool_calls": [{"index": i, "id": f"c{len(fake.seen)}_{i}", "type": "function", "function": function}]})
                send({}, "tool_calls" if calls else "stop")
                details = {"prompt_tokens_details": {"cached_tokens": 400}, "completion_tokens_details": {"reasoning_tokens": 20}}
                send(None, usage={"prompt_tokens": 1000, "completion_tokens": 50, "total_tokens": 1050, **details})
                self.wfile.write(b"data: [DONE]\n\n")

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(("0.0.0.0", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def last_text(self, back=1):
        """The newest thing it was told, as plain text."""
        return json.dumps(self.seen[-back]["messages"][-1])


class FakeRepo:
    """The parts of GitHub's API the agent uses, with real commits and trees."""

    def __init__(self):
        self.commits = {"c0": FILES}
        self.trees = {}
        self.branches = {"develop": "c0"}
        self.pulls = []

    def tree_id(self, files):
        found = "t" + str(hash(json.dumps(files, sort_keys=True)))
        self.trees[found] = files
        return found

    def __call__(self, req: httpx.Request) -> httpx.Response:
        path, data = req.url.path.removeprefix("/repos/acme/web/"), json.loads(req.read() or "{}")
        match req.method, path.split("/"):
            case "POST", [*_, "access_tokens"]:
                return httpx.Response(201, json={"token": "t"})
            case "GET", ["git", "ref", "heads", *name]:
                sha = self.branches.get("/".join(name))
                return httpx.Response(200, json={"object": {"sha": sha}}) if sha else httpx.Response(404)
            case "GET", ["tarball", sha]:
                return httpx.Response(200, content=tarball(self.commits[sha]))
            case "GET", ["git", "commits", sha]:
                return httpx.Response(200, json={"tree": {"sha": self.tree_id(self.commits[sha])}})
            case "POST", ["git", "trees"]:
                files = dict(self.trees[data["base_tree"]])
                for f in data["tree"]:
                    if "content" in f:
                        files[f["path"]] = f["content"]
                    else:
                        del files[f["path"]]
                return httpx.Response(201, json={"sha": self.tree_id(files)})
            case "POST", ["git", "commits"]:
                sha = f"c{len(self.commits)}"
                self.commits[sha] = self.trees[data["tree"]]
                return httpx.Response(201, json={"sha": sha})
            case "POST", ["git", "refs"]:
                self.branches[data["ref"].removeprefix("refs/heads/")] = data["sha"]
                return httpx.Response(201, json={})
            case "PATCH", ["git", "refs", "heads", *name]:
                self.branches["/".join(name)] = data["sha"]
                return httpx.Response(200, json={})
            case "GET", ["pulls"]:
                return httpx.Response(200, json=[p for p in self.pulls if req.url.params["head"] == f"acme:{p['head']}"])
            case "POST", ["pulls"]:
                self.pulls.append(data | {"number": 7, "html_url": "https://github.com/acme/web/pull/7"})
                return httpx.Response(201, json=self.pulls[-1])
        raise AssertionError(f"unexpected {req.method} {req.url.path}")


def tarball(files):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as tar:
        for name, text in files.items():
            info = tarfile.TarInfo(f"acme-web-c0/{name}")
            info.size, info.mode = len(text.encode()), 0o644
            tar.addfile(info, io.BytesIO(text.encode()))
    return out.getvalue()


@pytest.fixture
def model(monkeypatch):
    fake = FakeModel()
    url = f"http://host.docker.internal:{fake.server.server_port}/v1"
    monkeypatch.setitem(models.MODELS, MODEL, replace(models.MODELS[MODEL], base_url=url, key_env="NUDGE_TEST_KEY"))
    monkeypatch.setenv("NUDGE_TEST_KEY", SECRET)
    yield fake
    fake.server.shutdown()


@pytest.fixture
def client(sign_in, app_config, github_says, request):  # noqa: F811
    c = sign_in(f"{request.node.name}@agent.com")
    c.post("/v1/orgs", json={"name": "Agent"})
    github_says([access("acme/web")])
    connect(c)
    add(c, stagingUrl="staging.acme.app")
    rules(c)
    return c


@pytest.fixture
def hub(client, monkeypatch):
    fake, real = FakeRepo(), httpx.AsyncClient
    monkeypatch.setattr(github.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(fake), **kw))
    return fake


def rules(c, checks=(), **over):
    triage = c.get("/v1/repos/acme/web").json()["rules"]["triage"] | {"workerProvider": "custom", "agentModel": MODEL}
    limits = {"maxFiles": 5, "maxLines": 80, "maxTries": 3, "maxMinutes": 10}
    checks = [{"id": f"check-{i}", "label": f"Check {i}", "command": line, "enabled": True} for i, line in enumerate(checks)]
    body = {"allowedPaths": ["src/**"], "blockedPaths": [".env*"], "limits": limits, "checks": checks, "triage": triage}
    res = c.patch("/v1/repos/acme/web/rules", json=body | over)
    assert res.status_code == 200, res.text


def send(c, text="Say hi"):
    made = c.post("/v1/requests", json=payload(notes=[{"kind": "element", "text": text, "element": ELEMENT}]))
    assert made.status_code in (200, 201, 202), made.text
    return made.json()


def wait(c, request_id, *statuses, seconds=60):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        req = c.get(f"/v1/requests/{request_id}").json()
        if req["status"] in statuses:
            return req
        time.sleep(0.1)
    raise AssertionError(f"stuck in {req['status']}")


def chat(c, run_id, after=0):
    return c.get(f"/v1/runs/{run_id}/messages?after={after}").json()


def log(c, run_id):
    return c.get(f"/v1/runs/{run_id}/sandbox").json()["events"]


def left_over():
    listing = [["ps", "-aq"], ["network", "ls", "-q"]]
    return [out for args in listing if (out := ask_docker(*args, "--filter", f"label={sandbox.OWNER}").stdout)]


def gone():
    """The machine is removed just after the run's last status is saved."""
    end = time.monotonic() + 10
    while left_over() and time.monotonic() < end:
        time.sleep(0.2)
    return not left_over()


@docker
def test_from_note_to_pull_request(client, hub, model):
    rules(client, checks=["! grep '>Hi<' src/A.tsx", "grep -q never lib/other.ts"])
    model.steps = [
        ("I'll look first.", [["read", {"path": "src/A.tsx"}]]),
        ("", [edit("Hello", "Hi"), shell("echo secret=$MODEL_API_KEY; env; ls -a; cat /proc/1/environ; exit 3")]),
        (DONE, []),
        ("", [edit("Hi", "Hi there")]),
        ("Say hi there @bob\n\nChanged the text, fixes #3.", []),
    ]
    made = send(client)
    req = wait(client, made["requestId"], "pr_open", "failed", "waiting_for_input")
    [run] = req["runs"]
    assert run.get("error") is None and req["status"] == "pr_open", run
    assert [s["status"] for s in run["steps"]] == ["done"] * 5
    assert [c["status"] for c in run["checks"]] == ["passed", "passed", "skipped"]  # the last one never passed

    files = hub.commits[hub.branches[req["branch"]]]
    assert files == FILES | {"src/A.tsx": FILES["src/A.tsx"].replace("Hello", "Hi there")}
    [pull] = hub.pulls
    assert pull["title"] == "Say hi there @\u200bbob" and "fixes #\u200b3" in pull["body"] and pull["base"] == "develop"

    # What the model was told, first and after the failed check.
    first = json.dumps(model.seen[0]["messages"])
    for wanted in ("1. Say hi", "src/A.tsx:2:10", "2:   return <button>Hello", "Imported by: src/Page.tsx", "Allowed: `src/**`"):
        assert wanted in first, wanted
    assert "Check 0 failed" in model.last_text(back=2)

    # The chat, and what it cost: 5 calls, and one where OpenCode names its chat, of 600 fresh, 400 cached and 50 out.
    saved = chat(client, run["id"])
    roles = [m["role"] for m in saved["messages"]]
    assert roles == ["user", "ai", "tool_call", "tool_result", "ai", *["tool_call", "tool_result"] * 2, "ai", "user", "ai", "tool_call", "tool_result", "ai"]
    assert [m["position"] for m in saved["messages"]] == list(range(1, len(roles) + 1))
    assert chat(client, run["id"], after=len(roles) - 1)["messages"] == saved["messages"][-1:]
    assert [c["finishReason"] for c in saved["modelCalls"]].count("outside the chat") == 1 and len(saved["modelCalls"]) == 6
    assert {c["tokensCached"] for c in saved["modelCalls"]} == {400}
    each = (600 * 14 + 400 * 0.25 + 50 * 55) / 1e6
    assert saved["modelCalls"][0]["cost"] == pytest.approx(each) and run["cost"] == pytest.approx(6 * each, abs=1e-6)
    assert (run["tokensIn"], run["tokensOut"], run["costKnown"], run["currency"]) == (6000, 300, True, "INR")

    # The sandbox log, with no secret in it.
    events = log(client, run["id"])
    kinds = [e["kind"] for e in events]
    assert kinds[:4] == ["created", "code_loaded", "install", "network_off"]
    command = next(e for e in events if e["kind"] == "command")
    assert command["exitCode"] == 3 and "PATH=" in command["output"] and command["callId"]
    assert next(e for e in events if e["kind"] == "file_changed")["detail"].endswith("src/A.tsx")
    assert ".env\n" not in command["output"]
    assert SECRET not in json.dumps([events, saved]) and model.keys == {SECRET}
    assert gone() and log(client, run["id"])[-1]["kind"] == "removed"

    # A follow-up builds on the branch and knows what was done.
    model.steps = [("", [edit("Hi there", "Hi there!")]), ("Louder\n\nAdded a mark.", [])]
    client.post(f"/v1/requests/{req['id']}/followups", json={"text": "Louder"})
    req = wait(client, req["id"], "pr_open", "failed")
    assert len(req["runs"]) == 2 and len(hub.pulls) == 1, req["runs"]
    assert "Hi there!" in hub.commits[hub.branches[req["branch"]]]["src/A.tsx"]


@docker
def test_the_rules_hold(client, hub, model):
    model.steps = [
        ("", [edit("other = 1", "other = 2", "lib/other.ts")]),
        (
            "",
            [
                shell("sed -i s/1/3/ lib/other.ts; echo x > lib/new.ts; ln -s /etc/passwd src/link; rm package.json; echo S=2 > src/.env"),
                shell("curl -sm 3 https://example.com; node -e \"fetch('http://model:8080/v1/chat/completions', {method: 'POST', body: '{\\\"model\\\": \\\"other\\\"}'}).then(r => console.log('status', r.status))\""),
                edit("Hello", "Hi"),
            ],
        ),
        (DONE, []),
        ("Say hi\n\nOnly the button now.", []),
    ]
    made = send(client)
    req = wait(client, made["requestId"], "pr_open", "failed", "waiting_for_input")
    assert req["status"] == "pr_open", req["runs"][0]
    files = hub.commits[hub.branches[req["branch"]]]
    assert files == FILES | {"src/A.tsx": FILES["src/A.tsx"].replace("Hello", "Hi")}

    results = [m for m in chat(client, made["runId"])["messages"] if m["role"] == "tool_result"]
    assert not results[0]["ok"] and "policy" in results[0]["text"].lower()
    assert "status 403" in " ".join(r["text"] for r in results)  # commands run side by side, so in any order
    undone = " ".join(e["detail"] for e in log(client, made["runId"]) if e["kind"] == "change_undone")
    for path in ("lib/other.ts", "lib/new.ts", "src/link", "package.json", "src/.env"):
        assert path in undone, path
    assert "were undone" in model.last_text()


@docker
def test_a_question_waits_for_an_answer(client, hub, model, sign_in):
    model.steps = [("", [edit("Hello", "Hi")]), ("Not sure.", [ask("Which one?", "This", "All")])]
    made = send(client)
    url = f"/v1/runs/{made['runId']}"
    req = wait(client, made["requestId"], "waiting_for_input", "failed")
    [run] = req["runs"]
    question = run["question"]
    assert (question["text"], question["options"]) == ("Which one?", ["This", "All"])
    assert gone() and hub.pulls == []
    assert '"type": "question"' in client.get(f"{url}/events").text.replace('":"', '": "')  # and the stream ended

    # Nobody else's, no second run, and a restart leaves it alone.
    stranger = sign_in("stranger@agent.com")
    stranger.post("/v1/orgs", json={"name": "Stranger"})
    answer = {"questionId": question["id"], "text": "Only this one"}
    assert stranger.post(f"{url}/answer", json=answer).status_code == 404
    assert stranger.get(f"{url}/messages").status_code == stranger.get(f"{url}/sandbox").status_code == 404
    assert client.post(f"/v1/requests/{req['id']}/rerun").json()["code"] == "run_waiting"
    client.portal.call(runner.recover)
    assert client.get(f"/v1/requests/{req['id']}").json()["status"] == "waiting_for_input"
    assert client.post(f"{url}/answer", json=answer | {"questionId": "old"}).status_code == 409

    model.steps = [("", [edit(">Hi<", ">Hi, one<")]), (DONE, [])]
    assert client.post(f"{url}/answer", json=answer).json()["status"] == "running"
    assert client.post(f"{url}/answer", json=answer).status_code == 409
    req = wait(client, made["requestId"], "pr_open", "failed", "waiting_for_input")
    [run] = req["runs"]
    assert req["status"] == "pr_open" and "question" not in run, run
    assert "Hi, one" in hub.commits[hub.branches[req["branch"]]]["src/A.tsx"]  # the edit from before is still there
    told = json.dumps(model.seen[-1]["messages"])
    assert "1. Say hi" in told and "Only this one" in told  # it remembers the whole chat
    [said] = [m for m in chat(client, made["runId"])["messages"] if m.get("answerTo")]
    assert said["text"] == "Only this one" and said["by"]
    assert run["tokensIn"] == 1000 * model.calls and model.calls > 4  # every call is counted once, titles too


@docker
def test_no_change_asks_what_to_do(client, hub, model):
    model.steps = [("It already says hi.", [])]
    made = send(client)
    [run] = wait(client, made["requestId"], "waiting_for_input", "failed")["runs"]
    assert "It already says hi." in run["question"]["text"]
    assert client.post(f"/v1/runs/{run['id']}/cancel").status_code == 200
    assert wait(client, made["requestId"], "cancelled") and gone()


@docker
def test_carries_on_after_a_restart(client, hub, model, monkeypatch):
    monkeypatch.setattr("app.agent.worker.SAVE_EVERY", 0)
    model.steps = [("", [edit("Hello", "Hi")]), ("", [shell("sleep 30")])]
    made = send(client)
    end = time.monotonic() + 40
    while len(model.seen) < 2 and time.monotonic() < end:
        time.sleep(0.1)
    time.sleep(1)
    client.portal.call(runner.shutdown)
    assert client.get(f"/v1/requests/{made['requestId']}").json()["status"] == "running"
    model.steps = [(DONE, [])]
    client.portal.call(runner.recover)
    req = wait(client, made["requestId"], "pr_open", "failed", "waiting_for_input")
    assert req["status"] == "pr_open", req["runs"][0]
    assert ">Hi<" in hub.commits[hub.branches[req["branch"]]]["src/A.tsx"]
    assert "interrupted" in json.dumps(model.seen[-1]["messages"])


@docker
def test_cancel_and_limits(client, hub, model):
    model.steps = [("", [shell("sleep 30")])]
    made = send(client)
    end = time.monotonic() + 40
    while not model.seen and time.monotonic() < end:
        time.sleep(0.1)
    assert client.post(f"/v1/runs/{made['runId']}/cancel").status_code == 200
    assert gone() and log(client, made["runId"])[-1]["kind"] == "removed"

    # Too big every time: it gets told, then gives up.
    rules(client, limits={"maxFiles": 5, "maxLines": 1, "maxTries": 2, "maxMinutes": 10})
    model.steps = [("", [edit("Hello", "Hi")]), (DONE, []), (DONE, [])]
    [run] = wait(client, send(client)["requestId"], "failed", "pr_open")["runs"]
    assert "2 tries" in run["error"] and "The limit is 1." in run["error"] and hub.pulls == []

    # A limit in dollars doesn't count rupees. One in rupees does, and then it never calls the model.
    assert client.get("/v1/settings").json()["budget"]["usedThisMonth"].keys() == {"INR"}
    budget = {"monthlyLimit": 0.01, "pauseAtLimit": True}
    model.steps = [(DONE, [])]
    client.patch("/v1/settings", json={"budget": budget | {"currency": "USD"}})
    calls = model.calls
    wait(client, send(client)["requestId"], "waiting_for_input", "failed")
    assert model.calls > calls
    assert client.patch("/v1/settings", json={"budget": budget | {"currency": "INR"}}).json()["budget"]["currency"] == "INR"
    before = len(model.seen)
    [run] = wait(client, send(client)["requestId"], "failed", "pr_open")["runs"]
    assert "budget of ₹0.01" in run["error"] and len(model.seen) == before


def test_a_missing_key_says_so(client, hub, monkeypatch):
    monkeypatch.setitem(models.MODELS, MODEL, replace(models.MODELS[MODEL], key_env="NUDGE_NO_SUCH_KEY"))
    [run] = wait(client, send(client)["requestId"], "failed")["runs"]
    assert "NUDGE_NO_SUCH_KEY isn't set" in run["error"]


def test_cost():
    model, usage = models.MODELS[MODEL], Usage(1_000_000, 0, 1_000_000, 0)
    price, amount = models.cost(model, usage, date(2026, 12, 31))
    assert (amount, price["currency"], price["estimated"]) == (69, "INR", False)
    assert models.cost(model, usage, date(2027, 1, 1))[0]["estimated"]
    assert models.cost(replace(model, price=None), usage) == (None, None)
    price, amount = models.cost(replace(model, price=Price("USD", 1, 1, 2)), usage)
    assert (amount, price["currency"]) == (3, "USD")


def test_title():
    ctx = RunContext("a/b", 12, "b", None, [], MODEL, {}, "", None, None, "main")
    assert split_title("## Swap columns\n\nMoved it.", ctx) == ("Swap columns", "Moved it.")
    assert split_title("", ctx) == ("UI fix for request 12", "")
    title, summary = split_title("word " * 40, ctx)
    assert len(title) <= 70 and summary.startswith("word word")


def test_output_is_clipped():
    text, cut = sandbox.clip("a" * 60 + "b" * 60, 100)
    assert cut and text.startswith("a" * 50) and text.endswith("b" * 50) and "20 characters left out" in text
    assert asyncio.run(sandbox.docker("version", "--format", "x")).code in (0, 1)


@docker
def test_a_box_leads_to_the_file_that_ties_it_together(client, hub, model):
    cells = {f"src/cells/{n}.tsx": f"export const {n} = () => <td>{n}</td>;\n" for n in ("Name", "Status", "Time")}
    uses = "".join(f"import {{ {n} }} from '../cells/{n}';\n" for n in ("Name", "Status", "Time"))
    hub.commits["c0"] = FILES | cells | {
        "src/billing/BillingColumns.tsx": uses + "export const columns = [Name, Status, Time];\n",
        "src/other/OtherColumns.tsx": uses + "export const others = [Name, Status, Time];\n",
    }  # fmt: skip
    model.steps = [("Nothing to do.", [])]
    inside = [{"source": f"{path}:1:30", "tag": "td", "text": "x"} for path in cells]
    note = {"kind": "box", "text": "Swap these", "box": ELEMENT["rect"], "elementsInside": inside}
    made = client.post("/v1/requests", json=payload(notes=[note])).json()  # on /settings/billing
    wait(client, made["requestId"], "waiting_for_input", "failed")
    told = chat(client, made["runId"])["messages"][0]["text"]
    around = told.split("## Code around the notes")[1]
    assert around.strip().startswith("### src/billing/BillingColumns.tsx\nUses 3 of the files in the notes: Name.tsx, Status.tsx, Time.tsx.")
    assert "export const columns" in around and "export const others" not in around
    assert all(f"### {path}" in around for path in cells)
