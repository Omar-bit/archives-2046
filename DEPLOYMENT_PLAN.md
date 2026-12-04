# Deployment plan: the AI microservice

Goal: hand the existing language module to the backend developer as an independent, Dockerised,
internal HTTP service. The inference pipeline is not rewritten.

## What exists

| Part | Where | Used by the service |
|---|---|---|
| Generation interface | `MuseumLLM.generate` (`src/museum_llm/service.py`) | yes, unchanged |
| Providers, routing | Ollama (local), Groq (optional), `routing.py` | yes |
| Characters | 11 JSON files + `_game.json` in `src/museum_llm/npcs/` | yes, shipped in the package |
| Runtime needs | Python 3.12, `httpx`; an Ollama server with `qwen3:4b-instruct-2507-q4_K_M` | |
| Local-only tooling | `pipeline/` (runs the teammates' ingestion and retrieval), `benchmarks/`, `examples/` | not in the image |

## Decisions

- API: one module, `museum_llm/api.py`, FastAPI, installed only with the `api` extra.
- Passages may be sent as `{"text", "source"}` or exactly as the retrieval service returns them.
- One Uvicorn worker: the cache, the model queue and request sharing live in the process.
- Compose: `docker-compose.yml` publishes no port (it is what the main project includes);
  `docker-compose.override.yml` adds a loopback port for development.
- Ollama on an internal network without internet; model in a named volume, pulled once.
- No streaming endpoint (not requested), no authentication (internal network only).
- The game's `npcs.json` is copied to `data/npcs.json` so the repository is self-contained.

## Steps

- [x] Inspect repository and requirements
- [x] API with validation, errors, readiness, tests
- [x] Dockerfile, Compose files, `.env.example`, pinned dependencies
- [x] Build, start, health and readiness, real generation
- [x] Network access from another container, offline, restart, failures
- [x] README, `HANDOVER_CHECKLIST.md`
- [x] Secrets and local paths kept out of the repository

## Problems found while deploying, and fixes

| Problem | Fix |
|---|---|
| The model process was killed for lack of memory: its prompt cache (default limit 8 GB) grew with each character | `LLAMA_ARG_CACHE_RAM`, 512 MB by default (`OLLAMA_PROMPT_CACHE_MB`) |
| A 90 s request limit was too short on CPU | 200 s by default; client example 210 s |
| Retrieval periods such as "2020s" were read as undated | All year formats are read (`passages.py`) |

## Not done

See "Not verified" in [HANDOVER_CHECKLIST.md](HANDOVER_CHECKLIST.md). Deployment checks were stopped
on request before the graceful-shutdown test.
