from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from bigbang import library, scenes
from bigbang.bands import has_bands
from bigbang.cycle import Cycle, CycleFinder
from bigbang.judge import Category, Outcome, can_have_creatures, describe_life, judge
from bigbang.random_rules import random_rule
from bigbang.rule import NEIGHBORS, RULE_SIZE, Rule
from bigbang.world import Start, World

# The player has the same judge in TypeScript, see tools/player/checks/dice.ts.
VERDICTS = json.loads((Path(__file__).parent / "data" / "verdicts.json").read_text("utf-8"))

RAIN = "0a3HRN07sw2E4Nn0yN7r18IX0ETXEyqPY2n0VoO1q08g8PkEMkQyyWy6Ia0hJiKE4z5iG99do426wgjkhg9a-3"
CLOUDS = "22640xE9151C8ghOhzQgja0V0j2o86g9dw2k28322084tqywUa1k2283db62Y0o8NhaeHwwe81gSA1040pq202"


def _rule(name: str) -> Rule:
    stored = {scene.name: scene.world for scene in scenes.load_all()}
    return stored[name].rule if name in stored else library.find(name, library.load_all()).rule


def test_cycle_of_a_whole_world() -> None:
    world = World(_rule("oncoming-traffic"), 128, Start.INV_BANG)
    finder = CycleFinder(world)
    assert finder.run(500) is None
    assert world.tick == 500
    assert finder.run(5000) == Cycle(start=316, period=384)


def test_traffic_is_a_find() -> None:
    verdict = judge(_rule("oncoming-traffic"))
    assert (verdict.outcome, verdict.story) == (Outcome.FIND, 1920)
    assert verdict.life and verdict.life.category is Category.MOTHERS


@pytest.mark.parametrize("rule", [RAIN, CLOUDS])
def test_crowded_worlds_are_not(rule: str) -> None:
    assert judge(Rule.decode(rule)).outcome is Outcome.DULL


def test_short_story_is_not() -> None:
    assert judge(_rule("diagonal")).outcome is Outcome.SHORT


@pytest.mark.parametrize(
    ("name", "category"),
    [
        ("clockwork", Category.RESTING),
        ("pachinko", Category.SPEEDS),
        ("comets", Category.DIRECTIONS),
        ("river-delta", Category.UNKNOWN),
    ],
)
def test_categories(name: str, category: Category) -> None:
    assert describe_life(_rule(name), max_seconds=60).category is category


def test_too_slow_to_recognize_is_unknown() -> None:
    assert describe_life(_rule("clockwork"), max_seconds=0).category is Category.UNKNOWN


def test_most_random_rules_are_dull() -> None:
    rng = np.random.default_rng(5)
    outcomes = [judge(random_rule(rng)).outcome for _ in range(20)]
    assert outcomes.count(Outcome.DULL) > 10


@pytest.mark.parametrize(
    ("born", "is_possible"),
    [
        ([], True),
        ([(1, 1)], True),  # a single cell that flies diagonally
        ([(1, 0), (0, 1)], True),  # not diagonal
        ([(1, 1), (-1, -1)], False),
        ([(1, 1), (-1, 1)], False),
    ],
)
def test_lone_cells_with_two_corners_leave_no_creatures(
    born: list[tuple[int, int]], is_possible: bool
) -> None:
    entries = np.zeros(RULE_SIZE, dtype=np.uint8)
    for place in born:
        entries[1 << NEIGHBORS.index(place)] = 1
    assert can_have_creatures(Rule(entries)) is is_possible


def test_without_creatures_every_pattern_grows() -> None:
    rng = np.random.default_rng(4)
    checked = 0
    while checked < 20:
        rule = random_rule(rng)
        if can_have_creatures(rule) or rule.entries[0]:
            continue
        world = World(rule, 64)
        world.cells[30:35, 30:35] = rng.integers(0, 2, (5, 5))
        before = _extent(world)
        world.advance(20)
        assert _extent(world) >= before + 20
        checked += 1


def _extent(world: World) -> int:
    rows, columns = np.nonzero(world.cells)
    return int(np.ptp(rows) + np.ptp(columns))


@pytest.mark.parametrize("expected", VERDICTS, ids=lambda expected: expected["outcome"])
def test_same_verdicts_as_in_the_player(expected: dict[str, object]) -> None:
    rule = Rule.decode(str(expected["rule"]))
    verdict = judge(rule, with_life=False)
    assert (verdict.outcome, verdict.story) == (expected["outcome"], expected["story"])
    if "has_bands" in expected:
        assert has_bands(rule) is expected["has_bands"]
