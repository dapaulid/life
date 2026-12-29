"""The player offers the worlds of the hall of fame, and nobody should forget one."""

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


def _groups(document: str) -> dict[str, list[str]]:
    sections = re.split(r"^## ", document, flags=re.MULTILINE)[1:]
    return {
        section.splitlines()[0]: re.findall(r"^### (.+)$", section, re.MULTILINE)
        for section in sections
        if section.splitlines()[0].endswith(" favorites")
    }
