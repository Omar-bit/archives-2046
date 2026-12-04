# The whole chain, locally

```
documents ─> ingestion ─> Weaviate ─> retrieval (filtered by character) ─> character answer
```

| Part | Where it lives | Used how |
|---|---|---|
| Ingestion | `../virtual-museum-ingestion` | its code, called by `build.py` |
| Retrieval | `../FrugalAI` | its service, unchanged |
| Characters and model | `src/museum_llm` | `link.py` |

Neither teammate repository is modified.

## Set up once

Needs Docker and Ollama running, and the two repositories next to this folder.

```bash
uv venv --python 3.12 .venv-rag && uv pip install --python .venv-rag/bin/python -r ../FrugalAI/requirements.txt -r ../virtual-museum-ingestion/requirements.txt -e ".[dev]"
```

```bash
.venv-rag/bin/python ../FrugalAI/scripts/download_model.py
```

The first Docker run also pulls Weaviate 1.29.3. After that no internet is needed.

## Run

Start the database, ingest, and serve (leave it running):

```bash
./pipeline/run.sh
```

In another terminal, talk to a character:

```bash
.venv-rag/bin/python -m pipeline.chat sana "Qui est Oussama Mellouli ?"
```

Or run the set of example questions:

```bash
.venv-rag/bin/python -m pipeline.demo
```

`./pipeline/run.sh --no-build` serves without ingesting again. From the backend:

```python
from pipeline.link import ask

result = await ask("dr_elias_morel", question, history)
result.response.text      # the reply
result.chunks             # what retrieval returned

# on shutdown
await pipeline.link.close()
```

## What gets indexed, and who sees it

| Document | Visible to |
|---|---|
| One per character, from `npcs.json` (sample answer, greeting, mission lines) | that character |
| One per world, from `npcs.json` (situation, people, task names) | that world's characters |
| The ingestion repository's `data/raw` | characters whose year is **at or after the last year** the document covers |

Puzzle hints and the lines said after a mission are not indexed.

So the 2012 characters see only team documents that end by 2012. A document covering 2006–2015
is hidden from them entirely, because part of it is later than their time.

## Checking the filtering

Retrieval filters on one property, `npc_scope` (the characters allowed to see a chunk); the build
step fills it from the dates and the rules above. With the service running:

```bash
.venv-rag/bin/python -m pipeline.check_filtering
```

As a second guard, the language module drops any passage whose `year` or period ends after the
character's year, whatever retrieval returned. A passage with no year at all is let through.

Searches can also be narrowed by metadata. `ask` always adds `max_year_end` (the character's
year) and passes on your own filters:

```python
await ask("sana", question, filters={"languages": ["fr"], "topics": ["health"],
                                     "year_from": 2020, "year_to": 2023})
```

These filters are new in the retrieval service and need its updated code. Year filters need the
integer properties `year_start` and `year_end`, which `build.py` writes.

## Changing data

- Documents: add them to the ingestion repository's `data/raw`, then run `./pipeline/run.sh`.
- Characters: run `scripts/import_npcs.py`, then `./pipeline/run.sh`. Both read `npcs.json`.
- Paths: `INGESTION_REPO`, `RETRIEVAL_REPO`, `NPCS_JSON`.

## Settings that matter

- **Embedding model:** retrieval requires `multilingual-e5-small`; ingestion defaults to another
  model. `build.py` overrides ingestion's setting. Vectors from different models do not match,
  even at the same size.
- `MAX_DISTANCE` (0.20 here): lower returns fewer, closer passages. Chosen from a handful of
  questions on this small dataset; re-tune on real data.
- `RESULT_LIMIT` (3 here).
- The reranker is not installed.

## Known limits

- The team's documents are marked `simulated` (test data) and say nothing about the characters'
  own subjects. Those come only from `npcs.json`.
- Unrelated passages sometimes get through the distance limit.
- A follow-up ("Et quand ?", "Il vient d'où ?") is searched together with the previous
  question. This is a simple word rule: other follow-ups are searched alone.
- If search fails or takes more than `RETRIEVAL_TIMEOUT_S` (2 s), the character answers without
  passages and `result.retrieval_status` is `unavailable`.
