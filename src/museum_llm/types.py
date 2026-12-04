"""Data passed into and out of the module."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass(frozen=True)
class NPCProfile:
    """A museum character. `period_end` is the last year the character knows about."""

    name: str
    role: str = ""
    personality: str = ""
    speaking_style: str = ""
    period_start: int | None = None
    period_end: int | None = None
    id: str = ""
    version: str = ""
    background: str = ""
    tone: str = ""
    instructions: tuple[str, ...] = ()
    knowledge_boundaries: str = ""
    unknown_reply: str = ""
    reminder: str = ""  # repeated at the very end of the prompt, which small models heed

    @classmethod
    def coerce(cls, value: NPCProfile | Mapping[str, Any]) -> NPCProfile:
        if isinstance(value, cls):
            return value
        if isinstance(value, Mapping):
            known = {k: v for k, v in value.items() if k in cls.__dataclass_fields__}
            if not known.get("name"):
                raise ValueError("npc profile needs a 'name'")
            return cls(**known)
        raise TypeError(f"npc must be an NPCProfile or a mapping, got {type(value).__name__}")


@dataclass(frozen=True)
class GameRules:
    """What applies to every character of one folder (its _game.json)."""

    languages: tuple[str, ...] = ()  # answer languages allowed; empty means any
    rules: tuple[str, ...] = ()
    max_reply_chars: int | None = None
    max_sentences: int | None = None
    max_output_tokens: int | None = None
    # Call the model even with no passage, so greetings and small talk work.
    answer_without_context: bool = False


@dataclass(frozen=True)
class Document:
    """One retrieved passage."""

    text: str
    source: str = ""
    year: int | None = None
    score: float | None = None

    @classmethod
    def coerce(cls, value: Any) -> Document:
        """Accept a string, a mapping, or a LangChain-like object.

        Mappings may use `text`, `content` or `page_content`, with `source` (or
        `source_id`, `chunk_id`, `id`), `year` and `score` either at the top level or
        under `metadata`.
        """
        if isinstance(value, cls):
            return value
        if isinstance(value, str):
            return cls(text=value)
        if isinstance(value, Mapping):
            data = dict(value)
        elif hasattr(value, "page_content"):
            data = {"text": value.page_content, "metadata": getattr(value, "metadata", {})}
        else:
            raise TypeError(f"unsupported context item: {type(value).__name__}")

        meta = data.get("metadata") or {}

        def pick(key: str) -> Any:
            return data[key] if data.get(key) is not None else meta.get(key)

        text = data.get("text") or data.get("content") or data.get("page_content") or ""
        year = pick("year")
        score = pick("score")
        return cls(
            text=str(text),
            source=str(
                pick("source") or pick("source_id") or pick("chunk_id") or pick("id") or ""
            ),
            year=int(year) if str(year).isdigit() else None,
            score=float(score) if score is not None else None,
        )


@dataclass(frozen=True)
class Message:
    role: str  # "system" | "user" | "assistant"
    content: str

    def to_dict(self) -> dict[str, str]:
        return {"role": self.role, "content": self.content}


@dataclass(frozen=True)
class GenerationParams:
    temperature: float = 0.2
    top_p: float = 0.9
    max_output_tokens: int = 300
    seed: int | None = None
    stop: tuple[str, ...] = ()
    # Local models only; None keeps the model's own default. Cloud APIs ignore them.
    top_k: int | None = None
    repeat_penalty: float | None = None


@dataclass
class Metrics:
    total_ms: float = 0.0
    ttft_ms: float | None = None
    load_ms: float | None = None
    input_tokens: int | None = None
    cached_input_tokens: int | None = None
    output_tokens: int | None = None
    tokens_per_second: float | None = None
    network_bytes_sent: int = 0  # bytes sent to the cloud (request bodies only)
    network_bytes_received: int = 0


@dataclass
class LLMResponse:
    text: str
    model: str | None
    provider: str | None  # "ollama", "groq", or None when no model was called
    mode: str
    language: str
    status: str = "ok"  # "ok" | "insufficient_context" | "unverified"
    cached: bool = False
    finish_reason: str | None = None  # "length" means the answer was cut off
    fallback_reason: str | None = None
    sources: list[str] = field(default_factory=list)
    metrics: Metrics = field(default_factory=Metrics)
    npc_id: str = ""
    npc_version: str = ""
    # Figures in the answer that appear in none of the inputs: possibly invented.
    unverified_numbers: list[str] = field(default_factory=list)

    @property
    def execution(self) -> str:
        """Where the answer came from: "local", "cloud" or "none"."""
        return {"ollama": "local", "groq": "cloud"}.get(self.provider or "", "none")

    def to_dict(self) -> dict[str, Any]:
        return {**asdict(self), "execution": self.execution}


@dataclass
class StreamChunk:
    """A piece of text, or (last item) the complete response."""

    delta: str = ""
    response: LLMResponse | None = None
