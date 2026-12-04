"""Provider protocol handling against mocked HTTP."""

import json

import httpx
import pytest

from museum_llm import (
    GenerationParams,
    Message,
    ProviderError,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    Settings,
)
from museum_llm.providers import GroqProvider, OllamaProvider

MESSAGES = [Message("user", "hello")]
PARAMS = GenerationParams(max_output_tokens=50, seed=1)


def transport(handler):
    return httpx.MockTransport(handler)


def ollama_lines(*parts, done=True):
    lines = [{"message": {"content": p}, "done": False} for p in parts]
    if done:
        lines.append(
            {
                "message": {"content": ""},
                "done": True,
                "done_reason": "stop",
                "prompt_eval_count": 12,
                "prompt_eval_cached_count": 4,
                "eval_count": 10,
                "eval_duration": 500_000_000,
                "load_duration": 2_000_000,
            }
        )
    return "\n".join(json.dumps(line) for line in lines)


def sse(*events):
    return "".join(f"data: {e if isinstance(e, str) else json.dumps(e)}\n\n" for e in events)


async def test_ollama_parses_stream_and_sends_options():
    seen = {}

    def handler(request):
        seen.update(json.loads(request.content))
        return httpx.Response(200, text=ollama_lines("Hel", "lo"))

    provider = OllamaProvider(Settings(num_gpu=0), transport(handler))
    result = await provider.generate(MESSAGES, PARAMS)
    assert result.text == "Hello"
    assert result.metrics.input_tokens == 12
    assert result.metrics.cached_input_tokens == 4
    assert result.metrics.tokens_per_second == pytest.approx(20)
    assert result.metrics.ttft_ms is not None
    assert result.metrics.network_bytes_sent == 0
    assert seen["think"] is False
    assert seen["options"]["num_predict"] == 50
    assert seen["options"]["num_gpu"] == 0
    assert seen["options"]["seed"] == 1
    await provider.aclose()


async def test_ollama_missing_model_explains_how_to_fix_it():
    provider = OllamaProvider(
        Settings(), transport(lambda r: httpx.Response(404, json={"error": "not found"}))
    )
    with pytest.raises(ProviderError, match="ollama pull"):
        await provider.generate(MESSAGES, PARAMS)


@pytest.mark.parametrize(
    "raised, expected",
    [(httpx.ConnectError, ProviderUnavailable), (httpx.ReadTimeout, ProviderTimeout)],
)
async def test_ollama_network_errors_are_typed(raised, expected):
    def handler(request):
        raise raised("boom", request=request)

    provider = OllamaProvider(Settings(), transport(handler))
    with pytest.raises(expected):
        await provider.generate(MESSAGES, PARAMS)


async def test_ollama_truncated_stream_is_an_error():
    provider = OllamaProvider(
        Settings(),
        transport(lambda r: httpx.Response(200, text=ollama_lines("Hi", done=False))),
    )
    with pytest.raises(ProviderError, match="before completion"):
        await provider.generate(MESSAGES, PARAMS)


async def test_ollama_health_requires_the_model():
    tags = {"models": [{"name": "present:1b"}]}
    handler = transport(lambda r: httpx.Response(200, json=tags))
    assert await OllamaProvider(Settings(local_model="present:1b"), handler).health()
    assert not await OllamaProvider(Settings(local_model="absent:1b"), handler).health()


def groq_settings(**kwargs):
    return Settings(mode="cloud", groq_api_key="test-key", **kwargs)


async def test_groq_parses_stream_usage_and_counts_bytes():
    seen = {}

    def handler(request):
        seen["auth"] = request.headers["authorization"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            text=sse(
                {"choices": [{"delta": {"content": "Bon"}}]},
                {"choices": [{"delta": {"content": "jour"}}]},
                {
                    "choices": [{"delta": {}, "finish_reason": "stop"}],
                    "x_groq": {
                        "usage": {
                            "prompt_tokens": 20,
                            "completion_tokens": 4,
                            "completion_time": 0.01,
                        }
                    },
                },
                "[DONE]",
            ),
        )

    provider = GroqProvider(groq_settings(), transport(handler))
    result = await provider.generate(MESSAGES, PARAMS)
    assert result.text == "Bonjour"
    assert (result.metrics.input_tokens, result.metrics.output_tokens) == (20, 4)
    assert result.metrics.network_bytes_sent > 0
    assert result.metrics.network_bytes_received > 0
    assert seen["auth"] == "Bearer test-key"
    assert seen["body"]["include_reasoning"] is False
    assert seen["body"]["max_completion_tokens"] == 562


@pytest.mark.parametrize(
    "status, expected",
    [(429, ProviderRateLimited), (503, ProviderUnavailable), (401, ProviderError)],
)
async def test_groq_http_errors_are_typed_and_hide_the_key(status, expected):
    def handler(request):
        return httpx.Response(
            status, json={"error": {"message": "nope"}}, headers={"retry-after": "7"}
        )

    provider = GroqProvider(groq_settings(), transport(handler))
    with pytest.raises(expected) as caught:
        await provider.generate(MESSAGES, PARAMS)
    assert "test-key" not in str(caught.value)
    if status == 429:
        assert caught.value.retry_after == 7
