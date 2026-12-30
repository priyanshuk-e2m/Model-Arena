import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import Base, get_db
from app.main import app
from app.models.response import Response
from app.models.run import Run
from app.models.user import User
from app.models.vote import Vote
from app.services.auth_service import create_access_token
from app.services.judge_service import compute_combined_score, score_cost, score_speed

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest_asyncio.fixture
async def client_and_session():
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
        yield ac, session_factory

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
async def test_rbac_tasks_and_rls_votes(client_and_session):
    client, session_factory = client_and_session

    async with session_factory() as db:
        admin = User(
            supabase_uid="admin-uid",
            name="Admin",
            email="admin@example.com",
            role="admin",
        )
        user1 = User(
            supabase_uid="user1-uid",
            name="User One",
            email="u1@example.com",
            role="user",
        )
        user2 = User(
            supabase_uid="user2-uid",
            name="User Two",
            email="u2@example.com",
            role="user",
        )
        db.add_all([admin, user1, user2])
        await db.commit()
        await db.refresh(admin)
        await db.refresh(user1)
        await db.refresh(user2)

    admin_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': 'admin-uid', 'email': 'admin@example.com'})}"
    }
    user1_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': 'user1-uid', 'email': 'u1@example.com'})}"
    }

    task_payload = {
        "name": "SQL Helper",
        "default_prompt": "Write a SELECT query",
        "alpha": 0.6,
        "beta": 0.2,
        "gamma": 0.2,
        "models_config": [{"model_id": "openai/gpt-4o-mini", "cost_label": "Free", "cost_usd": 0.0}],
    }

    # Regular user cannot create a task (403 Forbidden)
    forbidden = await client.post("/tasks", headers=user1_headers, json=task_payload)
    assert forbidden.status_code == 403

    # Admin can create a task (201 Created)
    created = await client.post("/tasks", headers=admin_headers, json=task_payload)
    assert created.status_code == 201
    task_id = created.json()["id"]

    # Insert votes for user1 and user2
    async with session_factory() as db:
        run = Run(task_id=task_id, prompt_used="Write a SELECT query")
        db.add(run)
        await db.flush()
        resp = Response(
            run_id=run.id,
            model_id="openai/gpt-4o-mini",
            blind_label="Model A",
            output_text="SELECT 1;",
            status="success",
            latency_ms=500,
            cost_usd=0.0,
        )
        db.add(resp)
        await db.flush()
        db.add_all(
            [
                Vote(
                    response_id=resp.id,
                    task_id=task_id,
                    user_id=user1.id,
                    is_llm_judge=False,
                    quality_score=5,
                    speed_score=5,
                    cost_score=5,
                    combined_score=5.0,
                ),
                Vote(
                    response_id=resp.id,
                    task_id=task_id,
                    user_id=user2.id,
                    is_llm_judge=False,
                    quality_score=3,
                    speed_score=3,
                    cost_score=5,
                    combined_score=3.4,
                ),
            ]
        )
        await db.commit()

    # Regular user sees aggregated leaderboard
    lb = await client.get("/leaderboard", headers=user1_headers)
    assert lb.status_code == 200
    assert lb.json()[0]["rankings"][0]["vote_count"] == 2

    # Regular user sees ONLY their own vote
    u1_votes = await client.get(f"/leaderboard/{task_id}/votes", headers=user1_headers)
    assert u1_votes.status_code == 200
    assert len(u1_votes.json()) == 1
    assert u1_votes.json()[0]["voter_name"] == "User One"

    # Admin sees ALL votes
    admin_votes = await client.get(f"/leaderboard/{task_id}/votes", headers=admin_headers)
    assert admin_votes.status_code == 200
    assert len(admin_votes.json()) == 2
