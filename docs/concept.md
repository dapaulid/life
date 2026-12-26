# Concept

## The idea

Conway's Game of Life has one rule, and people look for interesting starting patterns. We turn this around: **the start is always the same, and we look for interesting rules.** The start is a single living cell, inspired by the Big Bang of our universe. Everything that happens in a world is therefore contained in its rule. The rule string is like the DNA of the world.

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

This picture is how the player sees it. `src/rule.py` uses the same numbers, but scipy's `convolve` flips the kernel, so Python worlds should appear **rotated by 180 degrees** compared to the player (derived from the code, not yet compared side by side). Our shared view should follow the player.

**Rule string:** the 512 bits in base 64, 86 characters, lowest bits first, with our own alphabet (`0-9a-zA-Z.-`, safe in URLs). The code allows more than two states, but the random generator of the player and its shader effects only support two.

**Inversion:** swapping dead and alive in the rule and in the start gives the same world with swapped colors. The same world can thus be stored in two ways: as `bigbang`, or inverted as `invbang`. Keep this in mind when comparing rules.

## Worlds

* The world is a square that wraps around at the edges. The player needs a power of two as size, the default is 256.
* Nothing travels faster than one cell per tick. From about tick `size / 2` on, a world can meet itself across the edge, so its later life **depends on its size**. The player colors the patterns at this tick.
* There is no randomness after the start. **Rule, start, size, tick and coordinates** name a spot exactly.
* If `rule[0]` is 1, empty space comes alive. Together with `rule[511] = 0` the whole world flickers. Our generators set `rule[0] = 0`.
* If `rule[511]` is 1, a full area stays full. In `creatures`, the big bang grows into such a full area, and the creatures are holes in it.

## Worlds we know

### creatures

Dani's favorite, and the reason to go on in 2020. It is the same rule as `data/rules/life.json`, added on 2020-09-27 in the commit "Reproduction!", and, inverted, as `data/worlds/invbang/creatures.json` (compared bit by bit on 2026-12-26).

First observations by Claude, size 256, from the images below:

| What | Observation |
|---|---|
| fast ones | move down, about 1 cell per tick, leave long vertical trails |
| slow ones | move left, often several at regular distances |
| dots | stand still |
| encounters | trails bend, end or start; sometimes something new seems to come out |
| population | thins out: 1338 cells at tick 250, 730 at 500, 360 at 1000 |

Life of the world (white is always the rarer state, so the colors swap once the full area has taken over):

![Film strip of creatures](images/creatures-strip.png)

Trail of ticks 900 to 959, a kind of long exposure (blue is early, orange is late):

![Trail of creatures](images/creatures-trail-900.png)

### Other duplicates

`settlers` and `sand` are both in the player and in `data/worlds/` (`settlers` inverted). All other stored rules differ.

## Words we use

| Word | Meaning |
|---|---|
| big bang, inv bang | start with one living cell in an empty world, or one dead cell in a full one |
| tick | one time step |
| pattern | a connected group of cells |
| trail | image of many ticks in one, color shows the time |
| species | a kind of pattern that appears again and again; how to tell species apart is open, see [search.md](search.md) |
