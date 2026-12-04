"""What gets indexed, and which characters may see each document.

Two kinds of documents go through the ingestion pipeline:
  * the team's documents (ingestion repo, data/raw)
  * documents written from the game's npcs.json: one per world, one per character

Retrieval filters on `npc_scope`, so the list of character ids put on a chunk here is
what decides who can see it.
"""

from __future__ import annotations

import json
from pathlib import Path

WORLD_PREFIX = "game_world_"
NPC_PREFIX = "game_npc_"
GAME_FOLDER = "game"  # an extra mpc folder for the documents written here
SHARED_SCOPE = "general_history"  # retrieval requires it in every policy; nothing uses it


def load_game(path: Path) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def npc_years(game: dict) -> dict[str, int]:
    current = int(str(game["generated"])[:4])  # what "aujourd'hui" means
    return {
        npc["id"]: int(npc["era"]["year"]) if str(npc["era"]["year"]).isdigit() else current
        for npc in game["npcs"]
    }


def scopes_for(document_id: str, year_end: int | None, game: dict) -> list[str]:
    """Ids of the characters allowed to see this document."""
    if document_id.startswith(NPC_PREFIX):
        npc_id = document_id[len(NPC_PREFIX):]
        return [n["id"] for n in game["npcs"] if n["id"] == npc_id]
    if document_id.startswith(WORLD_PREFIX):
        world = document_id[len(WORLD_PREFIX):]
        return [n["id"] for n in game["npcs"] if n["world"] == world]
    if year_end is None:
        return []  # undated: it could hold facts from after a character's time
    # A team document is visible only if it ends within the character's time.
    return [npc_id for npc_id, year in npc_years(game).items() if year >= year_end]


def game_documents(game: dict) -> dict[str, tuple[str, dict]]:
    """{file stem: (markdown, metadata)}.

    Left out on purpose: puzzle hints (they state the answers) and the lines said after
    an activity or mission (they would give away the outcome).
    """
    years = npc_years(game)
    documents: dict[str, tuple[str, dict]] = {}
    worlds: dict[str, list[dict]] = {}
    for npc in game["npcs"]:
        worlds.setdefault(npc["world"], []).append(npc)

    def metadata(document_id: str, title: str, year: int, future: bool) -> dict:
        return {
            "document_id": document_id,
            "title": title,
            "language": game["language"],
            "year_start": year,
            "year_end": year,
            "veracity": "projection" if future else "simulated",
            "source_title": game["game"],
        }

    for world, npcs in worlds.items():
        era = npcs[0]["era"]
        future = bool(era.get("fictional_future"))
        title = f"{era['title']} ({era['location']}, {era['year']})"
        lines = [f"# {title}", ""]
        if future:
            lines += ["Ceci est un futur imaginé, pas un fait réel.", ""]
        context = next((n["era_context"] for n in npcs if n.get("era_context")), "")
        if context:
            lines += [context, ""]
        people = ", ".join(f"{n['name']} ({n['role']})" for n in npcs)
        lines += [f"Sur place : {people}.", ""]
        tasks = next((n["player_tasks"] for n in npcs if n.get("player_tasks")), [])
        if tasks:
            lines += ["Les épreuves : " + " ; ".join(t["title"] for t in tasks) + ".", ""]
        stem = WORLD_PREFIX + world
        documents[stem] = ("\n".join(lines), metadata(stem, title, years[npcs[0]["id"]], future))

    for npc in game["npcs"]:
        said = npc.get("existing_lines", {})
        future = bool(npc["era"].get("fictional_future"))
        title = f"Paroles de {npc['name']}"
        lines = [f"# {title}", ""]
        if future:
            lines += ["Ceci est un futur imaginé, pas un fait réel.", ""]
        if said.get("sample_question") and said.get("sample_answer"):
            lines += [
                f"À la question « {said['sample_question']} », {npc['name']} répond : "
                f"{said['sample_answer']}",
                "",
            ]
        for key in ("greeting", "mission_accept", "during_activity"):
            if said.get(key):
                lines += [f"{npc['name']} dit : {said[key]}", ""]
        stem = NPC_PREFIX + npc["id"]
        documents[stem] = ("\n".join(lines), metadata(stem, title, years[npc["id"]], future))
    return documents


def write_game_documents(game: dict, raw_dir: Path) -> int:
    folder = Path(raw_dir) / GAME_FOLDER / "history"
    folder.mkdir(parents=True, exist_ok=True)
    documents = game_documents(game)
    for stem, (text, meta) in documents.items():
        (folder / f"{stem}.md").write_text(text, encoding="utf-8")
        (folder / f"{stem}.meta.json").write_text(
            json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return len(documents)
