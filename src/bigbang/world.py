"""Simulates a world."""

from __future__ import annotations

import zlib
from collections.abc import Iterator
from enum import StrEnum

import numpy as np
import numpy.typing as npt

from .rule import NEIGHBORS, Rule
from .ticker import GROUP, Ticker

type Cells = npt.NDArray[np.uint8]

DEFAULT_SIZE = 256  # as in the player
MIN_SIZE = 3  # smaller, and a cell would be its own neighbor


class Start(StrEnum):
    BIG_BANG = "bigbang"
    INV_BANG = "invbang"


class World:
    """A square that wraps around at the edges.

    The big bang happens at (0, 0), x points right and y points up, so that a
    spot has the same coordinates in worlds of any size.
    """

    def __init__(self, rule: Rule, size: int = DEFAULT_SIZE, start: Start = Start.BIG_BANG) -> None:
        if size < MIN_SIZE:
            raise ValueError(f"a world must be at least {MIN_SIZE} cells wide, not {size}")
        self.rule = rule
        self.size = size
        self.tick = 0
        background = 1 if start is Start.INV_BANG else 0
        # Lowest row first, like the texture in the player.
        self.cells: Cells = np.full((size, size), background, dtype=np.uint8)
        self.cells[size // 2, size // 2] = 1 - background
        self._ticker = Ticker(rule) if size % GROUP == 0 else None

    def advance(self, ticks: int = 1) -> None:
        for _ in range(ticks):
            if self._ticker:
                self.cells = self._ticker.tick(self.cells)
            else:
                self.cells = self.rule.entries[rule_indices(self.cells)]
            self.tick += 1

    def frames(self, count: int) -> Iterator[Cells]:
        """The cells of this tick and the following ones, `count` in total."""
        for i in range(count):
            if i > 0:
                self.advance()
            yield self.cells

    @property
    def alive_count(self) -> int:
        return int(self.cells.sum())


def checksum(cells: Cells) -> str:
    """Tells whether two worlds have the same cells. The player writes it to its log,
    see web/player/src/moments.ts."""
    return f"{zlib.crc32(cells.tobytes()):08x}"


def rule_indices(cells: Cells) -> npt.NDArray[np.uint16]:
    """For every cell the index of its neighborhood in the rule. The simple way, for
    sizes the ticker cannot handle, and to check it."""
    size = len(cells)
    # A copied border replaces wrapping around for each of the neighbors.
    padded = np.pad(cells, 1, mode="wrap").astype(np.uint16)
    indices = np.zeros((size, size), dtype=np.uint16)
    for bit, (dx, dy) in enumerate(NEIGHBORS):
        indices += padded[1 + dy : size + 1 + dy, 1 + dx : size + 1 + dx] << bit
    return indices
