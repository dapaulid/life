# CLAUDE.md

life: searching for interesting two-dimensional cellular automata that all start from a single cell, the "big bang". A WebGL player in the browser shows them, Python code searches for them.

Started by Dani in September 2020, paused in February 2021, continued by Dani and Claude since December 2026. How the two work together is in Dani's private repo `claude-collaboration` (loaded via `~/.claude/CLAUDE.md`). Everything in this repo is English.

## Sessions

Agreed on 2026-12-27, also as an experiment with long sessions. The session **"projects/life - Main"** is Dani's main contact for this project: design, search, new finds and decisions happen there.

* **The repo is the memory, the session only the thread of the conversation.** Whatever matters goes into `docs/` before the context is compacted, because a summary loses details without anyone noticing.
* **Compact between two tasks**, after the commit. Claude says when it is a good moment.
* **Other sessions** get well-defined tasks that need no history (Main writes the assignment), and now and then a fresh look at docs and code. Decisions they need are made in Main.
* **Time for a fresh main session:** when Claude reopens what was decided, no longer knows what is documented, or mixes up names. Both may say so, and Claude may hand over at any time.

## Where to read what

| When | File |
|---|---|
| the goal; what a world, a rule or a rule string is; what we know about certain worlds | `docs/concept.md` |
| what we believe today and how sure we are, on one page; read this first, keep it current | `docs/what-we-know.md` |
| the diary of the search: what was tried, the plan, open questions | `docs/search.md` |
| the hall of fame: finds Dani or Claude like, with name, picture and link. Claude may add its own; also store them in `data/worlds/`, `finds/` is not in Git | `docs/hall-of-fame.md` |
| before changing the player: what must not change, how it is built, why so and what was rejected | `docs/player.md` |
| thoughts beyond the project, Dani likes to philosophize; add to it when a good one comes up | `docs/philosophy.md` |

## Commands

```bash
pls view                                      # list of all worlds
pls view creatures                            # only the link into the player
pls view creatures --film 850 --at 8 -36 --width 48 --height 48   # GIF for Dani, tick by tick in the colors of the player; --save NAME --about TEXT stores it as scene
pls view walker-meets-blinker                 # a stored scene
pls species creatures --tick 1500             # which species live there: count, period, movement, and where to find one
pls view mother-meets-walker --colors species # each species in its own color, with a legend
pls view mother-meets-walker --sheet          # moments of a film in one image, for Claude
pls view find-08087 --portraits 1000          # microscope for Claude: single things and their lives, each with a film command for Dani
pls view creatures --trail 900                # image of the movement from tick 900 on, in build/view/
pls species creatures --tick 1050 --alone 114 68  # what becomes of the creature closest to there, alone (a rule string needs --start)
pls view creatures --tick 900 --at 12 -24     # magnifier: an area as text, tick by tick (--width with --height, --ticks); without --at the busiest one
pls search                                    # search for new worlds until Ctrl+C; each search has an album, finds/index.md lists them
pls breed                                     # children of worlds we like, families in an album; pls breed dandelion find-03778 for other founders
pls view find-12 --film 600                   # a find, like any other world; --save NAME keeps it as scene in Git
pls check                                     # lint, types (Python and TypeScript) and tests, before every commit
pls build                                     # bundles web/player/src/ to web/player/player.js, only if something changed. Runs by itself before pls view, search, breed and player. Needs Node, installs the packages by itself
pls coverage                                  # tests with coverage, minimum 90 %
pls player                                    # the real player in an invisible Chrome: same simulation as recorded? Before and after every change to it, not part of pls check
pls player --compare HEAD                     # does it still look as in this commit? Pictures of the page, pixel by pixel; differing ones in build/player-compare/
pls serve                                     # offers the player of this folder to the PC and to phones in the same WLAN until Ctrl+C, nothing is published. Only Dani starts it. What happens there is in logs/current/NAME/log.txt
pls bench                                     # how fast the player is, and where the time goes; pls bench 1024 for some of the benchmarks, about 40 s for all
pls bench --compare HEAD                      # before and after: also the player of this commit, about 100 s. Before and after every change for more speed
pls format                                    # format and apply safe lint fixes
```

In the terminal of VS Code, `pls view` opens its images in a tab by itself. At the end it prints two links into the player of this folder (not the public one), on the server if `pls serve` is running, so that Dani has the button 🙋, otherwise from disk: `Moment` goes to the same tick and area and pauses there, `Player` starts the world from the beginning. Give Dani these instead of a rule string. **In the chat, give links to the server**, as a Markdown link with the name of the world: `[voyagers](http://localhost:8100/pc/?name=voyagers&size=512)`, for worlds outside the hall of fame the whole link that `pls view` prints (Dani, 2027-01-02: "super komfortabel"). Only if `pls serve` is not running, give a `pls view` command instead, best with the name of a scene: links from disk do not work in the chat, VS Code takes everything after `index.html` for a part of the file name. For Claude it only prints the path. In Markdown files, relative links with `#` instead of `?` work (`markdown_link` in `player.py`); with the same `tab=NAME`, a new player closes the older one. `name=NAME` is the title of the tab.

**When Dani asks about something in the player** and `pls serve` is running, first read `logs/current/NAME/log.txt`: the last `paused` line has all that `pls view RULE --size --start --tick --at --width --height` needs, with the rule from the last `world` line. `--tick` prints the same checksum if it is the same moment. A `look` line is what Dani wanted to show with the button 🙋: it says everything by itself, and its picture lies beside the log. For debugging, `log("anything", { a: 1 })` or `console.log()` anywhere in the player.

**Look at worlds with `pls view`, not with throwaway scripts**, so that Dani and Claude see the same. If it does not show something you need, extend it. **Before claiming what a creature is or does, check it with `pls species --alone`.**

## Layout

New code goes into `src/bigbang/`. The files directly in `src/` are the search of 2020: not checked by the tools, partly broken, to be replaced step by step.

| Path | What |
|---|---|
| `web/player/` | the player: TypeScript and WebGL, opens directly from disk after `pls build`. Public at https://dapaulid.github.io/life/web/player, published by `.github/workflows/pages.yml` |
| `web/player/index.html`, `main.css` | the page, written by hand. Loads only `player.js`, which is built from `src/` and not in Git |
| `web/player/src/main.ts` | starts the player and connects the others: what happens when the user does something. Its first import has to stay `console-redirect.ts`, which logs the errors of all others |
| `web/player/src/playback.ts`, `coloring.ts`, `things.ts`, `patterns.ts`, `kinds.ts`, `pursuit.ts` | runs a world, pauses, goes back in time; the choice of colors; follows single things on the CPU for "Things", "Kinds" and "Story"; finds which cells belong together; tells whether a thing rests, moves or is a large body; goes with a single thing that was clicked on. The simulation stays on the GPU, only the colors are painted over after each tick |
| `web/player/src/world/` | one world, without page and picture: rule, simulation on the GPU, living cells as pieces of rows (`segments.ts`), and calculated on the CPU, too (`alive-ticker.ts`), the marks to go back to (`history.ts`, `packed-cells.ts`), labels, noticing when it repeats, and calculating it ahead (`lookahead.ts`) |
| `web/player/src/view/` | the picture: `viewport.ts` rolls the world, which has no edge, and zooms, only the view, never the cells; `donut.ts` shows it as a torus in 3D, an experiment (2026-12-28), with square cells that are small in the hole |
| `web/player/src/page/` | the page: `controls.ts` is the only place that reads and writes its elements; `legend.ts` explains the colors, with those the things are painted in; address; `settings.ts` decides how a world is shown, from the link, the browser or the default; errors shown on the page |
| `web/player/src/stopwatch.ts`, `page/measurements.ts` | how long each step takes, as a table over the picture with `measure=SECONDS` in the address; for phones |
| `web/player/src/page/log.ts`, `look.ts`, `moments.ts` | tells `pls serve` what happens, never anybody else; the button to show Claude something; what is to be seen while paused |
| `web/player/src/dice.ts`, `dice-worker.ts` | 🎲: rolls rules in several threads until a world is worth a look. The worker is bundled first, into `build/dice-worker.txt`, and becomes part of `player.js` as text |
| `web/player/src/world/judge.ts`, `bands.ts`, `random-rule.ts`, `bare-world.ts` | is a world worth a look? The same as `judge.py`, `bands.py` and `random_rules.py`, without browser and GPU. The beginning of a core for player and tools |
| `web/player/src/shaders/`, `gl/` | the simulation itself runs in the fragment shader (`ca2d-frag.ts`); small helpers for WebGL |
| `web/player/src/hall-of-fame.ts` | the worlds that can be chosen in the player, taken from `data/worlds/`. A new one in `docs/hall-of-fame.md` has to be added here, too, and with its checksum to `tests/data/famous-names.json`; the failing test shows it. A name must never change its rule, links contain only the name |
| `web/player/src/cycles.json`, `tools/player/cycles.ts` | when the worlds of the hall of fame repeat, for each size; the tick slider shows it. The tool adds what is missing |
| `web/player/src/examples.json`, `coloring.json` | example rules; colors of the labels and how far apart the cells of a thing may be. Python reads them, too |
| `package.json`, `package-lock.json`, `tsconfig.json` | only for `pls build` and the type check: esbuild and TypeScript |
| `web/player_old/` | first JavaScript version, kept as a memory |
| `src/bigbang/rule.py`, `world.py` | rule and simulation, same orientation as the player |
| `src/bigbang/library.py` | finds stored worlds by name: `data/`, and the examples of the player |
| `src/bigbang/player.py` | links into the player, also to a tick and an area |
| `src/bigbang/labels.py`, `coloring.py` | colors of patterns, exactly as in the player; what both read from `coloring.json` |
| `src/bigbang/species.py`, `tools/species.py` | recognizes species and mothers; `pls species` |
| `src/bigbang/names.py`, `species_colors.py`, `data/species/` | names and colors we gave to species, one file per rule |
| `src/bigbang/scenes.py`, `data/scenes/` | interesting moments, stored as recipe instead of images, with a checksum of what they show |
| `src/bigbang/tracks.py` | follows single things, also when they change; tells the stream from the rest |
| `src/bigbang/area.py`, `views/` | a part of a world; magnifier, trail, film, strip and portraits |
| `src/bigbang/judge.py`, `cycle.py`, `bands.py`, `random_rules.py` | is a world worth a look? When does it repeat? Is it only stripes? Random rules, also mirrored ones |
| `src/bigbang/album.py`, `tools/search.py` | the album of finds with its page; `pls search` |
| `src/bigbang/breeding.py`, `fingerprint.py`, `family_album.py`, `tools/breed.py` | families of worlds: children of worlds we like, kept if they are finds and look different from all others; `pls breed` |
| `src/bigbang/ticker.py` | one tick, fast, four cells at a time. `rule_indices` in `world.py` is the simple version it is tested against |
| `src/bigbang/workers.py` | what the processes of a whole night have in common |
| `finds/` | not in Git: one folder per search with its album, `all.jsonl` with every find of all searches. Good ones become scenes |
| `tools/view.py` | `pls view` |
| `tools/serve.py`, `src/bigbang/logbook.py` | `pls serve`: a small web server, only for `web/player/`; the logs it writes |
| `tools/player/` | `pls player`, in TypeScript, which Node runs without a build. `checks/` has one file per topic, `page.ts` runs functions in the page, `browser.ts` controls Chrome. `bench.ts` is `pls bench`. Only `--compare` needs a package to run, esbuild |
| `tests/data/player.json` | cells and labels recorded from the real player in Chrome. Must only change when the player's simulation changes on purpose |
| `tests/data/verdicts.json` | rules and how `judge.py` judges them; Python and the player have to agree |
| `src/life.py` | the search of 2020: random rules until one passes a filter, then a live plot. Overwrites `data/rules/last_random.json` |
| `src/rule.py`, `src/world.py` | rule and world of 2020 |
| `src/metrics/` | measurements of a world, one class per file, base class in `src/metric.py` |
| `src/np.py` | numpy and scipy, or cupy (CUDA) with `--cuda` |
| `data/rules/` | rules as an array of 512 numbers |
| `data/worlds/` | worlds as saved by the player: size, rule string, initial state (also the folder name) |
| `logs/` | not in Git: what the players of `pls serve` reported, the latest run in `current/` |
| `scratchpad/` | throwaway files, not in Git |

## Known problems

Found on 2026-12-26.

| Where | Problem | Checked by |
|---|---|---|
| `src/world.py` | `hash()` uses `tostring()`, which numpy removed; breaks the metric `Cyclic` and so `life.py` | running it |
| `src/plot.py` | `set_window_title` no longer exists on the matplotlib canvas | looking it up in matplotlib 3.11 |
| `src/play.py` | playing a file fails: `isdir` instead of `isfile`, and `args.filename` does not exist | reading |
| `web/player/src/world/world.ts` | from size 8192 on, one state is larger than the whole history (100 MB): no marks, and the colors "Things", "Kinds" and "Story" fail with an error (found on 2026-12-29) | running it |
| `web/player/src/world/labels.ts` | `indexToPosition` does not round the row, so `labelPattern` does not get from the lowest row across the edge to the highest one: a pattern there may get two colors, unlike in `labels.py` (found on 2026-12-29) | calculating it, not seen in a world |
