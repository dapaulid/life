"""The album of a night of breeding: a few children of each family.

finds/<search>/index.md           families with pictures, a click opens the player
finds/<search>/pictures/*.png     of all children that were kept
finds/all.jsonl                   gets all children that were kept, like other finds
"""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Mapping, Sequence
from pathlib import Path

from . import player
from .album import PAGE_NAME, PROGRESS, TAB, Find, table, to_json, write_overview
from .breeding import MIN_DISTANCE, Child, Member, Population, representatives
from .judge import Life, Outcome, Verdict
from .library import FINDS, StoredWorld, find_name
from .views.strip import STRIP_TICKS, TRAIL_TICKS
from .world import DEFAULT_SIZE, Start

CHILDREN_SHOWN = 6  # per family


class FamilyAlbum:
    def __init__(self, root: Path, search: str) -> None:
        self.root = root
        self.folder = root / search
        self.outcomes: Counter[str] = Counter()
        self._search = search
        self._list = root / FINDS.name
        self._finds: dict[str, Find] = {}
        self._total = 0  # of all searches
        if self._list.exists():
            self._total = len(self._list.read_text(encoding="utf-8").splitlines())
        (self.folder / "pictures").mkdir(parents=True)

    @property
    def page(self) -> Path:
        return self.folder / PAGE_NAME

    @property
    def count(self) -> int:
        return len(self._finds)

    def add_founder(self, name: str, picture: bytes) -> None:
        self._picture(name).write_bytes(picture)

    def add(self, child: Child, verdict: Verdict, life: Life, picture: bytes) -> str:
        """Returns the name it gets."""
        self._total += 1
        name = find_name(self._total)
        origin = f"{child.parent.family}, from {child.parent.name}, {child.origin}"
        text, alive = child.rule.encode(), round(verdict.alive, 4)
        find = Find(name, self._search, text, origin, verdict.story, alive, life)
        with self._list.open("a", encoding="utf-8", newline="\n") as file:
            file.write(to_json(find) + "\n")
        self._picture(name).write_bytes(picture)
        self._finds[name] = find
        return name

    def save(self, population: Population, outcomes: Mapping[str, int]) -> None:
        self.outcomes = Counter(outcomes)
        progress = json.dumps(self.outcomes, indent=2) + "\n"
        (self.folder / PROGRESS).write_text(progress, encoding="utf-8")
        self.page.write_text(self._render(population), encoding="utf-8", newline="\n")
        write_overview(self.root)

    def _render(self, population: Population) -> str:
        families = population.families
        links = [f"[{name} ({len(family) - 1})](#{name})" for name, family in families.items()]
        return _PAGE.format(
            search=self._search,
            tried=f"{self.outcomes.total():,}",
            found=f"{self.outcomes[Outcome.FIND]:,}",
            kept=f"{self.count:,}",
            distance=MIN_DISTANCE,
            shown=CHILDREN_SHOWN,
            ticks=", ".join(map(str, STRIP_TICKS)),
            trail=TRAIL_TICKS,
            links=" · ".join(links),
            sections="\n".join(self._section(family) for family in families.values()),
        )

    def _section(self, family: Sequence[Member]) -> str:
        founder, *children = family
        shown = representatives(family, CHILDREN_SHOWN)
        generations = max(member.generation for member in family)
        title = f"## {founder.name}\n\n{len(children):,} children, up to generation {generations}\n"
        return "\n".join([title, self._entry(founder), *map(self._entry, shown)])

    def _entry(self, member: Member) -> str:
        world = StoredWorld(member.name, member.rule, DEFAULT_SIZE, Start.INV_BANG)
        lines = [f"[![{member.name}](pictures/{member.name}.png)]({self._link(world)})", ""]
        if find := self._finds.get(member.name):
            facts = {
                "Distance": f"{member.distance:.2f}",
                "Generation": member.generation,
                "Story": find.story_text,
                "Alive": f"{find.alive:.2%}",
                "Category": find.life.category,
                "Origin": find.origin,
            }
            lines = [f"### {member.name}", "", *lines, table(facts, [facts.values()]), ""]
        return "\n".join(lines)

    def _link(self, world: StoredWorld) -> str:
        return player.markdown_link(world, self.folder, TAB)

    def _picture(self, name: str) -> Path:
        return self.folder / "pictures" / f"{name}.png"


_PAGE = """# Families of {search}

[All searches](../index.md)

{tried} children tried, {found} of them finds, {kept} kept: those that differ from all others by at
least {distance}. Of each family you see the founder and {shown} children, from close to far away.

{links}

A picture shows the same world at ticks {ticks}, from left to right. Each shows {trail} ticks,
blue is early, orange is late, so what rests is orange only. **A click opens the player.**

Distance: how different the small patterns are from those of the founder, from 0 to 1. It says
nothing about how good a world is.

{sections}"""
