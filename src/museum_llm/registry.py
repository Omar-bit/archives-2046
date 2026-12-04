"""NPC personalities loaded from JSON files, one file per character.

An optional _game.json holds rules shared by all of them.
Files are read once, validated and kept in memory. Everything happens on the local
disk, so resolving a personality never needs a network. See npcs/README.md.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from . import prompts
from .budget import estimate_tokens
from .errors import ConfigurationError, UnknownNPCError
from .types import GameRules, NPCProfile

DEFAULT_DIRECTORY = Path(__file__).parent / "npcs"

# Upper bound for the character part of the system prompt, in estimated tokens.
MAX_CHARACTER_TOKENS = 350
GAME_FILE = "_game.json"

_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")

_TEXT = ("name", "role", "background", "speaking_style", "tone", "knowledge_boundaries")
_LISTS = ("traits", "instructions")
_TRANSLATABLE = {*_TEXT, *_LISTS, "unknown_reply", "reminder"}
_REQUIRED = {"id", "version", "period", *_TEXT, *_LISTS}
_ALLOWED = _REQUIRED | {"unknown_reply", "reminder", "translations"}


class NPCRegistry:
    def __init__(self, directory: str | Path | None = None) -> None:
        self.directory = Path(directory) if directory else DEFAULT_DIRECTORY
        # {npc_id: {language: profile}}; "" holds the untranslated profile.
        self._profiles: dict[str, dict[str, NPCProfile]] | None = None
        self._game = GameRules()

    def load(self) -> None:
        """Read and validate every file. Safe to call again to pick up changes.

        If any file is invalid nothing is replaced and ConfigurationError is raised.
        """
        paths = sorted(
            p for p in self.directory.glob("*.json") if not p.name.startswith("_")
        )
        if not paths:
            raise ConfigurationError(f"no NPC files (*.json) in {self.directory}")
        loaded: dict[str, dict[str, NPCProfile]] = {}
        for path in paths:
            try:
                npc_id, variants = _parse(json.loads(path.read_text(encoding="utf-8")))
            except (OSError, ValueError, TypeError) as error:
                raise ConfigurationError(f"invalid NPC file {path.name}: {error}") from error
            if npc_id in loaded:
                raise ConfigurationError(f"{path.name}: duplicate NPC id {npc_id!r}")
            loaded[npc_id] = variants
        game = _game(self.directory / GAME_FILE)
        self._profiles, self._game = loaded, game

    def _all(self) -> dict[str, dict[str, NPCProfile]]:
        if self._profiles is None:
            self.load()
        return self._profiles

    @property
    def game(self) -> GameRules:
        self._all()
        return self._game

    def ids(self) -> list[str]:
        return sorted(self._all())

    def get(self, npc_id: str, language: str = "en") -> NPCProfile:
        """The personality in `language`, or its untranslated text if there is none."""
        variants = self._all().get(npc_id)
        if variants is None:
            raise UnknownNPCError(npc_id, self.ids())
        return variants.get(prompts.normalize_language(language), variants[""])


def _game(path: Path) -> GameRules:
    if not path.exists():
        return GameRules()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        data = {k: v for k, v in data.items() if not k.startswith("_")}
        for key in ("languages", "rules"):
            items = data.get(key, [])
            if not isinstance(items, list) or not all(isinstance(i, str) for i in items):
                raise ValueError(f"'{key}' must be a list of strings")
            data[key] = tuple(items)
        for key in ("max_reply_chars", "max_sentences", "max_output_tokens"):
            if data.get(key) is not None and not (type(data[key]) is int and data[key] > 0):
                raise ValueError(f"'{key}' must be a positive integer")
        return GameRules(**data)  # an unknown field raises TypeError
    except (OSError, ValueError, TypeError, AttributeError) as error:
        raise ConfigurationError(f"invalid {path.name}: {error}") from error


def _parse(data: Any) -> tuple[str, dict[str, NPCProfile]]:
    if not isinstance(data, dict):
        raise ValueError("the file must contain one JSON object")
    data = {k: v for k, v in data.items() if not k.startswith("_")}  # "_note" etc.
    if unknown := set(data) - _ALLOWED:
        raise ValueError(f"unknown field(s): {', '.join(sorted(unknown))}")
    if missing := _REQUIRED - set(data):
        raise ValueError(f"missing field(s): {', '.join(sorted(missing))}")

    npc_id = data["id"]
    if not isinstance(npc_id, str) or not _ID.fullmatch(npc_id):
        raise ValueError("'id' must use lowercase letters, digits, '_' or '-'")
    if not isinstance(data["version"], str) or not data["version"].strip():
        raise ValueError("'version' must be a non-empty string")
    period = data["period"]
    if (
        not isinstance(period, dict)
        or not all(type(period.get(k)) is int for k in ("start", "end"))
        or period["start"] > period["end"]
    ):
        raise ValueError("'period' must be {\"start\": year, \"end\": year} with start <= end")

    translations = data.get("translations", {})
    if not isinstance(translations, dict):
        raise ValueError("'translations' must be an object keyed by language code")
    variants: dict[str, NPCProfile] = {}
    for language, override in {"": {}, **translations}.items():
        if not isinstance(override, dict) or (bad := set(override) - _TRANSLATABLE):
            detail = ", ".join(sorted(bad)) if isinstance(override, dict) else "not an object"
            raise ValueError(f"translation {language!r}: cannot translate {detail}")
        profile = _profile({**data, **override})
        # The untranslated text is used with every language that has no translation.
        for target in [language] if language else ["en"]:
            size = estimate_tokens(prompts.character_block(profile, target))
            if size > MAX_CHARACTER_TOKENS:
                raise ValueError(
                    f"character description is about {size} tokens in {target!r}; "
                    f"shorten it below {MAX_CHARACTER_TOKENS}"
                )
        variants[language] = profile
    return npc_id, variants


def _profile(data: dict) -> NPCProfile:
    for key in _TEXT:
        # "tone" may be empty: filler costs tokens on every request.
        if not isinstance(data[key], str) or (key != "tone" and not data[key].strip()):
            raise ValueError(f"'{key}' must be a non-empty string")
    for key in _LISTS:
        if not isinstance(data[key], list) or not all(
            isinstance(item, str) and item.strip() for item in data[key]
        ):
            raise ValueError(f"'{key}' must be a list of non-empty strings")
    for key in ("unknown_reply", "reminder"):
        if not isinstance(data.get(key, ""), str):
            raise ValueError(f"'{key}' must be a string")
    return NPCProfile(
        id=data["id"],
        version=data["version"],
        name=data["name"],
        role=data["role"],
        background=data["background"],
        personality=", ".join(data["traits"]),
        speaking_style=data["speaking_style"],
        tone=data["tone"],
        instructions=tuple(data["instructions"]),
        knowledge_boundaries=data["knowledge_boundaries"],
        unknown_reply=data.get("unknown_reply", ""),
        reminder=data.get("reminder", ""),
        period_start=data["period"]["start"],
        period_end=data["period"]["end"],
    )
