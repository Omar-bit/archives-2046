"""Run the evaluation under several generation settings and compare.

    python benchmarks/eval/sweep.py temperature        # one of the groups below
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
GROUPS = {
    "temperature": [{"TEMPERATURE": "0"}, {"TEMPERATURE": "0.4"}, {"TEMPERATURE": "0.7"}],
    "sampling": [{"TOP_P": "0.8"}, {"TOP_K": "40"}, {"REPEAT_PENALTY": "1.1"}],
    "length": [{"MAX_OUTPUT_TOKENS": "100"}, {"NUM_CTX": "3072"}],
    "models": [{"LOCAL_MODEL": "qwen3:1.7b"}, {"LOCAL_MODEL": "qwen3.5:2b-q4_K_M"},
               {"LOCAL_MODEL": "qwen3.5:0.8b-q8_0"}],
}


def main() -> None:
    for settings in GROUPS[sys.argv[1]]:
        name = "sweep_" + "_".join(f"{k}-{v}" for k, v in settings.items()).lower()
        name = name.replace(":", "-").replace(".", "-")
        env = {**os.environ, **{f"MUSEUM_LLM_{k}": v for k, v in settings.items()}}
        subprocess.run(
            [sys.executable, str(HERE / "run.py"), "--name", name, "--repeats", "3"],
            env=env, check=True, capture_output=True,
        )
        summary = json.loads(
            (HERE.parent / "results" / f"eval_{name}.json").read_text(encoding="utf-8")
        )["summary"]
        checks = summary["checks"]
        print(f"{str(settings):42} passed {summary['passed']:8} facts {checks['facts']:7} "
              f"forbidden {checks['forbidden']:6} in_char {checks['in_character']:8} "
              f"unsure {checks['uncertainty']:6} unverified {summary['unverified']} "
              f"copied {summary['mostly_copied']} mean {summary['mean_ms']}ms "
              f"p95 {summary['p95_ms']}ms", flush=True)


if __name__ == "__main__":
    main()
