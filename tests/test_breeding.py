from __future__ import annotations

from pathlib import Path

import breed
import numpy as np
import pytest

from bigbang import fingerprint, library
from bigbang.breeding import (
    FLIPS,
    MIN_DISTANCE,
    Child,
    Member,
    Population,
    crossed,
    mutated,
    representatives,
)
from bigbang.family_album import CHILDREN_SHOWN, FamilyAlbum
from bigbang.fingerprint import MOMENTS, Fingerprint
from bigbang.judge import Category, Life, Outcome, Verdict
from bigbang.rule import RULE_SIZE, Rule

CREATURES = library.find("creatures", library.load_all()).rule
VERDICT = Verdict(Outcome.FIND, 2000, 0.01)
LIFE = Life(Category.MOTHERS, 3, 1, 2, 2)


def looks(pattern: int) -> Fingerprint:
    """A world that consists of a single pattern."""
    taken = np.zeros((len(MOMENTS), RULE_SIZE), dtype=np.float32)
    taken[:, pattern] = 1
    return taken


def member(name: str, pattern: int = 1, distance: float = 0) -> Member:
    return Member(name, "a", CREATURES, looks(pattern), 1 if distance else 0, distance)


def test_fingerprint_does_not_depend_on_the_place() -> None:
    taken = fingerprint.take(CREATURES)
    assert taken.sum(axis=1) == pytest.approx([1] * len(MOMENTS))
    others = np.array([taken, looks(0)])  # no world shows the empty neighborhood
    assert fingerprint.distances(taken, others) == pytest.approx([0, 1])


def test_children_differ_as_much_as_wanted() -> None:
    rng = np.random.default_rng(1)
    for flips in FLIPS:
        child = mutated(CREATURES, flips, rng)
        assert (child.entries != CREATURES.entries).sum() == flips
        assert (child.entries[0], child.entries[-1]) == (0, 1)
    other = mutated(CREATURES, 100, rng)
    child = crossed(CREATURES, other, rng)
    from_first, from_second = child.entries == CREATURES.entries, child.entries == other.entries
    assert (from_first | from_second).all()
    assert not from_first.all()
    assert not from_second.all()


def test_families_take_turns_and_grow() -> None:
    founders = [Member(name, name, CREATURES, looks(i)) for i, name in enumerate("ab", start=1)]
    population = Population(founders)
    rng = np.random.default_rng(1)
    first, second = population.breed(rng), population.breed(rng)
    assert [first.parent.name, second.parent.name] == ["a", "b"]
    assert not population.claim(looks(1))  # like the founder
    assert population.claim(looks(3))
    assert not population.claim(looks(3))  # like the one before
    added = population.add("find-00001", first, looks(3))
    assert (added.family, added.generation, added.distance) == ("a", 1, 1)
    assert population.families["a"] == [founders[0], added]
    assert {population.breed(rng).parent.name for _ in range(40)} == {"a", "b", "find-00001"}


def test_representatives_go_from_close_to_far() -> None:
    children = [member(f"c{i}", 2 + i, (i + 1) / 10) for i in range(9)]
    chosen = representatives([member("a"), *reversed(children)], 3)
    assert [children.index(child) // 3 for child in chosen] == [0, 1, 2]
    assert representatives([member("a")], 3) == []
    # a twin of the founder is left out if there is something else
    [only] = representatives([member("a"), member("twin", 1, 0.2), member("other", 5, 0.3)], 1)
    assert only.name == "other"


def test_album_shows_families(tmp_path: Path) -> None:
    founder = member("a")
    population = Population([founder])
    album = FamilyAlbum(tmp_path, "2026-12-28-220000-breed")
    album.add_founder("a", b"png")
    for i in range(CHILDREN_SHOWN + 2):
        child = Child(CREATURES, founder, "4 flipped")
        population.add(album.add(child, VERDICT, LIFE, b"png"), child, looks(2 + i))
    album.save(population, {Outcome.FIND: 20, Outcome.DULL: 10})
    page = album.page.read_text("utf-8")
    assert "30 children tried, 20 of them finds, 8 kept" in " ".join(page.split())
    assert page.count("### find-") == CHILDREN_SHOWN
    assert page.count(f"at\nleast {MIN_DISTANCE}") == 1
    assert "a, from a, 4 flipped" in page
    assert len(list(album.folder.glob("pictures/*.png"))) == CHILDREN_SHOWN + 3
    found = library.find("find-8", [], tmp_path / library.FINDS.name)
    assert found.rule == CREATURES
    assert album.folder.name in (tmp_path / "index.md").read_text("utf-8")
    later = FamilyAlbum(tmp_path, "later")
    assert later.add(Child(CREATURES, founder, ""), VERDICT, LIFE, b"") == "find-00009"


def test_breeds_and_stops_by_itself(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    arguments = ["creatures", "clockwork", "--minutes", "0.1", "--processes", "1", "--seed", "1"]
    assert breed.main(arguments, tmp_path) == 0
    assert "Breeding 2 families" in capsys.readouterr().out
    [page] = tmp_path.glob("*/index.md")
    assert "## clockwork" in page.read_text("utf-8")


def test_only_worlds_from_the_inv_bang(capsys: pytest.CaptureFixture[str]) -> None:
    for name, reason in (("sand", "does not start from the inv bang"), ("nobody", "no world")):
        with pytest.raises(SystemExit):
            breed.main([name])
        assert reason in capsys.readouterr().err


def test_a_child_is_described_only_if_it_is_a_find() -> None:
    verdict, taken = breed.judge_child(Rule([0] * (RULE_SIZE - 1) + [1]))
    assert verdict.outcome is Outcome.DULL
    assert taken is None
    verdict, taken = breed.judge_child(CREATURES)
    assert (verdict.outcome, verdict.life) == (Outcome.FIND, None)
    assert taken is not None
