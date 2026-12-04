"""Configuration, read from environment variables. See .env.example."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, field, fields

from .errors import ConfigurationError

MODES = ("local", "cloud", "hybrid")

DEFAULT_LOCAL_MODEL = "qwen3:4b-instruct-2507-q4_K_M"


@dataclass(frozen=True)
class Settings:
    mode: str = "local"
    npc_dir: str | None = None  # folder of NPC JSON files; default: the packaged ones

    # Local inference (Ollama)
    local_model: str = DEFAULT_LOCAL_MODEL
    ollama_url: str = "http://127.0.0.1:11434"
    num_ctx: int = 4096
    keep_alive: str = "30m"
    num_thread: int | None = None
    num_gpu: int | None = None  # 0 forces CPU
    max_concurrency: int = 1

    # Cloud inference (Groq)
    groq_api_key: str | None = field(default=None, repr=False)
    groq_model: str = "openai/gpt-oss-20b"
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_reasoning_effort: str = "low"
    cloud_cooldown_s: float = 60.0

    # Generation
    temperature: float = 0.0  # measured: best and repeatable
    top_p: float = 0.9
    max_output_tokens: int = 300
    seed: int | None = None
    top_k: int | None = None  # local only; None keeps the model's default
    repeat_penalty: float | None = None  # local only
    # Swap an answer containing figures found in none of the inputs for the NPC's
    # "I do not know" line.
    replace_unverified: bool = True

    # Timeouts (seconds)
    connect_timeout_s: float = 3.0
    local_timeout_s: float = 180.0
    cloud_timeout_s: float = 20.0
    queue_timeout_s: float = 30.0  # longest wait for the local model before giving up
    local_retries: int = 1  # after a dropped connection or an empty answer

    # Process the shared instructions once at start-up, so the first visitor waits less.
    prime_on_warmup: bool = True

    # Prompt budget (estimated tokens)
    context_token_budget: int = 1600
    history_token_budget: int = 600
    max_history_messages: int = 8

    # Response cache
    cache_enabled: bool = True
    cache_max_entries: int = 256
    cache_ttl_s: float = 3600.0

    def __post_init__(self) -> None:
        if self.mode not in MODES:
            raise ConfigurationError(f"mode must be one of {MODES}, got {self.mode!r}")
        if self.mode == "cloud" and not self.groq_api_key:
            raise ConfigurationError("cloud mode requires GROQ_API_KEY")
        if self.max_concurrency < 1:
            raise ConfigurationError("max_concurrency must be at least 1")
        needed = self.context_token_budget + self.history_token_budget + self.max_output_tokens
        if needed >= self.num_ctx:
            raise ConfigurationError(
                f"num_ctx={self.num_ctx} is too small for the context, history and output "
                f"budgets ({needed} tokens) plus the system prompt"
            )

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None, **overrides) -> Settings:
        """Read MUSEUM_LLM_<FIELD> variables, plus OLLAMA_URL and GROQ_API_KEY."""
        env = os.environ if env is None else env
        values: dict[str, object] = {}
        for item in fields(cls):
            raw = env.get(f"MUSEUM_LLM_{item.name.upper()}")
            if raw is None and item.name in ("ollama_url", "groq_api_key"):
                raw = env.get(item.name.upper())
            if raw is None or raw == "":
                continue
            kind = str(item.type)
            try:
                if kind.startswith("bool"):
                    values[item.name] = raw.strip().lower() in ("1", "true", "yes", "on")
                elif kind.startswith("int"):
                    values[item.name] = int(raw)
                elif kind.startswith("float"):
                    values[item.name] = float(raw)
                else:
                    values[item.name] = raw.strip()
            except ValueError as exc:
                raise ConfigurationError(f"invalid value for {item.name}: {raw!r}") from exc
        values.update(overrides)
        return cls(**values)
