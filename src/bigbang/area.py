"""A part of a world, to look at it closely."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .world import Cells


@dataclass(frozen=True)
class Area:
    """A rectangle around (x, y), in the coordinates of `World`."""

    x: int
    y: int
    width: int
    height: int

    @property
    def left(self) -> int:
        return self.x - self.width // 2

    @property
    def top(self) -> int:
        return self.bottom + self.height - 1

    @property
    def bottom(self) -> int:
        return self.y - self.height // 2

    def cut(self, cells: Cells) -> Cells:
        """The cells of this area as seen on a screen: highest row first."""
        size = len(cells)
        rows = (self.bottom + np.arange(self.height) + size // 2) % size
        columns = (self.left + np.arange(self.width) + size // 2) % size
        return cells[np.ix_(rows[::-1], columns)]


def whole_world(size: int) -> Area:
    return Area(0, 0, size, size)


def busiest_area(cells: Cells, width: int, height: int) -> Area:
    """Where the most cells are alive."""
    size = len(cells)
    # Sums of all rectangles at once: cumulative sums along both axes, over a
    # world continued beyond its edges.
    padded = np.pad(cells, ((0, height), (0, width)), mode="wrap").astype(np.int64)
    sums = np.pad(padded.cumsum(axis=0).cumsum(axis=1), ((1, 0), (1, 0)))
    counts = sums[height:, width:] - sums[:-height, width:] - sums[height:, :-width]
    counts = (counts + sums[:-height, :-width])[:size, :size]
    row, column = divmod(int(counts.argmax()), size)
    return Area(
        _centered(column + width // 2, size),
        _centered(row + height // 2, size),
        width,
        height,
    )


def _centered(position: int, size: int) -> int:
    """Row or column to coordinate, with the big bang at 0."""
    return position % size - size // 2
