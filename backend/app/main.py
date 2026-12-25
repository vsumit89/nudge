"""The Nudge API. Run it from the repo root with `npm run dev:api`."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app import connect, errors, orgs, repos, requests, runner, workspace
from app.auth import routes as auth_routes
from app.config import settings
from app.db import pool
from app.harness import PROVIDERS


@asynccontextmanager
async def lifespan(_: FastAPI):
    await pool.open(wait=True)  # fail fast if the database is unreachable
    await runner.fail_interrupted_runs()
    yield
    await runner.shutdown()
    await pool.close()


app = FastAPI(title="Nudge API", lifespan=lifespan)
errors.install(app)


@app.middleware("http")
async def check_origin(request: Request, call_next):
    """CSRF defence: only the dashboard and browser extensions may change things.

    Web pages can't fake an Origin header. SameSite=Lax cookies already stop
    other sites, but not other apps on localhost. There are no CORS headers on
    purpose: the dashboard uses its /api proxy and the extension has host permission.
    """
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if origin and origin != settings.dashboard_url and not origin.startswith("chrome-extension://"):
            return JSONResponse(errors.body("bad_origin", "Request from an unknown site."), status_code=403)
    return await call_next(request)


for module in (auth_routes, orgs, workspace, repos, requests, connect):
    app.include_router(module.router)


@app.get("/v1/harnesses")
async def harnesses() -> dict:
    return {"defaultProvider": "simulated", "providers": PROVIDERS}


@app.get("/health")
async def health() -> dict:
    return {"ok": True, "service": "nudge-api"}
