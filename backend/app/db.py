"""One Postgres connection pool for the whole app. SQL is written by hand."""

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.config import settings

# open=False: opened in main.py's lifespan, when the server starts.
pool = AsyncConnectionPool(
    settings.database_url,
    min_size=1,
    max_size=10,
    open=False,
    kwargs={"row_factory": dict_row},
)


async def get_conn() -> AsyncIterator[AsyncConnection]:
    """Lends a connection for one request, as one transaction: commit on success, roll back on error."""
    async with pool.connection() as conn:
        yield conn


# scope="function" commits BEFORE the response is sent. The default commits after,
# so a client that reads right after a write could still see the old data.
Conn = Annotated[AsyncConnection, Depends(get_conn, scope="function")]


async def fetch_one(conn: AsyncConnection, sql: str, params: tuple | dict = ()) -> dict | None:
    return await (await conn.execute(sql, params)).fetchone()


async def fetch_all(conn: AsyncConnection, sql: str, params: tuple | dict = ()) -> list[dict]:
    return await (await conn.execute(sql, params)).fetchall()
