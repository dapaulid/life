"""The strip: the life of a world in a few images side by side, each with a short trail."""

from __future__ import annotations

from collections.abc import Sequence

from PIL import Image

from ..area import whole_world
from ..rule import Rule
from ..world import DEFAULT_SIZE, Start, World
from .trail import paint

STRIP_TICKS = (100, 300, 1000, 3000)
TRAIL_TICKS = 12  # enough to tell what moves, and where to
_GAP = 4  # pixels
_GAP_COLOR = (60, 60, 60)


def render(rule: Rule, start: Start, ticks: Sequence[int] = STRIP_TICKS) -> Image.Image:
    size = DEFAULT_SIZE
    world = World(rule, size, start)
    image = Image.new("RGB", (len(ticks) * (size + _GAP) - _GAP, size), _GAP_COLOR)
    for i, tick in enumerate(ticks):
        world.advance(tick - world.tick)
        pixels = paint(list(world.frames(TRAIL_TICKS)), whole_world(size))
        image.paste(Image.fromarray(pixels), (i * (size + _GAP), 0))
    return image
