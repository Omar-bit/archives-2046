"""Typed errors raised by the module. The backend only needs to catch LLMError."""


class LLMError(Exception):
    """Base class for every error raised by museum_llm."""


class ConfigurationError(LLMError):
    """Invalid or missing configuration."""


class ProviderError(LLMError):
    """A provider answered with an error or an unreadable response."""


class ProviderUnavailable(ProviderError):
    """The provider could not be reached."""


class ProviderTimeout(ProviderError):
    """The provider did not answer in time."""


class ProviderRateLimited(ProviderError):
    """The provider refused the request because of rate limits."""

    def __init__(self, message: str, retry_after: float | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class AllProvidersFailed(LLMError):
    """No provider allowed by the current mode could produce an answer."""

    def __init__(self, errors: dict[str, ProviderError]) -> None:
        detail = "; ".join(f"{name}: {err}" for name, err in errors.items())
        super().__init__(f"All providers failed ({detail})")
        self.errors = errors


class UnknownNPCError(LLMError, ValueError):
    """No NPC has this id. Also a ValueError: it is a mistake in the request."""

    def __init__(self, npc_id: str, available: list[str]) -> None:
        super().__init__(f"unknown npc_id {npc_id!r}; available: {', '.join(available)}")
        self.npc_id = npc_id
        self.available = available


class ProviderBusy(ProviderUnavailable):
    """The local model stayed busy for longer than a request may queue."""


class ProviderEmptyAnswer(ProviderError):
    """The model finished without producing any text."""
