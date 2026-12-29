import json
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.response import Response
from app.models.run import Run
from app.models.task import Task
from app.models.user import User
from app.models.vote import Vote
from app.services.auth_service import hash_password

SEED_FILE = Path(__file__).resolve().parent / "seed_data.json"


async def seed_database(db: AsyncSession) -> None:
    """Idempotently seed users, tasks, and sample leaderboard votes if tasks table is empty."""
    task_count = await db.scalar(select(func.count(Task.id)))
    if task_count and task_count > 0:
        return

    data = json.loads(SEED_FILE.read_text(encoding="utf-8"))

    # Create sample users if not present
    users: list[User] = []
    for u in data["users"]:
        existing = (
            await db.execute(select(User).where(User.email == u["email"]))
        ).scalar_one_or_none()
        if existing:
            users.append(existing)
        else:
            user = User(
                name=u["name"],
                email=u["email"],
                password_hash=hash_password(u["password"]),
            )
            db.add(user)
            users.append(user)
    await db.flush()

    # Create tasks + 1 pre-seeded run/responses/votes per task
    labels = ["Model A", "Model B", "Model C"]
    for t in data["tasks"]:
        task = Task(
            name=t["name"],
            default_prompt=t["default_prompt"],
            alpha=t["alpha"],
            beta=t["beta"],
            gamma=t["gamma"],
            models_config=t["models_config"],
        )
        db.add(task)
        await db.flush()

        run = Run(task_id=task.id, prompt_used=task.default_prompt)
        db.add(run)
        await db.flush()

        for idx, m in enumerate(t["models_config"]):
            resp = Response(
                run_id=run.id,
                model_id=m["model_id"],
                blind_label=labels[idx % len(labels)],
                output_text=f"Sample seeded output from {m['model_id']} for {task.name}.",
                status="success",
                latency_ms=650 + idx * 250,
                input_tokens=120,
                output_tokens=180,
                cost_usd=m["cost_usd"],
            )
            db.add(resp)
            await db.flush()

            q = 5 - (idx % 2)
            s = 5 - idx
            c = 5 if m["cost_usd"] < 0.001 else 3
            combined = round(task.alpha * q + task.beta * s + task.gamma * c, 2)
            vote = Vote(
                response_id=resp.id,
                task_id=task.id,
                user_id=users[idx % len(users)].id,
                is_llm_judge=(idx == 1),
                judge_model="Jev" if idx == 1 else None,
                quality_score=q,
                speed_score=s,
                cost_score=c,
                combined_score=combined,
            )
            db.add(vote)

    await db.commit()
