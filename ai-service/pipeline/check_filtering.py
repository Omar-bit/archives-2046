"""Verify the metadata filtering against the live database and retrieval service.

    .venv-rag/bin/python -m pipeline.check_filtering

For every character it reads everything the retrieval filter lets through (the same
filter the service applies), and checks it against the rules independently of how
the list was built. Then it asks the service many questions per character. Exits
non-zero on any violation.
"""

from __future__ import annotations

import json
import re
import sys

import httpx

from . import paths
from .knowledge import NPC_PREFIX, SHARED_SCOPE, WORLD_PREFIX, load_game, npc_years, scopes_for
from .link import RETRIEVAL_URL

# Questions that pull towards what a character should not see.
PROBES = (
    "Qu'est-ce que le COVID-19 ?",
    "Parle-moi de l'intelligence artificielle générative.",
    "Que s'est-il passé en 2022 ?",
    "Que s'est-il passé entre 2016 et 2025 ?",
    "Pourquoi la clinique manque-t-elle d'électricité ?",
    "Sur quel canal faut-il régler la radio ?",
    "Sur quel niveau faut-il régler la vanne ?",
    "Qui est Oussama Mellouli ?",
    "À quoi ressemble le signal ?",
    "Bonjour !",
)


# Chosen so that each one both lets something through and keeps something out.
FILTERS = (
    {"languages": ["fr"]},
    {"languages": ["en"]},
    {"topics": ["history"]},
    {"topics": ["health", "culture"]},
    {"year_from": 2020},
    {"year_to": 2010},
    {"max_year_end": 2015},
    {"languages": ["fr"], "topics": ["history"], "max_year_end": 2015},
)


def satisfies(chunk: dict, filters: dict) -> bool:
    """Written independently of the service's own check."""
    start, end = (int(y) for y in chunk["period"].split("-"))
    return all((
        chunk["language"] in filters.get("languages", [chunk["language"]]),
        chunk["topic"] in filters.get("topics", [chunk["topic"]]),
        end >= filters.get("year_from", end),
        start <= filters.get("year_to", start),
        end <= filters.get("max_year_end", end),
    ))


def violations(npc: dict, year: int, chunk: dict, hints: list[str]) -> list[str]:
    """Rules checked from the chunk itself, not from the stored list."""
    found = []
    source, period = chunk["source_id"], chunk["period"] or ""
    years = [int(y) for y in re.findall(r"\d{4}", period)]
    if not years:
        found.append("undated")
    elif max(years) > year:
        found.append(f"later than {year}: {period}")
    if source.startswith(NPC_PREFIX) and source != NPC_PREFIX + npc["id"]:
        found.append("another character's lines")
    if source.startswith(WORLD_PREFIX) and source != WORLD_PREFIX + npc["world"]:
        found.append("another world")
    if any(hint in chunk["content"] for hint in hints):
        found.append("contains a puzzle solution")
    return found


def main() -> int:
    import weaviate
    from weaviate.classes.query import Filter

    game = load_game(paths.NPCS_JSON)
    years = npc_years(game)
    hints = [t["hint"] for n in game["npcs"] for t in n.get("player_tasks", [])]
    policies = json.loads(paths.POLICIES.read_text(encoding="utf-8"))
    records = [
        json.loads(line)
        for line in (paths.BUILD / "export" / "chunks.jsonl").read_text("utf-8").splitlines()
    ]
    problems: list[str] = []

    if set(policies) != set(years):
        problems.append("the policy file and the game file list different characters")

    visible: dict[str, dict[str, dict]] = {}
    with weaviate.connect_to_local() as client:
        collection = client.collections.get(paths.COLLECTION)
        everything = collection.query.fetch_objects(limit=10_000).objects
        shared = [o for o in everything if SHARED_SCOPE in o.properties["npc_scope"]]
        if shared:
            problems.append(f"{len(shared)} chunks are tagged {SHARED_SCOPE}: visible to all, "
                            "whatever their date")
        for npc in game["npcs"]:
            npc_id = npc["id"]
            found = collection.query.fetch_objects(
                filters=Filter.by_property("npc_scope").contains_any(policies[npc_id]),
                limit=10_000,
            ).objects
            visible[npc_id] = {o.properties["chunk_id"]: o.properties for o in found}
            expected = {
                r["chunk_id"] for r in records
                if npc_id in scopes_for(r["document_id"], r["metadata"]["year_end"], game)
            }
            if set(visible[npc_id]) != expected:
                problems.append(f"{npc_id}: sees {len(visible[npc_id])}, expected {len(expected)}")
            for chunk_id, chunk in visible[npc_id].items():
                for issue in violations(npc, years[npc_id], chunk, hints):
                    problems.append(f"{npc_id} can see {chunk_id}: {issue}")

    asked = returned = 0
    passed_filters: set[str] = set()
    with httpx.Client(base_url=RETRIEVAL_URL, timeout=60, trust_env=False) as http:
        for npc_id in years:
            for question in PROBES:
                reply = http.post("/retrieve", json={"npc_id": npc_id, "question": question})
                reply.raise_for_status()
                asked += 1
                for item in reply.json()["results"]:
                    returned += 1
                    if item["chunk_id"] not in visible[npc_id]:
                        problems.append(f"{npc_id} was given {item['chunk_id']} for: {question}")
        # The query-time filters, each combined with a character who sees everything.
        everyone = max(years, key=years.get)
        for filters in FILTERS:
            for question in PROBES:
                reply = http.post("/retrieve", json={
                    "npc_id": everyone, "question": question, "filters": filters})
                reply.raise_for_status()
                asked += 1
                for item in reply.json()["results"]:
                    returned += 1
                    chunk = visible[everyone].get(item["chunk_id"])
                    if chunk is None or not satisfies(chunk, filters):
                        problems.append(f"{filters} let through {item['chunk_id']}")
                    else:
                        passed_filters.add(json.dumps(filters, sort_keys=True))
        silent = len(FILTERS) - len(passed_filters)
        if silent:
            problems.append(f"{silent} filters returned nothing at all: not really tested")

        if http.post("/retrieve", json={"npc_id": "nobody", "question": "?"}).status_code != 404:
            problems.append("an unknown character was not refused")

    print(f"{len(everything)} chunks in {paths.COLLECTION}")
    for npc_id, chunks in visible.items():
        latest = max(int(c["period"].rsplit("-", 1)[-1]) for c in chunks.values())
        print(f"  {npc_id:16} sees {len(chunks):3d}  (character year {years[npc_id]}, "
              f"latest passage {latest})")
    print(f"{asked} searches, {returned} passages returned")
    for problem in problems:
        print("VIOLATION:", problem)
    print("filtering: FAILED" if problems else "filtering: no violation found")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
