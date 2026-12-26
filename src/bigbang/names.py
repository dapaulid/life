"""Names and colors that we have given to species, in data/species/."""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from .library import ROOT
from .rule import Rule
from .species import Fate, Kind, Mother, Observer, Species, Spot

FOLDER = ROOT / "data" / "species"

_ALIVE = "#"


@dataclass(frozen=True)
class Name:
    text: str
    color: str  # one of species_colors.COLORS


def load(rule: Rule, observer: Observer, folder: Path = FOLDER) -> dict[Kind, Name]:
    """The names for the species of this rule. A file holds one shape of each,
    any one of its cycle: what it belongs to is recognized again."""
    names: dict[Kind, Name] = {}
    for path in sorted(folder.glob("*.json")):
        content = json.loads(path.read_text(encoding="utf-8"))
        if content["rule"] != rule.encode():
            continue
        for species in content["species"]:
            kind = observer.identify(_spots(species["shape"]))
            names[kind] = Name(species["name"], species["color"])
    return names


def describe(kind: Kind, names: Mapping[Kind, Name]) -> str:
    """The name, or what we know about it."""
    if kind in names:
        return names[kind].text
    match kind:
        case Species():
            cells = str(kind.min_cells)
            if kind.max_cells > kind.min_cells:
                cells += f"-{kind.max_cells}"
            return f"{cells} cells, period {kind.period}, movement {kind.direction}"
        case Mother():
            return f"mother, period {kind.period}, movement {kind.direction}"
        case Fate():
            return "not recognized"


def _spots(rows: list[str]) -> list[Spot]:
    """From a drawing, highest row first."""
    return [
        (x, y)
        for y, row in enumerate(reversed(rows))
        for x, character in enumerate(row)
        if character == _ALIVE
    ]
