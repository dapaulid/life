# CLAUDE.md

life: searching for interesting two-dimensional cellular automata that all start from a single cell, the "big bang". A WebGL player in the browser shows them, Python code searches for them.

Started by Dani in September 2020, paused in February 2021, continued by Dani and Claude since December 2026. How the two work together is in Dani's private repo `claude-collaboration` (loaded via `~/.claude/CLAUDE.md`). Everything in this repo is English.

## Where to read what

| When | File |
|---|---|
| what a world, a rule or a rule string is; what we know about certain worlds | `docs/concept.md` |
| anything about the search: what was tried, the plan, open questions | `docs/search.md` |

## Layout

| Path | What |
|---|---|
| `web/player/` | the player: plain JavaScript and WebGL, no build step, opens directly from disk. Public at https://dapaulid.github.io/life/web/player |
| `web/player/main.js` | user interface, simulation loop, history, coloring of patterns, example rules |
| `web/player/rule.js` | rules in JavaScript: encode, decode, mutate, invert, random |
| `web/player/shader/` | the simulation itself runs in the fragment shader (`ca2d-frag.glsl.js`) |
| `web/player_old/` | first JavaScript version, kept as a memory |
| `src/life.py` | the search of 2020: random rules until one passes a filter, then a live plot. Overwrites `data/rules/last_random.json` |
| `src/rule.py`, `src/world.py` | rule and world in Python |
| `src/metrics/` | measurements of a world, one class per file, base class in `src/metric.py` |
| `src/np.py` | numpy and scipy, or cupy (CUDA) with `--cuda` |
| `data/rules/` | rules as an array of 512 numbers |
| `data/worlds/` | worlds as saved by the player: size, rule string, initial state (also the folder name) |
| `scratchpad/` | throwaway files, not in Git |

## Known problems

Found on 2026-12-26. No tests, no list of dependencies and no `pls.yml` yet.

| Where | Problem | Checked by |
|---|---|---|
| `src/world.py` | `hash()` uses `tostring()`, which numpy removed; breaks the metric `Cyclic` and so `life.py` | running it |
| `src/plot.py` | `set_window_title` no longer exists on the matplotlib canvas | looking it up in matplotlib 3.11 |
| `src/play.py` | playing a file fails: `isdir` instead of `isfile`, and `args.filename` does not exist | reading |
| `web/player/main.js` | `default_settings` is never used, so "Fade" is off on the first visit | running it |
| `web/player/shader/ca2d-frag.glsl.js` | `labelCount` is never initialized, which GLSL does not guarantee to be zero | reading |
