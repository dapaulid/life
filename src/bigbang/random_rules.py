"""Random rules to search in, also ones that treat left and right alike."""

from __future__ import annotations

import numpy as np

from .rule import NEIGHBORS, RULE_SIZE, Rule


def _mirrored(index: int) -> int:
    """The entry for the same neighborhood with left and right swapped."""
    return sum(
        1 << NEIGHBORS.index((-dx, dy))
        for bit, (dx, dy) in enumerate(NEIGHBORS)
        if index >> bit & 1
    )


MIRRORED = np.array([_mirrored(index) for index in range(RULE_SIZE)])
_LOPSIDED = np.flatnonzero(np.arange(RULE_SIZE) != MIRRORED)


def random_rule(rng: np.random.Generator, breaks: int | None = None) -> Rule:
    """Empty space stays empty, and full space full, as needed for the inv bang.

    With a number of breaks, left and right are alike except for so many entries.
    """
    entries = (rng.random(RULE_SIZE) < rng.random()).astype(int)
    if breaks is not None:
        entries = entries[np.minimum(np.arange(RULE_SIZE), MIRRORED)]
        entries[rng.choice(_LOPSIDED, breaks, replace=False)] ^= 1
    entries[0], entries[-1] = 0, 1
    return Rule(entries.tolist())
