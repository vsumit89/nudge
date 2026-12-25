"""
Apply SQL migrations: `uv run python -m app.migrate`

Each file in migrations/ runs once, in name order (0001_, 0002_, ...). The
schema_migrations table records which have run. Each file runs in its own
transaction, so a failing migration leaves the database unchanged.
"""

from pathlib import Path

import psycopg

from app.config import settings

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"


def main() -> None:
    with psycopg.connect(settings.database_url) as conn:
        conn.execute(
            "create table if not exists schema_migrations ("
            " name text primary key, applied_at timestamptz not null default now())"
        )
        conn.commit()
        done = {row[0] for row in conn.execute("select name from schema_migrations")}

        for path in sorted(MIGRATIONS.glob("*.sql")):
            if path.name in done:
                continue
            with conn.transaction():
                conn.execute(path.read_text())
                conn.execute("insert into schema_migrations (name) values (%s)", (path.name,))
            print(f"applied {path.name}")
        print("database is up to date")


if __name__ == "__main__":
    main()
