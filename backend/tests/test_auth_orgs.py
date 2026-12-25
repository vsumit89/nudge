from urllib.parse import parse_qs, urlsplit

from fastapi.testclient import TestClient

from app.main import app
from test_requests import payload


def make_org(client, name="Acme", repo=None):
    res = client.post("/v1/orgs", json={"name": name})
    assert res.status_code == 201, res.text
    if repo:
        assert client.post("/v1/repos", json={"id": repo, "stagingUrl": "staging.acme.app"}).status_code == 201
    return res.json()


def test_everything_needs_a_session(server):
    for path in ("/v1/me", "/v1/repos", "/v1/requests", "/v1/members", "/v1/settings", "/v1/runs/x/events"):
        assert server.get(path).status_code == 401, path


def test_google_redirect(server):
    client = TestClient(app, follow_redirects=False)
    client.portal = server.portal
    url = urlsplit(client.get("/v1/auth/google/start").headers["location"])
    q = parse_qs(url.query)
    assert url.netloc == "accounts.google.com"
    assert q["redirect_uri"] == ["http://localhost:5183/api/v1/auth/google/callback"]
    assert q["code_challenge_method"] == ["S256"]
    # A callback with the wrong state, or none of our cookie, never signs in.
    bad = client.get("/v1/auth/google/callback?code=x&state=wrong")
    assert bad.headers["location"].endswith("/login?error=state")
    assert client.get("/v1/me").status_code == 401


def test_sign_in_and_out(sign_in):
    c = sign_in("ann@one.com")
    assert c.last_login.headers["location"] == "http://localhost:5183/repos"
    assert "httponly" in c.last_login.headers["set-cookie"].lower()
    me = c.get("/v1/me").json()
    assert (me["user"]["email"], me["org"], me["orgs"]) == ("ann@one.com", None, [])
    assert c.get("/v1/repos").json()["code"] == "no_org"
    assert c.post("/v1/auth/logout").status_code == 204
    assert c.get("/v1/me").status_code == 401


def test_unverified_email_is_refused(sign_in):
    c = sign_in("fake@one.com", verified=False)
    assert c.last_login.headers["location"].endswith("error=unverified")
    assert c.get("/v1/me").status_code == 401


def test_unknown_origin_is_refused(sign_in):
    c = sign_in("ann@origin.com")
    assert c.post("/v1/orgs", json={"name": "X"}, headers={"Origin": "http://localhost:5173"}).status_code == 403
    assert c.post("/v1/orgs", json={"name": "X"}, headers={"Origin": "http://localhost:5183"}).status_code == 201


def test_invite_join_and_roles(sign_in):
    admin, bob, eve = sign_in("admin@inv.com"), sign_in("bob@inv.com"), sign_in("eve@inv.com")
    org = make_org(admin, "Inv")
    assert admin.post("/v1/members/invites", json={"email": "nope"}).status_code == 422
    assert admin.post("/v1/members/invites", json={"email": "ADMIN@inv.com"}).status_code == 409
    invite = admin.post("/v1/members/invites", json={"email": " Bob@Inv.com ", "role": "Requester"}).json()

    # Only the invited address can accept.
    assert eve.post(f"/v1/invites/{invite['id']}/accept").status_code == 404
    [seen] = bob.get("/v1/me").json()["invites"]
    assert (seen["orgName"], seen["invitedBy"]) == ("Inv", "Admin")
    assert bob.post(f"/v1/invites/{invite['id']}/accept").status_code == 204
    me = bob.get("/v1/me").json()
    assert (me["org"]["id"], me["org"]["role"], me["invites"]) == (org["id"], "Requester", [])

    # Requesters can look but not manage.
    team = bob.get("/v1/members").json()
    assert [m["email"] for m in team["members"]] == ["admin@inv.com", "bob@inv.com"] and team["invites"] == []
    assert bob.post("/v1/members/invites", json={"email": "z@z.com"}).status_code == 403
    assert bob.post("/v1/repos", json={"id": "a/b", "stagingUrl": "a.b"}).status_code == 403
    assert bob.patch("/v1/settings", json={}).status_code == 403

    ids = {m["email"]: m["id"] for m in team["members"]}
    assert admin.patch(f"/v1/members/{ids['admin@inv.com']}", json={"role": "Reviewer"}).json()["code"] == "last_admin"
    assert admin.delete(f"/v1/members/{ids['admin@inv.com']}").status_code == 409
    assert admin.patch(f"/v1/members/{ids['bob@inv.com']}", json={"role": "Admin"}).status_code == 204
    assert bob.patch("/v1/settings", json={}).status_code == 200
    # Removal takes effect on the very next request.
    assert admin.delete(f"/v1/members/{ids['bob@inv.com']}").status_code == 204
    assert bob.get("/v1/repos").status_code == 403


def test_orgs_are_isolated(sign_in):
    a, b = sign_in("a@iso.com"), sign_in("b@iso.com")
    org_a = make_org(a, "A", repo="acme/web")
    make_org(b, "B", repo="acme/web")
    a.post("/v1/requests", json=payload())
    req = a.get("/v1/requests").json()["requests"][0]
    assert b.get("/v1/requests").json()["requests"] == []
    assert a.get(f"/v1/requests/{req['id']}").status_code == 200
    run = req["runs"][0]["id"]
    assert b.get(f"/v1/requests/{req['id']}").status_code == 404
    assert b.post(f"/v1/requests/{req['id']}/rerun").status_code == 404
    assert b.get(f"/v1/runs/{run}").status_code == 404
    assert b.get(f"/v1/runs/{run}/events").status_code == 404
    assert b.post(f"/v1/runs/{run}/cancel").status_code == 404
    assert b.post(f"/v1/orgs/{org_a['id']}/activate").status_code == 404
    key = a.post("/v1/uploads", json={}).json()["key"]
    assert b.put(f"/v1/uploads/{key}", content=b"x").status_code == 404
    assert a.put(f"/v1/uploads/{key}", content=b"png").status_code == 204
    assert b.get(f"/v1/uploads/{key}").status_code == 404
    assert a.get(f"/v1/uploads/{key}").content == b"png"


def test_switching_orgs(sign_in):
    c = sign_in("two@orgs.com")
    one, two = make_org(c, "One"), make_org(c, "Two", repo="acme/web")
    assert c.get("/v1/me").json()["org"]["id"] == two["id"]
    assert len(c.get("/v1/repos").json()["repos"]) == 1
    assert c.post(f"/v1/orgs/{one['id']}/activate").status_code == 204
    assert c.get("/v1/repos").json()["repos"] == []
