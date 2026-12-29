# C9 under the microscope

This world is now called `smokers` (Dani, 2026-12-29).

The rule `020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72`, a child of `find-19638` (3 flips), 2026-12-29. Trial scripts, not checked by `pls check`. Inv bang at size 256 unless said otherwise.

`family_tree.py` follows every thing with its family (same rules as `tracks.py`), the other scripts read what it stores.

## What lives there

Per moment, mean over ticks 3000 to 6000 (`census.py`). Everything frequent that moves goes up or up and left.

| What | Moves | Per moment | Share of the cells |
|---|---|---|---|
| riser, 2 cells (larger ones: 3 to 41 cells) | 1 cell up per tick | 44 | 5 % |
| crumb, 2 cells (also 3 and 4) | rests, period 2 | 34 | 4 % |
| flyer, 3 to 5 cells | half a cell per tick, up and left | 12 | 3 % |
| irregular bodies, never repeat | | 19 | 65 % |

**Large bodies (80 cells or more)** live about 50 ticks as such. Of 469 born in 3000 ticks, 227 were a large piece of a larger one, 32 swallowed another large one, and 210 grew from something small. Of 480, 258 fused with a larger one, 184 shrank below 40 cells and were swallowed, 26 shrank and died, 12 were still there. Two known species under 40 cells that meet in an empty world give a large body in 3.7 % of the 2218 meetings (`sparks.py`); a riser and a crumb of 2 cells never did (452 meetings), a flyer and a crumb in 10 of 181.

## Balance

Percent of cells alive, mean per 1000 ticks (`population.py`):

| Start, size | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|---|---|---|
| inv bang, 256 | 13.6 | 2.6 | 2.3 | 2.7 | 2.6 | 2.3 | 2.3 | 2.6 | 3.2 |
| egg 236, 256 | 0.6 | 0.7 | 1.1 | 2.2 | 3.3 | 2.9 | 1.9 | 2.6 | 1.5 |
| inv bang, 512 | 22.6 | 2.8 | 3.0 | 2.7 | 2.6 | 2.0 | 1.8 | 2.5 | 2.5 |
| egg 236, 512 | 0.2 | 0.2 | 0.3 | 0.6 | 1.0 | 1.1 | 2.1 | 2.3 | 2.0 |

From above and from below it comes to the same 2 to 3 %. Things that last 12 ticks or more, per 100 ticks:

| World | Split off | Merged | Gone |
|---|---|---|---|
| inv bang, 256, ticks 3000 to 6000 | 179 | 160 | 19 |
| egg 236, 256, 3000 to 6000 | 193 | 173 | 19 |
| inv bang, 512, 4000 to 5500 | 675 | 601 | 77 |

**But it is not forever.** Once by chance no irregular body is left, only crumbs, risers and flyers go around. The inv bang of size 256 ends like that at about tick 17,000. That was bad luck: with a random patch at tick 3000, 1 of 32 copies ended before tick 40,000 (`early_end.py`). Runs from random patches (`lifetime.py`):

| Size | Runs | Ended | Mean life, ticks |
|---|---|---|---|
| 64 | 20 | 20 | 900 |
| 96 | 20 | 20 | 2,300 |
| 128 | 20 | 20 | 6,600 |
| 192 | 12 | 12 | 40,000 |
| 256 | 24 | 3 until tick 200,000 | about 1.5 million, very rough |

## A chain

At tick 5485 a riser of 5 cells eats a crumb and has 8 cells. At 5708 it eats the next and has 11, at about 5738 a third and a fourth almost at once, and shrinks to 6. Around 5820 it is lost in a large body.

![Riding along with the riser](results/riser.png)

Checked inside the world (`three_meals.py`): without the first crumb the riser stays narrow and passes the second and the third, both stay untouched. Without the second crumb it passes the third. Without the riser the first and the second stay; the third is not there at all, that place has changed for other reasons. So each meal makes the next one possible.

Second and third meal: `pls view 020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72 --start invbang --film 5700 --at 43 124 --width 48 --height 64`

Found by going through 4711 meetings of two species in 3000 ticks: 169 products met something again, 113 of them came out the same with only the two parents in an empty world, and for 19 of these the second meeting only happens because of the first (`chains.py`, `needed.py`; checked inside the world: 4787 to 4874 and 5921 to 5983 hold, 3683 to 3747 only its first half was in view, 5511 to 5538 does not hold: there a large body comes anyway). One first candidate looked better, a large body from two crumbs, but the body also comes without the first meeting.

## Children

50 each with 1 to 4 random flips, inv bang, judged at tick 5000 as in `../late/late.py` (`children.py`). Good: 40 cells to 5 % alive, 5 things or more, none with half of the cells, freshness over 0.1 (C9: 0.52).

| Flips | Good, of 50 | Crowded | Nothing new |
|---|---|---|---|
| 1 | 34 | 11 | 4 |
| 2 | 25 | 21 | 4 |
| 3 | 19 | 22 | 8 |
| 4 | 13 | 33 | 4 |

So C9 is a region, not a point. In a sheet of 16 (not kept in Git) most look like siblings; K1 has growing checkered triangles.
