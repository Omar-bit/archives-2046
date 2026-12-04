"""Against a real Ollama server. Skipped when it or the model is unavailable.

    pytest -m integration
"""

import pytest

from mock_data_path import DOCS, NPCS
from museum_llm import MuseumLLM, Settings

pytestmark = pytest.mark.integration


@pytest.fixture
async def llm():
    instance = MuseumLLM(Settings.from_env())
    if not (await instance.health()).get("ollama"):
        await instance.aclose()
        pytest.skip(f"Ollama or model {instance.settings.local_model} not available")
    yield instance
    await instance.aclose()


async def test_grounded_answer_and_cache(llm):
    args = ("When was the first iPhone unveiled?", [DOCS["iphone_en"]], NPCS["lina"])
    first = await llm.generate(*args, language="en")
    assert "2007" in first.text
    assert first.execution == "local" and not first.cached
    assert first.metrics.output_tokens > 0 and first.metrics.ttft_ms > 0
    assert "<think>" not in first.text
    second = await llm.generate(*args, language="en")
    assert second.cached and second.text == first.text


@pytest.mark.parametrize(
    "language, question, key, expected",
    [
        ("fr", "Qui a envoyé le premier message sur Twitter ?", "twitter_fr", "Dorsey"),
        ("ar", "في أي مدينة بدأت الأحداث؟", "bouazizi_ar", "سيدي بوزيد"),
    ],
)
async def test_other_languages(llm, language, question, key, expected):
    response = await llm.generate(question, [DOCS[key]], NPCS["lina"], language=language)
    assert expected in response.text


async def test_streaming(llm):
    parts, final = [], None
    async for chunk in llm.stream(
        "What does the Paris Agreement aim for?", [DOCS["paris_en"]], NPCS["karim"], language="en"
    ):
        parts.append(chunk.delta)
        final = chunk.response or final
    assert final is not None
    assert "".join(parts).strip() == final.text
    assert len([p for p in parts if p]) > 1
