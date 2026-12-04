"""Quality, latency and network use against the real Groq API.

    GROQ_API_KEY=... python benchmarks/bench_cloud.py

Sends only the made-up evaluation cases. Requests are paced for low rate limits.
"""

from __future__ import annotations

import argparse
import asyncio
from dataclasses import replace

import common
from cases import CASES, HELD_OUT, NPC_IDS, score
from mock_data import PLACEHOLDER_NPCS
from museum_llm import AllProvidersFailed, GenerationParams, MuseumLLM, ProviderRateLimited, Settings


async def ask(llm: MuseumLLM, case, params, pause_s: float):
    for attempt in range(4):
        await asyncio.sleep(pause_s)
        try:
            return await llm.generate(
                case.question, case.documents, npc_id=NPC_IDS[case.npc], language=case.language,
                params=params, use_cache=False,
            )
        except AllProvidersFailed as error:
            cause = error.errors.get("groq")
            if not isinstance(cause, ProviderRateLimited) or attempt == 3:
                raise
            await asyncio.sleep((cause.retry_after or 20) + 1)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pause", type=float, default=4.0, help="seconds between requests")
    parser.add_argument("--name", default="cloud_groq")
    args = parser.parse_args()
    settings = replace(Settings.from_env(), mode="cloud", npc_dir=str(PLACEHOLDER_NPCS))
    params = GenerationParams(temperature=0.0, max_output_tokens=300, seed=42)
    report: dict = {"environment": common.environment(), "model": settings.groq_model}
    async with MuseumLLM(settings) as llm:
        for name, cases in (("evaluation", CASES), ("held_out", HELD_OUT)):
            rows = []
            for case in cases:
                response = await ask(llm, case, params, args.pause)
                m = response.metrics
                rows.append(
                    {
                        "id": case.id, "language": case.language, "answer": response.text,
                        "finish_reason": response.finish_reason, "ttft_ms": m.ttft_ms,
                        "unverified_numbers": response.unverified_numbers,
                        "total_ms": m.total_ms, "input_tokens": m.input_tokens,
                        "output_tokens": m.output_tokens,
                        "tokens_per_second": m.tokens_per_second,
                        "bytes_sent": m.network_bytes_sent,
                        "bytes_received": m.network_bytes_received,
                        **score(case, response.text),
                    }
                )
                print("PASS" if rows[-1]["passed"] else "FAIL", case.id,
                      response.text.replace("\n", " ")[:200], flush=True)
            report[name] = {
                "passed": sum(r["passed"] for r in rows),
                "total": len(rows),
                **{f"median_{k}": common.median([r[k] for r in rows])
                   for k in ("ttft_ms", "total_ms", "input_tokens", "output_tokens",
                             "tokens_per_second", "bytes_sent", "bytes_received")},
                "cases": rows,
            }
            common.save(args.name, report)
    for name in ("evaluation", "held_out"):
        print(name, {k: v for k, v in report[name].items() if k != "cases"})


if __name__ == "__main__":
    asyncio.run(main())
