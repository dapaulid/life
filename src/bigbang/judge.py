"""Is a world worth a look? Decides without Dani, so that a search can run alone.

A find has room (few living cells) and a long story: it takes long until it
repeats. How this was measured is in docs/search.md. Most rules fail early in a
small world, which is cheap. The rest is looked at in the size of the player,
because a small world hides a lot: at 128 no mother was found, at 256 several.
"""

from __future__ import annotations

import time
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum
from math import gcd

from .bands import has_bands
from .cycle import CycleFinder
from .rule import NEIGHBORS, Rule
from .species import Mother, Observer, Species, SpeciesError, Spot
from .world import DEFAULT_SIZE, Start, World

SMALL_SIZE = 128
# Until then the big bang has not gone around the small world, so if it
# repeats already, it does so in a world of any size.
BEFORE_WRAPPING = SMALL_SIZE // 2 - 1  # ticks
MAX_YOUNG_ALIVE = 0.3  # share of the cells
YOUNG_TICK = 150
ROOM_TICKS = (300, 600)
MAX_ALIVE = 0.05  # `creatures` has 1 to 2 %, "Clouds" 6 %

MIN_STORY = 1000  # ticks; only 10 of 427 worlds with room reach it
MAX_STORY = 5000  # we do not wait longer, also for the period to be over

SPECIES_TICKS = (300, MIN_STORY)
# Recognizing species may take minutes. The slow worlds are not the bad ones.
MAX_SPECIES_SECONDS = 15.0
MIN_RECOGNIZED = 0.5  # share of the cells


class Outcome(StrEnum):
    """How far a rule came."""

    # dies, repeats at once, gets crowded in the small world, or cannot have creatures
    DULL = "dull"
    CROWDED = "crowded"
    SHORT = "short story"
    FIND = "find"


class Category(StrEnum):
    """What lives there, in the order of the album."""

    MOTHERS = "mothers"
    DIRECTIONS = "several-directions"
    SPEEDS = "several-speeds"
    ONE_WAY = "one-way"
    RESTING = "resting"
    UNKNOWN = "unknown"
    BANDS = "bands"


@dataclass(frozen=True)
class Life:
    """The species seen in a world."""

    category: Category
    species: int = 0
    mothers: int = 0
    velocities: int = 0  # different ones, also standing still
    directions: int = 0  # different ones, only of what moves


@dataclass(frozen=True)
class Verdict:
    outcome: Outcome
    story: int | None = None  # ticks until it repeats, None if longer than MAX_STORY
    alive: float = 0.0  # share of the cells at tick MIN_STORY
    life: Life | None = None  # only of finds


def judge(rule: Rule, *, with_life: bool = True) -> Verdict:
    """What becomes of the inv bang with this rule? Describing the life takes longest."""
    if not can_have_creatures(rule) or not _has_room_when_small(rule):
        return Verdict(Outcome.DULL)
    world = World(rule, DEFAULT_SIZE, Start.INV_BANG)
    finder = CycleFinder(world)
    if finder.run(MIN_STORY):
        return Verdict(Outcome.SHORT)
    alive = _share_alive(world)
    if alive > MAX_ALIVE:
        return Verdict(Outcome.CROWDED)
    cycle = finder.run(MAX_STORY)
    if cycle and cycle.start < MIN_STORY:
        return Verdict(Outcome.SHORT)
    life = describe_life(rule) if with_life else None
    return Verdict(Outcome.FIND, cycle.start if cycle else None, alive, life)


def can_have_creatures(rule: Rule) -> bool:
    """False if every pattern in an empty world grows forever, whatever it is.

    Say a lone cell gives birth at its upper right. The rightmost cell in the top
    row of any pattern is alone for the place at its upper right, so the pattern
    gets one row higher and one column wider there, tick by tick. With one such
    corner, creatures have to fly along at full speed. With a second one the
    pattern is pulled apart, and nothing can stay as large as it is.
    """
    return int(rule.entries[_LONE_CORNERS].sum()) < 2


def describe_life(rule: Rule, max_seconds: float = MAX_SPECIES_SECONDS) -> Life:
    if has_bands(rule):
        return Life(Category.BANDS)  # recognizing species there takes long and finds little
    observer = _HurriedObserver(rule, max_seconds)
    world = World(rule, DEFAULT_SIZE, Start.INV_BANG)
    kinds: set[Species | Mother] = set()
    cells = recognized = 0
    for tick in SPECIES_TICKS:
        world.advance(tick - world.tick)
        try:
            sightings = observer.observe(world.cells)
        except SpeciesError:
            continue  # still too crowded, later there may be more room
        except _TooSlowError:
            break  # what we have seen before still counts
        for sighting in sightings:
            cells += len(sighting.pattern)
            if isinstance(sighting.kind, Species | Mother):
                recognized += len(sighting.pattern)
                kinds.add(sighting.kind)
    is_recognized = recognized > MIN_RECOGNIZED * cells
    mothers = sum(isinstance(kind, Mother) for kind in kinds)
    velocities = {(kind.dx / kind.period, kind.dy / kind.period) for kind in kinds}
    directions = {
        (kind.dx // gcd(kind.dx, kind.dy), kind.dy // gcd(kind.dx, kind.dy))
        for kind in kinds
        if kind.is_moving
    }
    category = _category(kinds, len(directions), is_recognized)
    return Life(category, len(kinds) - mothers, mothers, len(velocities), len(directions))


# --- Internals ----------------------------------------------------------------

# Entries of the rule for a place whose only living neighbor is a diagonal one.
_LONE_CORNERS = [1 << bit for bit, (dx, dy) in enumerate(NEIGHBORS) if dx and dy]


class _TooSlowError(Exception):
    pass


class _HurriedObserver(Observer):
    """Gives up after some time."""

    def __init__(self, rule: Rule, max_seconds: float) -> None:
        super().__init__(rule)
        self._end = time.monotonic() + max_seconds

    def advance(self, spots: Iterable[Spot]) -> list[Spot]:
        if time.monotonic() > self._end:
            raise _TooSlowError
        return super().advance(spots)


def _has_room_when_small(rule: Rule) -> bool:
    world = World(rule, SMALL_SIZE, Start.INV_BANG)
    if CycleFinder(world).run(BEFORE_WRAPPING):
        return False
    world.advance(YOUNG_TICK - world.tick)
    if _share_alive(world) > MAX_YOUNG_ALIVE:
        return False
    for tick in ROOM_TICKS:
        world.advance(tick - world.tick)
        if not 0 < _share_alive(world) <= MAX_ALIVE:
            return False
    return True


def _share_alive(world: World) -> float:
    return world.alive_count / world.cells.size


def _category(kinds: set[Species | Mother], directions: int, is_recognized: bool) -> Category:
    if any(isinstance(kind, Mother) for kind in kinds):
        return Category.MOTHERS
    if directions > 1:
        return Category.DIRECTIONS
    if not is_recognized:
        return Category.UNKNOWN
    if len({kind.speed for kind in kinds if kind.is_moving}) > 1:
        return Category.SPEEDS
    return Category.ONE_WAY if directions else Category.RESTING
