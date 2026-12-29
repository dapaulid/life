from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from bigbang.coloring import LABEL_COLORS
from bigbang.labels import LabeledWorld
from bigbang.library import PLAYER_SOURCE
from bigbang.rule import RULE_SIZE, Rule
from bigbang.world import Start, World

# Recorded from the real player, see test_world.py.
PLAYER_STATES = json.loads((Path(__file__).parent / "data" / "player.json").read_text("utf-8"))


@pytest.mark.parametrize("state", PLAYER_STATES, ids=lambda s: f"{s['name']}-{s['tick']}")
def test_same_labels_as_player(state: dict) -> None:
    world = LabeledWorld(Rule.decode(state["rule"]), state["size"], Start(state["start"]))
    world.advance(state["tick"])
    text = "".join(map(str, world.labels.ravel()))
    assert hashlib.sha256(text.encode()).hexdigest() == state["labels_sha256"]


def test_the_shader_has_room_for_all_colors() -> None:
    source = (PLAYER_SOURCE / "shaders" / "ca2d-frag.ts").read_text("utf-8")
    assert f"#define MAX_LABELS {len(LABEL_COLORS)}\n" in source


def test_labels_do_not_change_the_cells() -> None:
    rule = Rule(np.random.default_rng(4).integers(0, 2, RULE_SIZE))
    plain, labeled = World(rule, 32), LabeledWorld(rule, 32)
    plain.advance(50)
    labeled.advance(50)
    assert np.array_equal(plain.cells, labeled.cells)
