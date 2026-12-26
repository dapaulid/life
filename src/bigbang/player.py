"""Links that open worlds in the player, from this folder and not the public one."""

from __future__ import annotations

from urllib.parse import urlencode

from .area import Area
from .library import ROOT, StoredWorld

PAGE = ROOT / "web" / "player" / "index.html"


def link(world: StoredWorld, tick: int = 0, area: Area | None = None) -> str:
    """Safer than copying the rule: a double click selects only a part of it.
    With a tick, the player goes there, pauses and shows the area."""
    parameters: dict[str, object] = {
        "size": world.size,
        "initial": world.start,
        "rule": world.rule.encode(),
    }
    if tick:
        parameters["tick"] = tick
        if area:
            parameters |= {"x": area.x, "y": area.y, "width": area.width, "height": area.height}
    return f"{PAGE.as_uri()}?{urlencode(parameters)}"
