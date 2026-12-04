"""Ollama against a standalone llama.cpp server, on the same GGUF file.

    python benchmarks/bench_runtime.py --model qwen3:1.7b
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import time
from pathlib import Path

import httpx

import common

PROMPT = [{"role": "user", "content": "Explain how the web changed daily life since 2006."}]
MAX_TOKENS = 200
PORT = 18089


def gguf_path(model: str) -> Path:
    """The weights file Ollama downloaded for `model`."""
    name, tag = model.split(":")
    base = Path(os.environ.get("OLLAMA_MODELS", Path.home() / ".ollama" / "models"))
    manifest = json.loads(
        (base / "manifests/registry.ollama.ai/library" / name / tag).read_text()
    )
    layer = next(x for x in manifest["layers"] if x["mediaType"].endswith(".model"))
    return base / "blobs" / layer["digest"].replace(":", "-")


def timed_stream(client: httpx.Client, path: str, body: dict, parse) -> dict:
    """TTFT and total time measured by the client, counters taken from the server."""
    started = time.perf_counter()
    ttft = None
    counters: dict = {}
    with client.stream("POST", path, json=body) as response:
        response.raise_for_status()
        for line in response.iter_lines():
            text, found = parse(line)
            if text and ttft is None:
                ttft = (time.perf_counter() - started) * 1000
            counters.update(found)
    return {"ttft_ms": ttft, "total_ms": (time.perf_counter() - started) * 1000, **counters}


def parse_ollama(line: str):
    data = json.loads(line)
    counters = {}
    if data.get("done"):
        counters = {
            "input_tokens": data["prompt_eval_count"],
            "output_tokens": data["eval_count"],
            "tokens_per_second": data["eval_count"] / (data["eval_duration"] / 1e9),
        }
    return data.get("message", {}).get("content"), counters


def parse_llamacpp(line: str):
    if not line.startswith("data:") or line.endswith("[DONE]"):
        return None, {}
    data = json.loads(line[5:])
    counters = {}
    if timings := data.get("timings"):
        counters = {
            "input_tokens": timings["prompt_n"],
            "output_tokens": timings["predicted_n"],
            "tokens_per_second": timings["predicted_per_second"],
        }
    choices = data.get("choices") or [{}]
    return (choices[0].get("delta") or {}).get("content"), counters


def summarise(load_ms: float, runs: list[dict], sampler: common.Sampler) -> dict:
    footprints = [common.footprint_mb(p.pid) for p in common.runner_processes()]
    footprints = [f for f in footprints if f is not None]
    keys = ("ttft_ms", "total_ms", "tokens_per_second", "input_tokens", "output_tokens")
    return {
        "load_ms": round(load_ms),
        **{k: common.median([r.get(k) for r in runs]) for k in keys},
        "footprint_peak_mb": round(sum(footprints)) if footprints else None,
        **sampler.summary(),
    }


def run_ollama(model: str, runs: int, cpu: bool, threads: int | None) -> dict:
    common.unload_all()
    options = {"num_ctx": 4096}
    if cpu:
        options["num_gpu"] = 0
    if threads:
        options["num_thread"] = threads
    with httpx.Client(base_url=common.OLLAMA, trust_env=False, timeout=600) as client:
        started = time.perf_counter()
        client.post("/api/chat", json={"model": model, "messages": [], "options": options})
        load_ms = (time.perf_counter() - started) * 1000
        body = {
            "model": model, "messages": PROMPT, "think": False,
            "options": {**options, "temperature": 0, "seed": 42, "num_predict": MAX_TOKENS},
        }
        with common.Sampler() as sampler:
            samples = [timed_stream(client, "/api/chat", body, parse_ollama) for _ in range(runs)]
        result = summarise(load_ms, samples, sampler)
    common.unload_all()
    return result


def run_llamacpp(model: str, runs: int, cpu: bool, threads: int | None) -> dict:
    common.unload_all()
    command = [
        "llama-server", "--model", str(gguf_path(model)), "--port", str(PORT),
        "--host", "127.0.0.1", "-c", "4096", "-np", "1", "--jinja", "--offline",
    ]
    if cpu:
        command += ["-ngl", "0", "--device", "none"]
    if threads:
        command += ["-t", str(threads)]
    started = time.perf_counter()
    server = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        with httpx.Client(
            base_url=f"http://127.0.0.1:{PORT}", trust_env=False, timeout=600
        ) as client:
            while True:
                if server.poll() is not None:
                    raise RuntimeError("llama-server exited during start-up")
                try:
                    if client.get("/health").status_code == 200:
                        break
                except httpx.HTTPError:
                    pass
                time.sleep(0.1)
            load_ms = (time.perf_counter() - started) * 1000
            body = {
                "messages": PROMPT, "stream": True, "temperature": 0, "seed": 42,
                "max_tokens": MAX_TOKENS, "cache_prompt": False,
                "chat_template_kwargs": {"enable_thinking": False},
            }
            with common.Sampler() as sampler:
                samples = [
                    timed_stream(client, "/v1/chat/completions", body, parse_llamacpp)
                    for _ in range(runs)
                ]
            return summarise(load_ms, samples, sampler)
    finally:
        server.terminate()
        server.wait(timeout=30)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default="qwen3:1.7b")
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--threads", type=int, default=4, help="threads for the CPU runs")
    args = parser.parse_args()
    version = subprocess.run(["llama-server", "--version"], capture_output=True, text=True)
    report = {
        "environment": common.environment(),
        "llama_cpp": (version.stderr or version.stdout).splitlines()[0],
        "model": args.model,
        "results": {},
    }
    for label, cpu in (("gpu", False), ("cpu", True)):
        threads = args.threads if cpu else None
        for runtime, function in (("ollama", run_ollama), ("llama.cpp", run_llamacpp)):
            print(f"== {runtime} {label}", flush=True)
            result = function(args.model, args.runs, cpu, threads)
            report["results"][f"{runtime}/{label}"] = result
            print("  ", result, flush=True)
            common.save("runtime", report)


if __name__ == "__main__":
    main()
