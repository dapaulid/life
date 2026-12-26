from __future__ import annotations

import numpy as np

from bigbang.area import Area, busiest_area, whole_world


def world_with(*spots: tuple[int, int]) -> np.ndarray:
    """An empty world of 16 x 16 with living cells at these coordinates."""
    cells = np.zeros((16, 16), dtype=np.uint8)
    for x, y in spots:
        cells[y + 8, x + 8] = 1
    return cells


def test_cut_has_highest_row_first() -> None:
    cut = Area(0, 0, 3, 3).cut(world_with((1, 1)))
    assert cut.tolist() == [[0, 0, 1], [0, 0, 0], [0, 0, 0]]


def test_cut_continues_beyond_the_edge() -> None:
    cut = Area(7, 0, 3, 3).cut(world_with((-8, 0)))  # x = 8 is x = -8 again
    assert cut.tolist() == [[0, 0, 0], [0, 0, 1], [0, 0, 0]]


def test_whole_world_contains_every_cell_once() -> None:
    cells = np.arange(256, dtype=np.uint8).reshape(16, 16)
    assert np.array_equal(whole_world(16).cut(cells), cells[::-1])


def test_busiest_area_finds_the_crowd() -> None:
    cells = world_with((-6, -6), (3, 4), (4, 4), (5, 5))
    assert busiest_area(cells, 3, 3).cut(cells).sum() == 3


def test_busiest_area_finds_a_crowd_across_the_edge() -> None:
    cells = world_with((0, 0), (7, 7), (-8, -8), (7, -8))
    assert busiest_area(cells, 2, 2).cut(cells).sum() == 3


def test_area_can_be_a_rectangle() -> None:
    cells = world_with((1, 2))
    area = Area(1, 1, 2, 5)
    assert (area.left, area.top, area.bottom) == (0, 3, -1)
    assert area.cut(cells).tolist() == [[0, 0], [0, 1], [0, 0], [0, 0], [0, 0]]


def test_busiest_area_respects_the_shape() -> None:
    column = [(3, y) for y in range(-2, 3)]
    row = [(x, -7) for x in range(-5, -1)]
    cells = world_with(*column, *row)
    assert busiest_area(cells, 1, 5) == Area(3, 0, 1, 5)
    assert busiest_area(cells, 4, 1).y == -7
