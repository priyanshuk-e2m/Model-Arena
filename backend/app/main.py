import logging
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.arena import router as arena_router
from app.api.auth import router as auth_router
from app.api.leaderboard import router as leaderboard_router
from app.api.tasks import router as tasks_router
from app.database import AsyncSessionLocal, engine

# Ensure repo root is on sys.path so `seed.loader` is importable
REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.append(str(REPO_ROOT))


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(30.0, connect=5.0),
        limits=httpx.Limits(max_connections=100, max_keepalive_connections=20),
    )

    # Idempotent seed on startup (skips if tasks table is already populated or not migrated yet)
    try:
        from seed.loader import seed_database

        async with AsyncSessionLocal() as db:
            await seed_database(db)
    except Exception as exc:  # noqa: BLE001
        logging.getLogger(__name__).warning("Skipping seed on startup: %s", exc)

    try:
        yield
    finally:
        await app.state.http_client.aclose()
        await engine.dispose()


app = FastAPI(
    title="Model Arena for the Team",
    lifespan=lifespan,
)

allowed_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(tasks_router)
app.include_router(arena_router)
app.include_router(leaderboard_router)


@app.get("/health")
async def health():
    return {"status": "ok"}
