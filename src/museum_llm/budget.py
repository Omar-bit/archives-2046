"""Token budgeting without a tokenizer.

Exact counts differ per model and a tokenizer would be a heavy dependency, so counts
are estimated from characters. Measured on the default model the estimate is between
0.91x and 1.12x of the real prompt tokens (benchmarks/bench_pipeline.py).
"""

from __future__ import annotations

import math
import re
from collections.abc import Sequence

from .types import Document, Message

_CHARS_PER_TOKEN_LATIN = 3.6
_CHARS_PER_TOKEN_OTHER = 2.2  # Arabic and other non-Latin scripts
_SENTENCE_END = re.compile(r"(?<=[.!?؟。])\s+|\n+")


def estimate_tokens(text: str) -> int:
    if not text:
        return 0
    non_latin = sum(1 for char in text if ord(char) > 0x024F)
    latin = len(text) - non_latin
    return math.ceil(latin / _CHARS_PER_TOKEN_LATIN + non_latin / _CHARS_PER_TOKEN_OTHER)


def truncate_to_tokens(text: str, budget: int) -> str:
    """Keep whole sentences from the start of `text` while they fit in `budget`."""
    if estimate_tokens(text) <= budget:
        return text
    kept: list[str] = []
    used = 0
    for sentence in _SENTENCE_END.split(text):
        cost = estimate_tokens(sentence) + 1
        if used + cost > budget:
            break
        kept.append(sentence)
        used += cost
    return " ".join(kept)


def _truncate_words(text: str, budget: int) -> str:
    words = text.split()
    while words and estimate_tokens(" ".join(words)) > budget:
        del words[max(1, int(len(words) * 0.9)):]
        if len(words) == 1:
            break
    return " ".join(words) if estimate_tokens(" ".join(words)) <= budget else ""


def compress_documents(documents: Sequence[Document], budget: int) -> list[Document]:
    """Clean, de-duplicate, rank and trim retrieved documents to fit `budget`.

    Documents with a score are used best first; otherwise the retriever's order is kept.
    """
    ranked = list(documents)
    if ranked and all(d.score is not None for d in ranked):
        ranked.sort(key=lambda d: d.score, reverse=True)

    seen: set[str] = set()
    selected: list[Document] = []
    remaining = budget
    for doc in ranked:
        text = " ".join(doc.text.split())
        # Drop sentences already present: overlapping chunks repeat their edges.
        fresh = []
        for sentence in _SENTENCE_END.split(text):
            key = sentence.casefold().strip()
            if key and key not in seen:
                seen.add(key)
                fresh.append(sentence)
        text = " ".join(fresh)
        # The best passage is kept even if its first sentence alone is over budget
        # (flattened tables have no punctuation): cut it between words.
        text = truncate_to_tokens(text, remaining) or (
            "" if selected else _truncate_words(text, remaining)
        )
        if not text:
            continue
        selected.append(Document(text, doc.source, doc.year, doc.score))
        remaining -= estimate_tokens(text)
        if remaining <= 0:
            break
    return selected


def trim_history(history: Sequence[Message], budget: int, max_messages: int) -> list[Message]:
    """Keep the most recent messages that fit, starting on a visitor message."""
    kept: list[Message] = []
    used = 0
    for message in reversed(history[-max_messages:] if max_messages > 0 else []):
        cost = estimate_tokens(message.content) + 4
        if used + cost > budget:
            break
        kept.append(message)
        used += cost
    kept.reverse()
    while kept and kept[0].role != "user":
        kept.pop(0)
    return kept
