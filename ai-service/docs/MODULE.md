# Using the module from Python

The service in the [README](../README.md) is the normal way in. This guide is for calling the
package directly.

LLM generation layer for the interactive museum: it takes a visitor's question, the passages
retrieved by the RAG pipeline and an NPC profile, and returns an in-character answer. It works
offline with a local model and can optionally use Groq.

It does **not** do ingestion, embeddings, retrieval or HTTP serving. To run it together with the
teammates' ingestion and retrieval code, see [pipeline/README.md](../pipeline/README.md).

## Quick start

Needs Python 3.11+ and [Ollama](https://ollama.com).

```bash
uv venv --python 3.12 && uv pip install -e ".[dev]"
```

```bash
./scripts/provision_models.sh
```

```bash
.venv/bin/python examples/demo.py
```

Only the provisioning step needs internet access.

## Integrating with the backend

Install the package into the backend's environment (`pip install -e path/to/this/folder`).

```python
from contextlib import asynccontextmanager

import museum_llm
from museum_llm import generate_response, LLMError, UnknownNPCError


@asynccontextmanager
async def lifespan(app):
    await museum_llm.get_llm().warmup()   # load the model before the first visitor
    yield
    await museum_llm.close()


# inside a request handler
try:
    response = await generate_response(
        npc_id=npc_id,                    # for example "dr_elias_morel"
        question=question,
        context=retrieved_chunks,
        history=conversation_history,     # keep one history per NPC
    )
except UnknownNPCError:
    ...  # no such character: 404
except ValueError:
    ...  # empty question or malformed input: 400
except LLMError:
    ...  # no provider could answer: 503
return response.to_dict()
```

### Inputs

| Argument | Accepted shape |
|---|---|
| `question` | Non-empty string (cut at 2000 characters) |
| `context` | List of strings, `Document`, dicts (`text`/`content`/`page_content`, optional `source` or `chunk_id`, `year`, `score`, also under `metadata`) or LangChain-style objects |
| `npc_id` | Id of a character from the NPC files. `get_llm().npcs.ids()` lists them |
| `npc` | Alternative to `npc_id` for tests: an `NPCProfile` or dict. Give exactly one of the two |
| `history` | Oldest first: `{"role": "user" or "assistant", "content": ...}`. Other roles are rejected |
| `language` | Language of the **answer**: `en`, `fr`, `ar`. The game's characters allow only `fr` |

Send `year` with each passage when you can: passages dated after the NPC's `period_end` are
removed before the model sees them. If you pass `score`, higher must mean more relevant
(convert distances first), and every passage needs one for ranking to apply.

Please return only passages that are really relevant. When nothing usable is passed to an ad hoc
profile, it says it has nothing in its archives and no model is called (the game's characters
answer from their description instead, see below).

### Response

| Field | Meaning |
|---|---|
| `text` | The answer |
| `status` | `ok`, `insufficient_context` (no usable passage) or `unverified` (answer replaced) |
| `execution` | `local`, `cloud` or `none` |
| `model`, `provider`, `mode` | What produced it |
| `cached` | Served from the response cache |
| `fallback_reason` | Why hybrid mode did not use the cloud |
| `finish_reason` | `length` means the answer hit the output limit |
| `sources` | `source` values of the passages given to the model (not proof each was used) |
| `npc_id`, `npc_version` | The character that answered |
| `unverified_numbers` | Figures in the answer found in none of the inputs, possibly invented. Digits only |
| `metrics` | TTFT, total latency, token counts, tokens/s, cloud bytes |

### Characters

The module resolves `npc_id` and builds the prompt itself, offline. It ships with the 11
characters of **Les Archives de 2046**, generated from the game's `npcs.json`:

```bash
.venv/bin/python scripts/import_npcs.py path/to/npcs.json
```

Do not edit the files in [src/museum_llm/npcs/](../src/museum_llm/npcs/) by hand; change the source
and import again. The "I don't know" lines are in
[scripts/unknown_replies.json](../scripts/unknown_replies.json). After importing, restart and run
`benchmarks/bench_game.py`, then read the answers. The file format is in the
[npcs README](../src/museum_llm/npcs/README.md). Use `MUSEUM_LLM_NPC_DIR` to use another folder.

### Game behaviour

For these characters (`npc_id`, not an ad hoc `npc` profile):

- Replies are **always in French**, whatever `language` says.
- At most **3 sentences and 280 characters**, on one line. The extra is cut in code.
- With no passage, the model is still called, so greetings and small talk work. Facts it states
  then come from the character text or from the model's memory: only digits are checked.
- The game's `global_rules` are covered by the French rules in
  [prompts.py](../src/museum_llm/prompts.py) and [prompt_rules.json](../scripts/prompt_rules.json)
  (the importer warns when the source rules change). A model can still break them.

What the backend has to do:

```python
try:
    response = await asyncio.wait_for(generate_response(npc_id=npc_id, question=message), 4)
    reply = response.text
except (TimeoutError, LLMError):
    reply = backup_line(npc_id)        # from existing_lines in npcs.json
```

- Puzzle hints are not part of the characters. When the player asks for help, pass the hint as
  context: `context=[{"text": hint, "source": "indice"}]`. The hints in `npcs.json` state the
  answers, and the character will repeat them: write progressive hints if it should not.
- Tell players that the characters are AI-generated. The game rules make them stay in character,
  and when asked they may deny being a machine.

### Answers with unverified figures

If an answer contains a number found in none of the inputs, it is replaced with the character's
`unknown_reply`, `status` becomes `unverified`, `unverified_numbers` lists the figures, and
nothing is cached. This is on by default (`MUSEUM_LLM_REPLACE_UNVERIFIED=false` only reports).

- It checks digits only. Invented names, or numbers written in words, get through.
- A correct figure the model derived or reformatted (for example a date written as `21/03`) is
  also replaced.

### Streaming

```python
from contextlib import aclosing
from museum_llm import stream_response

async with aclosing(stream_response(question, docs, history=history,
                                   npc_id="dr_elias_morel")) as stream:
    async for chunk in stream:
        if chunk.response:        # last item: the full structured response
            ...
        else:
            send(chunk.delta)
```

While the figure check is on, text arrives one finished sentence at a time. A sentence with an
unverified figure is never sent: the `unknown_reply` takes its place, after any sentences already
shown, and `response.text` equals what was streamed.

Closing the stream (for example when the visitor disconnects) stops generation. In hybrid
mode, fallback happens only before the first token; a later failure raises `ProviderError`.

### Behaviour to know about

- Create one instance per process and reuse it (the module functions do this).
- Local generations are queued (`MUSEUM_LLM_MAX_CONCURRENCY=1` by default). A request waits at
  most `MUSEUM_LLM_QUEUE_TIMEOUT_S`, then fails with "local model busy".
- A dropped connection or an empty answer is retried once before anything is shown. Timeouts
  are not retried.
- Identical requests made at the same time share one generation (not when streaming).
- Malformed input raises `ValueError`.
- `warmup()` also generates one token, so the shared instructions are already processed.
- Temperature is 0: the same question with the same passages gives the same answer.
- The response cache is in memory, per process, and lost on restart.
- Calls must come from one event loop. Use a separate `MuseumLLM` per loop otherwise.

## Modes

| `MUSEUM_LLM_MODE` | Behaviour |
|---|---|
| `local` (default) | Local model only. No outside connection is ever made |
| `hybrid` | Groq first; on any failure the local model answers, and Groq is left alone for a cooldown |
| `cloud` | Groq only; errors are raised |

`cloud` and `hybrid` send the question, history and passages to Groq. Set `GROQ_API_KEY` in the
environment; never commit it.

## Configuration

Every setting is an environment variable; see [.env.example](../.env.example). The module does not
read `.env` files itself.

## Small hosted server (for example Render free: 512 MB, 0.1 CPU)

A local model cannot run there (it is killed for lack of memory), so use cloud mode:

```
MUSEUM_LLM_MODE=cloud
GROQ_API_KEY=<set in the host's secret settings>
```

No Ollama is needed on that server. The module peaked at 27 MB in a container with those limits.
The memory test used a stand-in for Groq; the real API was tested from a development machine
(see [BENCHMARKS.md](../BENCHMARKS.md)), not from Render. Visitor questions, history and passages are sent to Groq, and offline operation is
only available on machines that run the local model.

## Running the local model on a modest machine

Measured needs and speeds are in [BENCHMARKS.md](../BENCHMARKS.md). In containers, always set
`MUSEUM_LLM_NUM_THREAD` to the physical core count. If the default model is too slow, set
`MUSEUM_LLM_LOCAL_MODEL=qwen3:1.7b` (faster, but it invents more). Use streaming so visitors see
text early.

## Docker

See the [README](../README.md).
