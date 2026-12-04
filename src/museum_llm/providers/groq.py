"""Cloud inference through Groq's OpenAI-compatible endpoint (server-sent events)."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator, Sequence

import httpx

from ..config import Settings
from ..errors import (
    ConfigurationError,
    ProviderError,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
)
from ..types import GenerationParams, Message
from .base import LLMProvider, ProviderChunk


class GroqProvider(LLMProvider):
    name = "groq"

    def __init__(
        self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None
    ) -> None:
        if not settings.groq_api_key:
            raise ConfigurationError("GroqProvider requires GROQ_API_KEY")
        self.settings = settings
        self.model = settings.groq_model
        self.timeout_s = settings.cloud_timeout_s
        self._client = httpx.AsyncClient(
            base_url=settings.groq_base_url.rstrip("/"),
            headers={"Authorization": f"Bearer {settings.groq_api_key}"},
            timeout=httpx.Timeout(settings.cloud_timeout_s, connect=settings.connect_timeout_s),
            transport=transport,
        )

    def _payload(self, messages: Sequence[Message], params: GenerationParams) -> dict:
        payload: dict = {
            "model": self.model,
            "messages": [m.to_dict() for m in messages],
            "stream": True,
            "temperature": params.temperature,
            "top_p": params.top_p,
            "max_completion_tokens": params.max_output_tokens,
        }
        if self.model.startswith("openai/gpt-oss"):
            # Reasoning tokens count against the output limit, so leave room for them.
            payload["reasoning_effort"] = self.settings.groq_reasoning_effort
            payload["include_reasoning"] = False
            payload["max_completion_tokens"] = params.max_output_tokens + 512
        elif self.model.startswith("qwen/"):
            payload["reasoning_effort"] = "none"
        if params.seed is not None:
            payload["seed"] = params.seed
        if params.stop:
            payload["stop"] = list(params.stop)
        return payload

    async def stream(
        self, messages: Sequence[Message], params: GenerationParams
    ) -> AsyncIterator[ProviderChunk]:
        body = json.dumps(self._payload(messages, params)).encode()
        received = 0
        usage: dict = {}
        finish_reason: str | None = None
        done = False
        try:
            async with self._client.stream(
                "POST",
                "/chat/completions",
                content=body,
                headers={"Content-Type": "application/json"},
            ) as response:
                if response.status_code != 200:
                    await response.aread()
                    raise _http_error(response)
                async for line in response.aiter_lines():
                    received += len(line.encode()) + 1
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        done = True
                        break
                    event = json.loads(data)
                    if event.get("error"):
                        raise ProviderError(f"Groq: {str(event['error'])[:300]}")
                    usage = (
                        event.get("usage") or (event.get("x_groq") or {}).get("usage") or usage
                    )
                    for choice in event.get("choices", []):
                        finish_reason = choice.get("finish_reason") or finish_reason
                        delta = (choice.get("delta") or {}).get("content")
                        if delta:
                            yield ProviderChunk(delta=delta)
        except httpx.ConnectTimeout as exc:
            raise ProviderUnavailable("cannot reach Groq (connect timeout)") from exc
        except httpx.ConnectError as exc:
            raise ProviderUnavailable("cannot reach Groq") from exc
        except httpx.TimeoutException as exc:
            raise ProviderTimeout("Groq did not answer in time") from exc
        except httpx.HTTPError as exc:
            raise ProviderError(f"Groq request failed: {type(exc).__name__}") from exc
        except json.JSONDecodeError as exc:
            raise ProviderError("Groq sent an unreadable response") from exc
        if not done and finish_reason is None:
            raise ProviderError("Groq stream ended before completion")
        completion_time = usage.get("completion_time")
        yield ProviderChunk(
            done=True,
            finish_reason=finish_reason,
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
            generation_ms=completion_time * 1000 if completion_time else None,
            bytes_sent=len(body),
            bytes_received=received,
        )

    async def health(self) -> bool:
        try:
            response = await self._client.get("/models", timeout=self.settings.connect_timeout_s)
            return response.status_code == 200
        except httpx.HTTPError:
            return False

    async def aclose(self) -> None:
        await self._client.aclose()


def _http_error(response: httpx.Response) -> ProviderError:
    status = response.status_code
    try:
        message = response.json()["error"]["message"][:300]
    except (ValueError, KeyError, TypeError):
        message = response.reason_phrase
    if status == 429:
        try:
            retry_after = float(response.headers.get("retry-after", ""))
        except ValueError:
            retry_after = None
        return ProviderRateLimited(f"Groq rate limit: {message}", retry_after)
    if status in (498, 500, 502, 503, 504):
        return ProviderUnavailable(f"Groq unavailable (HTTP {status}): {message}")
    return ProviderError(f"Groq returned HTTP {status}: {message}")
