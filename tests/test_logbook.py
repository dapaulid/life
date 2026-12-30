from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path

import pytest

from bigbang import logbook
from bigbang.logbook import Event, Logbook, is_name

NOW = datetime(2026, 12, 30, 14, 32, 7, 120_000)


def read(folder: Path, name: str = "phone") -> list[str]:
    return (folder / name / "log.txt").read_text(encoding="utf-8").splitlines()


def test_each_event_is_a_line_of_a_table(tmp_path: Path) -> None:
    log = Logbook(tmp_path)
    lines = log.write("phone", "10.0.0.2", [Event(NOW, 1840, "paused", "at=57,-112")])
    lines += log.write("phone", "10.0.0.2", [Event(NOW, 1841, "error", "a\nb\x1b[2J")])
    assert read(log.folder) == [logbook.HEADER, *lines]
    assert [line[14:] for line in lines] == [
        "      0  address   10.0.0.2",
        "   1840  paused    at=57,-112",
        r"   1841  error     a\nb\x1b[2J",
    ]
    assert logbook.HEADER.index("details") == lines[1].index("at=")


def test_the_time_is_when_it_happened(tmp_path: Path) -> None:
    events = [Event(NOW, 0, "a", ""), Event(NOW + timedelta(hours=1), 0, "b", "")]
    lines = Logbook(tmp_path).write("pc", "::1", events)
    assert [line[:12] for line in lines] == ["14:32:07.120", "14:32:07.120", "15:32:07.120"]


def test_a_new_run_moves_the_one_before_to_its_start(tmp_path: Path) -> None:
    for _ in range(2):
        log = Logbook(tmp_path)
        log.write("phone", "10.0.0.2", [Event(NOW, 0, "start", "")])
        (log.folder / "started.txt").write_text("2026-12-30-1432\n", encoding="utf-8")
    Logbook(tmp_path)
    Logbook(tmp_path)  # nobody reported anything in between
    folders = sorted(path.name for path in tmp_path.iterdir())
    assert folders == ["2026-12-30-1432", "2026-12-30-1432-2", "current"]
    assert "start" in read(tmp_path / "2026-12-30-1432")[-1]
    assert [path.name for path in (tmp_path / "current").iterdir()] == ["started.txt"]


@pytest.mark.parametrize("start", ["", "../../elsewhere"])
def test_logs_without_a_start_are_kept(tmp_path: Path, start: str) -> None:
    log = Logbook(tmp_path)
    log.write("phone", "10.0.0.2", [Event(NOW, 0, "start", "")])
    (log.folder / "started.txt").write_text(start, encoding="utf-8")
    Logbook(tmp_path)
    assert read(tmp_path / "undated")


def test_a_log_does_not_grow_forever(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(logbook, "MAX_LOG_BYTES", 200)
    log = Logbook(tmp_path)
    for _ in range(20):
        log.write("phone", "10.0.0.2", [Event(NOW, 0, "log", "x" * 50)])
    lines = read(log.folder)
    assert len(lines) < 8
    assert "full" in lines[-1]


def test_names_are_safe_as_folders() -> None:
    assert all(map(is_name, ["phone", "flicker-test", "iphone-2"]))
    assert not any(map(is_name, ["", "..", "a/b", "a\\b", "C:", "main.css", "nul", "a" * 41]))
