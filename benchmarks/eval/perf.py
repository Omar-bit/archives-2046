"""Speed and resource measurements on the evaluation scenarios (local model).

    .venv-rag/bin/python benchmarks/eval/perf.py

Uses the frozen passages. Measures start-up with and without priming, streaming,
the response cache, concurrent requests, the token estimate, memory and CPU.
"""

from __future__ import annotations

import asyncio
import json
import statistics
import sys
import threading
import time
from dataclasses import replace
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent.parent / "src"), str(HERE.parent.parent), str(HERE), str(HERE.parent)]

import psutil  # noqa: E402

from museum_llm import MuseumLLM, Settings  # noqa: E402
from museum_llm.budget import estimate_tokens  # noqa: E402
from pipeline.link import search_query, to_passage  # noqa: E402

from run import percentile  # noqa: E402
from scenarios import SCENARIOS  # noqa: E402

CACHE = json.loads((HERE / "retrieved.json").read_text(encoding="utf-8"))


def request(s) -> dict:
    history = [
        {"role": role, "content": text}
        for turn in s.history
        for role, text in zip(("user", "assistant"), turn)
    ]
    chunks = CACHE.get(f"{s.npc}|{search_query(s.question, history)}", [])
    return {"question": s.question, "context": [to_passage(c) for c in chunks],
            "history": history, "npc_id": s.npc}


def ms(started: float) -> float:
    return (time.perf_counter() - started) * 1000


def summary(values: list[float]) -> dict:
    return {"median": round(statistics.median(values)), "mean": round(statistics.mean(values)),
            "p95": round(percentile(values, 0.95))}


class Sampler(threading.Thread):
    """Peak memory and mean CPU of the model server's processes while requests run."""

    def __init__(self) -> None:
        super().__init__(daemon=True)
        self.stop = threading.Event()
        self.rss: list[float] = []
        self.cpu: list[float] = []
        self.processes: dict[int, psutil.Process] = {}

    def run(self) -> None:
        while not self.stop.is_set():
            rss = cpu = 0.0
            for p in psutil.process_iter(["name", "pid"]):
                name = (p.info["name"] or "").lower()
                if "ollama" not in name and "llama-server" not in name:
                    continue
                process = self.processes.setdefault(p.pid, p)
                try:
                    rss += process.memory_info().rss / 2**20
                    cpu += process.cpu_percent()
                except psutil.Error:
                    continue
            self.rss.append(rss)
            self.cpu.append(cpu)
            self.stop.wait(0.5)


async def start_up(prime: bool) -> dict:
    settings = replace(Settings.from_env(), prime_on_warmup=prime)
    async with MuseumLLM(settings) as llm:
        await llm.router.local.unload()
        await asyncio.sleep(2)
        started = time.perf_counter()
        await llm.warmup()
        warmup = ms(started)
        first = await llm.generate(**request(SCENARIOS[1]), use_cache=False)
    return {"prime": prime, "warmup_ms": round(warmup),
            "first_request_ttft_ms": round(first.metrics.ttft_ms),
            "first_request_total_ms": round(first.metrics.total_ms),
            "first_request_load_ms": round(first.metrics.load_ms or 0)}


async def main() -> None:
    report: dict = {"start_up": [await start_up(False), await start_up(True)]}
    requests = [request(s) for s in SCENARIOS if not s.tamper]
    async with MuseumLLM(Settings.from_env()) as llm:
        await llm.warmup()
        sampler = Sampler()
        sampler.start()

        # Streaming, cold cache: what a visitor waits for.
        visible, totals, ratios = [], [], []
        for item in requests:
            started = time.perf_counter()
            first = None
            async for chunk in llm.stream(**item):
                if chunk.delta and first is None:
                    first = ms(started)
                if chunk.response:
                    prompt = llm._prepare(item["question"], item["context"], None,
                                          item["npc_id"], item["history"], "fr", None)
                    estimate = sum(estimate_tokens(m.content) for m in prompt.messages)
                    if chunk.response.metrics.input_tokens:
                        ratios.append(estimate / chunk.response.metrics.input_tokens)
            visible.append(first)
            totals.append(ms(started))
        report["streaming"] = {"first_visible_text_ms": summary(visible),
                               "total_ms": summary(totals)}
        report["token_estimate_over_real"] = {
            "min": round(min(ratios), 2), "median": round(statistics.median(ratios), 2),
            "max": round(max(ratios), 2)}

        # Cache: the same questions again.
        before = llm.cache.hits
        hits = []
        for item in requests:
            started = time.perf_counter()
            await llm.generate(**item)
            hits.append(ms(started))
        report["cache"] = {"hit_rate": f"{llm.cache.hits - before}/{len(requests)}",
                           "hit_ms": {"median": round(statistics.median(hits), 2),
                                      "p95": round(percentile(hits, 0.95), 2)}}

        # Five visitors at once.
        llm.cache.clear()

        async def timed(item):
            started = time.perf_counter()
            await llm.generate(**item)
            return ms(started)

        different = await asyncio.gather(*(timed(i) for i in requests[:5]))
        llm.cache.clear()
        started = time.perf_counter()
        same = await asyncio.gather(*(llm.generate(**requests[0]) for _ in range(5)))
        report["five_at_once"] = {
            "different_ms": [round(v) for v in sorted(different)],
            "identical_total_ms": round(ms(started)),
            "identical_generations": sum(not r.cached for r in same),
        }

        sampler.stop.set()
        sampler.join()
        busy = [c for c in sampler.cpu if c > 1]
        report["resources"] = {
            "model_server_peak_rss_mb": round(max(sampler.rss)),
            "model_server_mean_cpu_percent": round(statistics.mean(busy)) if busy else 0,
            "module_process_rss_mb": round(psutil.Process().memory_info().rss / 2**20),
        }
    path = HERE.parent / "results" / "eval_perf.json"
    path.write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
