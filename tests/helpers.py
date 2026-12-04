from museum_llm.errors import ProviderError
from museum_llm.providers.base import LLMProvider, ProviderChunk


class FakeProvider(LLMProvider):
    def __init__(
        self,
        name: str,
        parts=("Hello ", "visitor."),
        error: ProviderError | None = None,
        fail_after: int | None = None,
        finish_reason: str = "stop",
    ) -> None:
        self.name = name
        self.model = f"{name}-model"
        self.timeout_s = 5
        self.parts = parts
        self.error = error
        self.fail_after = fail_after
        self.finish_reason = finish_reason
        self.calls: list = []

    async def stream(self, messages, params):
        self.calls.append(list(messages))
        if self.error and self.fail_after is None:
            raise self.error
        for index, part in enumerate(self.parts):
            if index == self.fail_after:
                raise self.error
            yield ProviderChunk(delta=part)
        yield ProviderChunk(
            done=True, finish_reason=self.finish_reason, input_tokens=10, output_tokens=2
        )

    async def health(self):
        return self.error is None
