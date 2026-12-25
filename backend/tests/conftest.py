"""Tests run against a real Postgres: a throwaway nudge_test database next to the dev one."""

import os
from urllib.parse import urlsplit, urlunsplit

import psycopg
import pytest

from app import config

_dev = urlsplit(os.environ.get("DATABASE_URL") or config.settings.database_url)
TEST_URL = urlunsplit(_dev._replace(path="/nudge_test"))

with psycopg.connect(urlunsplit(_dev), autocommit=True) as admin:
    admin.execute("drop database if exists nudge_test with (force)")
    admin.execute("create database nudge_test")

object.__setattr__(config.settings, "database_url", TEST_URL)

from fastapi.testclient import TestClient  # noqa: E402

from app import harness, migrate  # noqa: E402
from app.auth import google  # noqa: E402
from app.main import app  # noqa: E402

object.__setattr__(config.settings, "github", None)  # tests never talk to the real GitHub App
migrate.main()
harness.STEP_SECONDS = 0


@pytest.fixture(scope="session")
def server():
    with TestClient(app) as client:  # runs the lifespan once
        yield client


@pytest.fixture
def sign_in(server, monkeypatch):
    """sign_in('a@x.com') -> a client with that person's session, through the real callback."""

    def _sign_in(email: str, *, verified: bool = True) -> TestClient:
        async def fake_exchange(code, flow):
            return google.GoogleIdentity(f"sub-{email}", email, verified, email.split("@")[0].title(), None)

        monkeypatch.setattr(google, "exchange_code", fake_exchange)
        client = TestClient(app, follow_redirects=False)
        client.portal = server.portal  # share the running app's event loop
        start = client.get("/v1/auth/google/start?next=/repos")
        state = dict(p.split("=", 1) for p in urlsplit(start.headers["location"]).query.split("&"))["state"]
        client.last_login = client.get(f"/v1/auth/google/callback?code=x&state={state}")
        return client

    return _sign_in
