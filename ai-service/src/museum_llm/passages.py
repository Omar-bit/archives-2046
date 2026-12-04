"""Turn a retrieval service result into a passage the module reads."""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

_YEAR = re.compile(r"(?<!\d)((?:19|20)\d\d)(s?)(?!\d)")


def last_year(period: Any) -> int | None:
    """The latest year a period covers, however it is written: "2019", "2021-2024",
    "2006–2015", "March 2019", "2020s" (read as 2029). None if it names no year.
    """
    found = [
        int(year) + 9 if decade and year.endswith("0") else int(year)
        for year, decade in _YEAR.findall(str(period or ""))
    ]
    return max(found, default=None)


def from_retrieval(item: Mapping[str, Any]) -> dict[str, Any]:
    """`{"chunk_id", "content", "source": {"source_id", "title"}, "metadata", "distance"}`
    becomes `{"text", "source", "year", "score"}`.
    """
    source = item["source"]
    title, content = source.get("title") or "", item["content"]
    if title and title.casefold() not in content[:600].casefold():
        content = f"{title} : {content}"  # a chunk from the middle needs its subject
    passage: dict[str, Any] = {
        "text": content,
        "source": source.get("source_id") or item.get("chunk_id") or "",
        # The last year the passage covers: characters never see passages from later.
        "year": last_year((item.get("metadata") or {}).get("period")),
    }
    if item.get("distance") is not None:
        passage["score"] = -item["distance"]  # higher must mean closer
    return passage
