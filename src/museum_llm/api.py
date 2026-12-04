"""Internal HTTP API over the generation module, for the main backend only.

    uvicorn museum_llm.api:app --host 0.0.0.0 --port 8000

No authentication: expose it on a private Docker network, never publicly.
Run one worker per container, because the response cache and the model queue are
in memory.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
import uuid
from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.exceptions import HTTPException

from . import __version__ as VERSION
from .errors import (
    AllProvidersFailed,
    ConfigurationError,
    LLMError,
    ProviderBusy,
    ProviderRateLimited,
    ProviderTimeout,
    ProviderUnavailable,
    UnknownNPCError,
)
from .passages import from_retrieval, last_year
from .service import MuseumLLM
from .types import LLMResponse

logger = logging.getLogger("museum_llm.api")

MAX_QUESTION_CHARS = 2000
MAX_PASSAGES = 20
MAX_HISTORY = 40


# --- schemas ---------------------------------------------------------------------------


class RetrievalSource(BaseModel):
    source_id: str
    title: str = ""
    url: str | None = None


class Passage(BaseModel):
    """One retrieved passage, either `{"text", "source"}` or a retrieval service result
    sent unchanged (`content`, `source` object, `metadata.period`, `distance`)."""

    model_config = ConfigDict(extra="ignore")

    text: str | None = Field(None, max_length=20_000)
    content: str | None = Field(None, max_length=20_000)
    source: str | RetrievalSource | None = None
    chunk_id: str | None = None
    year: int | None = Field(None, description="Dropped if later than the character's year")
    score: float | None = Field(None, description="Higher is more relevant")
    distance: float | None = Field(None, description="Retrieval results: lower is closer")
    metadata: dict[str, Any] | None = None

    @model_validator(mode="after")
    def has_text(self) -> Passage:
        if not (self.text or self.content):
            raise ValueError("a passage needs 'text' (or 'content')")
        return self

    def for_module(self) -> dict[str, Any]:
        data = self.model_dump(exclude_none=True)
        if isinstance(self.source, RetrievalSource) and self.content:
            return from_retrieval(data)
        if isinstance(self.source, RetrievalSource):
            data["source"] = self.source.source_id
        # A period must filter the same way whichever shape the passage has.
        if self.year is None and (year := last_year((self.metadata or {}).get("period"))):
            data["year"] = year
        return data


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")  # a misspelt field is an error, not ignored

    npc_id: str = Field(min_length=1, max_length=64)
    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    context: list[Passage] = Field(default_factory=list, max_length=MAX_PASSAGES)
    history: list[Turn] = Field(default_factory=list, max_length=MAX_HISTORY)
    language: str = Field("fr", max_length=16, description="The game's characters answer in fr")
    use_cache: bool = True


class Usage(BaseModel):
    input_tokens: int | None = None
    output_tokens: int | None = None


class GenerateResponse(BaseModel):
    text: str
    npc_id: str
    npc_version: str
    status: Literal["ok", "insufficient_context", "unverified"]
    model: str | None = Field(description="null when no model was called")
    provider: str | None
    mode: Literal["local", "cloud", "hybrid"]
    execution: Literal["local", "cloud", "none"]
    language: str
    cached: bool
    latency_ms: float
    ttft_ms: float | None
    usage: Usage
    sources: list[str]
    unverified_numbers: list[str]
    finish_reason: str | None
    fallback_reason: str | None
    request_id: str


class NPCSummary(BaseModel):
    id: str
    name: str
    role: str
    version: str
    period_start: int | None
    period_end: int | None


class NPCList(BaseModel):
    npcs: list[NPCSummary]


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    version: str = VERSION


class Ready(BaseModel):
    status: Literal["ready", "not_ready"]
    mode: str
    model: str
    checks: dict[str, bool]


class ErrorBody(BaseModel):
    code: str
    message: str
    details: Any = None


class ErrorResponse(BaseModel):
    error: ErrorBody
    request_id: str


# --- errors ----------------------------------------------------------------------------


class APIError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        details: Any = None,
        retry_after: int | None = None,
    ) -> None:
        super().__init__(message)
        self.status, self.code, self.details = status, code, details
        self.retry_after = retry_after


def _error(
    request: Request,
    status: int,
    code: str,
    message: str,
    details: Any = None,
    retry_after: int | None = None,
) -> JSONResponse:
    request_id = _request_id(request)
    level = logging.ERROR if status >= 500 else logging.INFO
    logger.log(level, "request_id=%s status=%s error=%s", request_id, status, code)
    body = {"error": {"code": code, "message": message, "details": details},
            "request_id": request_id}
    headers = {"Retry-After": str(retry_after)} if retry_after else None
    return JSONResponse(body, status_code=status, headers=headers)


def _from_providers(error: AllProvidersFailed) -> APIError:
    """The last provider tried says best why there is no answer."""
    cause = list(error.errors.values())[-1]
    if isinstance(cause, ProviderBusy):
        return APIError(503, "busy", str(cause), retry_after=5)
    if isinstance(cause, ProviderTimeout):
        return APIError(504, "model_timeout", str(cause))
    if isinstance(cause, ProviderRateLimited):
        return APIError(503, "rate_limited", str(cause), retry_after=int(cause.retry_after or 30))
    if "not available locally" in str(cause):
        return APIError(503, "model_not_ready", str(cause), retry_after=30)
    if isinstance(cause, ProviderUnavailable):
        return APIError(503, "model_unavailable", str(cause), retry_after=5)
    return APIError(502, "provider_error", str(cause))


def _request_id(request: Request) -> str:
    if not hasattr(request.state, "request_id"):
        given = request.headers.get("x-request-id", "")
        safe = given if given.replace("-", "").isalnum() and len(given) <= 64 else ""
        request.state.request_id = safe or uuid.uuid4().hex[:12]
    return request.state.request_id


class _BodyLimit:
    """Refuse oversized requests before reading them into memory."""

    def __init__(self, app, max_bytes: int) -> None:
        self.app, self.max_bytes = app, max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            length = dict(scope["headers"]).get(b"content-length", b"0")
            if not length.isdigit() or int(length) > self.max_bytes:
                body = json.dumps({"error": {"code": "payload_too_large", "details": None,
                                             "message": f"body over {self.max_bytes} bytes"},
                                   "request_id": uuid.uuid4().hex[:12]}).encode()
                await send({"type": "http.response.start", "status": 413,
                            "headers": [(b"content-type", b"application/json")]})
                await send({"type": "http.response.body", "body": body})
                return
        await self.app(scope, receive, send)


# --- application -----------------------------------------------------------------------


def create_app(llm: MuseumLLM | None = None) -> FastAPI:
    deadline_s = float(os.getenv("AI_REQUEST_TIMEOUT_S", "200"))
    retry_s = float(os.getenv("AI_WARMUP_RETRY_S", "5"))
    max_body = int(os.getenv("AI_MAX_BODY_KB", "512")) * 1024

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        _configure_logging()
        app.state.llm = llm or MuseumLLM()
        app.state.llm.npcs.load()  # bad character files stop the service at start-up
        app.state.warm = app.state.llm.router.local is None
        task = None
        if not app.state.warm:
            task = asyncio.create_task(_warm_up(app, retry_s))
        settings = app.state.llm.settings
        logger.info("starting: mode=%s characters=%d", settings.mode,
                    len(app.state.llm.npcs.ids()))
        try:
            yield
        finally:
            if task:
                task.cancel()
            await app.state.llm.aclose()
            logger.info("stopped")

    app = FastAPI(
        title="Museum AI service",
        version=VERSION,
        description="Internal character-response generation for the main backend.",
        lifespan=lifespan,
    )
    app.add_middleware(_BodyLimit, max_bytes=max_body)

    @app.exception_handler(APIError)
    async def api_error(request: Request, error: APIError):
        return _error(request, error.status, error.code, str(error), error.details,
                      error.retry_after)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, error: RequestValidationError):
        # Field names and reasons only: never echo what the visitor typed.
        details = [
            {"field": ".".join(str(p) for p in item["loc"][1:]) or "body", "reason": item["msg"]}
            for item in error.errors()
        ]
        return _error(request, 422, "invalid_request", "the request is not valid", details)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, error: HTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(error.status_code, "http_error")
        return _error(request, error.status_code, code, str(error.detail))

    @app.exception_handler(Exception)
    async def unexpected(request: Request, error: Exception):
        logger.exception("request_id=%s unexpected error", _request_id(request))
        return _error(request, 500, "internal_error", "unexpected error; see the service logs")

    @app.get("/health", response_model=Health)
    async def health():
        """The process is up. Says nothing about the model: see /ready."""
        return Health()

    @app.get("/ready", response_model=Ready, responses={503: {"model": Ready}})
    async def ready(request: Request):
        llm = request.app.state.llm
        local = llm.router.local
        checks = {"characters": bool(llm.npcs.ids())}
        if local is not None:
            checks["model_available"] = await local.health()
            checks["model_loaded"] = request.app.state.warm
        else:
            checks["cloud_configured"] = llm.router.cloud is not None
        ok = all(checks.values())
        body = Ready(
            status="ready" if ok else "not_ready",
            mode=llm.settings.mode,
            model=llm.settings.local_model if local else llm.settings.groq_model,
            checks=checks,
        )
        return JSONResponse(body.model_dump(), status_code=200 if ok else 503)

    @app.get("/api/v1/npcs", response_model=NPCList)
    async def npcs(request: Request):
        registry = request.app.state.llm.npcs
        profiles = [registry.get(npc_id, "fr") for npc_id in registry.ids()]
        return NPCList(npcs=[
            NPCSummary(id=p.id, name=p.name, role=p.role, version=p.version,
                       period_start=p.period_start, period_end=p.period_end)
            for p in profiles
        ])

    errors = {status: {"model": ErrorResponse} for status in (404, 413, 422, 502, 503, 504)}

    @app.post("/api/v1/generate", response_model=GenerateResponse, responses=errors)
    async def generate(body: GenerateRequest, request: Request):
        llm = request.app.state.llm
        started = time.perf_counter()
        task = asyncio.ensure_future(llm.generate(
            body.question,
            [p.for_module() for p in body.context],
            history=[turn.model_dump() for turn in body.history],
            language=body.language,
            npc_id=body.npc_id,
            use_cache=body.use_cache,
        ))
        try:
            response = await _await_or_cancel(task, request, deadline_s)
        except UnknownNPCError as error:
            raise APIError(404, "unknown_npc", f"no character {error.npc_id!r}",
                           {"available": error.available}) from error
        except ValueError as error:
            raise APIError(422, "invalid_request", str(error)) from error
        except AllProvidersFailed as error:
            raise _from_providers(error) from error
        except ConfigurationError as error:
            raise APIError(500, "configuration_error", str(error)) from error
        except LLMError as error:
            raise APIError(502, "provider_error", str(error)) from error
        if response is None:
            return Response(status_code=499)  # the caller has gone; nobody reads this
        elapsed = (time.perf_counter() - started) * 1000
        result = _to_api(response, _request_id(request), elapsed)
        logger.info(
            "request_id=%s status=200 npc=%s result=%s execution=%s cached=%s ms=%.0f "
            "tokens_in=%s tokens_out=%s",
            result.request_id, result.npc_id, result.status, result.execution, result.cached,
            elapsed, result.usage.input_tokens, result.usage.output_tokens,
        )  # never the question or the answer: they are visitors' words
        return result

    return app


async def _await_or_cancel(task: asyncio.Task, request: Request, deadline_s: float):
    """The result, or None if the caller hung up. Either way a caller who has stopped
    waiting stops the generation, so the model is free for the next visitor."""
    deadline = time.monotonic() + deadline_s
    try:
        while True:
            done, _ = await asyncio.wait({task}, timeout=0.25)
            if done:
                return task.result()
            if time.monotonic() > deadline:
                raise APIError(504, "deadline_exceeded", f"no answer within {deadline_s:g}s")
            if await request.is_disconnected():
                logger.info("request_id=%s caller disconnected", _request_id(request))
                return None
    finally:
        if not task.done():
            task.cancel()


async def _warm_up(app: FastAPI, retry_s: float) -> None:
    """Load the model in the background, waiting for it to be provisioned if needed."""
    llm = app.state.llm
    waiting = False
    while True:
        try:
            if await llm.router.local.health():
                started = time.perf_counter()
                await llm.warmup()
                app.state.warm = True
                logger.info("model %s ready after %.1fs", llm.settings.local_model,
                            time.perf_counter() - started)
                return
            if not waiting:
                logger.warning("model %s not available yet at %s",
                               llm.settings.local_model, llm.settings.ollama_url)
                waiting = True
        except LLMError as error:
            logger.warning("warm-up failed, will retry: %s", error)
        await asyncio.sleep(retry_s)


def _to_api(response: LLMResponse, request_id: str, elapsed_ms: float) -> GenerateResponse:
    metrics = response.metrics
    return GenerateResponse(
        text=response.text,
        npc_id=response.npc_id or "",
        npc_version=response.npc_version or "",
        status=response.status,
        model=response.model,
        provider=response.provider,
        mode=response.mode,
        execution=response.execution,
        language=response.language,
        cached=response.cached,
        latency_ms=round(elapsed_ms, 1),
        ttft_ms=None if metrics.ttft_ms is None else round(metrics.ttft_ms, 1),
        usage=Usage(input_tokens=metrics.input_tokens, output_tokens=metrics.output_tokens),
        sources=response.sources,
        unverified_numbers=response.unverified_numbers,
        finish_reason=response.finish_reason,
        fallback_reason=response.fallback_reason,
        request_id=request_id,
    )


def _configure_logging() -> None:
    package = logging.getLogger("museum_llm")
    if not package.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
        package.addHandler(handler)
    package.setLevel(os.getenv("AI_LOG_LEVEL", "INFO").upper())


app = create_app()
