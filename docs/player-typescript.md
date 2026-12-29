# Plan: the player in TypeScript

Agreed by Dani on 2026-12-28. **Steps 1 to 3 are done, step 4 is next.** Written so that another session can do it without knowing the history. Delete this file when it is done; what stays true moves to `CLAUDE.md`.

## Why

* `web/player/main.js` (now `src/main.ts`) had 1149 lines and did everything: user interface, simulation, history, colors, links. All files shared one global namespace.
* There were no types. On 2026-12-28 the size of the world turned out to be a text (`"256"`) from the input field, which made coloring 12 times slower. TypeScript would have refused it.

**Rebuild, not rewrite:** the player does what it should. It behaves exactly the same after every step, and `pls player` proves it.

## What must not change

| What | Why |
|---|---|
| opens directly from disk, by double click (`file://`), after `pls build` | Dani's daily use |
| the address `web/player/index.html` with all its parameters, behind `?` and `#` | links in `docs/`, `finds/`, and public ones |
| public at https://dapaulid.github.io/life/web/player | today GitHub Pages seems to show the files of the repo as they are (Dani can see it in the settings) |
| the simulation, cell by cell, and the colors | `tests/data/player.json`; never use `--record` for this task |
| look and operation | Dani decides about everything visible |
| saved settings (`localStorage`) | otherwise Dani loses speed, fade and colors |

## Decisions

| Question | Proposal | Rejected |
|---|---|---|
| is a build needed? | yes. Tried in Chrome 159 on 2026-12-28: it does not run a script with types, and loads no ES modules from `file://`, while a plain script works. Node runs TypeScript directly, browsers do not | loading the `.ts` files directly |
| bundle | `esbuild`, as in `economy1267` (`scripts/build.mjs` there) | no bundle, only types in comments (JSDoc): no build step, but everything stays global |
| where does it go | `web/player/player.js`, in `.gitignore`; `index.html` stays handwritten, in its place, and loads only this file. So all links stay valid | in Git (Dani, 2026-12-28): a built file does not belong there, and `economy1267` does without. `build/`: would change all links |
| forgotten to build? | `pls view`, `pls search`, `pls breed` and `pls player` depend on `pls build`, which does nothing if nothing has changed. Without `player.js`, `index.html` says that `pls build` is missing | trusting memory |
| public page | a workflow builds and publishes `web/` under the same address, like `pages.yml` in `economy1267`, but on every push to `master` as today | |
| shared with Python | `examples.json`, and the label colors and `REACH` in `coloring.json`, both in `web/player/src/`, imported by both | Python reads JavaScript with regular expressions, as before |
| how `pls player` looks inside | one object `window.player` with what the checks need | the globals of today, they disappear in a bundle |

## Target

In `web/player/src/`, `strict` as in the `tsconfig.json` of `economy1267`:

| File | Contains |
|---|---|
| `main.ts` | start, connects the others |
| `simulation.ts` | textures, tick, reading and writing cells |
| `renderer.ts`, `donut.ts`, `viewport.ts` | square and donut, what we look at |
| `history.ts` | marks and going back (with `sorted-array.js`) |
| `cycle.ts`, `things.ts`, `labels.ts`, `coloring.ts` | repeating worlds; the three kinds of colors |
| `rule.ts` | rules |
| `controls.ts`, `settings.ts`, `link.ts` | user interface, what is saved, address and tabs |
| `gl/`, `shaders/` | the small WebGL library, the shaders |

The input fields are read in one place only (`controls.ts`), and turned into numbers there.

## Steps

One commit each, after `pls check` and `pls player`.

1. **Safety net first. Done on 2026-12-28:** `pls player` has 64 checks instead of 37, all through `window.player`, and each new one was seen to fail when the player was broken on purpose. What it was: add checks for what `pls player` does not cover yet: previous and next mark, slider, fade, mutate, invert, random, clicking a pattern red, saved settings. Let the checks go through `window.player`. All of this still with the old JavaScript.
2. **Tools. Done on 2026-12-29:** `package.json`, `tsconfig.json`, `pls build`, type check as part of `pls check`, Node in `.github/workflows/check.yml`.
3. **Move, change nothing. Done on 2026-12-29:** 28 pictures of the page, 0 of 24 million pixels differ. What it was: files become modules in TypeScript, still with a large `main.ts`. Compare with the version before: same pictures (pixels) of the recorded worlds, as square and as donut, in all three colors, on the same computer.
   **Before Dani pushes this step:** the workflow for the public page must be in it, and Dani switches Settings, Pages, Source to "GitHub Actions". Otherwise the public player has no `player.js`.
4. **Take `main.ts` apart**, one topic after the other.
5. **Docs:** layout and commands in `CLAUDE.md`.

Measure ticks per second before step 1 and at the end (`Story` at the big bang: about 14 ms per tick at size 256; `Ancestry` about 0.1 ms).

## Learned in step 1

* `labelPatterns()` assigns `numPatterns` without declaring it. In a module this throws, so step 3 has to add a `let`.
* `checkTitle` presses mutate only once, so because of the rounding in `mutate()` it can fail by chance, about once in 1024 runs.
* A script that breaks the player on purpose, once for each new check, is in `scratchpad/player-breaks/` (not in Git). Useful again in steps 3 and 4.

## Learned in step 2

* `pls build` and `pls typecheck-player` run `pls packages` (`npm ci`) first, which skips itself. That is why `check.yml` has no `npm ci` of its own; the workflow for the public page does not need one either.
* `npx` instead of `node node_modules/esbuild/bin/esbuild`: outside of Windows, esbuild may replace that file by a native program, which `node` cannot run.

## Learned in step 3

* Strict mode and modules needed only the `let` in `labelPatterns()`; there were no other implicit globals.
* A bundle runs its files in the order of the imports, so `console-redirect.ts` has to stay the first import of `main.ts`. Errors now name a line of `player.js`.
* `gui`, `gl`, `viewPort` and the textures are declared without a value and set in `init()`, which the compiler does not check. Step 4 can give each to the file that creates it.
* Pictures of the whole page are the same from run to run only with `--disable-gpu-rasterization`; otherwise the sliders differ by one shade in a few pixels.
* The public page is built with the Jekyll action, because GitHub does the same without a workflow: then `README.md` and `docs/` keep their addresses. Rejected: publishing only `web/`.

## Who does it

A subagent of the main session, in its own `git worktree`, one step at a time, as in step 1. Dani wants to be asked each time before a new Claude is started. The main session reads the changes, runs the checks itself, and brings them into the main folder once Dani has committed everything else there.

## Not part of it

* The known problems in `CLAUDE.md` (`mutate()` rounds, `default_settings` is unused, `labelCount` is not initialized): behavior would change, so afterwards, each one on its own, and Dani decides.
* New functions, such as the same color for things of the same kind.
* `web/player_old/`.

## Effort

About 30 files, so by our rule of thumb 15 to 20 minutes, including checks.
