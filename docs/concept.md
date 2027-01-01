# Concept

## The idea

Conway's Game of Life has one rule, and people look for interesting starting patterns. We turn this around: **the start is always the same, and we look for interesting rules.** The start is a single living cell, inspired by the Big Bang of our universe. Everything that happens in a world is therefore contained in its rule. The rule string is like the DNA of the world.

## The goal

Agreed on 2026-12-28: we look for worlds that resemble **life**, like a drop of water under a microscope. Not "what Dani likes", but things one can observe:

| Level | What we would see | Found so far |
|---|---|---|
| 1. Individuals | something stays recognizably itself, although it moves or changes | yes |
| 2. Course of life | it comes into being, grows, multiplies, falls apart | partly, the mothers |
| 3. Reaction | meeting others changes what it does, instead of only destroying it | now and then |
| 4. Relations | predator and prey, symbiosis, building together | no |
| 5. Emergence | many together form something new with a behavior of its own | no |

How Dani imagines the drop of water (2027-01-01): very many crumbs of food, and things that crawl around between them. Ships that glide purposefully through emptiness, as in `voyagers`, look more like space.

Dani was inspired by Lisa Simpson, who creates life in a tooth ("The Genesis Tub"), and by Bender, on whom a tiny civilization settles while he drifts through space ("Godfellas", Futurama). We will hardly get that far, but one may dream.

Beautiful worlds that do not serve this goal go into the [hall of fame](hall-of-fame.md).

## Rules

Conway only counts living neighbors. Our rules look at the **exact arrangement** of the 3x3 neighborhood, center included. With two states this gives 2^9 = 512 arrangements. A rule says for each of them whether the cell is alive in the next tick, so there are 2^512 rules. Conway's Life is one of them (`data/worlds/random/conway.json`).

**Why the arrangement matters:** if a rule treats all directions alike, as Conway's does, a world that starts from a single cell stays symmetric forever. Creatures that go their own way from a big bang need a rule that is not symmetric.

**Index into the rule:** each neighbor has a digit position. The index is the sum of `state * states^position`.

```
 4 | 3 | 2
---+---+---
 5 | 0 | 1
---+---+---
 6 | 7 | 8
```

This picture is how the player and `src/bigbang/` see it. The old `src/rule.py` uses the same numbers, but scipy's `convolve` flips the kernel, so its worlds are rotated by 180 degrees. A test compares `src/bigbang/` with states recorded from the real player, cell by cell.

**Rule string:** the 512 bits in base 64, 86 characters, lowest bits first, with our own alphabet (`0-9a-zA-Z.-`, safe in URLs). The code allows more than two states, but the random generator of the player and its shader effects only support two.

**Inversion:** swapping dead and alive, in the rule and in the start, gives the same world with swapped colors. See the next section.

## Big bang and inv bang

The player knows a second start, "inv bang": one dead cell in a full world. The idea was always to have only one start, and in theory **the big bang is indeed enough**: every inv bang world is the big bang world of the inverted rule, with swapped colors. Checked on 2026-12-26 with 400 random rules over 100 ticks, and with `creatures` in the player at tick 300: not a single cell deviates.

Why inv bang still seemed to give more interesting worlds:

1. **The display treats the two states differently.** Fade and pattern colors only work for living cells. In `creatures`, the full area takes over and the creatures are holes in it. As big bang, the player paints the background green and the creatures stay dark. As inv bang, it is the creatures that get colors and trails. Same world, same tick:

   | Big bang | Inv bang, inverted rule |
   |---|---|
   | ![creatures as big bang](images/creatures-player-bigbang.png) | ![creatures as inv bang](images/creatures-player-invbang.png) |

2. **The random generator leaves out a class of worlds** (`rule[0] = 0`, against flickering). What happens to an empty and to a full area depends on two bits only:

   | `rule[0]` | `rule[511]` | Empty area | Full area | Big bang of this class |
   |---|---|---|---|---|
   | 0 | 0 | stays empty | becomes empty | generated |
   | 0 | 1 | stays empty | stays full | generated |
   | 1 | 1 | becomes full | stays full | **never generated**, only reachable by inv bang or "Mutate" |
   | 1 | 0 | becomes full | becomes empty | flickers, left out on purpose |

   The third class does not flicker and has interesting worlds: `cool_maze` is one. The filter came on 2020-10-25, inv bang four days later, so this may well be what Dani noticed back then.

In inverted form, however, creatures can turn into holes. Which form we want, and what that means for the search, is in [search.md](search.md).

## Worlds

* The world is a square that wraps around at the edges. The player needs a power of two as size, the default is 256.
* Nothing travels faster than one cell per tick. From about tick `size / 2` on, a world can meet itself across the edge, so its later life **depends on its size**. The player colors the patterns at this tick.
* **Coordinates:** the big bang is at (0, 0), x points right, y points up. A spot thus has the same coordinates in worlds of any size.
* There is no randomness after the start. **Rule, start, size, tick and coordinates** name a spot exactly.
* If `rule[511]` is 1, a full area stays full. In `creatures`, the big bang grows into such a full area, and the creatures are holes in it.

## Worlds we know

### creatures

Dani's favorite, and the reason to go on in 2020. It is the same rule as `data/rules/life.json`, added on 2020-09-27 in the commit "Reproduction!", and, inverted, as `data/worlds/invbang/creatures.json` (compared bit by bit on 2026-12-26).

Observations by Claude, size 256, creatures made of cells (`worlds/invbang/creatures`). Period and speed were measured by putting one creature alone into an empty world. The names are provisional.

| Species | Cells | Period | Movement | In the trail |
|---|---|---|---|---|
| faller | 3 to 5, some with more attached (6 to 10) | 4 ticks | 4 cells down per period, as fast as anything can be | long vertical lines |
| walker | 3 or 4 | 4 ticks | 1 cell to the left per period | short horizontal lines, often several at regular distances |
| blinker | 2 | 2 ticks | none | dots |
| jellyfish | 14 to 20 | 8 ticks | 8 cells down per period | broad vertical lines |

While the world is young there are also irregular things without a period. They disappear: at tick 1500, `pls species` assigns **every single cell** to one of 8 species (27 walkers, 17 blinkers, 8 plain fallers, 3 jellyfish and a few larger relatives of the faller and the blinker).

![A jellyfish](images/jellyfish.gif)

The scene `jellyfish`: ticks 1500, 1508, 1516 and so on show the same shape, 8 cells lower each time.

One period of each (`pls view creatures --tick 900 --at ...`):

```
faller   ..#..   .#...   .##..   .#...
         ..##.   ..#..   .....   #.#..
         .....   ..##.   ..#..   .#...
         .....   .....   ..##.   ..#..
         .....   .....   .....   ..##.

walker   .....   ...#.   .....   ..#..
         ..##.   .##..   .##..   #....
         .#...   ...#.   .#...   .#...

blinker  #.      .#
         .#      #.
```

**Who was first?** (measured 2026-12-26) First time each shape stands alone in the young world: blinker at tick 31, faller 33, walker 39, jellyfish 57.

**Who can come from whom?** Two species alone in an empty world, random phase and distance, 25 to 1000 encounters per pair (23 seconds each):

| Encounter | What can come out |
|---|---|
| walker and blinker | a faller in 136 of 753, never a jellyfish |
| faller and walker | a jellyfish in 18 of 905 |
| faller and blinker | a jellyfish in 5 of 1000 |
| jellyfish and walker or blinker | fallers, walkers and blinkers, each in 4 to 26 % |
| two walkers, two blinkers | none of the four anew |

So walkers and blinkers are enough to make everything else: first a faller, and with it a jellyfish. And a jellyfish can break up into the small ones again. In the world itself, larger things take part as well, see the next section.

**Mothers** (provisional name) fall at full speed like a jellyfish, but leave a trail of children behind. Found on 2026-12-26, because Dani did not believe the first explanation of the scene below. Each was put alone into an empty world and watched for at least eight periods. They live in the young world; the last one was seen at tick 1410:

| Mother | Leaves behind | Seen at ticks (from 250 on) | Most at once |
|---|---|---|---|
| walker mother | a walker every 20 ticks | 250 to 1410 | 15 |
| blinker mother | a blinker every 16 ticks | 250 to 570 | 3 |
| fast blinker mother | a blinker every 8 ticks | 418 to 740 | 1 |
| no name yet | a walker and a blinker every 20 ticks | 254 to 321 | 1 |
| no name yet | a resting species of 4 cells every 16 ticks | 273 to 432 | 1 |
| no name yet | three walkers every 40 ticks | 290 to 299 | 1 |
| no name yet | a blinker every 20 ticks | 302 to 321 | 1 |

In the scene `mother-meets-walker`, a young blinker mother runs into a walker around tick 1054, falls on as a jellyfish, and has no children. "Young" means that she is still irregular (white in the colors of species) and would have been a finished mother about 35 ticks later. The walker had been left there by a walker mother, which fell through the same place before. Checked by taking the walker away: then no jellyfish appears, and she becomes a blinker mother. Taking away the other jellyfish nearby changes nothing.

![A mother meets a walker](images/mother-meets-walker.gif)

**Something new comes out of an encounter:** at tick 918 a walker hits a blinker near (12, -25). The two become a growing, irregular thing, and from tick 928 on a faller leaves it downwards. Around tick 946 this faller hits another walker, and both vanish. Of the irregular thing, only a new blinker remains. This, or the mothers above, may be what "Reproduction!" was about. Not every encounter ends like this: between ticks 980 and 1000, another walker and blinker simply vanish.

![A walker meets a blinker](images/walker-meets-blinker.gif)

This is the scene `walker-meets-blinker` (`pls view walker-meets-blinker`).

| What | Observation |
|---|---|
| population | thins out: 1338 cells at tick 250, 730 at 500, 360 at 1000 |

Life of the world (white is always the rarer state, so the colors swap once the full area has taken over):

![Film strip of creatures](images/creatures-strip.png)

Trail of ticks 900 to 959, a kind of long exposure (blue is early, orange is late):

![Trail of creatures](images/creatures-trail-900.png)

**The last faller** (found by Dani, 2026-12-30). How the story ends depends on the size of the world:

| Size | Repeats from tick | Period | What is left |
|---|---|---|---|
| 256 | 3,050 | 1,024 | several fallers, also large things that fall, walkers |
| 512 | 11,599 | 2,048 | about 200 things that go left, 2 that rest, and **a single faller** that circles the world without ever hitting anything |

Counted once per world, each thing alone in an empty world for 16 ticks.

### Other duplicates

`settlers` and `sand` are both in the player and in `data/worlds/` (`settlers` inverted). All other stored rules differ.

## Words we use

| Word | Meaning |
|---|---|
| big bang | start with one living cell in an empty world |
| inv bang | start with one dead cell in a full world; not needed, see above |
| fade | the player lets dying cells fade out, which draws trails |
| tick | one time step |
| pattern | a connected group of cells |
| trail | image of many ticks in one, color shows the time |
| label | color of a pattern, given to all patterns at tick `size / 2` and passed on: a new cell takes the most frequent label among its neighbors. Shows ancestry, not species. The same in the player and in films |
| scene | an interesting moment, stored in `data/scenes/` as the recipe to compute it again |
| species | a pattern whose shape comes back when it is alone in an empty world, at rest or on the move; identified by its whole cycle of shapes (`src/bigbang/species.py`) |
