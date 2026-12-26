from __future__ import annotations

import numpy as np
from test_species import CONWAY, GLIDER, cells_with

from bigbang import library, names, species_colors
from bigbang.species import Fate, Mother, Observer


def test_all_names_are_recognized_again() -> None:
    stored = library.find("creatures", library.load_all())
    known = names.load(stored.rule, Observer(stored.rule))
    assert len({name.text for name in known.values()}) == len(known) == 7
    assert not any(isinstance(kind, Fate) for kind in known)
    assert all(isinstance(kind, Mother) == ("mother" in name.text) for kind, name in known.items())
    assert {name.color for name in known.values()} <= set(species_colors.COLORS)


def test_species_without_name_get_colors_by_frequency() -> None:
    blinker = [(-10, 0), (-9, 0), (-8, 0)]
    other_blinker = [(-10, 10), (-9, 10), (-8, 10)]
    single = [(10, -10)]  # dies
    cells = cells_with(*GLIDER, *blinker, *other_blinker, *single)
    colored = species_colors.color(CONWAY, [cells])
    [(same_cells, numbers)] = colored.frames
    assert np.array_equal(same_cells, cells)

    def color_at(x: int, y: int) -> str:
        wanted = numbers[y + 16, x + 16]
        return next(color for number, color, _ in colored.legend if number == wanted)

    colors = list(species_colors.COLORS)
    assert color_at(*blinker[0]) == color_at(*other_blinker[0]) == colors[0]
    assert color_at(*GLIDER[0]) == colors[1]
    assert color_at(*single[0]) == "white"
    assert "movement 1 right, 1 down" in colored.legend[1][2]
