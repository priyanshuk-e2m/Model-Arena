import json
import random
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal, get_db
from app.models.response import Response
from app.models.run import Run
from app.models.task import Task
from app.models.user import User
from app.models.vote import Vote
from app.services.auth_service import get_current_user
from app.services.judge_service import (
    DEFAULT_JUDGE_MODEL,
    compute_combined_score,
    evaluate_with_llm_judge,
    score_cost,
    score_speed,
)
from app.services.openrouter_service import retry_single_model, run_models_parallel

router = APIRouter(prefix="/arena", tags=["arena"])


class ArenaRunRequest(BaseModel):
    task_id: int
    prompt: str


class HumanVoteItem(BaseModel):
    response_id: int
    quality_score: int
    speed_score: int
    cost_score: int


class ArenaVoteRequest(BaseModel):
    run_id: int
    use_llm_judge: bool = False
    judge_model: str = DEFAULT_JUDGE_MODEL
    votes: list[HumanVoteItem] = []


@router.post("/run")
async def arena_run(
    payload: ArenaRunRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    _current_user: Annotated[User, Depends(get_current_user)],
):
    task = (
        await db.execute(select(Task).where(Task.id == payload.task_id))
    ).scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    shuffled = list(task.models_config)
    random.shuffle(shuffled)
    labels = ["Model A", "Model B", "Model C", "Model D"]
    models_with_labels = [
        {**m, "blind_label": labels[i] if i < len(labels) else f"Model {i + 1}"}
        for i, m in enumerate(shuffled)
    ]

    run = Run(task_id=task.id, prompt_used=payload.prompt)
    db.add(run)
    await db.commit()
    await db.refresh(run)

    http_client = request.app.state.http_client

    async def event_stream():
        yield f"data: {json.dumps({'type': 'run_started', 'run_id': run.id, 'labels': [m['blind_label'] for m in models_with_labels]})}\n\n"

        async for event in run_models_parallel(http_client, models_with_labels, payload.prompt):
            if event["type"] in ("done", "error"):
                async with AsyncSessionLocal() as session:
                    resp_row = Response(
                        run_id=run.id,
                        model_id=event["model_id"],
                        blind_label=event["blind_label"],
                        output_text=event.get("output_text") or event.get("error"),
                        status=event["status"],
                        latency_ms=event.get("latency_ms"),
                        input_tokens=event.get("input_tokens"),
                        output_tokens=event.get("output_tokens"),
                        cost_usd=event.get("cost_usd"),
                    )
                    session.add(resp_row)
                    await session.commit()
                    await session.refresh(resp_row)
                    event["response_id"] = resp_row.id

                # Hide real model_id until voting completes
                safe_event = {k: v for k, v in event.items() if k != "model_id"}
                yield f"data: {json.dumps(safe_event)}\n\n"
            else:
                yield f"data: {json.dumps(event)}\n\n"

        yield f"data: {json.dumps({'type': 'all_done', 'run_id': run.id})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/retry/{response_id}")
async def retry_response(
    response_id: int,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    _current_user: Annotated[User, Depends(get_current_user)],
):
    resp_row = (
        await db.execute(select(Response).where(Response.id == response_id))
    ).scalar_one_or_none()
    if not resp_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Response not found")

    run = (await db.execute(select(Run).where(Run.id == resp_row.run_id))).scalar_one()
    task = (await db.execute(select(Task).where(Task.id == run.task_id))).scalar_one()
    model_cfg = next((m for m in task.models_config if m.get("model_id") == resp_row.model_id), {})
    result = await retry_single_model(
        client=request.app.state.http_client,
        model_id=resp_row.model_id,
        blind_label=resp_row.blind_label,
        prompt=run.prompt_used,
        cost_per_m_tokens=float(model_cfg.get("cost_usd", 0.0)),
    )

    resp_row.output_text = result.get("output_text") or result.get("error")
    resp_row.status = result["status"]
    resp_row.latency_ms = result.get("latency_ms")
    resp_row.input_tokens = result.get("input_tokens")
    resp_row.output_tokens = result.get("output_tokens")
    resp_row.cost_usd = result.get("cost_usd")
    await db.commit()

    return {
        "response_id": resp_row.id,
        "blind_label": resp_row.blind_label,
        "status": resp_row.status,
        "output_text": resp_row.output_text,
        "latency_ms": resp_row.latency_ms,
        "cost_usd": resp_row.cost_usd,
    }


@router.post("/vote")
async def arena_vote(
    payload: ArenaVoteRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    run = (await db.execute(select(Run).where(Run.id == payload.run_id))).scalar_one_or_none()
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Run not found")

    task = (await db.execute(select(Task).where(Task.id == run.task_id))).scalar_one()
    responses = (
        await db.execute(select(Response).where(Response.run_id == run.id))
    ).scalars().all()
    resp_map = {r.id: r for r in responses}

    results = []
    if payload.use_llm_judge:
        for r in responses:
            if r.status != "success":
                results.append(
                    {
                        "response_id": r.id,
                        "blind_label": r.blind_label,
                        "model_id": r.model_id,
                        "quality_score": None,
                        "speed_score": None,
                        "cost_score": None,
                        "combined_score": None,
                        "rationale": f"Skipped ({r.status})",
                    }
                )
                continue
            judge_res = await evaluate_with_llm_judge(
                client=request.app.state.http_client,
                judge_model=payload.judge_model,
                prompt=run.prompt_used,
                output_text=r.output_text or "",
            )
            q = judge_res["quality_score"]
            s = score_speed(r.latency_ms)
            c = score_cost(r.cost_usd)
            combined = compute_combined_score(task.alpha, task.beta, task.gamma, q, s, c)
            vote = Vote(
                response_id=r.id,
                task_id=task.id,
                user_id=current_user.id,
                is_llm_judge=True,
                judge_model=payload.judge_model,
                quality_score=q,
                speed_score=s,
                cost_score=c,
                combined_score=combined,
            )
            db.add(vote)
            results.append(
                {
                    "response_id": r.id,
                    "blind_label": r.blind_label,
                    "model_id": r.model_id,
                    "quality_score": q,
                    "speed_score": s,
                    "cost_score": c,
                    "combined_score": combined,
                    "rationale": judge_res["rationale"],
                }
            )
    else:
        for item in payload.votes:
            r = resp_map.get(item.response_id)
            if not r or r.status != "success":
                continue
            combined = compute_combined_score(
                task.alpha,
                task.beta,
                task.gamma,
                item.quality_score,
                item.speed_score,
                item.cost_score,
            )
            vote = Vote(
                response_id=r.id,
                task_id=task.id,
                user_id=current_user.id,
                is_llm_judge=False,
                judge_model=None,
                quality_score=item.quality_score,
                speed_score=item.speed_score,
                cost_score=item.cost_score,
                combined_score=combined,
            )
            db.add(vote)
            results.append(
                {
                    "response_id": r.id,
                    "blind_label": r.blind_label,
                    "model_id": r.model_id,
                    "quality_score": item.quality_score,
                    "speed_score": item.speed_score,
                    "cost_score": item.cost_score,
                    "combined_score": combined,
                }
            )

    await db.commit()
    return {"run_id": run.id, "results": results}
