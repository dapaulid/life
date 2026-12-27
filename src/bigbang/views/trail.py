"""The trail: many ticks in one image, like a long exposure."""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
import numpy.typing as npt
from PIL import Image, ImageDraw

from ..area import Area
from ..world import Cells

# A cell has the color of the last tick in which it was alive.
_EARLY = np.array([0, 80, 255])  # blue
_MIDDLE = np.array([128, 180, 128])
_LATE = np.array([255, 80, 0])  # orange
_NEVER_ALIVE = (0, 0, 0)

_FRAME_COLOR = (60, 60, 60)
_LABEL_COLOR = (230, 230, 230)
_WORLD_PIXELS = 1024  # aimed at for the longer side; cells get as large as fits
_MIN_WIDTH = 480  # pixels, room for the title above a narrow area
_MARGIN = 36  # pixels, room for the labels
_MIN_LABEL_DISTANCE = 50  # pixels
_LABEL_STEPS = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)  # cells


def render(frames: Sequence[Cells], area: Area, title: str) -> Image.Image:
    pixels = paint(frames, area)
    scale = max(1, _WORLD_PIXELS // max(area.width, area.height))
    world = Image.fromarray(pixels).resize(
        (area.width * scale, area.height * scale), Image.Resampling.NEAREST
    )
    image_size = (max(world.width, _MIN_WIDTH) + 2 * _MARGIN, world.height + 2 * _MARGIN)
    image = Image.new("RGB", image_size, _FRAME_COLOR)
    image.paste(world, (_MARGIN, _MARGIN))
    _draw_labels(ImageDraw.Draw(image), area, scale, title)
    return image


def paint(frames: Sequence[Cells], area: Area) -> npt.NDArray[np.uint8]:
    """One pixel per cell, without any labels."""
    pixels = np.full((area.height, area.width, 3), _NEVER_ALIVE, dtype=np.uint8)
    for i, cells in enumerate(frames):
        progress = i / max(1, len(frames) - 1)
        pixels[area.cut(cells) == 1] = _color(progress)
    return pixels


def _color(progress: float) -> tuple[int, ...]:
    if progress < 0.5:
        mixed = _EARLY + (_MIDDLE - _EARLY) * progress * 2
    else:
        mixed = _MIDDLE + (_LATE - _MIDDLE) * (progress * 2 - 1)
    return tuple(int(channel) for channel in mixed)


def _draw_labels(draw: ImageDraw.ImageDraw, area: Area, scale: int, title: str) -> None:
    """The title above, x below and y on the left."""
    draw.text((_MARGIN, _MARGIN // 2), title, fill=_LABEL_COLOR, anchor="lm")
    bottom = _MARGIN + area.height * scale
    step = next(
        (step for step in _LABEL_STEPS if step * scale >= _MIN_LABEL_DISTANCE), _LABEL_STEPS[-1]
    )
    for column in range(area.width):
        x, middle = area.left + column, _middle(column, scale)
        if x % step == 0:
            draw.line((middle, bottom, middle, bottom + 4), fill=_LABEL_COLOR)
            draw.text((middle, bottom + 6), str(x), fill=_LABEL_COLOR, anchor="mt")
    for row in range(area.height):
        y, middle = area.top - row, _middle(row, scale)
        if y % step == 0:
            draw.line((_MARGIN - 4, middle, _MARGIN, middle), fill=_LABEL_COLOR)
            draw.text((_MARGIN - 6, middle), str(y), fill=_LABEL_COLOR, anchor="rm")


def _middle(cell: int, scale: int) -> int:
    """Pixel in the middle of a row or column."""
    return _MARGIN + cell * scale + scale // 2
