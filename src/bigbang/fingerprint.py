"""Which small patterns does a world consist of? Tells if two worlds look alike.

Not how good a world is, only how different. For each of the 512 neighborhoods
(3 x 3 cells), the share of the places where it can be seen, early, later and
late. The same creatures give the same fingerprint, wherever they are.
"""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

from .rule import RULE_SIZE, Rule
from .world import DEFAULT_SIZE, Start, World, rule_indices

type Fingerprint = npt.NDArray[np.float32]  # one row per moment

MOMENTS = (300, 1000, 3000)  # ticks
_FRAMES = 8  # per moment, because things blink
_EMPTY = 0  # the neighborhood without a living cell


def take(rule: Rule) -> Fingerprint:
    """From the inv bang."""
    world = World(rule, DEFAULT_SIZE, Start.INV_BANG)
    rows = []
    for tick in MOMENTS:
        world.advance(tick - world.tick)
        counts = np.zeros(RULE_SIZE)
        for cells in world.frames(_FRAMES):
            counts += np.bincount(rule_indices(cells).ravel(), minlength=RULE_SIZE)
        counts[_EMPTY] = 0
        rows.append(counts / max(1, counts.sum()))
    return np.array(rows, dtype=np.float32)


def distances(fingerprint: Fingerprint, others: npt.NDArray[np.float32]) -> npt.NDArray[np.float32]:
    """To each of the others, from 0 (the same patterns) to 1 (none in common)."""
    return np.abs(others - fingerprint).sum(axis=2).mean(axis=1) / 2
