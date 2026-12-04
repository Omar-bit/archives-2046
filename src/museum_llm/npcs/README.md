# NPC personalities

One JSON file per character. The files here are **generated** from the game's `npcs.json` by
`scripts/import_npcs.py`: change the source and import again rather than editing them.
Test characters in the same format are in `examples/placeholder_npcs/`.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | What the backend sends as `npc_id`. Lowercase letters, digits, `_`, `-` |
| `version` | yes | Change it whenever the personality changes |
| `name` | yes | |
| `period` | yes | `{"start": 2006, "end": 2010}`. Passages dated after `end` are removed |
| `role`, `background` | yes | Who the character is |
| `traits` | yes | List of short words |
| `speaking_style`, `tone` | yes | How the character talks (`tone` may be empty) |
| `instructions` | yes | List of character-specific habits (may be empty) |
| `knowledge_boundaries` | yes | What the character cannot or will not speak about |
| `unknown_reply` | no | Said, without calling a model, when there is no usable passage |
| `reminder` | no | Repeated at the very end of the prompt. For a rule the character keeps breaking |
| `translations` | no | `{"fr": {...}, "ar": {...}}` overriding the text fields above |

Fields starting with `_` are comments. Unknown fields are rejected, to catch typing mistakes.

## _game.json (optional)

Rules for every character of the folder, applied to `npc_id` requests:

| Field | Meaning |
|---|---|
| `languages` | Allowed answer languages; any other request gets the first one |
| `rules` | Lines added to the system prompt |
| `max_reply_chars`, `max_sentences` | Enforced in code |
| `max_output_tokens` | Lower cap on generation |
| `answer_without_context` | Call the model even when there is no passage |

- Keep it short: every request pays for these words. Loading fails above about 350 tokens.
- Write translations for French and Arabic. Without them, small models mix languages.
- Describe **how** the character speaks. Do not put historical facts here: facts must come from
  retrieval, and anything written here is not checked against sources.
- Concrete habits ("always end with a question") work better on small models than adjectives.
- These files are trusted instructions. Never fill them from visitor input.

Files can also live in another folder: set `MUSEUM_LLM_NPC_DIR`. That folder replaces this one.
