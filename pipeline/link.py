"""Question -> retrieval service (filtered by character) -> character answer.

This is the function the backend calls:

    from pipeline.link import ask
    result = await ask("dr_elias_morel", "Vous avez peur de vous tromper ?")
    result.response.text
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from collections.abc import Sequence
from dataclasses import dataclass

import httpx

import museum_llm
from museum_llm import LLMResponse, MuseumLLM
from museum_llm.passages import from_retrieval as to_passage

RETRIEVAL_URL = os.getenv("RETRIEVAL_URL", "http://127.0.0.1:8000")
# The game gives up after 4 s and search takes tens of milliseconds, so do not wait long.
RETRIEVAL_TIMEOUT_S = float(os.getenv("RETRIEVAL_TIMEOUT_S", "2"))

logger = logging.getLogger(__name__)

# A question that leans on the previous one: "Et qui... ?", "Il est né où ?".
_FOLLOW_UP = re.compile(
    r"^\W*(et|mais|alors|donc)\b|\b(il|elle|ils|elles|ça|cela|celui|celle|c['’]était|là-bas)\b",
    re.IGNORECASE,
)
_clients: dict[asyncio.AbstractEventLoop, httpx.AsyncClient] = {}


@dataclass
class Answer:
    response: LLMResponse
    chunks: list[dict]  # what retrieval returned, best first
    retrieval_status: str


def search_query(question: str, history: Sequence[dict] = ()) -> str:
    """What to search for. A follow-up is searched together with the previous question."""
    words = question.split()
    if len(words) > 3 and not _FOLLOW_UP.search(question):
        return question
    for turn in reversed(history):
        if turn.get("role") == "user":
            return f"{turn['content']} {question}"[:1000]
    return question


def _shared_client() -> httpx.AsyncClient:
    """One client per event loop, so connections are reused between questions."""
    loop = asyncio.get_running_loop()
    if loop not in _clients:
        # trust_env=False: the local service must never be reached through a proxy.
        _clients[loop] = httpx.AsyncClient(
            base_url=RETRIEVAL_URL, timeout=RETRIEVAL_TIMEOUT_S, trust_env=False
        )
    return _clients[loop]


async def close() -> None:
    """Call on application shutdown, with museum_llm.close()."""
    client = _clients.pop(asyncio.get_running_loop(), None)
    if client:
        await client.aclose()


def search_filters(year: int | None, filters: dict | None = None) -> dict | None:
    """The caller's metadata filters (languages, topics, year_from, year_to,
    max_year_end), never allowing anything after the character's year."""
    merged = dict(filters or {})
    if year:
        merged["max_year_end"] = min(year, merged.get("max_year_end") or year)
    return merged or None


async def retrieve(
    npc_id: str,
    question: str,
    client: httpx.AsyncClient | None = None,
    filters: dict | None = None,
) -> tuple[list[dict], str]:
    """(results, status). A search that fails gives ([], "unavailable"): the character
    can still talk, and the caller can see that it had no passages."""
    try:
        client = client or _shared_client()
        body = {"npc_id": npc_id, "question": question}
        if filters:
            body["filters"] = filters
        reply = await client.post("/retrieve", json=body)
        reply.raise_for_status()
        data = reply.json()
        return data["results"], data["retrieval_status"]
    except (httpx.HTTPError, ValueError, KeyError) as error:
        logger.warning("retrieval failed for %s: %s", npc_id, type(error).__name__)
        return [], "unavailable"


async def ask(
    npc_id: str,
    question: str,
    history: Sequence[dict] = (),
    *,
    llm: MuseumLLM | None = None,
    client: httpx.AsyncClient | None = None,
    filters: dict | None = None,
    **options,
) -> Answer:
    """Raises UnknownNPCError, ValueError (bad input) or LLMError (no model could answer)."""
    llm = llm or museum_llm.get_llm()
    npc = llm.npcs.get(npc_id)  # reject an unknown id before searching
    chunks, status = await retrieve(
        npc_id, search_query(question, history), client,
        search_filters(npc.period_end, filters),
    )
    response = await llm.generate(
        question,
        [to_passage(item) for item in chunks],
        npc_id=npc_id,
        history=history,
        **options,
    )
    return Answer(response, chunks, status)
