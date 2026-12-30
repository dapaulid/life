"""The player shows where the worlds of the hall of fame begin to repeat."""

import json

import pytest

from bigbang.cycle import Cycle, CycleFinder
from bigbang.library import PLAYER_SOURCE, find, load_all
from bigbang.world import World

CYCLES = json.loads((PLAYER_SOURCE / "cycles.json").read_text(encoding="utf-8"))
NAMES = json.loads((PLAYER_SOURCE.parents[2] / "tests/data/famous-names.json").read_text("utf-8"))
MAX_TICKS = 20_000


@pytest.mark.parametrize("name", NAMES)
@pytest.mark.parametrize("size", [16, 64])
def test_the_player_knows_when_worlds_repeat(name: str, size: int) -> None:
    """Only the small ones, the others take long. Fails for a new world, too: then run
    node tools/player/cycles.ts."""
    stored = find(f"worlds/invbang/{name}", load_all())
    found = CycleFinder(World(stored.rule, size, stored.start)).run(MAX_TICKS)
    assert found == Cycle(**CYCLES[name][str(size)])
