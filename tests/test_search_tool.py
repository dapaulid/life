from __future__ import annotations

from collections import Counter
from pathlib import Path

import pytest
import search

from bigbang import library, scenes
from bigbang.judge import Category, Life, Outcome, Verdict
from bigbang.rule import Rule


def test_searches_and_stops_by_itself(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    arguments = ["--minutes", "0.1", "--processes", "1", "--seed", "1"]
    assert search.main(arguments, tmp_path) == 0
    out = capsys.readouterr().out
    [page] = tmp_path.glob("*/index.html")
    assert f"Album   {page.as_uri()}" in out
    assert " rules (" in out
    assert "0 rules tried" not in page.read_text(encoding="utf-8")


def test_a_find_comes_with_a_picture(monkeypatch: pytest.MonkeyPatch) -> None:
    traffic = next(scene for scene in scenes.load_all() if scene.name == "oncoming-traffic")
    verdict = Verdict(Outcome.FIND, 1920, 0.02, Life(Category.MOTHERS))
    monkeypatch.setattr(search, "judge", lambda rule: verdict)
    monkeypatch.setattr(search, "random_rule", lambda rng, breaks: traffic.world.rule)
    batch = search.search_batch([1], seconds=0.01)
    assert batch.outcomes == Counter({Outcome.FIND: 1})
    [(found, rule, _, picture)] = batch.finds
    assert (found, rule) == (verdict, traffic.world.rule)
    assert picture.startswith(b"\x89PNG")


def test_console_lists_a_find(capsys: pytest.CaptureFixture[str]) -> None:
    rule: Rule = library.find("creatures", library.load_all()).rule
    console = search.Console()
    life = Life(Category.MOTHERS, 15, 3, 3, 2)
    console.show_find(search.Find("find-00007", "2026", rule.encode(), "random", None, 0.005, life))
    header, row = capsys.readouterr().out.splitlines()
    assert header.startswith("Time ")
    assert len(header) == len(row)
    assert row.split()[1:] == ["find-00007", "mothers", "over", "5000", "0.5%", "15", "3", "2", "3"]
