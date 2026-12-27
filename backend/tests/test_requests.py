import asyncio
import json
import time

import psycopg
import pytest
from conftest import TEST_URL

from app import harness, live, runner
from app.agent.store import Feed

ELEMENT = {"source": "src/A.tsx:12:3", "selector": "#a", "tag": "button", "rect": {"x": 0, "y": 0, "w": 1, "h": 1}}


def payload(text="Padding is cramped", **over):
    return {
        "repo": "acme/web",
        "pageUrl": "https://staging.acme.app/settings/billing?x=1",
        "build": {"sha": "abcdef1", "env": "staging"},
        "viewport": {"width": 1440, "height": 900, "dpr": 2},
        "screenshotKey": "shot",
        "notes": [{"kind": "element", "text": text, "element": ELEMENT}],
        **over,
    }


@pytest.fixture
def client(sign_in, request):
    c = sign_in(f"{request.node.name}@req.com")
    c.post("/v1/orgs", json={"name": "Req"})
    c.post("/v1/repos", json={"id": "acme/web", "stagingUrl": "staging.acme.app/*"})
    return c


def wait(c, request_id, *statuses):
    for _ in range(200):
        req = c.get(f"/v1/requests/{request_id}").json()
        if req["status"] in statuses:
            return req
        time.sleep(0.02)
    raise AssertionError(f"stuck in {req['status']}")


def test_new_org_starts_empty(sign_in):
    c = sign_in("empty@req.com")
    c.post("/v1/orgs", json={"name": "Empty"})
    assert c.get("/v1/repos").json()["repos"] == []
    res = c.get("/v1/requests").json()
    assert res["requests"] == []
    assert res["metrics"] == {"mergedWithoutEditsPct": 0, "medianRunSec": 0, "openRequests": 0, "sentToHuman": 0}


def test_metrics_and_filters(client):
    ids = [client.post("/v1/requests", json=payload(t)).json()["requestId"] for t in ("One", "Two", "Redesign it")]
    for i in ids:
        wait(client, i, "pr_open", "needs_human")
    client.post(f"/v1/requests/{ids[0]}/merge")
    res = client.get("/v1/requests?repo=acme/web&filter=needs_review").json()
    assert [r["number"] for r in res["requests"]] == [3, 2]
    assert res["metrics"] == {"mergedWithoutEditsPct": 100, "medianRunSec": 125, "openRequests": 1, "sentToHuman": 1}


def test_full_run_then_followup_then_merge(client):
    made = client.post("/v1/requests", json=payload()).json()
    assert (made["requestNumber"], made["request"]["pagePath"]) == (1, "/settings/billing")
    req = wait(client, made["requestId"], "pr_open")
    [run] = req["runs"]
    assert [s["status"] for s in run["steps"]] == ["done"] * 7
    assert run["diffFiles"][0]["path"] == "src/A.tsx" and len(run["checks"]) == 4 and (run["cost"], run["currency"]) == (0.27, "USD")
    assert client.get("/v1/settings").json()["budget"]["usedThisMonth"]["USD"] >= 0.27
    assert len(client.get("/v1/requests?filter=mine").json()["requests"]) == 1

    # The event stream replays everything, and resumes after Last-Event-ID.
    text = client.get(f"/v1/runs/{made['runId']}/events").text
    events = [json.loads(line[6:]) for line in text.splitlines() if line.startswith("data: ")]
    statuses = [e["data"]["status"] for e in events if e["type"] == "status"]
    assert statuses == ["triaging", "running", "checking", "pr_open"] and events[-1]["type"] == "done"
    rest = client.get(f"/v1/runs/{made['runId']}/events", headers={"Last-Event-ID": str(events[-2]["id"])}).text
    assert rest.count("data: ") == 1

    assert client.post(f"/v1/requests/{req['id']}/followups", json={"text": "  "}).status_code == 422
    assert client.post(f"/v1/requests/{req['id']}/followups", json={"text": "Bigger"}).status_code == 202
    req = wait(client, req["id"], "pr_open")
    assert len(req["runs"]) == 2 and req["notes"][-1]["kind"] == "followup"

    merged = client.post(f"/v1/requests/{req['id']}/merge").json()
    assert merged["status"] == "merged" and merged["mergedBy"]
    assert client.post(f"/v1/requests/{req['id']}/merge").status_code == 409
    assert client.post(f"/v1/requests/{req['id']}/rerun").status_code == 409


def test_too_big_goes_to_a_person(client):
    made = client.post("/v1/requests", json=payload("Redesign the page")).json()
    req = wait(client, made["requestId"], "needs_human")
    assert req["triage"]["verdict"] == "needs_human"
    assert client.post(f"/v1/requests/{req['id']}/merge").status_code == 409


def test_cancel_and_no_double_runs(client, monkeypatch):
    monkeypatch.setattr(harness, "STEP_SECONDS", 0.3)
    made = client.post("/v1/requests", json=payload()).json()
    wait(client, made["requestId"], "triaging", "running")
    assert client.post(f"/v1/requests/{made['requestId']}/rerun").json()["code"] == "run_active"
    res = client.post(f"/v1/requests/{made['requestId']}/followups", json={"text": "more"})
    assert res.status_code == 409
    assert client.post(f"/v1/runs/{made['runId']}/cancel").status_code == 200
    assert client.post(f"/v1/runs/{made['runId']}/cancel").status_code == 409
    time.sleep(0.5)
    req = client.get(f"/v1/requests/{made['requestId']}").json()
    assert req["status"] == "cancelled" and len(req["runs"]) == 1 and len(req["notes"]) == 1


def test_time_counts_on_between_reports(client, monkeypatch):
    monkeypatch.setattr(harness, "STEP_SECONDS", 0.5)
    made = client.post("/v1/requests", json=payload()).json()
    run = wait(client, made["requestId"], "running")["runs"][0]
    assert run["elapsedAt"] >= run["startedAt"]
    [listed] = [r for r in client.get("/v1/requests").json()["requests"] if r["id"] == made["requestId"]]
    assert "elapsedAt" in listed["runs"][0]
    with psycopg.connect(TEST_URL) as conn:  # as if the last report was a minute ago
        conn.execute("update run_events set at = at - interval '1 minute' where run_id = %s", (made["runId"],))
    before = client.get(f"/v1/runs/{made['runId']}").json()["run"]["elapsedSec"]
    assert client.post(f"/v1/runs/{made['runId']}/cancel").status_code == 200
    run = client.get(f"/v1/runs/{made['runId']}").json()["run"]
    assert "elapsedAt" not in run  # nothing is working, so nothing ticks
    assert 55 <= run["elapsedSec"] - before <= 65


def test_retry_creates_one_request(client):
    headers = {"Idempotency-Key": "k1"}
    a = client.post("/v1/requests", json=payload(), headers=headers).json()
    b = client.post("/v1/requests", json=payload(), headers=headers).json()
    assert (a["requestId"], a["runId"]) == (b["requestId"], b["runId"])
    assert client.post("/v1/requests", json=payload()).json()["requestNumber"] == a["requestNumber"] + 1


def test_edit_and_box_notes(client):
    change = {"property": "padding", "from": "space-1", "to": "space-3"}
    plain = {"property": "margin", "from": "0px", "to": "8px", "isToken": False}
    notes = [
        {"kind": "edit", "scope": "instance", "element": ELEMENT, "changes": [change, plain]},
        {"kind": "box", "text": "Low", "box": ELEMENT["rect"], "elementsInside": []},
    ]
    made = client.post("/v1/requests", json=payload(notes=notes)).json()
    assert made["request"]["title"] == "Update padding: space-1 → space-3, margin: 0px → 8px"
    assert made["request"]["notes"][0]["payload"]["changes"][0]["from"] == "space-1"
    diff = wait(client, made["requestId"], "pr_open")["runs"][0]["diffFiles"]
    assert [x["text"] for x in diff[0]["lines"][1:4:2]] == ["padding: var(--space-3);", "margin: 8px;"]


def test_edits_for_a_class(client):
    padding = {"property": "padding", "from": "4px", "to": "8px", "isToken": False}
    added = {"property": "class", "from": "btn", "to": "btn btn-lg", "isToken": False}
    note = {"kind": "edit", "scope": "class", "className": "btn-lg", "element": ELEMENT, "changes": [padding, added]}
    made = client.post("/v1/requests", json=payload(notes=[note])).json()
    saved = made["request"]["notes"][0]["payload"]
    assert (saved["scope"], saved["className"]) == ("class", "btn-lg")
    diff = wait(client, made["requestId"], "pr_open")["runs"][0]["diffFiles"]
    assert [x["text"] for x in diff[0]["lines"][1::2]] == ["padding: 8px;", 'className="btn btn-lg"']
    del note["className"]
    assert client.post("/v1/requests", json=payload(notes=[note])).status_code == 422
    assert client.post("/v1/requests", json=payload(notes=[{**note, "scope": "instance", "className": "x"}])).status_code == 422


def test_plain_address_covers_its_pages(client):
    client.post("/v1/repos", json={"id": "acme/local", "stagingUrl": "http://localhost:3000/"})

    def matched(url):
        return client.get("/v1/repos/resolve", params={"url": url}).json()["matched"]

    assert matched("http://localhost:3000") and matched("http://localhost:3000/a/b?c") and matched("http://localhost:3000?x=1")
    assert not matched("http://localhost:30001/a") and not matched("http://localhost:4000/")


def test_every_address_belongs_to_one_repo(client):
    def add(name, address):
        return client.post("/v1/repos", json={"id": name, "stagingUrl": address})

    def owner(url):
        repo = client.get("/v1/repos/resolve", params={"url": url}).json()["repo"]
        return repo and repo["id"]

    assert client.post("/v1/repos", json={"id": "acme/none"}).status_code == 422
    for bad in ("", "  ", "*", "*/*", "https://", "not an address", "*:3000"):
        assert add("acme/none", bad).json()["code"] == "bad_address", bad
    taken = add("acme/copy", "https://STAGING.acme.app/")  # the fixture's repo has staging.acme.app/*
    assert taken.status_code == 409 and "acme/web" in taken.json()["error"]
    assert add("acme/admin", "https://staging.acme.app/admin/").json()["urlPatterns"] == ["staging.acme.app/admin"]
    assert owner("https://staging.acme.app/admin/users") == "acme/admin"
    assert owner("https://staging.acme.app/administrator") == owner("https://staging.acme.app/x") == "acme/web"

    def move(value):
        return client.patch("/v1/repos/acme/admin/setup", json={"stepId": "staging_url", "done": True, "value": value})

    assert move("staging.acme.app").json()["code"] == "address_taken"
    assert move("").json()["code"] == "bad_address"
    assert move("localhost:3000").json()["urlPatterns"] == ["localhost:3000"]
    assert owner("https://staging.acme.app/admin/users") == "acme/web" and owner("http://localhost:3000/a") == "acme/admin"


def test_bad_requests(client):
    assert client.post("/v1/requests", json=payload(repo="no/such")).status_code == 404
    assert client.post("/v1/requests", json=payload(notes=[])).status_code == 422


def test_repo_lifecycle(client):
    assert client.post("/v1/repos", json={"id": "nope", "stagingUrl": "x.app"}).status_code == 422
    assert client.post("/v1/repos", json={"id": "ACME/web", "stagingUrl": "x.app"}).status_code == 409
    repo = client.post("/v1/repos", json={"id": "acme/new", "stagingUrl": "https://new.acme.app/*"}).json()
    assert repo["status"] == "setting_up"
    client.patch("/v1/repos/acme/new/setup", json={"stepId": "github_app", "done": True})
    repo = client.patch("/v1/repos/acme/new/rules", json={"agentsMd": "# Hi", "agentsMdBefore": ""}).json()
    assert repo["status"] == "setting_up" and repo["sourceLabels"] is None

    def check(found, page="https://new.acme.app/a?token=secret"):
        sent = client.post("/v1/repos/acme/new/source-check", json={"pageUrl": page, "found": found})
        return sent.status_code, client.get("/v1/repos/acme/new").json()

    assert check(True, "https://elsewhere.app/")[0] == 409
    code, repo = check(False)
    assert code == 204 and repo["status"] == "setting_up"
    assert not repo["sourceLabels"]["found"] and repo["sourceLabels"]["page"] == "new.acme.app/a"
    repo = check(True)[1]
    assert repo["status"] == "ready" and repo["sourceLabels"]["found"]
    assert client.get("/v1/repos/resolve", params={"url": "https://new.acme.app/a?b"}).json()["ready"]
    assert not client.get("/v1/repos/resolve", params={"url": "https://newXacme.app/a"}).json()["matched"]

    rules = repo["rules"] | {"allowedPaths": ["x/**"]}
    saved = client.patch("/v1/repos/acme/new/rules", json=rules).json()["rules"]
    assert saved == rules  # nothing dropped or renamed on the way through
    moved = client.patch("/v1/repos/acme/new/setup", json={"stepId": "staging_url", "done": True, "value": "new2.acme.app"})
    assert moved.json()["sourceLabels"] is None  # not checked there yet
    bad = client.post("/v1/repos/acme/new/tokens", json={"content": "{", "kind": "json"})
    assert bad.status_code == 400 and "not valid JSON" in bad.json()["error"]
    good = client.post("/v1/repos/acme/new/tokens", json={"content": "--space-1: 4px;", "kind": "css"})
    assert good.json()["count"] == 1


def test_agents_md(client):
    def save(text, before):
        return client.patch("/v1/repos/acme/web/rules", json={"agentsMd": text, "agentsMdBefore": before})

    def step(repo):
        return next(s["done"] for s in repo["setupSteps"] if s["id"] == "agents_md")

    repo = client.get("/v1/repos/acme/web").json()
    assert repo["agentsMd"] == "" and not step(repo)
    repo = save("# Rules\n", "").json()
    assert repo["agentsMd"] == "# Rules\n" and step(repo) and "agentsMd" not in repo["rules"]
    late = save("# Other", "")  # opened before the first save
    assert (late.status_code, late.json()["code"]) == (409, "agents_md_changed")
    assert client.get("/v1/repos/acme/web").json()["agentsMd"] == "# Rules\n"
    assert not step(save("  ", "# Rules\n").json())
    assert save("x" * 100_001, "  ").status_code == 422


def test_no_limits(client):
    off = dict.fromkeys(("maxFiles", "maxLines", "maxTries", "maxMinutes"))
    rules = client.patch("/v1/repos/acme/web/rules", json={"limits": off}).json()["rules"]
    assert rules["limits"] == off and rules["allowedPaths"]
    assert client.patch("/v1/repos/acme/web/rules", json={"limits": off | {"maxFiles": 0}}).status_code == 422
    made = client.post("/v1/requests", json=payload("Redesign the page")).json()
    wait(client, made["requestId"], "pr_open")  # nothing is too big any more


def test_time_limit(client, monkeypatch):
    monkeypatch.setattr(harness, "STEP_SECONDS", 0.3)
    monkeypatch.setattr(runner, "MINUTE", 0.05)  # ten of them pass during the second step
    made = client.post("/v1/requests", json=payload()).json()
    [run] = wait(client, made["requestId"], "failed")["runs"]
    assert run["error"].startswith("Stopped at the time limit of 10 min")
    statuses = [s["status"] for s in run["steps"]]
    assert "failed" in statuses and "active" not in statuses


def test_editing_tokens(client):
    path = "/v1/repos/acme/web/tokens"

    def save(tokens, base=None):
        return client.put(path, json={"tokens": tokens, "baseId": base})

    first = save([{"name": "text-primary", "value": "#111"}, {"name": "gap-1", "value": "4px"}]).json()
    assert [t["group"] for t in first["tokens"]] == ["color", "space"]
    base = first["source"]["tokenSetId"]
    moved = save([{"name": "gap-1", "value": "4px", "type": "borderRadius"}, {"name": "x", "value": "var(--gap-1)"}], base)
    assert moved.json()["tokens"][0]["group"] == "radius" and moved.json()["tokens"][1]["resolved"] == "4px"
    assert save([], base).json()["code"] == "tokens_changed"  # an old version
    assert client.get(path).json()["tokens"] == moved.json()["tokens"]  # and nothing was lost
    base = moved.json()["source"]["tokenSetId"]
    assert save([{"name": "a", "value": "1"}, {"name": "a", "value": "2"}], base).status_code == 422
    assert save([{"name": " ", "value": "1"}], base).status_code == 422
    assert save([], base).json()["count"] == 0


def test_requesters_need_approval(client, sign_in):
    client.post("/v1/members/invites", json={"email": "ria@req.com", "role": "Requester"})
    ria = sign_in("ria@req.com")
    [invite] = ria.get("/v1/me").json()["invites"]
    ria.post(f"/v1/invites/{invite['id']}/accept")

    made = ria.post("/v1/requests", json=payload()).json()
    url, run_url = f"/v1/requests/{made['requestId']}", f"/v1/runs/{made['runId']}"
    time.sleep(0.2)
    req = ria.get(url).json()
    assert req["status"] == "awaiting_approval" and "startedAt" not in req["runs"][0] and not req["runs"][0]["events"]
    assert made["requestId"] in [r["id"] for r in client.get("/v1/requests?filter=needs_review").json()["requests"]]

    # They can't start it in any way. A follow-up joins the run that's waiting.
    assert ria.post(f"{run_url}/approve").status_code == 403
    assert ria.post(f"{url}/rerun").json()["code"] == "needs_approval"
    assert ria.post(f"{url}/followups", json={"text": "And bigger"}).json()["runId"] == made["runId"]
    assert client.post(f"{run_url}/approve").status_code == 202
    assert client.post(f"{run_url}/approve").status_code == 409
    req = wait(client, made["requestId"], "pr_open")
    assert len(req["runs"]) == 1 and len(req["notes"]) == 2 and req["runs"][0]["approvedBy"] and req["runs"][0]["triggeredBy"] == "Ria"

    # More work needs approval again, and can be declined.
    again = ria.post(f"{url}/followups", json={"text": "More"}).json()
    assert ria.get(url).json()["status"] == "awaiting_approval"
    assert client.post(f"/v1/runs/{again['runId']}/cancel").status_code == 200
    assert ria.get(url).json()["status"] == "cancelled"
    ria.post(f"{url}/rerun")
    assert ria.get(url).json()["status"] == "awaiting_approval"


def test_pages_are_kept_up_to_date(client, monkeypatch, sign_in):
    monkeypatch.setattr(live, "EVERY", 0.05)
    monkeypatch.setattr(live, "LONGEST", 0.4)
    made = client.post("/v1/requests", json=payload()).json()
    wait(client, made["requestId"], "pr_open")

    def events(path):
        text = client.get(path).text
        return [(b.split("\n")[0][7:], json.loads(b.split("\ndata: ")[1])) for b in text.split("\n\n") if b.startswith("event: ")]

    [(name, listed)] = events("/v1/requests/stream?repo=acme/web")  # checked many times, sent once
    assert name == "requests" and listed == client.get("/v1/requests?repo=acme/web").json()
    sent = events(f"/v1/requests/{made['requestId']}/stream?work=true")
    assert [n for n, _ in sent] == ["request", "messages", "sandbox"] and sent[0][1]["status"] == "pr_open"
    stranger = sign_in("nosy@req.com")
    stranger.post("/v1/orgs", json={"name": "Nosy"})
    assert stranger.get(f"/v1/requests/{made['requestId']}/stream").status_code == 404


def test_only_new_lines_are_sent():
    lines = [{"position": 1, "durationMs": 3}, {"position": 2, "durationMs": None}, {"position": 3, "durationMs": 1}]

    async def load(conn, run_id, after):
        return {"events": [dict(x) for x in lines if x["position"] > after]}

    feed = Feed("events", load)

    def sent(run="a"):
        found = asyncio.run(feed.read(None, run))
        return found and [x["position"] for x in found["events"]]

    assert sent() == [1, 2, 3] and sent() == [2, 3]
    lines[1]["durationMs"] = 5
    assert sent() == [2, 3] and sent() is None and sent("b") == [1, 2, 3]
