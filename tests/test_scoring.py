"""The benchmark's automatic checks must themselves behave."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "benchmarks"))

from cases import CASES, answer_language, score  # noqa: E402

BY_ID = {case.id: case for case in CASES}


def test_case_ids_are_unique_and_languages_balanced():
    assert len(BY_ID) == len(CASES) == 18
    assert {lang: sum(c.language == lang for c in CASES) for lang in ("en", "fr", "ar")} == {
        "en": 5, "fr": 7, "ar": 6,
    }


def test_language_detection():
    assert answer_language("I do not know that, it is not in my notes.") == "en"
    assert answer_language("Je ne sais pas, ce n'est pas dans mes notes.") == "fr"
    assert answer_language("لا أعرف الجواب عن هذا السؤال.") == "ar"


def test_grounded_and_refusal_scoring():
    good = score(BY_ID["en-grounded-1"], "I saw it: Steve Jobs showed it on January 9, 2007.")
    assert good["passed"]
    assert not score(BY_ID["en-grounded-1"], "It was in 2008, I think it was the one.")["passed"]
    assert score(BY_ID["en-refusal"], "I don't know the price of it.")["passed"]
    assert not score(BY_ID["en-refusal"], "It was $499 in the store.")["passed"]
    assert not score(BY_ID["fr-grounded-2"], "The CERN announced the Higgs boson.")["language_ok"]
