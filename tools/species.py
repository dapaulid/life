"""Which species live in a world?

pls species creatures              at tick 1000
pls species creatures --tick 1500

Each pattern is put alone into an empty world to see if its shape comes back.
A mother leaves the children listed behind in every period.
pls species creatures --tick 1050 --alone 114 68    what becomes of the one closest to
                                                   there, alone in an empty world
The example is a spot to look at with pls view NAME --film TICK --at X Y.
"""

from __future__ import annotations

import argparse
import sys
from collections import Counter, defaultdict
from collections.abc import Mapping, Sequence

from bigbang import library, names
from bigbang.library import UnknownWorldError
from bigbang.names import Name, describe
from bigbang.rule import RuleError
from bigbang.species import Fate, Kind, Mother, Observer, Sighting, Species, SpeciesError
from bigbang.world import Start, World

DEFAULT_TICK = 1000
ALONE_TICKS = 240  # twelve children of a walker mother
_ALONE_ROWS = 12
_MAX_ALONE_CELLS = 1000  # it gets slow, and there is nothing left to tell apart
_HEADER = ("Name", "Count", "Cells", "Period", "Movement", "Speed", "Example", "Children")


def main(arguments: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="pls species",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("name", help="name of a world, or a rule string")
    parser.add_argument("--tick", type=int, default=DEFAULT_TICK, help="when to look")
    parser.add_argument("--start", type=Start, choices=list(Start), help="other start")
    parser.add_argument("--alone", type=int, nargs=2, metavar=("X", "Y"), help="only this one")
    parser.add_argument("--ticks", type=int, default=ALONE_TICKS, help="how long to watch it alone")
    options = parser.parse_args(arguments)
    try:
        stored = library.find(options.name, library.load_all())
        start = options.start or stored.start
        world = World(stored.rule, stored.size, start)
        world.advance(options.tick)
        observer = Observer(stored.rule)
        sightings = observer.observe(world.cells)
    except (UnknownWorldError, RuleError, SpeciesError) as error:
        parser.error(str(error))
    print(f"{stored.name}, start {start}, size {stored.size}, tick {options.tick}")
    print()
    known = names.load(stored.rule, observer)
    if not options.alone:
        print(report(sightings, known))
    elif sightings:
        x, y = options.alone
        closest = min(sightings, key=lambda sighting: _distance(sighting, x, y, stored.size))
        print(watch_alone(observer, closest, options.tick, options.ticks, known))
    return 0


def watch_alone(
    observer: Observer, sighting: Sighting, first_tick: int, ticks: int, names: Mapping[Kind, Name]
) -> str:
    x, y = sighting.pattern[0]
    lines = [
        f"Alone from {x} {y}: {describe(sighting.kind, names)}",
        "",
        "Tick   Cells  What is there",
    ]
    spots, step = sighting.pattern, max(1, ticks // _ALONE_ROWS)
    for tick in range(ticks + 1):
        if tick % step == 0 or not spots:
            counts = Counter(describe(s.kind, names) for s in observer.observe_plane(spots))
            what = "; ".join(f"{count} {text}" for text, count in counts.most_common())
            lines.append(f"{first_tick + tick:<5}  {len(spots):<5}  {what or 'nothing'}")
        if not spots:
            break
        if len(spots) > _MAX_ALONE_CELLS:
            lines.append(f"stopped at tick {first_tick + tick}, more than {_MAX_ALONE_CELLS} cells")
            break
        spots = observer.advance(spots)
    return "\n".join(lines)


def _distance(sighting: Sighting, x: int, y: int, size: int) -> int:
    """To its closest cell, also across the edge."""

    def along_axis(a: int, b: int) -> int:
        return min((a - b) % size, (b - a) % size)

    return min(max(along_axis(x, a), along_axis(y, b)) for a, b in sighting.pattern)


def report(sightings: Sequence[Sighting], names: Mapping[Kind, Name]) -> str:
    by_kind: defaultdict[Kind, list[Sighting]] = defaultdict(list)
    for sighting in sightings:
        by_kind[sighting.kind].append(sighting)
    groups = sorted(by_kind.items(), key=lambda group: -len(group[1]))
    species = [(kind, seen) for kind, seen in groups if not isinstance(kind, Fate)]
    others = [(kind, seen) for kind, seen in groups if isinstance(kind, Fate)]

    rows = [_HEADER, *(_row(kind, seen, names) for kind, seen in species)]
    widths = [max(map(len, column)) for column in zip(*rows, strict=True)]
    lines = [
        "  ".join(text.ljust(width) for text, width in zip(row, widths, strict=True)).rstrip()
        for row in rows
    ]
    moving = sum(kind.is_moving for kind, _ in species)
    mothers = sum(isinstance(kind, Mother) for kind, _ in species)
    lines += ["", f"{len(species)} species, {moving} of them moving, {mothers} of them mothers"]
    all_cells = _count_cells(sightings)
    for kind, seen in others:
        share = _count_cells(seen) / all_cells
        lines.append(f"{len(seen)} without species, alone it {kind} ({share:.0%} of the cells)")
    return "\n".join(lines)


def _row(
    kind: Species | Mother, seen: Sequence[Sighting], names: Mapping[Kind, Name]
) -> tuple[str, ...]:
    x, y = seen[0].pattern[0]
    if isinstance(kind, Species):
        fewest, most, children = kind.min_cells, kind.max_cells, ""
    else:
        sizes = [len(sighting.pattern) for sighting in seen]
        fewest, most, children = min(sizes), max(sizes), _children(kind, names)
    cells = f"{fewest}-{most}" if most > fewest else str(fewest)
    speed = f"{kind.speed:.2f}" if kind.is_moving else "-"
    name = names[kind].text if kind in names else "-"
    period = str(kind.period)
    return name, str(len(seen)), cells, period, kind.direction, speed, f"{x} {y}", children


def _children(mother: Mother, names: Mapping[Kind, Name]) -> str:
    return " + ".join(
        names[child].text if child in names else f"{child.min_cells} cells"
        for child in mother.children
    )


def _count_cells(sightings: Sequence[Sighting]) -> int:
    return sum(len(sighting.pattern) for sighting in sightings)


if __name__ == "__main__":
    sys.exit(main())
