"""The player offers the worlds of the hall of fame, and nobody should forget one."""

import json
import re
import zlib

from bigbang.library import PLAYER_SOURCE, ROOT, StoredWorld, find, load_all
from bigbang.world import World, checksum

CHECKED_SIZE = 256
CHECKED_TICK = 1000


def test_player_offers_the_same_worlds_as_the_document() -> None:
    document = (ROOT / "docs" / "hall-of-fame.md").read_text(encoding="utf-8")
    source = (PLAYER_SOURCE / "hall-of-fame.ts").read_text(encoding="utf-8")
    offered = {
        group: re.findall(r"([\w-]+)\"?(?:: \w+)?,", names)
        for group, names in re.findall(r"\"([^\"\n]+ favorites)\": \{(.+?)\}", source, re.DOTALL)
    }
    assert offered == _groups(document)


def test_names_lead_to_the_same_worlds_forever() -> None:
    """Links may contain only the name. A new world has to be added to the file, with the
    checksum shown here, but what is there must not change: somebody may have a link to
    it. If only the code has changed, it now calculates something else than before."""
    linked = json.loads((ROOT / "tests" / "data" / "famous-names.json").read_text(encoding="utf-8"))
    source = (PLAYER_SOURCE / "hall-of-fame.ts").read_text(encoding="utf-8")
    names = re.findall(r"^import .+ from \".+/data/(worlds/.+)\.json\";$", source, re.MULTILINE)
    worlds = load_all()
    offered = [find(name, worlds) for name in names]
    assert {stored.short_name: _checksum(stored) for stored in offered} == linked


def _checksum(stored: StoredWorld) -> str:
    """Of the cells, but also of rule and start: an entry of the rule may be used only
    later, or only in a larger world."""
    world = World(stored.rule, CHECKED_SIZE, stored.start)
    world.advance(CHECKED_TICK)
    content = f"{stored.rule.encode()} {stored.start} {checksum(world.cells)}"
    return f"{zlib.crc32(content.encode()):08x}"


def _groups(document: str) -> dict[str, list[str]]:
    sections = re.split(r"^## ", document, flags=re.MULTILINE)[1:]
    return {
        section.splitlines()[0]: re.findall(r"^### (.+)$", section, re.MULTILINE)
        for section in sections
        if section.splitlines()[0].endswith(" favorites")
    }
