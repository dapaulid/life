# Eggs

Worlds that start from up to 3 x 3 living cells in an empty world, 2026-12-29. Trial scripts, not checked by `pls check`; `common.py` has the parts they share.

## What a lone cell tells about a rule

After one tick, a lone cell is the **egg** written into nine entries of the rule: those with exactly one living cell. Its corners decide which creatures are possible at all.

**One corner, say the upper right one.** Take the topmost row of any finite pattern and in it the rightmost cell p. The cell at p + (1, 1) sees p and otherwise only empty cells, so it is born: the top edge moves up by one in every tick. The same argument with the rightmost column and its topmost cell moves the right edge. The other two edges may follow, so a finite creature is possible, but it has to fly diagonally, one cell per tick. All of them have the same velocity: two that are apart never meet.

**Two corners or more.** Then two opposite edges move apart (for neighboring corners left and right, or top and bottom; for opposite corners both). Every pattern grows forever, and there is **no finite creature**, not even a flying one.

**No corner** (32 of 512 eggs): nothing follows from this argument.

A first version of this text said that one corner already excludes every finite creature. That was wrong: it overlooked that a pattern may lose at the bottom what it gains at the top. Corrected by the main session.

Checked with 20,000 random rules, a lone cell watched for 60 ticks and more (`flyers.py`):

| Corners | Rules | Dies | Rests, or moves otherwise | Flies diagonally, 1 cell per tick | Grows | Unclear |
|---|---|---|---|---|---|---|
| 0 | 5279 | 2399 | 1387 | 0 | 1492 | 1 |
| 1 | 2214 | 0 | 0 | 695 | 1511 | 8 |
| 2 to 4 | 12507 | 0 | 0 | 0 | 12507 | 0 |

**So the true big bang gives no world in which creatures meet**, for 480 of the 512 eggs by proof. For the 26 without corners and with at least two cells there is only a search without a hit: 17,600 rules, 700 hatched, 48 different ones with separate things, 28 of them looked at.

## Children of three rules with a good egg

1 to 4 random flips, same egg, 45 children per parent and number of flips. "Good" and "lasting" as measured by `fresh.py` and `breed.py`. None of the parents has a mirror symmetry, so no flips that keep one were tried.

| Parent, egg | Good with 1 / 2 / 3 / 4 flips | Lasting |
|---|---|---|
| `walking-mother`, 35 | 25 / 24 / 15 / 11 | 23 / 21 / 13 / 8 |
| `find-20980`, 250 | 25 / 20 / 16 / 15 | 19 / 15 / 13 / 13 |
| `find-19638`, 236 | 2 / 2 / 5 / 1 | 0 / 1 / 3 / 1 |

Judged by looking, parent hidden among good children (but Claude recognized all three parents, so not really blind): better than the parent were 0 of 10, 0 of 10 and **3 of 9**. The three are C1, C4 and C9 in `results/kids-key.json`. How they go on, living cells:

| Child | World | Tick 1000 | 3000 | 6000 | 10,000 | |
|---|---|---|---|---|---|---|
| C1 | 512 | 736 | 2540 | 9403 | 16041 | gets crowded |
| C4 | 512 | 186 | 1068 | 4040 | 6786 | colonizes |
| C4 | 256 | 31 | 25 | 25 | 25 | burns out |
| **C9** | 512 | 705 | 1241 | 3025 | 6065 | colonizes, keeps room |
| **C9** | 256 | 418 | 846 | 1601 | 1784 | the same, seems to level off |

## Reactions

Two species meet in an empty world at different offsets (`react.py`); what comes out takes part in the next generation, always the 4 most frequent species, 60 meetings per pair. Species standing or flying side by side without touching each other's fate count as separate ones.

| World | New species in generation 1, 2, 3 | Of these also seen in the world |
|---|---|---|
| `creatures` | 46, 80, 124 | 4, 0, 0 |
| `walking-mother` | 20, 34, 64 | 1, 0, 1 |
| `find-20980` | 38, 50, 45 | 12, 7, 8 |
| `find-19638` | 21, 30, 58 | 10, 2, 6 |

The chain does not close within three generations. This is not special to worlds we like: of ten random finds with several velocities (`controls.py`), two generations gave 0 to 60 new species (six of them at most 4), against 51 to 126 for these four. Not shown: that such a chain happens inside a world. The number of new species also grows with the number of meetings.

## Do the limits matter?

Of 300 finds, 53 have a good egg with a memory of 100 ticks, 5 things and at most half of the cells in one. With 50 to 200 ticks, 3 to 10 things and 0.3 to 0.7 it is 44 to 64 (`limits.py`, `results/limits.log`).
