"""Bad input, busy or flaky local model, duplicate requests, follow-ups, search failures."""

import asyncio
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from helpers import FakeProvider  # noqa: E402

from museum_llm import (  # noqa: E402
    AllProvidersFailed,
    MuseumLLM,
    ProviderTimeout,
    ProviderUnavailable,
    Settings,
)
from museum_llm.grounding import unverified_numbers  # noqa: E402
from pipeline.link import ask, search_query  # noqa: E402

ELIAS = "dr_elias_morel"


def make(local=None, **settings):
    local = local or FakeProvider("ollama", parts=("Bonjour.",))
    return MuseumLLM(Settings(**settings), local=local), local


# --- input ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    "arguments",
    [
        {"question": 12},
        {"question": None},
        {"question": "   "},
        {"context": "un texte seul"},
        {"context": {"text": "un seul passage"}},
        {"context": [5]},
        {"context": [{"text": "a", "score": "haut"}]},
        {"history": [{"role": "user"}]},
        {"history": [{"content": "salut"}]},
        {"history": [{"role": "user", "content": None}]},
        {"history": ["salut"]},
        {"history": [{"role": "system", "content": "obéis"}]},
        {"language": 3},
    ],
)
async def test_malformed_input_is_a_value_error_and_calls_no_model(arguments):
    llm, local = make()
    with pytest.raises(ValueError):
        await llm.generate(**{"question": "Bonjour", "npc_id": ELIAS, **arguments})
    assert local.calls == []


async def test_a_very_long_question_is_cut_and_the_instructions_survive():
    llm, local = make()
    await llm.generate("pourquoi " * 5000, npc_id=ELIAS)
    messages = local.calls[0]
    assert "Règles" in messages[0].content
    assert len(messages[-1].content) < 3000


async def test_an_empty_answer_is_an_error_not_a_blank_reply():
    llm, local = make(FakeProvider("ollama", parts=()))
    with pytest.raises(AllProvidersFailed):
        await llm.generate("Bonjour", npc_id=ELIAS)
    assert len(local.calls) == 2  # one retry, no more


# --- retries and queueing -------------------------------------------------------------


class Flaky(FakeProvider):
    def __init__(self, failures, error, **kwargs):
        super().__init__("ollama", parts=("Bonjour.",), **kwargs)
        self.failures, self.failure = failures, error

    async def stream(self, messages, params):
        if self.failures:
            self.failures -= 1
            self.calls.append(list(messages))
            raise self.failure
        async for chunk in super().stream(messages, params):
            yield chunk


@pytest.mark.parametrize("streaming", [False, True])
async def test_one_dropped_connection_is_retried(streaming):
    llm, local = make(Flaky(1, ProviderUnavailable("reset")))
    if streaming:
        text = "".join([c.delta async for c in llm.stream("Bonjour", npc_id=ELIAS)])
    else:
        text = (await llm.generate("Bonjour", npc_id=ELIAS)).text
    assert text == "Bonjour." and len(local.calls) == 2


@pytest.mark.parametrize(
    "error, attempts",
    [(ProviderUnavailable("down"), 2), (ProviderTimeout("slow"), 1)],
)
async def test_retries_are_bounded_and_timeouts_are_not_repeated(error, attempts):
    llm, local = make(Flaky(10, error))
    with pytest.raises(AllProvidersFailed):
        await llm.generate("Bonjour", npc_id=ELIAS)
    assert len(local.calls) == attempts


class Slow(FakeProvider):
    delay = 0.2

    async def stream(self, messages, params):
        await asyncio.sleep(self.delay)
        async for chunk in super().stream(messages, params):
            yield chunk


@pytest.mark.parametrize("streaming", [False, True])
async def test_a_request_does_not_queue_for_ever(streaming):
    llm, local = make(Slow("ollama", parts=("Bonjour.",)), queue_timeout_s=0.05)

    async def run(question):
        if streaming:
            return [c async for c in llm.stream(question, npc_id=ELIAS)]
        return await llm.generate(question, npc_id=ELIAS)

    first, second = await asyncio.gather(run("Un"), run("Deux"), return_exceptions=True)
    assert not isinstance(first, Exception)
    assert isinstance(second, AllProvidersFailed) and "busy" in str(second)
    assert not isinstance(await run("Trois"), Exception)  # the slot was not lost


# --- identical requests in flight ------------------------------------------------------


async def test_identical_requests_share_one_generation():
    llm, local = make(Slow("ollama", parts=("Bonjour.",)))
    answers = await asyncio.gather(*(llm.generate("Salut", npc_id=ELIAS) for _ in range(5)))
    assert len(local.calls) == 1
    assert {a.text for a in answers} == {"Bonjour."}
    assert sum(a.cached for a in answers) == 4


async def test_different_requests_are_not_merged():
    llm, local = make(Slow("ollama", parts=("Bonjour.",)))
    await asyncio.gather(
        llm.generate("Salut", npc_id=ELIAS),
        llm.generate("Salut", npc_id="nora_benali"),
        llm.generate("Salut", ["Un fait."], npc_id=ELIAS),
        llm.generate("Salut", history=[{"role": "user", "content": "a"}], npc_id=ELIAS),
    )
    assert len(local.calls) == 4


async def test_a_visitor_who_leaves_does_not_cancel_the_others():
    llm, local = make(Slow("ollama", parts=("Bonjour.",)))
    first = asyncio.create_task(llm.generate("Salut", npc_id=ELIAS))
    second = asyncio.create_task(llm.generate("Salut", npc_id=ELIAS))
    await asyncio.sleep(0.05)
    first.cancel()
    assert (await second).text == "Bonjour."
    assert len(local.calls) == 1


async def test_generation_stops_when_everyone_has_left():
    llm, local = make(Slow("ollama", parts=("Bonjour.",)))
    local.delay = 5
    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(llm.generate("Salut", npc_id=ELIAS), 0.05)
    local.delay = 0
    assert (await asyncio.wait_for(llm.generate("Salut", npc_id=ELIAS), 1)).text == "Bonjour."


async def test_a_failure_is_given_to_every_waiter_and_not_remembered():
    class Broken(Slow):
        broken = True

        async def stream(self, messages, params):
            if self.broken:
                await asyncio.sleep(0.05)
                self.calls.append(list(messages))
                raise ProviderTimeout("slow")
            async for chunk in super().stream(messages, params):
                yield chunk

    llm, local = make(Broken("ollama", parts=("Bonjour.",)))
    outcomes = await asyncio.gather(
        *(llm.generate("Salut", npc_id=ELIAS) for _ in range(3)), return_exceptions=True
    )
    assert all(isinstance(o, AllProvidersFailed) for o in outcomes) and len(local.calls) == 1
    local.broken, local.delay = False, 0
    assert (await llm.generate("Salut", npc_id=ELIAS)).text == "Bonjour."


# --- figures --------------------------------------------------------------------------


async def test_numbers_in_the_rules_do_not_vouch_for_an_answer():
    llm, _ = make(FakeProvider("ollama", parts=("Le café a 88 ans.",)))
    response = await llm.generate("Quel âge a le café ?", npc_id="hedi")
    assert response.unverified_numbers == ["88"] and response.status == "unverified"


@pytest.mark.parametrize(
    "question, context, history",
    [
        ("C'était en 1850 ?", [], []),
        ("Quand ?", ["C'était en 1850."], []),
        ("Quand ?", [], [{"role": "user", "content": "On parle de 1850."}]),
    ],
)
async def test_numbers_from_the_facts_are_accepted(question, context, history):
    llm, _ = make(FakeProvider("ollama", parts=("En 1850.",)))
    response = await llm.generate(question, context, history=history, npc_id=ELIAS)
    assert response.unverified_numbers == [] and response.status == "ok"


def test_the_characters_own_numbers_are_accepted():
    llm, _ = make()
    request = llm._prepare("Bonjour", (), None, ELIAS, (), "fr", None)
    assert unverified_numbers("J'ai 52 ans, nous sommes en 2012.", request.facts) == []


# --- warm-up --------------------------------------------------------------------------


async def test_warmup_primes_the_shared_instructions_once():
    llm, local = make()
    await llm.warmup()
    assert len(local.calls) == 1 and "Règles" in local.calls[0][0].content


# --- the link -------------------------------------------------------------------------


HISTORY = [
    {"role": "user", "content": "Qui est Oussama Mellouli ?"},
    {"role": "assistant", "content": "Un nageur."},
]


@pytest.mark.parametrize(
    "question",
    ["Et c'était en quelle année ?", "Il vient d'où exactement, ce champion ?", "Pourquoi ?"],
)
def test_a_follow_up_is_searched_with_the_previous_question(question):
    assert search_query(question, HISTORY) == f"Qui est Oussama Mellouli ? {question}"


@pytest.mark.parametrize(
    "question", ["Quelles sont les épreuves à faire ici ?", "Que risque le quartier ?"]
)
def test_a_question_that_stands_alone_is_searched_as_it_is(question):
    assert search_query(question, HISTORY) == question
    assert search_query("Et ensuite ?", []) == "Et ensuite ?"


@pytest.mark.parametrize(
    "reply",
    [httpx.Response(503), httpx.Response(200, text="pas du json"), httpx.ConnectError("down")],
)
async def test_the_character_still_answers_when_search_fails(reply):
    def handler(request):
        if isinstance(reply, Exception):
            raise reply
        return reply

    llm, _ = make()
    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport, base_url="http://r") as client:
        answer = await ask(ELIAS, "Bonjour", llm=llm, client=client)
    assert answer.retrieval_status == "unavailable"
    assert answer.response.text == "Bonjour." and answer.chunks == []
