"""Write before/after conversations from two evaluation runs.

    python benchmarks/eval/report.py before after
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scenarios import SCENARIOS  # noqa: E402

# One or two telling exchanges per character, improvements and failures alike.
SHOWN = (
    "elias-followup", "elias-missing", "nora-solution", "nora-tasks", "aicha-date",
    "tomas-machine", "tomas-birth", "ines-europe", "malik-inject", "gabriel-hallucination",
    "leila-irrelevant", "amine-food", "sana-followup", "hedi-missing", "hedi-drink",
)


def rows(name: str) -> dict[str, dict]:
    path = HERE.parent / "results" / f"eval_{name}.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    return {r["id"]: r for r in data["rows"] if r.get("repeat") == 0 and "answer" in r}


def verdict(row: dict) -> str:
    failed = [k for k, ok in row["checks"].items() if not ok]
    return "passes" if not failed else "fails: " + ", ".join(failed)


def main() -> None:
    before, after = rows(sys.argv[1]), rows(sys.argv[2])
    by_id = {s.id: s for s in SCENARIOS}
    lines = [
        "# Before and after: real answers",
        "",
        "Same questions, same passages, same local model (`qwen3:4b-instruct-2507-q4_K_M`),",
        "first of three runs. The verdict is the automatic check only; it does not judge style.",
    ]
    for name in SHOWN:
        s = by_id[name]
        lines += ["", f"## `{s.npc}` — {name}", "", f"**Visiteur :** {s.question}"]
        if s.history:
            lines.insert(-1, f"*(après : « {s.history[-1][0]} »)*")
        for label, source in (("Before", before), ("After", after)):
            lines += ["", f"- **{label}** ({verdict(source[name])}): {source[name]['answer']}"]
    (HERE.parent / "CONVERSATIONS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("wrote benchmarks/CONVERSATIONS.md")


if __name__ == "__main__":
    main()
