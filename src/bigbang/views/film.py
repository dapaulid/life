"""The film: an area tick by tick, in the colors of the player unless told otherwise."""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from ..area import Area
from ..labels import LABEL_COLORS, Color, Frame, Labels
from ..world import Cells

TICK_MS = 120
# Longer at both ends, to see where the film starts over.
_FIRST_TICK_MS = 1000
_LAST_TICK_MS = 2000

_WORLD_PIXELS = 672  # aimed at for the longer side; cells get as large as fits
_MIN_WIDTH = 80  # pixels, room for the title above a narrow area
_MIN_SCALE_FOR_GRID = 5  # pixels; in smaller cells the lines would dominate
_TITLE_HEIGHT = 22  # pixels
_TITLE_POSITION = (6, 5)

# Images with a palette keep the file small. The colors for the cells come first,
# so that a label is also the number of its color, then these.
_BACKGROUND_COLORS = ((18, 18, 22), (45, 45, 50), (70, 70, 75))  # dead, grid, title
_TITLE_COLOR = 0  # white


def save(
    frames: Sequence[Frame],
    first_tick: int,
    area: Area,
    path: Path,
    colors: Sequence[Color] = LABEL_COLORS,
) -> None:
    """The first color has to be white, it is also used for the title."""
    images = [
        _render(area.cut(cells), area.cut(labels), f"tick {tick}", colors)
        for tick, (cells, labels) in enumerate(frames, first_tick)
    ]
    durations = [TICK_MS] * len(images)
    durations[0] = _FIRST_TICK_MS
    durations[-1] = _LAST_TICK_MS
    images[0].save(path, save_all=True, append_images=images[1:], duration=durations, loop=0)


def _render(cells: Cells, labels: Labels, title: str, colors: Sequence[Color]) -> Image.Image:
    palette = [*colors, *_BACKGROUND_COLORS]
    dead, grid, title_background = range(len(colors), len(palette))
    scale = max(1, _WORLD_PIXELS // max(cells.shape))
    numbers = np.where(cells == 1, labels, dead).astype(np.uint8)
    pixels = numbers.repeat(scale, axis=0).repeat(scale, axis=1)
    if scale >= _MIN_SCALE_FOR_GRID:
        pixels[::scale] = grid
        pixels[:, ::scale] = grid
    room_for_title = max(0, _MIN_WIDTH - pixels.shape[1])
    margins = ((_TITLE_HEIGHT, 0), (0, room_for_title))
    pixels = np.pad(pixels, margins, constant_values=title_background)
    image = Image.fromarray(pixels)
    image.putpalette([channel for color in palette for channel in color])
    ImageDraw.Draw(image).text(_TITLE_POSITION, title, fill=_TITLE_COLOR)
    return image
