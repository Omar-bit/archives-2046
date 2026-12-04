"""A cheap check for invented figures.

Small models sometimes add a price, a year or a count they remember. Any number in an
answer that appears nowhere in what the model was given is reported. This only covers
digits: invented names or numbers written in words are not detected, and a figure the
model correctly derived would be reported too.
"""

from __future__ import annotations

import re
from collections.abc import Sequence

from .types import Message

_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹٫", "01234567890123456789.")
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_LIST_MARKER = re.compile(r"^\s*\d{1,2}[.)] ", re.MULTILINE)
# Everything up to the last finished sentence or line.
_COMPLETE = re.compile(r"(?s)^.*(?:[.!?؟。](?=\s)|\n)")


def _numbers(text: str) -> list[str]:
    found = _NUMBER.findall(text.translate(_DIGITS))
    return [n.replace(",", ".").lstrip("0") or "0" for n in found]


def unverified_numbers(answer: str, messages: Sequence[Message]) -> list[str]:
    """Numbers in `answer` that no prompt message contains."""
    known = {n for message in messages for n in _numbers(message.content)}
    figures = _numbers(_LIST_MARKER.sub("", answer))
    return list(dict.fromkeys(n for n in figures if n not in known))


def split_complete(text: str) -> tuple[str, str]:
    """(finished sentences, unfinished rest). A number is never cut in two."""
    match = _COMPLETE.match(text)
    end = match.end() if match else 0
    return text[:end], text[end:]
