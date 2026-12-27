from __future__ import annotations

from pathlib import Path

import numpy as np

from bigbang import library
from bigbang.album import SHELF_SIZE, UNKNOWN_SHELF_SIZE, Album
from bigbang.judge import Category, Life, Outcome, Verdict
from bigbang.random_rules import random_rule
from bigbang.rule import Rule

SEARCH = "2026-12-27-150000"


def _rules(count: int) -> list[Rule]:
    rng = np.random.default_rng(1)
    return [random_rule(rng) for _ in range(count)]


def _verdict(story: int | None, category: Category = Category.UNKNOWN) -> Verdict:
    return Verdict(Outcome.FIND, story, 0.02, Life(category, 3, 0, 1))


def _pictures(folder: Path) -> set[str]:
    return {path.relative_to(folder).as_posix() for path in folder.glob("*/*.png")}


def test_only_the_best_keep_their_picture(tmp_path: Path) -> None:
    album = Album(tmp_path, SEARCH)
    rules = _rules(SHELF_SIZE + 3)
    for i, rule in enumerate(rules[: SHELF_SIZE + 1]):
        assert album.add(_verdict(2000 + i, Category.ONE_WAY), rule, "random", b"png")
    assert "one-way/find-00001.png" not in _pictures(tmp_path / SEARCH)  # had the shortest story
    assert len(_pictures(tmp_path / SEARCH)) == SHELF_SIZE
    assert album.add(_verdict(1500, Category.ONE_WAY), rules[-2], "random", b"png") is None
    assert album.add(_verdict(1500, Category.RESTING), rules[-1], "random", b"png")
    assert album.count == len(rules)


def test_same_rule_only_once(tmp_path: Path) -> None:
    album, (rule,) = Album(tmp_path, SEARCH), _rules(1)
    assert album.add(_verdict(None), rule, "random", b"png")
    assert album.add(_verdict(None), rule, "random", b"png") is None
    assert album.count == 1


def test_goes_on_later(tmp_path: Path) -> None:
    album = Album(tmp_path, SEARCH)
    first, second = _rules(2)
    album.add(_verdict(None), first, "random", b"png")
    album.save({Outcome.DULL: 99, Outcome.FIND: 1})
    later = Album(tmp_path, SEARCH)
    assert later.shown == album.shown
    find = later.add(_verdict(3000), second, "random", b"png")
    assert find and find.name == "find-00002"
    later.save({Outcome.FIND: 1})
    page = later.page.read_text(encoding="utf-8")
    assert "101 rules tried, 2 finds" in page
    assert "[![find-00002](unknown/find-00002.png)](" in page
    assert f"#size=256&initial=invbang&rule={second.encode()}&name=find-00002&tab=album)" in page


def test_no_find_is_lost_when_killed_before_saving(tmp_path: Path) -> None:
    first, second = _rules(2)
    album = Album(tmp_path, SEARCH)
    album.add(_verdict(None), first, "random", b"png")
    album.save({Outcome.DULL: 5, Outcome.FIND: 1})
    album.add(_verdict(None), second, "random", b"png")
    assert Album(tmp_path, SEARCH).outcomes == {Outcome.DULL: 5, Outcome.FIND: 2}


def test_finds_have_a_name_in_the_library(tmp_path: Path) -> None:
    album, (rule,) = Album(tmp_path, SEARCH), _rules(1)
    album.add(_verdict(None), rule, "random", b"png")
    world = library.find("find-1", [], tmp_path / library.FINDS.name)
    assert world == library.find("find-00001", [], tmp_path / library.FINDS.name)
    assert (world.rule, world.size, world.start) == (rule, 256, "invbang")


def test_each_search_has_its_own_album(tmp_path: Path) -> None:
    first, second = _rules(2)
    before, now = Album(tmp_path, SEARCH), "2026-12-28-090000"
    before.add(_verdict(None), first, "random", b"png")
    before.save({Outcome.FIND: 1})
    album = Album(tmp_path, now)
    assert album.count == 0
    assert album.add(_verdict(None), first, "random", b"png") is None  # known from before
    find = album.add(_verdict(None), second, "random", b"png")
    assert find and find.name == "find-00002"
    album.save({Outcome.FIND: 1})
    assert _pictures(tmp_path / now) == {"unknown/find-00002.png"}
    overview = (tmp_path / "index.md").read_text(encoding="utf-8")
    assert overview.index(now) < overview.index(SEARCH)


def test_bands_are_kept_without_picture(tmp_path: Path) -> None:
    album, (rule,) = Album(tmp_path, SEARCH), _rules(1)
    assert album.add(_verdict(None, Category.BANDS), rule, "random", b"") is None
    album.save({Outcome.FIND: 1})
    assert _pictures(tmp_path / SEARCH) == set()
    assert "1 are only bands" in " ".join(album.page.read_text(encoding="utf-8").split())
    assert Album(tmp_path, SEARCH).bands == 1
    assert library.find("find-1", [], tmp_path / library.FINDS.name).rule == rule


def test_chance_chooses_among_unknown_finds(tmp_path: Path) -> None:
    rules = _rules(3 * UNKNOWN_SHELF_SIZE)
    album = Album(tmp_path, SEARCH)
    for rule in rules:
        album.add(_verdict(None), rule, "random", b"png")
    kept = {int(Path(name).stem.removeprefix("find-")) for name in _pictures(tmp_path / SEARCH)}
    assert len(kept) == UNKNOWN_SHELF_SIZE
    thirds = {(number - 1) // UNKNOWN_SHELF_SIZE for number in kept}
    assert thirds == {0, 1, 2}  # from the beginning, the middle and the end
    assert Album(tmp_path, SEARCH).shown == album.shown


def test_the_page_tells_places_and_records(tmp_path: Path) -> None:
    album, rules = Album(tmp_path, SEARCH), _rules(SHELF_SIZE + 3)
    for i, rule in enumerate(rules[:-1]):
        album.add(_verdict(2000 + i, Category.RESTING), rule, "random", b"png")
    album.add(_verdict(None), rules[-1], "random", b"png")
    album.save({Outcome.FIND: len(rules)})
    page = album.page.read_text(encoding="utf-8")
    ranked = len(rules) - 1
    assert f"### Sparse: {SHELF_SIZE} of {ranked}\n" in page
    assert f"#### find-{ranked:05} (#1 of {ranked})\n" in page
    assert "### Almost empty" not in page
    assert page.count("**3** ⭐") == SHELF_SIZE + 1
    assert f"#### find-{len(rules):05}\n" in page  # unknown: no place
    assert "| ? | **1** ⭐ | ? | **3** ⭐ |" in page  # and nobody saw a direction
    assert "\n\n[unknown (1)](#unknown)\n" in page
