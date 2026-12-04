"""The game's own characters, its shared rules and the importer."""

import asyncio
import json
import sys
from pathlib import Path

import pytest

from helpers import FakeProvider

from museum_llm import ConfigurationError, MuseumLLM, NPCRegistry, Settings
from museum_llm.limits import ReplyLimit

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import import_npcs  # noqa: E402

IDS = [
    "amine", "dr_aicha_diallo", "dr_elias_morel", "gabriel_laurent", "hedi", "ines_okafor",
    "leila_haddad", "malik_sow", "nora_benali", "sana", "tomas_vega",
]
ELIAS = "dr_elias_morel"


def make(*parts, **settings):
    local = FakeProvider("ollama", parts=parts or ("Bonjour.",))
    return MuseumLLM(Settings(**settings), local=local), local


def test_every_character_of_the_game_loads():
    registry = NPCRegistry()
    assert registry.ids() == IDS
    for npc_id in IDS:
        profile = registry.get(npc_id, "fr")
        assert profile.unknown_reply and len(profile.unknown_reply) <= 280
        assert profile.period_start == profile.period_end
    assert registry.get(ELIAS).period_end == 2012
    assert registry.get("hedi").period_end == 2026  # "aujourd'hui"
    assert "futur imaginé" in registry.get("ines_okafor").knowledge_boundaries
    assert "2030 est un futur imaginé" in registry.get("ines_okafor").reminder
    assert "Vouvoie" in registry.get(ELIAS).reminder
    assert "Tutoie" in registry.get("nora_benali").reminder
    assert "indice" in registry.get(ELIAS).reminder
    assert not registry.get("tomas_vega").reminder.startswith(("Tutoie", "Vouvoie"))
    assert registry.game.languages == ("fr",)
    assert (registry.game.max_reply_chars, registry.game.max_sentences) == (280, 3)


async def test_game_rules_reach_the_prompt_and_puzzle_hints_do_not():
    llm, local = make()
    await llm.generate("Bonjour !", npc_id=ELIAS)
    system = local.calls[0][0].content
    assert "Règles de cette aventure :" in system and "aucune citation inventée" in system
    assert system.index("Règles de cette") < system.index("Ton personnage : Dr Elias Morel")
    assert "jamais la valeur à régler" in local.calls[0][-1].content
    assert "Ton époque : 2012." in system
    assert "niveau 3" not in system


@pytest.mark.parametrize("language", ["fr", "en", "ar"])
async def test_replies_are_always_french(language):
    llm, local = make()
    response = await llm.generate("Hello", npc_id=ELIAS, language=language)
    assert response.language == "fr"
    assert local.calls[0][0].content.rstrip().endswith("Réponds toujours en français.")


async def test_small_talk_calls_the_model_without_archives():
    llm, local = make("Bonjour, vous êtes le renfort ?")
    response = await llm.generate("Bonjour !", npc_id=ELIAS)
    assert response.status == "ok" and response.sources == []
    assert response.text == "Bonjour, vous êtes le renfort ?"
    user = local.calls[0][-1].content
    assert user.startswith("Ce que tu sais : seulement ton histoire")
    assert "Visiteur : Bonjour !" in user and "ARCHIVES" not in user


async def test_an_invented_figure_is_still_replaced_without_archives():
    llm, _ = make("Il y avait 4821 capteurs.")
    response = await llm.generate("Combien de capteurs ?", npc_id=ELIAS)
    assert response.status == "unverified"
    assert response.text == llm.npcs.get(ELIAS).unknown_reply


async def test_long_replies_are_cut_to_three_sentences_and_280_characters():
    llm, _ = make("Un. Deux ! Trois ? Quatre.")
    assert (await llm.generate("Parle.", npc_id=ELIAS)).text == "Un. Deux ! Trois ?"
    long = "a" * 150 + ". " + "b" * 150 + "."
    llm, _ = make(long)
    assert (await llm.generate("Parle.", npc_id=ELIAS)).text == "a" * 150 + "."
    llm, _ = make("mot " * 200)
    text = (await llm.generate("Parle.", npc_id=ELIAS)).text
    assert len(text) <= 280 and text.endswith("mot…")


@pytest.mark.parametrize("check", [True, False])
@pytest.mark.parametrize(
    "answer",
    [
        "Un. Deux ! Trois ? Quatre. Cinq.",
        "Il dit : « Oui. » Puis il part.\nEnsuite ? Rien. Fin.",
        "a" * 150 + ". " + "b" * 150 + ".",
        "mot " * 200,
        "Court et sans point",
    ],
)
async def test_streaming_gives_the_same_text_as_a_normal_call(answer, check):
    pieces = [answer[i : i + 7] for i in range(0, len(answer), 7)]
    llm, _ = make(*pieces, replace_unverified=check)
    expected = (await llm.generate("Parle.", npc_id=ELIAS, use_cache=False)).text
    chunks = [c async for c in llm.stream("Parle.", npc_id=ELIAS, use_cache=False)]
    streamed = "".join(c.delta for c in chunks)
    assert streamed.strip() == chunks[-1].response.text == expected


async def test_a_figure_past_the_limit_is_never_shown_nor_counted():
    answer = "Un. Deux. Trois. Il y en avait 4821."
    llm, _ = make(answer)
    response = await llm.generate("Parle.", npc_id=ELIAS)
    assert (response.text, response.status) == ("Un. Deux. Trois.", "ok")
    llm, _ = make(*answer.split(" ")[0:1], " Deux. Trois. ", "Il y en avait 4821.")
    chunks = [c async for c in llm.stream("Parle.", npc_id=ELIAS)]
    assert chunks[-1].response.status == "ok"


async def test_game_rules_do_not_apply_to_an_ad_hoc_profile():
    llm, local = make()
    response = await llm.generate("Hello", npc={"name": "Zed"}, language="en")
    assert response.status == "insufficient_context" and local.calls == []


async def test_a_reply_is_a_single_paragraph():
    llm, _ = make("Oui.  \n", "Chaque chose.\n\nVoilà.")
    assert (await llm.generate("Parle.", npc_id=ELIAS)).text == "Oui. Chaque chose. Voilà."
    llm, _ = make("Oui.  ", "\nChaque chose.", "  \n\nVoilà.")
    chunks = [c async for c in llm.stream("Parle.", npc_id=ELIAS)]
    assert "".join(c.delta for c in chunks).strip() == "Oui. Chaque chose. Voilà."


def test_the_limit_keeps_a_closing_quote_with_its_sentence():
    limit = ReplyLimit(None, 1)
    assert limit.take("Il dit : « Oui. » Puis il part.") == "Il dit : « Oui. »"


def test_a_bad_game_file_is_reported(tmp_path):
    source = Path(NPCRegistry().directory) / f"{ELIAS}.json"
    (tmp_path / source.name).write_text(source.read_text(encoding="utf-8"), encoding="utf-8")
    (tmp_path / "_game.json").write_text('{"max_reply_chars": -1}', encoding="utf-8")
    with pytest.raises(ConfigurationError, match="_game.json"):
        NPCRegistry(tmp_path).load()


def test_importer_converts_and_removes_characters_that_are_gone(tmp_path):
    character = {
        "id": "a", "name": "A", "era": {"year": "aujourd'hui", "title": "T", "location": "L"},
        "role": "R", "age": 30, "gender": "femme", "traits": ["x"],
        "backstory": "B.", "speaking_style": "S.",
        "player_tasks": [{"hint": "SECRET"}], "existing_lines": {"greeting": "SALUT"},
    }
    game = {
        "version": 1, "generated": "2026-12-03", "language": "fr", "global_rules": ["Règle."],
        "integration_notes": {"max_reply_chars": 280},
        "npcs": [character, {**character, "id": "b", "name": "B"}],
    }
    source, out = tmp_path / "npcs.json", tmp_path / "out"
    source.write_text(json.dumps(game), encoding="utf-8")
    assert import_npcs.main([str(source), "--out", str(out)]) == 0
    first = NPCRegistry(out).get("a")
    assert first.period_end == 2026
    assert "SECRET" not in (out / "a.json").read_text(encoding="utf-8")
    assert "SALUT" not in (out / "a.json").read_text(encoding="utf-8")

    game["npcs"] = [{**character, "backstory": "Autre."}]
    source.write_text(json.dumps(game), encoding="utf-8")
    import_npcs.main([str(source), "--out", str(out)])
    registry = NPCRegistry(out)
    assert registry.ids() == ["a"]
    assert registry.get("a").version != first.version


async def test_giving_up_after_a_time_limit_frees_the_model_for_the_next_player():
    class Slow(FakeProvider):
        delay = 5.0

        async def stream(self, messages, params):
            await asyncio.sleep(self.delay)
            async for chunk in super().stream(messages, params):
                yield chunk

    local = Slow("ollama", parts=("Bonjour.",))
    llm = MuseumLLM(Settings(), local=local)
    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(llm.generate("Bonjour", npc_id=ELIAS), 0.05)
    local.delay = 0
    response = await asyncio.wait_for(llm.generate("Encore", npc_id=ELIAS), 1)
    assert response.text == "Bonjour."
