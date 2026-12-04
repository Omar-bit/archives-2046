"""Offline-first routing between the local and cloud providers.

local   only the local provider; the cloud provider is never created or called
cloud   only the cloud provider; failures are raised
hybrid  cloud first, local on any cloud failure

There are no connectivity probes. After a cloud failure the router goes straight to
the local provider until the cooldown has passed.

The last provider of the chain is retried once after a dropped connection or an empty
answer, and only if nothing was shown. Timeouts and a busy model are not retried:
that would double the wait.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import aclosing

from .errors import (
    AllProvidersFailed,
    ProviderBusy,
    ProviderEmptyAnswer,
    ProviderError,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
)
from .providers.base import Collector, LLMProvider, ProviderResult
from .types import GenerationParams, Message

logger = logging.getLogger(__name__)


class Router:
    def __init__(
        self,
        mode: str,
        local: LLMProvider | None,
        cloud: LLMProvider | None,
        cooldown_s: float = 60.0,
        max_local_concurrency: int = 1,
        clock: Callable[[], float] = time.monotonic,
        queue_timeout_s: float = 30.0,
        retries: int = 1,
    ) -> None:
        self.queue_timeout_s = queue_timeout_s
        self.retries = retries
        self.mode = mode
        self.local = local
        self.cloud = cloud
        self.cooldown_s = cooldown_s
        self._clock = clock
        self._cloud_blocked_until = 0.0
        self._cloud_block_reason: str | None = None
        # Parallel generations multiply memory use and slow each other down on CPU.
        self._local_slots = asyncio.Semaphore(max_local_concurrency)

    def candidates(self) -> tuple[list[LLMProvider], str | None]:
        """Providers to try, in order, and why the cloud is being skipped (if it is)."""
        if self.mode == "local":
            return [self.local], None
        if self.mode == "cloud":
            return [self.cloud], None
        if self.cloud is None:
            return [self.local], "no cloud API key configured"
        if self._clock() < self._cloud_blocked_until:
            return [self.local], f"cloud cooling down after: {self._cloud_block_reason}"
        return [self.cloud, self.local], None

    def _record_cloud_failure(self, error: ProviderError) -> None:
        delay = self.cooldown_s
        if isinstance(error, ProviderRateLimited) and error.retry_after:
            delay = error.retry_after
        self._cloud_blocked_until = self._clock() + delay
        self._cloud_block_reason = str(error)
        logger.warning("cloud provider failed: %s", error)

    async def _acquire_local(self) -> None:
        try:
            async with asyncio.timeout(self.queue_timeout_s):
                await self._local_slots.acquire()
        except TimeoutError as exc:
            raise ProviderBusy(
                f"local model busy: waited {self.queue_timeout_s:g}s in the queue"
            ) from exc

    def _failed(
        self, errors: dict[str, ProviderError], provider: LLMProvider, error: ProviderError
    ) -> None:
        errors[provider.name] = error
        if provider is self.cloud:
            self._record_cloud_failure(error)

    async def generate(
        self, messages: Sequence[Message], params: GenerationParams
    ) -> tuple[ProviderResult, LLMProvider, str | None]:
        providers, fallback_reason = self.candidates()
        errors: dict[str, ProviderError] = {}
        for position, provider in enumerate(providers):
            last = position == len(providers) - 1
            for _ in range(1 + (self.retries if last else 0)):
                try:
                    result = await self._attempt(provider, messages, params)
                    return result, provider, fallback_reason
                except ProviderError as error:
                    self._failed(errors, provider, error)
                    if provider is self.cloud:
                        fallback_reason = str(error)
                    if not _transient(error):
                        break
        raise AllProvidersFailed(errors)

    async def _attempt(
        self, provider: LLMProvider, messages: Sequence[Message], params: GenerationParams
    ) -> ProviderResult:
        if provider is self.local:
            await self._acquire_local()
            try:
                result = await provider.generate(messages, params)
            finally:
                self._local_slots.release()
        else:
            result = await provider.generate(messages, params)
        if not result.text:
            raise ProviderEmptyAnswer(f"{provider.name} returned an empty answer")
        return result

    async def stream(
        self, messages: Sequence[Message], params: GenerationParams
    ) -> AsyncIterator[tuple[str, ProviderResult | None, LLMProvider, str | None]]:
        """Yield (delta, None, ...) items, then ("", result, ...).

        Falling back or retrying is only possible before the first token: once text
        has been shown to the visitor, a later failure is raised.
        """
        providers, fallback_reason = self.candidates()
        errors: dict[str, ProviderError] = {}
        for position, provider in enumerate(providers):
            last = position == len(providers) - 1
            for _ in range(1 + (self.retries if last else 0)):
                emitted = False
                held = False
                try:
                    if provider is self.local:
                        await self._acquire_local()
                        held = True
                    collector = Collector()  # started after the wait: TTFT excludes it
                    deadline = time.monotonic() + provider.timeout_s
                    # aclosing: if the visitor leaves, the connection closes right away
                    # and the model stops generating.
                    async with aclosing(provider.stream(messages, params)) as chunks:
                        async for chunk in chunks:
                            collector.add(chunk)
                            if chunk.delta:
                                emitted = True
                                yield chunk.delta, None, provider, fallback_reason
                            if time.monotonic() > deadline:
                                raise ProviderTimeout(
                                    f"{provider.name} exceeded {provider.timeout_s:g}s"
                                )
                    if not emitted:
                        raise ProviderEmptyAnswer(
                            f"{provider.name} returned an empty answer"
                        )
                    yield "", collector.result(), provider, fallback_reason
                    return
                except ProviderError as error:
                    self._failed(errors, provider, error)
                    if provider is self.cloud:
                        fallback_reason = str(error)
                    if emitted:
                        raise
                    if not _transient(error):
                        break
                finally:
                    if held:
                        self._local_slots.release()
        raise AllProvidersFailed(errors)

    async def aclose(self) -> None:
        for provider in (self.local, self.cloud):
            if provider is not None:
                await provider.aclose()


def _transient(error: ProviderError) -> bool:
    """Worth one more try at once."""
    if isinstance(error, (ProviderBusy, ProviderRateLimited)):
        return False
    return isinstance(error, (ProviderUnavailable, ProviderEmptyAnswer))
