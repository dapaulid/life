from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

from bigbang.area import Area, whole_world
from bigbang.views import film, magnifier, trail


def single_cell(x: int, y: int) -> np.ndarray:
    cells = np.zeros((8, 8), dtype=np.uint8)
    cells[y + 4, x + 4] = 1
    return cells


def test_magnifier_shows_ticks_side_by_side() -> None:
    text = magnifier.render([single_cell(0, 1), single_cell(1, 0)], 7, Area(0, 0, 4, 4))
    assert text.splitlines() == [
        "     tick 7   tick 8",
        "     -2 1     -2 1",
        " 1   ..#.     ....",
        " 0   ....     ...#",
        "-1   ....     ....",
        "-2   ....     ....",
    ]


def test_magnifier_starts_a_new_line_when_full() -> None:
    text = magnifier.render([np.zeros((64, 64), dtype=np.uint8)] * 3, 0, Area(0, 0, 50, 50))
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


def test_film_shows_cells_in_the_color_of_their_label(tmp_path: Path) -> None:
    cells = [single_cell(-4, 3), single_cell(3, -4)]  # top left, then bottom right
    labels = [cells[0] * 3, cells[1] * 6]  # orange, yellow
    path = tmp_path / "film.gif"
    film.save(list(zip(cells, labels, strict=True)), 10, whole_world(8), path)

    title, cell = 22, 672 // 8
    first, last = (cell // 2, title + cell // 2), (672 - cell // 2, title + 672 - cell // 2)
    with Image.open(path) as image:
        assert image.info["duration"] == 1000
        assert image.convert("RGB").getpixel(first) == (255, 165, 0)
        assert image.convert("RGB").getpixel(last) == (18, 18, 22)
        image.seek(1)
        assert image.convert("RGB").getpixel(first) == (18, 18, 22)
        assert image.convert("RGB").getpixel(last) == (255, 255, 0)


def test_sheet_shows_first_and_last_tick(tmp_path: Path) -> None:
    first, last = single_cell(-4, 3), single_cell(3, -4)  # top left, bottom right
    empty = np.zeros((8, 8), dtype=np.uint8)
    cells = [first, *[empty] * 20, last]
    film.save_sheet([(c, c * 3) for c in cells], 0, whole_world(8), tmp_path / "sheet.png")
    with Image.open(tmp_path / "sheet.png") as image:
        assert image.size == (4 * 672, 2 * (672 + 22))
        assert image.getpixel((42, 22 + 42)) == (255, 165, 0)
        assert image.getpixel((image.width - 42, image.height - 42)) == (255, 165, 0)
        assert image.getpixel((672 + 42, 22 + 42)) == (18, 18, 22)


def test_narrow_areas_leave_room_for_the_title(tmp_path: Path) -> None:
    area = Area(0, 0, 1, 8)
    cells = single_cell(0, 0)
    assert trail.render([cells], area, "test").size == (480 + 72, 1024 + 72)
    film.save([(cells, cells)], 0, area, tmp_path / "film.gif")
    with Image.open(tmp_path / "film.gif") as image:
        assert image.size == (84, 672 + 22)
