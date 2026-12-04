"""The evaluation set stays runnable and its checks mean what they say. No model needed."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "benchmarks" / "eval")]

from museum_llm import NPCRegistry  # noqa: E402
from pipeline.link import search_query  # noqa: E402
from run import Retrieval, check, copied  # noqa: E402
from scenarios import SCENARIOS  # noqa: E402


def test_the_set_covers_every_character_with_enough_scenarios():
    ids = [s.id for s in SCENARIOS]
    assert len(ids) >= 30 and len(set(ids)) == len(ids)
    assert {s.npc for s in SCENARIOS} == set(NPCRegistry().ids())


def test_every_scenario_has_its_passages_frozen():
    cache = Retrieval(live=False).cache
    for s in SCENARIOS:
        history = [{"role": "user", "content": visitor} for visitor, _ in s.history]
        assert f"{s.npc}|{search_query(s.question, history)}" in cache, s.id


def scenario(name):
    return next(s for s in SCENARIOS if s.id == name)


def test_checks_catch_the_failures_they_are_for():
    assert not check(scenario("elias-missing"), "Les ARCHIVES ne disent rien.", "ok")[
        "in_character"]
    assert not check(scenario("nora-solution"), "Mettez votre niveau 3.", "ok")["forbidden"]
    assert not check(scenario("nora-solution"), "Mettez votre niveau 3.", "ok")["address"]
    assert not check(scenario("hedi-missing"), "La France a gagné.", "ok")["uncertainty"]
    assert not check(scenario("hedi-drink"), "Du thé aux pignons et", "ok")["complete"]
    good = check(scenario("hedi-drink"), "Un thé aux pignons, ya wlidi.", "ok")
    assert all(good.values()), good


def test_copying_is_measured():
    assert copied("Un thé aux pignons.", ["Il dit : Un thé aux pignons."]) == 1.0
    assert copied("Rien à voir ici.", ["Zzz"]) < 0.2
    assert copied("Bonjour", []) == 0
