# Searching for interesting worlds

Goal: find new worlds that are as surprising as `creatures` (see [concept.md](concept.md)), without clicking through thousands of dull ones.

## What was tried in 2020

* **By hand in the player:** "Random" and "Mutate" until something interesting shows up. Mostly dull worlds, some gems.
* **Random search in Python** (`src/life.py`): random rules with a random density, accepted when after 128 ticks (129 x 129 cells) 1 to 10 % of the cells are dead and there are fewer than 100 connected patterns.
* Dani remembers that it never worked well. But `life.json`, which is `creatures`, was added while this filter was being written, so the Python side probably found the best world we have.
* **Evolution** was the intention behind the README's "evolving" and the "Mutate" button, but was never built.

Why it stalled, as we see it today (an assumption): the filter looks at a single moment. Whether something moves, lives or reproduces only shows over time. Speed is probably not the problem: one tick took 0.16 ms (129 x 129, numpy, 2026-12-26), roughly 50 worlds per second and core without metrics.

## Plan

Agreed on 2026-12-26. Status: nothing built yet, there is only a prototype of the strip and the trail.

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
| magnifier | a small area, cell by cell and tick by tick: how is a creature built? Dani considers this one very important, it is the basis for telling species apart |
| overview | many worlds side by side, later for the gallery |

## Ideas and open questions

* **Species:** give patterns that appear again and again an identity. A creature changes its shape while it moves, so a species is probably a cycle of shapes with a period and a displacement, not a single shape.
* **Metric from trails:** how many things move, and how differently? Probably says more than density.
* **Reproduction:** Dani suspects that something in `creatures` reproduces. Does it, and who?
* **Coordinates in the player** under the mouse, so that Dani can tell Claude a spot. Not decided.
* **One file format** for `data/rules` and `data/worlds`. Not decided.
