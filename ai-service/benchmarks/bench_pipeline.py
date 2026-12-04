"""Measure each optimisation, and baseline against optimised on an identical workload.

    python benchmarks/bench_pipeline.py --model qwen3:4b-instruct-2507-q4_K_M
    python benchmarks/bench_pipeline.py --model qwen3:1.7b --cpu-threads 4 \
        --only context_and_memory --name pipeline_cpu
"""

from __future__ import annotations

import argparse
import asyncio
import time

import httpx

import common
from cases import CASES, NPCS, score
from museum_llm import Document, GenerationParams, Message, MuseumLLM, Settings
from museum_llm.budget import estimate_tokens
from museum_llm.prompts import build_messages, system_prompt, user_prompt

GROUNDED = [c for c in CASES if c.kind in ("grounded", "premise")]
PARAMS = GenerationParams(temperature=0.0, max_output_tokens=300, seed=42)
CPU: dict = {}  # filled by --cpu-threads


def padded(case) -> list[Document]:
    """The relevant passage ranked first, followed by overlapping, unrelated chunks.

    The padding is synthetic: it stands for the long tail of a generous top-k.
    """
    def note(i: int) -> str:
        return (
            f"Catalogue note {i}: exhibit {i * 37} is displayed in room {i % 9 + 1} and was "
            f"restored by workshop {i % 5 + 1} using method {i * 11}."
        )

    documents = [Document(d.text, d.source, d.year, score=0.9) for d in case.documents]
    for chunk in range(12):
        text = " ".join(note(i) for i in range(chunk * 5, chunk * 5 + 6))  # 1 sentence overlap
        documents.append(Document(text, f"catalogue/{chunk}", score=0.5 - chunk / 100))
    return documents


def long_history() -> list[Message]:
    turns = []
    for i in range(10):
        turns.append(Message("user", f"Tell me about object number {i} in this gallery."))
        turns.append(
            Message("assistant", f"Object number {i} is a keepsake from my time. " * 4)
        )
    return turns


async def run_cases(llm: MuseumLLM, cases, *, context=None, history=(), params=PARAMS,
                    use_cache=False) -> dict:
    rows = []
    for case in cases:
        response = await llm.generate(
            case.question,
            context(case) if context else case.documents,
            NPCS[case.npc],
            history=history,
            language=case.language,
            params=params,
            use_cache=use_cache,
        )
        m = response.metrics
        rows.append(
            {
                "id": case.id,
                "answer": response.text,
                "cached": response.cached,
                "ttft_ms": m.ttft_ms,
                "total_ms": m.total_ms,
                "input_tokens": m.input_tokens,
                "output_tokens": m.output_tokens,
                "passed": score(case, response.text)["passed"],
            }
        )
    return {
        "passed": f"{sum(r['passed'] for r in rows)}/{len(rows)}",
        "wall_s": round(sum(r["total_ms"] for r in rows) / 1000, 2),
        "input_tokens_total": sum(r["input_tokens"] or 0 for r in rows),
        "output_tokens_total": sum(r["output_tokens"] or 0 for r in rows),
        **{f"median_{k}": common.median([r[k] for r in rows])
           for k in ("ttft_ms", "total_ms", "input_tokens", "output_tokens")},
        "cases": rows,
    }


def settings(model: str, **overrides) -> Settings:
    # num_ctx is the same everywhere so that memory and reloads do not confound results.
    values = dict(local_model=model, num_ctx=8192, keep_alive="10m", local_timeout_s=600,
                  **CPU)
    values.update(overrides)
    return Settings(**values)


UNOPTIMISED = dict(
    context_token_budget=6000, history_token_budget=1000, max_history_messages=100,
    max_output_tokens=1024, cache_enabled=False,
)


async def ablations(model: str) -> dict:
    report: dict = {}
    full = dict(context_token_budget=6000, history_token_budget=1000, max_history_messages=100)

    async with MuseumLLM(settings(model, **full)) as llm:
        await llm.warmup()
        report["context_full"] = await run_cases(llm, GROUNDED, context=padded)
    async with MuseumLLM(settings(model)) as llm:
        report["context_budgeted"] = await run_cases(llm, GROUNDED, context=padded)

    history = long_history()
    async with MuseumLLM(settings(model, **full)) as llm:
        report["history_full"] = await run_cases(llm, GROUNDED, history=history)
    async with MuseumLLM(settings(model, max_history_messages=4)) as llm:
        report["history_4_messages"] = await run_cases(llm, GROUNDED, history=history)
    async with MuseumLLM(settings(model)) as llm:
        report["history_default"] = await run_cases(llm, GROUNDED, history=history)

        verbose = GROUNDED[:6]
        for limit in (80, 160, 300):
            params = GenerationParams(temperature=0.0, max_output_tokens=limit, seed=42)
            report[f"output_limit_{limit}"] = await run_cases(llm, verbose, params=params)

        llm.cache.clear()
        report["cache_cold"] = await run_cases(llm, CASES, use_cache=True)
        report["cache_warm"] = await run_cases(llm, CASES, use_cache=True)
        report["cache_stats"] = {"hits": llm.cache.hits, "misses": llm.cache.misses}
    return report


async def end_to_end(model: str) -> dict:
    """Same requests, same order. A third are repeats, as for popular museum questions."""
    workload = list(CASES) + [c for c in CASES if c.kind == "grounded"]
    history = long_history()
    report = {}
    for label, overrides, warm in (
        ("baseline", UNOPTIMISED, False),
        ("optimised", {}, True),
    ):
        common.unload_all()
        async with MuseumLLM(settings(model, **overrides)) as llm:
            started = time.perf_counter()
            if warm:
                await llm.warmup()
            warmup_s = time.perf_counter() - started
            with common.Sampler() as sampler:
                result = await run_cases(
                    llm, workload, context=padded, history=history,
                    params=llm.default_params if label == "optimised"
                    else GenerationParams(0.2, 0.9, 1024, 42),
                    use_cache=label == "optimised",
                )
            result.update(warmup_s=round(warmup_s, 2), **sampler.summary())
            result["first_request_ms"] = round(result["cases"][0]["total_ms"], 1)
        report[label] = result
    return report


async def warmup_effect(model: str) -> dict:
    out = {}
    case = GROUNDED[0]
    for label, warm in (("cold", False), ("warmed", True)):
        common.unload_all()
        async with MuseumLLM(settings(model)) as llm:
            if warm:
                await llm.warmup()
            response = await llm.generate(
                case.question, case.documents, NPCS[case.npc], language="en",
                params=PARAMS, use_cache=False,
            )
            out[label] = {
                "first_request_ms": round(response.metrics.total_ms, 1),
                "ttft_ms": round(response.metrics.ttft_ms, 1),
                "load_ms": round(response.metrics.load_ms or 0, 1),
            }
    return out


async def raw_chat(client: httpx.AsyncClient, model: str, messages, think=False) -> dict:
    body = {
        "model": model, "stream": False, "think": think,
        "messages": [m.to_dict() for m in messages],
        "options": {"num_ctx": 8192, "temperature": 0, "seed": 42, "num_predict": 600},
    }
    response = await client.post("/api/chat", json=body)
    response.raise_for_status()
    data = response.json()
    return {
        "input_tokens": data.get("prompt_eval_count"),
        "cached_tokens": data.get("prompt_eval_cached_count"),
        "output_tokens": data.get("eval_count"),
        "prompt_ms": (data.get("prompt_eval_duration") or 0) / 1e6,
        "total_ms": data["total_duration"] / 1e6,
        "answer": data["message"]["content"],
    }


async def prompt_layout_and_thinking(model: str) -> dict:
    """Bypasses the module to compare designs it deliberately does not offer."""
    npc = NPCS["lina"]
    cases = [c for c in CASES if c.language == "en" and c.kind in ("grounded", "premise")]
    cases = cases + [c for c in CASES if c.language == "fr" and c.kind == "grounded"]
    report: dict = {}
    async with httpx.AsyncClient(base_url=common.OLLAMA, trust_env=False, timeout=600) as client:
        for label in ("context_in_last_message", "context_in_system_prompt"):
            rows = []
            for case in cases:
                if label == "context_in_last_message":
                    messages = build_messages(npc, "en", case.question, padded(case)[:5], [])
                else:
                    messages = [
                        Message("system", user_prompt("", padded(case)[:5], "en")
                                + "\n\n" + system_prompt(npc, "en")),
                        Message("user", case.question),
                    ]
                rows.append(await raw_chat(client, model, messages))
            report[label] = {
                k: common.median([r[k] for r in rows[1:]])
                for k in ("input_tokens", "cached_tokens", "prompt_ms", "total_ms")
            }

        for label, think in (("thinking_off", False), ("thinking_on", True)):
            rows = [
                await raw_chat(
                    client, model,
                    build_messages(NPCS[c.npc], c.language, c.question, c.documents, []),
                    think,
                )
                for c in GROUNDED[:4]
            ]
            report[label] = {
                k: common.median([r[k] for r in rows]) for k in ("output_tokens", "total_ms")
            }
    return report


async def context_and_memory(model: str) -> dict:
    """The two settings that matter most on a weak machine: prompt size and num_ctx."""
    report: dict = {}
    full = dict(context_token_budget=6000, history_token_budget=1000, max_history_messages=100)
    for label, overrides in (("context_full", full), ("context_budgeted", {})):
        common.unload_all()
        async with MuseumLLM(settings(model, **overrides)) as llm:
            await llm.warmup()
            report[label] = await run_cases(llm, GROUNDED[:4], context=padded)
    for num_ctx in (8192, 4096, 2560):
        common.unload_all()
        small = dict(context_token_budget=800, history_token_budget=300) if num_ctx < 4096 else {}
        async with MuseumLLM(settings(model, num_ctx=num_ctx, **small)) as llm:
            await run_cases(llm, GROUNDED[:2])
            footprints = [common.footprint_mb(p.pid) for p in common.runner_processes()]
            async with httpx.AsyncClient(base_url=common.OLLAMA, trust_env=False) as client:
                loaded = (await client.get("/api/ps")).json()["models"][0]
            report[f"num_ctx_{num_ctx}"] = {
                "ollama_loaded_mb": round(loaded["size"] / 1e6),
                "footprint_peak_mb": round(sum(f for f in footprints if f)) or None,
            }
    return report


async def token_estimates(model: str) -> dict:
    """How far the character-based estimate is from the model's real token count."""
    ratios: dict[str, list[float]] = {}
    async with httpx.AsyncClient(base_url=common.OLLAMA, trust_env=False, timeout=600) as client:
        for case in CASES:
            messages = build_messages(
                NPCS[case.npc], case.language, case.question, case.documents, []
            )
            actual = (await raw_chat(client, model, messages))["input_tokens"]
            estimate = sum(estimate_tokens(m.content) for m in messages)
            ratios.setdefault(case.language, []).append(estimate / actual)
    return {
        language: {"estimate_over_actual_min": round(min(v), 2),
                   "estimate_over_actual_max": round(max(v), 2)}
        for language, v in ratios.items()
    }


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True)
    parser.add_argument("--name", default="pipeline")
    parser.add_argument("--cpu-threads", type=int, help="force CPU with this many threads")
    parser.add_argument("--only", nargs="+", help="run only these steps")
    args = parser.parse_args()
    if args.cpu_threads:
        CPU.update(num_gpu=0, num_thread=args.cpu_threads)
    report: dict = {"environment": common.environment(), "model": args.model}
    for key, step in (
        ("warmup", warmup_effect),
        ("context_and_memory", context_and_memory),
        ("ablations", ablations),
        ("layout_and_thinking", prompt_layout_and_thinking),
        ("token_estimates", token_estimates),
        ("end_to_end", end_to_end),
    ):
        if args.only and key not in args.only:
            continue
        print(f"== {key}", flush=True)
        report[key] = await step(args.model)
        common.save(args.name, report)
    common.unload_all()


if __name__ == "__main__":
    asyncio.run(main())
