"""Links that open worlds in the player, from this folder and not the public one."""

from __future__ import annotations

import os
from pathlib import Path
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
    if world.short_name != parameters["rule"]:
        parameters["name"] = world.short_name  # the title of the tab
    if tick:
        parameters["tick"] = tick
        if area:
            parameters |= {"x": area.x, "y": area.y, "width": area.width, "height": area.height}
    return f"{PAGE.as_uri()}?{urlencode(parameters)}"


def markdown_link(world: StoredWorld, folder: Path, tab: str) -> str:
    """For a Markdown file in this folder. VS Code does not follow absolute links
    to files there, and drops what stands behind a '?', but not behind a '#'.
    Links with the same tab replace each other's player."""
    try:
        page = Path(os.path.relpath(PAGE, folder)).as_posix()
    except ValueError:  # on another drive of Windows
        page = PAGE.as_uri()
    return f"{page}#{link(world).partition('?')[2]}&{urlencode({'tab': tab})}"
