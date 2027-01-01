# Life

Searching for tiny worlds that resemble life, like a drop of water under a microscope.

[![smokers](docs/images/favorites/smokers.png)](https://dapaulid.github.io/life/web/player/#name=smokers&size=512)

**[Open the player](https://dapaulid.github.io/life/web/player/)** and watch: turn the donut, drag the slider through time, click on a creature to follow it, or roll the dice 🎲 for a world nobody has seen before.

## The idea

In Conway's Game of Life there is one rule, and people look for interesting starting patterns. We turn this around: the start is always the same, and we look for interesting **rules**.

* **The start** is a single cell, our "big bang": one living cell in an empty world, or one dead cell in a full one.
* **The rule** says for each of the 512 possible 3x3 neighborhoods whether the cell in the middle lives on. So there are 2^512 rules, and nearly all of them are dull.
* **Everything else** follows from that. Nobody designed the creatures in these worlds. We only find them.

More in [concept.md](docs/concept.md).

## Three worlds to start with

Each picture shows one world at ticks 100, 300, 1000 and 3000. What moves leaves a trail from blue to orange, what rests is orange. A click opens the world in the player.

**smokers** (the picture at the top): triangular things wander about, and thin risers eat the crumbs in their way.

**popcorn**: small things fall until they hit a crumb. Then a cloud pops out of it, and leaves new crumbs behind.

[![popcorn](docs/images/favorites/popcorn.png)](https://dapaulid.github.io/life/web/player/#name=popcorn&size=512)

**voyagers**: at first only empty space. Then colonies grow from the edge, and small ships cross the emptiness. Our best world so far.

[![voyagers](docs/images/favorites/voyagers.png)](https://dapaulid.github.io/life/web/player/#name=voyagers&size=512)

All the others are in the [hall of fame](docs/hall-of-fame.md).

## Milestones

| When | What |
|---|---|
| Sep 2020 | Dani finds [creatures](docs/hall-of-fame.md#creatures), the first world with something that has children. Commit message: "Reproduction!" |
| Oct 2020 | The player runs in the browser, on the graphics card |
| Feb 2021 | The project falls asleep |
| 26 Dec 2026 | Dani and Claude wake it up. The computer learns to recognize species, and mothers that bear children |
| 28 Dec 2026 | The first night of random search: 1.9 million rules, 10,291 of them worth a closer look. Nearly symmetric rules bring three times as many worlds with mothers |
| 28 Dec 2026 | A world has no edge: what leaves on the right comes back on the left. So the player now shows it as what it is, a donut floating in space |
| 28 Dec 2026 | Breeding instead of dice: children of good worlds are worth a look 100 times more often than random rules |
| 29 Dec 2026 | [smokers](docs/hall-of-fame.md#smokers), the first world in which we saw a creature eat: it swallows a crumb, gets wider, and only therefore hits the next one |
| 29 Dec 2026 | A proof which rules can never have creatures. Most random rules need not be tried at all |
| 30 Dec 2026 | The slider shows the whole story of a world, like a video: drag it back into the past, or ahead into a future the player is already calculating |
| 31 Dec 2026 | The dice 🎲 rolls on by itself until a world is worth a look |
| 1 Jan 2027 | [homecoming](docs/hall-of-fame.md#homecoming): food everywhere, and things that wander up, down, left and right equally often |
| 1 Jan 2027 | [voyagers](docs/hall-of-fame.md#voyagers): ships in eight directions, most of them at odd angles |
| 1 Jan 2027 | The first things bred to survive crumbs: they bounce off and go on |

**Still missing:** creatures of many different shapes in one world, that eat, grow and multiply. On our scale from 0 to 5, the best world has 4.1 points.

## Where to read on

| File | What |
|---|---|
| [hall-of-fame.md](docs/hall-of-fame.md) | the worlds we like, with pictures |
| [concept.md](docs/concept.md) | the idea, the goal, and how a rule works |
| [what-we-know.md](docs/what-we-know.md) | what we believe today and how sure we are, on one page |
| [search.md](docs/search.md) | the diary of the search, long: what we tried, measured and rejected |
| [player.md](docs/player.md) | how the player is built, and why |
| [philosophy.md](docs/philosophy.md) | thoughts beyond the project |

## Try it yourself

The commands run with our task runner [pls](https://github.com/dapaulid/pls-run), and need [uv](https://docs.astral.sh/uv/) and [Node.js](https://nodejs.org/).

```bash
pls view smokers   # picture of a world, and links into the player
pls search         # search for new worlds until Ctrl+C
pls breed          # children of worlds we like
```

Everything else is in [CLAUDE.md](CLAUDE.md), which is written for Claude, but humans may read it, too.

## License

[MIT](LICENSE)
