"""Local inference through an Ollama server (POST /api/chat, NDJSON stream)."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator, Sequence

import httpx

from ..config import Settings
from ..errors import ProviderError, ProviderTimeout, ProviderUnavailable
from ..types import GenerationParams, Message
from .base import LLMProvider, ProviderChunk


class OllamaProvider(LLMProvider):
    name = "ollama"

    def __init__(
        self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None
    ) -> None:
        self.settings = settings
        self.model = settings.local_model
        self.timeout_s = settings.local_timeout_s
        self._client = httpx.AsyncClient(
            base_url=settings.ollama_url.rstrip("/"),
            timeout=httpx.Timeout(settings.local_timeout_s, connect=settings.connect_timeout_s),
            # Ignore HTTP(S)_PROXY: local traffic must never leave through a proxy.
            trust_env=False,
            transport=transport,
        )

    def _options(self) -> dict:
        s = self.settings
        options: dict = {"num_ctx": s.num_ctx}
        if s.num_thread is not None:
            options["num_thread"] = s.num_thread
        if s.num_gpu is not None:
            options["num_gpu"] = s.num_gpu
        return options

    def _payload(self, messages: Sequence[Message], params: GenerationParams) -> dict:
        options = self._options()
        options.update(
            temperature=params.temperature,
            top_p=params.top_p,
            num_predict=params.max_output_tokens,
        )
        if params.seed is not None:
            options["seed"] = params.seed
        if params.top_k is not None:
            options["top_k"] = params.top_k
        if params.repeat_penalty is not None:
            options["repeat_penalty"] = params.repeat_penalty
        if params.stop:
            options["stop"] = list(params.stop)
        return {
            "model": self.model,
            "messages": [m.to_dict() for m in messages],
            "stream": True,
            # Reasoning tokens cost latency and are never shown to museum visitors.
            "think": False,
            "keep_alive": self.settings.keep_alive,
            "options": options,
        }

    async def stream(
        self, messages: Sequence[Message], params: GenerationParams
    ) -> AsyncIterator[ProviderChunk]:
        finished = False
        try:
            async with self._client.stream(
                "POST", "/api/chat", json=self._payload(messages, params)
            ) as response:
                if response.status_code != 200:
                    body = (await response.aread()).decode(errors="replace")[:300]
                    raise self._http_error(response.status_code, body)
                async for line in response.aiter_lines():
                    if not line.strip():
                        continue
                    data = json.loads(line)
                    if data.get("error"):
                        raise ProviderError(f"Ollama: {data['error']}")
                    delta = data.get("message", {}).get("content", "")
                    if not data.get("done"):
                        if delta:
                            yield ProviderChunk(delta=delta)
                        continue
                    finished = True
                    yield ProviderChunk(
                        delta=delta,
                        done=True,
                        finish_reason=data.get("done_reason"),
                        input_tokens=data.get("prompt_eval_count"),
                        cached_input_tokens=data.get("prompt_eval_cached_count"),
                        output_tokens=data.get("eval_count"),
                        generation_ms=_ns_to_ms(data.get("eval_duration")),
                        load_ms=_ns_to_ms(data.get("load_duration")),
                    )
        except httpx.ConnectError as exc:
            raise ProviderUnavailable(
                f"cannot reach Ollama at {self.settings.ollama_url}"
            ) from exc
        except httpx.TimeoutException as exc:
            raise ProviderTimeout("Ollama did not answer in time") from exc
        except httpx.HTTPError as exc:
            raise ProviderError(f"Ollama request failed: {exc}") from exc
        except json.JSONDecodeError as exc:
            raise ProviderError("Ollama sent an unreadable response") from exc
        if not finished:
            raise ProviderError("Ollama stream ended before completion")

    def _http_error(self, status: int, body: str) -> ProviderError:
        if status == 404:
            return ProviderError(
                f"model {self.model!r} is not available locally; run `ollama pull {self.model}`"
            )
        kind = ProviderUnavailable if status >= 500 else ProviderError
        return kind(f"Ollama returned HTTP {status}: {body}")

    async def health(self) -> bool:
        """True if the server is up and the configured model has been pulled."""
        try:
            response = await self._client.get("/api/tags", timeout=self.settings.connect_timeout_s)
            response.raise_for_status()
            names = {m.get("name") for m in response.json().get("models", [])}
        except (httpx.HTTPError, ValueError):
            return False
        wanted = self.model if ":" in self.model else f"{self.model}:latest"
        return wanted in names

    async def warmup(self) -> None:
        """Load the model into memory. An empty message list generates nothing."""
        try:
            response = await self._client.post(
                "/api/chat",
                json={
                    "model": self.model,
                    "messages": [],
                    "stream": False,
                    "keep_alive": self.settings.keep_alive,
                    # Must match generation options, or Ollama reloads on first use.
                    "options": self._options(),
                },
            )
        except httpx.ConnectError as exc:
            raise ProviderUnavailable(
                f"cannot reach Ollama at {self.settings.ollama_url}"
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(f"Ollama warm-up failed: {exc}") from exc
        if response.status_code != 200:
            raise self._http_error(response.status_code, response.text[:300])

    async def unload(self) -> None:
        """Free the model's memory now instead of waiting for keep_alive."""
        try:
            await self._client.post(
                "/api/chat", json={"model": self.model, "messages": [], "keep_alive": 0}
            )
        except httpx.HTTPError:
            pass

    async def aclose(self) -> None:
        await self._client.aclose()


def _ns_to_ms(value: int | None) -> float | None:
    return value / 1e6 if value is not None else None
