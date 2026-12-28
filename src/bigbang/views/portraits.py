"""Portraits: single things and what becomes of them, each as a row of moments.

For Claude, who cannot watch a film and in an image of the whole world does not
know where to look. The camera goes along with the thing.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from math import log, sqrt
from statistics import median

import numpy as np
import numpy.typing as npt
from PIL import Image, ImageDraw

from ..area import Area
from ..species import Shape
from ..tracks import Step, Stream, Track, find_stream, follow, split
from ..world import Cells

MAX_ALIVE = 0.2  # share of the cells; beyond, single things can hardly be told apart
MAX_PORTRAITS = 8
MAX_STREAM_PORTRAITS = 4
MIN_DURATION = 30  # ticks; shorter ones are mostly debris
MIN_CELLS = 4  # at its largest

FILM_SIDE = 64  # cells, the area for watching the same thing as a film
_FILM_MARGIN = 12  # cells around the thing
_MAX_FILM_TICKS = 300

_MOMENTS = 9
_VIEW = 40  # cells, width and height
_CELL = 4  # pixels
_GAP = 4  # pixels
_TITLE_HEIGHT = 14  # pixels
_THING = (255, 170, 40)
_OTHERS = (120, 120, 140)
_FRAME_COLOR = (60, 60, 60)
_TITLE_COLOR = (255, 255, 255)


class CrowdedError(ValueError):
    """Too many living cells to follow single things."""


@dataclass(frozen=True)
class Portrait:
    track: Track
    is_in_stream: bool
    shapes: int  # different ones

    def title(self, number: int, first_tick: int) -> str:
        track, (dx, dy) = self.track, self.track.velocity
        sizes = [len(step.spots) for step in track.steps]
        where = "in the stream" if self.is_in_stream else "on its own"
        return (
            f"{number:>2}  {where}, ticks {first_tick + track.first} to {first_tick + track.last}, "
            f"{min(sizes)} to {max(sizes)} cells, speed {dx:+.2f} {dy:+.2f}, "
            f"{self.shapes} shapes, {track.end}"
        )

    def film(self, size: int) -> tuple[int, int, Area]:
        """First frame, ticks and area to watch it, as long as it stays in there."""
        side = min(FILM_SIDE, size)
        room = max(1, side - 2 * _FILM_MARGIN)
        steps = [self.track.steps[0]]
        for step in self.track.steps[1:]:
            seen = [*steps, step]
            if step.index - steps[0].index >= _MAX_FILM_TICKS or _extent(seen) > room:
                break
            steps.append(step)
        x = (min(step.x for step in steps) + max(step.x for step in steps)) / 2
        y = (min(step.y for step in steps) + max(step.y for step in steps)) / 2
        area = Area(_wrapped(x, size), _wrapped(y, size), side, side)
        return steps[0].index, steps[-1].index - steps[0].index + 1, area


def find(frames: Sequence[Cells]) -> tuple[Stream | None, list[Portrait]]:
    """What stands out from the stream, then who is typical for the stream."""
    if any(cells.mean() > MAX_ALIVE for cells in frames):
        raise CrowdedError(f"more than {MAX_ALIVE:.0%} of the cells are alive, start later")
    stream = find_stream(frames)
    if stream is None:
        return None, _choose(follow(frames), MAX_PORTRAITS, is_in_stream=False)
    inside, outside = split(frames, stream)
    return stream, [
        *_choose(follow(outside), MAX_PORTRAITS, is_in_stream=False),
        *_choose(follow(inside), MAX_STREAM_PORTRAITS, is_in_stream=True),
    ]


def render(frames: Sequence[Cells], first_tick: int, portraits: Sequence[Portrait]) -> Image.Image:
    side = _VIEW * _CELL
    height = _TITLE_HEIGHT + side
    image = Image.new("RGB", (_MOMENTS * (side + _GAP), len(portraits) * height), _FRAME_COLOR)
    draw = ImageDraw.Draw(image)
    for row, portrait in enumerate(portraits):
        title = portrait.title(row + 1, first_tick)
        draw.text((2, row * height + 1), title, fill=_TITLE_COLOR)
        steps = portrait.track.steps
        for column in range(_MOMENTS):
            step = steps[round(column * (len(steps) - 1) / (_MOMENTS - 1))]
            moment = Image.fromarray(_paint(frames[step.index], step))
            moment = moment.resize((side, side), Image.Resampling.NEAREST)
            image.paste(moment, (column * (side + _GAP), row * height + _TITLE_HEIGHT))
    return image


# --- Internals ----------------------------------------------------------------


def _choose(tracks: list[Track], count: int, *, is_in_stream: bool) -> list[Portrait]:
    """The large, lasting and changing ones first, but of each kind only one."""
    candidates = []
    for track in tracks:
        if track.duration < MIN_DURATION:
            continue
        if max(len(step.spots) for step in track.steps) < MIN_CELLS:
            continue
        shapes = [_shape(step) for step in track.steps]
        portrait = Portrait(track, is_in_stream, len(set(shapes)))
        size = median(len(step.spots) for step in track.steps)
        usual = max(sorted(set(shapes)), key=shapes.count)
        dx, dy = track.velocity
        # left and right alike worlds show everything twice
        kind = (round(size / 3), portrait.shapes // 10, round(2 * abs(dx)), round(2 * dy))
        points = sqrt(size * track.duration) * (1 + log(portrait.shapes))
        candidates.append((points, usual, kind, portrait))
    candidates.sort(key=lambda candidate: -candidate[0])
    known: set[object] = set()
    chosen = []
    for _, usual, kind, portrait in candidates:
        if len(chosen) < count and usual not in known and kind not in known:
            known |= {usual, kind}
            chosen.append(portrait)
    return chosen


def _shape(step: Step) -> Shape:
    """The same for a shape and its mirror image."""
    width = max(x for x, _ in step.shape)
    return min(step.shape, tuple(sorted((width - x, y) for x, y in step.shape)))


def _paint(cells: Cells, step: Step) -> npt.NDArray[np.uint8]:
    size = len(cells)
    area = Area(_wrapped(step.x, size), _wrapped(step.y, size), _VIEW, _VIEW)
    thing = np.zeros_like(cells)
    for x, y in step.spots:
        thing[y + size // 2, x + size // 2] = 1
    pixels = np.zeros((_VIEW, _VIEW, 3), dtype=np.uint8)
    pixels[area.cut(cells) == 1] = _OTHERS
    pixels[area.cut(thing) == 1] = _THING
    return pixels.repeat(_CELL, axis=0).repeat(_CELL, axis=1)


def _extent(steps: Sequence[Step]) -> float:
    """How far it moves, in the direction in which it moves farther."""
    xs, ys = [step.x for step in steps], [step.y for step in steps]
    return max(max(xs) - min(xs), max(ys) - min(ys))


def _wrapped(position: float, size: int) -> int:
    return (round(position) + size // 2) % size - size // 2
