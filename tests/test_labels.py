from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

import numpy as np
import pytest

from bigbang.labels import LABEL_COLORS, LabeledWorld
from bigbang.library import ROOT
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


def test_same_colors_as_player() -> None:
    source = (ROOT / "web" / "player" / "main.js").read_text("utf-8")
    found = re.findall(r"\[\s*(\d+),\s*(\d+),\s*(\d+), ci\(0, \d\)\]", source)
    assert [tuple(map(int, color)) for color in found] == list(LABEL_COLORS)


def test_labels_do_not_change_the_cells() -> None:
    rule = Rule(np.random.default_rng(4).integers(0, 2, RULE_SIZE))
    plain, labeled = World(rule, 32), LabeledWorld(rule, 32)
    plain.advance(50)
    labeled.advance(50)
    assert np.array_equal(plain.cells, labeled.cells)
