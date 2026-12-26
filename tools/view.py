"""Look at a world: the same view for Dani and Claude.

pls view                                  the list of all worlds
pls view creatures --trail 900            image: who moved where from tick 900 on
pls view creatures --tick 900             text: the busiest area, cell by cell
pls view creatures --tick 900 --at 12 -40 text: the area around x = 12, y = -40

The big bang is at 0 0, x points right and y points up.
"""

from __future__ import annotations

import argparse
import re
import sys
from collections.abc import Callable, Sequence
from pathlib import Path

from bigbang import library
from bigbang.area import Area, busiest_area, whole_world
from bigbang.library import StoredWorld, UnknownWorldError
from bigbang.rule import RuleError
from bigbang.views import magnifier, trail
from bigbang.world import MIN_SIZE, Start, World

OUTPUT_FOLDER = library.ROOT / "build" / "view"
TRAIL_TICKS = 60
MAGNIFIER_TICKS = 4
MAGNIFIER_WIDTH = 24  # cells
MAX_FILE_NAME_LENGTH = 40  # rule strings would make very long names


def main(arguments: Sequence[str] | None = None, output_folder: Path = OUTPUT_FOLDER) -> int:
    parser = _parser()
    options = parser.parse_args(arguments)
    worlds = library.load_all()
    if options.name is None:
        print(_list(worlds))
        return 0
    if options.trail is None and options.tick is None:
        parser.error("what do you want to see? --trail TICK or --tick TICK")
    try:
        stored = library.find(options.name, worlds)
    except (UnknownWorldError, RuleError) as error:
        parser.error(f"{error} (all worlds: pls view)")

    size = options.size or stored.size
    if options.width and options.width > size:
        parser.error(f"--width {options.width} is wider than the world ({size})")
    world = World(stored.rule, size, options.start or stored.start)
    print(f"{stored.name}, start {options.start or stored.start}, size {size}")
    if options.trail is not None:
        _show_trail(world, stored, options, output_folder)
    else:
        _show_magnifier(world, options)
    return 0


# --- Views --------------------------------------------------------------------


def _show_trail(
    world: World, stored: StoredWorld, options: argparse.Namespace, output_folder: Path
) -> None:
    ticks = options.ticks or TRAIL_TICKS
    world.advance(options.trail)
    area = whole_world(world.size)
    if options.at or options.width:
        area = Area(*(options.at or (0, 0)), options.width or MAGNIFIER_WIDTH)
    alive_before = world.alive_count
    frames = list(world.frames(ticks))
    print(f"alive: {alive_before} at first, {world.alive_count} at tick {world.tick}")
    title = f"{stored.name[:MAX_FILE_NAME_LENGTH]}  ticks {options.trail} to {world.tick}"
    image = trail.render(frames, area, f"{title}, blue is early, orange is late")

    parts = [stored.name[:MAX_FILE_NAME_LENGTH], "trail", options.trail, ticks, world.size]
    if area != whole_world(world.size):
        parts += ["at", area.x, area.y, area.width]
    output_folder.mkdir(parents=True, exist_ok=True)
    path = output_folder / (re.sub(r"[^\w.\-]", "-", "-".join(map(str, parts))) + ".png")
    image.save(path)
    print(path)


def _show_magnifier(world: World, options: argparse.Namespace) -> None:
    world.advance(options.tick)
    width = options.width or min(MAGNIFIER_WIDTH, world.size)
    area = Area(*options.at, width) if options.at else busiest_area(world.cells, width)
    print(f"alive: {world.alive_count}, area around {area.x} {area.y}")
    print()
    frames = list(world.frames(options.ticks or MAGNIFIER_TICKS))
    print(magnifier.render(frames, options.tick, area))


def _list(worlds: list[StoredWorld]) -> str:
    name_width = max(len(world.name) for world in worlds)
    lines = [f"{'World':<{name_width}}  Start    Size"]
    lines += [f"{world.name:<{name_width}}  {world.start}  {world.size}" for world in worlds]
    return "\n".join(lines)


# --- Arguments ----------------------------------------------------------------


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pls view", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("name", nargs="?", help="name of a world, or a rule string")
    view = parser.add_mutually_exclusive_group()
    view.add_argument("--trail", type=_at_least(0), metavar="TICK", help="image of the movement")
    view.add_argument("--tick", type=_at_least(0), help="magnifier, cell by cell")
    parser.add_argument(
        "--ticks",
        type=_at_least(1),
        help=f"how many ticks (trail {TRAIL_TICKS}, magnifier {MAGNIFIER_TICKS})",
    )
    parser.add_argument("--at", type=int, nargs=2, metavar=("X", "Y"), help="middle of the area")
    parser.add_argument("--width", type=_at_least(1), help="width of the area in cells")
    parser.add_argument("--size", type=_at_least(MIN_SIZE), help="size of the world")
    parser.add_argument("--start", type=Start, choices=list(Start), help="other start")
    return parser


def _at_least(minimum: int) -> Callable[[str], int]:
    def number(text: str) -> int:
        value = int(text)
        if value < minimum:
            raise argparse.ArgumentTypeError(f"must be at least {minimum}, not {value}")
        return value

    return number


if __name__ == "__main__":
    sys.exit(main())
