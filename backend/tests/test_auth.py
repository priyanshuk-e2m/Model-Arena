from unittest.mock import AsyncMock, patch

import httpx
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import Base, get_db
from app.main import app
from app.services.auth_service import (
    create_access_token,
    hash_password,
    verify_password,
)

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest_asyncio.fixture
async def client():
    engine = create_async_engine(TEST_DATABASE_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    app.state.http_client = httpx.AsyncClient()
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac

    await app.state.http_client.aclose()
    app.dependency_overrides.clear()
    await engine.dispose()


def test_password_hashing():
    hashed = hash_password("supersecret")
    assert hashed != "supersecret"
    assert verify_password("supersecret", hashed)
    assert not verify_password("wrong", hashed)


def test_create_access_token():
    token = create_access_token({"sub": "uuid-1", "email": "a@b.com"})
    assert isinstance(token, str) and len(token) > 10


@pytest.mark.asyncio
async def test_health(client: AsyncClient):
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_register_and_login_supabase_auth(client: AsyncClient):
    sb_uid = "11111111-1111-1111-1111-111111111111"
    token = create_access_token({"sub": sb_uid, "email": "alice@example.com"})
    mock_signup = AsyncMock(
        return_value={
            "access_token": token,
            "user": {"id": sb_uid, "email": "alice@example.com"},
        }
    )
    mock_login = AsyncMock(
        return_value={
            "access_token": token,
            "user": {
                "id": sb_uid,
                "email": "alice@example.com",
                "user_metadata": {"name": "Alice"},
            },
        }
    )

    with (
        patch("app.api.auth.supabase_signup", mock_signup),
        patch("app.api.auth.supabase_login", mock_login),
    ):
        reg = await client.post(
            "/auth/register",
            json={"name": "Alice", "email": "alice@example.com", "password": "password123"},
        )
        assert reg.status_code == 201
        assert reg.json()["access_token"] == token
        assert reg.json()["user"]["role"] == "user"

        login = await client.post(
            "/auth/login",
            json={"email": "alice@example.com", "password": "password123"},
        )
        assert login.status_code == 200
        assert login.json()["access_token"] == token

        me = await client.get(
            "/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert me.status_code == 200
        assert me.json()["email"] == "alice@example.com"


@pytest.mark.asyncio
async def test_protected_endpoints_require_auth(client: AsyncClient):
    assert (await client.get("/tasks")).status_code in (401, 403)
    assert (await client.get("/leaderboard")).status_code in (401, 403)
    assert (await client.get("/leaderboard/1/votes")).status_code in (401, 403)
    assert (await client.get("/auth/me")).status_code in (401, 403)
