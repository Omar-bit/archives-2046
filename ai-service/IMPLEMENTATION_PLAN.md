# Implementation plan — museum LLM module

Scope: LLM inference, generation and optimisation only. FastAPI, ingestion, embeddings, vector
database and retrieval belong to another team member and are **not** implemented here.

## Environment (inspected 2026-12-03)

| Item | Value |
|---|---|
| Repository | Empty folder, not a git repository |
| Machine | Apple M1 Max, 10 CPU cores (8P + 2E), 32-core GPU (Metal 4), 64 GB RAM |
| OS | macOS 26.6.2, arm64 |
| Free disk | 620 GB |
| Python | 3.11 / 3.12 / 3.14 present; project targets >= 3.11, developed on 3.12 |
| Tools | uv 0.7.14, Ollama server 0.40.19 (Homebrew CLI 0.21.2 is stale), llama.cpp build 12774, Docker 28.5.1 |
| Groq API key | Not present in the environment |
| Deployment server | A small Render server; tested as 512 MB RAM / 0.1 CPU (Render free). Hosting itself is the team's choice |

## Technical decisions

| # | Decision | Reason |
|---|---|---|
| D1 | Package `museum_llm`, one runtime dependency (`httpx`) | Small install; no vendor SDKs, no LLM frameworks |
| D2 | Dataclasses, not pydantic | No extra dependency; the backend can wrap them |
| D3 | Local inference through Ollama's HTTP API | Same engine as llama.cpp; equal on GPU, faster on CPU here |
| D4 | Groq through its OpenAI-compatible endpoint with `httpx` | Same HTTP stack as local provider |
| D5 | Groq default model `openai/gpt-oss-20b`, `reasoning_effort=low`, `include_reasoning=false` | Groq retired the Llama models for free/developer tiers on 2026-08-16 |
| D6 | Default mode `local`; `hybrid` = cloud first with local fallback; `cloud` = no fallback | Offline-first by default, no surprise network traffic |
| D7 | No connectivity probes; a cooldown after a cloud failure | Avoids useless network requests and repeated timeouts |
| D8 | Documents dated after the NPC's period are removed in code | A prompt alone does not reliably restrict a small model |
| D9 | No usable context -> fixed localised answer, no model call | Zero hallucination and zero compute in that case |
| D10 | Stable system prompt first, retrieved context in the last user message | Lets the runtime reuse the prompt prefix |
| D11 | In-memory LRU + TTL cache keyed on the exact final prompt, model and parameters | Context-aware by construction; no extra infrastructure |
| D12 | Default local model `qwen3:4b-instruct-2507-q4_K_M` | Fewest errors of five models; `qwen3:1.7b` is the faster, weaker option |
| D13 | Set `num_thread` explicitly in containers (compose default 4) | Automatic choice collapsed to 0.1 tokens/s in Docker |
| D14 | On a 512 MB server use `cloud` mode | No local model fits; the module alone peaks at 27 MB |
| D15 | No model of about 5 GB or more | User decision, 2026-12-03 |

## Dependencies

- Runtime: Python >= 3.11, `httpx`; Ollama server with a pulled model
- Tests: `pytest`, `pytest-asyncio`
- Benchmarks: `psutil`
- Optional: Groq API key (`GROQ_API_KEY`), Docker

## Phases

### Phase 1 — Local LLM research and setup
- [x] Research current lightweight multilingual open-weight models
- [x] Verify Ollama and Groq documentation
- [x] Pull candidate models (five; `qwen3.5:4b` and `gemma4:e2b` dropped by user decision)
- [x] Compare Ollama and llama.cpp on the same weights
- [x] Benchmark candidates (EN / FR / AR)
- [x] Select the default model

### Phase 2 — LLM providers
- [x] Common async provider interface
- [x] Local (Ollama) provider, tested live
- [x] Groq provider, tested against mocked HTTP
- [x] Groq provider tested against the real API
- [x] Configurable generation parameters
- [x] Streaming and non-streaming
- [x] Timeouts and typed errors

### Phase 3 — Routing
- [x] `local`, `cloud`, `hybrid` modes
- [x] Local fallback on cloud failure (tested with fake providers and live)
- [x] Cooldown and no-key short circuit

### Phase 4 — NPC generation
- [x] Dynamic NPC system prompts (EN / FR / AR)
- [x] Accept retrieved context in flexible shapes
- [x] Personality and period restrictions
- [x] Insufficient-context handling
- [x] Conversation history
- [x] NPC claiming another person's action as its own: not seen with the current prompt (9/9)

### Phase 5 — Frugality
- [x] Quantisation evaluated
- [x] Token budgeting and context compression
- [x] History trimming
- [x] Output token limit (no measured gain; kept as a bound)
- [x] Context-aware response cache
- [x] Warm-up and model reuse
- [x] Concurrency limit

### Phase 6 — Benchmarking
- [x] Reproducible test cases and runners
- [x] RAM, CPU, GPU, TTFT, latency, tokens/s, token counts, storage
- [x] Local network use
- [x] Cloud latency and network use against real Groq
- [x] Multilingual quality and context adherence (automatic checks)
- [ ] Human review of French and Arabic answers
- [x] Baseline vs optimised; cached vs uncached
- [x] Constrained CPU measurements (4 CPU / 4 GB, 512 MB / 0.1 CPU)

### Phase 7 — Integration
- [x] `generate_response(...)` and streaming equivalent
- [x] Structured response object
- [x] Mock retrieval data
- [ ] Connect to the real retrieval pipeline

### Phase 8 — Deployment and validation
- [x] Dockerfile and compose file
- [x] Offline model provisioning (script written; compose `provision` service not exercised)
- [x] Environment variables documented
- [x] Unit and integration tests (122 passing)
- [x] Generation demonstrated with no internet route
- [x] Backend integration guide
- [x] Final results, limitations, trade-offs
- [ ] Deployment on the real server

## Open items (need input from the team)

1. The real shape of retrieved documents from the RAG pipeline.
2. The final server plan, if it is not a 512 MB instance.

## Feature: dynamic NPC personalities and prompt composition (added 2026-12-03)

The backend sends `npc_id`; the module resolves the personality and builds the prompt itself.
Extends the existing `NPCProfile`, `prompts.py`, budgeting and cache.

| # | Decision | Reason |
|---|---|---|
| D16 | One JSON file per NPC in `src/museum_llm/npcs/`; `MUSEUM_LLM_NPC_DIR` points elsewhere | No new dependency; shipped with the package |
| D17 | Optional `translations` per NPC | English character text inside a French or Arabic prompt hurts small models |
| D18 | Shared rules first, then character, period, language | Rules outrank the character; the shared start can be reused between NPCs |
| D19 | Character block size is limited when files load | Keeps prompts frugal and inside the context window |
| D20 | Only history and passages are trimmed, never system instructions | Rules must always reach the model |

- [x] Registry with validation, caching and explicit unknown-ID error
- [x] Placeholder configurations (the real personalities come later)
- [x] Prompt builder: global rules, character, period, passages with source ids, language, history, question
- [x] `generate_response(npc_id=...)` and streaming equivalent
- [x] Cache key includes NPC id, version and language
- [x] Unit tests for every scenario in the request
- [x] Live tests on the local model and Groq, with token and latency measurements
- [x] Documentation and offline check
- [x] Report figures in answers that appear in none of the inputs (`unverified_numbers`)
- [ ] Replace placeholders with the real personalities, then rerun `bench_personas.py`
- [x] Replace answers that have unverified figures, in normal and streaming mode (user decision)
- [ ] Known failures: see BENCHMARKS.md section 10

## Feature: the game's characters (added 2026-12-03)

Source: the game's `npcs.json` ("Les Archives de 2046"). Decision: replies in French only.

- [x] Importer `scripts/import_npcs.py`; 11 characters shipped; placeholders moved to `examples/`
- [x] Shared game rules in `_game.json`; French only; 3 sentences / 280 characters, also streamed
- [x] Small talk without passages; "I don't know" line per character (to be reviewed by the team)
- [x] Closing reminder for the imagined-future characters
- [x] 147 tests; live local run and offline Docker check (BENCHMARKS section 11)
- [ ] Team: review `scripts/unknown_replies.json` and the French answers
- [ ] Team: puzzle hints that do not state the answer
- [ ] Team: tell players the characters are AI-generated
- [ ] Groq run with these characters (sends the character texts to Groq)
- [ ] Passages from ingestion use `year_start`/`year_end`, which the period filter does not read

## Linking ingestion, retrieval and characters (added 2026-12-03)

Lives in `pipeline/` (outside the package, which stays dependency-light). Teammate repos unchanged.

- [x] Ingestion run with retrieval's embedding model (e5-small) and passage template
- [x] Game documents from `npcs.json`; per-character `npc_scope` and date rule
- [x] Weaviate load, retrieval service, `pipeline.link.ask`, terminal chat, demo
- [x] Local run: 32 documents, 79 chunks; 20 stored vectors verified with retrieval's script
- [x] Tests: 153 here, 102 ingestion, 53 retrieval (7 live ones skipped)
- [ ] Real source documents about the characters' subjects (current team data is simulated)
- [ ] Reranker (not installed): unrelated passages sometimes pass the distance limit
- [ ] Follow-up questions: search ignores conversation history
- [ ] Measured so far: retrieval 948 MB RAM, Weaviate 68 MB, plus the language model

