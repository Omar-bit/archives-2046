"""Latency and memory on a constrained, CPU-only Linux container.

    python benchmarks/bench_weak_server.py --cpus 4 2 --memory 4g --models qwen3:1.7b

Needs Docker, the ollama image and models already on this machine. Nothing is
downloaded. The container is a stand-in for a weak server: the host CPU's cores are
probably faster than the real server's, so treat the latencies as optimistic.
"""

from __future__ import annotations

import argparse
import asyncio
import subprocess
import time
from pathlib import Path

import httpx

import common
from bench_models import perf, quality
from cases import CASES
from museum_llm import MuseumLLM, Settings

NAME = "museum-bench"
PORT = 11500
URL = f"http://127.0.0.1:{PORT}"
# One short request per kind and language mix, as a visitor would send them.
TYPICAL = [
    c for c in CASES
    if c.id in ("en-grounded-1", "fr-grounded-1", "ar-grounded-1",
                "en-refusal", "fr-premise", "ar-refusal")
]


def docker(*args: str) -> str:
    return subprocess.run(
        ["docker", *args], capture_output=True, text=True, check=True
    ).stdout.strip()


def stop() -> None:
    subprocess.run(["docker", "rm", "-f", NAME], capture_output=True)


def start(image: str, cpus: int, memory: str) -> None:
    stop()
    docker(
        "run", "-d", "--name", NAME, "--cpus", str(cpus), "--memory", memory,
        "--memory-swap", memory, "-p", f"127.0.0.1:{PORT}:11434",
        "-v", f"{Path.home()}/.ollama/models:/root/.ollama/models:ro",
        "-e", "OLLAMA_NOPRUNE=true", "-e", "OLLAMA_NUM_PARALLEL=1", image,
    )
    for _ in range(120):
        try:
            if httpx.get(f"{URL}/api/version", trust_env=False).status_code == 200:
                return
        except httpx.HTTPError:
            time.sleep(0.5)
    raise RuntimeError("Ollama container did not start")


async def bench(model: str, threads: int) -> dict:
    settings = Settings(
        local_model=model, ollama_url=URL, num_gpu=0, num_thread=threads,
        keep_alive="10m", local_timeout_s=600,
    )
    async with MuseumLLM(settings) as llm:
        started = time.perf_counter()
        await llm.warmup()
        load_s = round(time.perf_counter() - started, 1)
        long_answers = await perf(llm, runs=1)
        typical = await quality(llm, TYPICAL)
    peak = int(docker("exec", NAME, "cat", "/sys/fs/cgroup/memory.peak"))
    return {
        "model": model,
        "load_s": load_s,
        "tokens_per_second": long_answers["tokens_per_second"],
        "long_answer_ttft_ms": long_answers["ttft_ms"],
        "long_answer_total_ms": long_answers["total_ms"],
        "typical_median_ms": typical["median_total_ms"],
        "typical_max_ms": max(c["total_ms"] for c in typical["cases"]),
        "typical_passed": f"{typical['passed']}/{typical['total']}",
        "container_memory_peak_mb": round(peak / 1024**2),
        "cases": typical["cases"],
    }


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", nargs="+", required=True)
    parser.add_argument("--cpus", nargs="+", type=int, default=[4, 2])
    parser.add_argument("--memory", default="4g")
    parser.add_argument("--image", default="ollama/ollama:0.40.3")
    parser.add_argument("--name", default="weak_server")
    args = parser.parse_args()

    report = {"environment": common.environment(), "image": args.image,
              "memory_limit": args.memory, "profiles": {}}
    try:
        for cpus in args.cpus:
            rows = report["profiles"][f"{cpus}cpu"] = []
            for model in args.models:
                start(args.image, cpus, args.memory)  # fresh peak per model
                try:
                    row = await bench(model, cpus)
                except Exception as error:
                    row = {"model": model, "error": f"{type(error).__name__}: {error}"}
                rows.append(row)
                print(cpus, "cpu", {k: v for k, v in row.items() if k != "cases"}, flush=True)
                common.save(args.name, report)
    finally:
        stop()


if __name__ == "__main__":
    asyncio.run(main())
