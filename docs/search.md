# Searching for interesting worlds

Goal: find new worlds that are as surprising as `creatures` (see [concept.md](concept.md)), without clicking through thousands of dull ones.

## What was tried in 2020

* **By hand in the player:** "Random" and "Mutate" until something interesting shows up. Mostly dull worlds, some gems.
* **Random search in Python** (`src/life.py`): random rules with a random density, accepted when after 128 ticks (129 x 129 cells) 1 to 10 % of the cells are dead and there are fewer than 100 connected patterns.
* Dani remembers that it never worked well. But `life.json`, which is `creatures`, was added while this filter was being written, so the Python side probably found the best world we have.
* **Evolution** was the intention behind the README's "evolving" and the "Mutate" button, but was never built.

Why it stalled, as we see it today (an assumption): the filter looks at a single moment. Whether something moves, lives or reproduces only shows over time. Speed is probably not the problem: one tick took 0.16 ms (129 x 129, numpy, 2026-12-26), roughly 50 worlds per second and core without metrics.

## Plan

Agreed on 2026-12-26. Status: `pls view` has trail, magnifier, film and scenes since 2026-12-26; strip and overview are still open.

| Step | What | Result |
|---|---|---|
| 0. See | `pls view`, one tool for Dani and Claude | both talk about the same thing, Claude gets an intuition |
| 1. Measure | compare our favorites with random rules | metrics that tell `creatures` from dull worlds |
| 2. Evolve | mutate and cross good rules, reward **variety** | many different worlds, not the same one 100 times |
| 3. Gallery | previews in the browser, Dani rates them | Dani's taste guides the search |

### Step 0: `pls view`

Claude cannot watch a running world, only still images and text. Planned views:

| View | What for |
|---|---|
| strip | the life of a world since the big bang |
| trail | what moves, where to, how fast |
| film | an area tick by tick as GIF, for Dani: the characters of the magnifier are hard to read for a human |
| magnifier | a small area, cell by cell and tick by tick: how is a creature built? Dani considers this one very important, it is the basis for telling species apart |
| overview | many worlds side by side, later for the gallery |

**Scenes are stored as recipes** (rule, start, size, ticks, area), not as images: about 350 bytes instead of 270 KB for a film, and any view can show them, also future ones. Possible because there is no randomness. A **checksum** of the cells and labels shown tells if a scene no longer looks as it did when it was saved, as in economy1267 (Dani); `pls check` compares all scenes. No version number: `git log` on the scene file leads to the code of that time. GIFs are only committed when a document shows them. A sheet with all ticks side by side was tried and dropped for now, the film shows movement better (Dani, 2026-12-26).

## What we are looking for

Dani, 2026-12-26: **the player shows the truth.** A cell is a cell, the background is the background, no tricks in the display. (Rejected for this reason: always drawing the background dark, whichever state it has.)

A world we look for therefore

* starts from the true big bang, one living cell in an empty world,
* keeps empty space empty (`rule[0] = 0`), so the filter of 2020 was right for this goal,
* has creatures made of living cells, not of holes: after the world has grown, most of it is empty.

`creatures` itself does not qualify. As big bang its creatures are holes; made of cells they need inv bang. No rule can give exactly this world from the true big bang: there, the space outside is full and the space inside is empty, but around a true big bang with `rule[0] = 0` it is empty outside as well. So we look for a world that **behaves** like it.

Proposal, not decided: search only with the true big bang, and keep inv bang in the player until we have found a worthy successor to `creatures`.

### Tried: small changes to creatures (2026-12-26)

Took the inverted `creatures` rule (creatures are cells) and started it from the true big bang: the single cell dies in the first tick. Then flipped up to 11 entries at random, only entries that the young world really uses. 40 seconds on 8 processes, size 128, 500 ticks:

| Outcome | Worlds |
|---|---|
| dies out | 2500 |
| stays small (fewer than 25 cells at tick 60) | 2834 |
| too dense (more than 20 % alive) | 2003 |
| alive and sparse enough | 497 |

Dani's conclusion: if the big bang comes from a single cell, single cells should probably not appear later, or it "bangs" all the time. Perhaps this is a problem of principle, and no world from the true big bang is comparable to `creatures`. That would be a finding in itself.

Two flipped entries can already be enough for a world to live. Six of the 497 were looked at, chosen for using the rule most like `creatures` does. None has creatures: they fill up evenly, or form lines and triangles (each pair: tick 64, trail of ticks 440 to 500, size 256):

![Neighbors of creatures](images/near-creatures.png)

Probable reason: for the big bang to work, a single cell must grow. But then every stray single cell anywhere starts to grow as well, and the empty space fills up. Good worlds have to avoid stray single cells, or cope with them. The similarity used here (which entries of the rule are used how often) does not recognize creatures; a metric for movement is needed.

## Ideas and open questions

* **Species:** give patterns that appear again and again an identity. A creature changes its shape while it moves, so a species is probably a cycle of shapes with a period and a displacement, not a single shape.
* **Metric from trails:** how many things move, and how differently? Probably says more than density.
* **Reproduction:** in `creatures`, a walker and a blinker can produce a faller (see [concept.md](concept.md)). Which encounters are there, and does any species make more of itself?
* **Finding species automatically** (proposed as the next step, e.g. `pls species creatures`; not started): put each pattern alone into an empty world and look for its period and displacement. Could be the metric for movement we need. What we learned doing it by hand:
  * Compare the shape relative to its lowest x and y, and remember the tick of each shape: the first repetition gives period and displacement. 400 ticks were plenty for the three species.
  * Cells of one creature need not touch: a walker has gaps of one cell, some fallers carry a part even further away. The connected patterns of the labels are therefore too small as creatures; joining cells up to 2 apart kept walker and blinker separate until they met.
  * A species must not depend on the phase in which it is caught: use the whole cycle of shapes as identity.
  * Irregular things without a period exist too, and some patterns die when they are alone.
* **Colors by species** in films, as an alternative to labels: always the same color for fallers, for example.
* **Coordinates in the player** under the mouse, so that Dani can tell Claude a spot. Not decided.
* **Replacing the search of 2020:** the files directly in `src/` stay until the new search takes over their job, then they go. `rule_gen.py` and the metrics are the parts worth a look.
* **One file format** for `data/rules` and `data/worlds`. Not decided.
