"""What decides about colors, here and in the player: both read the same file."""

from __future__ import annotations

import json

from .library import PLAYER_SOURCE

type Color = tuple[int, int, int]

_COLORING = json.loads((PLAYER_SOURCE / "coloring.json").read_text(encoding="utf-8"))

# Label 0 is white, no label. Label 1 is red, only given by a click in the player.
LABEL_COLORS: tuple[Color, ...] = tuple(tuple(label["color"]) for label in _COLORING["labels"])

# Cells of a pattern may be this far apart. At 2, two cells still influence a
# common neighbor. 3 is measured: some creatures come apart for a moment, and in
# `creatures` at tick 1500 it assigns all cells instead of 85 %.
REACH: int = _COLORING["reach"]
