"""Look at a world: the same view for Dani and Claude.

pls view                                  the list of all worlds and scenes
pls view creatures --film 850             film: tick by tick, in the colors of the player
pls view creatures --trail 900            image: who moved where from tick 900 on
pls view creatures --tick 900             text: the busiest area, cell by cell
pls view creatures --tick 900 --at 12 -40 text: the area around x = 12, y = -40
pls view walker-meets-blinker             a stored scene as film

The big bang is at 0 0, x points right and y points up.
--save NAME stores a film as scene: only the recipe, not the images.
"""

from __future__ import annotations

import argparse
import re
import sys
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

from bigbang import library, scenes
from bigbang.area import Area, busiest_area, whole_world
from bigbang.labels import LabeledWorld
from bigbang.library import StoredWorld, UnknownWorldError
from bigbang.rule import RuleError
from bigbang.scenes import Scene, SceneError
from bigbang.views import film, magnifier, trail
from bigbang.world import MIN_SIZE, Start, World

FILM_TICKS = 100
TRAIL_TICKS = 60
MAGNIFIER_TICKS = 4
MAGNIFIER_WIDTH = 24  # cells
MAX_FILE_NAME_LENGTH = 40  # rule strings would make very long names


@dataclass(frozen=True)
class Folders:
    output: Path = library.ROOT / "build" / "view"
    scenes: Path = scenes.FOLDER


def main(arguments: Sequence[str] | None = None, folders: Folders | None = None) -> int:
    folders = folders or Folders()
    parser = _parser()
    options = parser.parse_args(arguments)
    worlds = library.load_all()
    stored_scenes = scenes.load_all(folders.scenes)
    if options.name is None:
        print(_list(worlds, stored_scenes))
        return 0

    scene = next((scene for scene in stored_scenes if scene.name == options.name), None)
    try:
        stored = scene.world if scene else library.find(options.name, worlds)
    except (UnknownWorldError, RuleError) as error:
        parser.error(f"{error} (all worlds: pls view)")
    stored = StoredWorld(
        stored.name, stored.rule, options.size or stored.size, options.start or stored.start
    )
    if options.width and options.width > stored.size:
        parser.error(f"--width {options.width} is wider than the world ({stored.size})")
    if options.save and options.film is None:
        parser.error("--save needs --film: a scene is a film")

    area = _chosen_area(options, scene)
    print(f"{stored.name}, start {stored.start}, size {stored.size}")
    if options.trail is not None:
        _show_trail(stored, options.trail, options.ticks or TRAIL_TICKS, area, folders.output)
    elif options.tick is not None:
        _show_magnifier(stored, options.tick, options.ticks or MAGNIFIER_TICKS, area)
    elif options.film is not None:
        ticks = options.ticks or FILM_TICKS
        area = area or whole_world(stored.size)
        if options.save:
            new = Scene(options.save, options.about, stored, options.film, ticks, area)
            try:
                print(scenes.save(new, folders.scenes))
            except SceneError as error:
                parser.error(str(error))
        _show_film(stored, options.film, ticks, area, folders.output)
    elif scene:
        print(scene.about)
        ticks = options.ticks or scene.ticks
        _show_film(stored, scene.first_tick, ticks, area or scene.area, folders.output)
    else:
        parser.error("what do you want to see? --film, --trail or --tick, each with a TICK")
    return 0


# --- Views --------------------------------------------------------------------


def _show_film(stored: StoredWorld, first_tick: int, ticks: int, area: Area, output: Path) -> None:
    world = LabeledWorld(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    path = _output_path(output, stored, "film", first_tick, ticks, area, ".gif")
    film.save(((cells, world.labels) for cells in world.frames(ticks)), first_tick, area, path)
    print(path)


def _show_trail(
    stored: StoredWorld, first_tick: int, ticks: int, area: Area | None, output: Path
) -> None:
    area = area or whole_world(stored.size)
    world = World(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    alive_before = world.alive_count
    frames = list(world.frames(ticks))
    print(f"alive: {alive_before} at first, {world.alive_count} at tick {world.tick}")
    title = f"{stored.name[:MAX_FILE_NAME_LENGTH]}  ticks {first_tick} to {world.tick}"
    path = _output_path(output, stored, "trail", first_tick, ticks, area, ".png")
    trail.render(frames, area, f"{title}, blue is early, orange is late").save(path)
    print(path)


def _show_magnifier(stored: StoredWorld, first_tick: int, ticks: int, area: Area | None) -> None:
    world = World(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    area = area or busiest_area(world.cells, min(MAGNIFIER_WIDTH, stored.size))
    print(f"alive: {world.alive_count}, area around {area.x} {area.y}")
    print()
    print(magnifier.render(list(world.frames(ticks)), first_tick, area))


def _output_path(
    output: Path,
    stored: StoredWorld,
    view: str,
    first_tick: int,
    ticks: int,
    area: Area,
    extension: str,
) -> Path:
    parts = [stored.name[:MAX_FILE_NAME_LENGTH], view, first_tick, ticks, stored.size]
    if area != whole_world(stored.size):
        parts += ["at", area.x, area.y, area.width]
    output.mkdir(parents=True, exist_ok=True)
    return output / (re.sub(r"[^\w.\-]", "-", "-".join(map(str, parts))) + extension)


def _list(worlds: list[StoredWorld], stored_scenes: list[Scene]) -> str:
    name_width = max(len(world.name) for world in worlds)
    lines = [f"{'World':<{name_width}}  Start    Size"]
    lines += [f"{world.name:<{name_width}}  {world.start}  {world.size}" for world in worlds]
    lines += ["", f"{'Scene':<{name_width}}  About"]
    lines += [f"{scene.name:<{name_width}}  {scene.about}" for scene in stored_scenes]
    return "\n".join(lines)


# --- Arguments ----------------------------------------------------------------


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pls view", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("name", nargs="?", help="name of a world or scene, or a rule string")
    view = parser.add_mutually_exclusive_group()
    view.add_argument("--film", type=_at_least(0), metavar="TICK", help="film from this tick on")
    view.add_argument("--trail", type=_at_least(0), metavar="TICK", help="image of the movement")
    view.add_argument("--tick", type=_at_least(0), help="magnifier, cell by cell")
    parser.add_argument(
        "--ticks",
        type=_at_least(1),
        help=f"how many (film {FILM_TICKS}, trail {TRAIL_TICKS}, magnifier {MAGNIFIER_TICKS})",
    )
    parser.add_argument("--at", type=int, nargs=2, metavar=("X", "Y"), help="middle of the area")
    parser.add_argument("--width", type=_at_least(1), help="width of the area in cells")
    parser.add_argument("--size", type=_at_least(MIN_SIZE), help="size of the world")
    parser.add_argument("--start", type=Start, choices=list(Start), help="other start")
    parser.add_argument("--save", metavar="NAME", help="store the film as scene")
    parser.add_argument("--about", default="", metavar="TEXT", help="what the scene shows")
    return parser


def _chosen_area(options: argparse.Namespace, scene: Scene | None) -> Area | None:
    """The area asked for. What is missing comes from the scene, if there is one."""
    if options.at is None and options.width is None:
        return scene.area if scene else None
    x, y = options.at or ((scene.area.x, scene.area.y) if scene else (0, 0))
    return Area(x, y, options.width or (scene.area.width if scene else MAGNIFIER_WIDTH))


def _at_least(minimum: int) -> Callable[[str], int]:
    def number(text: str) -> int:
        value = int(text)
        if value < minimum:
            raise argparse.ArgumentTypeError(f"must be at least {minimum}, not {value}")
        return value

    return number


if __name__ == "__main__":
    sys.exit(main())
