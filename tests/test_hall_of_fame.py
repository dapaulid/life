"""The player offers the worlds of the hall of fame, and nobody should forget one."""

import json
import re

from bigbang.library import PLAYER_SOURCE, ROOT


def test_player_offers_the_same_worlds_as_the_document() -> None:
    document = (ROOT / "docs" / "hall-of-fame.md").read_text(encoding="utf-8")
    source = (PLAYER_SOURCE / "hall-of-fame.ts").read_text(encoding="utf-8")
    offered = {
        group: re.findall(r"([\w-]+)\"?(?:: \w+)?,", names)
        for group, names in re.findall(r"\"([^\"\n]+ favorites)\": \{(.+?)\}", source, re.DOTALL)
    }
    assert offered == _groups(document)


def test_names_lead_to_the_same_worlds_forever() -> None:
    """Links may contain only the name. A new world has to be added to the file, but
    what is there must not change: somebody may have a link to it."""
    linked = json.loads((ROOT / "tests" / "data" / "famous-names.json").read_text(encoding="utf-8"))
    source = (PLAYER_SOURCE / "hall-of-fame.ts").read_text(encoding="utf-8")
    offered = {}
    for file in re.findall(r"^import .+ from \"(.+/worlds/.+\.json)\";$", source, re.MULTILINE):
        path = PLAYER_SOURCE / file
        world = json.loads(path.read_text(encoding="utf-8"))
        offered[path.stem] = {"initial": world["initial"], "rule": world["rule"]}
    assert offered == linked


def _groups(document: str) -> dict[str, list[str]]:
    sections = re.split(r"^## ", document, flags=re.MULTILINE)[1:]
    return {
        section.splitlines()[0]: re.findall(r"^### (.+)$", section, re.MULTILINE)
        for section in sections
        if section.splitlines()[0].endswith(" favorites")
    }
