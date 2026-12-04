"""The public object: turns a visitor question into an NPC answer."""

from __future__ import annotations

import asyncio
import logging
import re
import time
from collections.abc import AsyncIterator, Mapping, Sequence
from contextlib import aclosing
from dataclasses import dataclass, replace
from typing import Any

from . import budget, prompts
from .cache import ResponseCache, cache_key
from .config import Settings
from .errors import ConfigurationError, LLMError
from .grounding import split_complete, unverified_numbers
from .limits import ReplyLimit
from .providers import GroqProvider, LLMProvider, OllamaProvider, ProviderResult
from .registry import NPCRegistry
from .routing import Router
from .types import (
    Document,
    GameRules,
    GenerationParams,
    LLMResponse,
    Message,
    Metrics,
    NPCProfile,
    StreamChunk,
)

logger = logging.getLogger(__name__)

_MAX_QUESTION_CHARS = 2000
_PROMPT_OVERHEAD_TOKENS = 100  # labels, reminder and chat-template markers
_LAST_SENTENCE = re.compile(r"^(.*[.!?؟。»\"])", re.DOTALL)


@dataclass
class _Request:
    messages: list[Message]
    params: GenerationParams
    language: str
    sources: list[str]
    key: str
    npc: NPCProfile
    game: GameRules
    facts: list[Message]  # what a figure in the answer may come from
    canned: LLMResponse | None = None

    def limit(self) -> ReplyLimit | None:
        chars, sentences = self.game.max_reply_chars, self.game.max_sentences
        return ReplyLimit(chars, sentences) if chars or sentences else None


class MuseumLLM:
    """Create one per process and reuse it: it keeps connections, cache and model warm."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        local: LLMProvider | None = None,
        cloud: LLMProvider | None = None,
        npcs: NPCRegistry | None = None,
    ) -> None:
        self.settings = s = settings or Settings.from_env()
        self.npcs = npcs or NPCRegistry(s.npc_dir)
        if s.mode == "cloud":
            local = None
            cloud = cloud or GroqProvider(s)
        else:
            local = local or OllamaProvider(s)
            if s.mode == "local":
                cloud = None
            elif cloud is None and s.groq_api_key:
                cloud = GroqProvider(s)
        self.router = Router(
            s.mode, local, cloud, s.cloud_cooldown_s, s.max_concurrency,
            queue_timeout_s=s.queue_timeout_s, retries=s.local_retries,
        )
        self.cache = ResponseCache(s.cache_max_entries, s.cache_ttl_s)
        # {cache key: [task, number of callers waiting for it]}
        self._inflight: dict[str, list] = {}

    @property
    def default_params(self) -> GenerationParams:
        s = self.settings
        return GenerationParams(
            s.temperature, s.top_p, s.max_output_tokens, s.seed,
            top_k=s.top_k, repeat_penalty=s.repeat_penalty,
        )

    def _resolve(
        self,
        npc: NPCProfile | Mapping[str, Any] | None,
        npc_id: str | None,
        language: str,
    ) -> NPCProfile:
        if (npc is None) == (npc_id is None):
            raise ValueError("give exactly one of npc_id or npc")
        if npc_id is not None:
            return self.npcs.get(npc_id, language)
        return NPCProfile.coerce(npc)

    def _prepare(
        self,
        question: str,
        context: Sequence[Any],
        npc: NPCProfile | Mapping[str, Any] | None,
        npc_id: str | None,
        history: Sequence[Message | Mapping[str, str]],
        language: str,
        params: GenerationParams | None,
    ) -> _Request:
        s = self.settings
        if not isinstance(question, str):
            raise ValueError("question must be a string")
        question = " ".join(question.split())[:_MAX_QUESTION_CHARS]
        if not question:
            raise ValueError("question must not be empty")
        if not isinstance(language, str):
            raise ValueError("language must be a code such as 'fr'")
        if isinstance(context, (str, Mapping)):
            raise ValueError("context must be a list of passages, not a single one")
        language = prompts.normalize_language(language)
        # The folder's game rules apply to its characters, not to ad hoc profiles.
        game = self.npcs.game if npc_id is not None else GameRules()
        if game.languages and language not in game.languages:
            language = game.languages[0]
        profile = self._resolve(npc, npc_id, language)
        if params is None:
            params = self.default_params
            if game.max_output_tokens:
                cap = min(params.max_output_tokens, game.max_output_tokens)
                params = replace(params, max_output_tokens=cap)

        # What is left of the context window once the parts that are never trimmed
        # (system instructions, question, answer) are accounted for.
        room = (
            s.num_ctx
            - params.max_output_tokens
            - budget.estimate_tokens(prompts.system_prompt(profile, language, game))
            - budget.estimate_tokens(question)
            - _PROMPT_OVERHEAD_TOKENS
        )
        if room <= 0:
            raise ConfigurationError(f"num_ctx={s.num_ctx} cannot hold the instructions")

        try:
            documents = [Document.coerce(item) for item in context or ()]
        except (TypeError, AttributeError) as error:
            raise ValueError(f"malformed context: {error}") from error
        documents = [d for d in documents if d.text.strip()]
        documents = prompts.within_period(documents, profile)
        documents = budget.compress_documents(documents, min(s.context_token_budget, room))
        room -= sum(budget.estimate_tokens(d.text) for d in documents)

        turns = [_coerce_message(item) for item in history or ()]
        turns = budget.trim_history(
            turns, min(s.history_token_budget, max(room, 0)), s.max_history_messages
        )

        messages = prompts.build_messages(
            profile, language, question, documents, turns, game
        )
        cloud = self.router.cloud
        local = self.router.local
        key = cache_key(
            messages,  # system prompt, history, passages and question
            params,
            s.mode,
            local.model if local else None,
            cloud.model if cloud else None,
            profile.id,
            profile.version,
            language,
        )
        sources = list(dict.fromkeys(d.source for d in documents if d.source))
        # Not the rules: their numbers ("1 à 3 phrases", "8 à 88 ans") prove nothing.
        facts = [
            Message("system", prompts.character_block(profile, language)),
            Message("user", "\n".join([*(d.text for d in documents), question])),
            *turns,
        ]
        request = _Request(messages, params, language, sources, key, profile, game, facts)
        if not documents and not game.answer_without_context:
            # Nothing to ground an answer on: reply without calling any model.
            request.canned = LLMResponse(
                text=prompts.no_context_reply(profile, language),
                model=None,
                provider=None,
                mode=s.mode,
                language=language,
                status="insufficient_context",
                npc_id=profile.id,
                npc_version=profile.version,
            )
        return request

    def _lookup(self, request: _Request, use_cache: bool, started: float) -> LLMResponse | None:
        if request.canned:
            request.canned.metrics.total_ms = _elapsed_ms(started)
            return request.canned
        if not (use_cache and self.settings.cache_enabled):
            return None
        hit = self.cache.get(request.key)
        if hit is None:
            return None
        elapsed = _elapsed_ms(started)
        return replace(
            hit,
            cached=True,
            sources=list(hit.sources),
            metrics=Metrics(total_ms=elapsed, ttft_ms=elapsed),
        )

    def _finish(
        self,
        request: _Request,
        result: ProviderResult,
        provider: LLMProvider,
        fallback_reason: str | None,
        use_cache: bool,
        started: float,
        text: str,
        shown: str | None = None,
    ) -> LLMResponse:
        """`shown` is what a streaming visitor has already received, if it was cut."""
        result.metrics.total_ms = _elapsed_ms(started)
        response = LLMResponse(
            text=text,
            model=provider.model,
            provider=provider.name,
            mode=self.settings.mode,
            language=request.language,
            finish_reason=result.finish_reason,
            fallback_reason=fallback_reason,
            sources=request.sources,
            metrics=result.metrics,
            npc_id=request.npc.id,
            npc_version=request.npc.version,
            unverified_numbers=unverified_numbers(text, request.facts),
        )
        if response.unverified_numbers and self.settings.replace_unverified:
            response.status = "unverified"
            response.text = shown or prompts.no_context_reply(request.npc, request.language)
        # A stand-in answer given during a cloud outage must not outlive the outage.
        degraded = provider is self.router.local and self.router.cloud is not None
        if use_cache and self.settings.cache_enabled and not degraded:
            if result.finish_reason != "length" and not response.unverified_numbers:
                self.cache.put(request.key, replace(response, sources=list(request.sources)))
        return response

    async def generate(
        self,
        question: str,
        context: Sequence[Any] = (),
        npc: NPCProfile | Mapping[str, Any] | None = None,
        history: Sequence[Message | Mapping[str, str]] = (),
        language: str = "fr",
        *,
        npc_id: str | None = None,
        params: GenerationParams | None = None,
        use_cache: bool = True,
    ) -> LLMResponse:
        started = time.perf_counter()
        request = self._prepare(
            question, context, npc, npc_id, history, language, params
        )
        ready = self._lookup(request, use_cache, started)
        if ready:
            return ready
        if use_cache and self.settings.cache_enabled:
            return await self._shared(request, started)
        return await self._run(request, use_cache, started)

    async def _shared(self, request: _Request, started: float) -> LLMResponse:
        """Identical requests made at the same time share one generation.

        It is cancelled only when every caller has given up.
        """
        flight = self._inflight.get(request.key)
        first = flight is None
        if first:
            task = asyncio.ensure_future(self._run(request, True, started))
            flight = self._inflight[request.key] = [task, 0]

            def forget(_, key=request.key, mine=flight):
                if self._inflight.get(key) is mine:
                    del self._inflight[key]

            task.add_done_callback(forget)
        task = flight[0]
        flight[1] += 1
        try:
            response = await asyncio.shield(task)
        finally:
            flight[1] -= 1
            if not flight[1] and not task.done():
                task.cancel()
                if self._inflight.get(request.key) is flight:
                    del self._inflight[request.key]
        if first:
            return response
        elapsed = _elapsed_ms(started)
        return replace(
            response,
            cached=True,
            sources=list(response.sources),
            metrics=Metrics(total_ms=elapsed, ttft_ms=elapsed),
        )

    async def _run(self, request: _Request, use_cache: bool, started: float) -> LLMResponse:
        result, provider, reason = await self.router.generate(request.messages, request.params)
        text = result.text
        if result.finish_reason == "length":
            text = _drop_unfinished_sentence(text)
        if limit := request.limit():
            text = limit.take(text).strip()
        return self._finish(request, result, provider, reason, use_cache, started, text)

    async def stream(
        self,
        question: str,
        context: Sequence[Any] = (),
        npc: NPCProfile | Mapping[str, Any] | None = None,
        history: Sequence[Message | Mapping[str, str]] = (),
        language: str = "fr",
        *,
        npc_id: str | None = None,
        params: GenerationParams | None = None,
        use_cache: bool = True,
    ) -> AsyncIterator[StreamChunk]:
        """Yield text deltas, then one final chunk whose `response` is complete.

        If you stop reading early, close the iterator (`contextlib.aclosing`) so the
        model stops generating.

        With `replace_unverified` or a length limit, text is released one checked
        sentence at a time. A sentence with an unverified figure is never sent: the
        NPC's "I do not know" line takes its place and ends the answer, after any
        sentences already sent.
        """
        started = time.perf_counter()
        request = self._prepare(
            question, context, npc, npc_id, history, language, params
        )
        ready = self._lookup(request, use_cache, started)
        if ready:
            yield StreamChunk(delta=ready.text)
            yield StreamChunk(response=ready)
            return
        ttft: float | None = None
        check = self.settings.replace_unverified
        limit = request.limit()
        gate = check or limit is not None
        known = request.facts
        sent, held, offending = "", "", ""
        async with aclosing(self.router.stream(request.messages, request.params)) as items:
            async for delta, result, provider, reason in items:
                ready = delta
                if offending or (limit and limit.full):
                    ready = ""  # read to the end to get the counters, show nothing more
                elif gate:
                    held += delta
                    if result is None:
                        ready, held = split_complete(held)
                    else:
                        ready, held = held, ""
                        if result.finish_reason == "length" and (sent or "." in ready):
                            ready = _drop_unfinished_sentence(ready)
                    if limit and ready:
                        ready = limit.take(ready)
                    if check and ready and unverified_numbers(ready, known):
                        offending = sent + ready
                        reply = prompts.no_context_reply(request.npc, request.language)
                        ready = f" {reply}" if sent else reply
                if ready:
                    if ttft is None:
                        ttft = _elapsed_ms(started)
                    sent += ready
                    yield StreamChunk(delta=ready)
                if result is not None:
                    result.metrics.ttft_ms = ttft
                    text = offending or (sent.strip() if gate else result.text)
                    response = self._finish(
                        request, result, provider, reason, use_cache, started, text,
                        shown=sent.strip() if offending else None,
                    )
                    yield StreamChunk(response=response)

    async def warmup(self) -> None:
        """Check the NPC files and load the local model before the first visitor.

        With `prime_on_warmup`, one token is generated for one character: the local
        server then has the instructions shared by all of them already processed.
        """
        self.npcs.load()
        if self.router.local is None:
            return
        await self.router.local.warmup()
        if not self.settings.prime_on_warmup:
            return
        params = replace(self.default_params, max_output_tokens=1)
        request = self._prepare("Bonjour", (), None, self.npcs.ids()[0], (), "fr", params)
        try:
            await self.router.local.generate(request.messages, params)
        except LLMError as error:
            logger.warning("priming the local model failed: %s", error)

    async def health(self) -> dict[str, bool]:
        """Provider status. In hybrid and cloud modes this makes a network request."""
        status: dict[str, bool] = {}
        for provider in (self.router.local, self.router.cloud):
            if provider is not None:
                status[provider.name] = await provider.health()
        return status

    async def aclose(self) -> None:
        await self.router.aclose()

    async def __aenter__(self) -> MuseumLLM:
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self.aclose()


def _coerce_message(item: Message | Mapping[str, str]) -> Message:
    try:
        message = item if isinstance(item, Message) else Message(item["role"], item["content"])
    except (KeyError, TypeError) as error:
        raise ValueError("history items need 'role' and 'content'") from error
    if not isinstance(message.content, str):
        raise ValueError("history content must be a string")
    if message.role not in ("user", "assistant"):
        # A "system" turn from the client would override the NPC rules.
        raise ValueError(f"history role must be 'user' or 'assistant', got {message.role!r}")
    return message


def _drop_unfinished_sentence(text: str) -> str:
    match = _LAST_SENTENCE.match(text)
    return match.group(1) if match else text


def _elapsed_ms(started: float) -> float:
    return (time.perf_counter() - started) * 1000
