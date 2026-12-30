from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.task import Task
from app.models.user import User
from app.services.auth_service import get_current_user, require_admin

router = APIRouter(prefix="/tasks", tags=["tasks"])


class ModelConfigItem(BaseModel):
    model_id: str
    cost_label: str = "$"
    cost_usd: float = 0.0


class TaskCreate(BaseModel):
    name: str
    default_prompt: str
    alpha: float = 0.5
    beta: float = 0.25
    gamma: float = 0.25
    models_config: list[ModelConfigItem]


@router.get("")
async def list_tasks(
    db: Annotated[AsyncSession, Depends(get_db)],
    _current_user: Annotated[User, Depends(get_current_user)],
):
    result = await db.execute(select(Task).order_by(Task.id))
    tasks = result.scalars().all()
    return [
        {
            "id": t.id,
            "name": t.name,
            "default_prompt": t.default_prompt,
            "alpha": t.alpha,
            "beta": t.beta,
            "gamma": t.gamma,
            "models_config": t.models_config,
            "created_at": t.created_at,
        }
        for t in tasks
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin_user: Annotated[User, Depends(require_admin)],
):
    task = Task(
        name=payload.name,
        default_prompt=payload.default_prompt,
        alpha=payload.alpha,
        beta=payload.beta,
        gamma=payload.gamma,
        models_config=[m.model_dump() for m in payload.models_config],
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return {
        "id": task.id,
        "name": task.name,
        "default_prompt": task.default_prompt,
        "alpha": task.alpha,
        "beta": task.beta,
        "gamma": task.gamma,
        "models_config": task.models_config,
        "created_at": task.created_at,
    }
