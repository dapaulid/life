# What we believe today

One page instead of the diary in [search.md](search.md), as of 2027-01-02. When a new measurement changes something here, change this page; the diary keeps how we got there.

How sure: **proven** by an argument, **solid** (measured on many worlds or twice independently), **weak** (few worlds, or could be chance), **opinion**.

## The worlds

| What | How sure |
|---|---|
| The big bang from one living cell gives no world in which creatures meet: a lone cell that grows makes nearly every pattern grow forever, or fly diagonally at full speed | proven for 480 of the 512 ways a lone cell can go on, a search without a hit for the rest |
| A rule in which a lone cell gives birth at two or more corners cannot have creatures. That was a third of our random finds | proven |
| The inv bang mostly throws dice: it leaves debris everywhere, like a random soup, but made by the rule itself. For most rules a real soup ends up looking the same. Exceptions: `blockades`, `last-embers`, `roadworks`, `crystals`, `mirage` | solid, 140 worlds |
| A few cells in an empty world, an "egg", are often enough for something to grow, in 38 to 46 % of the random finds | solid, 150 worlds |
| Most of what grows from an egg is a machine that repeats itself. 53 of 300 finds have an egg that still makes new things after 248 ticks | solid, 44 to 64 with other limits; it says nothing about later |
| The size of the world decides how its story ends, and often how long it lasts. `smokers` (see below) lives about 900 ticks at size 64, 6,600 at 128 and 40,000 at 192, on average over random starts | solid |
| A lone cell that rests is food: crumbs stay until somebody comes. It can be read from the rule; 2 % of the finds have it | proven |
| What moves in a random rule mostly lives from a "wind": the rule treats the directions differently. Of 107 finds with things at odd angles none has one that could live in a rule that treats all quarter turns alike | proven for these 107 |
| If all quarter turns are alike, with a few breaks, a creature that exists goes in all four directions equally often. Such a creature can be built into other rules of this kind, the world around it may suffer | solid, 13 creatures; 500 children of `homecoming` |
| Life that is rare at first and then spreads: possible, but most such worlds become full | weak, 36 children followed up to tick 8,000 |
| Nothing crawls between crumbs by itself: things glide, and most die at the first or second crumb. Surviving crumbs can be bred, by changing only entries that are used when things meet crumbs: three times as many fields of crumbs still have movement after 800 ticks (35 instead of 12 %) | solid, 40 new fields; but one family of worlds |
| Eating and growing is common: 508 of 840 random finds with food have something that gets larger with two or more meals in a row, and then looks different each time. But these worlds mostly move in one direction, and those with many directions eat little | solid for single meetings; in whole worlds checked in 8 of them, where 0 to 8 % of the movers grow within 40 ticks because of a crumb |

## `smokers`, the liveliest world so far

Called C9 in `experiments/`. Three flips away from `find-19638`, start inv bang, best at size 512:
`020l221g20ew84txpQd86OKL.Ax-zZAxj92CFIcAN20BNq89xEB0KD1gtilVkOmif90wBw0UJ1wJCnLioBat72`

| What | How sure |
|---|---|
| It keeps a balance: from the full inv bang or from a few cells, it ends up at 2 to 3 % alive | solid, two starts, two sizes |
| One creature eats: it swallows a crumb, gets wider, and only therefore hits the next one. Level 3 of [concept.md](concept.md) | solid, checked by taking the crumb away, with separate code |
| It is a region, not a lucky point: 91 of 200 children stay as lively | solid |
| It can die by chance. The world of the player at size 256 goes quiet around tick 17,000 | solid |
| It is beautiful | opinion of two Claudes and Dani (4 points), but he knew that they liked it |

Details: `experiments/c9/README.md`.

## The search

| What | How sure |
|---|---|
| Room (at most 5 % alive) is needed: without it nobody can follow anything | solid |
| "Story over 5000" partly measures clocks. About a quarter of the random finds with such a story show nothing new after tick 1000 | solid, measured in two ways |
| Many finds are dead at tick 5000, although they still move. "Fresh" is the share of living cells whose 7x7 surroundings were nowhere during the 300 ticks before. It is 0 for 57 % of the random finds with a long story (without bands) and 35 % of the bred ones. Over 30 % have none of 543 random and 50 of 1882 bred ones | solid, but one start per rule, and all had passed the room test below |
| **The room test in the small world throws good worlds away.** `smokers` is "dull" for `judge`: 5.3 % alive at tick 300 at size 128, the limit is 5 %. 51 of its 91 good children fail the same way. For random rules the test is fine | solid |
| Those 50 are better to look at | open: no relation with Dani's points so far (-0.13), but none of the worlds he rated is of this kind. The fourth blind test asks |
| No number tells which worlds are good. `bustle`, counting stories and "how long is there something new" all failed against Dani's points | solid that these fail; others are open |
| Children of worlds we like are finds 100 times more often than random rules, and have mothers 3 to 5 times as often as other finds | solid |
| Children are also better to look at | weak, 1.4 against 0.7 points, one in four by chance |
| Symmetry helps | mothers: solid, 3 times as many. Points: contradictory |

## The judgment

| What | How sure |
|---|---|
| Dani's points for one world change by 0.8 from day to day, so only means over many worlds say something. To see a difference of one point we need about 25 worlds per group, we had 7 to 10 | solid |
| Claude sees the same things as Dani by now, but judged from still pictures likes others | solid |
| What counts for Dani is a course over time with progress, and things that react to each other | what he says, and it fits his notes |
| **Our goal and our yardstick do not match.** The goal says "worlds that resemble life, not what Dani likes", but every test used Dani's points. Either his points are meant as "how alive is it", or we need a second yardstick: the five levels in [concept.md](concept.md) | open, for Dani |
