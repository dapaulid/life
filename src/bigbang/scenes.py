"""Scenes: interesting moments, stored as the recipe to compute them again.

There is no randomness after the start of a world. The rule, the start, the
size, the ticks and the area are therefore enough to show a scene again, in any
view, now or later. No image needs to be stored.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

from .area import Area
from .library import ROOT, StoredWorld
from .rule import Rule
from .world import Start

FOLDER = ROOT / "data" / "scenes"

_VALID_NAME = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")


class SceneError(ValueError):
    """The scene cannot be saved."""


@dataclass(frozen=True)
class Scene:
    name: str
    about: str  # what there is to see
    world: StoredWorld
    first_tick: int
    ticks: int
    area: Area


def load_all(folder: Path = FOLDER) -> list[Scene]:
    return [_load(path) for path in sorted(folder.glob("*.json"))]


def save(scene: Scene, folder: Path = FOLDER) -> Path:
    if not _VALID_NAME.fullmatch(scene.name):
        raise SceneError(f"{scene.name!r}: use small letters, digits and '-' for a scene name")
    path = folder / f"{scene.name}.json"
    if path.exists():
        raise SceneError(f"there is already a scene {scene.name!r}, delete {path} to replace it")
    content = {
        "about": scene.about,
        # The same keys as in data/worlds/.
        "size": scene.world.size,
        "rule": scene.world.rule.encode(),
        "initial": scene.world.start,
        "first_tick": scene.first_tick,
        "ticks": scene.ticks,
        "x": scene.area.x,
        "y": scene.area.y,
        "width": scene.area.width,
    }
    folder.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8", newline="\n")
    return path


def _load(path: Path) -> Scene:
    content = json.loads(path.read_text(encoding="utf-8"))
    name = f"scenes/{path.stem}"
    world = StoredWorld(
        name, Rule.decode(content["rule"]), content["size"], Start(content["initial"])
    )
    return Scene(
        name=path.stem,
        about=content["about"],
        world=world,
        first_tick=content["first_tick"],
        ticks=content["ticks"],
        area=Area(content["x"], content["y"], content["width"]),
    )
