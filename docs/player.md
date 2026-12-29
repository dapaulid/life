# The player

How the player is built, and why so. Rebuilt in TypeScript on 2026-12-28 and 29, without changing what it does. Where to find what in the code is in `CLAUDE.md`, under Layout.

## What must not change by accident

| What | Why |
|---|---|
| opens directly from disk, by double click (`file://`), after `pls build` | Dani's daily use |
| the address `web/player/index.html` with all its parameters, behind `?` and `#` | links in `docs/`, `finds/`, and public ones |
| public at https://dapaulid.github.io/life/web/player | |
| the simulation, cell by cell, and the colors | `tests/data/player.json`, checked by `pls player` |
| look and operation | Dani decides about everything visible; `pls player --compare COMMIT` compares the pictures |
| saved settings (`localStorage`) | otherwise Dani loses speed, fade and colors |

## Decisions

| Question | Decision | Rejected |
|---|---|---|
| why TypeScript? | on 2026-12-28 the size of the world turned out to be a text (`"256"`) from the input field, which made coloring 12 times slower. The compiler refuses that | JavaScript, all files in one global namespace |
| is a build needed? | yes. Tried in Chrome 159: it does not run a script with types, and loads no ES modules from `file://`, while a plain script works | loading the `.ts` files directly |
| bundle | `esbuild`, one plain script | only types in comments (JSDoc): no build step, but everything stays global |
| where does it go | `web/player/player.js`, not in Git. `index.html` is written by hand and loads only this file, so all links stay valid | in Git: a built file does not belong there (Dani). `build/`: would change all links |
| forgotten to build? | `pls view`, `search`, `breed` and `player` run `pls build` first, which does nothing if nothing has changed. Without `player.js`, the page says what is missing | trusting memory |
| public page | `.github/workflows/pages.yml`, on every push to `master`. With Jekyll, as GitHub did before without a workflow, so `README.md` and `docs/` keep their addresses. Needed once: Settings, Pages, Source "GitHub Actions" | publishing only `web/` |
| shared with Python | `examples.json` and `coloring.json` in `web/player/src/`, read by both | Python reading the source code with regular expressions, as before |
| how the checks look inside | one object `window.player`, at the end of `main.ts` | globals, which do not exist in a bundle |
| input fields | read only in `page/controls.ts`, and turned into numbers there. Only the config of a world stays text, as in links and saved worlds | |
| another world | is a new object (`World`, `Coloring`): nothing of the old one can be left over | one object with many variables to reset |

## Good to know

* **Imports go only one way**, so there are no cycles: `main` > `page` > `playback` > `coloring`, `things` > `world` > `gl`, `shaders`. `view` stands beside them and knows only `gl` and `shaders`. The simulation does not know that anybody looks at it.
* For every tick, `Playback` calls `World` and then `Coloring`. `Coloring` reads the world, never the other way round.
* A bundle runs its files in the order of the imports, so `console-redirect.ts` has to stay the first one in `main.ts`. Errors name a line of `player.js`.
* Whoever draws or calculates chooses its WebGL program (`glx.useProgram`) before, and does not rely on what the last one left behind.
* Pictures of the page are only the same from run to run with `--disable-gpu-rasterization`. Otherwise the sliders differ by one shade in a few pixels.
* `pls build` and `pls typecheck-player` run `pls packages` (`npm ci`) first. That is why the workflows have no `npm ci` of their own.
* `npx` instead of `node node_modules/esbuild/bin/esbuild`: outside of Windows, esbuild may replace that file by a native program, which `node` cannot run.
* The title check of `pls player` presses mutate only once. Because `mutate()` rounds (known problems in `CLAUDE.md`), it can fail by chance, about once in 1024 runs.
* A new check is only worth something if it fails when the player is broken on purpose. Try it.

## Next: colors by kind (agreed on 2026-12-29)

A fourth choice "Kinds", next to the other three, provisional until Dani has played with it. Idea by Dani: tell the creatures of `smokers` apart when zoomed out. He finds the preview promising (`scratchpad/brainstorm/kinds.py`, picture `smokers-colors.png`, one still image at size 512, tick 3000).

| Color | What the thing does |
|---|---|
| gray | rests |
| green, blue | keeps its shape and moves; one color per direction |
| pale yellow | small, no fixed shape yet |
| strong warm colors | a large body (15 cells or more), each its own color |

* What belongs together stays as in `things.ts` (cells at most 3 apart). Two bodies that touch count as one.
* **To solve:** the preview puts each small thing alone into an empty world (`Observer` in `species.py`), which the player cannot do. `things.ts` already knows the shapes of each thing and when it had them: a shape that comes back at the same place rests, at another place moves.
* **To check:** do the colors stay calm while bodies merge and fall apart all the time? Is it fast enough at size 512, where "Things" makes about 100 ticks per second?
* In the preview all movers came out green, because the name of the direction contains the distance ("1 up").
