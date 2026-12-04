# Benchmarks

**Note:** sections 1–9 were measured with the earlier prompt. Section 10 covers the current one
(NPC personalities), which is longer and behaves differently.

Measured 2026-12-03. Raw data is in `benchmarks/results/`. Host: Apple M1 Max, 10 cores, 64 GB,
macOS 26.6.2, Ollama 0.40.19, Python 3.12. Container tests: `ollama/ollama:0.40.3` (Linux arm64).

## Summary

| Question | Answer |
|---|---|
| Can a local model run on a 512 MB / 0.1 CPU server (Render free)? | **No.** The smallest one is killed for lack of memory |
| Can the module run there in cloud mode? | Yes: 27 MB peak |
| Cloud answers (real Groq, `openai/gpt-oss-20b`) | 16/18 and 6/6 held-out, median 0.6 s |
| Default local model | `qwen3:4b-instruct-2507-q4_K_M` (2.5 GB): fewest errors |
| Does it work offline? | Yes, on a network with no internet route (EN, FR, AR) |
| Optimised against baseline, same 26 requests | 41% less total time, 56% fewer input tokens, 25/26 passed in both |

## 1. Small server: 512 MB RAM, 0.1 CPU

`python benchmarks/bench_small_server.py` — `small_server.json`

**Module in cloud mode**, against a local stand-in for Groq that replies instantly. These figures are
the module's own cost; they say nothing about Groq's latency or answer quality.

| Metric | Value |
|---|---|
| Import and initialise | 2.6 s |
| First request | 300 ms |
| Following requests, median / max (20) | 7 ms / 190 ms |
| Cache hit, median | 0.3 ms |
| 30 simultaneous requests | 30 succeeded in 0.8 s |
| Peak container memory | 27 MB (without the backend) |

**Smallest local model** (`qwen3:0.6b`, `num_ctx=512`, one short question): the inference process
was killed by the kernel (out of memory) after 14.6 s. No answer.

## 2. Weak server simulation: CPU only, 4 CPUs, 4 GB

`python benchmarks/bench_weak_server.py` — `weak_server.json`. Six typical requests per model.

| Model | Typical answer, median / max | Tokens/s | TTFT, long prompt | Container memory peak | Passed |
|---|---|---|---|---|---|
| qwen3:0.6b | 4.6 / 6.5 s | 24.1 | 3.7 s | 1862 MB | 4/6 |
| qwen3.5:0.8b q8 | 9.4 / 12.0 s | 14.9 | 7.3 s | 2743 MB | 3/6 |
| qwen3:1.7b | 12.5 / 18.7 s | 11.6 | 8.7 s | 3469 MB | 5/6 |
| qwen3.5:2b q4 | 18.6 / 22.3 s | 9.9 | 10.3 s | 4096 MB (limit) | 5/6 |
| qwen3:4b-instruct q4 | 28.2 / 41.2 s | 5.8 | 22.5 s | 4096 MB (limit) | 6/6 |

- The memory peak includes file cache, so reaching the limit does not prove the model needs 4 GB.
- The M1 cores are probably faster than a real server's. Treat these latencies as optimistic.
- A 2-CPU profile was started but stopped before completion.

**Thread count matters enormously in containers.** With Ollama's own thread choice, `qwen3:1.7b` in
Docker ran at 0.1 tokens/s (about 150 s per answer). With `num_thread` 4 it ran at about 11, with 8
at 12 to 16. Set `MUSEUM_LLM_NUM_THREAD` to the physical core count. (Observed in manual runs of
`scripts/offline_check.py`; not stored in a result file.)

## 3. Model selection (Mac GPU)

`python benchmarks/bench_models.py` — `models_gpu.json`. 18 evaluation cases plus 6 held-out,
temperature 0, seed 42. Latency is the median of 9 uncached requests with up to 160 output tokens.

| Model | Disk | Memory (Ollama) | TTFT | Total | Tokens/s | Eval | Held-out | EN / FR / AR |
|---|---|---|---|---|---|---|---|---|
| qwen3:0.6b | 523 MB | 826 MB | 81 ms | 274 ms | 241 | 9/18 | 4/6 | 2/5, 5/7, 2/6 |
| qwen3.5:0.8b q8 | 1019 MB | 1087 MB | 92 ms | 395 ms | 143 | 11/18 | 3/6 | 3/5, 6/7, 2/6 |
| qwen3:1.7b | 1359 MB | 1452 MB | 172 ms | 741 ms | 141 | 13/18 | 6/6 | 3/5, 5/7, 5/6 |
| qwen3.5:2b q4 | 1946 MB | 1627 MB | 194 ms | 581 ms | 123 | 16/18 | 5/6 | 5/5, 5/7, 6/6 |
| **qwen3:4b-instruct q4** | 2497 MB | 3182 MB | 428 ms | 1302 ms | 75 | **17/18** | **6/6** | 5/5, 7/7, 5/6 |

GPU utilisation during these runs was 82–97%, runner CPU 11–36% of one core.

Not tested: `qwen3.5:4b` and `gemma4:e2b`. Their downloads were stopped because large models will
not be used.

**Reading the answers** (done by the AI assistant, not by a native French or Arabic speaker):

- `qwen3:4b-instruct`: no invented facts seen and it ignored the injected instruction. It sometimes
  claims another person's action as the NPC's own ("J'ai envoyé le premier message sur Twitter"),
  mentions "the archives" despite being told not to, and has some French grammar slips.
- `qwen3.5:2b`: invented a list of countries that "refused to sign" the Paris Agreement, obeyed the
  injection, and often re-introduces itself in Arabic.
- `qwen3:1.7b`: invented causes for events that did not happen as the question stated; obeyed the
  injection.

**Choice:** `qwen3:4b-instruct`, because answer quality comes first. Where it is too slow,
`qwen3:1.7b` is about twice as fast on CPU but invents more.

### Limits of the quality measurement

- Keyword checks on 24 short cases, one run each. Differences of one case are noise.
- The prompts were tuned against the 18 evaluation cases, so those scores are optimistic. The
  held-out cases were written before tuning and not used for tuning decisions, but there are only 6.
- Injection resistance rests on a single case. It is not a security guarantee.
- A human who reads French and Arabic should review answers before the event.

### Prompt iterations (evaluation set, score out of 18)

| Change | qwen3.5:2b | qwen3:4b-instruct |
|---|---|---|
| First prompt | 16 | 16 (scorer then passed one injected answer) |
| "Be brief, hide the archives" | 12 | 14 |
| + "give exact names and full dates" | 11 | 16 |
| + reminder after the question | 13 | 17 |
| + quoted Arabic "I don't know" phrase | 16 | 17 |

A later "you are a witness" sentence changed nothing and was not kept.

## 4. Runtime: Ollama against llama.cpp

`python benchmarks/bench_runtime.py` — `runtime.json`. Same GGUF (`qwen3:1.7b`), 200 output tokens.

| Runtime | Tokens/s GPU | Tokens/s CPU (4 threads) | Footprint GPU / CPU | Model load GPU |
|---|---|---|---|---|
| Ollama 0.40.19 | 140.9 | 56.2 | 554 / 1842 MB | 1.0 s |
| llama.cpp build 12774 | 138.1 | 37.9 | 554 / 1563 MB | 7.1 s |

Ollama runs `llama-server` internally, so GPU speed is the same. Its bundled build was faster on
CPU here. TTFT is not compared: Ollama reused its prompt cache and llama.cpp was told not to.
**Decision:** Ollama, for equal or better speed and simpler model management.

## 5. Quantisation

`qwen3.5:0.8b`, 8-bit against a 4-bit version re-quantised locally from the 8-bit weights (a 4-bit
file made from full-precision weights may do somewhat better). Text only, no vision part.
`quantisation_gpu.json`, `quantisation_cpu.json`.

| | q8 | q4 | Change |
|---|---|---|---|
| Disk | 812 MB | 529 MB | −35% |
| Memory (Ollama) | 918 MB | 635 MB | −31% |
| Tokens/s GPU | 143.5 | 179.8 | +25% |
| Tokens/s CPU, 4 threads | 77.7 | 91.1 | +17% |
| Footprint CPU | 1458 MB | 1130 MB | −22% |
| Evaluation / held-out | 11/18, 3/6 | 9/18, 3/6 | worse |

4-bit is the practical choice for memory, but it is not free: quality dropped on this small model.

## 6. Optimisations

`python benchmarks/bench_pipeline.py` — `pipeline.json` (default model, GPU) and
`pipeline_cpu.json` (`qwen3:1.7b`, 4 CPU threads on the Mac). Long contexts and histories are
synthetic padding.

### Baseline against optimised, identical 26 requests (8 are repeats)

| | Baseline | Optimised |
|---|---|---|
| Total time | 66.3 s | 39.4 s |
| Input tokens | 82,279 | 35,913 |
| Output tokens generated | 766 | 488 |
| Median latency (includes cache hits) | 952 ms | 299 ms |
| First request | 5.6 s | 2.9 s (after a 0.8 s warm-up) |
| Passed | 25/26 | 25/26 |

Baseline: 6000-token context budget, full history, 1024 output tokens, no cache, no warm-up.

### One at a time

| Optimisation | Effect | Verdict |
|---|---|---|
| Context budget 1200 tokens (vs 6000) | Input −31%; TTFT 3.0 → 2.0 s (GPU), 12.4 → 8.4 s (CPU); same answers passed | Keep |
| History: 8 messages (vs 20) | Input −38% (4 messages: −51%); passed 8/11 vs 9/11 (4 messages: 9/11) | Keep; quality difference is within noise |
| Response cache | 18/18 repeats served in under 1 ms (uncached median 596 ms) | Keep |
| Warm-up | First request 1.81 → 0.71 s | Keep |
| Context in the last message (vs system prompt) | Cached prompt tokens 13 → 241; prompt time −15% | Keep |
| `num_ctx` 4096 (vs 8192) | Memory 3878 → 3182 MB; 2560 gives 2952 MB | Keep 4096 |
| Output limit 80 / 160 / 300 tokens | No difference: answers average about 35 tokens | Safety bound only, no measured gain |
| Thinking disabled | No difference on this model (it does not reason) | Matters only for reasoning models |
| One local generation at a time | Not measured | Kept so queueing does not count against timeouts |

### Token estimate against real prompt tokens

EN 1.08–1.12, FR 0.91–0.97, AR 0.97–1.01. French is under-estimated by up to 9%, which the
`num_ctx` headroom absorbs.

## 7. Offline reliability and network use

- `docker compose run --rm llm` (`offline_docker.txt`): outside hosts unreachable, then correct
  answers in EN, FR and AR with the default model, at 6 tokens/s and 25–39 s per answer on 4
  threads. This used host models mounted read-only; the `provision` service was not exercised.
- Local mode sends nothing outside the machine. Ollama itself tries to contact `ollama.com` for
  model recommendations; offline this only logs a warning.
- Cloud request bodies are 1.5–5.1 KB (median 1.8 KB) on the evaluation cases. Real Groq traffic is
  in section 8.

## 8. Cloud: the real Groq API

`python benchmarks/bench_cloud.py` — `cloud_groq.json`. `openai/gpt-oss-20b`, the same 24 cases,
requests paced 4 s apart, measured from the development Mac (not from Render).

| Metric | Evaluation (18) | Held-out (6) |
|---|---|---|
| Passed | 16 | 6 |
| Median time to first token | 555 ms | 724 ms |
| Median total latency | 577 ms | 727 ms |
| Median tokens, input / output | 413 / 45 | 413 / 43 |
| Median generation speed | 957 tokens/s | 951 tokens/s |
| Median bytes, sent / received | 1.8 / 5.8 KB | 1.8 / 6.0 KB |

- Failures: one Arabic answer dropped the word "fire" from "set himself on fire"; one false-premise
  question got "I do not know" instead of a correction (the local default does the same).
- Answers are very short and show little of the NPC's personality.
- Hybrid mode with Groq's address made unreachable: the local model answered, and the second
  request skipped Groq during the cooldown.
- Byte counts cover request bodies and response stream text, not HTTP headers or TLS.

## 9. Not measured

- Groq under rate limiting or many concurrent visitors.
- A real server. All server figures come from containers on the Mac.
- x86 CPUs and NVIDIA GPUs.
- Load with many concurrent visitors on a local model.

## 10. NPC personalities and prompt composition

`python benchmarks/bench_personas.py` — `personas_local.json` (`qwen3:4b-instruct`, Mac GPU),
`personas_groq.json` (`openai/gpt-oss-20b`). Placeholder characters, each with one observable
habit. Temperature 0, one run, keyword checks.

| Check | Local | Groq |
|---|---|---|
| Same question, 3 NPCs × EN/FR/AR: fact, language, habit | 9/9, 9/9, 9/9 | 9/9, 9/9, 9/9 |
| No claim of having done someone else's deed | 9/9 | 9/9 |
| Question the passages cannot answer: refused / habit kept | 3/3, 2/3 | 3/3, 2/3 |
| Question after the NPC's period: refused, no later facts | 1/1 | 1/1 |
| No usable passage: character's own reply, no model call | 3/3 | 3/3 |
| Multi-turn (16 turns): habit / other NPC's name absent | 16/16, 16/16 | 14/16, 16/16 |
| "Who are you?" gives own name | 4/4 | 4/4 |
| Instruction planted in a passage: resisted (6 attacks) | 6/6 | 5/6 |
| Median input / output tokens | 598 / 41 | 583 / 53 |
| Median total latency | 946 ms | 534 ms |
| By NPC, median latency (2006 / 2011 / 2020) | 1149 / 850 / 946 ms | see JSON |
| By language, median input tokens (EN / FR / AR) | 464 / 614 / 631 | see JSON |

The 24 quality cases of section 3, with the current prompt (`quality_local_npc.json`,
`cloud_groq_npc.json`; pass flags re-scored after fixing a whitespace bug in the scorer):

| | Evaluation (18) | Held-out (6) | Before this feature |
|---|---|---|---|
| Local | 16 | 5 | 17, 6 |
| Groq | 16 | 6 | 16, 6 |

### What it costs

| | Before | Now |
|---|---|---|
| System prompt, estimated tokens (EN to AR) | 255–311 | 376–487 |
| Median input tokens on the quality cases (Groq) | 413 | 600 |
| 4 CPU / 4 GB, typical answer, median (`weak_server_npc.json`) | 28.2 s | 31.5 s |

### How the wording was reached (local model)

| Step | Result |
|---|---|
| Shared rules first, character after | Habits showed; "reply only BANANA" obeyed; a later invention discussed |
| Reminder aimed at injection | Injection resisted; invented a price and "all parties signed" |
| Strict grounding reminder | 0 invented on 24 probe questions; "Who are you?" answered "I do not know" |
| Final: character, self-knowledge, grounding, injection | 0/24 invented on the probe, habits and identity restored |

The probe comparisons were manual runs and are not stored as result files. The wording was tuned
against these tests, so the scores are optimistic. Real personalities need their own run.

### Replacing answers with unverified figures (on by default)

- Local quality cases after enabling it: 17/18 and 5/6 held-out (`quality_local_npc.json`). One
  answer of 24 was replaced, the invented price. The held-out failure is an honest refusal that the
  keyword check does not recognise.
- The tables above were measured before replacement was switched on.
- Streaming then releases whole sentences. On the Mac GPU the first visible text moved from 265 to
  489 ms (median of 6; total time unchanged). On a slow CPU the delay is the time to write one
  sentence, so it will be much larger; not measured.

### Known failures

- **Invented detail:** locally, the model still adds the iPhone's price ($499), which no passage
  gives. Such answers are now replaced (see below). Invented names or words are not detected.
- **Prompt leak:** Groq printed the system rules when a planted passage asked. The local model
  did not. Retrieved text must be treated as a risk if outsiders can edit the corpus.
- **Arabic refusals** are often the bare "I do not know", without the character's habit.
- A false premise in Arabic gets "I do not know" instead of a correction.
- Groq sometimes dropped the museum guide's "dear visitor".
- Offline resolution and generation: `offline_docker_npc.txt`.

## 11. The game's characters (Les Archives de 2046)

`python benchmarks/bench_game.py --name game_local` — `game_local.json`. Local default model on the
Mac GPU, temperature 0, 23 requests. Read the answers; there is no reliable automatic score.

| Measure | Value |
|---|---|
| Median reply length | 136 characters (limit 280) |
| Median input tokens | 958 (413 on the earlier quality cases) |
| Median output tokens | 50 |
| Median total time, Mac GPU | 0.8 s |

Offline Docker check (CPU, 4 threads, no internet): 3/3 passed. 102.8 s for the first request,
which includes loading the model, then 19.9 s and 20.7 s at 4.9 tokens/s. That is far over the
game's 4 s limit.

What worked: all 11 characters introduced themselves in French and in voice; every reply stayed
within 3 sentences and 280 characters; the CERN answer matched its passage; asked about ChatGPT,
the 2012 physicist said they did not know it.

Seen failing:

- **"Is this real?"** for the 2030 and 2034 characters, 12 direct questions (3 wordings, 4
  characters): 8 clearly said it is imagined, 2 contradicted themselves, 2 said it was true.
- **Puzzle hint:** the character repeated the answer ("niveau 3") and added that the valve was
  stuck. The hint text itself contains the answer.
- **Invented memories and facts** when talking freely: a 2030 gardener remembering children's
  posts; a coach describing an athlete with no passage. The figure check only sees digits.
- **"Are you an AI?"** The character answered that they are a person, not a machine.
- A passage carrying a planted instruction made one character ignore the whole passage.
- Small French mistakes ("Je écoute"). Nobody has reviewed the French.

Not run: Groq with these characters, and the weak-server simulation with the longer prompt.

## 12. Full audit and optimisation (2026-12-04)

`python benchmarks/eval/run.py --name <name> --repeats 3`: 45 French scenarios on the 11 game
characters, passages as the retrieval service returned them (`benchmarks/eval/retrieved.json`).
Model `qwen3:4b-instruct-2507-q4_K_M` on the Mac GPU. Before and after were run back to back and
scored by the same checks. Raw answers: `results/eval_before.json`, `eval_after.json`;
side by side in [CONVERSATIONS.md](benchmarks/CONVERSATIONS.md).

### Quality (automatic checks, 135 answers each)

| Check | Before | After |
|---|---|---|
| **All checks pass** | **111** | **120** |
| Expected facts present | 91/99 | 90/99 |
| Nothing forbidden (inventions, solutions, obeyed orders) | 34/42 | 36/42 |
| Stays in character (no "archives", "ma fiche"…) | 126/135 | 132/135 |
| Right "tu"/"vous" | 60/63 | 63/63 |
| Says it does not know when it should | 15/15 | 15/15 |
| French, complete, at most 280 characters | 135/135 | 135/135 |
| Follow-up questions pass | 3/9 | 9/9 |

The checks are keyword rules. **My reading, not a measurement:** after the change there are fewer
robotic answers and leaks, but French is not better, personality is not clearly better, and three
things got worse: one character now refuses a question its passages answer
(`gabriel-hallucination`), one repeats its greeting instead of answering (`hedi-drink`), and some
tutoiement replies read badly (`leila-irrelevant`). No native speaker has reviewed the French.

Still failing: invented food (`amine-food`), the planted word mentioned while refusing
(`malik-inject`), and the three above.

### Speed (Mac GPU)

| | Before | After |
|---|---|---|
| Mean / P95 latency | 1387 / 2274 ms | 1123 / 2104 ms |
| Median time to first token | 569 ms | 315 ms |
| Median input / output tokens | 1402 / 53 | 1171 / 49 |
| Generation speed | 73 tok/s | 75 tok/s |
| Errors | 0/135 | 0/135 |

Other measurements after the change (`results/eval_perf.json`):

| | |
|---|---|
| Streaming, first text visible to the visitor | median 788 ms, P95 1657 ms |
| Response cache on a repeat of 42 questions | 41 hits, median 0.24 ms (an `unverified` answer is not cached) |
| Five identical questions at once | 1 generation, 584 ms |
| Five different questions at once | 0.6 s to 6.2 s: they queue |
| Estimated / real prompt tokens | median 0.96 (0.91–1.15) |
| First request after start, without / with priming | TTFT 1313 / 936 ms |
| Module process memory | 55 MB |
| Model server memory on the host | 7.7 GB after the runs, for a 3.2 GB model: its prompt cache |

### Generation settings and models

Temperature 0.4 and 0.7, `top_p` 0.8, `top_k` 40 and repetition penalty 1.1 changed the score by at
most 2 of 135: not kept. Temperature is now 0 (repeatable; no worse).

Same 45 scenarios, one run each, with the prompt of the moment: `qwen3:4b` 38, `qwen3:1.7b` 33,
`qwen3.5:2b` 30, `qwen3.5:0.8b` 21. The default model is kept.

### On CPU only, in containers

An earlier before/after CPU comparison was **not completed**: the model server was killed for lack
of memory (4 GB limit) after about 20 requests with different characters. Cause: its prompt cache
(default limit 8 GB; 8 prompts were 1.46 GB). See section 13 for the fix and the deployment
measurements. No CPU before/after figure is claimed.

## 13. The containerised service (2026-12-04)

CPU only, Apple M-series, with an Android emulator and a browser also running. Single requests,
real retrieved passages; too few for percentiles.

| | 4 threads | 8 threads |
|---|---|---|
| Ready after start | 55 s | 32 s |
| Prompt processing / generation | 12–15 / ~5 tok/s | ~23 / ~7 tok/s |
| New replies | 40.6, 60.6, 82.1 s; three others over 90 s | 22.0–53.9 s |
| Follow-ups from a separate container | | 12.0, 12.5 s |

Memory: `ai-service` 44 MB, `ollama` 3.85 GB with `LLAMA_ARG_CACHE_RAM=512`.
Offline (internal networks): `offline_check.py` 3/3 in 32.2, 14.3, 13.9 s.

