"""Labels: patterns get a color and pass it on to their descendants.

Exactly as in the player, so that Dani and Claude mean the same when they talk
about "the orange one". A label shows ancestry, not species.
"""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

from .rule import NEIGHBORS, Rule
from .world import DEFAULT_SIZE, Cells, Start, World

type Labels = npt.NDArray[np.uint8]
type Color = tuple[int, int, int]
type Frame = tuple[Cells, Labels]  # one tick

NO_LABEL = 0
# As LABEL_COLORS in web/player/main.js, checked by a test.
LABEL_COLORS: tuple[Color, ...] = (
    (255, 255, 255),  # white, no label
    (255, 0, 0),  # red, only given by a click in the player
    (0, 128, 0),  # green
    (255, 165, 0),  # orange
    (128, 0, 128),  # purple
    (210, 105, 30),  # brown
    (255, 255, 0),  # yellow
    (255, 192, 203),  # pink
)
_FIRST_LABEL = 2  # the labels from here on are given to the patterns in turn

# The votes for all labels fit into one number of 32 bits: at most 9 per label.
_BITS_PER_COUNT = 4
_COUNT_MASK = 2**_BITS_PER_COUNT - 1


class LabeledWorld(World):
    """A world whose living cells have labels, once half its size in ticks has
    passed: from then on it can meet itself across the edge."""

    def __init__(self, rule: Rule, size: int = DEFAULT_SIZE, start: Start = Start.BIG_BANG) -> None:
        super().__init__(rule, size, start)
        self.labels: Labels = np.full((size, size), NO_LABEL, dtype=np.uint8)

    def advance(self, ticks: int = 1) -> None:
        for _ in range(ticks):
            super().advance()
            self.labels = _inherit(self.labels, self.cells)
            if self.tick == self.size // 2:
                self.labels = _label_patterns(self.cells)

    def labeled_frames(self, count: int) -> list[Frame]:
        """This tick and the following ones, `count` in total."""
        return [(cells, self.labels) for cells in self.frames(count)]


def _inherit(labels: Labels, cells: Cells) -> Labels:
    """Every living cell takes the most frequent label of its neighborhood one
    tick ago, the lowest one if there are several."""
    size = len(cells)
    shifts = labels.astype(np.uint32) * _BITS_PER_COUNT
    votes = np.where(labels == NO_LABEL, np.uint32(0), np.uint32(1) << shifts)
    padded = np.pad(votes, 1, mode="wrap")
    totals = np.zeros((size, size), dtype=np.uint32)
    for dx, dy in NEIGHBORS:
        totals += padded[1 + dy : size + 1 + dy, 1 + dx : size + 1 + dx]

    result = np.full((size, size), NO_LABEL, dtype=np.uint8)
    highest = np.zeros((size, size), dtype=np.uint32)
    for label in range(1, len(LABEL_COLORS)):
        count = totals >> (label * _BITS_PER_COUNT) & _COUNT_MASK
        is_better = count > highest
        result[is_better] = label
        highest[is_better] = count[is_better]
    result[cells == 0] = NO_LABEL
    return result


def _label_patterns(cells: Cells) -> Labels:
    """Each connected pattern gets the next label. The order, lowest row first
    and from left to right, is that of `labelPatterns` in the player."""
    size = len(cells)
    labels = np.full((size, size), NO_LABEL, dtype=np.uint8)
    next_label = _FIRST_LABEL
    for row, column in np.argwhere(cells).tolist():
        if labels[row, column] != NO_LABEL:
            continue
        labels[row, column] = next_label
        to_visit = [(row, column)]
        while to_visit:
            y, x = to_visit.pop()
            for dx, dy in NEIGHBORS:
                spot = ((y + dy) % size, (x + dx) % size)
                if cells[spot] and labels[spot] == NO_LABEL:
                    labels[spot] = next_label
                    to_visit.append(spot)
        next_label = next_label + 1 if next_label + 1 < len(LABEL_COLORS) else _FIRST_LABEL
    return labels
