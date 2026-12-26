from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest

from bigbang import library, scenes
from bigbang.area import Area
from bigbang.scenes import Scene, SceneError
from bigbang.world import Start

SCENE = Scene(
    name="two-meet",
    about="a – b",
    world=library.find("creatures", library.load_all()),
    first_tick=5,
    ticks=7,
    area=Area(1, -2, 9, 5),
    checksum="0123abcd",
)


def test_saved_scene_is_loaded_the_same(tmp_path: Path) -> None:
    scenes.save(SCENE, tmp_path)
    [loaded] = scenes.load_all(tmp_path)
    assert loaded.world.rule == SCENE.world.rule
    assert loaded.world.start is Start.INV_BANG
    assert replace(loaded, world=SCENE.world) == SCENE


def test_scene_is_not_overwritten(tmp_path: Path) -> None:
    scenes.save(SCENE, tmp_path)
    with pytest.raises(SceneError, match="already"):
        scenes.save(SCENE, tmp_path)


@pytest.mark.parametrize("name", ["", "Two", "../two", "two meet", "-two"])
def test_bad_names_are_refused(name: str, tmp_path: Path) -> None:
    with pytest.raises(SceneError):
        scenes.save(replace(SCENE, name=name), tmp_path)


def test_stored_scenes_are_valid() -> None:
    for scene in scenes.load_all():
        assert scene.about
        assert max(scene.area.width, scene.area.height) <= scene.world.size


@pytest.mark.parametrize("scene", scenes.load_all(), ids=lambda scene: scene.name)
def test_stored_scenes_show_what_they_did(scene: Scene) -> None:
    assert scenes.checksum(scene.play(), scene.area) == scene.checksum


def test_checksum_notices_cells_and_labels() -> None:
    cells, labels = SCENE.play()[0]
    same = scenes.checksum([(cells, labels)], SCENE.area)
    x, y = SCENE.area.x + 128, SCENE.area.y + 128
    other_cells, other_labels = cells.copy(), labels.copy()
    other_cells[y, x] ^= 1
    other_labels[y, x] += 1
    assert scenes.checksum([(other_cells, labels)], SCENE.area) != same
    assert scenes.checksum([(cells, other_labels)], SCENE.area) != same
