"""Searches for worlds worth a look, until you stop it with Ctrl+C.

pls search                 a new search with its own album
pls search --minutes 30    stop by itself

Tries random rules from inv bang, half of them with left and right (almost)
alike. A find has room and a long story: it takes over 1000 ticks to repeat.
The album in finds/<start of the search>/index.md shows the best of each
category, also while the search is running. finds/index.md lists all searches.
pls view find-12 --film 600 works for all finds.
"""

from __future__ import annotations

import argparse
import io
import multiprocessing
import os
import signal
import sys
import time
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from multiprocessing.pool import AsyncResult, Pool
from pathlib import Path

import numpy as np

from bigbang.album import Album, Find
from bigbang.judge import Category, Outcome, Verdict, judge
from bigbang.library import FINDS
from bigbang.random_rules import random_rule
from bigbang.rule import Rule
from bigbang.views import strip
from bigbang.world import Start

# Two cores stay free, so that the computer can still be used.
DEFAULT_PROCESSES = max(1, (os.cpu_count() or 1) - 2)
BATCH_SECONDS = 2.0  # so often a process reports what it has done
SAVE_SECONDS = 10.0
SEARCH_NAME = "%Y-%m-%d-%H%M%S"  # start time, sorts by itself
MAX_BREAKS = 8  # entries flipped in a mirrored rule
_STATUS_SECONDS = 1.0
_QUIET_STATUS_SECONDS = 60.0  # when the output goes to a file
_POLL_SECONDS = 0.1
_COLUMNS = "{:<9} {:<11} {:<19} {:>9} {:>6} {:>8} {:>8} {:>11} {:>11}"
_HEADER = _COLUMNS.format(
    "Time", "Find", "Category", "Story", "Alive", "Species", "Mothers", "Directions", "Velocities"
)
_HEADER_EVERY = 20  # rows


@dataclass
class Batch:
    """What a process has done."""

    outcomes: Counter[str] = field(default_factory=Counter)
    finds: list[tuple[Verdict, Rule, str, bytes]] = field(default_factory=list)  # origin, picture


def main(arguments: Sequence[str] | None = None, folder: Path = FINDS.parent) -> int:
    parser = argparse.ArgumentParser(
        prog="pls search",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--minutes", type=float, help="stop after this time")
    parser.add_argument("--processes", type=int, default=DEFAULT_PROCESSES)
    parser.add_argument("--seed", type=int, help="the same random rules again, for tests")
    options = parser.parse_args(arguments)
    album = Album(folder, time.strftime(SEARCH_NAME))
    print(f"Searching with {options.processes} processes, stop with Ctrl+C")
    print(f"Album   {album.page.as_uri()}")
    print("Only finds that get a picture in the album are listed here.")
    print(flush=True)
    album.save({})
    seconds = float("inf") if options.minutes is None else options.minutes * 60
    console = Console()
    _stay_awake()
    # Not a "with": we want to stop at once, not wait for the last batches.
    pool = multiprocessing.Pool(options.processes, initializer=_start_process)
    try:
        _search(pool, album, console, options.processes, seconds, options.seed)
    except KeyboardInterrupt:
        pass  # the usual way to end the search
    finally:
        pool.terminate()
        pool.join()
        album.save(console.take_unsaved())
        console.end(album)
    return 0


def search_batch(seed: Sequence[int], seconds: float = BATCH_SECONDS) -> Batch:
    """Tries random rules for some time, longer if it has something at the end."""
    rng = np.random.default_rng(seed)
    batch = Batch()
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        breaks = int(rng.integers(MAX_BREAKS + 1)) if rng.random() < 0.5 else None
        rule = random_rule(rng, breaks)
        verdict = judge(rule)
        batch.outcomes[verdict.outcome] += 1
        if verdict.outcome is Outcome.FIND:
            picture = io.BytesIO()
            if verdict.life and verdict.life.category is not Category.BANDS:
                strip.render(rule, Start.INV_BANG).save(picture, "PNG")
            origin = "random" if breaks is None else f"mirrored with {breaks} breaks"
            batch.finds.append((verdict, rule, origin, picture.getvalue()))
    return batch


class Console:
    """One line per new picture, and below them a status that is always up to date."""

    def __init__(self) -> None:
        self.outcomes: Counter[str] = Counter()
        self._unsaved: Counter[str] = Counter()
        self._start = time.monotonic()
        self._is_live = sys.stdout.isatty()
        self._last_status = self._start
        self._status_width = 0
        self._rows = 0

    def count(self, outcomes: Counter[str]) -> None:
        self.outcomes += outcomes
        self._unsaved += outcomes

    def take_unsaved(self) -> Counter[str]:
        unsaved, self._unsaved = self._unsaved, Counter()
        return unsaved

    def show_find(self, find: Find) -> None:
        self._clear_status()
        if self._rows % _HEADER_EVERY == 0:
            print(_HEADER)
        self._rows += 1
        life = find.life
        row = (time.strftime("%H:%M:%S"), find.name, life.category, find.story_text)
        numbers = (life.species, life.mothers, life.directions, life.velocities)
        print(_COLUMNS.format(*row, f"{find.alive:.1%}", *numbers), flush=True)

    def show_status(self) -> None:
        now = time.monotonic()
        if now - self._last_status < (_STATUS_SECONDS if self._is_live else _QUIET_STATUS_SECONDS):
            return
        self._last_status = now
        if self._is_live:
            text = self.status()
            print("\r" + text.ljust(self._status_width), end="", flush=True)
            self._status_width = len(text)
        else:
            print(self.status(), flush=True)

    def status(self) -> str:
        seconds = time.monotonic() - self._start
        minutes, rest = divmod(int(seconds), 60)
        tried = self.outcomes.total()
        with_room = self.outcomes[Outcome.SHORT] + self.outcomes[Outcome.FIND]
        return (
            f"{minutes // 60}:{minutes % 60:02}:{rest:02}  {tried:,} rules "
            f"({tried / max(seconds, 1):.0f}/s) > {with_room:,} with room "
            f"> {self.outcomes[Outcome.FIND]:,} finds"
        )

    def end(self, album: Album) -> None:
        self._clear_status()
        print()
        print(self.status())
        for category, finds in album.shown.items():
            print(f"  {category:<20}{len(finds):>3} pictures")
        print(f"  {Category.BANDS:<20}{album.bands:>3} without picture")
        print()
        print(f"Album   {album.page.as_uri()}")

    def _clear_status(self) -> None:
        if self._status_width:
            print("\r" + " " * self._status_width + "\r", end="")
            self._status_width = 0


# --- Internals ----------------------------------------------------------------


def _search(
    pool: Pool,
    album: Album,
    console: Console,
    processes: int,
    seconds: float,
    seed: int | None,
) -> None:
    first_seed = np.random.SeedSequence(seed).entropy
    batches = 0
    running: list[AsyncResult[Batch]] = []
    end = time.monotonic() + seconds
    next_save = time.monotonic() + SAVE_SECONDS
    while time.monotonic() < end:
        while len(running) < 2 * processes:  # the next one is ready when a process is done
            running.append(pool.apply_async(search_batch, ([first_seed, batches],)))
            batches += 1
        done = [result for result in running if result.ready()]
        running = [result for result in running if result not in done]
        for result in done:
            batch = result.get()
            console.count(batch.outcomes)
            for verdict, rule, origin, picture in batch.finds:
                if find := album.add(verdict, rule, origin, picture):
                    console.show_find(find)
        if time.monotonic() > next_save:
            album.save(console.take_unsaved())
            next_save = time.monotonic() + SAVE_SECONDS
        console.show_status()
        time.sleep(_POLL_SECONDS)


def _start_process() -> None:
    signal.signal(signal.SIGINT, signal.SIG_IGN)  # Ctrl+C is for the main process
    if sys.platform == "win32":
        import ctypes

        below_normal = 0x4000
        kernel = ctypes.windll.kernel32
        kernel.SetPriorityClass(ctypes.c_void_p(kernel.GetCurrentProcess()), below_normal)
    else:
        os.nice(10)


def _stay_awake() -> None:
    """Windows would go to sleep in the middle of the night. The screen may turn off.
    Ends by itself with this process."""
    if sys.platform == "win32":
        import ctypes

        continuous, system_required = 0x80000000, 0x1
        ctypes.windll.kernel32.SetThreadExecutionState(continuous | system_required)


if __name__ == "__main__":
    sys.exit(main())
