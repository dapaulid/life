"""Links that open worlds in the player, from this folder and not the public one."""

from __future__ import annotations

import os
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from urllib.parse import urlencode

from .area import Area
from .library import ROOT, StoredWorld

PAGE = ROOT / "web" / "player" / "index.html"
SERVER_PORT = 8100  # of pls serve; always the same, so that the address on the phone stays valid
_SERVED_PATH = "/pc/"  # the name of its log
_SERVER_MARK = b'name="log"'  # only our server adds this to the page
_SERVER_TIMEOUT_S = 0.3  # it runs on this computer; Windows takes 2 s to say that nobody is there


def served_page(port: int = SERVER_PORT) -> str | None:
    """Address of the player if pls serve is running. Only there it has the button to show
    Claude something."""
    connection = HTTPConnection("127.0.0.1", port, timeout=_SERVER_TIMEOUT_S)
    try:
        connection.request("GET", _SERVED_PATH)
        is_ours = _SERVER_MARK in connection.getresponse().read()
    except (OSError, HTTPException):
        return None  # not running, or something else that does not talk like a web server
    finally:
        connection.close()
    return f"http://localhost:{port}{_SERVED_PATH}" if is_ours else None


def link(
    world: StoredWorld, tick: int = 0, area: Area | None = None, page: str | None = None
) -> str:
    """Safer than copying the rule: a double click selects only a part of it.
    With a tick, the player goes there, pauses and shows the area.
    The page is the file on disk, unless given."""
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
    return f"{page or PAGE.as_uri()}?{urlencode(parameters)}"


def markdown_link(world: StoredWorld, folder: Path, tab: str) -> str:
    """For a Markdown file in this folder. VS Code does not follow absolute links
    to files there, and drops what stands behind a '?', but not behind a '#'.
    Links with the same tab replace each other's player."""
    try:
        page = Path(os.path.relpath(PAGE, folder)).as_posix()
    except ValueError:  # on another drive of Windows
        page = PAGE.as_uri()
    return f"{page}#{link(world).partition('?')[2]}&{urlencode({'tab': tab})}"
