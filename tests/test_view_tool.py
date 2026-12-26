from __future__ import annotations

from pathlib import Path

import pytest
import view


def test_without_arguments_lists_the_worlds(capsys: pytest.CaptureFixture[str]) -> None:
    assert view.main([]) == 0
    assert "worlds/invbang/creatures  invbang  256" in capsys.readouterr().out


def test_magnifier_at_a_spot(capsys: pytest.CaptureFixture[str]) -> None:
    arguments = "sand --tick 0 --ticks 1 --at -1 0 --width 4 --size 32"
    assert view.main(arguments.split()) == 0
    out = capsys.readouterr().out
    assert " 0   ...#" in out
    assert "-1   ...." in out


def test_magnifier_finds_the_busiest_area(capsys: pytest.CaptureFixture[str]) -> None:
    assert view.main(["creatures", "--tick", "100", "--size", "64"]) == 0
    out = capsys.readouterr().out
    assert "tick 103" in out
    assert "#" in out


def test_trail_writes_an_image(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    arguments = "creatures --trail 5 --ticks 3 --size 32"
    assert view.main(arguments.split(), tmp_path) == 0
    assert view.main([*arguments.split(), "--at", "3", "-4"], tmp_path) == 0
    names = sorted(path.name for path in tmp_path.iterdir())
    assert names == [
        "worlds-invbang-creatures-trail-5-3-32-at-3--4-24.png",
        "worlds-invbang-creatures-trail-5-3-32.png",
    ]
    assert names[1] in capsys.readouterr().out


@pytest.mark.parametrize(
    ("arguments", "message"),
    [
        ("creatures", "--trail TICK or --tick TICK"),
        ("creaturs --tick 1", "did you mean 'creatures'"),
        ("creatures --tick -1", "at least 0"),
        ("creatures --tick 1 --size 16 --width 20", "wider than the world"),
        ("creatures --tick 1 --trail 1", "not allowed with"),
    ],
)
def test_mistakes_are_explained(
    arguments: str, message: str, capsys: pytest.CaptureFixture[str]
) -> None:
    with pytest.raises(SystemExit):
        view.main(arguments.split())
    assert message in capsys.readouterr().err
