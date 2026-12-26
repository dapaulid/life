from __future__ import annotations

import pytest

from bigbang import library
from bigbang.library import UnknownWorldError
from bigbang.world import Start

WORLDS = library.load_all()


def test_all_sources_are_read() -> None:
    origins = {world.name.split("/")[0] for world in WORLDS}
    assert origins == {"worlds", "player", "rules"}


def test_random_starts_are_left_out() -> None:
    assert not any(world.short_name == "conway" for world in WORLDS)


def test_short_name_prefers_saved_worlds() -> None:
    creatures = library.find("creatures", WORLDS)
    assert creatures.name == "worlds/invbang/creatures"
    assert creatures.start is Start.INV_BANG


def test_creatures_is_stored_three_times() -> None:
    rule = library.find("player/creatures", WORLDS).rule
    assert library.find("rules/life", WORLDS).rule == rule
    assert library.find("worlds/invbang/creatures", WORLDS).rule == rule.inverted()


def test_rule_string_works_as_name() -> None:
    rule = library.find("sand", WORLDS).rule
    assert library.find(rule.encode(), WORLDS).rule == rule


def test_unknown_name_gets_a_hint() -> None:
    with pytest.raises(UnknownWorldError, match="did you mean 'creatures'"):
        library.find("creaturs", WORLDS)
