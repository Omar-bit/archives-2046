"""Configuration, types, budgeting, prompts and cache."""

import pytest

from museum_llm import (
    ConfigurationError,
    Document,
    GenerationParams,
    LLMResponse,
    Message,
    NPCProfile,
    Settings,
)
from museum_llm import budget, prompts
from museum_llm.cache import ResponseCache, cache_key

NPC = NPCProfile(name="Lina", role="blogger", period_start=2006, period_end=2010)


def test_settings_default_to_offline_local_mode():
    settings = Settings.from_env({})
    assert settings.mode == "local"
    assert settings.groq_api_key is None


def test_settings_read_environment():
    settings = Settings.from_env(
        {
            "MUSEUM_LLM_MODE": "hybrid",
            "MUSEUM_LLM_NUM_GPU": "0",
            "MUSEUM_LLM_CACHE_ENABLED": "false",
            "OLLAMA_URL": "http://ollama:11434",
            "GROQ_API_KEY": "test-key",
        }
    )
    assert (settings.mode, settings.num_gpu, settings.cache_enabled) == ("hybrid", 0, False)
    assert settings.ollama_url == "http://ollama:11434"
    assert "test-key" not in repr(settings)


@pytest.mark.parametrize(
    "env",
    [
        {"MUSEUM_LLM_MODE": "turbo"},
        {"MUSEUM_LLM_MODE": "cloud"},
        {"MUSEUM_LLM_NUM_CTX": "abc"},
        {"MUSEUM_LLM_NUM_CTX": "512"},
        {"MUSEUM_LLM_MAX_CONCURRENCY": "0"},
    ],
)
def test_settings_reject_invalid_values(env):
    with pytest.raises(ConfigurationError):
        Settings.from_env(env)


def test_document_accepts_common_shapes():
    class LangChainLike:
        page_content = "text"
        metadata = {"year": "2007", "source": "s"}

    assert Document.coerce("text").text == "text"
    assert Document.coerce({"content": "text", "metadata": {"year": 2007}}).year == 2007
    assert Document.coerce(LangChainLike()) == Document("text", "s", 2007)
    assert Document.coerce({"text": "t", "year": "unknown"}).year is None
    with pytest.raises(TypeError):
        Document.coerce(3)


def test_npc_requires_a_name_and_ignores_unknown_keys():
    assert NPCProfile.coerce({"name": "A", "avatar": "x.png"}).name == "A"
    with pytest.raises(ValueError):
        NPCProfile.coerce({"role": "guide"})


def test_documents_after_the_npc_period_are_removed():
    documents = [Document("a", year=2007), Document("b", year=2022), Document("c")]
    assert [d.text for d in prompts.within_period(documents, NPC)] == ["a", "c"]


def test_compression_ranks_deduplicates_and_respects_budget():
    documents = [
        Document("Low priority sentence here.", score=0.1),
        Document("Shared sentence. Best sentence.", score=0.9),
        Document("Shared sentence. Second sentence.", score=0.5),
    ]
    result = budget.compress_documents(documents, 100)
    assert [d.score for d in result] == [0.9, 0.5, 0.1]
    assert result[1].text == "Second sentence."

    long = Document("This is one sentence about history. " * 5 + "Another one follows. " * 200)
    trimmed = budget.compress_documents([long, Document("Extra fact. " * 50)], 40)
    assert sum(budget.estimate_tokens(d.text) for d in trimmed) <= 40


def test_arabic_is_estimated_denser_than_latin():
    assert budget.estimate_tokens("ا" * 100) > budget.estimate_tokens("a" * 100)


def test_history_keeps_recent_turns_and_starts_with_the_visitor():
    history = [Message("user" if i % 2 == 0 else "assistant", f"turn {i}") for i in range(10)]
    kept = budget.trim_history(history, budget=1000, max_messages=5)
    assert [m.content for m in kept] == ["turn 6", "turn 7", "turn 8", "turn 9"]
    assert budget.trim_history(history, budget=1000, max_messages=0) == []
    assert budget.trim_history(history, budget=1, max_messages=8) == []


@pytest.mark.parametrize(
    "language, phrase", [("en", "Always answer in English"), ("fr", "en français"),
                         ("ar", "باللغة العربية"), ("es", "Always answer in Spanish")]
)
def test_system_prompt_sets_language_and_period(language, phrase):
    prompt = prompts.system_prompt(NPC, language)
    assert phrase in prompt
    assert "Lina" in prompt and "2010" in prompt


def test_context_goes_in_the_last_message_and_system_prompt_is_stable():
    first = prompts.build_messages(NPC, "en", "Q1", [Document("FACT-1")], [])
    second = prompts.build_messages(NPC, "en", "Q2", [Document("FACT-2")], [])
    assert first[0] == second[0]
    assert "FACT-1" in first[-1].content and "FACT-1" not in first[0].content


def test_cache_key_depends_on_every_input():
    base = [Message("user", "q")]
    params = GenerationParams()
    key = cache_key(base, params, "local", "m1")
    assert key == cache_key(base, params, "local", "m1")
    assert key != cache_key([Message("user", "q2")], params, "local", "m1")
    assert key != cache_key(base, GenerationParams(temperature=0.9), "local", "m1")
    assert key != cache_key(base, params, "local", "m2")


def test_cache_evicts_by_age_and_size():
    now = [0.0]
    cache = ResponseCache(max_entries=2, ttl_s=10, clock=lambda: now[0])
    value = LLMResponse("t", "m", "ollama", "local", "en")
    cache.put("a", value)
    cache.put("b", value)
    assert cache.get("a") is value
    cache.put("c", value)  # "b" is least recently used
    assert cache.get("b") is None and len(cache) == 2
    now[0] = 11
    assert cache.get("a") is None
