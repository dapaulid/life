"""Look at a world: the same view for Dani and Claude.

pls view                                  the list of all worlds and scenes
pls view creatures                        only the link into the player
pls view creatures --film 850             film: tick by tick, in the colors of the player
pls view creatures --trail 900            image: who moved where from tick 900 on
pls view creatures --tick 900             text: the busiest area, cell by cell
pls view creatures --tick 900 --at 12 -40 text: the area around x = 12, y = -40
pls view walker-meets-blinker             a stored scene as film
pls view mother-meets-walker --colors species    each species in its own color, with a legend

The big bang is at 0 0, x points right and y points up.
--width and --height always come together; without them the area is 24 x 24.
--portraits TICK shows what stands out there and what becomes of it, for Claude.
--sheet shows moments of a film side by side in one image, for Claude.
--save NAME stores a film as scene: only the recipe, not the images.
In the terminal of VS Code, films and trails open in a tab by themselves.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path

from bigbang import library, player, scenes, species_colors
from bigbang.area import Area, busiest_area, whole_world
from bigbang.labels import LABEL_COLORS, Frame, LabeledWorld
from bigbang.library import StoredWorld, UnknownWorldError
from bigbang.rule import RuleError
from bigbang.scenes import Scene, SceneError
from bigbang.species import SpeciesError
from bigbang.tracks import STREAM_TICKS
from bigbang.views import film, magnifier, portraits, trail
from bigbang.world import MIN_SIZE, Start, World, checksum

FILM_TICKS = 100
TRAIL_TICKS = 60
MAGNIFIER_TICKS = 4
PORTRAIT_TICKS = 400
AREA_SIZE = 24  # cells, width and height unless given
MAX_FILE_NAME_LENGTH = 40  # rule strings would make very long names
NO_SERVER = (
    "(from disk; while pls serve runs, the links lead there, with the button to show something)"
)
OUTDATED_SCENE = (
    "WARNING: this is not what the scene showed when it was saved, the checksum differs. "
    "The simulation or the labels have changed since; git log on the scene file leads to "
    "the code of that time."
)


class Colors(StrEnum):
    PLAYER = "player"  # ancestry, exactly as in the player
    SPECIES = "species"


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
    if (options.width is None) != (options.height is None):
        parser.error("--width and --height belong together")
    if options.width and max(options.width, options.height) > stored.size:
        parser.error(f"the area is larger than the world ({stored.size} x {stored.size})")
    if options.save and options.film is None:
        parser.error("--save needs --film: a scene is a film")
    others = (options.tick, options.trail, options.portraits)
    if options.portraits is not None and (options.at or options.width):
        parser.error("--portraits looks at the whole world, without an area")
    if options.colors is Colors.SPECIES and others != (None, None, None):
        parser.error("--colors is only for films")
    if options.sheet and others != (None, None, None):
        parser.error("--sheet is only for films")

    area = _chosen_area(options, stored, scene)
    print(f"{stored.name}, start {stored.start}, size {stored.size}")
    is_outdated = False
    image: Path | None = None
    first_tick = 0
    if options.trail is not None:
        first_tick = options.trail
        image = _show_trail(
            stored, options.trail, options.ticks or TRAIL_TICKS, area, folders.output
        )
    elif options.portraits is not None:
        first_tick, area = options.portraits, None
        ticks = options.ticks or PORTRAIT_TICKS
        try:
            image = _show_portraits(stored, first_tick, ticks, folders.output, options)
        except portraits.CrowdedError as error:
            parser.error(str(error))
    elif options.tick is not None:
        first_tick = options.tick
        area = _show_magnifier(stored, options.tick, options.ticks or MAGNIFIER_TICKS, area)
    elif options.film is not None:
        first_tick = options.film
        ticks = options.ticks or FILM_TICKS
        area = area or whole_world(stored.size)
        frames = _play(stored, options.film, ticks)
        if options.save:
            shown = scenes.checksum(frames, area)
            new = Scene(options.save, options.about, stored, options.film, ticks, area, shown)
            try:
                print(f"saved as {scenes.save(new, folders.scenes)}")
            except SceneError as error:
                parser.error(str(error))
        try:
            image = _show_film(stored, frames, options.film, area, folders.output, options)
        except SpeciesError as error:
            parser.error(str(error))
    elif scene:
        print(scene.about)
        first_tick = scene.first_tick
        area = area or scene.area
        frames = _play(stored, scene.first_tick, options.ticks or scene.ticks)
        try:
            image = _show_film(stored, frames, scene.first_tick, area, folders.output, options)
        except SpeciesError as error:
            parser.error(str(error))
        is_unchanged = (stored, len(frames), area) == (scene.world, scene.ticks, scene.area)
        if is_unchanged and scenes.checksum(frames, area) != scene.checksum:
            print(OUTDATED_SCENE, file=sys.stderr)
            is_outdated = True
    elif area or options.ticks or options.sheet or options.colors is Colors.SPECIES:
        parser.error(
            "what do you want to see? --film, --trail, --tick or --portraits, each with a TICK"
        )

    print()
    page = player.served_page()
    if image:
        print(f"Image   {image}")
    if first_tick:
        print(f"Moment  {player.link(stored, first_tick, area, page)}")
    print(f"Player  {player.link(stored, page=page)}")
    if not page:
        print(NO_SERVER)
    if image:
        _open_in_vscode(image)
    return 1 if is_outdated else 0


# --- Views --------------------------------------------------------------------


def _play(stored: StoredWorld, first_tick: int, ticks: int) -> list[Frame]:
    world = LabeledWorld(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    return world.labeled_frames(ticks)


def _show_film(
    stored: StoredWorld,
    frames: list[Frame],
    first_tick: int,
    area: Area,
    output: Path,
    options: argparse.Namespace,
) -> Path:
    view, palette = "film", LABEL_COLORS
    if options.colors is Colors.SPECIES:
        colored = species_colors.color(stored.rule, [cells for cells, _ in frames])
        view, palette, frames = "film-species", species_colors.PALETTE, colored.frames
        visible = {
            number
            for cells, numbers in frames
            for number in area.cut(numbers)[area.cut(cells) == 1].tolist()
        }
        for number, color, meaning in colored.legend:
            if number in visible:
                print(f"{color:<8}{meaning}")
    if options.sheet:
        path = _output_path(output, stored, f"{view}-sheet", first_tick, len(frames), area, ".png")
        film.save_sheet(frames, first_tick, area, path, palette)
    else:
        path = _output_path(output, stored, view, first_tick, len(frames), area, ".gif")
        film.save(frames, first_tick, area, path, palette)
    return path


def _show_trail(
    stored: StoredWorld, first_tick: int, ticks: int, area: Area | None, output: Path
) -> Path:
    area = area or whole_world(stored.size)
    world = World(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    alive_before = world.alive_count
    frames = list(world.frames(ticks))
    print(f"alive: {alive_before} at first, {world.alive_count} at tick {world.tick}")
    title = f"{stored.name[:MAX_FILE_NAME_LENGTH]}  ticks {first_tick} to {world.tick}"
    path = _output_path(output, stored, "trail", first_tick, ticks, area, ".png")
    trail.render(frames, area, f"{title}, blue is early, orange is late").save(path)
    return path


def _show_magnifier(stored: StoredWorld, first_tick: int, ticks: int, area: Area | None) -> Area:
    world = World(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    area = area or busiest_area(world.cells, *_default_size(stored))
    print(
        f"alive: {world.alive_count}, checksum {checksum(world.cells)}, "
        f"area around {area.x} {area.y}"
    )
    print()
    print(magnifier.render(list(world.frames(ticks)), first_tick, area))
    return area


def _show_portraits(
    stored: StoredWorld, first_tick: int, ticks: int, output: Path, options: argparse.Namespace
) -> Path | None:
    """Each with the command for a film of it, so that Dani and Claude can talk
    about the same thing."""
    world = World(stored.rule, stored.size, stored.start)
    world.advance(first_tick)
    frames = list(world.frames(ticks))
    stream, found = portraits.find(frames)
    if stream:
        dx, dy = stream.dx / STREAM_TICKS, stream.dy / STREAM_TICKS
        print(f"{stream.share:.0%} of the cells go with the stream, speed {dx:+g} {dy:+g}")
    else:
        print("no common stream")
    if not found:
        print("nothing stands out")
        return None
    other_world = f" --size {options.size}" if options.size else ""
    other_world += f" --start {options.start}" if options.start else ""
    for number, portrait in enumerate(found, 1):
        start, duration, area = portrait.film(stored.size)
        print(portrait.title(number, first_tick))
        print(
            f"    pls view {options.name}{other_world} --film {first_tick + start} "
            f"--ticks {duration} --at {area.x} {area.y} "
            f"--width {area.width} --height {area.height}"
        )
    whole = whole_world(stored.size)
    path = _output_path(output, stored, "portraits", first_tick, ticks, whole, ".png")
    portraits.render(frames, first_tick, found).save(path)
    return path


def _open_in_vscode(path: Path) -> None:
    """Only if we are in its terminal. The terminal itself shows images only with
    a setting that is off by default."""
    editor = shutil.which("code")
    if editor and os.environ.get("TERM_PROGRAM") == "vscode":
        # if it does not open, the path is still there to click
        subprocess.run([editor, "--reuse-window", str(path)], check=False)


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
        parts += ["at", area.x, area.y, area.width, area.height]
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
    view.add_argument(
        "--portraits", type=_at_least(0), metavar="TICK", help="single things and their lives"
    )
    view.add_argument("--tick", type=_at_least(0), help="magnifier, cell by cell")
    parser.add_argument(
        "--ticks",
        type=_at_least(1),
        help=f"how many (film {FILM_TICKS}, trail {TRAIL_TICKS}, "
        f"magnifier {MAGNIFIER_TICKS}, portraits {PORTRAIT_TICKS})",
    )
    parser.add_argument("--at", type=int, nargs=2, metavar=("X", "Y"), help="middle of the area")
    parser.add_argument("--width", type=_at_least(1), help="width of the area in cells")
    parser.add_argument("--height", type=_at_least(1), help="height of the area in cells")
    parser.add_argument("--size", type=_at_least(MIN_SIZE), help="size of the world")
    parser.add_argument("--start", type=Start, choices=list(Start), help="other start")
    parser.add_argument(
        "--colors",
        type=Colors,
        choices=list(Colors),
        default=Colors.PLAYER,
        help="of a film: ancestry as in the player (default), or species",
    )
    parser.add_argument("--sheet", action="store_true", help="one image instead of a film")
    parser.add_argument("--save", metavar="NAME", help="store the film as scene")
    parser.add_argument("--about", default="", metavar="TEXT", help="what the scene shows")
    return parser


def _chosen_area(
    options: argparse.Namespace, stored: StoredWorld, scene: Scene | None
) -> Area | None:
    """The area asked for. What is missing comes from the scene, if there is one."""
    if options.at is None and options.width is None:
        return scene.area if scene else None
    x, y = options.at or ((scene.area.x, scene.area.y) if scene else (0, 0))
    if options.width:
        return Area(x, y, options.width, options.height)
    if scene:
        return Area(x, y, scene.area.width, scene.area.height)
    return Area(x, y, *_default_size(stored))


def _default_size(stored: StoredWorld) -> tuple[int, int]:
    """Width and height of an area."""
    side = min(AREA_SIZE, stored.size)
    return side, side


def _at_least(minimum: int) -> Callable[[str], int]:
    def number(text: str) -> int:
        value = int(text)
        if value < minimum:
            raise argparse.ArgumentTypeError(f"must be at least {minimum}, not {value}")
        return value

    return number


if __name__ == "__main__":
    sys.exit(main())
