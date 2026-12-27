from __future__ import annotations

import numpy as np
import pytest

from bigbang.random_rules import MIRRORED, random_rule
from bigbang.world import Start, World


def test_same_seed_same_rule() -> None:
    assert random_rule(np.random.default_rng(1)) == random_rule(np.random.default_rng(1))


@pytest.mark.parametrize("seed", range(5))
def test_mirrored_rules_make_mirrored_worlds(seed: int) -> None:
    world = World(random_rule(np.random.default_rng(seed), breaks=0), 65, Start.INV_BANG)
    world.advance(30)
    assert np.array_equal(world.cells, world.cells[:, ::-1])


@pytest.mark.parametrize("breaks", [None, 0, 1, 8])
def test_empty_and_full_space_stay(breaks: int | None) -> None:
    entries = random_rule(np.random.default_rng(3), breaks).entries
    assert (entries[0], entries[-1]) == (0, 1)


def test_number_of_breaks() -> None:
    entries = random_rule(np.random.default_rng(4), breaks=1).entries
    assert (entries != entries[MIRRORED]).sum() == 2  # the entry and its mirror image differ
