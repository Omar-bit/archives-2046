"""Keep a reply within the game's length limits, whole sentences at a time."""

from __future__ import annotations

import re

# A sentence ends at . ! ? … or the Arabic ؟, including a closing French quote.
_BOUNDARY = re.compile(r"(?:(?<=[.!?…؟])|(?<=[.!?…؟]\s»))(\s+)(?!»)")


class ReplyLimit:
    """Feed it text in order; it returns what may still be shown."""

    def __init__(self, max_chars: int | None, max_sentences: int | None) -> None:
        self.max_chars, self.max_sentences = max_chars, max_sentences
        self.length = self.sentences = 0
        self.full = False
        self.spaced = False  # whether what was shown so far ends with a space

    def take(self, text: str) -> str:
        """`text` must hold whole sentences, except possibly the very last one.

        Line breaks and repeated spaces become one space: a reply is one speech bubble.
        """
        parts = _BOUNDARY.split(text)  # sentence, space, sentence, space, ...
        kept = ""
        space = ""
        for index in range(0, len(parts), 2):
            sentence = parts[index]
            if index:
                space = parts[index - 1]
            if not sentence.strip():
                kept += space + sentence
                continue
            if self.full:
                break
            added = len(space) + len(sentence.rstrip())
            too_many = self.max_sentences and self.sentences >= self.max_sentences
            too_long = self.max_chars and self.length + added > self.max_chars
            if too_many or too_long:
                self.full = True
                if not self.sentences:  # one huge sentence: cut it between words
                    cut = sentence[: self.max_chars - 1].rsplit(" ", 1)[0]
                    kept = cut.rstrip(" ,;:") + "…"
                    self.length, self.sentences = len(kept), 1
                break
            kept += space + sentence
            self.length += added
            self.sentences += 1
        # Trailing space belongs to the next piece of a stream.
        if not self.full and text != text.rstrip() and not kept.endswith(text[-1]):
            kept += text[len(text.rstrip()):]
        kept = re.sub(r"\s+", " ", kept)
        if self.spaced:
            kept = kept.lstrip()
        if kept:
            self.spaced = kept.endswith(" ")
        return kept
