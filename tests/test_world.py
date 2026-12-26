from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from bigbang.rule import RULE_SIZE, Rule
from bigbang.world import Start, World

# Recorded from the real player in Chrome, with the cells row by row as "0" and
# "1". This is what keeps the player and Python the same, orientation included.
PLAYER_STATES = json.loads((Path(__file__).parent / "data" / "player.json").read_text("utf-8"))


def random_rule(seed: int) -> Rule:
    return Rule(np.random.default_rng(seed).integers(0, 2, RULE_SIZE))


def moving_rule(bit: int) -> Rule:
    """A cell comes alive if the neighbor of this bit is alive."""
    return Rule(index >> bit & 1 for index in range(RULE_SIZE))


@pytest.mark.parametrize("state", PLAYER_STATES, ids=lambda s: f"{s['name']}-{s['tick']}")
def test_same_as_player(state: dict) -> None:
    world = World(Rule.decode(state["rule"]), state["size"], Start(state["start"]))
    world.advance(state["tick"])
    assert world.alive_count == state["alive"]
    text = "".join(map(str, world.cells.ravel()))
    assert hashlib.sha256(text.encode()).hexdigest() == state["sha256"]


def test_big_bang_is_a_single_cell_in_the_middle() -> None:
    world = World(random_rule(1), 16)
    assert world.alive_count == 1
    assert world.cells[8, 8] == 1


def test_world_wraps_around() -> None:
    world = World(moving_rule(bit=1), 8)  # looks right, so everything moves left
    world.advance(5)
    assert world.alive_count == 1
    assert world.cells[4, 7] == 1


def test_inv_bang_is_big_bang_of_inverted_rule() -> None:
    rule = random_rule(3)
    inv_bang = World(rule, 32, Start.INV_BANG)
    big_bang = World(rule.inverted(), 32)
    for _ in range(40):
        inv_bang.advance()
        big_bang.advance()
        assert np.array_equal(inv_bang.cells, 1 - big_bang.cells)


def test_frames_start_with_the_current_tick() -> None:
    world = World(moving_rule(bit=0), 8)
    world.advance(2)
    assert len(list(world.frames(3))) == 3
    assert world.tick == 4


def test_too_small_world_is_refused() -> None:
    with pytest.raises(ValueError, match="at least 3"):
        World(random_rule(1), 2)
