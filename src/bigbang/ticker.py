"""One tick, fast: four cells at a time.

The next state of four neighboring cells depends on a block of 3 rows with 6
cells, which is a number of 18 bits. So for each rule we prepare a table with
the answer for every such block. Looking things up takes most of the time, and
this way it happens only once for four cells. About 5 times faster than
`rule_indices` in `world.py`, which is the simple version and the reference.
"""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

from .rule import NEIGHBORS, Rule

GROUP = 4  # cells, the size of a world has to be a multiple of it
_ROW_BITS = GROUP + 2  # also the neighbors on both sides
_BLOCKS = 2 ** (3 * _ROW_BITS)
# Multiplying by it gathers the four cells of a word as bits in its highest byte.
_GATHER = np.uint32(0x01020408)
_GATHER_SHIFT = np.uint32(24)


class Ticker:
    def __init__(self, rule: Rule) -> None:
        small = rule.entries[_NEIGHBORHOODS]
        self._table = np.zeros(_BLOCKS, dtype=np.uint32)
        answers = self._table.view(np.uint8).reshape(_BLOCKS, GROUP)
        for cell in range(GROUP):
            answers[:, cell] = small[_BLOCK_PARTS[cell]]

    def tick(self, cells: npt.NDArray[np.uint8]) -> npt.NDArray[np.uint8]:
        cells = np.ascontiguousarray(cells)
        size = len(cells)
        groups = (cells.view(np.uint32) * _GATHER >> _GATHER_SHIFT).astype(np.uint8)
        rows = np.empty((size + 2, size // GROUP), dtype=np.uint8)
        rows[1:-1] = (
            np.roll(cells[:, GROUP - 1 :: GROUP], 1, axis=1)
            | groups << 1
            | np.roll(cells[:, ::GROUP], -1, axis=1) << (GROUP + 1)
        )
        rows[0], rows[-1] = rows[-2], rows[1]
        blocks = rows[:-2].astype(np.intp)
        blocks |= rows[1:-1].astype(np.intp) << _ROW_BITS
        blocks |= rows[2:].astype(np.intp) << (2 * _ROW_BITS)
        return self._table[blocks].view(np.uint8)


# --- The same for all rules ---------------------------------------------------


def _neighborhoods() -> npt.NDArray[np.uint16]:
    """For 3 x 3 cells, row by row from the lowest one, the index into the rule."""
    numbers = np.arange(2 ** len(NEIGHBORS))
    indices = np.zeros(len(numbers), dtype=np.uint16)
    for bit, (dx, dy) in enumerate(NEIGHBORS):
        indices |= ((numbers >> (3 * (dy + 1) + dx + 1) & 1) << bit).astype(np.uint16)
    return indices


def _block_part(cell: int) -> npt.NDArray[np.uint16]:
    """For every block the 3 x 3 cells around one of the four."""
    blocks = np.arange(_BLOCKS)
    part = np.zeros(_BLOCKS, dtype=np.uint16)
    for row in range(3):
        part |= ((blocks >> (row * _ROW_BITS + cell) & 0b111) << (3 * row)).astype(np.uint16)
    return part


_NEIGHBORHOODS = _neighborhoods()
_BLOCK_PARTS = [_block_part(cell) for cell in range(GROUP)]
