import json
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import Base, get_db
from app.main import app
from app.models.user import User
from app.services.auth_service import create_access_token
from app.services.openrouter_service import retry_single_model, run_models_parallel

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
    app.state.http_client = httpx.AsyncClient()
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac, session_factory

    await app.state.http_client.aclose()
    app.dependency_overrides.clear()
    await engine.dispose()


@pytest.mark.asyncio
async def test_parallel_streaming_timeout_and_error():
    class FakeStreamResp:
        def __init__(self, status_code: int, lines: list[str] | None = None):
            self.status_code = status_code
            self._lines = lines or []

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            return False

        async def aread(self):
            return b"rate limited"

        async def aiter_lines(self):
            for line in self._lines:
                yield line

    class FakeClient:
        def stream(self, _method, _url, **_kwargs):
            model = _kwargs["json"]["model"]
            if model == "m/ok":
                return FakeStreamResp(
                    200,
                    [
                        'data: {"choices": [{"delta": {"content": "Hello"}}]}',
                        'data: {"choices": [], "usage": {"prompt_tokens": 10, "completion_tokens": 5}}',
                        "data: [DONE]",
                    ],
                )
            if model == "m/fail":
                return FakeStreamResp(429)
            raise httpx.ReadTimeout("timed out")

    models = [
        {"model_id": "m/ok", "blind_label": "Model A", "cost_usd": 2.0},
        {"model_id": "m/fail", "blind_label": "Model B", "cost_usd": 0.0},
        {"model_id": "m/timeout", "blind_label": "Model C", "cost_usd": 0.0},
    ]

    events = [ev async for ev in run_models_parallel(FakeClient(), models, "hi")]
    done_events = {e["blind_label"]: e for e in events if e["type"] in ("done", "error")}

    assert done_events["Model A"]["status"] == "success"
    assert done_events["Model A"]["output_text"] == "Hello"
    assert done_events["Model A"]["cost_usd"] == round((15 / 1_000_000) * 2.0, 6)
    assert done_events["Model B"]["status"] == "error"
    assert done_events["Model C"]["status"] == "error"


@pytest.mark.asyncio
async def test_retry_single_model_timeout():
    with patch("app.services.openrouter_service.MODEL_TIMEOUT_SECONDS", 0.01):
        class SlowResp:
            status_code = 200

            async def __aenter__(self):
                import asyncio

                await asyncio.sleep(0.2)
                return self

            async def __aexit__(self, *_):
                return False

        class SlowClient:
            def stream(self, *_args, **_kwargs):
                return SlowResp()

        res = await retry_single_model(SlowClient(), "m/slow", "Model A", "hi", 0.0)
        assert res["status"] == "timeout"


@pytest.mark.asyncio
async def test_arena_vote_human_and_llm_judge(client_and_session):
    client, session_factory = client_and_session

    async with session_factory() as db:
        admin = User(
            supabase_uid="arena-admin-uid",
            name="Judge Tester",
            email="judge@example.com",
            role="admin",
        )
        db.add(admin)
        await db.commit()

    token = create_access_token({"sub": "arena-admin-uid", "email": "judge@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    task_res = await client.post(
        "/tasks",
        headers=headers,
        json={
            "name": "Copywriting",
            "default_prompt": "Write a tagline",
            "alpha": 0.5,
            "beta": 0.3,
            "gamma": 0.2,
            "models_config": [
                {"model_id": "meta-llama/llama-3.3-70b-instruct:free", "cost_label": "Free", "cost_usd": 0.0},
                {"model_id": "google/gemini-2.0-flash-exp:free", "cost_label": "Free", "cost_usd": 0.0},
            ],
        },
    )
    task_id = task_res.json()["id"]

    async def fake_run_parallel(_client, models, _prompt):
        for m in models:
            yield {"type": "delta", "blind_label": m["blind_label"], "content": "Draft "}
            yield {
                "type": "done",
                "blind_label": m["blind_label"],
                "model_id": m["model_id"],
                "status": "success",
                "output_text": "Draft output",
                "latency_ms": 800,
                "input_tokens": 20,
                "output_tokens": 10,
                "cost_usd": 0.0,
            }

    with (
        patch("app.api.arena.run_models_parallel", side_effect=fake_run_parallel),
        patch("app.api.arena.AsyncSessionLocal", new=session_factory),
    ):
        run_res = await client.post(
            "/arena/run",
            headers=headers,
            json={"task_id": task_id, "prompt": "Write a tagline"},
        )
        assert run_res.status_code == 200

    sse_events = [
        json.loads(line[6:])
        for line in run_res.text.splitlines()
        if line.startswith("data: ")
    ]
    run_id = next(e["run_id"] for e in sse_events if e["type"] == "run_started")
    done_events = [e for e in sse_events if e["type"] == "done"]
    assert len(done_events) == 2
    assert all("model_id" not in e for e in done_events)

    # Human vote
    vote_res = await client.post(
        "/arena/vote",
        headers=headers,
        json={
            "run_id": run_id,
            "use_llm_judge": False,
            "votes": [
                {
                    "response_id": e["response_id"],
                    "quality_score": 5,
                    "speed_score": 4,
                    "cost_score": 5,
                }
                for e in done_events
            ],
        },
    )
    assert vote_res.status_code == 200
    assert len(vote_res.json()["results"]) == 2
    assert all("model_id" in r for r in vote_res.json()["results"])

    # LLM Judge vote (mock Decisions API)
    mock_http_resp = MagicMock()
    mock_http_resp.status_code = 200
    mock_http_resp.json.return_value = {
        "answers": {"response_quality": {"score": 4, "rationale": "Clear and concise."}}
    }
    with patch.object(
        app.state.http_client, "post", new=AsyncMock(return_value=mock_http_resp)
    ):
        judge_res = await client.post(
            "/arena/vote",
            headers=headers,
            json={"run_id": run_id, "use_llm_judge": True},
        )
        assert judge_res.status_code == 200
        assert all(r["quality_score"] == 4 for r in judge_res.json()["results"])

    # Leaderboard & votes drilldown
    lb = await client.get("/leaderboard", headers=headers)
    assert lb.status_code == 200
    assert len(lb.json()[0]["rankings"]) == 2

    votes = await client.get(f"/leaderboard/{task_id}/votes", headers=headers)
    assert votes.status_code == 200
    assert len(votes.json()) == 4
