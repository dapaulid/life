"""Species: patterns that keep repeating their shape, at rest or on the move.

To find out what a pattern is, we put it alone into an empty world and watch.
If its first shape comes back, it belongs to a species. The species is the whole
cycle of shapes: a creature looks different from tick to tick.

A mother never repeats as a whole, because she leaves children behind. We find
her by finding her own shape again in what has become of her, next to the rest.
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
# So long a mother is watched after her first children. 2 let a false one pass.
MOTHER_PERIODS = 6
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
class Movement:
    period: int  # ticks
    dx: int  # cells per period
    dy: int

    @property
    def is_moving(self) -> bool:
        return (self.dx, self.dy) != (0, 0)

    @property
    def speed(self) -> float:
        """Cells per tick; 1 is as fast as anything can be."""
        return max(abs(self.dx), abs(self.dy)) / self.period

    @property
    def direction(self) -> str:
        parts = []
        if self.dx:
            parts.append(f"{abs(self.dx)} {'right' if self.dx > 0 else 'left'}")
        if self.dy:
            parts.append(f"{abs(self.dy)} {'up' if self.dy > 0 else 'down'}")
        return ", ".join(parts) or "none"


@dataclass(frozen=True)
class Species(Movement):
    shape: Shape  # the smallest of the cycle, so that every phase gives the same
    min_cells: int
    max_cells: int


@dataclass(frozen=True)
class Mother(Movement):
    """Leaves the same children behind in every period, forever."""

    children: tuple[Species, ...]  # of one period


type Kind = Species | Mother | Fate


@dataclass(frozen=True)
class Sighting:
    pattern: list[Spot]
    kind: Kind


@dataclass(frozen=True)
class _Phase:
    """A moment in which a creature consists of several patterns."""

    kind: Species | Mother
    spots: Shape  # of all of them, seen from the corner of the one we know


class Observer:
    """Recognizes the species of one rule and remembers those seen before."""

    def __init__(self, rule: Rule) -> None:
        self._entries: list[int] = rule.entries.tolist()
        if self._entries[0]:
            raise SpeciesError("empty space does not stay empty with this rule")
        self._known: dict[Shape, Kind] = {}
        self._phases: defaultdict[Shape, set[_Phase]] = defaultdict(set)

    def observe(self, cells: Cells) -> list[Sighting]:
        """What there is in a world, at this moment."""
        density = cells.mean()
        if density > MAX_DENSITY:
            raise SpeciesError(f"{density:.0%} of the cells are alive, too dense to see patterns")
        return self._recognize(find_patterns(cells), len(cells))

    def observe_plane(self, spots: Iterable[Spot]) -> list[Sighting]:
        """The same on an endless plane."""
        return self._recognize(_groups(spots), None)

    def identify(self, pattern: Iterable[Spot]) -> Kind:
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
        self._known[first_shape] = Fate.UNSETTLED  # unless we find out more
        spots = list(first_shape)
        history: list[list[Spot]] = []
        seen: dict[Shape, tuple[int, Spot]] = {}  # tick and corner
        returns: list[set[Spot]] = []  # per tick, where the first shape is again
        for tick in range(MAX_PERIOD + 1):
            if not spots:
                self._known[first_shape] = Fate.DIES
                return
            if len(spots) > MAX_CELLS:
                return
            shape, (x, y) = _shape_of(spots)
            if shape in seen:
                first_tick, (first_x, first_y) = seen[shape]
                self._known[first_shape] = Fate.SETTLES
                self._remember_species(history[first_tick:], x - first_x, y - first_y)
                return
            seen[shape] = tick, (x, y)
            returns.append(_find_alone(first_shape, spots))
            history.append(spots)
            if mother := self._find_mother(first_shape, history, returns):
                self._remember_mother(history[: mother.period], mother)
                return
            spots = self.advance(spots)

    def _find_mother(
        self, first_shape: Shape, history: list[list[Spot]], returns: list[set[Spot]]
    ) -> Mother | None:
        """Is her shape back now, with something left behind, and does it go on?"""
        period = len(history) - 1
        for dx, dy in sorted(returns[-1]) if period else []:
            spots = history[-1]
            for _ in range(MOTHER_PERIODS):
                spots, left_behind = self._pass_period(spots, period, dx, dy)
                if not left_behind:
                    break
            else:
                return self._describe_mother(spots, period, dx, dy)
        return None

    def _pass_period(
        self, spots: list[Spot], period: int, dx: int, dy: int
    ) -> tuple[list[Spot], list[Spot]]:
        """What becomes of a mother, and what is new. A mother has to add something
        and to leave the rest as it was, otherwise nothing counts as new. A pattern
        that only drags something along looks like a mother in the beginning."""
        before = _moved(spots, dx, dy)
        for _ in range(period):
            spots = self.advance(spots)
        return spots, list(set(spots) - before) if before < set(spots) else []

    def _describe_mother(self, spots: list[Spot], period: int, dx: int, dy: int) -> Mother | None:
        """In some phases a child is so close that her shape only comes back after
        several periods. The shortest one counts, so that she stays the same."""
        for shorter in range(1, period + 1):
            parts, rest = divmod(period, shorter)
            if rest or dx % parts or dy % parts:
                continue
            step = dx // parts, dy // parts
            _, left_behind = self._pass_period(spots, shorter, *step)
            if left_behind and (children := self._grow_up(left_behind)):
                return Mother(shorter, *step, tuple(children))
        return None

    def _grow_up(self, spots: list[Spot]) -> list[Species]:
        """The species that a mother has left behind, once all of them are recognizable."""
        for _ in range(MAX_PERIOD):
            kinds = [self.identify(group) for group in _groups(spots)]
            species = [kind for kind in kinds if isinstance(kind, Species)]
            if len(species) == len(kinds):
                return sorted(species, key=lambda kind: (kind.shape, kind.period))
            spots = self.advance(spots)
            if len(spots) > MAX_CELLS:
                break
        return []

    def _remember_species(self, cycle: list[list[Spot]], dx: int, dy: int) -> None:
        shapes = [_shape_of(spots)[0] for spots in cycle]
        sizes = [len(shape) for shape in shapes]
        species = Species(len(cycle), dx, dy, min(shapes), min(sizes), max(sizes))
        self._known.update(dict.fromkeys(shapes, species))
        for spots in cycle:
            self._remember_phase(species, spots)

    def _remember_mother(self, cycle: list[list[Spot]], mother: Mother) -> None:
        self._known[_shape_of(cycle[0])[0]] = mother
        for spots in cycle:
            # Children already recognizable are no longer a part of her.
            groups = [g for g in _groups(spots) if not isinstance(self.identify(g), Species)]
            self._remember_phase(mother, [spot for group in groups for spot in group])

    def _remember_phase(self, kind: Species | Mother, spots: list[Spot]) -> None:
        for group in _groups(spots):
            shape, (x, y) = _shape_of(group)
            seen_from_here = tuple(sorted((other_x - x, other_y - y) for other_x, other_y in spots))
            self._phases[shape].add(_Phase(kind, seen_from_here))

    def _recognize(self, patterns: list[list[Spot]], size: int | None) -> list[Sighting]:
        """Creatures that consist of several patterns at the moment become one again."""
        kinds = [self.identify(pattern) for pattern in patterns]
        owners = {
            _wrapped(spot, size): number
            for number, pattern in enumerate(patterns)
            for spot in pattern
        }
        sightings: dict[int, Sighting] = {}
        taken: set[int] = set()
        for number, (pattern, kind) in enumerate(zip(patterns, kinds, strict=True)):
            if not isinstance(kind, Fate) or number in taken:
                continue
            shape, (x, y) = _shape_of(pattern)
            for phase in self._phases.get(shape, ()):
                whole = [(x + dx, y + dy) for dx, dy in phase.spots]
                parts = {owners.get(_wrapped(spot, size), -1) for spot in whole}
                if -1 in parts or parts & taken:
                    continue
                if sum(len(patterns[part]) for part in parts) == len(whole):
                    taken |= parts
                    sightings[number] = Sighting(whole, phase.kind)
                    break
        for number, (pattern, kind) in enumerate(zip(patterns, kinds, strict=True)):
            if number not in taken:
                sightings[number] = Sighting(pattern, kind)
        return [sighting for _, sighting in sorted(sightings.items(), key=lambda item: item[0])]


def find_patterns(cells: Cells) -> list[list[Spot]]:
    """Groups of living cells, in the coordinates of the world. A group across
    the edge stays in one piece, so its coordinates may lie beyond it."""
    size = len(cells)
    middle = size // 2
    return _groups(((x - middle, y - middle) for y, x in np.argwhere(cells).tolist()), size)


def _groups(spots: Iterable[Spot], size: int | None = None) -> list[list[Spot]]:
    """Without a size on an endless plane."""
    unvisited = set(spots)
    offsets = range(-REACH, REACH + 1)
    groups = []
    for start in sorted(unvisited):
        if start not in unvisited:
            continue
        unvisited.remove(start)
        group = [start]
        for x, y in group:  # grows while we go through it
            for dx in offsets:
                for dy in offsets:
                    beyond = (x + dx, y + dy)
                    inside = _wrapped(beyond, size)
                    if inside in unvisited:
                        unvisited.remove(inside)
                        group.append(beyond)
        groups.append(group)
    return groups


def _moved(spots: Iterable[Spot], dx: int, dy: int) -> set[Spot]:
    return {(x + dx, y + dy) for x, y in spots}


def _find_alone(shape: Shape, spots: list[Spot]) -> set[Spot]:
    """How far the shape has to be moved to be a pattern of its own in there."""
    alive = set(spots)
    first_x, first_y = shape[0]
    offsets = range(-REACH, REACH + 1)
    found = set()
    for x, y in spots:
        dx, dy = x - first_x, y - first_y
        moved = _moved(shape, dx, dy)
        if not moved <= alive:
            continue
        others = alive - moved
        if not any(
            (x + near_x, y + near_y) in others
            for x, y in moved
            for near_x in offsets
            for near_y in offsets
        ):
            found.add((dx, dy))
    return found


def _wrapped(spot: Spot, size: int | None) -> Spot:
    if size is None:
        return spot
    middle = size // 2
    x, y = spot
    return (x + middle) % size - middle, (y + middle) % size - middle


def _shape_of(spots: list[Spot]) -> tuple[Shape, Spot]:
    """The shape, and where its lower left corner is."""
    left = min(x for x, _ in spots)
    bottom = min(y for _, y in spots)
    return tuple(sorted((x - left, y - bottom) for x, y in spots)), (left, bottom)
