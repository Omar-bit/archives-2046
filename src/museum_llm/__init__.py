"""Offline-first LLM generation layer for the interactive museum.

    from museum_llm import generate_response
    response = await generate_response(
        npc_id="dr_elias_morel", question=..., context=..., history=...
    )

Configuration comes from environment variables (see .env.example).
"""

from __future__ import annotations

__version__ = "0.1.0"

from collections.abc import AsyncIterator

from .config import Settings
from .errors import (
    AllProvidersFailed,
    ConfigurationError,
    LLMError,
    ProviderBusy,
    ProviderEmptyAnswer,
    ProviderError,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    UnknownNPCError,
)
from .registry import NPCRegistry
from .service import MuseumLLM
from .types import (
    Document,
    GameRules,
    GenerationParams,
    LLMResponse,
    Message,
    Metrics,
    NPCProfile,
    StreamChunk,
)

_default: MuseumLLM | None = None


def get_llm() -> MuseumLLM:
    """The shared instance used by the module-level functions."""
    global _default
    if _default is None:
        _default = MuseumLLM()
    return _default


async def generate_response(
    question: str,
    context=(),
    npc=None,
    history=(),
    language: str = "fr",
    *,
    npc_id: str | None = None,
    **options,
) -> LLMResponse:
    """Answer as one NPC. Give `npc_id` (from the NPC files) or an `npc` profile."""
    return await get_llm().generate(
        question, context, npc, history, language, npc_id=npc_id, **options
    )


def stream_response(
    question: str,
    context=(),
    npc=None,
    history=(),
    language: str = "fr",
    *,
    npc_id: str | None = None,
    **options,
) -> AsyncIterator[StreamChunk]:
    return get_llm().stream(question, context, npc, history, language, npc_id=npc_id, **options)


async def close() -> None:
    """Call on application shutdown."""
    global _default
    if _default is not None:
        await _default.aclose()
        _default = None


__all__ = [
    "AllProvidersFailed",
    "ConfigurationError",
    "Document",
    "GameRules",
    "GenerationParams",
    "LLMError",
    "LLMResponse",
    "Message",
    "Metrics",
    "MuseumLLM",
    "NPCProfile",
    "NPCRegistry",
    "ProviderBusy",
    "ProviderEmptyAnswer",
    "ProviderError",
    "ProviderRateLimited",
    "ProviderTimeout",
    "ProviderUnavailable",
    "Settings",
    "StreamChunk",
    "UnknownNPCError",
    "close",
    "generate_response",
    "get_llm",
    "stream_response",
]
