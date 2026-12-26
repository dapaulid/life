"""The magnifier: a small area as text, tick by tick."""

from __future__ import annotations

from collections.abc import Sequence
from itertools import batched

from ..area import Area
from ..world import Cells

ALIVE = "#"
DEAD = "."
LINE_WIDTH = 120  # characters, for as many ticks side by side as fit
_GAP = "   "


def render(frames: Sequence[Cells], first_tick: int, area: Area) -> str:
    """Ticks side by side. Each row starts with its y, each block names the
    x of its first and last column."""
    y_labels = [str(area.top - row) for row in range(area.height)]
    label_width = max(len(label) for label in y_labels)
    last_title = _title(first_tick + len(frames) - 1)
    frame_width = max(area.width, len(_x_axis(area)), len(last_title))
    frames_per_line = max(1, (LINE_WIDTH - label_width) // (frame_width + len(_GAP)))

    blocks = []
    for batch in batched(enumerate(frames, first_tick), frames_per_line):
        columns = [[_title(tick), _x_axis(area), *_rows(cells, area)] for tick, cells in batch]
        labels = ["", "", *y_labels]
        lines = [
            _GAP.join([label.rjust(label_width), *(cell.ljust(frame_width) for cell in line)])
            for label, *line in zip(labels, *columns, strict=True)
        ]
        blocks.append("\n".join(line.rstrip() for line in lines))
    return "\n\n".join(blocks)


def _title(tick: int) -> str:
    return f"tick {tick}"


def _rows(cells: Cells, area: Area) -> list[str]:
    return ["".join(ALIVE if cell else DEAD for cell in row) for row in area.cut(cells)]


def _x_axis(area: Area) -> str:
    left, right = str(area.left), str(area.left + area.width - 1)
    return f"{left} {right.rjust(area.width - len(left) - 1)}"
