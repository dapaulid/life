"""Bands: stripes that lie around the whole world. They dominate many random
worlds, and the recognition of species gets lost in them, because everything
there touches everything else.

Measured with the first 69 finds, see docs/search.md.
"""

from __future__ import annotations

import numpy as np

from .rule import Rule
from .world import DEFAULT_SIZE, Cells, Start, World

BAND_TICKS = (600, 1000, 2000, 3000)
MIN_BANDS = 0.5  # share of the living cells that is in bands
# With bands in both directions it is a grid or simply full, and no longer striped.
MAX_CROSSING = 0.05
MAX_GAP = 32  # cells without life in a line that still counts as closed


def has_bands(rule: Rule, start: Start = Start.INV_BANG) -> bool:
    world = World(rule, DEFAULT_SIZE, start)
    shares = []
    for tick in BAND_TICKS:
        world.advance(tick - world.tick)
        shares.append((band_share(world.cells), band_share(world.cells.T)))
    crossing, bands = sorted(float(share) for share in np.mean(shares, axis=0))
    return bands >= MIN_BANDS and crossing <= MAX_CROSSING


def band_share(cells: Cells) -> float:
    """Which part of the living cells is in rows that are closed around the world?"""
    alive = cells != 0
    if not alive.any():
        return 0.0
    # with the neighbor rows, because bands may wobble by a cell
    thick = alive | np.roll(alive, 1, axis=0) | np.roll(alive, -1, axis=0)
    is_closed = np.array([_largest_gap(row) <= MAX_GAP for row in thick])
    return float(alive[is_closed].sum() / alive.sum())


def _largest_gap(row: Cells) -> int:
    places = np.flatnonzero(row)
    if len(places) == 0:
        return len(row)
    return int(np.diff(places, append=places[0] + len(row)).max())
