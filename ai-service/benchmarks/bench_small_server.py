"""Test inside the limits of a small hosted server: 512 MB RAM and 0.1 CPU.

    docker compose build llm
    python benchmarks/bench_small_server.py

Two questions:
  1. Can the smallest local model answer at all under these limits?
  2. What does the module itself cost in cloud mode?

Part 2 talks to a stand-in for Groq running on the host, which answers instantly. It
measures the module's own overhead and memory, NOT Groq's latency or answer quality.
Nothing is downloaded.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import httpx

import common

MEMORY, CPUS = "512m", "0.1"
OLLAMA_NAME, OLLAMA_PORT, MOCK_PORT = "museum-small", 11501, 18777


def run(*args: str, **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(["docker", *args], capture_output=True, text=True, **kwargs)


def local_model(image: str, model: str, limit_s: int) -> dict:
    """One short question to a local model, with the smallest settings that make sense."""
    run("rm", "-f", OLLAMA_NAME)
    run(
        "run", "-d", "--name", OLLAMA_NAME, "--memory", MEMORY, "--memory-swap", MEMORY,
        "--cpus", CPUS, "-p", f"127.0.0.1:{OLLAMA_PORT}:11434",
        "-v", f"{Path.home()}/.ollama/models:/root/.ollama/models:ro",
        "-e", "OLLAMA_NOPRUNE=true", image, check=True,
    )
    result: dict = {"model": model, "time_limit_s": limit_s}
    started = time.perf_counter()
    try:
        with httpx.Client(
            base_url=f"http://127.0.0.1:{OLLAMA_PORT}", trust_env=False, timeout=limit_s
        ) as client:
            for _ in range(600):
                try:
                    client.get("/api/version")
                    break
                except httpx.HTTPError:
                    time.sleep(0.5)
            result["server_start_s"] = round(time.perf_counter() - started, 1)
            started = time.perf_counter()
            response = client.post(
                "/api/chat",
                json={
                    "model": model, "stream": False, "think": False,
                    "messages": [{"role": "user", "content": "In one sentence: what is Twitter?"}],
                    "options": {"num_ctx": 512, "num_predict": 40, "num_thread": 1, "num_gpu": 0},
                },
            )
            result["http_status"] = response.status_code
            data = response.json()
            result["answer"] = data.get("message", {}).get("content")
            result["error"] = data.get("error")
            if data.get("eval_duration"):
                result["tokens_per_second"] = round(
                    data["eval_count"] / (data["eval_duration"] / 1e9), 2
                )
    except httpx.TimeoutException:
        result["error"] = f"no answer within {limit_s} s"
    except (httpx.HTTPError, ValueError) as error:
        result["error"] = f"{type(error).__name__}: {error}"
    result["elapsed_s"] = round(time.perf_counter() - started, 1)
    state = run("inspect", "-f", "{{.State.OOMKilled}} {{.State.Running}}", OLLAMA_NAME).stdout
    result["oom_killed"], result["still_running"] = (v == "true" for v in state.split())
    events = run("exec", OLLAMA_NAME, "cat", "/sys/fs/cgroup/memory.events").stdout.split()
    result["kernel_oom_kills"] = (
        int(events[events.index("oom_kill") + 1]) if "oom_kill" in events else None
    )
    run("rm", "-f", OLLAMA_NAME)
    return result


class _FakeGroq(BaseHTTPRequestHandler):
    """Answers like Groq's streaming endpoint, with no delay."""

    def do_POST(self) -> None:
        self.rfile.read(int(self.headers["Content-Length"]))
        events = [{"choices": [{"delta": {"content": word}}]} for word in ("Une ", "réponse.")]
        events.append({"choices": [{"delta": {}, "finish_reason": "stop"}],
                       "x_groq": {"usage": {"prompt_tokens": 400, "completion_tokens": 40}}})
        body = "".join(f"data: {json.dumps(e)}\n\n" for e in events) + "data: [DONE]\n\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Content-Length", str(len(body.encode())))
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, *args: object) -> None:
        pass


_CLIENT = f"""
import asyncio, json, statistics, time
started = time.perf_counter()
from museum_llm import MuseumLLM, Settings
llm = MuseumLLM(Settings(mode="cloud", groq_api_key="not-a-real-key",
                         groq_base_url="http://host.docker.internal:{MOCK_PORT}"))
startup = time.perf_counter() - started
DOCS = ["Le premier message Twitter a été envoyé le 21 mars 2006. " * 20] * 3
NPC = {{"name": "Lina", "period_end": 2010}}

async def ask(question, **kw):
    t = time.perf_counter()
    r = await llm.generate(question, DOCS, NPC, language="fr", **kw)
    return (time.perf_counter() - t) * 1000, r

async def main():
    first, _ = await ask("Question initiale ?")
    sequential = [(await ask(f"Question {{i}} ?"))[0] for i in range(20)]
    cached = [(await ask("Question 1 ?"))[0] for _ in range(20)]
    t = time.perf_counter()
    burst = await asyncio.gather(*(ask(f"Rafale {{i}} ?") for i in range(30)))
    burst_s = time.perf_counter() - t
    peak = int(open("/sys/fs/cgroup/memory.peak").read())
    print(json.dumps({{
        "import_and_init_s": round(startup, 2),
        "first_request_ms": round(first),
        "sequential_median_ms": round(statistics.median(sequential)),
        "sequential_max_ms": round(max(sequential)),
        "cached_median_ms": round(statistics.median(cached), 1),
        "burst_of_30_s": round(burst_s, 2),
        "burst_succeeded": sum(r.status == "ok" for _, r in burst),
        "container_memory_peak_mb": round(peak / 1024**2),
    }}))
    await llm.aclose()
asyncio.run(main())
"""


def cloud_module(image: str) -> dict:
    server = ThreadingHTTPServer(("127.0.0.1", MOCK_PORT), _FakeGroq)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        done = run(
            "run", "--rm", "-i", "--memory", MEMORY, "--memory-swap", MEMORY, "--cpus", CPUS,
            "--add-host", "host.docker.internal:host-gateway", image, "python", "-",
            input=_CLIENT, timeout=600,
        )
    finally:
        server.shutdown()
    if done.returncode != 0:
        return {"error": done.stderr[-600:], "exit_code": done.returncode}
    return json.loads(done.stdout.strip().splitlines()[-1])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default="qwen3:0.6b", help="smallest installed model")
    parser.add_argument("--time-limit", type=int, default=420)
    parser.add_argument("--module-image", default="nuit-dinfo-llm")
    parser.add_argument("--ollama-image", default="ollama/ollama:0.40.3")
    args = parser.parse_args()
    report = {"environment": common.environment(), "memory": MEMORY, "cpus": CPUS}
    print("== module in cloud mode", flush=True)
    report["cloud_mode_module_only"] = cloud_module(args.module_image)
    print(report["cloud_mode_module_only"], flush=True)
    common.save("small_server", report)
    print("== local model", flush=True)
    report["local_model"] = local_model(args.ollama_image, args.model, args.time_limit)
    print(report["local_model"], flush=True)
    common.save("small_server", report)


if __name__ == "__main__":
    main()
