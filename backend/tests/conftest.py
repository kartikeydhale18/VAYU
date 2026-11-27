import sys
from pathlib import Path
from typing import AsyncGenerator
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

# Ensure repo root is importable when pytest is invoked from backend/
REPO_ROOT = str(Path(__file__).resolve().parents[2])
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from backend.app.main import app
from backend.app.db.database import get_db


class _DummyAsyncSession:
    """Minimal no-op AsyncSession stub for unit/route tests that don't need Postgres."""

    async def execute(self, *args, **kwargs):
        raise RuntimeError("No DB configured in unit test")

    async def commit(self):
        return None

    async def rollback(self):
        return None

    async def close(self):
        return None


async def _override_get_db() -> AsyncGenerator[_DummyAsyncSession, None]:
    yield _DummyAsyncSession()


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    """Async HTTP test client bound directly to the FastAPI ASGI app."""
    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
    app.dependency_overrides.clear()
