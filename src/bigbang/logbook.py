"""What the players of `pls serve` report, one folder per name:

logs/current/NAME/log.txt    always the latest run, so the path stays the same
logs/2026-12-30-1432/        a run before, named after its start

The kinds of events are up to the player, nothing here has to know them.
"""

from __future__ import annotations

import re
import threading
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

FOLDER = Path(__file__).parents[2] / "logs"
MAX_LOG_BYTES = 20_000_000  # somebody else in the network could write, too
MAX_PICTURES = 500  # per name
MAX_LINE_LENGTH = 4000  # characters
HEADER = f"{'time':<12}  {'tick':>7}  {'what':<8}  details"

_CURRENT = "current"
_STARTED = "started.txt"  # metadata of folders are not reliable: Linux may not know when
# one was created, Windows may give a new folder the time of a renamed one
_START_FORMAT = "%Y-%m-%d-%H%M"
_NAME = re.compile(r"[a-z0-9-]{1,40}")
_DEVICES = {
    "con",
    "prn",
    "aux",
    "nul",
    *(f"{kind}{i}" for kind in ("com", "lpt") for i in range(10)),
}


@dataclass(frozen=True)
class Event:
    time: datetime
    tick: int
    what: str
    details: str


class Logbook:
    """The log of one run. The run before is moved away, unless nobody reported anything."""

    def __init__(self, folder: Path = FOLDER) -> None:
        self.folder = folder / _CURRENT
        self._lock = threading.Lock()
        self._addresses: dict[str, str] = {}  # name -> who reported last
        self._full: set[str] = set()
        _archive(self.folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        started = datetime.now().strftime(_START_FORMAT)
        (self.folder / _STARTED).write_text(started + "\n", encoding="utf-8")

    def write(self, name: str, address: str, events: Sequence[Event]) -> list[str]:
        """Returns the new lines."""
        now = datetime.now()
        lines = [_line(event.time, event.tick, event.what, event.details) for event in events]
        with self._lock:
            if name in self._full:
                return []
            if self._addresses.get(name) != address:
                # with two addresses in one log, two devices use the same name
                self._addresses[name] = address
                lines.insert(0, _line(events[0].time if events else now, 0, "address", address))
            path = self.folder / name / "log.txt"
            if not path.exists():
                path.parent.mkdir(exist_ok=True)
                path.write_text(HEADER + "\n", encoding="utf-8")
            if path.stat().st_size > MAX_LOG_BYTES:
                self._full.add(name)
                lines = [_line(now, 0, "full", "nothing more is written here until the next run")]
            with path.open("a", encoding="utf-8") as file:
                file.writelines(line + "\n" for line in lines)
        return lines

    def save_picture(self, name: str, kind: str, png: bytes) -> str | None:
        """Returns the name of the new file, None if there are too many."""
        folder = self.folder / name
        with self._lock:
            folder.mkdir(exist_ok=True)
            pictures = list(folder.glob("*.png"))
            if len(pictures) >= MAX_PICTURES:
                return None
            number = 1 + sum(path.stem.rpartition("-")[0] == kind for path in pictures)
            path = folder / f"{kind}-{number}.png"
            path.write_bytes(png)
        return path.name


def is_name(name: str) -> bool:
    """Whether a folder may have this name, on Windows, too."""
    return _NAME.fullmatch(name) is not None and name not in _DEVICES


# --- Internals ----------------------------------------------------------------


def _line(time: datetime, tick: int, what: str, details: str) -> str:
    clock = time.strftime("%H:%M:%S.%f")[:-3]
    return _on_one_line(f"{clock}  {tick:>7}  {what:<8}  {details}")[:MAX_LINE_LENGTH].rstrip()


def _on_one_line(text: str) -> str:
    # also other control characters, which could do anything to a terminal
    return "".join(c if c.isprintable() else c.encode("unicode_escape").decode() for c in text)


def _archive(current: Path) -> None:
    if not current.is_dir() or not any(path.is_dir() for path in current.iterdir()):
        return
    name = _read_start(current / _STARTED)
    target, count = current.with_name(name), 1
    while target.exists():
        count += 1
        target = current.with_name(f"{name}-{count}")
    current.rename(target)


def _read_start(path: Path) -> str:
    try:
        text = path.read_text(encoding="utf-8").strip()
        datetime.strptime(text, _START_FORMAT)
    except (FileNotFoundError, ValueError):
        return "undated"  # somebody changed or removed it, the logs are still worth keeping
    return text
