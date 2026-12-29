import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import Base, get_db
from app.main import app
from app.services.judge_service import compute_combined_score, score_cost, score_speed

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
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac

    app.dependency_overrides.clear()
    await engine.dispose()


def test_score_speed_rules():
    assert score_speed(3000) == 5
    assert score_speed(7000) == 4
    assert score_speed(12000) == 3
    assert score_speed(20000) == 2
    assert score_speed(30000) == 1
    assert score_speed(None) == 1


def test_score_cost_rules():
    assert score_cost(0.0) == 5
    assert score_cost(0.0005) == 4
    assert score_cost(0.003) == 3
    assert score_cost(0.01) == 2
    assert score_cost(0.05) == 1
    assert score_cost(None) == 1


def test_compute_combined_score():
    assert compute_combined_score(0.5, 0.3, 0.2, quality=5, speed=4, cost=3) == 4.3


@pytest.mark.asyncio
async def test_tasks_and_leaderboard_endpoints(client: AsyncClient):
    # Unauthenticated POST /tasks should fail
    unauth = await client.post(
        "/tasks",
        json={
            "name": "Test Task",
            "default_prompt": "Hello",
            "models_config": [{"model_id": "openai/gpt-4o-mini"}],
        },
    )
    assert unauth.status_code in (401, 403)

    # Register to get JWT
    reg = await client.post(
        "/auth/register",
        json={"name": "Tester", "email": "tester@example.com", "password": "password123"},
    )
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Create task
    created = await client.post(
        "/tasks",
        headers=headers,
        json={
            "name": "SQL Helper",
            "default_prompt": "Write a SELECT query",
            "alpha": 0.6,
            "beta": 0.2,
            "gamma": 0.2,
            "models_config": [{"model_id": "openai/gpt-4o-mini", "cost_label": "$", "cost_usd": 0.0004}],
        },
    )
    assert created.status_code == 201
    task_id = created.json()["id"]

    # List tasks
    listed = await client.get("/tasks")
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    # Leaderboard
    lb = await client.get("/leaderboard")
    assert lb.status_code == 200
    assert lb.json()[0]["task_id"] == task_id

    # Task votes
    votes = await client.get(f"/leaderboard/{task_id}/votes")
    assert votes.status_code == 200
    assert votes.json() == []
