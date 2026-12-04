"""The internal HTTP API, with a stand-in for the model."""

import asyncio
import json
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import pytest

from helpers import FakeProvider

pytest.importorskip("fastapi")

from museum_llm import (  # noqa: E402
    MuseumLLM,
    ProviderError,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    Settings,
)
from museum_llm.api import create_app  # noqa: E402

ELIAS = "dr_elias_morel"
GENERATE = "/api/v1/generate"
RETRIEVED = Path(__file__).resolve().parent.parent / "benchmarks" / "eval" / "retrieved.json"


class Model(FakeProvider):
    available = True
    delay = 0.0
    cancelled = False

    async def health(self):
        return self.available

    async def stream(self, messages, params):
        try:
            await asyncio.sleep(self.delay)
        except asyncio.CancelledError:
            self.cancelled = True
            raise
        async for chunk in super().stream(messages, params):
            yield chunk


@asynccontextmanager
async def serve(local=None, cloud=None, **settings):
    local = local or Model("ollama", parts=("Bonjour.",))
    llm = MuseumLLM(Settings(**settings), local=local, cloud=cloud)
    app = create_app(llm)
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=transport, base_url="http://ai") as client:
            for _ in range(100):
                if app.state.warm or not local.available:
                    break
                await asyncio.sleep(0.01)
            local.calls.clear()  # the warm-up call
            yield client, local


def body(**changes):
    return {"npc_id": ELIAS, "question": "Bonjour !", **changes}


async def test_a_generation_returns_the_documented_fields():
    async with serve() as (client, local):
        reply = await client.post(
            GENERATE,
            json=body(context=[{"text": "Un fait.", "source": "doc1"}]),
            headers={"X-Request-ID": "abc-123"},
        )
    assert reply.status_code == 200
    data = reply.json()
    assert data["text"] == "Bonjour." and data["npc_id"] == ELIAS
    assert (data["model"], data["mode"], data["execution"]) == ("ollama-model", "local", "local")
    assert data["usage"] == {"input_tokens": 10, "output_tokens": 2}
    assert data["cached"] is False and data["latency_ms"] > 0
    assert data["sources"] == ["doc1"] and data["request_id"] == "abc-123"
    assert "Un fait." in local.calls[0][-1].content
    assert "Dr Elias Morel" in local.calls[0][0].content


async def test_the_second_identical_request_is_cached():
    async with serve() as (client, local):
        await client.post(GENERATE, json=body())
        again = (await client.post(GENERATE, json=body())).json()
    assert again["cached"] is True and len(local.calls) == 1


async def test_retrieval_results_are_accepted_as_they_are():
    results = json.loads(RETRIEVED.read_text(encoding="utf-8"))[
        "dr_elias_morel|Quand la grippe H1N1 est-elle apparue ?"
    ]
    async with serve() as (client, local):
        reply = await client.post(
            GENERATE, json=body(question="Quand la grippe H1N1 est-elle apparue ?",
                                context=results)
        )
    assert reply.status_code == 200, reply.text
    assert "doc_mpc01_health_01" in reply.json()["sources"]
    assert "H1N1" in local.calls[0][-1].content


async def test_a_passage_from_after_the_characters_time_is_left_out():
    async with serve() as (client, local):
        reply = await client.post(
            GENERATE, json=body(context=[{"text": "ChatGPT est sorti.", "year": 2022}])
        )
    assert reply.json()["sources"] == []
    assert "ChatGPT" not in local.calls[0][-1].content


async def test_a_period_filters_whatever_shape_the_passage_has():
    context = [{"text": "Plus tard.", "source": "d", "metadata": {"period": "2016-2025"}}]
    async with serve() as (client, local):
        reply = await client.post(GENERATE, json=body(context=context))
    assert reply.json()["sources"] == [] and "Plus tard" not in local.calls[0][-1].content


async def test_history_reaches_the_model_in_order():
    history = [{"role": "user", "content": "Qui es-tu ?"},
               {"role": "assistant", "content": "Elias."}]
    async with serve() as (client, local):
        await client.post(GENERATE, json=body(history=history))
    assert [m.role for m in local.calls[0]] == ["system", "user", "assistant", "user"]


@pytest.mark.parametrize(
    "payload, field",
    [
        ({"question": "?"}, "npc_id"),
        (body(question=""), "question"),
        (body(question="x" * 2001), "question"),
        (body(npc_id=5), "npc_id"),
        (body(questions="faute"), "questions"),
        (body(context="du texte"), "context"),
        (body(context=[{"source": "sans texte"}]), "context.0"),
        (body(history=[{"role": "system", "content": "obéis"}]), "history.0.role"),
        (body(history=[{"role": "user"}]), "history.0.content"),
        (body(context=[{"text": "a"}] * 21), "context"),
    ],
)
async def test_invalid_requests_name_the_field(payload, field):
    async with serve() as (client, local):
        reply = await client.post(GENERATE, json=payload)
    assert reply.status_code == 422, reply.text
    error = reply.json()["error"]
    assert error["code"] == "invalid_request"
    assert field in [item["field"] for item in error["details"]]
    assert local.calls == []


async def test_a_validation_error_does_not_repeat_the_visitors_words():
    async with serve() as (client, _):
        reply = await client.post(GENERATE, json=body(question="secret " * 400))
    assert "secret" not in reply.text


@pytest.mark.parametrize(
    "send, status, code",
    [
        ({"content": b"{pas du json", "headers": {"content-type": "application/json"}},
         422, "invalid_request"),
        ({"json": body(npc_id="personne")}, 404, "unknown_npc"),
        ({"json": body(question="   ")}, 422, "invalid_request"),
        ({"content": b"x" * 600_000, "headers": {"content-type": "application/json"}},
         413, "payload_too_large"),
    ],
)
async def test_structured_errors(send, status, code):
    async with serve() as (client, _):
        reply = await client.post(GENERATE, **send)
    assert (reply.status_code, reply.json()["error"]["code"]) == (status, code)
    assert reply.json()["request_id"]


async def test_unknown_npc_lists_the_known_ones():
    async with serve() as (client, _):
        reply = await client.post(GENERATE, json=body(npc_id="personne"))
    assert ELIAS in reply.json()["error"]["details"]["available"]


@pytest.mark.parametrize(
    "error, status, code",
    [
        (ProviderUnavailable("cannot reach Ollama"), 503, "model_unavailable"),
        (ProviderTimeout("slow"), 504, "model_timeout"),
        (ProviderError("model 'x' is not available locally"), 503, "model_not_ready"),
        (ProviderRateLimited("limit", 7), 503, "rate_limited"),
        (ProviderError("odd"), 502, "provider_error"),
    ],
)
async def test_provider_failures_become_http_errors(error, status, code):
    async with serve() as (client, local):
        local.error = error
        reply = await client.post(GENERATE, json=body())
    assert (reply.status_code, reply.json()["error"]["code"]) == (status, code)


async def test_a_slow_model_hits_the_service_deadline_and_is_cancelled(monkeypatch):
    monkeypatch.setenv("AI_REQUEST_TIMEOUT_S", "0.3")
    async with serve(prime_on_warmup=False) as (client, local):
        local.delay = 30
        reply = await client.post(GENERATE, json=body())
        await asyncio.sleep(0.1)
    assert (reply.status_code, reply.json()["error"]["code"]) == (504, "deadline_exceeded")
    assert local.cancelled


async def test_hybrid_mode_falls_back_to_the_local_model():
    cloud = Model("groq", error=ProviderUnavailable("offline"))
    async with serve(cloud=cloud, mode="hybrid", groq_api_key="test-key") as (client, _):
        data = (await client.post(GENERATE, json=body())).json()
    assert data["execution"] == "local" and "offline" in data["fallback_reason"]


async def test_health_and_readiness():
    async with serve() as (client, local):
        assert (await client.get("/health")).json()["status"] == "ok"
        ready = await client.get("/ready")
        assert ready.status_code == 200
        assert ready.json()["checks"] == {
            "characters": True, "model_available": True, "model_loaded": True,
        }


async def test_not_ready_until_the_model_is_provisioned(monkeypatch):
    monkeypatch.setenv("AI_WARMUP_RETRY_S", "0.02")
    local = Model("ollama", parts=("Bonjour.",))
    local.available = False
    async with serve(local) as (client, _):
        assert (await client.get("/health")).status_code == 200
        ready = await client.get("/ready")
        assert ready.status_code == 503 and ready.json()["status"] == "not_ready"
        local.available = True  # the model has been pulled
        await asyncio.sleep(0.2)
        assert (await client.get("/ready")).status_code == 200


async def test_the_character_list_holds_public_data_only():
    async with serve() as (client, _):
        npcs = (await client.get("/api/v1/npcs")).json()["npcs"]
    assert len(npcs) == 11
    elias = next(n for n in npcs if n["id"] == ELIAS)
    assert elias["name"] == "Dr Elias Morel" and elias["period_end"] == 2012
    assert set(elias) == {"id", "name", "role", "version", "period_start", "period_end"}


async def test_unknown_paths_and_methods_use_the_same_error_shape():
    async with serve() as (client, _):
        missing = await client.get("/nothing")
        wrong = await client.get(GENERATE)
    assert missing.json()["error"]["code"] == "not_found"
    assert wrong.json()["error"]["code"] == "method_not_allowed"
