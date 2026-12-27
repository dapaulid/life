"""The worlds stored in this repo, found by name."""

from __future__ import annotations

import difflib
import json
import re
from dataclasses import dataclass
from pathlib import Path

from .rule import RULE_STRING_LENGTH, Rule
from .world import DEFAULT_SIZE, Start

ROOT = Path(__file__).parents[2]
FINDS = ROOT / "finds" / "all.jsonl"  # written by the search, one world per line

# The player keeps its examples in its source code. Reading them from there
# avoids a second list that would get out of date.
_PLAYER_EXAMPLE = re.compile(rf'"(\w+)"\s*:\s*"([\w.\-]{{{RULE_STRING_LENGTH}}})"')
_FIND_NAME = re.compile(r"find-(\d+)")


class UnknownWorldError(LookupError):
    """There is no world of this name."""


@dataclass(frozen=True)
class StoredWorld:
    name: str  # with its origin, e.g. "worlds/invbang/creatures"
    rule: Rule
    size: int = DEFAULT_SIZE
    start: Start = Start.BIG_BANG

    @property
    def short_name(self) -> str:
        return self.name.rsplit("/", 1)[-1]


def load_all(root: Path = ROOT) -> list[StoredWorld]:
    """All stored worlds. For a short name that exists several times the first
    one counts, so the saved worlds come first: only they know their start."""
    return [*_saved_worlds(root), *_player_examples(root), *_rules(root)]


def find(name: str, worlds: list[StoredWorld], finds: Path = FINDS) -> StoredWorld:
    """By full name, short name, rule string, or the number of a find like "find-12".
    Zeros in front of it may be left out."""
    for world in worlds:
        if world.name == name:
            return world
    for world in worlds:
        if world.short_name == name:
            return world
    if len(name) == RULE_STRING_LENGTH:
        return StoredWorld(name, Rule.decode(name))
    if (number := _FIND_NAME.fullmatch(name)) and finds.exists():
        for line in finds.read_text(encoding="utf-8").splitlines():
            world = json.loads(line)
            if world["name"] == find_name(int(number[1])):
                rule, start = Rule.decode(world["rule"]), Start(world["initial"])
                return StoredWorld(world["name"], rule, world["size"], start)
    known = {known for world in worlds for known in (world.name, world.short_name)}
    similar = difflib.get_close_matches(name, sorted(known), n=1)
    hint = f", did you mean {similar[0]!r}?" if similar else ""
    raise UnknownWorldError(f"no world or rule string {name!r}{hint}")


def find_name(number: int) -> str:
    """Zeros in front, so that files sort by number. A night brings thousands."""
    return f"find-{number:05}"


# --- Reading the files --------------------------------------------------------


def _saved_worlds(root: Path) -> list[StoredWorld]:
    folder = root / "data" / "worlds"
    worlds = []
    for path in sorted(folder.glob("*/*.json")):
        config = json.loads(path.read_text(encoding="utf-8"))
        if config["initial"] not in list(Start):
            continue  # a random start: a different world each time
        name = "worlds/" + path.relative_to(folder).with_suffix("").as_posix()
        rule = Rule.decode(config["rule"])
        worlds.append(StoredWorld(name, rule, int(config["size"]), Start(config["initial"])))
    return worlds


def _player_examples(root: Path) -> list[StoredWorld]:
    source = (root / "web" / "player" / "main.js").read_text(encoding="utf-8")
    examples = dict(_PLAYER_EXAMPLE.findall(source))
    return [StoredWorld(f"player/{name}", Rule.decode(text)) for name, text in examples.items()]


def _rules(root: Path) -> list[StoredWorld]:
    return [
        StoredWorld(f"rules/{path.stem}", Rule(json.loads(path.read_text("utf-8"))["array"]))
        for path in sorted((root / "data" / "rules").glob("*.json"))
    ]
