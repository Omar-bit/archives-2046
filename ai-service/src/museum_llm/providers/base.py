"""Common asynchronous provider interface.

A provider implements `stream`. `generate` is built on top of it, so streaming and
non-streaming calls share one code path and both report time to first token.
"""

from __future__ import annotations

import asyncio
import time
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator, Sequence
from contextlib import aclosing
from dataclasses import dataclass

from ..errors import ProviderTimeout
from ..types import GenerationParams, Message, Metrics


@dataclass
class ProviderChunk:
    """A text delta. The final chunk has `done=True` and carries the counters."""

    delta: str = ""
    done: bool = False
    finish_reason: str | None = None
    input_tokens: int | None = None
    cached_input_tokens: int | None = None
    output_tokens: int | None = None
    generation_ms: float | None = None
    load_ms: float | None = None
    bytes_sent: int = 0
    bytes_received: int = 0


@dataclass
class ProviderResult:
    text: str
    finish_reason: str | None
    metrics: Metrics


class LLMProvider(ABC):
    name: str
    model: str
    timeout_s: float

    @abstractmethod
    def stream(
        self, messages: Sequence[Message], params: GenerationParams
    ) -> AsyncIterator[ProviderChunk]:
        """Yield text deltas, then one final chunk with `done=True`."""

    @abstractmethod
    async def health(self) -> bool:
        """True if the provider looks usable right now."""

    async def warmup(self) -> None:
        """Load whatever can be loaded ahead of the first request."""

    async def aclose(self) -> None:
        """Release network resources."""

    async def generate(
        self, messages: Sequence[Message], params: GenerationParams
    ) -> ProviderResult:
        collector = Collector()
        try:
            async with asyncio.timeout(self.timeout_s):
                async with aclosing(self.stream(messages, params)) as chunks:
                    async for chunk in chunks:
                        collector.add(chunk)
        except TimeoutError as exc:
            raise ProviderTimeout(f"{self.name} exceeded {self.timeout_s:g}s") from exc
        return collector.result()


class Collector:
    """Accumulates chunks and timings into a ProviderResult."""

    def __init__(self) -> None:
        self.started = time.perf_counter()
        self.parts: list[str] = []
        self.metrics = Metrics()
        self.finish_reason: str | None = None

    def add(self, chunk: ProviderChunk) -> None:
        m = self.metrics
        if chunk.delta:
            if m.ttft_ms is None:
                m.ttft_ms = (time.perf_counter() - self.started) * 1000
            self.parts.append(chunk.delta)
        if chunk.done:
            self.finish_reason = chunk.finish_reason
            m.input_tokens = chunk.input_tokens
            m.cached_input_tokens = chunk.cached_input_tokens
            m.output_tokens = chunk.output_tokens
            m.load_ms = chunk.load_ms
            m.network_bytes_sent = chunk.bytes_sent
            m.network_bytes_received = chunk.bytes_received
            if chunk.output_tokens and chunk.generation_ms:
                m.tokens_per_second = chunk.output_tokens / (chunk.generation_ms / 1000)

    def result(self) -> ProviderResult:
        self.metrics.total_ms = (time.perf_counter() - self.started) * 1000
        return ProviderResult("".join(self.parts).strip(), self.finish_reason, self.metrics)
