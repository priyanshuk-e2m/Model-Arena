import os
from pathlib import Path
from typing import Any

import httpx

PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "llm_judge_v1.txt"
OPENROUTER_DECISIONS_URL = "https://openrouter.ai/api/v1/decisions"

DEFAULT_JUDGE_MODEL = os.getenv("DEFAULT_JUDGE_MODEL", "langchain/raven-1:free")


def score_speed(latency_ms: int | None) -> int:
    if latency_ms is None:
        return 1
    if latency_ms < 5000:
        return 5
    if latency_ms < 10000:
        return 4
    if latency_ms < 15000:
        return 3
    if latency_ms < 25000:
        return 2
    return 1


def score_cost(cost_usd: float | None) -> int:
    if cost_usd is None:
        return 1
    if cost_usd <= 0:
        return 5
    if cost_usd < 0.002:
        return 4
    if cost_usd < 0.010:
        return 3
    if cost_usd < 0.030:
        return 2
    return 1


def compute_combined_score(
    alpha: float,
    beta: float,
    gamma: float,
    quality: int,
    speed: int,
    cost: int,
) -> float:
    return round(alpha * quality + beta * speed + gamma * cost, 2)


async def evaluate_with_llm_judge(
    client: httpx.AsyncClient,
    judge_model: str,
    prompt: str,
    output_text: str,
) -> dict[str, Any]:
    """Call OpenRouter Decisions API (langchain/raven-1:free) to score response quality (1-5)."""
    instructions = PROMPT_PATH.read_text(encoding="utf-8")
    resolved_model = judge_model or DEFAULT_JUDGE_MODEL
    api_key = os.getenv("OPENROUTER_API_KEY", "")

    payload = {
        "model": resolved_model,
        "state": [
            {"role": "human", "content": prompt},
            {"role": "ai", "content": output_text},
        ],
        "questions": {
            "response_quality": {
                "type": "score",
                "instructions": instructions,
                "criteria": [
                    "Very Poor — irrelevant, incorrect, or unusable.",
                    "Poor — misses key requirements or contains significant errors.",
                    "Acceptable — addresses the prompt partially or with noticeable flaws.",
                    "Good — mostly accurate and helpful with minor gaps.",
                    "Exceptional — accurate, complete, clear, and directly solves the prompt.",
                ],
            }
        },
    }

    resp = await client.post(
        OPENROUTER_DECISIONS_URL,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json=payload,
    )
    if resp.status_code >= 400:
        raise ValueError(f"OpenRouter Decisions API {resp.status_code}: {resp.text}")
    data = resp.json()

    answers = data.get("answers", data)
    q_result = answers.get("response_quality", {})
    raw_score = q_result.get("score") or q_result.get("value") or 3
    quality = max(1, min(5, round(float(raw_score))))
    rationale = q_result.get("rationale") or f"Scored {quality}/5 by {resolved_model}"

    return {
        "quality_score": quality,
        "rationale": str(rationale),
    }
