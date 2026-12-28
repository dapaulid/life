from __future__ import annotations

import numpy as np
import pytest

from bigbang.rule import RULE_SIZE, Rule
from bigbang.ticker import GROUP, Ticker
from bigbang.world import rule_indices


@pytest.mark.parametrize("size", [GROUP, 2 * GROUP, 64])
def test_same_cells_as_the_simple_way(size: int) -> None:
    rng = np.random.default_rng(size)
    for density in (0.02, 0.5, 0.98):
        rule = Rule(rng.integers(2, size=RULE_SIZE).tolist())
        ticker = Ticker(rule)
        cells = (rng.random((size, size)) < density).astype(np.uint8)
        for _ in range(20):
            expected = rule.entries[rule_indices(cells)]
            cells = ticker.tick(cells)
            assert np.array_equal(cells, expected)


def test_cells_may_be_a_part_of_a_larger_array() -> None:
    rng = np.random.default_rng(1)
    rule = Rule(rng.integers(2, size=RULE_SIZE).tolist())
    cells = rng.integers(2, size=(64, 64), dtype=np.uint8)[::2, ::2]
    assert np.array_equal(Ticker(rule).tick(cells), rule.entries[rule_indices(cells)])
