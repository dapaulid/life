from __future__ import annotations

from urllib.parse import parse_qs, urlsplit

from bigbang import library, player
from bigbang.area import Area

CREATURES = library.find("creatures", library.load_all())


def test_link_opens_the_same_world() -> None:
    link = urlsplit(player.link(CREATURES))
    assert link.scheme == "file"
    assert link.path.endswith("/web/player/index.html")
    assert parse_qs(link.query) == {
        "size": ["256"],
        "initial": ["invbang"],
        "rule": [CREATURES.rule.encode()],
        "name": ["creatures"],
    }


def test_a_rule_string_is_no_name() -> None:
    world = library.find(CREATURES.rule.encode(), [])
    assert "name" not in parse_qs(urlsplit(player.link(world)).query)


def test_link_to_a_moment() -> None:
    query = parse_qs(urlsplit(player.link(CREATURES, 900, Area(12, -24, 40, 30))).query)
    moment = {key: query[key] for key in ("tick", "x", "y", "width", "height")}
    assert moment == {"tick": ["900"], "x": ["12"], "y": ["-24"], "width": ["40"], "height": ["30"]}


def test_markdown_gets_a_relative_link() -> None:
    link = player.markdown_link(CREATURES, library.ROOT / "finds" / "today", "album")
    path, _, parameters = link.partition("#")
    assert path == "../../web/player/index.html"
    assert parameters == player.link(CREATURES).partition("?")[2] + "&tab=album"
