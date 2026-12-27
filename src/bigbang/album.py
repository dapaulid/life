"""The album: what the search has found, in a folder that is easy to look through.

    finds/index.html                  all searches, the latest first
    finds/all.jsonl                   every find of all searches, also without a picture
    finds/<search>/index.html         its album, a click on a picture opens the player
    finds/<search>/<category>/*.png   the same pictures, one folder per category
    finds/<search>/progress.json      how much it has searched

Each search has a folder named after its start and begins with empty shelves,
so its album only shows what is new. The numbers of the finds go on.

A night brings more finds than anyone wants to look at. So there are only
pictures of the best ones, and not simply the best of all: each category has
its shelves, for emptier and for fuller worlds. Otherwise the album would fill
with worlds that are all alike.
"""

from __future__ import annotations

import html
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
_PROGRESS = "progress.json"
_SHELF_LIMITS = (0.01, 0.025)  # share of living cells; more is on the third shelf

_MEANINGS = {
    Category.MOTHERS: "something leaves children behind",
    Category.DIRECTIONS: "things move in different directions",
    Category.WILD: "everything else: mostly irregular, or too much to recognize in time",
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
        return self.folder / "index.html"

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
        shelf = self._shelves[find.life.category, sum(find.alive > x for x in _SHELF_LIMITS)]
        shelf.append(find)
        shelf.sort(key=_quality, reverse=True)  # of equal ones, the older stays in front
        return shelf.pop() if len(shelf) > SHELF_SIZE else None

    def _render(self) -> str:
        shown = self.shown
        links = " ".join(
            f'<a href="#{category}">{category} ({len(finds)})</a>'
            for category, finds in shown.items()
            if finds
        )
        sections = "\n".join(
            _section(category, finds) for category, finds in shown.items() if finds
        )
        ticks = ", ".join(map(str, STRIP_TICKS))
        return _PAGE.format(
            style=_STYLE,
            search=self.search,
            tried=f"{self.outcomes.total():,}",
            found=f"{self.outcomes[Outcome.FIND]:,}",
            shown=sum(map(len, shown.values())),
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


def _section(category: Category, finds: Iterable[Find]) -> str:
    cards = "\n".join(map(_card, finds))
    return f'<h2 id="{category}">{category}</h2>\n<p>{_MEANINGS[category]}</p>\n{cards}'


def _card(find: Find) -> str:
    world = StoredWorld(find.name, Rule.decode(find.rule), DEFAULT_SIZE, Start.INV_BANG)
    life = find.life
    facts = (
        f"story {find.story_text}, {find.alive:.1%} alive, {life.species} species, "
        f"{life.mothers} mothers, {life.directions} directions, {life.velocities} velocities, "
        f"{find.origin}"
    )
    return (
        f'<a class="card" href="{html.escape(player.link(world))}">'
        f'<img src="{_picture(find)}" alt="{find.name}" loading="lazy">'
        f"<b>{find.name}</b> {html.escape(facts)}</a>"
    )


def _write_overview(root: Path) -> None:
    rows = []
    for progress in sorted(root.glob(f"*/{_PROGRESS}"), reverse=True):
        outcomes = Counter(json.loads(progress.read_text(encoding="utf-8")))
        search = progress.parent.name
        rows.append(
            f'<tr><td><a href="{search}/index.html">{search}</a></td>'
            f"<td>{outcomes.total():,}</td><td>{outcomes[Outcome.FIND]:,}</td></tr>"
        )
    page = _OVERVIEW.format(style=_STYLE, rows="\n".join(rows))
    (root / "index.html").write_text(page, encoding="utf-8", newline="\n")


_STYLE = """<meta charset="utf-8">
<style>
body { background: #242424; color: #ddd; font: 15px sans-serif; max-width: 1040px; margin: auto; }
a { color: #9cf; }
h2 { margin: 2em 0 0; }
td, th { padding: 0.3em 2em 0.3em 0; text-align: right; }
.card { display: block; margin: 1em 0; color: #ddd; text-decoration: none; }
.card:hover { outline: 2px solid #9cf; }
.card img { display: block; width: 100%; image-rendering: pixelated; }
</style>"""

_OVERVIEW = """<!DOCTYPE html>
<html lang="en">
<head>
<title>Searches</title>
{style}
</head>
<body>
<h1>Searches</h1>
<table>
<tr><th>Started</th><th>Rules tried</th><th>Finds</th></tr>
{rows}
</table>
</body>
</html>
"""

_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<title>Finds {search}</title>
{style}
</head>
<body>
<p><a href="../index.html">all searches</a></p>
<h1>Finds of {search}</h1>
<p>{tried} rules tried, {found} finds, the {shown} best ones have a picture.</p>
<p>From left to right: ticks {ticks}. Each shows {trail} ticks, blue is early, orange is late,
so what rests is orange only. A click opens the player.</p>
<p>{links}</p>
{sections}
</body>
</html>
"""
