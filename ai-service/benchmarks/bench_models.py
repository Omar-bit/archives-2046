"""Compare candidate local models on speed, memory, size and answer quality.

    python benchmarks/bench_models.py --models qwen3:0.6b qwen3:1.7b --name models_gpu
    python benchmarks/bench_models.py --models qwen3:1.7b --cpu --threads 4 --name models_cpu
"""

from __future__ import annotations

import argparse
import asyncio
import time

import httpx

import common
from cases import CASES, HELD_OUT, NPC_IDS, score
from mock_data import PLACEHOLDER_NPCS
from mock_data import DOCS
from museum_llm import GenerationParams, MuseumLLM, Settings

PERF_QUESTIONS = (
    ("en", "Tell me the whole story of the first iPhone.", "iphone_en"),
    ("fr", "Raconte-moi les débuts de Twitter.", "twitter_fr"),
    ("ar", "احكِ لي ما حدث في تونس.", "bouazizi_ar"),
)


async def perf(llm: MuseumLLM, runs: int) -> dict:
    """Uncached latency: a different NPC name per call defeats prompt-prefix reuse."""
    samples = []
    params = GenerationParams(temperature=0.0, max_output_tokens=160, seed=42)
    with common.Sampler() as sampler:
        for run in range(runs):
            for index, (language, question, key) in enumerate(PERF_QUESTIONS):
                npc = {"name": f"Guide-{run}{index}", "role": "museum guide"}
                response = await llm.generate(
                    question, [DOCS[key]], npc, language=language,
                    params=params, use_cache=False,
                )
                m = response.metrics
                samples.append(
                    {
                        "language": language,
                        "ttft_ms": m.ttft_ms,
                        "total_ms": m.total_ms,
                        "tokens_per_second": m.tokens_per_second,
                        "input_tokens": m.input_tokens,
                        "output_tokens": m.output_tokens,
                    }
                )
    summary = {
        key: common.median([s[key] for s in samples])
        for key in ("ttft_ms", "total_ms", "tokens_per_second", "input_tokens", "output_tokens")
    }
    return {**summary, **sampler.summary(), "samples": samples}


async def quality(llm: MuseumLLM, cases=CASES) -> dict:
    params = GenerationParams(temperature=0.0, max_output_tokens=300, seed=42)
    rows = []
    for case in cases:
        response = await llm.generate(
            case.question, case.documents, npc_id=NPC_IDS[case.npc], language=case.language,
            params=params, use_cache=False,
        )
        rows.append(
            {
                "id": case.id,
                "kind": case.kind,
                "language": case.language,
                "question": case.question,
                "answer": response.text,
                "finish_reason": response.finish_reason,
                "total_ms": round(response.metrics.total_ms, 1),
                "unverified_numbers": response.unverified_numbers,
                **score(case, response.text),
            }
        )

    def tally(key: str) -> dict:
        groups: dict[str, list[bool]] = {}
        for row in rows:
            groups.setdefault(row[key], []).append(row["passed"])
        return {name: f"{sum(v)}/{len(v)}" for name, v in groups.items()}

    return {
        "passed": sum(r["passed"] for r in rows),
        "total": len(rows),
        "wrong_language": sum(not r["language_ok"] for r in rows),
        "by_language": tally("language"),
        "by_kind": tally("kind"),
        "median_total_ms": common.median([r["total_ms"] for r in rows]),
        "cases": rows,
    }


async def bench(model: str, args: argparse.Namespace) -> dict:
    common.unload_all()
    settings = Settings(
        npc_dir=str(PLACEHOLDER_NPCS),
        local_model=model,
        num_gpu=0 if args.cpu else None,
        num_thread=args.threads,
        keep_alive="10m",
        local_timeout_s=600,
    )
    async with MuseumLLM(settings) as llm:
        started = time.perf_counter()
        await llm.warmup()
        load_ms = (time.perf_counter() - started) * 1000
        result: dict = {"model": model, "load_ms": round(load_ms)}
        result["perf"] = await perf(llm, args.runs)
        if not args.skip_quality:
            result["quality"] = await quality(llm)
            result["held_out"] = await quality(llm, HELD_OUT)
        async with httpx.AsyncClient(base_url=common.OLLAMA, trust_env=False) as client:
            tags = (await client.get("/api/tags")).json()["models"]
            loaded = (await client.get("/api/ps")).json()["models"]
        result["disk_mb"] = next(round(t["size"] / 1e6) for t in tags if t["name"] == model)
        entry = next(m for m in loaded if m["name"] == model)
        result["ollama_loaded_mb"] = round(entry["size"] / 1e6)
        result["ollama_vram_mb"] = round(entry["size_vram"] / 1e6)
        footprints = [common.footprint_mb(p.pid) for p in common.runner_processes()]
        footprints = [f for f in footprints if f is not None]
        result["footprint_peak_mb"] = round(sum(footprints)) if footprints else None
    common.unload_all()
    return result


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", nargs="+", required=True)
    parser.add_argument("--name", default="models_gpu")
    parser.add_argument("--cpu", action="store_true", help="force CPU inference")
    parser.add_argument("--threads", type=int, default=None)
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--skip-quality", action="store_true")
    args = parser.parse_args()

    report = {"environment": common.environment(), "cpu_only": args.cpu,
              "threads": args.threads, "models": []}
    for model in args.models:
        print(f"== {model}", flush=True)
        try:
            result = await bench(model, args)
        except Exception as error:  # keep the other models' results
            result = {"model": model, "error": f"{type(error).__name__}: {error}"}
        report["models"].append(result)
        p, q = result.get("perf", {}), result.get("quality", {})
        print(
            f"   passed {q.get('passed')}/{q.get('total')}  "
            f"held-out {result.get('held_out', {}).get('passed')}/6  ttft {p.get('ttft_ms')} ms  "
            f"total {p.get('total_ms')} ms  {p.get('tokens_per_second')} tok/s  "
            f"footprint {result.get('footprint_peak_mb')} MB  {result.get('error', '')}",
            flush=True,
        )
        common.save(args.name, report)


if __name__ == "__main__":
    asyncio.run(main())
