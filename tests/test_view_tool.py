from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest
import view
from view import Folders

from bigbang import player, scenes


@pytest.fixture(autouse=True)
def outside_of_vscode(monkeypatch: pytest.MonkeyPatch) -> None:
    """Otherwise the tests would open tabs when started in the terminal of VS Code."""
    monkeypatch.delenv("TERM_PROGRAM", raising=False)


@pytest.fixture(autouse=True)
def without_server(monkeypatch: pytest.MonkeyPatch) -> None:
    """Dani may be running pls serve during the tests."""
    monkeypatch.setattr(player, "served_page", lambda: None)


def test_without_arguments_lists_the_worlds(capsys: pytest.CaptureFixture[str]) -> None:
    assert view.main([]) == 0
    rows = [line.split() for line in capsys.readouterr().out.splitlines()]
    assert ["worlds/invbang/creatures", "invbang", "256"] in rows


def test_only_a_name_gives_the_link_into_the_player(capsys: pytest.CaptureFixture[str]) -> None:
    assert view.main(["creatures"]) == 0
    output = capsys.readouterr().out
    assert "Player  file:" in output
    assert "pls serve" in output
    assert "Image" not in output


def test_links_lead_to_a_running_server(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(player, "served_page", lambda: "http://localhost:8100/pc/")
    assert view.main(["creatures"]) == 0
    output = capsys.readouterr().out
    assert "Player  http://localhost:8100/pc/?size=256&" in output
    assert "file:" not in output


def test_magnifier_at_a_spot(capsys: pytest.CaptureFixture[str]) -> None:
    arguments = "sand --tick 0 --ticks 1 --at -1 0 --width 4 --height 4 --size 32"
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
    assert view.main(arguments.split(), Folders(output=tmp_path)) == 0
    assert view.main([*arguments.split(), "--at", "3", "-4"], Folders(output=tmp_path)) == 0
    names = sorted(path.name for path in tmp_path.iterdir())
    assert names == [
        "worlds-invbang-creatures-trail-5-3-32-at-3--4-24-24.png",
        "worlds-invbang-creatures-trail-5-3-32.png",
    ]
    image, moment, whole = capsys.readouterr().out.splitlines()[-4:-1]
    assert image.startswith("Image   ")
    assert moment.startswith("Moment  file:///")
    assert moment.endswith("&tick=5&x=3&y=-4&width=24&height=24")
    assert whole.startswith("Player  file:///")
    assert "tick=" not in whole


@pytest.mark.parametrize(("terminal", "opened"), [("vscode", 1), ("other", 0)])
def test_images_open_in_vscode_only_in_its_terminal(
    terminal: str, opened: int, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    commands: list[list[str]] = []
    monkeypatch.setenv("TERM_PROGRAM", terminal)
    monkeypatch.setattr(shutil, "which", lambda name: name)
    monkeypatch.setattr(subprocess, "run", lambda command, check: commands.append(command))
    arguments = ["creatures", "--trail", "5", "--ticks", "3", "--size", "32"]
    view.main(arguments, Folders(output=tmp_path))
    assert len(commands) == opened
    assert all(Path(command[-1]).is_file() for command in commands)


def test_film_in_the_colors_of_species(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    film = "creatures --film 900 --ticks 2 --at 12 -24 --width 48 --height 48 --colors species"
    assert view.main(film.split(), Folders(output=tmp_path)) == 0
    assert "yellow  blinker" in capsys.readouterr().out
    assert [path.name.count("film-species") for path in tmp_path.iterdir()] == [1]


def test_sheet_is_one_image(tmp_path: Path) -> None:
    film = "creatures --film 5 --ticks 3 --size 32 --sheet"
    assert view.main(film.split(), Folders(output=tmp_path)) == 0
    assert [path.name for path in tmp_path.iterdir()] == [
        "worlds-invbang-creatures-film-sheet-5-3-32.png"
    ]


def test_film_saved_as_scene_can_be_shown_again(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    folders = Folders(output=tmp_path / "output", scenes=tmp_path / "scenes")
    film = "creatures --film 5 --ticks 3 --size 32 --at 1 2 --width 8 --height 6 --save my-scene"
    assert view.main([*film.split(), "--about", "Something happens"], folders) == 0
    assert view.main(["my-scene"], folders) == 0
    first, second = sorted(folders.output.iterdir())
    assert first.read_bytes() == second.read_bytes()

    assert view.main([], folders) == 0
    assert "Something happens" in capsys.readouterr().out
    with pytest.raises(SystemExit):  # the name is taken
        view.main(film.split(), folders)


def test_changed_scene_gives_a_warning(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    folders = Folders(output=tmp_path / "output", scenes=tmp_path / "scenes")
    view.main(["creatures", "--film", "5", "--ticks", "2", "--size", "32", "--save", "s"], folders)
    path = folders.scenes / "s.json"
    checksum = scenes.load_all(folders.scenes)[0].checksum
    path.write_text(path.read_text("utf-8").replace(checksum, "00000000"), encoding="utf-8")
    assert view.main(["s"], folders) == 1
    assert "checksum differs" in capsys.readouterr().err
    assert view.main(["s", "--ticks", "1"], folders) == 0  # another excerpt, nothing to compare


def test_scene_gives_its_area_to_other_views(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    folders = Folders(output=tmp_path / "output", scenes=tmp_path / "scenes")
    film = "creatures --film 5 --ticks 1 --at 1 2 --width 8 --height 6 --save s"
    view.main(film.split(), folders)
    view.main(["s", "--tick", "5"], folders)
    view.main(["s", "--tick", "5", "--width", "4", "--height", "4"], folders)
    out = capsys.readouterr().out
    assert out.count("area around 1 2") == 2


@pytest.mark.parametrize(
    ("arguments", "message"),
    [
        ("creatures --ticks 5", "--film, --trail, --tick or"),
        ("creaturs --tick 1", "did you mean 'creatures'"),
        ("creatures --tick -1", "at least 0"),
        ("creatures --tick 1 --size 16 --width 20 --height 5", "larger than the world"),
        ("creatures --tick 1 --trail 1", "not allowed with"),
        ("creatures --tick 1 --width 5", "belong together"),
        ("creatures --tick 1 --save x", "--save needs --film"),
        ("creatures --tick 1 --colors species", "only for films"),
        ("creatures --trail 1 --sheet", "only for films"),
        ("creatures --portraits 0", "start later"),
        ("creatures --portraits 1 --sheet", "only for films"),
        ("creatures --portraits 1 --at 0 0", "whole world"),
        ("creatures --film 1 --ticks 1 --colors species", "too dense"),
    ],
)
def test_mistakes_are_explained(
    arguments: str, message: str, capsys: pytest.CaptureFixture[str]
) -> None:
    with pytest.raises(SystemExit):
        view.main(arguments.split())
    assert message in capsys.readouterr().err


def test_portraits_come_with_commands_for_films(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    folders = Folders(output=tmp_path / "output", scenes=tmp_path / "scenes")
    arguments = "creatures --portraits 300 --ticks 40 --size 128 --start invbang"
    assert view.main(arguments.split(), folders) == 0
    out = capsys.readouterr().out
    command = next(line for line in out.splitlines() if line.startswith("    pls view"))
    assert "--size 128 --start invbang --film" in command
    assert len(list(folders.output.glob("*portraits*.png"))) == 1
    assert view.main(command.split()[2:], folders) == 0  # it works as printed


def test_portraits_of_a_world_in_which_nothing_stands_out(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert view.main(["creatures", "--portraits", "900", "--ticks", "3"]) == 0
    assert "nothing stands out" in capsys.readouterr().out
