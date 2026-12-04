# Museum AI service

An internal HTTP service that makes the characters of **Les Archives de 2046** answer visitors, in
French, from the passages your backend retrieves. It runs a local model through Ollama, works
without internet once provisioned, and can optionally use Groq.

**It does:** build the prompt for a character, call the model, check and shorten the reply, cache it.

**It does not do:** retrieval, embeddings, ingestion, databases, authentication, game logic. Your
backend owns those.

## Architecture

```
                        your Docker network "museum-backend"
 player ─> main backend ───────────────────────────────> ai-service:8000
              │   ▲                                         │  character files (in the image)
              │   │ passages                                │  prompt, limits, checks, cache
              ▼   │                                         ▼
           retrieval service                   internal network "ai-internal" (no internet)
           (yours, with its database)                    ollama:11434 ── model volume
                                                           │
                                          optional: Groq (internet, hybrid or cloud mode)
```

1. The backend searches for passages for this character and question.
2. It sends `npc_id`, the question, the passages and the conversation history to the AI service.
3. The service returns the reply with its status, model, latency and token counts.

The service keeps no conversation: **send the history with every request.**

| Container | Role | Network | Port |
|---|---|---|---|
| `ai-service` | this repository | `museum-backend`, `ai-internal` | 8000, not published in production |
| `ollama` | runs the model | `ai-internal` only | none published |
| `ollama-provision` | one-off model download | its own, with internet | none |

## Prerequisites

- Docker Engine with Compose v2.24 or later (tested: Engine 28.5.1, Compose 2.40.2).
- Internet **once**, to pull images and the model.

| Resource | Measured | Estimate or advice |
|---|---|---|
| RAM, `ollama` with the default model | 3.9 GB after several characters, with the 512 MB prompt cache | give the container 5 GB (default limit) |
| RAM, `ai-service` | 44 MB | limit 256 MB is the default |
| CPU | CPU only, Apple M-series: 22–54 s per new reply on 8 threads, often over 90 s on 4 | 4 physical cores is what was tested; fewer will be much slower |
| Disk, images | `ai-service` 162 MB, `ollama` 4.2 GB | |
| Disk, model `qwen3:4b-instruct-2507-q4_K_M` | 2.5 GB | in the `museum-ai-models` volume |
| GPU | not needed | no GPU was used in the container tests |

A 512 MB server **cannot** run the local model. There, use `MUSEUM_LLM_MODE=cloud` (needs Groq and
internet).

## Quick start

Get the repository (clone it, or copy the folder), then from its root:

```bash
cp .env.example .env
```

Defaults work. Set `OLLAMA_CPUS` and `MUSEUM_LLM_NUM_THREAD` if your machine does not have 4 cores.

```bash
docker compose build
```

Download the model into its volume (once, about 2.5 GB):

```bash
docker compose --profile provision run --rm ollama-provision
```

```bash
docker compose up -d
```

Check that the process is up, then that the model is loaded (`503` until it is):

```bash
curl http://127.0.0.1:8000/health
```

```bash
curl http://127.0.0.1:8000/ready
```

Generate:

```bash
curl -s http://127.0.0.1:8000/api/v1/generate -H 'Content-Type: application/json' -d '{"npc_id":"sana","question":"Qui est Oussama Mellouli ?","context":[{"text":"Tu connais Oussama Mellouli ? Champion olympique du 10 km en mer à Londres, en 2012 !","source":"game_npc_sana","year":2026}]}'
```

Logs, restart, stop (the model volume is kept):

```bash
docker compose logs -f ai-service
```

```bash
docker compose restart
```

```bash
docker compose down
```

The port on `127.0.0.1:8000` comes from `docker-compose.override.yml`, for development only. If
8000 is taken, set `AI_PORT`. For production run `docker compose -f docker-compose.yml up -d`.

## API

Base URL inside Docker: `http://ai-service:8000`. Interactive schema: `/docs`, `/openapi.json`.
Send `X-Request-ID` (letters, digits, `-`) to find a request in the logs; otherwise one is made.

### `GET /health`

The process is running. It says nothing about the model.

```json
{"status": "ok", "version": "0.1.0"}
```

### `GET /ready`

`200` when it can generate, `503` when it cannot yet.

```json
{"status": "ready", "mode": "local", "model": "qwen3:4b-instruct-2507-q4_K_M",
 "checks": {"characters": true, "model_available": true, "model_loaded": true}}
```

`model_available` false: the model is not provisioned or Ollama is down. `model_loaded` false: it
is still loading. In `cloud` mode the checks are `characters` and `cloud_configured`; Groq itself is
not contacted.

### `GET /api/v1/npcs`

```json
{"npcs": [{"id": "dr_elias_morel", "name": "Dr Elias Morel", "role": "Physicien, 52 ans (homme)",
           "version": "1-…", "period_start": 2012, "period_end": 2012}]}
```

| `npc_id` | Character | Year |
|---|---|---|
| `dr_elias_morel`, `nora_benali` | physicist, technician, Geneva | 2012 |
| `dr_aicha_diallo`, `tomas_vega` | astrophysicist, night operator | 2015 |
| `ines_okafor`, `malik_sow` | engineer, gardener (imagined future) | 2030 |
| `gabriel_laurent`, `leila_haddad` | librarian, rescuer (imagined future) | 2034 |
| `amine`, `sana`, `hedi` | lifeguard, swim coach, café owner, Tunisia | today (2026) |

### `POST /api/v1/generate`

| Field | Type | Required | Notes |
|---|---|---|---|
| `npc_id` | string | **yes** | one of the ids above |
| `question` | string, 1–2000 characters | **yes** | |
| `context` | list of passages, at most 20 | no | see below |
| `history` | list of `{"role": "user"\|"assistant", "content"}`, at most 40 | no | oldest first |
| `language` | string | no, `fr` | the characters answer in French whatever is sent |
| `use_cache` | boolean | no, `true` | |

Unknown top-level fields are rejected. The body may not exceed 512 KB.

A passage is either of these:

```json
{"text": "…", "source": "doc_mpc01_health_01", "year": 2010, "score": 0.8}
```

```json
{"chunk_id": "game_world_era0_2012_geneve_chunk_000",
 "content": "Les détecteurs tournent depuis la nuit. …",
 "source": {"source_id": "game_world_era0_2012_geneve", "title": "Le jour où l'invisible apparaît"},
 "metadata": {"period": "2012-2012"},
 "distance": 0.17}
```

The second is a result of the retrieval service, sent unchanged.

| Passage field | Required | Notes |
|---|---|---|
| `text` or `content` | **yes** | up to 20 000 characters |
| `source` | no | a string, or `{"source_id", "title"}` |
| `year` / `metadata.period` | no, **strongly advised** | a passage later than the character's year is dropped |
| `score` / `distance` | no | higher score or lower distance is used first; give it to all or none |

Only about 1600 tokens of passages are used (roughly three chunks): send the best ones.

Request:

```json
{
  "npc_id": "dr_elias_morel",
  "question": "Quand la grippe H1N1 est-elle apparue ?",
  "context": [
    {
      "chunk_id": "game_world_era0_2012_geneve_chunk_000",
      "content": "Le jour où l'invisible apparaît (Campus de recherche · Genève, 2012)\n\nLes détecteurs tournent depuis la nuit. Dans quelques minutes, une équ …",
      "distance": 0.171600341796875,
      "metadata": {
        "chunk_index": 0,
        "language": "fr",
        "location": "",
        "period": "2012-2012",
        "topic": "history"
      },
      "source": {
        "source_id": "game_world_era0_2012_geneve",
        "title": "Le jour où l'invisible apparaît (Campus de recherche · Genève, 2012)",
        "url": null
      }
    },
    {
      "chunk_id": "doc_mpc01_health_01_chunk_000",
      "content": "Synthetic Test Document: Pandemic Preparedness and the 2009 H1N1 Influenza Response\n\nSYNTHETIC DATASET NOTICE: This document is a fictionali …",
      "distance": 0.17551583051681519,
      "metadata": {
        "chunk_index": 0,
        "language": "en",
        "location": "",
        "period": "2009-2010",
        "topic": "health"
      },
      "source": {
        "source_id": "doc_mpc01_health_01",
        "title": "Pandemic Preparedness and the 2009 H1N1 Influenza Response",
        "url": null
      }
    }
  ],
  "history": [],
  "language": "fr"
}
```

Response:

```json
{
  "text": "Vous avez raison de demander. La grippe H1N1 est apparue en mars et avril 2009. Mais ici, on parle de 2012, et des détecteurs qui tournent.",
  "npc_id": "dr_elias_morel",
  "npc_version": "1-1086dea6",
  "status": "ok",
  "model": "qwen3:4b-instruct-2507-q4_K_M",
  "provider": "ollama",
  "mode": "local",
  "execution": "local",
  "language": "fr",
  "cached": false,
  "latency_ms": 53906.6,
  "ttft_ms": 44121.3,
  "usage": {
    "input_tokens": 1323,
    "output_tokens": 67
  },
  "sources": [
    "game_world_era0_2012_geneve",
    "doc_mpc01_health_01"
  ],
  "unverified_numbers": [],
  "finish_reason": "stop",
  "fallback_reason": null,
  "request_id": "ad21c894ee5d"
}
```

| Response field | Meaning |
|---|---|
| `text` | The reply: at most 3 sentences and 280 characters |
| `status` | `ok`; `unverified` (the model gave a figure found nowhere, so the character's "I don't know" line replaced it); `insufficient_context` |
| `npc_id`, `npc_version` | The character that answered |
| `model`, `provider` | What produced it |
| `mode` | Configured mode: `local`, `hybrid`, `cloud` |
| `execution` | Where this reply ran: `local`, `cloud`, `none` |
| `cached` | Served from the cache, or shared with an identical request in flight |
| `latency_ms`, `ttft_ms` | Time for this request; time to the model's first token |
| `usage` | `input_tokens`, `output_tokens`; `null` for cached replies |
| `sources` | Sources of the passages given to the model, not proof each was used |
| `unverified_numbers` | The figures that caused `unverified` |
| `finish_reason`, `fallback_reason` | `length` if the model hit its limit; why Groq was not used in hybrid mode |
| `request_id` | For the logs |

There is no streaming endpoint.

### Errors

Every error has this shape (except a failed `/ready`, shown above):

```json
{"error": {"code": "unknown_npc", "message": "no character 'x'",
           "details": {"available": ["amine", "…"]}},
 "request_id": "3f9a…"}
```

| HTTP | `code` | Meaning | What to do |
|---|---|---|---|
| 404 | `unknown_npc` | no such character | fix the caller |
| 404 / 405 | `not_found` / `method_not_allowed` | wrong path or method | fix the caller |
| 413 | `payload_too_large` | body over the limit | send fewer passages |
| 422 | `invalid_request` | `details` names each bad field | fix the caller |
| 502 | `provider_error` | the model server returned an error | backup line, check logs |
| 503 | `model_not_ready` | model not provisioned | provision it |
| 503 | `model_unavailable` | Ollama or Groq unreachable | backup line, retry later |
| 503 | `busy` | queued longer than 30 s for the model | backup line; honour `Retry-After` |
| 503 | `rate_limited` | Groq limit (cloud mode) | honour `Retry-After` |
| 504 | `model_timeout` / `deadline_exceeded` | too slow | backup line |
| 500 | `configuration_error` / `internal_error` | a bug or bad setting | check logs |

`404`, `413` and `422` are caller bugs: do not retry them. The others are temporary.

## Backend integration

### Docker network

Both services must share a network. With the repository inside your project (here `./ai-service`):

```yaml
include:
  - path: ./ai-service/docker-compose.yml   # no port is published by this file

services:
  backend:
    build: ./backend
    environment:
      AI_SERVICE_URL: http://ai-service:8000
    networks: [default, museum-backend]
    depends_on:
      ai-service:
        condition: service_healthy
```

If the two projects run separately, start this one first and join its network:

```yaml
services:
  backend:
    networks: [default, museum-backend]
networks:
  museum-backend:
    external: true
```

The `.env` file read by Compose is the one of the project you launch, so put this service's
variables in your own `.env` when you use `include`.

A runnable demonstration, with a stand-in backend:

```bash
docker compose -f docker-compose.integration-example.yml run --rm backend
```

### Python client

[examples/backend_client.py](examples/backend_client.py) is complete and runs in that
demonstration. The core of it:

```python
import httpx

TIMEOUT = httpx.Timeout(210.0, connect=3.0)

async def ask(client: httpx.AsyncClient, npc_id: str, question: str, history: list[dict]) -> dict:
    context = await retrieve(npc_id, search_query(question, history))   # your retrieval
    try:
        reply = await client.post("/api/v1/generate", json={
            "npc_id": npc_id, "question": question, "context": context, "history": history,
        })
    except httpx.TimeoutException as error:
        raise AIUnavailable("timeout") from error
    except httpx.TransportError as error:
        raise AIUnavailable("service unreachable") from error
    if reply.status_code == 200:
        return reply.json()
    code = reply.json().get("error", {}).get("code", "unknown")
    if reply.status_code in (404, 422):
        raise ValueError(f"bad request to the AI service: {code}")
    raise AIUnavailable(code)

# one client for the whole application
client = httpx.AsyncClient(base_url="http://ai-service:8000", timeout=TIMEOUT, trust_env=False)
```

Rules for the backend:

- **Retrieval is yours.** Search for this `npc_id`'s passages, then pass them as `context`.
- **Search follow-ups with the previous question** ("Et quand ?" finds nothing alone). The example's
  `search_query` does this.
- **Keep one history per player and per character**, and send the last turns each time.
- **Pass `year`** (or the retrieval result unchanged), or characters can be told things from their
  future.
- **Puzzle hints:** send one as a passage only when the player asks for help. The hints in
  `npcs.json` contain the answers.
- **Time limit:** the game file asks for a reply within 4 s. On CPU only this service does not meet
  that (see Performance). If you hang up earlier, generation stops and the next visitor is not held
  up.
- **Tell players the characters are AI-generated.**

### What to give your retrieval

The characters' year decides what they may see. The rule used in local testing: a character sees a
document only if the **last** year it covers is not after the character's year, plus its own lines
and its world's description. `pipeline/knowledge.py` shows that rule and builds documents from
`npcs.json`.

Retrieval filtering is your side's job. The retrieval service filters on `npc_scope` and accepts
optional `filters` (`languages`, `topics`, `year_from`, `year_to`, `max_year_end`; see its README):
send `{"max_year_end": <the character's year>}` with every search.
`python -m pipeline.check_filtering` audits both. This service adds one guard: it drops a passage
whose `year` or `metadata.period` ends after the character's year. **A passage with no date is let
through**, so date everything.

## Configuration

Set in `.env` or the shell. All are optional; empty means the default. The module reads
`MUSEUM_LLM_*`, the HTTP service `AI_*`.

| Variable | Default | Purpose |
|---|---|---|
| `MUSEUM_LLM_MODE` | `local` | `local`, `hybrid` (Groq, then local) or `cloud` |
| `MUSEUM_LLM_LOCAL_MODEL` | `qwen3:4b-instruct-2507-q4_K_M` | Ollama model; provision after changing |
| `OLLAMA_URL` | set by Compose | Ollama address (change only outside Docker) |
| `OLLAMA_VERSION` | `0.40.3` | Ollama image tag |
| `OLLAMA_CPUS` | `4` | CPU limit of Ollama; not above the host's count |
| `OLLAMA_MEMORY_LIMIT` | `5g` | memory limit of Ollama |
| `OLLAMA_PROMPT_CACHE_MB` | `512` | RAM for processed prompts (~190 MB per character). More is faster when switching characters; raise the memory limit with it |
| `MUSEUM_LLM_NUM_THREAD` | `4` | model threads; set to the physical cores given to Ollama |
| `MUSEUM_LLM_NUM_CTX` | `4096` | context window |
| `MUSEUM_LLM_NUM_GPU` | automatic | `0` forces CPU |
| `MUSEUM_LLM_KEEP_ALIVE` | `24h` in Compose | how long the idle model stays loaded |
| `MUSEUM_LLM_MAX_CONCURRENCY` | `1` | generations at once; others queue |
| `MUSEUM_LLM_PRIME_ON_WARMUP` | `true` | process the shared instructions at start-up |
| `GROQ_API_KEY` | none | **required in `cloud` mode**; enables Groq in `hybrid` |
| `MUSEUM_LLM_GROQ_MODEL` | `openai/gpt-oss-20b` | |
| `MUSEUM_LLM_GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | |
| `MUSEUM_LLM_GROQ_REASONING_EFFORT` | `low` | |
| `MUSEUM_LLM_CLOUD_COOLDOWN_S` | `60` | hybrid: how long Groq is skipped after a failure |
| `MUSEUM_LLM_TEMPERATURE` | `0` | |
| `MUSEUM_LLM_TOP_P` | `0.9` | |
| `MUSEUM_LLM_TOP_K` | model default | local only |
| `MUSEUM_LLM_REPEAT_PENALTY` | model default | local only |
| `MUSEUM_LLM_MAX_OUTPUT_TOKENS` | `300` | the game's characters are capped at 160 |
| `MUSEUM_LLM_SEED` | none | |
| `MUSEUM_LLM_REPLACE_UNVERIFIED` | `true` | replace replies containing unsupported figures |
| `AI_REQUEST_TIMEOUT_S` | `200` | whole request; CPU-only generation can take minutes |
| `MUSEUM_LLM_CONNECT_TIMEOUT_S` | `3` | |
| `MUSEUM_LLM_LOCAL_TIMEOUT_S` | `180` | one local generation |
| `MUSEUM_LLM_CLOUD_TIMEOUT_S` | `20` | one Groq call |
| `MUSEUM_LLM_QUEUE_TIMEOUT_S` | `30` | longest wait for the model |
| `MUSEUM_LLM_LOCAL_RETRIES` | `1` | after a dropped connection or empty answer |
| `MUSEUM_LLM_CONTEXT_TOKEN_BUDGET` | `1600` | tokens of passages |
| `MUSEUM_LLM_HISTORY_TOKEN_BUDGET` | `600` | tokens of history |
| `MUSEUM_LLM_MAX_HISTORY_MESSAGES` | `8` | |
| `MUSEUM_LLM_CACHE_ENABLED` | `true` | |
| `MUSEUM_LLM_CACHE_MAX_ENTRIES` | `256` | |
| `MUSEUM_LLM_CACHE_TTL_S` | `3600` | |
| `MUSEUM_LLM_NPC_DIR` | characters in the image | folder inside the container |
| `AI_LOG_LEVEL` | `INFO` | |
| `AI_MAX_BODY_KB` | `512` | |
| `AI_WARMUP_RETRY_S` | `5` | how often a missing model is checked for |
| `AI_MEMORY_LIMIT` | `256m` | memory limit of `ai-service` |
| `AI_PORT` | `8000` | development port on `127.0.0.1` |
| `MUSEUM_NETWORK` | `museum-backend` | name of the shared network |
| `OLLAMA_VOLUME` | `museum-ai-models` | name of the model volume |

Logs never contain questions or replies: request id, character, status, timing and token counts.

## Characters

A character is a JSON file in [src/museum_llm/npcs/](src/museum_llm/npcs/); its file's `id` is the
`npc_id`. The files are **generated** from [data/npcs.json](data/npcs.json), the game's character
file:

```bash
python3 -m venv .venv && .venv/bin/pip install -e .
```

```bash
.venv/bin/python scripts/import_npcs.py data/npcs.json
```

```bash
docker compose build && docker compose up -d
```

- Edit `data/npcs.json`, not the generated files. A new character appears with its own id.
- Each new character needs an "I don't know" line in
  [scripts/unknown_replies.json](scripts/unknown_replies.json).
- Changing the file's `global_rules` prints a warning: the French rules live in
  `src/museum_llm/prompts.py` and [scripts/prompt_rules.json](scripts/prompt_rules.json).
- The importer gives each character a new `version`, which invalidates cached replies.
- To change characters without rebuilding, mount a folder and set `MUSEUM_LLM_NPC_DIR` to it.

The prompt is: shared rules, the game's extra rules, the character sheet (role, past, tastes,
relationships, personality, way of speaking, period), then the passages, the question and a short
reminder. See [the file format](src/museum_llm/npcs/README.md).

## Offline mode

With internet, once:

```bash
docker compose build
```

```bash
docker compose --profile provision run --rm ollama-provision
```

Then verify with every route to the internet removed:

```bash
docker compose -f docker-compose.yml -f compose.offline.yml up -d --force-recreate
```

```bash
docker compose -f docker-compose.yml -f compose.offline.yml exec ai-service python scripts/offline_check.py
```

It fails if an outside host is reachable, then asks a character three questions. No port is
published in this configuration. `docker compose down && docker compose up -d` returns to normal.

**To install on a machine that never has internet**, on a connected machine:

```bash
docker save museum-ai-service:0.1.0 ollama/ollama:0.40.3 -o museum-ai-images.tar
```

```bash
docker run --rm --entrypoint tar -v museum-ai-models:/m:ro -v "$PWD":/out museum-ai-service:0.1.0 -cf /out/museum-ai-models.tar -C /m .
```

Copy both files and the repository, then on the offline machine:

```bash
docker load -i museum-ai-images.tar
```

```bash
docker run --rm --user 0 --entrypoint tar -v museum-ai-models:/m -v "$PWD":/in museum-ai-service:0.1.0 -xf /in/museum-ai-models.tar -C /m
```

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `/ready` says `model_available: false`; `model_not_ready` | Run the provision command. Check `docker compose exec ollama ollama list` shows the configured name |
| `/ready` stays `model_loaded: false` | Still loading (slow on CPU: wait a few minutes), or not enough memory: `docker compose logs ai-service ollama` |
| `ollama` is killed or restarts, `model_unavailable` | Out of memory. Raise `OLLAMA_MEMORY_LIMIT` and Docker's own memory, or use a smaller model (`qwen3:1.7b`, which invents more) |
| `range of CPUs is from 0.01 to N` | Set `OLLAMA_CPUS` and `MUSEUM_LLM_NUM_THREAD` to at most N |
| Very slow generation | Set `MUSEUM_LLM_NUM_THREAD` to the physical cores. On CPU only, seconds to tens of seconds are normal |
| `busy` | More visitors than the model can serve one at a time |
| `deadline_exceeded`, client timeouts | Raise `AI_REQUEST_TIMEOUT_S`, shorten passages and history |
| Backend cannot resolve `ai-service` | The backend is not on `museum-backend`: `docker network inspect museum-backend` |
| `curl 127.0.0.1:8000` refused | Production or offline files publish no port; use a container on the network |
| Port 8000 already used | Set `AI_PORT` |
| `unknown_npc` | `GET /api/v1/npcs` lists the ids; they are case sensitive |
| Groq errors or no internet | `local` mode ignores Groq. `hybrid` falls back to the local model and says why in `fallback_reason`. `cloud` returns 503 |
| Service exits at start-up | Read `docker compose logs ai-service`: usually an invalid setting, a broken character file, or `cloud` mode without `GROQ_API_KEY` |
| Model pull fails | The provision step needs internet and `registry.ollama.ai`; retry |

## Performance and limitations

Details and raw data: [BENCHMARKS.md](BENCHMARKS.md), `benchmarks/results/`.

Measured on 2026-12-04 in containers on an Apple M-series Mac, CPU only, while an Android emulator
and a browser were also running. A server will differ.

| | 4 threads (default) | 8 threads |
|---|---|---|
| Ready after start | 55 s | 32 s |
| Prompt processing | 12–15 tokens/s | about 23 tokens/s |
| Generation | about 5 tokens/s | about 7 tokens/s |
| New reply | 40–82 s; 3 of 6 requests passed the former 90 s limit | 22–54 s |
| Follow-up with the same character | not measured | 12–28 s |
| Repeated question (cache) | | under 0.1 s |

- Most of the time is spent **reading the prompt** (about 760–1,400 tokens). Fewer and shorter
  passages make replies faster.
- **Recommended:** give Ollama 8 cores where you can (`OLLAMA_CPUS=8`, `MUSEUM_LLM_NUM_THREAD=8`),
  or use a GPU or `hybrid` mode. On a Mac GPU, outside Docker, the module answered in 1.1 s on
  average (P95 2.1 s).
- Quality on 45 French scenarios: 120 of 135 answers pass the automatic checks
  ([conversations](benchmarks/CONVERSATIONS.md)).
- Offline: with every route to the internet removed, `scripts/offline_check.py` passed 3/3
  (14–32 s) and another container got an answer in 20 s.

### Limitations

- **Not fast enough for a 4 s game reply on CPU.** Use backup lines, a GPU or Groq.
- A 4B model still invents small personal details, sometimes refuses a fact it was given, or
  repeats a scripted line. Characters sometimes say "mes sources".
- French is not reviewed by a native speaker.
- Only digits are checked for invention.
- No streaming endpoint, no authentication, one worker.
- Groq was never run with the game's characters.
- The team's knowledge documents are synthetic test data.
- Graceful shutdown with a request in progress was not verified. A request longer than 30 s is cut
  when the service stops.
- Closing the connection cancels generation, but the model finishes the batch it is reading first,
  which can take some seconds on CPU.

## Development

```bash
python3 -m venv .venv && .venv/bin/pip install -e ".[dev,api]"
```

```bash
.venv/bin/python -m pytest -q
```

Regenerate the pinned production dependencies after changing them:

```bash
uv pip compile pyproject.toml --extra api --python-version 3.12 --python-platform linux --generate-hashes --no-header --no-annotate -o requirements.lock
```

| Folder | Content |
|---|---|
| `src/museum_llm/` | the module, the API (`api.py`), the characters |
| `data/` | the game's character file |
| `tests/` | automated tests (no model needed, except `test_integration.py`) |
| `benchmarks/` | measurements; `benchmarks/eval/` is the French evaluation set |
| `pipeline/` | optional: runs the teammates' ingestion and retrieval locally ([guide](pipeline/README.md)) |
| `docs/MODULE.md` | using the module directly from Python |
