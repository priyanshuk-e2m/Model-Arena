import asyncio
import json
import os
import time
from collections.abc import AsyncGenerator
from typing import Any

import httpx

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL_TIMEOUT_SECONDS = 30.0


def _get_headers() -> dict[str, str]:
    api_key = os.getenv("OPENROUTER_API_KEY", "")
    return {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }


async def _stream_single_model(
    client: httpx.AsyncClient,
    model_id: str,
    blind_label: str,
    prompt: str,
    cost_per_m_tokens: float,
    queue: asyncio.Queue[dict[str, Any]],
) -> None:
    start = time.perf_counter()
    output_parts: list[str] = []
    input_tokens = 0
    output_tokens = 0
    cost_usd: float | None = None

    payload = {
        "model": model_id,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": 4000,
        "stream": True,
        "stream_options": {"include_usage": True},
    }

    try:
        async with asyncio.timeout(MODEL_TIMEOUT_SECONDS):
            async with client.stream(
                "POST",
                OPENROUTER_BASE_URL,
                headers=_get_headers(),
                json=payload,
            ) as resp:
                if resp.status_code != 200:
                    body = await resp.aread()
                    await queue.put(
                        {
                            "type": "error",
                            "blind_label": blind_label,
                            "model_id": model_id,
                            "status": "error",
                            "error": f"HTTP {resp.status_code}: {body.decode(errors='ignore')[:200]}",
                            "latency_ms": int((time.perf_counter() - start) * 1000),
                        }
                    )
                    return

                async for line in resp.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    data_str = line[6:].strip()
                    if data_str == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data_str)
                    except json.JSONDecodeError:
                        continue

                    choices = chunk.get("choices") or []
                    if choices:
                        delta = choices[0].get("delta", {}).get("content")
                        if delta:
                            output_parts.append(delta)
                            await queue.put(
                                {
                                    "type": "delta",
                                    "blind_label": blind_label,
                                    "content": delta,
                                }
                            )

                    usage = chunk.get("usage")
                    if usage:
                        input_tokens = usage.get("prompt_tokens", input_tokens)
                        output_tokens = usage.get("completion_tokens", output_tokens)
                        if usage.get("cost") is not None:
                            cost_usd = float(usage["cost"])

        if cost_usd is None:
            cost_usd = round(((input_tokens + output_tokens) / 1_000_000) * cost_per_m_tokens, 6)

        latency_ms = int((time.perf_counter() - start) * 1000)
        await queue.put(
            {
                "type": "done",
                "blind_label": blind_label,
                "model_id": model_id,
                "status": "success",
                "output_text": "".join(output_parts),
                "latency_ms": latency_ms,
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "cost_usd": cost_usd,
            }
        )
    except TimeoutError:
        await queue.put(
            {
                "type": "error",
                "blind_label": blind_label,
                "model_id": model_id,
                "status": "timeout",
                "error": f"Timed out after {MODEL_TIMEOUT_SECONDS}s",
                "latency_ms": int((time.perf_counter() - start) * 1000),
            }
        )
    except httpx.HTTPError as exc:
        await queue.put(
            {
                "type": "error",
                "blind_label": blind_label,
                "model_id": model_id,
                "status": "error",
                "error": str(exc),
                "latency_ms": int((time.perf_counter() - start) * 1000),
            }
        )


async def run_models_parallel(
    client: httpx.AsyncClient,
    models: list[dict[str, Any]],
    prompt: str,
) -> AsyncGenerator[dict[str, Any], None]:
    """Run models in parallel and yield SSE-ready events as they arrive."""
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    tasks = [
        asyncio.create_task(
            _stream_single_model(
                client=client,
                model_id=m["model_id"],
                blind_label=m["blind_label"],
                prompt=prompt,
                cost_per_m_tokens=float(m.get("cost_usd", 0.0)),
                queue=queue,
            )
        )
        for m in models
    ]

    finished = 0
    total = len(tasks)
    try:
        while finished < total:
            event = await queue.get()
            if event["type"] in ("done", "error"):
                finished += 1
            yield event
    finally:
        await asyncio.gather(*tasks, return_exceptions=True)


async def retry_single_model(
    client: httpx.AsyncClient,
    model_id: str,
    blind_label: str,
    prompt: str,
    cost_per_m_tokens: float = 0.0,
) -> dict[str, Any]:
    """Retry a single failed/timed-out model and return its final result dict."""
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    await _stream_single_model(
        client=client,
        model_id=model_id,
        blind_label=blind_label,
        prompt=prompt,
        cost_per_m_tokens=cost_per_m_tokens,
        queue=queue,
    )
    final_event: dict[str, Any] = {
        "type": "error",
        "blind_label": blind_label,
        "model_id": model_id,
        "status": "error",
        "error": "No result produced",
    }
    while not queue.empty():
        ev = queue.get_nowait()
        if ev["type"] in ("done", "error"):
            final_event = ev
    return final_event
