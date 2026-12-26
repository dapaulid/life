"""Colors that show the species, not the ancestry as those of the player do."""

from __future__ import annotations

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from .labels import Color, Frame, Labels
from .names import load
from .rule import Rule
from .species import Fate, Kind, Mother, Observer, Species
from .world import Cells

# Strong colors, easy to tell from white.
COLORS: dict[str, Color] = {
    "yellow": (255, 225, 0),
    "orange": (255, 135, 0),
    "green": (0, 170, 0),
    "blue": (50, 110, 255),
    "red": (240, 30, 30),
    "cyan": (0, 200, 210),
    "brown": (150, 85, 30),
}
_UNKNOWN = "white"
_OTHERS = "purple"  # species for which no color is left
_PALETTE: dict[str, Color] = {_UNKNOWN: (255, 255, 255), _OTHERS: (165, 60, 200), **COLORS}
_NUMBERS = {color: number for number, color in enumerate(_PALETTE)}

PALETTE = tuple(_PALETTE.values())


@dataclass(frozen=True)
class ColoredFilm:
    frames: list[Frame]  # with numbers of PALETTE instead of labels
    legend: list[tuple[int, str, str]]  # number, color, what it stands for


def color(rule: Rule, worlds: Sequence[Cells]) -> ColoredFilm:
    """Named species have their fixed color, the most frequent others get the rest."""
    observer = Observer(rule)
    names = load(rule, observer)
    observed = [observer.observe(cells) for cells in worlds]
    counts = Counter(sighting.kind for sightings in observed for sighting in sightings)
    colors = {kind: name.color for kind, name in names.items()}
    free = [color for color in COLORS if color not in colors.values()]
    unnamed = [k for k, _ in counts.most_common() if k not in names and not isinstance(k, Fate)]
    colors.update(zip(unnamed, free, strict=False))

    frames = []
    for cells, sightings in zip(worlds, observed, strict=True):
        size = len(cells)
        numbers: Labels = np.zeros((size, size), dtype=np.uint8)
        for sighting in sightings:
            default = _UNKNOWN if isinstance(sighting.kind, Fate) else _OTHERS
            number = _NUMBERS[colors.get(sighting.kind, default)]
            for x, y in sighting.pattern:
                numbers[(y + size // 2) % size, (x + size // 2) % size] = number
        frames.append((cells, numbers))

    legend = [
        (_NUMBERS[color], color, names[kind].text if kind in names else describe(kind))
        for kind, color in colors.items()
    ]
    legend += [
        (_NUMBERS[_OTHERS], _OTHERS, "other species"),
        (_NUMBERS[_UNKNOWN], _UNKNOWN, "not recognized"),
    ]
    return ColoredFilm(frames, legend)


def describe(kind: Kind) -> str:
    match kind:
        case Species():
            cells = str(kind.min_cells)
            if kind.max_cells > kind.min_cells:
                cells += f"-{kind.max_cells}"
            return f"{cells} cells, period {kind.period}, movement {kind.direction}"
        case Mother():
            return f"mother, period {kind.period}, movement {kind.direction}"
        case Fate():
            return kind.value
