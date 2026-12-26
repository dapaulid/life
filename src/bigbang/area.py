"""A part of a world, to look at it closely."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .world import Cells


@dataclass(frozen=True)
class Area:
    """A square around (x, y), in the coordinates of `World`."""

    x: int
    y: int
    width: int

    @property
    def left(self) -> int:
        return self.x - self.width // 2

    @property
    def top(self) -> int:
        return self.bottom + self.width - 1

    @property
    def bottom(self) -> int:
        return self.y - self.width // 2

    def cut(self, cells: Cells) -> Cells:
        """The cells of this area as seen on a screen: highest row first."""
        size = len(cells)
        offsets = np.arange(self.width) + size // 2
        rows = (self.bottom + offsets) % size
        columns = (self.left + offsets) % size
        return cells[np.ix_(rows[::-1], columns)]


def whole_world(size: int) -> Area:
    return Area(0, 0, size)


def busiest_area(cells: Cells, width: int) -> Area:
    """Where the most cells are alive."""
    size = len(cells)
    # Sums of all squares at once: cumulative sums along both axes, over a world
    # continued beyond its edges.
    padded = np.pad(cells, ((0, width), (0, width)), mode="wrap").astype(np.int64)
    sums = np.pad(padded.cumsum(axis=0).cumsum(axis=1), ((1, 0), (1, 0)))
    counts = sums[width:, width:] - sums[:-width, width:] - sums[width:, :-width]
    counts = (counts + sums[:-width, :-width])[:size, :size]
    row, column = divmod(int(counts.argmax()), size)
    return Area(
        _centered(column + width // 2, size),
        _centered(row + width // 2, size),
        width,
    )


def _centered(position: int, size: int) -> int:
    """Row or column to coordinate, with the big bang at 0."""
    return position % size - size // 2
