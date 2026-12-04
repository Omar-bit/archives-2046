"""Shared measurement helpers for the benchmarks."""

from __future__ import annotations

import json
import platform
import re
import statistics
import subprocess
import threading
import time
from datetime import datetime
from pathlib import Path

import httpx
import psutil

from cases import ROOT

RESULTS = ROOT / "benchmarks" / "results"
OLLAMA = "http://127.0.0.1:11434"


def runner_processes() -> list[psutil.Process]:
    """Inference processes (Ollama also runs llama-server as its runner)."""
    found = []
    for proc in psutil.process_iter(["name"]):
        if proc.info["name"] == "llama-server":
            found.append(proc)
    return found


def _gpu_percent() -> float | None:
    """GPU utilisation, macOS (ioreg) or NVIDIA (nvidia-smi). None if unavailable."""
    if platform.system() == "Darwin":
        command = ["ioreg", "-r", "-d", "1", "-c", "IOAccelerator"]
        pattern = r'"Device Utilization %"=(\d+)'
    else:
        command = ["nvidia-smi", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"]
        pattern = r"(\d+)"
    try:
        output = subprocess.run(command, capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.TimeoutExpired):
        return None
    match = re.search(pattern, output)
    return float(match.group(1)) if match else None


def footprint_mb(pid: int) -> float | None:
    """macOS physical footprint, which includes Metal buffers that RSS can miss."""
    if platform.system() != "Darwin":
        return None
    output = subprocess.run(["footprint", "-p", str(pid)], capture_output=True, text=True).stdout
    match = re.search(r"phys_footprint_peak:\s+([\d.]+)\s+(KB|MB|GB)", output)
    if not match:
        return None
    scale = {"KB": 1 / 1024, "MB": 1, "GB": 1024}[match.group(2)]
    return round(float(match.group(1)) * scale, 1)


class Sampler:
    """Samples CPU and RSS of the runner and system GPU use while a block runs."""

    def __init__(self, interval: float = 0.25) -> None:
        self.interval = interval
        self.cpu: list[float] = []
        self.rss: list[float] = []
        self.gpu: list[float] = []
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def _run(self) -> None:
        procs: dict[int, psutil.Process] = {}
        while not self._stop.is_set():
            for proc in runner_processes():
                procs.setdefault(proc.pid, proc)
            cpu = rss = 0.0
            for proc in list(procs.values()):
                try:
                    cpu += proc.cpu_percent()
                    rss += proc.memory_info().rss
                except psutil.Error:
                    procs.pop(proc.pid, None)
            if rss:
                self.cpu.append(cpu)
                self.rss.append(rss / 1024**2)
            gpu = _gpu_percent()
            if gpu is not None:
                self.gpu.append(gpu)
            self._stop.wait(self.interval)

    def __enter__(self) -> Sampler:
        self._thread.start()
        return self

    def __exit__(self, *exc: object) -> None:
        self._stop.set()
        self._thread.join()

    def summary(self) -> dict:
        busy = [value for value in self.cpu if value > 0]
        return {
            "cpu_percent_mean": round(statistics.mean(busy), 1) if busy else None,
            "cpu_percent_peak": round(max(self.cpu), 1) if self.cpu else None,
            "rss_peak_mb": round(max(self.rss), 1) if self.rss else None,
            "gpu_percent_mean": round(statistics.mean(self.gpu), 1) if self.gpu else None,
            "gpu_percent_peak": max(self.gpu) if self.gpu else None,
        }


def unload_all(url: str = OLLAMA) -> None:
    """Remove every model from memory so each measurement starts clean."""
    with httpx.Client(base_url=url, trust_env=False, timeout=60) as client:
        for model in client.get("/api/ps").json().get("models", []):
            client.post("/api/chat", json={"model": model["name"], "messages": [], "keep_alive": 0})
        for _ in range(100):
            if not client.get("/api/ps").json().get("models"):
                return
            time.sleep(0.2)


def median(values: list) -> float | None:
    values = [v for v in values if v is not None]
    return round(statistics.median(values), 1) if values else None


def environment() -> dict:
    def run(command: list[str]) -> str:
        try:
            done = subprocess.run(command, capture_output=True, text=True, timeout=10)
        except OSError:
            return "n/a"
        return (done.stdout or done.stderr).strip().splitlines()[0]

    try:
        ollama = httpx.get(f"{OLLAMA}/api/version", trust_env=False).json()["version"]
    except httpx.HTTPError:
        ollama = "n/a"
    cpu = (
        run(["sysctl", "-n", "machdep.cpu.brand_string"])
        if platform.system() == "Darwin"
        else platform.processor() or platform.machine()
    )
    return {
        "date": datetime.now().isoformat(timespec="seconds"),
        "platform": platform.platform(),
        "cpu": cpu,
        "logical_cpus": psutil.cpu_count(),
        "ram_gb": round(psutil.virtual_memory().total / 1024**3),
        "python": platform.python_version(),
        "ollama": ollama,
    }


def save(name: str, data: dict) -> Path:
    RESULTS.mkdir(parents=True, exist_ok=True)
    path = RESULTS / f"{name}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"saved {path.relative_to(ROOT)}")
    return path
