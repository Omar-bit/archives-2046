"""In-memory response cache (LRU with expiry).

The key is a hash of everything that influences the answer: the exact messages sent
to the model (which contain the NPC, language, retrieved context, history and
question), the generation parameters and the models in use.
"""

from __future__ import annotations

import hashlib
import json
import time
from collections import OrderedDict
from collections.abc import Callable, Sequence
from dataclasses import asdict

from .types import GenerationParams, LLMResponse, Message


def cache_key(messages: Sequence[Message], params: GenerationParams, *extra: object) -> str:
    payload = json.dumps(
        [[m.to_dict() for m in messages], asdict(params), [str(e) for e in extra]],
        ensure_ascii=False,
        sort_keys=True,
    )
    return hashlib.sha256(payload.encode()).hexdigest()


class ResponseCache:
    def __init__(
        self,
        max_entries: int = 256,
        ttl_s: float = 3600.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.max_entries = max_entries
        self.ttl_s = ttl_s
        self._clock = clock
        self._entries: OrderedDict[str, tuple[float, LLMResponse]] = OrderedDict()
        self.hits = 0
        self.misses = 0

    def get(self, key: str) -> LLMResponse | None:
        entry = self._entries.get(key)
        if entry is None or entry[0] < self._clock():
            self._entries.pop(key, None)
            self.misses += 1
            return None
        self._entries.move_to_end(key)
        self.hits += 1
        return entry[1]

    def put(self, key: str, response: LLMResponse) -> None:
        if self.max_entries <= 0:
            return
        self._entries[key] = (self._clock() + self.ttl_s, response)
        self._entries.move_to_end(key)
        while len(self._entries) > self.max_entries:
            self._entries.popitem(last=False)

    def clear(self) -> None:
        self._entries.clear()

    def __len__(self) -> int:
        return len(self._entries)
