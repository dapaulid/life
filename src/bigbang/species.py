"""Species: patterns that keep repeating their shape, at rest or on the move.

To find out what a pattern is, we put it alone into an empty world and watch.
If its first shape comes back, it belongs to a species. The species is the whole
cycle of shapes: a creature looks different from tick to tick.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum

import numpy as np

from .rule import NEIGHBORS, Rule
from .world import Cells

type Spot = tuple[int, int]  # x, y
type Shape = tuple[Spot, ...]  # sorted, moved so that the lowest x and y are 0

# Cells of a pattern may be this far apart. At 2, two cells still influence a
# common neighbor. 3 is measured: some creatures come apart for a moment, and in
# `creatures` at tick 1500 it assigns all cells instead of 85 %.
REACH = 3
# Give up beyond this. The longest period seen so far is 8, the largest 42 cells.
MAX_PERIOD = 120  # ticks
MAX_CELLS = 100
# In a denser world nearly everything is one single pattern.
MAX_DENSITY = 0.15


class SpeciesError(ValueError):
    """There are no species to be told apart in this world."""


class Fate(StrEnum):
    """What becomes of a pattern without a species when it is alone."""

    DIES = "dies"
    SETTLES = "turns into something else"
    UNSETTLED = "never repeats or gets too large"


@dataclass(frozen=True)
class Species:
    shape: Shape  # the smallest of the cycle, so that every phase gives the same
    period: int  # ticks
    dx: int  # cells per period
    dy: int
    min_cells: int
    max_cells: int

    @property
    def is_moving(self) -> bool:
        return (self.dx, self.dy) != (0, 0)

    @property
    def speed(self) -> float:
        """Cells per tick; 1 is as fast as anything can be."""
        return max(abs(self.dx), abs(self.dy)) / self.period


@dataclass(frozen=True)
class Sighting:
    pattern: list[Spot]
    kind: Species | Fate


class Observer:
    """Recognizes the species of one rule and remembers those seen before."""

    def __init__(self, rule: Rule) -> None:
        self._entries: list[int] = rule.entries.tolist()
        if self._entries[0]:
            raise SpeciesError("empty space does not stay empty with this rule")
        self._known: dict[Shape, Species | Fate] = {}

    def observe(self, cells: Cells) -> list[Sighting]:
        """What there is in a world, at this moment."""
        density = cells.mean()
        if density > MAX_DENSITY:
            raise SpeciesError(f"{density:.0%} of the cells are alive, too dense to see patterns")
        return [Sighting(pattern, self.identify(pattern)) for pattern in find_patterns(cells)]

    def identify(self, pattern: Iterable[Spot]) -> Species | Fate:
        spots = list(pattern)
        shape, _ = _shape_of(spots)
        if shape not in self._known:
            self._watch(shape)
        return self._known[shape]

    def advance(self, spots: Iterable[Spot]) -> list[Spot]:
        """One tick on an endless empty plane, where nothing wraps around."""
        indices: defaultdict[Spot, int] = defaultdict(int)
        for x, y in spots:
            for bit, (dx, dy) in enumerate(NEIGHBORS):
                indices[x - dx, y - dy] |= 1 << bit
        return [spot for spot, index in indices.items() if self._entries[index]]

    def _watch(self, first_shape: Shape) -> None:
        """Let it live alone until a shape comes back, and remember the result."""
        spots = list(first_shape)
        seen: set[Shape] = set()
        for tick in range(MAX_PERIOD + 1):
            if not spots or len(spots) > MAX_CELLS:
                self._known[first_shape] = Fate.UNSETTLED if spots else Fate.DIES
                return
            shape, (x, y) = _shape_of(spots)
            if shape == first_shape and tick > 0:
                sizes = [len(shape) for shape in seen]
                species = Species(min(seen), tick, x, y, min(sizes), max(sizes))
                self._known.update(dict.fromkeys(seen, species))
                return
            if shape in seen:
                self._known[first_shape] = Fate.SETTLES
                return
            seen.add(shape)
            spots = self.advance(spots)
        self._known[first_shape] = Fate.UNSETTLED


def find_patterns(cells: Cells) -> list[list[Spot]]:
    """Groups of living cells, in the coordinates of the world. A group across
    the edge stays in one piece, so its coordinates may lie beyond it."""
    size = len(cells)
    middle = size // 2
    unvisited = {(x - middle, y - middle) for y, x in np.argwhere(cells).tolist()}
    offsets = range(-REACH, REACH + 1)
    patterns = []
    for start in sorted(unvisited):
        if start not in unvisited:
            continue
        unvisited.remove(start)
        pattern = [start]
        for x, y in pattern:  # grows while we go through it
            for dx in offsets:
                for dy in offsets:
                    beyond = (x + dx, y + dy)
                    inside = _wrapped(beyond, size)
                    if inside in unvisited:
                        unvisited.remove(inside)
                        pattern.append(beyond)
        patterns.append(pattern)
    return patterns


def _wrapped(spot: Spot, size: int) -> Spot:
    middle = size // 2
    x, y = spot
    return (x + middle) % size - middle, (y + middle) % size - middle


def _shape_of(spots: list[Spot]) -> tuple[Shape, Spot]:
    """The shape, and where its lower left corner is."""
    left = min(x for x, _ in spots)
    bottom = min(y for _, y in spots)
    return tuple(sorted((x - left, y - bottom) for x, y in spots)), (left, bottom)
