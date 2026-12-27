from __future__ import annotations

import numpy as np
import pytest

from bigbang.bands import band_share, has_bands
from bigbang.rule import Rule

# From the first finds: a world of stripes, and two that Dani likes with triangles
STRIPES = "M0M08009008kww110U1e08800w60Aa06o8100ipo010084J1wOh000A00100041g0og19o008hyc9c8w0G0aw2"
TADPOLES = "0d1EJw8IFx0w061F2M2wuzjbfHycz27i21000A848216021q4UJwyPibaGWbz22a60004x8092MpiUk0N0kA43"
WILD_FRACTAL = (
    "0140000w1Ao2000004oA00h80o3xgw00083ww4000ig04040208w001cxd0g0h114800z00gw2wc9c40480402"
)


def test_share_in_closed_rows() -> None:
    cells = np.zeros((64, 64), dtype=np.uint8)
    assert band_share(cells) == 0
    cells[10, ::4] = 1  # 16 cells around the world
    cells[40, :16] = 1  # 16 cells that end somewhere
    assert band_share(cells) == 0.5
    assert band_share(cells.T) == 0


@pytest.mark.parametrize(
    ("rule", "expected"), [(STRIPES, True), (TADPOLES, False), (WILD_FRACTAL, False)]
)
def test_stripes_are_not_triangles(rule: str, expected: bool) -> None:
    assert has_bands(Rule.decode(rule)) is expected
