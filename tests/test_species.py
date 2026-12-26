from __future__ import annotations

import json

import numpy as np
import pytest

from bigbang import library
from bigbang.library import ROOT
from bigbang.rule import RULE_SIZE, Rule
from bigbang.species import Fate, Observer, Species, SpeciesError, find_patterns
from bigbang.world import World

CONWAY = Rule.decode(
    json.loads((ROOT / "data" / "worlds" / "random" / "conway.json").read_text("utf-8"))["rule"]
)
GLIDER = [(1, 2), (2, 1), (0, 0), (1, 0), (2, 0)]


def cells_with(*spots: tuple[int, int], size: int = 32) -> np.ndarray:
    cells = np.zeros((size, size), dtype=np.uint8)
    for x, y in spots:
        cells[(y + size // 2) % size, (x + size // 2) % size] = 1
    return cells


def test_species_known_from_conway() -> None:
    observer = Observer(CONWAY)
    glider = observer.identify(GLIDER)
    assert isinstance(glider, Species)
    assert (glider.period, glider.dx, glider.dy, glider.min_cells) == (4, 1, -1, 5)
    assert glider.speed == 0.25

    block = observer.identify([(0, 0), (0, 1), (1, 0), (1, 1)])
    assert isinstance(block, Species)
    assert (block.period, block.is_moving) == (1, False)


def test_every_phase_gives_the_same_species() -> None:
    spots, species = GLIDER, set()
    for _ in range(4):
        species.add(Observer(CONWAY).identify(spots))  # a new one remembers nothing
        spots = Observer(CONWAY).advance(spots)
    assert len(species) == 1


def test_fates_of_patterns_without_species() -> None:
    observer = Observer(CONWAY)
    assert observer.identify([(0, 0)]) is Fate.DIES
    assert observer.identify([(0, 0), (1, 0), (0, 1)]) is Fate.SETTLES  # becomes a block
    r_pentomino = [(1, 0), (0, 1), (1, 1), (1, 2), (2, 2)]
    assert observer.identify(r_pentomino) is Fate.UNSETTLED


def test_endless_plane_is_the_same_as_a_world() -> None:
    entries = np.random.default_rng(5).integers(0, 2, RULE_SIZE)
    entries[0] = 0
    rule = Rule(entries)
    observer, world = Observer(rule), World(rule, 32)
    spots = [(0, 0)]
    for _ in range(10):  # too short to reach the edge
        spots = observer.advance(spots)
        world.advance()
        assert np.array_equal(cells_with(*spots), world.cells)


def test_patterns_are_kept_apart_and_together() -> None:
    near = [(0, 0), (3, 3)]
    far = [(10, 0)]
    patterns = find_patterns(cells_with(*near, *far))
    assert sorted(map(sorted, patterns)) == [near, far]


def test_pattern_across_the_edge_stays_in_one_piece() -> None:
    [pattern] = find_patterns(cells_with((15, 15), (-16, -16)))
    assert sorted(pattern) == [(-17, -17), (-16, -16)]


def test_worlds_without_visible_patterns_are_refused() -> None:
    with pytest.raises(SpeciesError, match="too dense"):
        Observer(CONWAY).observe(np.ones((8, 8), dtype=np.uint8))
    with pytest.raises(SpeciesError, match="does not stay empty"):
        Observer(Rule([1] * RULE_SIZE))


def test_every_cell_of_creatures_belongs_to_a_species_in_the_end() -> None:
    stored = library.find("creatures", library.load_all())
    world = World(stored.rule, stored.size, stored.start)
    world.advance(1500)
    sightings = Observer(stored.rule).observe(world.cells)
    assert sum(len(sighting.pattern) for sighting in sightings) == world.alive_count
    kinds = [sighting.kind for sighting in sightings]
    assert all(isinstance(kind, Species) for kind in kinds)
    movements = [(kind.dx, kind.dy) for kind in kinds if isinstance(kind, Species)]
    assert movements.count((-1, 0)) == 27  # walkers
