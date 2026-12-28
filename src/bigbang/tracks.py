"""Follows single things through a world, also those that change their shape.

`species.py` recognizes what comes back to its shape. What grows, winds or falls
apart never does, and is often the most interesting. Here a thing is whatever
goes on from tick to tick: a cell can only come from living cells next to it.

In many worlds nearly everything moves the same way, the stream. What does not
go with it is what catches the eye of a person (see docs/search.md), so the
stream can be separated from the rest.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from enum import StrEnum

import numpy as np

from .species import Shape, Spot, find_patterns
from .world import Cells

# Ticks between two looks at the stream. Many things blink with period 2 or 4.
STREAM_TICKS = 4
_STREAM_SAMPLES = 12
_MIN_STREAM_SHARE = 0.6  # of the cells; below, there is no main stream

# Part of a thing may look like the stream for a moment, then it seems to be gone.
_MAX_GAP = 3  # ticks


class End(StrEnum):
    ALIVE = "still there"
    GONE = "gone"
    MERGED = "merged"


@dataclass(frozen=True)
class Stream:
    dx: int  # in STREAM_TICKS
    dy: int
    share: float  # of the cells that go with it


@dataclass(frozen=True)
class Step:
    index: int  # of the frame
    spots: frozenset[Spot]
    shape: Shape
    x: float  # middle; goes on counting beyond the edge of the world
    y: float


@dataclass(eq=False)  # two things are never the same, even if they look alike
class Track:
    """One thing from its first to its last frame."""

    steps: list[Step] = field(default_factory=list)
    end: End = End.ALIVE

    @property
    def first(self) -> int:
        return self.steps[0].index

    @property
    def last(self) -> int:
        return self.steps[-1].index

    @property
    def duration(self) -> int:
        return self.last - self.first

    @property
    def velocity(self) -> tuple[float, float]:
        ticks = max(1, self.duration)
        first, last = self.steps[0], self.steps[-1]
        return (last.x - first.x) / ticks, (last.y - first.y) / ticks


def find_stream(frames: Sequence[Cells]) -> Stream | None:
    """How nearly everything moves, or None if there is no such common movement."""
    last = len(frames) - STREAM_TICKS - 1
    if last < 0:
        return None
    samples = np.unique(np.linspace(0, last, _STREAM_SAMPLES).astype(int)).tolist()
    reach = range(-STREAM_TICKS, STREAM_TICKS + 1)
    streams = [
        Stream(dx, dy, float(np.mean([_share_moved(frames, i, dx, dy) for i in samples])))
        for dx in reach
        for dy in reach
    ]
    best = max(streams, key=lambda stream: stream.share)
    return best if best.share >= _MIN_STREAM_SHARE else None


def split(frames: Sequence[Cells], stream: Stream) -> tuple[list[Cells], list[Cells]]:
    """What goes with the stream, and the rest. The first and last frames have
    no partner to compare with, there everything counts as stream."""
    inside, outside = [], []
    for i, cells in enumerate(frames):
        if STREAM_TICKS <= i < len(frames) - STREAM_TICKS:
            came = _moved(frames[i - STREAM_TICKS], stream.dx, stream.dy)
            goes_on = _moved(frames[i + STREAM_TICKS], -stream.dx, -stream.dy)
            rest = cells & (1 - came) & (1 - goes_on)
        else:
            rest = np.zeros_like(cells)
        inside.append(cells - rest)
        outside.append(rest)
    return inside, outside


def follow(frames: Sequence[Cells]) -> list[Track]:
    """All things in there. If one falls apart, the largest part goes on as the same."""
    follower = _Follower(len(frames[0]) if frames else 0)
    for index, cells in enumerate(frames):
        follower.add(index, cells)
    return follower.tracks


# --- Internals ----------------------------------------------------------------


class _Follower:
    def __init__(self, size: int) -> None:
        self.tracks: list[Track] = []
        self._size = size
        self._living: list[Track] = []
        self._owners: dict[Spot, tuple[Track, int]] = {}  # and the frame it was there

    def add(self, index: int, cells: Cells) -> None:
        patterns = find_patterns(cells)
        ancestors = [self._ancestors(pattern, index) for pattern in patterns]
        heirs = _heirs(ancestors)
        for number, pattern in enumerate(patterns):
            own = [track for track in ancestors[number].values() if heirs[id(track)] == number]
            if own:
                # when things meet, the largest one goes on
                track = max(own, key=lambda track: len(track.steps[-1].spots))
                for other in own:
                    if other is not track:
                        other.end = End.MERGED
                        self._living.remove(other)
            else:
                track = Track()
                self.tracks.append(track)
                self._living.append(track)
            self._extend(track, index, pattern)
        for track in [track for track in self._living if index - track.last > _MAX_GAP]:
            track.end = End.GONE
            self._living.remove(track)

    def _ancestors(self, pattern: list[Spot], index: int) -> _Ancestors:
        ancestors = _Ancestors()
        for x, y in pattern:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    owner = self._owners.get(self._wrapped(x + dx, y + dy))
                    if owner and index - owner[1] <= _MAX_GAP and owner[0].end is End.ALIVE:
                        ancestors.count(owner[0])
        return ancestors

    def _extend(self, track: Track, index: int, pattern: list[Spot]) -> None:
        xs, ys = [x for x, _ in pattern], [y for _, y in pattern]
        left, bottom = min(xs), min(ys)
        middle_x, middle_y = (left + max(xs)) / 2, (bottom + max(ys)) / 2
        if track.steps:
            before = track.steps[-1]
            middle_x = self._closest(middle_x, before.x)
            middle_y = self._closest(middle_y, before.y)
        spots = frozenset(self._wrapped(*spot) for spot in pattern)
        shape = tuple(sorted((x - left, y - bottom) for x, y in pattern))
        track.steps.append(Step(index, spots, shape, middle_x, middle_y))
        for spot in spots:
            self._owners[spot] = (track, index)

    def _closest(self, position: float, before: float) -> float:
        """The same position in the world, but without jumping at its edge."""
        return position + self._size * round((before - position) / self._size)

    def _wrapped(self, x: int, y: int) -> Spot:
        middle = self._size // 2
        return (x + middle) % self._size - middle, (y + middle) % self._size - middle


class _Ancestors:
    """The things a pattern comes from, with the number of contacts."""

    def __init__(self) -> None:
        self._tracks: dict[int, Track] = {}
        self.contacts: Counter[int] = Counter()

    def count(self, track: Track) -> None:
        self._tracks[id(track)] = track
        self.contacts[id(track)] += 1

    def values(self) -> list[Track]:
        return list(self._tracks.values())


def _heirs(ancestors: list[_Ancestors]) -> dict[int, int]:
    """For each thing the number of the pattern with the most contacts to it."""
    heirs: dict[int, int] = {}
    for number, candidate in enumerate(ancestors):
        for track, contacts in candidate.contacts.items():
            if track not in heirs or contacts > ancestors[heirs[track]].contacts[track]:
                heirs[track] = number
    return heirs


def _share_moved(frames: Sequence[Cells], index: int, dx: int, dy: int) -> float:
    later = frames[index + STREAM_TICKS]
    return int((_moved(frames[index], dx, dy) & later).sum()) / max(1, int(later.sum()))


def _moved(cells: Cells, dx: int, dy: int) -> Cells:
    return np.roll(cells, (dy, dx), axis=(0, 1))
