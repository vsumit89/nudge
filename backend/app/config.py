"""
Settings, read once at startup. Real environment variables win; backend/.env
fills in the rest for local development.
"""

import os
from dataclasses import dataclass
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _required(key: str) -> str:
    value = os.environ.get(key, "")
    if not value:
        raise RuntimeError(f"Missing setting {key}. Add it to backend/.env (see .env.example).")
    return value


@dataclass(frozen=True)
class GithubSettings:
    slug: str
    client_id: str
    client_secret: str
    private_key_path: str
    redirect_uri: str


def _github(dashboard_url: str) -> GithubSettings | None:
    """None until every value is set; the rest of Nudge works without it."""
    values = [
        os.environ.get(f"GITHUB_{key}", "") for key in ("APP_SLUG", "CLIENT_ID", "CLIENT_SECRET", "PRIVATE_KEY_PATH")
    ]
    return GithubSettings(*values, f"{dashboard_url}/api/v1/github/callback") if all(values) else None


@dataclass(frozen=True)
class Settings:
    google_client_id: str
    google_client_secret: str
    google_redirect_uri: str
    dashboard_url: str
    database_url: str
    cookie_secure: bool
    github: GithubSettings | None
    max_sandboxes: int


def load_settings() -> Settings:
    _load_env_file(ENV_FILE)
    dashboard_url = _required("DASHBOARD_URL").rstrip("/")
    return Settings(
        google_client_id=_required("GOOGLE_CLIENT_ID"),
        google_client_secret=_required("GOOGLE_CLIENT_SECRET"),
        google_redirect_uri=_required("GOOGLE_REDIRECT_URI"),
        dashboard_url=dashboard_url,
        database_url=_required("DATABASE_URL"),
        cookie_secure=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
        github=_github(dashboard_url),
        max_sandboxes=int(os.environ.get("MAX_SANDBOXES") or 2),
    )


settings = load_settings()
