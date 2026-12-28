"""Breeds worlds from those we like, until you stop it with Ctrl+C.

pls breed                          families of our favorites
pls breed dandelion find-03778     only of these worlds
pls breed --minutes 30             stop by itself

A child is kept if it is a find, as in "pls search", and looks different from
all worlds we have. Then it may have children itself. The album in
finds/<start>/index.md shows some children of each family, also while it runs.
"""

from __future__ import annotations

import argparse
import io
import multiprocessing
import sys
import time
from collections import Counter
from collections.abc import Sequence
from multiprocessing.pool import AsyncResult, Pool
from pathlib import Path

import numpy as np

from bigbang import fingerprint, library, scenes
from bigbang.bands import has_bands
from bigbang.breeding import Child, Member, Population
from bigbang.family_album import FamilyAlbum
from bigbang.fingerprint import Fingerprint
from bigbang.judge import Life, Outcome, Verdict, describe_life, judge
from bigbang.library import FINDS, StoredWorld
from bigbang.rule import Rule
from bigbang.views import strip
from bigbang.workers import DEFAULT_PROCESSES, start_process, stay_awake
from bigbang.world import Start

# What Dani likes best so far. The last two got 3 points in the first blind test.
FOUNDERS = (
    "dandelion",
    "crystals",
    "last-embers",
    "roadworks",
    "mirage",
    "creatures",
    "clockwork",
    "oncoming-traffic",
    "find-03778",
    "find-07363",
)
SAVE_SECONDS = 60.0
SEARCH_NAME = "%Y-%m-%d-%H%M%S-breed"
_STATUS_SECONDS = 60.0
_POLL_SECONDS = 0.05

type Judged = tuple[Verdict, Fingerprint | None]  # only of finds that are not just bands
type Described = tuple[Life, bytes]  # with its picture


def main(arguments: Sequence[str] | None = None, folder: Path = FINDS.parent) -> int:
    parser = argparse.ArgumentParser(
        prog="pls breed",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("worlds", nargs="*", default=FOUNDERS, help="the founders of the families")
    parser.add_argument("--minutes", type=float, help="stop after this time")
    parser.add_argument("--processes", type=int, default=DEFAULT_PROCESSES)
    parser.add_argument("--seed", type=int, help="for tests")
    options = parser.parse_args(arguments)
    try:
        founders = [find_founder(name) for name in options.worlds]
    except (library.UnknownWorldError, ValueError) as error:
        parser.error(str(error))
    album = FamilyAlbum(folder, time.strftime(SEARCH_NAME))
    print(f"Breeding {len(founders)} families with {options.processes} processes, stop with Ctrl+C")
    print(f"Album   {album.page.as_uri()}", flush=True)
    seconds = float("inf") if options.minutes is None else options.minutes * 60
    stay_awake()
    # Not a "with": we want to stop at once, not wait for the last children.
    pool = multiprocessing.Pool(options.processes, initializer=start_process)
    breeder = None
    try:
        breeder = Breeder(pool, album, founders, np.random.default_rng(options.seed))
        breeder.run(seconds, 2 * options.processes)
    except KeyboardInterrupt:
        pass  # the usual way to end it
    finally:
        pool.terminate()
        pool.join()
        if breeder:
            breeder.save()
            print(f"\n{breeder.status()}\nAlbum   {album.page.as_uri()}")
    return 0


def find_founder(name: str) -> StoredWorld:
    """Any world we can name, also a scene, but it has to start from the inv bang."""
    scene = next((scene for scene in scenes.load_all() if scene.name == name), None)
    world = scene.world if scene else library.find(name, library.load_all())
    if world.start is not Start.INV_BANG:
        raise ValueError(f"{name} does not start from the inv bang, only such worlds can be bred")
    return StoredWorld(name, world.rule, world.size, world.start)


class Breeder:
    def __init__(
        self,
        pool: Pool,
        album: FamilyAlbum,
        founders: Sequence[StoredWorld],
        rng: np.random.Generator,
    ) -> None:
        rules = [founder.rule for founder in founders]
        prints = pool.map(fingerprint.take, rules)
        for founder, picture in zip(founders, pool.map(take_picture, rules), strict=True):
            album.add_founder(founder.name, picture)
        members = [
            Member(founder.name, founder.name, founder.rule, taken)
            for founder, taken in zip(founders, prints, strict=True)
        ]
        self._pool = pool
        self._album = album
        self._population = Population(members)
        self._rng = rng
        self._outcomes: Counter[str] = Counter()
        self._start = time.monotonic()
        self._judging: list[tuple[Child, AsyncResult[Judged]]] = []
        # Recognizing species is slow, so only for the few that are new.
        self._describing: list[tuple[Child, Judged, AsyncResult[Described]]] = []

    def run(self, seconds: float, at_once: int) -> None:
        end = self._start + seconds
        next_save = next_status = self._start
        while (now := time.monotonic()) < end:
            while len(self._judging) < at_once:
                child = self._population.breed(self._rng)
                result = self._pool.apply_async(judge_child, (child.rule,))
                self._judging.append((child, result))
            self._collect()
            if now > next_save:
                self.save()
                next_save = now + SAVE_SECONDS
            if now > next_status:
                print(self.status(), flush=True)
                next_status = now + _STATUS_SECONDS
            time.sleep(_POLL_SECONDS)

    def save(self) -> None:
        self._album.save(self._population, self._outcomes)

    def status(self) -> str:
        minutes = int(time.monotonic() - self._start) // 60
        families = self._population.families.values()
        generation = max(member.generation for family in families for member in family)
        return (
            f"{minutes // 60}:{minutes % 60:02}  {self._outcomes.total():,} children > "
            f"{self._outcomes[Outcome.FIND]:,} finds > {self._album.count:,} kept, "
            f"up to generation {generation}"
        )

    def _collect(self) -> None:
        done = [entry for entry in self._judging if entry[1].ready()]
        self._judging = [entry for entry in self._judging if entry not in done]
        for child, result in done:
            judged = verdict, taken = result.get()
            self._outcomes[verdict.outcome] += 1
            if taken is not None and self._population.claim(taken):
                described = self._pool.apply_async(describe_child, (child.rule,))
                self._describing.append((child, judged, described))
        for entry in [entry for entry in self._describing if entry[2].ready()]:
            self._describing.remove(entry)
            child, (verdict, taken), described = entry
            if taken is not None:
                name = self._album.add(child, verdict, *described.get())
                self._population.add(name, child, taken)


def judge_child(rule: Rule) -> Judged:
    verdict = judge(rule, with_life=False)
    if verdict.outcome is not Outcome.FIND or has_bands(rule):
        return verdict, None
    return verdict, fingerprint.take(rule)


def describe_child(rule: Rule) -> Described:
    return describe_life(rule), take_picture(rule)


def take_picture(rule: Rule) -> bytes:
    picture = io.BytesIO()
    strip.render(rule, Start.INV_BANG).save(picture, "PNG")
    return picture.getvalue()


if __name__ == "__main__":
    sys.exit(main())
