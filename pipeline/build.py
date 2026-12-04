"""Ingest the documents and load them into the retrieval database.

    python -m pipeline.build

Runs the teammate's ingestion code unchanged, with the settings retrieval needs: its
embedding model (e5-small, "passage: " prefix) instead of ingestion's default one.
The collection is rebuilt from scratch each time.
"""

from __future__ import annotations

import json
import shutil
import sys
from dataclasses import replace
from uuid import NAMESPACE_URL, uuid5

from . import paths
from .knowledge import (
    GAME_FOLDER,
    SHARED_SCOPE,
    load_game,
    npc_years,
    scopes_for,
    write_game_documents,
)


def ingest(game: dict) -> list[dict]:
    """The exported chunk records."""
    sys.path.insert(0, str(paths.INGESTION))
    from config import CONFIG, MODEL_PROFILES
    from src.embedder import get_embedder
    from src.runner import run_build
    from src.tokens import get_token_counter

    raw, out = paths.BUILD / "raw", paths.BUILD / "export"
    shutil.rmtree(raw, ignore_errors=True)
    shutil.copytree(paths.INGESTION / "data" / "raw", raw)
    written = write_game_documents(game, raw)
    model = replace(
        MODEL_PROFILES["e5-small"],
        name=str(paths.MODEL),
        revision=paths.MODEL_REVISION,
        passage_template="passage: {text}",  # what retrieval's vector check expects
    )
    config = replace(
        CONFIG,
        raw_dir=raw,
        output_dir=out,
        models_dir=paths.BUILD / "model-cache",
        state_file=paths.BUILD / "state.json",
        mpc_ids=(*CONFIG.mpc_ids, GAME_FOLDER),
        model=model,
    )
    result, manifest, _ = run_build(
        config, get_embedder(config), get_token_counter(config), "e5-small", out
    )
    errors = [i for i in result.issues if i.level == "error"]
    for issue in errors:
        print(f"ingestion error: {issue.path}: {issue.message}")
    if errors:
        raise SystemExit("ingestion reported errors; nothing was loaded")
    print(
        f"ingested {manifest['counts']['documents_exported']} documents "
        f"({written} from the game file) into {manifest['counts']['chunks']} chunks"
    )
    lines = (out / "chunks.jsonl").read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines]


def load(records: list[dict], game: dict) -> None:
    import weaviate
    from weaviate.classes.config import Configure, DataType, Property

    text, number = DataType.TEXT, DataType.INT
    schema = {  # the properties retrieval reads
        "chunk_id": text, "content": text, "npc_scope": DataType.TEXT_ARRAY,
        "language": text, "topic": text, "period": text, "location": text,
        "source_id": text, "source_title": text, "source_url": text, "chunk_index": number,
        "year_start": number, "year_end": number,  # what retrieval's year filters compare
    }
    seen = dict.fromkeys(npc_years(game), 0)
    with weaviate.connect_to_local() as client:
        client.collections.delete(paths.COLLECTION)  # no error if it does not exist
        collection = client.collections.create(
            name=paths.COLLECTION,
            vectorizer_config=Configure.Vectorizer.none(),
            properties=[Property(name=n, data_type=t) for n, t in schema.items()],
        )
        for record in records:
            meta = record["metadata"]
            scopes = scopes_for(record["document_id"], meta["year_end"], game)
            if not scopes:
                print(f"no character can see {record['chunk_id']}; not loaded")
                continue
            for npc_id in scopes:
                seen[npc_id] += 1
            collection.data.insert(
                uuid=uuid5(NAMESPACE_URL, record["chunk_id"]),
                vector=record["embedding"],
                properties={
                    "chunk_id": record["chunk_id"],
                    "content": record["text"],
                    "npc_scope": scopes,
                    "language": meta["language"],
                    "topic": meta["field"],
                    "period": f"{meta['year_start']}-{meta['year_end']}",
                    "location": "",
                    "source_id": record["document_id"],
                    "source_title": meta["title"],
                    "source_url": meta["source_url"],
                    "chunk_index": record["chunk_index"],
                    **{k: meta[k] for k in ("year_start", "year_end") if meta[k] is not None},
                },
            )
    paths.POLICIES.write_text(
        json.dumps({npc: [SHARED_SCOPE, npc] for npc in seen}, indent=2), encoding="utf-8"
    )
    print("chunks visible to each character:")
    for npc_id, count in seen.items():
        print(f"  {npc_id:16} {count:3d}  (up to {npc_years(game)[npc_id]})")


def main() -> None:
    if not paths.MODEL.is_dir():
        raise SystemExit(f"embedding model not found at {paths.MODEL}")
    game = load_game(paths.NPCS_JSON)
    paths.BUILD.mkdir(parents=True, exist_ok=True)
    load(ingest(game), game)


if __name__ == "__main__":
    main()
