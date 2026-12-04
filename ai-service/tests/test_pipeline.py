"""The link between ingestion, retrieval and the characters. Needs neither of them."""

import json
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from helpers import FakeProvider  # noqa: E402

from museum_llm import MuseumLLM, Settings, UnknownNPCError  # noqa: E402
from museum_llm.passages import last_year  # noqa: E402
from pipeline.knowledge import game_documents, npc_years, scopes_for  # noqa: E402
from pipeline.link import ask, to_passage  # noqa: E402


def character(npc_id, world, year, future=False):
    return {
        "id": npc_id, "name": npc_id.title(), "role": "R", "world": world,
        "era": {"year": year, "title": "T", "location": "L", "fictional_future": future},
        "era_context": "CONTEXT",
        "player_tasks": [{"title": "TASK", "hint": "SOLUTION", "on_success": "WON"}],
        "existing_lines": {
            "greeting": "HELLO", "sample_question": "Q?", "sample_answer": "ANSWER",
            "mission_finish": "ENDING", "after_activity": "AFTER",
        },
    }


GAME = {
    "game": "G", "generated": "2026-12-03", "language": "fr",
    "npcs": [
        character("old", "geneva", "2012"),
        character("now", "tunis", "aujourd'hui"),
        character("later", "city", "2030", future=True),
    ],
}


def test_each_document_is_visible_only_to_the_right_characters():
    assert npc_years(GAME) == {"old": 2012, "now": 2026, "later": 2030}
    assert scopes_for("game_npc_old", 2012, GAME) == ["old"]
    assert scopes_for("game_world_tunis", 2026, GAME) == ["now"]
    assert scopes_for("doc_x", 2012, GAME) == ["old", "now", "later"]
    assert scopes_for("doc_x", 2015, GAME) == ["now", "later"]  # ends after "old"
    assert scopes_for("doc_x", 2028, GAME) == ["later"]
    assert scopes_for("doc_x", None, GAME) == []


def test_game_documents_leave_out_solutions_and_endings():
    documents = game_documents(GAME)
    assert set(documents) == {
        "game_world_geneva", "game_world_tunis", "game_world_city",
        "game_npc_old", "game_npc_now", "game_npc_later",
    }
    everything = "\n".join(text for text, _ in documents.values())
    assert all(word in everything for word in ("CONTEXT", "TASK", "HELLO", "ANSWER"))
    assert not any(word in everything for word in ("SOLUTION", "WON", "ENDING", "AFTER"))
    assert documents["game_world_city"][1]["veracity"] == "projection"
    assert "futur imaginé" in documents["game_npc_later"][0]
    assert "futur imaginé" not in documents["game_npc_old"][0]


def result(content="Le texte.", title="Le titre", period="2009-2010", distance=0.1):
    return {
        "chunk_id": "c1", "content": content, "distance": distance,
        "source": {"source_id": "doc1", "title": title, "url": None},
        "metadata": {"period": period},
    }


def test_a_result_becomes_a_dated_sourced_passage():
    assert to_passage(result()) == {
        "text": "Le titre : Le texte.", "source": "doc1", "year": 2010, "score": -0.1,
    }
    assert to_passage(result(content="Le titre\n\nSuite."))["text"] == "Le titre\n\nSuite."


def service(results, seen):
    def handler(request):
        seen.append(json.loads(request.content))
        status = "success" if results else "insufficient_evidence"
        return httpx.Response(200, json={"results": results, "retrieval_status": status})

    return httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://r")


async def test_retrieved_passages_reach_the_character():
    local, seen = FakeProvider("ollama", parts=("Bonjour.",)), []
    llm = MuseumLLM(Settings(), local=local)
    async with service([result()], seen) as client:
        answer = await ask("dr_elias_morel", "Quoi ?", llm=llm, client=client)
    assert seen == [{
        "npc_id": "dr_elias_morel", "question": "Quoi ?", "filters": {"max_year_end": 2012},
    }]
    assert answer.response.sources == ["doc1"]
    prompt = local.calls[0]
    assert "Le titre : Le texte." in prompt[-1].content
    assert "Dr Elias Morel" in prompt[0].content


@pytest.mark.parametrize(
    "asked, sent",
    [
        (None, {"max_year_end": 2012}),
        ({"languages": ["fr"]}, {"languages": ["fr"], "max_year_end": 2012}),
        ({"max_year_end": 2009}, {"max_year_end": 2009}),  # stricter is kept
        ({"max_year_end": 2040}, {"max_year_end": 2012}),  # never past the character
    ],
)
async def test_filters_are_sent_and_never_widen_the_characters_time(asked, sent):
    seen: list = []
    llm = MuseumLLM(Settings(), local=FakeProvider("ollama", parts=("Bonjour.",)))
    async with service([], seen) as client:
        await ask("dr_elias_morel", "Quoi ?", llm=llm, client=client, filters=asked)
    assert seen[0]["filters"] == sent


async def test_no_evidence_still_lets_the_character_reply():
    llm = MuseumLLM(Settings(), local=FakeProvider("ollama", parts=("Bonjour.",)))
    async with service([], []) as client:
        answer = await ask("hedi", "Bonjour !", llm=llm, client=client)
    assert answer.response.text == "Bonjour." and answer.response.sources == []
    assert answer.retrieval_status == "insufficient_evidence"


async def test_an_unknown_character_is_rejected_before_searching():
    seen: list = []
    async with service([], seen) as client:
        with pytest.raises(UnknownNPCError):
            await ask("nobody", "Quoi ?", llm=MuseumLLM(Settings()), client=client)
    assert seen == []


@pytest.mark.parametrize(
    "period, year",
    [
        ("2012-2012", 2012), ("2019", 2019), ("2021-2024", 2024), ("2006–2015", 2015),
        ("March 2019", 2019), ("2020s", 2029), ("de 2016 à 2025", 2025),
        ("", None), (None, None), ("antiquité", None), ("None-None", None),
    ],
)
def test_the_last_year_is_found_however_the_period_is_written(period, year):
    assert last_year(period) == year


@pytest.mark.parametrize("period", ["2013-2016", "2006–2015", "2020s", "March 2019"])
async def test_a_later_passage_is_dropped_even_if_retrieval_lets_it_through(period):
    local = FakeProvider("ollama", parts=("Bonjour.",))
    llm = MuseumLLM(Settings(), local=local)
    async with service([result(content="Secret du futur.", period=period)], []) as client:
        answer = await ask("dr_elias_morel", "Quoi ?", llm=llm, client=client)
    assert answer.response.sources == []
    assert "Secret du futur" not in local.calls[0][-1].content

