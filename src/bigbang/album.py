"""The album: what the search has found, in a folder that is easy to look through.

    finds/index.md                    all searches, the latest first
    finds/all.jsonl                   every find of all searches, also without a picture
    finds/<search>/index.md           its album, a click on a picture opens the player
    finds/<search>/<category>/*.png   the same pictures, one folder per category
    finds/<search>/progress.json      how much it has searched

Each search has a folder named after its start and begins with empty shelves,
so its album only shows what is new. The numbers of the finds go on.

A night brings more finds than anyone wants to look at. So there are only
pictures of the best ones, and not simply the best of all: each category has
its shelves, for emptier and for fuller worlds. Otherwise the album would fill
with worlds that are all alike. Bands are dull and get no picture, but they are
in all.jsonl: some look like fractals, and we may want to search them later.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path

from . import player
from .judge import MAX_STORY, Category, Life, Outcome, Verdict
from .library import FINDS, StoredWorld, find_name
from .rule import Rule
from .views.strip import STRIP_TICKS, TRAIL_TICKS
from .world import DEFAULT_SIZE, Start

SHELF_SIZE = 5  # finds with a picture per shelf
_PAGE_NAME = "index.md"
_PROGRESS = "progress.json"
_TAB = "album"  # all links open the player in the same tab
_SHELF_LIMITS = (0.01, 0.025)  # share of living cells; more is on the third shelf

_MEANINGS = {
    Category.MOTHERS: "something leaves children behind",
    Category.DIRECTIONS: "things move in different directions",
    Category.UNKNOWN: "we cannot tell yet: irregular, or too much to recognize in time",
    Category.SPEEDS: "one direction, but different speeds",
    Category.ONE_WAY: "everything that moves goes the same way",
    Category.RESTING: "nothing moves away, things blink or change in place",
}


@dataclass(frozen=True)
class Find:
    name: str
    search: str
    rule: str
    origin: str  # what kind of random rule it was
    story: int | None  # ticks until it repeats, None if longer than we waited
    alive: float
    life: Life

    @property
    def story_text(self) -> str:
        return f"over {MAX_STORY}" if self.story is None else str(self.story)


class Album:
    def __init__(self, root: Path, search: str) -> None:
        """Of the search with this name, which goes on if it exists."""
        self.root = root
        self.search = search
        self.folder = root / search
        self.count = 0  # of this search
        self.total = 0  # of all searches
        self.bands = 0  # of this search, they have no picture
        self._shelves: defaultdict[tuple[Category, int], list[Find]] = defaultdict(list)
        self._rules: set[str] = set()
        self._list = root / FINDS.name
        self._progress = self.folder / _PROGRESS
        self.outcomes: Counter[str] = Counter()
        if self._progress.exists():
            self.outcomes.update(json.loads(self._progress.read_text(encoding="utf-8")))
        if self._list.exists():
            for line in self._list.read_text(encoding="utf-8").splitlines():
                find = _from_json(line)
                self.total += 1
                self._rules.add(find.rule)
                if find.search == search:
                    self._place(find)
            # The list is written at once, the progress only now and then. If the
            # search was killed in between, the list is right.
            self.outcomes[Outcome.FIND] = self.count

    @property
    def page(self) -> Path:
        return self.folder / _PAGE_NAME

    @property
    def shown(self) -> dict[Category, list[Find]]:
        """The finds with a picture, by category, the best first."""
        return {
            category: sorted(
                (
                    find
                    for key, shelf in self._shelves.items()
                    if key[0] is category
                    for find in shelf
                ),
                key=_quality,
                reverse=True,
            )
            for category in Category
            if category is not Category.BANDS
        }

    def add(self, verdict: Verdict, rule: Rule, origin: str, picture: bytes) -> Find | None:
        """Returns the find if it is good enough for a picture."""
        text = rule.encode()
        if verdict.life is None or text in self._rules:
            return None
        self.total += 1
        self._rules.add(text)
        find = Find(
            find_name(self.total),
            self.search,
            text,
            origin,
            verdict.story,
            round(verdict.alive, 4),
            verdict.life,
        )
        self.folder.mkdir(parents=True, exist_ok=True)
        with self._list.open("a", encoding="utf-8", newline="\n") as file:
            file.write(_to_json(find) + "\n")
        dropped = self._place(find)
        if dropped is find:
            return None
        path = self.folder / _picture(find)
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(picture)
        if dropped:
            (self.folder / _picture(dropped)).unlink(missing_ok=True)
        return find

    def save(self, outcomes: Mapping[str, int]) -> None:
        """The page and the progress, after so many more rules."""
        self.outcomes.update(outcomes)
        self.folder.mkdir(parents=True, exist_ok=True)
        self._progress.write_text(json.dumps(self.outcomes, indent=2) + "\n", encoding="utf-8")
        self.page.write_text(self._render(), encoding="utf-8", newline="\n")
        _write_overview(self.root)

    def _place(self, find: Find) -> Find | None:
        """Puts it on its shelf. Returns the one that has no room any more."""
        self.count += 1
        if find.life.category is Category.BANDS:
            self.bands += 1
            return find
        shelf = self._shelves[find.life.category, sum(find.alive > x for x in _SHELF_LIMITS)]
        shelf.append(find)
        shelf.sort(key=_quality, reverse=True)  # of equal ones, the older stays in front
        return shelf.pop() if len(shelf) > SHELF_SIZE else None

    def _render(self) -> str:
        shown = self.shown
        links = " · ".join(
            f"[{category} ({len(finds)})](#{category})"
            for category, finds in shown.items()
            if finds
        )
        sections = "\n".join(
            _section(self.folder, category, finds) for category, finds in shown.items() if finds
        )
        ticks = ", ".join(map(str, STRIP_TICKS))
        return _PAGE.format(
            search=self.search,
            tried=f"{self.outcomes.total():,}",
            found=f"{self.outcomes[Outcome.FIND]:,}",
            shown=sum(map(len, shown.values())),
            bands=f"{self.bands:,}",
            ticks=ticks,
            trail=TRAIL_TICKS,
            links=links,
            sections=sections,
        )


def _quality(find: Find) -> tuple[int, int, int, int]:
    """Provisional: variety of movements first, then mothers, then the story."""
    story = MAX_STORY + 1 if find.story is None else find.story
    return find.life.directions, find.life.velocities, find.life.mothers, story


def _picture(find: Find) -> str:
    return f"{find.life.category}/{find.name}.png"


def _to_json(find: Find) -> str:
    life = find.life
    return json.dumps(
        {
            "name": find.name,
            "search": find.search,
            # The same keys as in data/worlds/.
            "size": DEFAULT_SIZE,
            "rule": find.rule,
            "initial": Start.INV_BANG,
            "origin": find.origin,
            "story": find.story,
            "alive": find.alive,
            "category": life.category,
            "species": life.species,
            "mothers": life.mothers,
            "velocities": life.velocities,
            "directions": life.directions,
        }
    )


def _from_json(line: str) -> Find:
    content = json.loads(line)
    life = Life(
        Category(content["category"]),
        content["species"],
        content["mothers"],
        content["velocities"],
        content["directions"],
    )
    return Find(
        content["name"],
        content["search"],
        content["rule"],
        content["origin"],
        content["story"],
        content["alive"],
        life,
    )


# --- The pages -----------------------------------------------------------------


def _section(folder: Path, category: Category, finds: Iterable[Find]) -> str:
    entries = "\n".join(_entry(folder, find) for find in finds)
    return f"## {category}\n\n{_MEANINGS[category]}\n\n{entries}"


def _entry(folder: Path, find: Find) -> str:
    world = StoredWorld(find.name, Rule.decode(find.rule), DEFAULT_SIZE, Start.INV_BANG)
    life = find.life
    facts = {
        "Story": find.story_text,
        "Alive": f"{find.alive:.1%}",
        "Species": life.species,
        "Mothers": life.mothers,
        "Directions": life.directions,
        "Velocities": life.velocities,
        "Origin": find.origin,
    }
    return _ENTRY.format(
        name=find.name,
        picture=_picture(find),
        link=player.markdown_link(world, folder, _TAB),
        table=_table(facts, [facts.values()]),
    )


def _write_overview(root: Path) -> None:
    rows = []
    for progress in sorted(root.glob(f"*/{_PROGRESS}"), reverse=True):
        outcomes = Counter(json.loads(progress.read_text(encoding="utf-8")))
        search = progress.parent.name
        rows.append(
            (
                f"[{search}]({search}/{_PAGE_NAME})",
                f"{outcomes.total():,}",
                f"{outcomes[Outcome.FIND]:,}",
            )
        )
    page = "# Searches\n\n" + _table(("Started", "Rules tried", "Finds"), rows) + "\n"
    (root / _PAGE_NAME).write_text(page, encoding="utf-8", newline="\n")


def _table(header: Iterable[str], rows: Iterable[Iterable[object]]) -> str:
    titles = list(header)
    lines = [titles, ["---"] * len(titles), *rows]
    return "\n".join(f"| {' | '.join(map(str, line))} |" for line in lines)


_ENTRY = """### {name}

[![{name}]({picture})]({link})

{table}
"""

_PAGE = """# Finds of {search}

[All searches](../index.md)

{tried} rules tried, {found} finds, the {shown} best ones have a picture. {bands} are only bands
and never get one.

From left to right: ticks {ticks}. Each shows {trail} ticks, blue is early, orange is late,
so what rests is orange only. A click opens the player.

{links}

{sections}"""
