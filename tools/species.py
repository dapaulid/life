"""Which species live in a world?

pls species creatures              at tick 1000
pls species creatures --tick 1500

Each pattern is put alone into an empty world to see if its shape comes back.
The example is a spot to look at with pls view NAME --film TICK --at X Y.
"""

from __future__ import annotations

import argparse
import sys
from collections import defaultdict
from collections.abc import Sequence

from bigbang import library
from bigbang.library import UnknownWorldError
from bigbang.rule import RuleError
from bigbang.species import Fate, Observer, Sighting, Species, SpeciesError
from bigbang.world import World

DEFAULT_TICK = 1000
_HEADER = ("Count", "Cells", "Period", "Movement", "Speed", "Example")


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
        sightings = Observer(stored.rule).observe(world.cells)
    except (UnknownWorldError, RuleError, SpeciesError) as error:
        parser.error(str(error))
    print(f"{stored.name}, start {stored.start}, size {stored.size}, tick {options.tick}")
    print()
    print(report(sightings))
    return 0


def report(sightings: Sequence[Sighting]) -> str:
    by_kind: defaultdict[Species | Fate, list[Sighting]] = defaultdict(list)
    for sighting in sightings:
        by_kind[sighting.kind].append(sighting)
    groups = sorted(by_kind.items(), key=lambda group: -len(group[1]))
    species = [(kind, seen) for kind, seen in groups if isinstance(kind, Species)]
    others = [(kind, seen) for kind, seen in groups if isinstance(kind, Fate)]

    rows = [_HEADER, *(_row(kind, seen) for kind, seen in species)]
    widths = [max(map(len, column)) for column in zip(*rows, strict=True)]
    lines = [
        "  ".join(text.ljust(width) for text, width in zip(row, widths, strict=True)).rstrip()
        for row in rows
    ]
    moving = sum(kind.is_moving for kind, _ in species)
    lines += ["", f"{len(species)} species, {moving} of them moving"]
    all_cells = _count_cells(sightings)
    for kind, seen in others:
        share = _count_cells(seen) / all_cells
        lines.append(f"{len(seen)} without species, alone it {kind} ({share:.0%} of the cells)")
    return "\n".join(lines)


def _row(species: Species, seen: Sequence[Sighting]) -> tuple[str, ...]:
    x, y = seen[0].pattern[0]
    cells = str(species.min_cells)
    if species.max_cells > species.min_cells:
        cells += f"-{species.max_cells}"
    speed = f"{species.speed:.2f}" if species.is_moving else "-"
    return str(len(seen)), cells, str(species.period), _movement(species), speed, f"{x} {y}"


def _movement(species: Species) -> str:
    parts = []
    if species.dx:
        parts.append(f"{abs(species.dx)} {'right' if species.dx > 0 else 'left'}")
    if species.dy:
        parts.append(f"{abs(species.dy)} {'up' if species.dy > 0 else 'down'}")
    return ", ".join(parts) or "none"


def _count_cells(sightings: Sequence[Sighting]) -> int:
    return sum(len(sighting.pattern) for sighting in sightings)


if __name__ == "__main__":
    sys.exit(main())
