# Searching for interesting worlds

Goal: find new worlds that are as surprising as `creatures` (see [concept.md](concept.md)), without clicking through thousands of dull ones.

This is the diary, in the order things happened. What we believe today is on one page: [what-we-know.md](what-we-know.md).

## The four levers

Dani's view from above, 2026-12-27. The goal is a search that can run as long as we like, for example overnight. In the morning we look through the results, turn one of these levers, and repeat.

| Lever | Dani's idea | What we think and know |
|---|---|---|
| **1. Metrics** | tell interesting worlds from dull ones, as a score or as categories ("static", "chaos", "lifelike"), also for statistics. Not too close to `creatures`, or we overfit | the hardest one. Categories rather than one score, and Dani's judgments as the yardstick. Best so far: the length of the story, together with room |
| **2. Search space** | 2^512 rules are too many; use symmetries, leave out mirror worlds, shorter rule strings | leaving out mirrored, turned and inverted twins saves a factor of 16 at most. Rules that are symmetric themselves have far fewer free bits (288, 140 or 102), but with turns nothing moved. Left and right alike gives about 3 times as many mothers (first night) |
| **3. Algorithm** | evolution, because rule strings suggest it and it is cool; perhaps there is something better | evolution fits, small steps work. But keep the best of each category instead of the best of all (MAP-Elites), otherwise we get copies of `creatures`. Now: random search with an album |
| **4. Speed** | run in parallel; HashLife to fast forward | in parallel since `pls search`. HashLife is fast mostly for regular worlds and skips the ticks in which we want to see species. Cheaper: throw out junk early. The GPU is an option, not tried |

Open question of Dani: are there worlds in which things move in all four directions, diagonally, or even "360 degrees"? Since the first night: yes, all four in `campfires` (`find-02509`), but that alone does not make a world interesting.

Always turn the weakest lever next. The measurements behind this are below, what is open is in "What is still open".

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

**Scenes are stored as recipes** (rule, start, size, ticks, area), not as images: about 350 bytes instead of 270 KB for a film, and any view can show them, also future ones. Possible because there is no randomness. A **checksum** of the cells and labels shown tells if a scene no longer looks as it did when it was saved, as in economy1267 (Dani); `pls check` compares all scenes. No version number: `git log` on the scene file leads to the code of that time. GIFs are only committed when a document shows them. A sheet with all ticks side by side was tried and dropped for Dani, the film shows movement better. For Claude, who cannot watch a film, `--sheet` shows eight moments of it (2026-12-26).

## What we are looking for

Dani, 2026-12-26: **the player shows the truth.** A cell is a cell, the background is the background, no tricks in the display. (Rejected for this reason: always drawing the background dark, whichever state it has.)

A world we look for therefore

* starts from a single cell: the true big bang, or inv bang, one dead cell in a full world (accepted by Dani on 2026-12-26, see the measurement below),
* keeps empty space empty (`rule[0] = 0`), so the filter of 2020 was right for this goal,
* has creatures made of living cells, not of holes: after the world has grown, most of it is empty.

`creatures` qualifies only as inv bang. As big bang its creatures are holes. No rule can give exactly this world from the true big bang: there, the space outside is full and the space inside is empty, but around a true big bang with `rule[0] = 0` it is empty outside as well.

Rejected: searching only with the true big bang. In random rules, worlds with several species were found only among inv bang worlds (0 against 255, see below).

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

### Measured: how rare are species? (2026-12-26)

`pls species` recognizes species: it puts each pattern alone into an empty world and watches if its shape comes back. With it, two samples of random rules (random density, `rule[0] = 0`, size 128, tick 600, 40 seconds on 8 processes each):

| | Creatures are cells | Creatures are holes |
|---|---|---|
| start | true big bang | true big bang, looked at with inverted colors (the same as inv bang) |
| rules tried | 4733 | 3889 |
| sparse enough to see patterns | 181 | 419 |
| at least 1 species | 41 | 337 |
| **at least 2 species** | **0** | **255** |
| at least 2 different velocities | 0 | 1 |

What this says:

* **Dani's suspicion of a problem of principle looks right.** Worlds with several species are common (about 7 %) when the big bang grows into a full area and the creatures are what the front leaves behind. With creatures made of cells, random search found none. This does not prove that there are none, but they are at least much rarer.
* **`creatures` is special:** it has two different moving velocities (walker and faller) besides the blinkers. Only 1 of 3889 rules reached two.
* **The number of species is not enough as a metric.** Many worlds have dozens of species that are only different clumps moving the same way, so they never meet. The number of velocities is better, but can be fooled too: the one hit consists of lines gliding left and right without ever touching ([image](images/gliding-lines.png)). What seems to be missing is **encounters**: things that meet, and something new comes out.

For comparison, our favorites at tick 1000: `blockades` 17 species, 12 of them moving; `comets` 10 and 10; `creatures` 8 and 5; `diagonal` 3 and 3; `settlers` 12 and none.

Limits of the method: worlds with more than 15 % living cells are not looked at, and cells up to 3 apart count as one pattern (measured on `creatures`: 2 leaves 15 % of the cells without species at tick 1500, 3 none).

### Measured: how rare are mothers? (2026-12-26)

Mothers, patterns that leave children behind forever (see [concept.md](concept.md)), in worlds from inv bang, size 128, looked at in ticks 300 and 600.

**Our stored worlds:** only `creatures` has any. `blockades`, `comets`, `diagonal` and `settlers` have none at these ticks, although they have several species.

**Random rules** (random density, `rule[0] = 0`, 50 seconds on 8 processes):

| | Rules |
|---|---|
| tried | 8329 |
| full area does not stay full | 4271 |
| does not become empty (more than 30 % alive at tick 150) | 3665 |
| empty or too dense at ticks 300 and 600 | 257 |
| something to see | 136 |
| of these, at least 2 species | 101 |
| **of these, at least 1 mother** | **3** |

So mothers are about 30 times rarer than several species, and gliding lines have none. As a filter they are much stricter. But none of the three comes close to `creatures`: they are crowded, 2200 to 2900 cells in both moments together, `creatures` has 408. In `creatures` it is the empty space that lets one follow a creature and lets encounters matter. **Next: mothers and room together**, and evolution instead of pure chance, because chance alone needs thousands of rules for one mother.

The two liveliest, to be judged by Dani (start inv bang):

| Rule | What we see |
|---|---|
| `0a3HRN07sw2E4Nn0yN7r18IX0ETXEyqPY2n0VoO1q08g8PkEMkQyyWy6Ia0hJiKE4z5iG99do426wgjkhg9a-3` | "Rain": 2 mothers, 48 species, nearly everything falls down. Dani: a motorway with all lanes in the same direction, or a mix of Conway and Tetris |
| `22640xE9151C8ghOhzQgja0V0j2o86g9dw2k28322084tqywUa1k2283db62Y0o8NhaeHwwe81gSA1040pq202` | "Clouds": no mothers, the only one with 2 velocities, irregular clouds between resting and rising things. Dani: like bacteria under a microscope; fast forward shows that it stays the same forever, drifting from left to right and upwards |

So what `creatures` also has, and these do not show: **a story**. It starts wild, mothers appear and die out, and it calms down.

### Measured: does evolution have a chance? (2026-12-26)

Evolution needs small steps: a mutant of a good world has to be good often enough. Flipped entries of the `creatures` rule at random (inv bang, size 128, ticks 300 and 600, stopped after 70 seconds). "Crowded" means more than 5 % alive, `creatures` has 1 to 2 %.

| Entries flipped | Tried | Mothers | No mothers, 2 species or more | Crowded | Less or nothing |
|---|---|---|---|---|---|
| 1 | 191 | **77 %** | 17 % | 6 % | 1 % |
| 2 | 46 | 57 % | 35 % | 9 % | 0 % |
| 4 | 54 | 61 % | 30 % | 9 % | 0 % |
| 8 | 43 | 37 % | 30 % | 30 % | 2 % |
| 16 | 52 | 12 % | 40 % | 46 % | 2 % |
| 32 | 52 | 2 % | 15 % | 81 % | 2 % |
| random rules, for comparison | 8329 | 0.04 % | | | |

* **Evolution has a chance.** With up to 8 flipped entries, at least every third mutant still has mothers, about 1000 times more than random rules. The good worlds form a region, not a single lucky point.
* No mutant showed the same world as before, so every flipped entry matters here.
* **1 to 8 flips per generation** look like good steps.
* **New things appear:** a mutant with 16 flips has a mother that walks to the left (3 cells in 17 ticks) and drops a falling child each time, checked alone over 240 ticks. It is the scene `walking-mother`. None of the mothers found in `creatures` walks.
* **But she is rare in her world:** between ticks 300 and 2400 she is there from about tick 1070 to 1300 near (-39, -29) to (-79, -36), and twice for some 25 to 35 ticks. Dani did not see her in the player, although it shows the same cells (compared at tick 1200). To judge a world we have to know when and where to look.

Limits: the few percent are based on about 50 mutants per row, so 57 % and 61 % are the same. The time limit favors worlds that are quick to analyze.

### Measured: do symmetric rules help? (2026-12-27)

Idea: if turned or mirrored neighborhoods get the same answer, a rule has far fewer free bits: 288 with left and right alike, 140 with all four turns, 102 with turns and mirror images. Afterwards a few single entries are flipped ("breaks"), so that a world can start symmetric and lose its symmetry later.

Inv bang, random density, size 128, looked at in ticks 300 and 600, 7 seconds on 15 processes for each row. "Room" means at most 5 % alive at both ticks; the other columns count worlds with room. A world is given up after 2 seconds of recognizing species (25 of 7118).

| Symmetry | Breaks | Tried | Room | 2 species or more | Something moves | Diagonal |
|---|---|---|---|---|---|---|
| none | | 890 | 48 | 27 | 38 | 21 |
| left and right | 0 | 656 | 32 | 24 | 18 | 0 |
| left and right | 2 | 669 | 32 | 22 | 23 | 1 |
| left and right | 8 | 689 | 42 | 31 | 29 | 4 |
| turns | 0 | 684 | 46 | 34 | **0** | 0 |
| turns | 2 | 741 | 47 | 36 | 3 | 2 |
| turns | 8 | 731 | 54 | 36 | 9 | 5 |
| turns and mirror | 0 | 619 | 34 | 24 | **0** | 0 |
| turns and mirror | 2 | 701 | 41 | 26 | 0 | 0 |
| turns and mirror | 8 | 738 | 51 | 39 | 7 | 3 |

* **Worlds with room are about as common everywhere** (5 to 7 %). Fewer free bits alone do not make them more frequent.
* **Mothers only with left and right alike:** at size 128 no world had any, but the 427 worlds with room measured again at size 256 gave 3, all from the 106 with left and right alike, none from the 48 without symmetry or the 273 with turns. Three are few: against the turns this is probably no chance, against the rules without symmetry it may be.
* **With all four turns nothing moves**, in 80 worlds. Our explanation (not tested): in a rule without symmetry one direction is preferred, like a wind that takes everything along. Without wind a creature has to be lopsided itself to move, like the glider in Conway's Life, and that is rare. So most movement in random worlds is probably only wind.
* **Left and right alike keeps the wind along the axis**, and things still move.
* **Symmetry usually breaks at once:** half of the 222 broken worlds by tick 4. Nearly all late breaks (19 of 222 after tick 60) happen when the world, which is round, meets itself: in two worlds the break moved from tick 128 to 257 and from 66 to 130 when the size was doubled.
* **`creatures` has no hidden symmetry:** its rule breaks the symmetries about as often as the same entries shuffled (left and right 99, by chance 93 +- 6; turns 112, by chance 126 +- 5).

**What we learned about measuring:** our filters throw away the best worlds. Size 128 hid all mothers. The check "too full at tick 150" is too early for size 256 and removed the two best worlds; now it waits in proportion to the size. The best mirrored world was also given up as "slow" (6 seconds). The search has to look at size 256, and a world that is slow to analyze is a candidate, not waste.

Worth a look (start inv bang, the first two at size 256, the others at 128):

| Rule | What we see |
|---|---|
| `a40I0a00w12yCA42046ik376j641a424Mkl4y3M0808460wiy6Ck473Af51c00xggQO4x0o004rp685096kC42` | left and right alike, never breaks: a house with an altar. 14 mothers at tick 300, 2 at 600, none from 900 on. It thins out: 1272 cells at tick 600, 759 at 1200. One mother was checked alone for 200 ticks |
| `029I5O04y86ig8g07Ep0j0gkE54800h412N39Md40scro3gh6wgg84EAg74h0oH4N0d15M3o60co0p8Gkxi9x2` | left and right with 2 breaks: **traffic in both directions**, up and down, with walking mothers at all ticks looked at (300 to 1800), different ones each time. One walks up and leaves children that walk down, checked alone for 60 ticks |
| `0g2000hU601h120hgg100i041hggQXSjaR024M2z1gc291g14M202002g22050i00Mgi02hn1wc10020gqc0e3` | turns with 2 breaks: symmetric patterns, breaks at tick 128, then only dust |
| `4220iicjegeEw030L042S0gv0c63b1g5yc4w0hkl6d020GzMcyI04030Pz30w93N2.I0cg41Al1O603Ne4NMM2` | turns and mirror with 8 breaks: a perfect square that falls apart at tick 66 |
| `y2Hs338wqE3k2640g0yw20NM508n0gM81i402M080g9A2m0200gA20UE086w0Ewk10208Ngg2484IBx1we5252` | left and right alike: the third one with mothers (2 kinds at size 256), not looked at yet |

### Measured: when does a world repeat? (2026-12-27)

There is no randomness and a world has a limited size, so sooner or later it must repeat. Asked by Dani after he saw the lanes in `oncoming-traffic` settle down after some "accidents". Compared the whole world with all earlier ticks:

| World (inv bang) | Size | Repeats from tick | Period |
|---|---|---|---|
| `creatures` | 128 | 2049 | 512 |
| `creatures` | 256 | 3050 | 1024 |
| `oncoming-traffic` | 128 | 316 | 384 |
| `oncoming-traffic` | 256 | 1920 | 768 |
| `cathedral` | 128 | 1196 | 768 |
| `cathedral` | 256 | 9507 | 1536 |

* All periods are multiples of the size: in the end things only walk around the world, on lanes where they no longer meet.
  Not in all worlds: in `sisyphus` two things meet in every round, see "Has Sisyphus relatives?" (2026-12-31).
* **The tick from which a world repeats tells how long its story lasts.** Candidate for the metric "change over time": one number, no thresholds, cheap. To be compared with dull worlds first. A world that never settles (chaos) would get a high number too, so it only works together with room.
* In `oncoming-traffic` "down" wins, as Dani saw: from tick 600 to the end 6 to 8 things walk up and 75 to 95 down (size 256). Its mothers seem not to survive: none at ticks 2400 and 2688.

### Measured: does the length of the story find good worlds? (2026-12-27)

Took the 427 random worlds with room from the symmetry measurement and looked from which tick on they repeat (size 256, inv bang, up to tick 5000; 461 worlds with our stored ones took 36 seconds on 14 processes):

| Worlds that already repeat by tick | Share |
|---|---|
| 158 | 50 % |
| 254 | 75 % |
| 436 | 95 % |
| 1000 | 98 % (10 of 427 go on longer) |

* **It works.** `oncoming-traffic` and `cathedral` are both among the ten, and Claude finds none of the other eight dull. No other number so far picked good worlds this sharply.
* **It does not repeat our taste for `creatures`:** the ten look very different from each other. For two of them, `cathedral` included, recognizing species had been given up as too slow, so a search by species and mothers would have lost them.
* **It needs a second condition for room.** "Clouds" does not repeat within 45000 ticks, and Dani found it always the same. It has 5 to 6 % alive, just above our limit of 5 %.
* **Not perfect:** `blockades` (from tick 381), `diagonal` (217) and `settlers` (194) are favorites with a short story. `comets` has 1373. "Rain" has 584.
* **Many small clocks look like a long story:** `clockwork` settles at tick 246, but its ornaments have periods of 2, 4, 6, 12, 14 and more, and all together only meet again after 12264 ticks. Its story counts as "longer than 5000". A lucky mistake here.

Stored as scenes: `clockwork`, `river-delta` (no repeat within 43000 ticks) and `pachinko` (none within 44000, although the number of cells hardly changes after tick 5000). The names are proposals.

## `pls search`: random search with an album (2026-12-27)

Dani's idea: a search that can run for a night, and in the morning we look through the results, turn the screws, and repeat.

| Step | What happens | Why |
|---|---|---|
| 1. Rule | random with random density, always inv bang; half of them mirrored with 0 to 8 breaks | the mirrored ones gave the three worlds with mothers |
| 2. Small world (128) | out if it repeats before tick 64, has more than 30 % alive at tick 150, or nothing or more than 5 % at 300 and 600 | cheap, removes 93 % |
| 3. Story (256) | out if it repeats from a tick before 1000, or has more than 5 % alive there. We watch up to tick 5000 | see the measurement above |
| 4. Species | sorted into a category: mothers, several directions, wild, several speeds, unknown, several speeds, one way, resting. Bands are sorted out before. "Unknown" is what we cannot tell yet: irregular, or too slow to recognize within 15 seconds. So every find has a category | variety instead of one list |
| 5. Album | the best 5 per category and shelf (almost empty, sparse, dense: up to 1 %, 2.5 %, 5 % living cells) get a picture, at most 120 per search, none for bands, all others only a line in `finds/all.jsonl`. Each search has its own folder and album, the numbers of the finds go on. The page explains itself: shelves, places ("#2 of 14"), columns, ⭐ for the highest numbers. Unknown finds cannot be compared: there chance chooses, 15 per shelf, so that the whole night is represented | a night brings thousands of finds, and in the morning we want to see only the new ones |

Checked with known worlds: `creatures`, `oncoming-traffic`, `cathedral`, `clockwork`, `pachinko`, `river-delta`, `walking-mother` and `comets` are finds, "Rain" and "Clouds" are not. `blockades`, `diagonal` and `settlers` are lost, their story is too short.

First run: 2684 rules and 17 finds in 72 seconds with 14 processes. So a night of 8 hours should bring about 6000 finds.

**Provisional, to be changed after Dani's judgment:** the order on a shelf (number of different directions, then velocities, mothers, story), the size of a shelf, and the limits.

### Dani's judgment, first round (2026-12-27)

After the first 64 finds:

* **Likes** several speeds and mothers: "like those old parallax scroller games". Of the scenes, `clockwork` most, and `pachinko` for its different speeds.
* **Several directions** are exciting too. How many will we find? Of the 64, 4 have two directions, none has more (`directions` in `finds/all.jsonl` counts them).
* **Album and handling** are liked. In Markdown instead of HTML since the same day: no styling to look after, and VS Code shows it well (Dani).
* **"Wild" was a junk drawer**, so it is gone. Dani's wish: a category "unknown" for all we cannot tell yet, "perhaps we find totally new things there".
* **Triangles are interesting**, perhaps as a category "fractal": `find-00008` (Sierpinski triangles with creatures hanging on them, "like tadpoles"), `find-00029` (with more movement), `find-00040` (a fractal that goes wild).

### What was in "wild"? (2026-12-27)

Of the first 69 finds, 43 were "wild". Measured why, and what could sort them:

| Question | Result |
|---|---|
| Why wild? | 24 were too slow already at tick 300, 7 later without recognizing anything before. Only 12 were really looked at. So "wild" mostly meant "not measured" |
| Bands: share of the living cells in rows closed around the world (`bands.py`) | **sorts well.** 24 of the 43 are horizontal stripes, 1 is vertical. None of the 26 other finds, none of Dani's three |
| Fractal by box dimension | **does not work:** Dani's three have 1.43, 1.50 and 1.24, in the middle of all others |
| Fractal by self-similarity (same density at each magnification) | not good enough: fits `find-00008` and `find-00029`, but not `find-00040`, and also fits others |

So `bands` is a category of its own, and `unknown` is the rest. **Dani: bands are rather dull**, but some have something fractal with a lot of noise: `find-00012`, `16`, `17`, `37`, `49`. So they are recognized before the species, get no picture, but stay in `finds/all.jsonl`: once we can measure fractals, we look there again.

### The first night (2026-12-28)

10.5 hours, 1,869,873 rules, 114,296 with room, 10,291 finds: 4035 bands, 3177 unknown, 1405 with mothers, 1261 one-way, 197 with several speeds, 186 with several directions, 30 resting.

**Symmetry pays.** Each rule was mirrored (left and right alike, up to 8 breaks) or fully random with equal chance:

| Finds | Random | Mirrored | Factor |
|---|---|---|---|
| Mothers | 361 | 1044 | 2.9 |
| Several directions | 41 | 145 | 3.5 |
| Several speeds | 28 | 169 | 6.0 |

The number of breaks, 0 to 8, makes no clear difference.

**Dani's judgment, second round,** after about an hour with the album. Favorites in this order, with pictures in [hall-of-fame.md](hall-of-fame.md):

| Find | Dani |
|---|---|
| [dandelion](hall-of-fame.md#dandelion), `find-09674` | "Wow!", the best so far. Like `creatures`, but more natural: movement to the left, right and up, small things lying around (obstacles, or food?), mothers going up that blow children to the left and right |
| [crystals](hall-of-fame.md#crystals), `find-06835` | diamonds that can grow, sometimes something seems to dock |
| [last-embers](hall-of-fame.md#last-embers), `find-04804` | a lot happens, then structure takes over and wipes out all life |
| [roadworks](hall-of-fame.md#roadworks), `find-03716` | a horizontal motorway that is extended until it is as large as the world |
| [mirage](hall-of-fame.md#mirage), `find-09002` | seemed to have a fourth direction, from bottom left to top right, not confirmed by looking again |

* Also noted: `find-03547` (temporary worms, as if something could be built), `find-06497` (like oncoming traffic, zoomed out), `find-09463` (small birds flying down slowly), `find-08623` (pattern), `find-02615` (a Sierpinski triangle being decomposed), `campfires` (`find-02509`) (two "fires" that survive).
* Dull: the shelf "Dense" of the mothers (repetitive, looks the same everywhere), one-way, resting. Several directions: few encounters in which something happens. Unknown: only scrolled through, nothing caught the eye.
* **What Dani likes, in his words:** heterogeneous worlds in which much happens that is unexpected and hard to predict, where one can read something into it. Whatever swarms and interacts. Not too much chaos, not too much order.

Checked by Claude:

| Question | Result |
|---|---|
| The mother in `dandelion` (`find-09674`) | confirmed at tick 1930 near (77, 83): 6 cells, period 16, 4 up, two children of 4 cells |
| The fourth direction in `mirage` (`find-09002`) | nothing recognized moves diagonally at ticks 300, 600 and 1000, only left, right and up. Probably an illusion |
| Four directions | `campfires` (`find-02509`) really has up, down, left and right, but nearly everything goes down, and Dani was disappointed. In `find-08710` all four are slightly different angles to the bottom left (ticks 300, 1000, 1500): the metric counts too generously |
| Same worlds from different rules | `find-01297` and `find-05026` have the same cells at tick 300. No such pair among 117 random finds |
| Worlds that fill up after tick 1000 | 3 of 117 random finds were above 5 % at tick 3000, none above 10 %. `find-06166` reaches 18.6 % |

**So the number of directions is not a good first criterion:** one single creature is enough to count, and nothing tells whether anything meets.

### Measured: surprise (2026-12-28)

An experiment for "how much happens?". For each living cell we look at its surroundings (7 x 7 cells). If this pattern was nowhere in the world during the last 200 ticks, it is a surprise. What rests, blinks or glides repeats itself all the time; something new appears when things collide, are born or fall apart. **Places** is the number of blocks (16 x 16 cells, 256 in a world) with a surprise, averaged over ticks 300 to 1500.

| Worlds | Places | Between 1.5 and 20 |
|---|---|---|
| Dani's favorites | 1.7 to 11.6 | 5 of 5 |
| Liked before: `oncoming-traffic`, `creatures`, `pachinko`, `clockwork` | 18.2, 6.2, 2.5, 0.0 | 3 of 4 |
| Noted by Dani | 1.0 to 6.1 | 4 of 5 |
| Claude's: `footbridge`, `loom`, `nomads` | 1.9, 1.1, 0.9 | 1 of 3 |
| Dull: mothers, shelf "Dense" | 5.9, then 57 to 99 | 1 of 5 |
| Dull: one-way | 0.0 to 21.9, mostly below 1.4 | 3 of 14 |
| Dull: resting | 0.0 to 4.0, mostly below 0.5 | 1 of 14 |

* This is "not too much chaos, not too much order" as a number: too many surprises are noise, none is a machine. Good is the middle, not the maximum.
* **Not proven:** the limits 1.5 and 20 were chosen after seeing these 50 worlds. On worlds that nobody had judged yet they failed, see the blind test below.
* It misses `clockwork`, one of Dani's favorites: a perfect machine without any surprise. So it must not be the only criterion.
* It is slow: 57 s for 50 worlds on all cores. Dense worlds cost most and could be given up early.

### Blind test: `bustle` does not find what Dani likes (2026-12-28)

`bustle` ("Gewusel") is our name for the places with a surprise. 20 of the 1405 mothers worlds of the first night, drawn at random and without numbers: 10 from the middle range 1.5 to 20, 5 below, 5 above. Dani watched them in the player, Claude only eight still pictures of each. Both rated them before the key was opened. Dani's scale:

| Points | Meaning |
|---|---|
| 0 | boring, quickly clicked away |
| 1 | okay, but seen before; looked at a bit longer |
| 2 | at least something striking |
| 3 | interesting, I want to see it again |
| 4 | extraordinary, perhaps never seen before |
| 5 | wow, we have found life! |

| `bustle` | Worlds | Dani, mean | Claude, mean |
|---|---|---|---|
| below 1.5 | 5 | 1.0 | 0.6 |
| 1.5 to 20 | 10 | 0.9 | 1.9 |
| above 20 | 5 | 1.8 | 2.4 |

* **The middle range is not better.** The 5 of 5 favorites were an effect of choosing the limits afterwards. Not tested: the very high values (57 to 99), here the highest was 42.
* **Claude's judgment does not replace Dani's:** the two ratings have nothing to do with each other (rank correlation -0.04). Claude's went with `bustle` (0.55), Dani's hardly (0.22, may be chance). Claude's favorite got 1 point from Dani, "too symmetric".
* **What Dani's notes have in common:** single things one can recognize, name and follow (T, snakes, beetles, boards), and that do something: break, shrink, recoil, get built. `bustle` counts how much happens, not to whom. Still pictures do not show it either.
* **A trace, seen only afterwards:** of the 14 worlds with left and right (nearly) alike 12 got a point (mean 1.5), of the 6 without symmetry 1 (mean 0.3). To be checked with new ratings.

| World | Dani | Claude | `bustle` | Dani's notes |
|---|---|---|---|---|
| `find-03778` | 3 | 2 | 34.1 | quiet big bang, then a few rows moving left, more and more of them, with a "recoil" |
| `find-07363` | 3 | 1 | 6.4 | twitching segments that are stable, looks cool on the donut |
| `find-04203` | 2 | 1 | 2.3 | very structured fleet below, something different above |
| `find-02321` | 2 | 0 | 0.7 | much just scrolls, but now and then "T"s that are fairly stable and break in the end |
| `find-02943` | 2 | 2 | 3.7 | "fallers" that get smaller and seem to fall apart |
| `find-06668` | 2 | 1 | 41.7 | "fallers" with tails that move surprisingly naturally, like snakes |
| `find-08087` | 2 | 2 | 20.2 | very simple movement, but they look like small beetles with antennae |
| `find-02086` | 2 | 1 | 0.6 | funny animation, as if horizontal "boards" were built and taken down again |
| `find-04538` | 1 | 4 | 21.7 | too symmetric, very little happens |
| `find-05493` | 1 | 3 | 18.7 |  |
| `find-00989` | 1 | 3 | 32.9 |  |
| `find-02604` | 1 | 3 | 14.9 |  |
| `find-09345` | 1 | 2 | 1.1 |  |
| `find-10013` | 0 | 1 | 6.5 | scrolls down |
| `find-02162` | 0 | 2 | 3.0 |  |
| `find-03099` | 0 | 0 | 1.3 |  |
| `find-03571` | 0 | 3 | 5.8 |  |
| `find-04785` | 0 | 1 | 6.9 |  |
| `find-04486` | 0 | 0 | 0.4 |  |
| `find-10137` | 0 | 2 | 5.8 |  |

### A microscope for Claude (2026-12-28)

Was it taste or perception? Mostly perception: enlarged, Claude saw the beetles of `find-08087` at once, but in the image of the whole world they had been orange dashes. What was missing was knowing **where to look**. For a person, that is where something moves differently.

**The idea:** in many worlds nearly everything moves the same way, the **stream** (98 % of the cells in `find-02321`, 86 % in `find-08087`). Hide it, follow the rest from tick to tick, and show each thing as a row of moments with the camera going along. A cell can only come from living cells next to it, so following is reliable, also when a thing changes its shape, which `pls species` cannot do. Then the same for the stream itself, because sometimes the interesting ones are the stream.

`pls view NAME --portraits TICK` does this. It also prints a command for a film of each thing: Dani finds the image confusing and needs the film, this way both talk about the same thing.

| World | Dani's note | Portraits |
|---|---|---|
| `find-02321` | "T"s that break | found: something walks against the stream and leaves four of them (ticks 479 to 497, near (38, -85)). They stand still and break one after the other, the lowest first |
| `find-06668` | fallers with tails, like snakes | found: long winding chains |
| `find-02086` | boards built and taken down | found: something that stacks boards, and a long board that gets shorter |
| `find-08087` | beetles with antennae | found, but only in the stream |

* **Not proven:** Claude knew the notes when looking. The second blind test below checked it.
* Text (one character for 4 x 4 cells) was tried as an overview: the beetles cannot be recognized. An area as text, cell by cell, is good for checking exactly.
* Provisional: which things get a portrait (large, lasting, changing; of each kind only one), and the limit of 60 % for a stream.
* Worlds in which more than 20 % of the cells are alive are refused, as nothing can be told apart there.

### Second blind test: the same seen, the opposite liked (2026-12-28)

10 more mothers worlds at random. Dani watched them in the player, Claude looked at portraits and a sheet of each, and wrote down what it saw before the key was opened.

| World | Dani | Claude | Dani's notes | Claude's notes |
|---|---|---|---|---|
| `find-06814` | 2 | 1 | triangular scrolling world; a vertical line is built slowly into the empty triangle, but disappears again | large sawtooth fleet in lockstep, only a small line hanging down that gets eaten |
| `find-07501` | 2 | 0 | two threads moving in the wind | slanted block that scrolls, thin lines shoot out of it |
| `find-01644` | 1 | 2 | | formation, slow bars crossing it, a dashed line built around the world |
| `find-01265` | 1 | 4 | | individuals: a large amoeba that always changes its shape, animals with wagging tails |
| `find-04576` | 1 | 3 | | workers building chains of hooks, others crash into them; lots of room |
| `find-06097` | 1 | 3 | | swimmers with flickering tails, colliding at first, later each in its lane |
| `find-08224` | 2 | 1 | connecting lines that slowly grow and get more | lines and a sawtooth, at the bottom one line after the other is added |
| `find-10192` | 2 | 1 | a caterpillar with antennae, from above | dense rain, some columns of squares in it |
| `find-05912` | 0 | 2 | | bars in a staircase like a fractal, but it only scrolls |
| `find-02300` | 2 | 1 | everything goes up, some things have a "recoil" | dense rain, small disturbances run against it |

* **Perception works now:** all five things Dani noted are in Claude's notes too, though not always recognized for what they are (the caterpillar).
* **The judgment is reversed** (rank correlation -0.82): every world with 2 points from Dani got at most 1 from Claude, all others at least 2. With 10 worlds a perfect split like this is a chance of 1 in 126. But Dani's points are close together, 0 to 2.
* **A guess at the difference:** Dani gives points for a small story, one thing that does something unexpected in front of a calm background. Claude gave points for bodies that look like animals, even if there are many of them doing the same.
* **Dani confirmed the guess:** he rewards the story. "Still images are not alive for me. I need a course over time, ideally with some progress." For him this belongs to the goal, not only to taste.
* **The "amoeba" was partly read into still images:** Dani did not recognize it, not even in a film of the area. Followed alone from tick 300 on, it repeats the same shapes every 32 ticks until about tick 500. Then something changes it, until about tick 650 nearly every shape is new, and after that it settles into a new rhythm (repeats after 32 or 64 ticks).
* **Idea for a number, not measured on other worlds yet:** the story of a single thing is calm, then an event, then a different calm. New shapes per 50 ticks show it: 28, 8, 0, 0, 29, 50, 37, 4, 18, 2. Always 0 is a machine, always many is noise. `bustle` counted this for the whole world, here it is counted for one thing.
* **Next:** a film that goes along with one thing and colors only that one (prototype `scratchpad/follow_film.py`, to become part of `pls view`). Then Claude judges the course over time instead of the look, looks for stories in the 30 worlds rated so far, and a third blind test checks it.
* Left and right (nearly) alike: mean 1.6 against 1.2 for the others. The trace of the first test is weaker here.

### Colors that show things and stories (2026-12-28)

Dani did not see the "amoeba" because it had about four colors (4.1 on average, measured). The colors so far show ancestry: they are given once, at tick size / 2, and what grows together later stays colorful. The player now has a choice, "Colors":

| Colors | Shows |
|---|---|
| Things | what belongs together: every thing keeps its own color. When things meet, the larger one goes on; when one falls apart, the largest part does. Gray is younger than 16 ticks |
| Story | where something happens: blue has only shapes it already had, orange has only new ones in the last 32 ticks. The idea of "new shapes per 50 ticks" from above, made visible |
| Kinds | what a thing does: gray rests, green to violet moves (one color per direction), pale yellow is small without a fixed shape, pink to orange is a large body. Since 2026-12-29, provisional, see `docs/player.md` |
| Ancestry | as before. Was the default until 2026-12-29, now it is Kinds |

* **Cells of a thing may be 3 apart**, as for species. With direct neighbors only, large things in `find-01265` were younger than 16 ticks 98 % of the time, with 3 it is 9 % (ticks 400 to 600, things of at least 15 cells).
* Starting in the middle of a world, the player first looks back 300 ticks, otherwise everything would be new.
* **Cost:** at size 256 about 250 to 400 ticks per second instead of thousands, at 512 about 100 (three worlds with 1 to 3 % alive), and about 80 while nearly everything is alive after the inv bang. At first it was 12 times slower there: the size of the world was a text from the input field, and JavaScript turned it into a number in every single calculation. The world then runs slower than the speed says, TPS shows it. Links to a tick calculate the way there without it.
* **Dani's first impression** (in `find-01265`): "Things" is too colorful and does not help the overview; better give the same color to things of the same kind. "Story" is interesting, the amoeba is easy to see. Open: does it also find other things, or did we fit it to the amoeba?
* **Provisional:** all numbers and colors, and which one is the default. Later `pls view` gets the same colors. In crowded worlds nearly everything is one single thing, there they do not help.

### Tried: counting stories does not find what Dani likes (2026-12-28)

"Story" was developed on one single thing, the amoeba. Is it more than that? Tested on the 30 worlds of both blind tests, with everything defined before the first result (`scratchpad/story_count.mjs`, `story_test.py`), ticks 300 to 3000:

| Number | Definition | Rank correlation with Dani's points | First test (20) | Second test (10) |
|---|---|---|---|---|
| events | how often a thing goes from calm (at most 10 % new shapes in 32 ticks) to new (at least 50 %) | +0.19, by chance in 31 % of the cases | +0.46 | -0.46 |
| glow | mean share of the living cells that glow in "Story" | -0.06, by chance in 75 % | -0.22 | +0.42 |

* **Not used for the search.** The two tests even contradict each other. `find-07501` (threads in the wind, 2 points) and `find-06814` (the vanishing line, 2 points) have not a single event, `find-05493` has 242 and got 1 point.
* No further numbers were tried on these 30 worlds: with enough attempts one of them would fit by chance. So the planned third blind test is not needed for this one.
* 30 worlds with points mostly from 0 to 2 only show strong relations; a weak one cannot be excluded.
* **How reliable are the points themselves?** Never measured. Dani says he may contradict himself, being tired or distracted (2026-12-28), and `minuet` got 1 point and is in the hall of fame. No number can agree with Dani more than Dani agrees with himself. So the next blind test hides about five worlds he has rated before, without saying which. The two tests also used different scales.
* The color "Story" stays in the player: showing where something changes is useful even if it says nothing about whether we like it.

### Measured: the size of the world (2026-12-28)

Dani saw that `roadworks` builds lane after lane at size 256, but stops at three at size 512. Until the big bang meets itself on the other side, at the earliest at tick size / 2, a world is the same in every size. After that, the size decides how things meet. From which tick on our favorites repeat (followed to tick 5000, size 512 only to 3000):

| World | 128 | 192 | 240 | 256 | 257 | 320 | 512 |
|---|---|---|---|---|---|---|---|
| dandelion | 787 | 2923 | 1096 | 2402 | 1500 | longer | longer |
| crystals | 439 | 944 | 1099 | 1005 | 2069 | 1588 | longer |
| last-embers | 539 | 805 | 769 | 1046 | 830 | 1466 | 1855 |
| roadworks | 98 | 150 | longer | longer | longer | 278 | 782 |
| mirage | 1238 | 916 | 1259 | 1220 | 1241 | 2195 | longer |
| campfires | 775 | 1131 | 1355 | 1428 | longer | longer | longer |
| loom | 154 | 245 | 372 | longer | 540 | 437 | 758 |
| nomads | 733 | 590 | 760 | longer | 130 | 1461 | longer |
| footbridge | 1193 | longer | longer | longer | longer | longer | longer |
| creatures | 2049 | 3445 | 3471 | 3050 | longer | longer | longer |

* Some worlds live mainly from their rule (`footbridge`, `creatures`, `mirage`), others from a lucky size (`loom`, `nomads`, `roadworks`). All were found at 256, so 256 looks better here than it is.
* 100 fresh random rules with room in the small world, judged as in the search: 10 finds at size 256, 10 at 320, 7 of them the same. A second size brings about 3 more finds for more than twice the work, new rules bring more.
* Size 257 gave 19 finds, but this may be an illusion: 257 is a prime number, so the periods get long and a repeat is easily missed until tick 5000. Not looked at.

**Conclusion:** search at one size, but look at good worlds in other sizes too. A rule that is good in several sizes may be a better parent for the evolution. Not measured yet.

### Measured: children of worlds Dani likes (2026-12-28)

The first night brought 10,291 finds, and Dani has looked at perhaps a hundred. More random rules only make the pile larger. So: how often is a child of a world he likes a find again? Parents: Dani's five favorites, `creatures`, and the two worlds with 3 points in the first blind test (`find-03778`, `find-07363`). Judged as in `pls search`, 106 children in about a minute:

| Child | Tried | Finds | With mothers |
|---|---|---|---|
| 1 entry flipped | 24 | 67 % | 54 % |
| 4 flipped | 24 | 71 % | 58 % |
| 16 flipped | 24 | 25 % | 17 % |
| 48 flipped | 18 | 0 % | 0 % |
| crossed: each entry from one of two parents | 16 | 19 % | 12 % |
| random rules, first night | 1,869,873 | 0.55 % | 0.08 % |

* **Children are finds about 100 times more often than random rules**, up to about 4 flips. With 16 it is still about 45 times.
* All eight parents have children that are finds (33 to 67 %, 9 each, too few to compare them).
* **Not known:** are the children different enough from their parents to be worth a look, and does Dani like them more than random finds? Being a find is only what `judge` thinks.

## `pls breed`: families instead of dice (2026-12-28)

Our bottleneck is not finding but Dani's time for looking. So the next nights start from worlds he likes.

| Step | What happens | Why |
|---|---|---|
| 1. Founders | ten worlds Dani likes, each founds a family. Other ones: `pls breed NAME ...` | his taste gives the direction |
| 2. Children | the families take turns, anyone in a family may be the parent. 1, 2, 4, 8 or 16 entries flipped; one in ten has a second parent from another family | see the measurement above |
| 3. Viable? | the same test as in `pls search`: room and a long story, no bands | |
| 4. New? | its fingerprint has to differ from all worlds of the night by at least 0.12 | otherwise a hundred brothers |
| 5. Album | of each family the founder and 6 children, from close to far away. The others are in `finds/all.jsonl` too | about 70 pictures to look at, not thousands |

**There is no fitness on purpose.** Our numbers for "good" have failed (`bustle`, stories). The computer only decides what is viable and what is new, over many generations. Dani decides once per night: what he likes founds the next families.

**Fingerprint:** for each of the 512 neighborhoods (3 x 3 cells) the share of places where it can be seen, at ticks 300, 1000 and 3000. The distance goes from 0 (same patterns) to 1 (none in common). Median distance of a child to its parent: 0.09 with 1 flip, 0.11 with 4, 0.32 with 16. Parents to each other: 0.47. By eye, 0.11 are close relatives and 0.26 is a different world. The limit of 0.12 is provisional.

**Random finds are often twins:** of 60 random finds, a quarter had one among the other 59 at a distance of 0.01 or less, half at 0.12 or less. That is one reason why the album of the first night felt repetitive.

**Trial:** 78 seconds with 11 processes: 178 children, 88 finds, 22 kept, up to generation 2. One of them is [pyramids](hall-of-fame.md#pyramids).

**Faster ticks:** one tick at size 256 took about 1 ms, now 0.2 to 0.25 (`ticker.py`: looks up four cells at once in a table made for each rule). `pls search` gains from it as well.

**The next morning:** look through the album in `finds/<start>-breed/index.md`. What Dani likes founds the families of the next night (`pls breed NAME ...`, also with names like `find-10400`). Check how large the families got, and if one of them only drifts into noise or triangles, which Dani has seen often enough.

### The first night of breeding (2026-12-28 to 29)

10 hours: 120,831 children, 64,387 finds (53 %), 18,053 kept, up to generation 21. Families from 1077 (`creatures`) to 3131 (`mirage`).

* **No family died out or drifted into triangles.** Over the night and over the generations, room and length of the story stayed the same.
* 66 % of the kept children have mothers. In the searches before it was 14 %, or 23 % without the bands, which `pls breed` does not keep.
* **The families lose their symmetry.** Eight of the ten founders treat left and right nearly alike: at most 6 of 192 mirrored pairs of entries differ. In their children it is 15 to 56 after one or two generations, and 51 to 88 beyond the tenth, near the 96 of pure chance. Not one of the 18,053 is fully mirrored. The reason: we flip single entries, so every flip breaks a pair.

### Third blind test: children, random finds, and Dani against himself (2026-12-29)

20 worlds, mixed: 8 children (one each of 8 families), 7 random finds without bands, 5 repeated from the second blind test. Scale 0 to 5.

| | Points | Mean |
|---|---|---|
| children | 0 1 1 1 1 2 2 3 | 1.4 |
| random finds | 0 0 0 1 1 1 2 | 0.7 |
| repeated, yesterday | 2 1 2 1 1 | 1.4 |
| repeated, today | 1 1 1 3 1 | 1.4 |

* **Children look better, but it is not proven:** a difference this large comes up by chance in one of four draws.
* **Dani against himself:** the same points for 2 of 5 worlds, one point apart for 2, two points for 1 (`find-04576`: 1, then 3; shown the result, he looked again and would give 1). On average 0.8 apart, more than the 0.7 between children and random finds. One repetition he recognized. So the points of a single world say little, only means over many do. That also limits what `bustle` and the stories could have reached.
* **Best of the new ones:** `find-25475`, child of `mirage`, 3 points.
* **What he writes** about worlds with few points: "nothing interacts", "no subjects", "nothing more happens". About those with more: different things side by side, something gets built.
* **Symmetry is no longer a clear plus:** nearly mirrored worlds (at most 10 pairs differ, without the repeated ones) got 0.8, the others 1.2. In the second test it was 1.6 against 1.2. The trace in the first test may have been chance.
* Claude's points, from still pictures, fit better than before (rank correlation 0.48; -0.04 in the first test), but Claude's favorite got 1 point.

### Proven: which rules cannot have creatures (2026-12-29)

Found by two Claudes while thinking about eggs, and checked on all finds. Look at the nine entries of a rule that say what a lone living cell leaves behind. If it gives birth at its upper right, then so does every pattern: the rightmost cell of its top row is alone for the place at its upper right. The pattern gets one row higher and one column wider there, tick by tick.

| Corners where a lone cell gives birth | What is possible | Share of random finds | With mothers | Points from Dani (mean) |
|---|---|---|---|---|
| none | everything | 57 % | 22 % | 1.3 (43 worlds) |
| one | creatures, but all fly diagonally at full speed, so two of them never meet | 8 % | 13 % | 0.6 (5 worlds) |
| two or more | no creatures at all, every pattern grows forever | 34 % | 0 % | 0 and 1 (2 worlds) |

* **Two or more corners are sorted out now**, before anything is simulated (`can_have_creatures` in `judge.py`). They were 60 % of the random rules and took 31 % of the time. None of our favorites from the inv bang is among them. The finds left out were bands and wallpaper, 97 % of them with a "story over 5000".
* **One corner stays:** `footbridge` and `river-delta` belong there.
* Holds for rules that leave an empty world empty. All 28,413 finds do.

### Two Claudes for a day (2026-12-29)

Dani let two Claudes think about the project without him. Results are in [what-we-know.md](what-we-know.md), code and pictures in `experiments/`, with a README each. What follows from it for the next night, proposed and not decided:

| Step | Proposal | Why |
|---|---|---|
| Founders | `smokers` and about nine of the 50 finds that still invent at tick 5000 | nobody has looked at them yet |
| Test | no small world; at tick 5000 at most 5 % alive, 5 or more things, none with half of the cells, freshness over 0.1; the same again after a small disturbance | the small world throws `smokers` away; "story over 5000" measures clocks |
| New? | measure each founder's distance to itself after a disturbance and ask for more than that | the limit of 0.12 is below it for `mirage`, `crystals` and `last-embers`, so part of their many children may be twins |
| Album | pictures at ticks 1000, 3000 and 5000, no ranking | one number has failed us three times |
| First | the fourth blind test: do worlds that still invent get more points? | if not, it is not worth a night |

**Not decided or not done yet:**

* **Fourth blind test:** `scratchpad/blind4/index.md` waits for Dani. 10 bred finds with freshness of at least 0.3 against 10 bred ones below 0.05, the key is in `key.json`. Fixed before: success from 1.0 points of difference on, if chance does that in less than 5 % of the draws. With 10 per group only a large difference shows; a clear answer needs about 25.
* **`pls breed`** is still the old one, Dani asked to wait with it.
* **Another day with a guest Claude** (Dani, 2026-12-29): agreed to do it again some time, with one question instead of many topics. A good one could be: is there a world of level 4, in which creatures need each other?
* **Names of finds:** two searches at the same time would give the same number twice (`album.py`).
* **The code of 2020** directly in `src/` could go. It is Dani's, he decides.
* **Not looked at yet:** the 50 inventive finds (pictures would spoil the blind test), and K1, a different child of `smokers` with growing checkered triangles (`f2-38` in `experiments/c9/`).

### What is still open (2026-12-28)

| What | State |
|---|---|
| Dani's judgments as data | for later (Dani, 2026-12-27): a command like `pls rate 8 wow "tadpoles"` stores them, then we measure which numbers match his taste. So far they are only in this document |
| The order on a shelf | to be changed: directions first did not fit Dani's taste, see the first night. `bustle` failed the blind test. Next: first more ratings by Dani, then look for numbers that match them |
| A category "fractal" | Dani's idea. No measurement works yet, see above. Next idea: count empty triangles of different sizes, also with noise as in some bands |
| Good worlds with a short story | `blockades`, `diagonal`, `settlers` are lost |
| Symmetry | seemed to pay in the first night and the first blind test, not in the third. `pls breed` loses it. Open: flip mirrored pairs together, so that families keep it? |
| Cycles that move | our cycle detection only notices a world that repeats at the same place. `nomads` counts as "over 5000", but repeats from tick 1475 on every 252 ticks, only 4 cells further up (252 down in a world of 256). At the same place it repeats after 64 rounds, 16,128 ticks. Open: how many of the 1920 finds with a story over 5000 are like this? |
| Creatures from the true big bang, 360 degrees, encounters as a metric | ideas, see below |
| Speed | about 50 rules per second with 14 processes. Not optimized; most time goes into rules that fail in the small world (not measured) |
| Evolution | the plan below is from before `pls search`. New: finds as parents, `judge` as the test, the shelves of the album as the "best of each kind" (MAP-Elites) |

## Next: a first small evolution

Proposed by Claude on 2026-12-26, Dani wants to go on with it. The weights of the points are still open.

1. **Make recognizing species faster first.** It decides how many worlds we can judge per minute. Crowded worlds are the slow ones: the film of "Clouds" in the colors of species took more than a minute, because nearly every pattern there is new and is watched alone for up to 120 ticks. Cheap checks (density, empty, unchanged) come before it.
2. **Start** with `creatures` and some of its mutants, always from inv bang. Random rules as start come later: stranger worlds, but only 0.04 % of them have mothers.
3. **Points** for mothers, for room (few living cells, `creatures` has 1 to 2 %) and for change over time (early against late: species, mothers, number of cells).
4. **Next generation:** mutate the best with 1 to 8 flipped entries, but keep only one world of each kind, so that we get different worlds and not the same one a hundred times. What makes two worlds the same kind is open; a first idea is the set of movements of their species and mothers.
5. **Result:** the best five for Dani, each with film and link to the right moment. Dani's judgment tells if the points are right.

Check first, then build: the points have to put `creatures` and the world of `walking-mother` clearly above "Rain", "Clouds" and the gliding lines. The worlds of our measurements so far were judged at size 128, ticks 300 and 600; the walking mother was only there from tick 1070 on at size 256, so later ticks matter.

## Ideas and open questions

* **Species:** give patterns that appear again and again an identity. A creature changes its shape while it moves, so a species is a cycle of shapes with a period and a displacement, not a single shape. Done, see above.
* **Metric from trails:** how many things move, and how differently? Probably says more than density.
* **Metric from change over time** (Dani and Claude, 2026-12-26): a world that always looks the same when we fast forward is probably not interesting. Compare early and late: which species are there, how many, how many mothers, how many cells? `creatures` thins out from 1338 cells at tick 250 to 360 at 1000, "Clouds" stays the same forever. Third metric next to mothers and room.
* **Metric from encounters:** count how often patterns meet and species change. Next candidate after species and velocities.
* **Reproduction:** in `creatures`, a walker and a blinker can produce a faller (see [concept.md](concept.md)). The encounters of the four main species are measured there. There are also mothers, which leave a walker or a blinker behind at regular intervals. Open: does any species reliably make more of itself?
* **Mothers as a metric:** `pls species` recognizes them since 2026-12-26: a pattern whose own shape appears again in its future, with something added in each of the next 6 periods and all the rest unchanged. (With only 2 periods, patterns dragging something along passed as "faller mother".) A strict filter, but not enough alone, see the measurement above.
* **Colors by species** in films: done (`--colors species`), because in late films everything around has the same label and is green. The colors of the player stay the default. Named species have a fixed color (`data/species/`), strong ones only: pink was too close to white, which means not recognized (Dani, 2026-12-26).
* **Links to a moment:** done. `pls view` prints a link that opens the player at the same tick and area, paused. A local web server for this was built and dropped on the same day: VS Code shows the file in its integrated browser as well (Dani, 2026-12-26).
* **Coordinates in the player** under the mouse, so that Dani can tell Claude a spot: dropped for the log of `pls serve` (2026-12-30, see `player.md`).
* **Replacing the search of 2020:** the files directly in `src/` stay until the new search takes over their job, then they go. `rule_gen.py` and the metrics are the parts worth a look.
* **One file format** for `data/rules` and `data/worlds`. Not decided.
* **Only TypeScript, without Python?** (Dani, 2026-12-30, to be discussed.) The player on the GPU looked for cycles about 15 times faster than Python on the CPU, and there would be one language instead of two. To think of: that was one large world at a time (size 1024), but `pls search` looks at many small ones in several processes, which is not measured. Python is also the independent proof that the player calculates correctly, and has the albums, species and films. A first step would be to measure the search on the GPU. **Measured on 2026-12-31, see below.**

  Dani wants to go this way because there would be only one truth, decided step by step; after each we may stop: (1) a shared core of rule, tick and verdict, and with it the better dice (done, 2026-12-31), (2) `pls search`, (3) recognizing species, the most delicate part, afterwards also in the player, (4) `pls view`, albums and `pls breed`, (5) removing Python, once everything gives the same results. Until then Python is the proof. About 360 lines exist twice, about 5,800 lines of Python with tests would have to move. Not CuPy, which Dani had in 2020 (`--cuda`): only for NVIDIA, no help for the player, and still two truths.
* **Entropy as a measure of worlds** (Dani, 2026-12-30). Dani's search of 2020 already had a relative of it: `src/metrics/compressibility.py`, how well zlib packs a world. The new search has nothing like it. High entropy alone is only noise and low entropy only emptiness, so the interesting worlds should lie between, and how it changes over time may tell more than one number. Not measured; Dani's ratings could tell whether it helps.

### Measured: how fast would the search be in TypeScript? (2026-12-31)

An experiment outside of the player, not decided what follows from it. 5,088 random rules, drawn as `pls search` does, on the PC (GeForce GTX 1050 Ti). Where Python spends its time, in 206 seconds of four processes:

| Step | Rules | Share of the time |
|---|---|---|
| room at size 128 | 1,819 | 31 % |
| story at size 256 | 328 | 29 % |
| recognizing species | 20 | 34 % |
| picture | 15 | 6 % |

The first two only calculate ticks. All rules of the first step, and the 328 of the second:

| | Size 128, per rule | Size 256 | Same verdicts as Python |
|---|---|---|---|
| Python, each of four processes | 35 ms | 180 ms per rule, up to tick 5,000 | |
| TypeScript on the CPU, one process alone | 10 ms | 80 ms per rule, up to tick 5,000 | all |
| TypeScript on the GPU, many worlds in one texture | 0.44 ms | 2.8 ms per 1,000 ticks | all 1,792 at size 128 |

* **On the GPU, one bit per cell** (WebGL 2, 32 cells in a number): 17 to 24 billion cells per second. All worlds of a batch run to the end there, Python stops early, so the real advantage per tick is even larger.
* **The whole search would only become about 2.4 times faster** (calculated), as long as species and pictures stay as they are: they need 40 % of the time.
* **Not measured:** noticing on the GPU when a world repeats, species in TypeScript, phones.
* **For the dice** that is plenty: one rule in about 250 was a find, and the GPU sorts out most of the others in a fraction of a second.

### Measured: has Sisyphus relatives? (2026-12-31)

In `sisyphus` (hall of fame) somebody runs around the world and pushes the same stone two cells further each time. So in a world of size n a round takes n + 2 ticks, and after n / 2 rounds the stone is back where it was: the world repeats every (n + 2) * n / 2 ticks. That is right for all sizes from 32 to 512; for 512 it was calculated first (131,584) and then measured.

**If things only walk on lanes where they do not meet, the period doubles with the size. If two of them meet in each round and one is moved, it becomes four times as long.** So Claude looked for that in all 28,413 finds, at sizes 64 and 128 (4 minutes on 4 cores, up to tick 6,000 and 24,000):

| Finds | How many |
|---|---|
| period below 8 rounds at size 64 | 22,147 |
| no repeat at one of the two sizes until we gave up | 2,630 |
| long period, becomes about four times as long (3 to 5) | 1,799 |
| of these with something that rests for half a round, is moved, and rests again | 30 |
| of these a stone that moves by one cell in each round, as in `sisyphus` | 8 |

* **Claude's first guess was wrong:** nearly all of the 1,799 are no relatives. In the four Claude looked at, the end is one row of cells that walks through the world and draws Sierpinski triangles; such patterns have long periods by themselves. The most common one is (n - 2) * n / 2, 1,464 times.
* **The eight, all with the inv bang.** Their period at size 256 is what the number of steps says, each time:

| World | What | Ticks per round | Period at size 256 |
|---|---|---|---|
| `find-04198` | one stone, a lone runner beside a field of crumbs | n + 1 | 65,792 |
| `find-04929` | two stones in the same column, nearly nothing else in the world | n + 1 | 65,792 |
| `find-10276` | one stone, pushed by a whole row that sweeps through the world | n + 1 | 65,792 |
| `find-03227` | one stone, pushed by a slanted row | n + 1 | 65,792 |
| `find-09549` | one stone, comes towards the runner | n - 1 | 65,280 |
| `find-03377` | one stone that also hops left and right in turn | n - 1 | 65,280 |
| `find-09973` | two stones in different columns | n - 1 | 65,280 |
| `find-07779` | a stone of two cells | n + 2 | 66,048 |

* The other 22 have stones, too, but move them in other ways; not looked at.
* **Why it matters:** two things meet again and again, and both survive it. That is level 3 of our goal, "meeting others changes what it does, instead of only destroying it", and it can be recognized without looking. But it is the smallest story there is, always the same: good to find encounters, not to find good worlds.
* An idea: count in running worlds how often something that rests is moved and survives. Not tried.

`finds/` is not in Git, so here are the rules:

```
find-04198  2w84g0w209E0066044xy604i4w45G0g4dA02q4o8D0wA4201424A2022mx17y21g5n2wo4A8w042WwM4ya0202
find-04929  2010hg03020EaM1ew2058000c00e4w0wU850g0Ago9902E4cM9Gy00yxm00412Ay0EUghJ844l8E084600y002
find-10276  0e101000208202i0M00008w404a08008bg0020800080gM202000200000808000302008g0808200002g0002
find-03227  a890Fo494a0802g01g102880w00088cg80aM0y00U461ga010g002049w8029602004M2E80M820k1l80i8m12
find-09549  2O010yN0212101w0gg404002810G2x1w560Myw82E000wg000g404w02AFw4G11x142wwA8yy0g22390010932
find-03377  8cap2810g80600g0Fc000w5011w0141008w004hg0I20sA00a010004000a005084oc1020w0gw1800l591xg2
find-09973  2w1512x000210P1g11b1Dw07MAA1H1cBkg4gwA8gM101031zN151rcwB844811w540gMwwg0ol0002284w1083
find-07779  480g0E4y200000004g0w8o000008gewcB00g000004060204ig300000g10021008140wc0o0s0w2020008002
```

### Looked at: a frozen world with three bridges (2026-12-31)

Dani marked it while rolling the dice: his friend Sierpinski, but stationary and with a limited area, and "funny connecting pieces in the middle". At size 512, start `invbang`:

```
81222ae0d0ygg0E013800g80w1gy8E1g284IM8ix80y1w0g000gb8g18BGkkwg6k8o0eM281wAgh50ak1kg8g2
```

The big bang draws a large triangle until it meets itself across the edge. Then nearly everything freezes: from tick 1000 to 4000 only 394 of the 262,144 cells ever change, all of them in three bridges, each two rows high, between the left and the right half.

**On the bridges runs rule 90**: a cell lives if exactly one of its two neighbors in the row lived. That is the rule that draws Sierpinski's triangle, one row per tick. So the triangle is there twice: frozen in space, and in the bridges in time.

| Bridge | Cells | Period | How we know |
|---|---|---|---|
| upper | 84 | 510 | measured, and calculated from rule 90 |
| middle | 52 | 134,217,726 | calculated: 2 · (2^26 − 1). Measured: no repeat in 294,507 ticks |
| lower | about 60 | 120 | measured, from tick 2489 on. Looks like rule 90, but its ends behave differently, not checked |

Together the world repeats after 45,634,026,840 ticks, about 29 years at 50 TPS. The shortest bridge has by far the longest period: what counts is not the length but the number theory of cells + 1 (85 and 53).

**What it teaches:** a very long period does not mean a rich world. This one never surprises anybody after tick 2500, although its period is longer than any other we have measured or calculated.

Dani, the day after: on the donut it looked as if the triangle had stopped although there was room. On the square one sees that its left and right corners touch.

### Measured: still food, and movement in many directions (2027-01-01)

Dani rolled two worlds that look alike, dots spread evenly and clouds moving between them, and asked whether we can recognize such conditions:

```
look 15  2i2k8xCAZ1E1ABx5x5IkE0oob817kGB5yEwN4E058o0h8WEOwkwo25B09NcwAohFq3sWti04yIxx64mxyk4K32
phone    226pig12i44Ut4305h2L9qge4dmn2id68cpI2kkw8V0519v64rUx0GRil1Gm2ll9ksac1o8MAEgMw0Jt40RIk2
```

**They are not related, but they share 9 entries.** The rules differ in 226 of 512 entries, as many as two unrelated ones (about 227 expected). Their fingerprints are 0.09 apart, 0.45 is the median to 120 random finds. In both **a lone cell rests**: it survives, and gives birth to nothing. So every crumb stays where it is until something comes by: food. Only 571 of 28,413 finds (2 %) have this. It can be read from the rule, without simulating.

**Movement in many directions** is harder. First try: how do the moving cells shift within 12 ticks, in patches of 64x64? Fooled by stripes and blinkers, they took most of the first places. Second try, better: food in at least 85 % of the patches of 32x32, and only moving cells that do not repeat within 24 ticks. 70 of 277 finds pass (out of 446 looked at, those that still had food and movement at tick 1200). Among the first nine are still about three with mostly straight stripes.

Best to look at, for Claude, from still pictures: `find-07205`, `find-02940`, `find-09712`, `find-08521`. Dani:

| World | Dani |
|---|---|
| `find-07205` | 4 of 5, now [popcorn](hall-of-fame.md#popcorn). "Interaction!" Fallers start in regions without food; when they meet food, clouds arise |
| `find-02940` | everything falls, not so exciting |
| `find-09712` | clouds to the right and slightly up, not exciting |

**The interaction is real.** One faller (3 cells, one row down every 2 ticks) and one crumb in an empty world. Alone, the faller falls unchanged for 400 ticks. The result depends on where the crumb lies, and hardly on how far away:

| Column of the crumb, 0 is the left end of the faller | After 60 ticks | After 400 ticks |
|---|---|---|
| -3, 3 | 2 cells, resting | the same |
| -2, 2 | 9 to 16 cells | 14 cells, something goes on moving |
| -1 | 9 or 10 cells | 4 cells |
| 0 | 2 cells, resting | the same |
| 1 | 9 or 11 cells | 61 cells in an area of 35 x 229: it goes on |
| 4, 5 | the faller and the crumb, untouched | the same |

So what counted for Dani was that things meet and something comes of it. His hope, though: something like `popcorn` without a main direction (see the next section). That can be tested for every world with food: put each of its movers in front of a crumb.

A cloud counts as moving up, too, if it only grows upwards: the directions are an estimate.

**Building the food in:** setting the 9 entries while rolling gives room in 209 of 745 rules, instead of 58 of 1,018. But only one of the 209 had food everywhere and movement at tick 1500. So it makes still worlds more likely, not livelier ones; the test for movement is still needed.

Scripts in `scratchpad/`, not in Git: `food.py`, `food2.py`. Nothing built yet.

### Measured: wandering in all directions, and popping (2027-01-01)

Dani's hope: a world like `popcorn`, in which no direction dominates, so that things wander everywhere and meet. He also saw small things in `popcorn` that go left and right. He is right: of 296 sightings of movers in 37 moments, one went left and one right, all others down.

**In the finds:** all 552 worlds with food and without bands, at 6 moments up to tick 3000. Counted: small things that move when they are alone, by direction; and the popcorn test, the six most common movers against a crumb (it "pops" if at least 25 cells are there later).

| | Worlds |
|---|---|
| something moves | 489 |
| something pops | 246 |
| no direction has more than 60 % | 17 |
| both | 16 |
| four directions or more | 0 |

`dandelion`, Dani's "Wow!" of the first night, came out fourth, and four of its children are among the first seven. The measure knew nothing of his opinion. The best: `find-10389`, 4 flips from `dandelion`: 59 up, 38 right, 25 left. Looked at only in still pictures, not judged by Dani.

**Forcing it:** if a rule treats the four quarter turns alike, whatever falls down can also go left, right and up. 140 free choices instead of 512, food built in, and a few entries flipped so that the world does not become a kaleidoscope.

| Flipped entries | Rolled | Room | Something moves | Four directions | Pops |
|---|---|---|---|---|---|
| 4 | 1,269 | 242 | 3 | 1 | 0 |
| 12 | 1,137 | 248 | 2 | 0 | 0 |

The one with four directions: 40 right, 37 left, 48 up, 38 down. Not repeated up to tick 12,000 at size 256:

```
2114100Xxg0Ms644Nw80g20jcw0LXHV3pwExEMqH02d5EgQg0IhwaB01w4048C101MM68iwb8EekE10202s1e2
```

Now [homecoming](hall-of-fame.md#homecoming) in the hall of fame. Dani: the big bang leaves food only in the middle, the world stays empty until things fly back there, and then they multiply, and the food, too. Measured at size 512: 12 resting cells in the middle, untouched until about tick 500.

So it is possible, but rare: most of these worlds only rest. One hit is no statistics. Scripts in `scratchpad/`: `movers.py`, `movers_all.py`, `turned.py`.

### Bred: children of `homecoming` that also pop (2027-01-01)

`homecoming` wanders in all directions, but nothing comes of a wanderer that meets a crumb. So we bred it for both: 9 minutes, 4 processes, 1,446 children. A throwaway script, `pls breed` is unchanged.

* **Changes:** mostly whole groups of entries that belong together by quarter turns, which keeps the four directions alike; sometimes single entries; sometimes groups taken from `popcorn`.
* **Score:** how evenly the movers go in all directions, times how often a cloud comes of a meeting.

**The first score was cheated.** It asked for at least 25 cells after the meeting. After 25 seconds nearly all of the best had exactly 32: a few things flying apart, no cloud. Now there have to be at least 20 cells 90 ticks after the meeting, and at least 10 different numbers of cells in the last 40 ticks. Things that fly or blink give few different numbers, a cloud many. Lesson: try a score for half a minute and look at what wins, before a long run.

| World | Meetings with a cloud | Largest cloud, cells | Movers up, right, down, left |
|---|---|---|---|
| `popcorn` | 6 of 19 | 55 | nearly all down |
| `dandelion` | 1 of 28 | 48 | no down |
| `homecoming` | 0 of 32 | | 49, 30, 44, 37 |
| `home-1416` | 6 of 30 | 505 | 18, 23, 22, 28 |
| `home-1355` | 6 of 29 | 451 | 19, 22, 13, 14 |
| `home-1406` | 5 of 30 | 290 | 23, 17, 19, 17 |
| `home-1389` | 4 of 28 | 338 | 19, 23, 19, 25 |

The first child with a cloud was number 599. In the end 161 of the 523 that got as far as the test had one, and all 161 move in four directions. At size 512 all four are still lively at tick 6,000: from 700 to 6,000 the moving cells went from 3,657 to 2,377 in `home-1355`, and did not get fewer in the others. The food stays about the same, while in `popcorn` it grows until all is still. From still pictures, `home-1355` is the calmest and easiest to follow, `home-1416` the wildest. Not judged by Dani yet. All four are close relatives.

```
home-1355  211kb20b109Q8CigNa302083E00brb8n915wE02D5o4585O3w84x643020k08wh4h2Uj280r7w41I040qg4443
home-1416  211kb20b909QECqgNa302083E0wbrb8nF15wE02D5o458BO3w8Ax643028k88wh4h2Ur280r7w41I040qg4443
home-1406  211Qb20b109Q8COgNa202083E00brban915yE02D5o4585O3w86x643220Q08wp4N2Uj280r6y41I048qh4443
home-1389  231k920b109Q8CigPa302083E00bra8m914wE02S5o4585O3w84w643020k08wh4j2Uj280q7M41I040qg4443
```

Scripts in `scratchpad/`: `homecoming_breed.py`, `pop.py`.

Dani on 1355 and 1416: very nice with the four directions, but the two are rather alike. He likes 1355 better, it is not so "overpopulated". He noticed that the big bang is even in both, unlike in `homecoming`, but that is no criterion: how a big bang works is not for us to say.

### More than four directions? (2027-01-01)

Dani's dream: diagonals, too, or even "360°". Measured with the small things that move when they are alone:

| Worlds | With movers | Directions, of 8 | With a diagonal |
|---|---|---|---|
| finds with food | 489 | at most 3 | 15 |
| children of `homecoming` | 509 | 4 in 507 of them | 0 |

In `homecoming` and the 25 children looked at more closely, everything moves exactly along the axes, and always at 1 cell per tick.

Ideas, not built yet:

* **Eight directions:** a quarter turn maps the grid onto itself, an eighth does not. So diagonals never come for free, they need a second species. In a turned rule one diagonal species should give all four diagonals.
* **Any slope:** a creature that moves 2 to the right and 1 up per period goes at 27°. With turns and mirror images alike, one such species should give eight directions. Every single species still has a fixed angle.
* **Zigzag** (Dani's name; "360°" stays reserved for the real thing): a creature that turns when it meets a crumb zigzags, and seen from afar it can get anywhere, like a bacterium (E. coli swims straight, tumbles, swims on).

First test of the turning, one mover against one crumb, 205 of 583 worlds in the time given: in 167 of them at least one meeting leaves exactly one mover with another direction. It is rare in `homecoming` (2 of 48 meetings) and 1355 (1 of 44), and does not occur in 1416 (0 of 45) or `popcorn` (0 of 19). Most often in `find-06190` (14 of 33) and `find-09738` (12 of 36). Not looked at yet, and not tested whether the creature turns again at the next crumb.

### Bred: zigzag (2027-01-01)

Goal: all four directions, and things that turn at crumbs, several times if possible. The measure: each kind of mover meets a crumb in every possible way, what comes out meets the next one, and so on; this gives the expected number of turns in a life. Founders were `homecoming` and its four children, entries also came from five finds that turn a lot. 8 minutes, 4 processes, 2,032 children, 596 of them fully measured.

It rose from 0.04 (1355) to 0.33 turns per life and stayed there. `find-06190` has 1.62, but in its real world none of the 8 things followed turned.

Counted in the real world, too (size 256, ticks 1500 to 1740, things of at most 40 cells, legs of at least 10 ticks): how many things turn at least once? This also counts turns after meeting something else than a crumb. Moving cells are at size 512.

| World | Turning | Turns, at most | Moving at 700 / 2000 / 6000 |
|---|---|---|---|
| 1355, the parent | 5 % | 1 | 3657 / 3179 / 2377 |
| `zig-1355`, best measure (not the parent!) | 13 % | 2 | 4306 / 8251 / 8029 |
| `zig-1395` | 20 % | 3 | 4412 / 3913 / 2159 |
| `zig-1317` | 18 % | 2 | 3745 / 3943 / 3697 |
| `zig-221` | 18 % | 2 | 880 / 1434 / 1834 |
| `zig-1341` | 16 % | 4 | 5466 / 4009 / 3357 |

* **The winners of the measure are overpopulated**, the calmer children turn more often in the real world. Differences of a few percent may be chance.
* **The price:** in the best ones no meeting with a crumb ends in a cloud any more, so popcorn is lost there. Clouds still come from other meetings.
* A turn is still the exception: four of five things never turn while they are followed.

```
zig-221   211A100Vxg0Ms6A4Nw80g20hcE0J-HV3pwwxEMqz4195EgQg0Ihw2B01M4w48B10FOM68iwb0EdkE10102s1e2
zig-1317  2114100Xxg0gs64khz8M830jcE8LZHP7pwIzwMqL0285Egk00InweA03w40Q0Chg1OgmXrE3cwe4I0Mqgbcgv2
zig-1341  2114100Xxg0Ms64mNz8gE30jcG8LZHP7pwIzwMqL0285EhQ00InweA03w44k2Chk1OMmrrG3cwe4I0kqgbcmv2
zig-1395  2114100Xxg0Ms64kNx8M830jcE8LZHP7pwIzwMqL0285EgQ00InweA03w40Q0Chg1OMmVrE3cwe4I0Mqgbcgv2
```

Dani: both very lively, `zig-221` is better. With the colors "Kinds" the zigzag can hardly be seen, because a thing gets a new color when it turns; with "Story" and following a single thing he could trace several turns. Towards the end `zig-221` becomes calm. It repeats from tick 26,997 with period 10: 44 cells still move, 1,986 rest. Among them is a small "crystal" of 7 cells, each two cells from the next, 2,689 ticks old when Dani found it (tick 27,002, at 117, -110).

### Idea of Dani: life should be rare at first (2027-01-01)

Life should emerge slowly, instead of being there since the big bang and then dying out. It would also make the history of a world easier to follow.

Measure: the share of the blocks of 16 x 16 cells in which something moves, at size 512. The big bang itself has to be left out: with inv bang the world starts full and needs about 500 ticks to clear, in every world. So "the beginning" is tick 700.

| World | 700 | 2000 | 7000 | 19000 | 26900 | Story |
|---|---|---|---|---|---|---|
| `homecoming` | 16 % | 67 % | 69 % | 66 % | 58 % | spreads, then full |
| `zig-221` | 14 % | 26 % | 31 % | 21 % | 1 % | spreads slowly, dies out |
| 1355 | 46 % | 39 % | 36 % | 25 % | 47 % | there from the beginning |
| `popcorn` | 35 % | 18 % | 1 % | 0 % | 0 % | dies out |
| `smokers` | 69 % | 72 % | 52 % | 65 % | 69 % | always full |

`smokers` and `popcorn`, the two with 4 points, do not do it. So it is a wish for clarity, not a condition for a good world.

Of 736 children of both breedings, the median has 54 % at tick 700. The 36 rarest (2 to 11 %) up to tick 8000: most fill up to 60 to 90 %, few spread and leave room. The most promising:

| World | 700 | 1500 | 3000 | 5000 | 8000 |
|---|---|---|---|---|---|
| `zig-466` | 2 % | 26 % | 21 % | 37 % | 33 % |
| `zig-259` | 8 % | 18 % | 40 % | 30 % | 44 % |
| `home-12` | 10 % | 17 % | 19 % | 21 % | 2 % |

```
zig-466  211A920Vxg0Ms6A4NE00i28hcE0J-HVjpwE18MiH4g95EgQg0Ih0aB01MAA4E414xMM60qwrEwck81402is5e2
zig-259  211A100Vxg0Ms6I4NM80g20hcU0Z-HV3pwExEMqX4095EgQg0IhwaB01Mcwc8A10xOMe8iMb8UckE10002s1e2
home-12  2114100Xxg0gs644hw80g20jcw0L-HV3pwExEMqHw2d5Egkg0IhwGB0xw4048C101Mg68iwb8EekEx0202s1e2
```

**Dani on `zig-466`: 4 points**, very exciting, above all the beginning, like a double `homecoming`. He also saw crystals again, and lines of dots towards the end. Checked with trails at size 512: the things meet in the middle around tick 500 and leave crumbs there, only about 100 cells still move, they go once around the world, come back to the middle around tick 1000, hit what they left behind, and from about tick 1150 life spreads. Now [reunion](hall-of-fame.md#reunion).

### Towards a 5: less zigzag, more 360° (2027-01-01)

Dani's wish for the next step. Zigzag still follows the axes, so things are needed that go at an odd angle by themselves. How rare are they? Random finds, size 128, tick 600, things of 2 to 40 cells, alone: of 1,766 finds 1,377 have something that moves, 1,338 along an axis, 59 diagonally, **3 at another angle** (0.2 %):

| World | Cells per period | Angle to the axis | Seen |
|---|---|---|---|
| `find-17018` | 1 and 2 in 5 ticks | 27° | 30 |
| `find-12206` | 2 and 3 in 8 ticks | 34° | 15 |
| `find-19103` | 2 and 1 in 3 ticks | 27° | 8 |

All three are slower than 1 cell per tick. Then the whole album, 28,413 finds: 107 have things at odd angles.

**None of them can be turned.** A thing uses only some entries of its rule. If two of them that are quarter turns of each other say different things, it cannot live in a rule that treats all quarter turns alike. That can be tested exactly (`scratchpad/portable.py`): of 472 shapes at odd angles all have at least 3 such conflicts. So these, too, live from the "wind" of their rule.

**Searched directly instead:** random rules with food and all quarter turns alike, 64 small random patterns in each, 12 ticks. About 82,000 rules in 8 minutes gave 13 with a mover at an odd angle, 1 in 6,000. What such a mover needs (26 to 99 of the 140 groups of entries) can be built into any other turned rule, and there it goes in four directions for sure; checked for all 13 in `reunion`. The world around it is another matter: in `reunion` all of them made it full or still.

**Bred:** the 13 movers, built into all 1,100 measured relatives of `reunion`, children never touch what the mover needs. Score: how many angles and how evenly, share of odd angles, life that is rare at first and goes on. 8 minutes, 4 processes, 5,520 children, 1,142 with things that move. The best four, all with the same mover of 4 cells (1 and 2 cells in 8 ticks):

| World | Angles at tick 2000, size 512 | 700 | 2000 | 4000 | 7000 | 12000 |
|---|---|---|---|---|---|---|
| `odd-2-2818` | 8 | 3 % | 7 % | 15 % | 32 % | 83 % |
| `odd-2-5466` | 8 | 2 % | 8 % | 23 % | 48 % | 73 % |
| `odd-2-2634` | 6 | 2 % | 14 % | 17 % | 45 % | 81 % |
| `odd-2-2607` | 7 | 6 % | 11 % | 19 % | 37 % | 85 % |

(The percentages are the blocks with life, as above.) The eight angles are 0, 90, 270 and 63, 153, 207, 243, 333 degrees; nothing goes exactly to the left. In the pictures small things swim through empty space, slowly and in all directions, and colonies grow from the edge of the world, with crumbs around them. Life starts rare and spreads slowly, but it does not stop: in the end the world is nearly full. That is the next thing to improve.

```
odd-2-2818  aH0FL8yGwg0ChaxlzIIU0Edq2Fy2wXwDoMGMwyuHwydEGkw81MkyGF8ww3GM1CiqzywjYsxxoAG4IFXqgwaoo2
odd-2-5466  aH0FL8yGwg0ChaxlzIIU0Edq2Fy2wXwDoMGAwyuHwydEGkw81MkyGF8ww2HM1CjqzywjYsxxsAG4IFWqgwaoo2
```

**Dani on `odd-2-2818`: 4.1 points, the best so far.** Now [voyagers](hall-of-fame.md#voyagers). He likes the plain big bang, life that spreads from the edge, ships in all directions, things that stay, and explosions when things meet (ticks 3614 and 3700 around -170, -174; there 10 cells become 44 within 75 ticks and fall back to 19).

**What is missing for a 5** (Dani): it reminds him of space, because the middle is so empty and ships cross it purposefully. In a drop of water under a microscope he imagines very many crumbs of food, and things that *crawl around* between them instead of only gliding. So for the next search: food everywhere, not only near the colonies, and movement that is slow and winding.

### Measured: does anything crawl between crumbs? (2027-01-01)

**The guess was:** a thing alone can only glide, because it repeats itself. So winding ways need something to bump into, and in a field of crumbs our movers might crawl by themselves. Tested with one mover in a field of lone cells at random places (128x128, one crumb per 12x12 cells), followed for up to 800 ticks.

| World | Life in ticks | Turns in a life | Speed in cells per tick |
|---|---|---|---|
| voyagers | 94 | 0.3 | 0.30 |
| reunion | 82 | 1.2 | 0.93 |
| popcorn | 116 | 2.2 | 0.38 |
| homecoming | 76 | 0.8 | 0.94 |

(6 walks for each of 4 kinds of movers, so small differences mean nothing.)

**The guess was wrong as it stands: they do not crawl, they die.** Most are gone, or stuck, after the first crumbs. So a crawler has to *survive* crumbs, and that is rare. Of 880 stored worlds with food (all finds, and a sample of the children), 777 have movers; the median is 0.3 turns in a life of 90 ticks, and only 5 worlds have 3 or more. Pictures of the paths showed what these are:

| World | Turns | What it is |
|---|---|---|
| `odd-2-4034`, a relative of `voyagers` | 4.2 | a real one: a single thing that bounces off crumbs and goes on, slowly (0.23 cells per tick). But its world has little food: 152 lone cells at size 512 and tick 5,000 |
| `find-02412` | 4.2 | no crawler: what falls breaks up into a swarm that spreads while falling, and the tracker jumps between its parts. But its world has food everywhere, about 2,000 lone cells. Movement fades: 34 % of the blocks at tick 700, 4 % at 3,000 |
| `find-10000`, `find-00789` | 8.0, 6.5 | wobble on a straight way |
| `find-07231` | 3.9 | goes back and forth on a line |

**So both halves exist, but not in the same world:** things that bounce, and food everywhere. Next idea: breed from `odd-2-4034`, and keep what bounces longer *and* leaves more food. The number of turns alone is not enough as a measure, it has to ignore wobbling and the swarm.

```
odd-2-4034  aH0FL8yGwg2ChaxlzIIU0Edq2Fy2wXwDoMGMwyuHwydEGkw81MkyGF8wA3GM1CiqzywjYsxx8Aa4IFXqgwaoo2
```

Scripts in `scratchpad/`, not in Git: `crawl.py`, `crawl_all.py`, `crawl_paths.py`.

### Bred: things that survive crumb after crumb (2027-01-01)

**Billiard:** a mover meets a crumb in every possible way, each in its own tile of one grid. That takes 0.1 seconds per rule. Children only change entries that are needed *during* such meetings, never those of the mover itself, so most changes hit the right spot. A world is only looked at as a whole if the billiard got no worse. Founders were 410 children of the turned food worlds of this day, about 20,000 children in 45 minutes.

Three measures, each better than the one before:

| Measure | What went wrong |
|---|---|
| survives the first crumb | rose from 56 to 81 %, but in a field of crumbs things lived no longer: often something else came out of the meeting, which died at the next crumb. Also, the tracker of `crawl.py` follows the largest piece, even if only a small one lives on |
| survives a chain of crumbs: what comes out has to go on, too | better, used to sort out quickly |
| **descendants:** one mover in a field of crumbs, are there still movers after 400 and 800 ticks? Not too many, and the crumbs still there | the most honest one, decides in the end |

Checked with 40 new fields of crumbs (128x128, one crumb per 12x12) that were not used for breeding, for `voyagers` and `reunion` with their most common mover. Share of the fields in which something still moves:

| World | Tick 100 | 200 | 400 | 800 |
|---|---|---|---|---|
| voyagers | 38 % | 12 % | 2 % | 0 % |
| reunion | 22 % | 8 % | 5 % | 2 % |
| `odd-2-3584`, the founder | 38 % | 25 % | 12 % | 12 % |
| `chain-1-6250` | 52 % | 38 % | 35 % | 35 % |
| `chain-1-5197` | 48 % | 42 % | 35 % | 30 % |
| `chain-1-6020` | 52 % | 42 % | 42 % | 38 % |

On the fields used for breeding it was 50 to 62 % at the end, so part of the gain was luck with these fields; three times the founder is what remains. (40 fields: differences of less than about 15 points may be chance.)

**As whole worlds**, at size 512, share of the blocks of 16x16 with movement:

| World | Tick 700 | 2,000 | 4,000 | 7,000 | 12,000 |
|---|---|---|---|---|---|
| `chain-1-6250`, scene `drifters` | 10 % | 10 % | 40 % | 55 % | 63 % |
| `chain-1-5197`, scene `crawlers` | 17 % | 27 % | 30 % | 48 % | 44 % |
| `chain-1-6020` | 21 % | 34 % | 67 % | 67 % | 65 % |
| voyagers | 3 % | 15 % | 32 % | 83 % | 83 % |

Food is everywhere now, 1,800 to 2,000 lone or resting things at tick 6,000. Life begins rare, spreads, and no longer fills the world. The movers go at 27, 117, 207 and 297 degrees, so the whole world looks a little tilted. Between them colonies fizz.

**What it is not yet:** between two crumbs a thing still glides straight. The ways are winding only because there are so many crumbs.

**Dani on `crawlers` and `drifters`:** very nice to look at, but similar to each other. In `crawlers` he especially likes the start, how the world "bubbles up". `voyagers` stays more interesting: more variety, above all in the beginning.

**His wish for the next step:** now that there is food and movement in many directions, more species in one world: creatures of different shapes, which even eat and grow.

```
chain-1-6250  216gpy1bi48Bo0i4xpjw60E39g4rjaeyq3oOId0G0E5ipkC308iw8hz2OhlwsA05l2E1x84Krxk4E1B0aA5542
chain-1-5197  216gpy1bi48Bo0i4xpjy60E39g6rjaayq3oOEc0G0H5ipkC30aiw8hz2OhlwoD04l2E1x84Grwn4G1B3aA4542
chain-1-6020  216gpy1bi48Bo0i4xpjw60E39g4rjaeyq3oOIc0a0E5ipkC308iw8hz2OgkwsA14l2E1x84Kr0k4E1A0aA4542
chain-1-5684  2114110Nxi0Mo62MNx8F920h8E9FXbT7p0IDyMqL0285EgO809nAeAa7600y0yhg1POiFqE3cwe0J8wqhacgu2
```

Scripts in `scratchpad/`, not in Git: `billiard.py` (first measure), `billiard_chain.py`, `lineage.py`, `chain_check.py`.

### Measured: what eats and grows? (2027-01-02)

Until now we knew one creature that eats, the riser in `smokers`. To find others, the billiard has a new question: when a mover meets food, is the food gone, and does a single, **larger** thing go on? What comes out meets food again, so we see how many meals in a row make it larger. Food is a lone cell if it rests, otherwise the most common small resting thing of the world: in `smokers` a blinking pair. Checked first with the riser in `smokers`: 5, 8, 11 cells, as found before with separate code.

5,925 rules: our turned families, and a sample of random finds without bands.

| | With food and movers | One meal | Two or more in a row |
|---|---|---|---|
| random finds | 840 | 169 | **508**, up to 10 |
| children of `homecoming`, `voyagers` and others | 3,360 | 916 | 7, at most 2 |

* **Eating is not rare at all.** More than half of the random finds with food have something that grows meal after meal. We had never asked.
* **Eating makes variety**, as hoped: after each meal it is another kind, with another shape. In the 20 best of these worlds 5 to 55 kinds live at once (effective number), in `voyagers` relatives about 5.
* **But nearly all of them go in one direction.** In 16 of the 20 best worlds practically everything goes the same way. The families with many directions eat little. So far it is one or the other.

**Bred for all at once** (food, kinds, directions, growing), 40 minutes, 4,474 children stored, from eight founders. Two parents were the best: `find-14578`, the best child has three directions, 200 crumbs and 15 kinds at size 256 and tick 2,500 (the parent: 84 crumbs, 8 kinds), and `find-10556`, whose children begin quietly. The relatives of `voyagers` hardly improved: they still eat at most twice.

**Does it happen in the whole world, too?** In six moments, for up to 70 movers each: does it grow within 40 ticks, and does it stay the same if we take away one crumb?

| World | Grow only because of a crumb |
|---|---|
| `find-01377`, one direction | 35 of 420 |
| `smokers` | 30 of 414 |
| `eat-2-3418`, child of `find-14578` | 24 of 391 |
| `find-14578` | 19 of 420 |
| `eat-2-5715`, child of `find-14578` | 16 of 403 |
| `eat-2-4328` | 8 of 420 |
| `eat-2-5873`, child of `find-10556` | 4 of 252 |
| `eat-2-2447`, relative of `voyagers` | 0 of 99 |

The children have more food and more kinds than their parent, but do not clearly eat more often.

Scene `caterpillar`, in `eat-2-3418`: a thing eats a row of crumbs one after the other and grows from 9 to 14 cells. Without the row it has 6 to 7.

**A mistake on the way:** the first version of this check took away the wrong cells, because `find_patterns` counts from the middle of the world and the script from the corner. It was noticed because a thing that visibly ate did not show up in the numbers.

**What it is not yet:** the directions are left, right and down, no odd angles. Things do not starve, and whether a large thing divides after eating has not been looked at.

**Dani on the three worlds below:** very similar to each other, and more industrial than organic, probably because everything moves at right angles and looks busy; nothing is rare. He would not have noticed the eating by just watching (tried as a square, with "Story" and "Kinds"). The caterpillar he likes, but saw it only after the film had run twice.

**His idea for the next step:** many directions and **rarity**, so that a single interaction stands out when it happens. Agreed with Claude:

* **Rare are the living things**, those that move and interact. Food may lie around in any number: with the colors "Kinds" it is gray and stays in the background.
* **Variety over time, not at once:** a single creature that eats and becomes another one, rather than many species side by side.
* **Not everything in one world.** Odd angles, rarity, eating, growing and a lasting balance pull against each other. Different worlds may each show one of them at its best.

```
eat-2-3418  8P65MGq6HkGGA02wB45A2z310PAwC05g2z0rgioVsx314Ci96hEw1iM30OsIla760U0eo27F8N03ANa0KCoED2
eat-2-5715  8P65MGq6HkGGA02wB45S2z310PAwC0lk2z0rgioVsx314Ci96hEw1iM7xOsIla760U0eo2798N034Na0aA9ED2
eat-2-5873  218A4086PFw5001jh4e01UAxwxNM3M908xkR2wIq1kCxAl1e1i5xc4h88W1V.01M2x1k8E05sc8Ewwyg0Xwjg3
```

Also noted: `find-28338` and `find-21247`, rods and wedges of many sizes that move at odd angles, too, but little food.

Scripts in `scratchpad/`, not in Git: `eaters.py`, `eater_worlds.py`, `eater_breed.py`, `real_meals.py`, `caterpillar.py`.

### Bred: calm worlds with many directions (2027-01-02)

Rewarded at ticks 1,500, 4,000 and 9,000 of a world of size 512: something moves in few places (up to 12 % of the blocks of 16x16 cells), at least 8 movers, many directions, and events: a quiet place becomes loud and quiet again within 400 ticks. Food and eating were not rewarded. 40 minutes, 3,441 children of 150 founders, most of them relatives of `voyagers`. Only 20 of the founders passed at all, 580 worlds with the children.

Blocks in which something moves, the best ones of different families and `voyagers`:

| World | 1,500 | 4,000 | 9,000 | 15,000 | 22,000 | 30,000 |
|---|---|---|---|---|---|---|
| voyagers | 6 % | 20 % | 57 % | 91 % | 88 % | 91 % |
| `calm-2-747` | 4 % | 6 % | 7 % | 19 % | 35 % | 63 % |
| `calm-2-3326` | 8 % | 7 % | 8 % | 19 % | 33 % | 56 % |
| `calm-2-1768` | 2 % | 6 % | 12 % | 23 % | 50 % | 64 % |
| `calm-2-2496` | 6 % | 11 % | 14 % | 17 % | 28 % | 45 % |

* **The calm lasts longer, but not forever.** They reach at tick 15,000 what `voyagers` has at 4,000. Then all seven we followed fill up, too. We only bred up to tick 9,000, and that is what we got.
* **Why they fill up** (a guess): the colonies, restless clouds, grow a little faster than they die, so the end is only delayed. A lasting balance needs colonies that die out by themselves, while new ones start now and then.
* They still have 5 to 7 directions, and crumbs everywhere. They hardly eat: one meal at most, like `voyagers`.

```
calm-2-747   aH0FL8GGEg0ChawlHIIo0Edi2xy2wXwDoUGNwyuHwydEakx89MkyGF9wx3Gg1CiqzGwjssxxoAG4IFrqgwaoo2
calm-2-3326  aH0FL8yGwg0ChawlzIIW0Edq2Fw2wXwDoMGAMwuHwydEGkx81OkSGF9AB2HM1SrozywjYsxxoCG4.FWigw8oo2
calm-2-1768  aH0FL8yGwg2ChaxtzcIY0Edq29yywXwLoMGEMwuHUydEGkwc1MsWWFcUEjGMhSkozywjYs1x8CE4QZXugw8oo2
```

Dani has not seen them yet. Scripts in `scratchpad/`, not in Git: `calm_breed.py`, `calm_look.py`.
