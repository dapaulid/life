from __future__ import annotations

import numpy as np

from bigbang.area import Area, whole_world
from bigbang.views import magnifier, trail


def single_cell(x: int, y: int) -> np.ndarray:
    cells = np.zeros((8, 8), dtype=np.uint8)
    cells[y + 4, x + 4] = 1
    return cells


def test_magnifier_shows_ticks_side_by_side() -> None:
    text = magnifier.render([single_cell(0, 1), single_cell(1, 0)], 7, Area(0, 0, 4))
    assert text.splitlines() == [
        "     tick 7   tick 8",
        "     -2 1     -2 1",
        " 1   ..#.     ....",
        " 0   ....     ...#",
        "-1   ....     ....",
        "-2   ....     ....",
    ]


def test_magnifier_starts_a_new_line_when_full() -> None:
    text = magnifier.render([np.zeros((64, 64), dtype=np.uint8)] * 3, 0, Area(0, 0, 50))
    first, second = text.split("\n\n")
    assert "tick 0" in first and "tick 1" in first
    assert "tick 2" in second
    assert max(map(len, text.splitlines())) <= magnifier.LINE_WIDTH


def test_trail_shows_time_as_color() -> None:
    frames = [single_cell(-4, 3), single_cell(3, -4)]  # top left, then bottom right
    image = trail.render(frames, whole_world(8), "test")
    margin, cell = 36, 1024 // 8
    top_left = image.getpixel((margin + cell // 2, margin + cell // 2))
    bottom_right = image.getpixel((margin + 1024 - cell // 2, margin + 1024 - cell // 2))
    assert top_left == (0, 80, 255)
    assert bottom_right == (255, 80, 0)
    assert image.getpixel((margin + 512, margin + 512)) == (0, 0, 0)
