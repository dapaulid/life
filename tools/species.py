"""Which species live in a world?

pls species creatures              at tick 1000
pls species creatures --tick 1500

Each pattern is put alone into an empty world to see if its shape comes back.
A mother leaves the children listed behind in every period.
The example is a spot to look at with pls view NAME --film TICK --at X Y.
"""

from __future__ import annotations

import argparse
import sys
from collections import defaultdict
from collections.abc import Mapping, Sequence

from bigbang import library, names
from bigbang.library import UnknownWorldError
from bigbang.names import Name
from bigbang.rule import RuleError
from bigbang.species import Fate, Kind, Mother, Observer, Sighting, Species, SpeciesError
from bigbang.world import World

DEFAULT_TICK = 1000
_HEADER = ("Name", "Count", "Cells", "Period", "Movement", "Speed", "Example", "Children")


def main(arguments: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="pls species",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("name", help="name of a world, or a rule string")
    parser.add_argument("--tick", type=int, default=DEFAULT_TICK, help="when to look")
    options = parser.parse_args(arguments)
    try:
        stored = library.find(options.name, library.load_all())
        world = World(stored.rule, stored.size, stored.start)
        world.advance(options.tick)
        observer = Observer(stored.rule)
        sightings = observer.observe(world.cells)
    except (UnknownWorldError, RuleError, SpeciesError) as error:
        parser.error(str(error))
    print(f"{stored.name}, start {stored.start}, size {stored.size}, tick {options.tick}")
    print()
    print(report(sightings, names.load(stored.rule, observer)))
    return 0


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
