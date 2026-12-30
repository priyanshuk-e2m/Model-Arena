from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.response import Response
from app.models.task import Task
from app.models.user import User
from app.models.vote import Vote
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


@router.get("")
async def get_leaderboard(
    db: Annotated[AsyncSession, Depends(get_db)],
    _current_user: Annotated[User, Depends(get_current_user)],
):
    tasks = (await db.execute(select(Task).order_by(Task.id))).scalars().all()
    leaderboard = []

    for task in tasks:
        stmt = (
            select(
                Response.model_id,
                func.avg(Vote.combined_score).label("avg_score"),
                func.count(Vote.id).label("vote_count"),
            )
            .join(Response, Vote.response_id == Response.id)
            .where(Vote.task_id == task.id)
            .group_by(Response.model_id)
            .order_by(func.avg(Vote.combined_score).desc())
        )
        rows = (await db.execute(stmt)).all()
        leaderboard.append(
            {
                "task_id": task.id,
                "task_name": task.name,
                "alpha": task.alpha,
                "beta": task.beta,
                "gamma": task.gamma,
                "rankings": [
                    {
                        "model_id": r.model_id,
                        "avg_score": round(float(r.avg_score), 2),
                        "vote_count": r.vote_count,
                    }
                    for r in rows
                ],
            }
        )

    return leaderboard


@router.get("/{task_id}/votes")
async def get_task_votes(
    task_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    task = (await db.execute(select(Task).where(Task.id == task_id))).scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    stmt = (
        select(Vote, Response, User)
        .join(Response, Vote.response_id == Response.id)
        .join(User, Vote.user_id == User.id)
        .where(Vote.task_id == task_id)
    )
    # RBAC / RLS: regular users can only see their own votes
    if current_user.role != "admin":
        stmt = stmt.where(Vote.user_id == current_user.id)

    stmt = stmt.order_by(Vote.created_at.desc())
    rows = (await db.execute(stmt)).all()
    return [
        {
            "vote_id": vote.id,
            "model_id": resp.model_id,
            "voter_name": user.name,
            "is_llm_judge": vote.is_llm_judge,
            "judge_model": vote.judge_model,
            "quality_score": vote.quality_score,
            "speed_score": vote.speed_score,
            "cost_score": vote.cost_score,
            "combined_score": vote.combined_score,
            "latency_ms": resp.latency_ms,
            "created_at": vote.created_at,
        }
        for vote, resp, user in rows
    ]
