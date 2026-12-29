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
* The checks of the view give the canvas a fixed size with an even height. With an odd one, the middle is between two pixels, and pictures differ although nothing is wrong. It depended on how the buttons below wrap (2026-12-29).
* First run a new check with a player that is not broken: one that always fails also "finds" every mistake (2026-12-29).
* **Checks in the page are real functions** (`inPage` in `tools/player/page.ts`), so TypeScript checks them against the player itself. They are sent as text: they only know the tools and what is given to them in `args`, nothing else of their file. TypeScript does not notice that, the browser says "... is not defined".
* Node only removes the types and checks nothing, so `tools/player/` needs `import type` and the ending `.ts` in imports. `tools/tsconfig.json` makes sure of it.
* A new check is only worth something if it fails when the player is broken on purpose. Try it.

## Colors by kind (2026-12-29, provisional)

The choice "Kinds" tells the creatures of a world apart, also when zoomed out. Idea by Dani, for `smokers`. Colors and limits stay provisional until he has played with it. They are all at the top of `kinds.ts`.

| Color | What the thing does | How the player knows |
|---|---|---|
| gray | rests, it may blink | its shape was at the same place within the last 64 ticks |
| green, cyan, blue, violet | moves; one color per direction, the diagonals paler | its shape was at another place |
| pale yellow | small, without a fixed shape so far | its shape is new, or longer ago |
| white | the full area, which empties itself after the big bang. White as full against empty (Dani) | 2 % of the world or more. In `smokers`, `creatures` and `dandelion` it shrinks from 99 % to under 0.5 % without a stop. In small worlds (64, 128) a large creature may be white, too |
| pink to orange | a large body, each its own color | 15 cells or more, whatever it does |

* What belongs together is the same as for "Things": cells at most 3 apart. Two things that close count as one, so a creature passing another one turns yellow or into a body for a moment.
* A large thing that rests is a body, too, not gray. As in the preview; otherwise bodies that keep their shape for a while would lose their color.
* **Calm colors needed two rules.** Bodies touch and part all the time: in `smokers`, half of the parts are back after 2 ticks. A part keeps the color of the body it came from for 16 ticks. And a body that shrinks to 10 to 14 cells stays a body for 16 ticks. Of the cells that belong to a body before and after a tick, those that change their color went from 5.5 % to 1.6 % per tick (size 512, 400 ticks from tick 4200 on). The rest is bodies that really merge or part.
* **Speed:** the same as "Things". While a world is still full, following things took 53 ms per tick for `smokers` at size 512; now 8 ms (2026-12-29). What belongs together is found with pieces of rows instead of single cells, the sizes of the things are known from the tick before, and large arrays are used again: collecting the garbage made single ticks late. A whole tick takes about 12 ms of the 20 at 50 ticks per second. Next step, if larger worlds need it: the colors in a thread of their own. Compared with the old code in 5 worlds, 3450 ticks: exactly the same things.
* **Compared with the preview**, which put each small thing alone into an empty world: 264 things move up (preview 283), 176 rest (181), 105 bodies (91). Not the same tick, so only roughly comparable.
* What is known about a thing (`Track`) is never changed, only replaced. So a mark can keep it for free, and the colors are the same again after going back.
* **Dani's first impression** (2026-12-29, in `smokers`): he likes very much how the resting background stands out, and that the small things are all green. The bodies feel like too many colors, because each smoker has its own. Stays as it is for now, to gather more experience.

## Following a thing

Since 2026-12-29, designed with Dani: a thin frame around the thing (`pursuit.ts`), the colors stay as they are. What a thing is, is the same as for "Things".

| What happens | What the player does |
|---|---|
| click on a thing, or close to it | keeps it in the middle, and tells above the world what it does, how many cells it has and how old it is |
| it touches a larger one | goes on with that one, and says so. The age is that of the larger one |
| it falls apart | goes on with the part that "Things" takes for the same thing, mostly the largest |
| it dies, or vanishes in the full area | the view stops there, the line says when |
| click beside it, dragging, another world | lets it go |

On the donut it is the same, except for where the thing is (Dani and Claude chose this one, 2026-12-29):

* **The donut rolls until the thing faces us**, and its skin moves on below the thing: like a carousel if the thing goes sideways, like a smoke ring through the hole if it goes up or down. Rejected: a donut that stands still (the thing would be behind it half of the time), and the same middle as on the square (far back in the hole, where cells are tiny).
* It is kept where the skin faces the eye, not at the outermost ring: cells are a little smaller there, but not seen at an angle, whatever the tilt.
* The frame is drawn on the skin by the shader. Its distance to the thing is a share of the world, not pixels where it is drawn: otherwise pieces of it appeared at the rim, where the skin is seen from the side.
* Dragging up or down only tilts the donut and keeps the thing. Turning, or rolling with the right button, lets it go.
* While following, zooming goes to the thing, otherwise to the middle of the donut as before.

* Provisional, until Dani has tried it: a click may miss by 60 pixels, but at least 2 and at most 64 cells; the wording; how quickly the view follows (`POSITION_GAIN`, `BODY_POSITION_GAIN`, `GLIDE_MS`).
* **Clicking on something that moves was hard** (Dani). Calculated for small moving things in `smokers`, if the click goes to where they were 200 ms ago (an assumption), zoomed in 4 times: with 12 pixels, 89 % of the clicks found nothing. With 60 it is 1 %, and 72 % hit the right thing at 25 ticks per second, but only 38 % at 50; the others hit a neighbor. So what counts is also where things were when the button went down, not when it came up. And moving the mouse by less than 20 pixels within 250 ms is no dragging.
* The view does not jump to the middle of the thing at each tick, because a thing that changes its shape would shake the whole world. It learns the speed (alpha-beta filter), so it does not stay behind what moves steadily. After a click it needs some ticks to learn it.
* Smokers still fidgeted (Dani), so the view follows large bodies half as fast: it trembles by 0.13 instead of 0.26 cells per tick, and is 2.6 instead of 1.8 cells away from the middle of the frame on average (only 4 bodies in `smokers`, 100 ticks, 2026-12-29). Rejected: following the center of mass instead of the middle of the frame. Alone it only gives 0.21, together 0.10, too little for more code. The frame shows how large the thing is at this tick, so it goes on fidgeting.
* It costs nothing with the colors "Things", "Kinds" and "Story", which follow all things anyway: `smokers` at size 512 still runs at 50 ticks per second. With the colors of ancestry the player follows things only as long as one is chosen.
* With the colors of ancestry, going back to a mark from before the click lets the thing go: nobody knows any more which one it was.

## More love for the player (since 2026-12-29)

Wishes by Dani and ideas by Claude, one after the other. What can be seen is provisional until Dani has tried it.

| What | State |
|---|---|
| known mistakes: tick slider while running, "Fade" off on the first visit, mutate, `labelCount` | done |
| space also around the square (Dani) | done, only outside of the world: the world itself shows the truth |
| without parameters in the link, start with the donut (Dani) | done. The address remembers `view=donut`, because the player completes it at once, and a reload would show the square. Starts with `smokers` (`FIRST_WORLD` in `hall-of-fame.ts`) and the colors Kinds; before it was `creatures` as big bang, a green donut. Dani compared it with `creatures` as inv bang and chose `smokers`: best at size 512 with fade. At first the big bang ran at about 20 ticks per second and was orange, now at 50 and white |
| the button for donut and square shows where it leads to (Dani) | done: a black square while the donut is shown. It always showed a donut, which was confusing |
| what a link leaves out | is still 256, big bang and `creatures`, whatever the first world is. Otherwise old links would lead to other worlds |
| choose the worlds of the hall of fame (Dani) | done, a list in the second row. A world is recognized by rule and start, not by size |
| the checks in TypeScript, too (Dani) | done, in `tools/player/`. Compared with the old `player.mjs`: the same 80 messages, and the same 19 complaints about players broken on purpose in 16 ways |
| click on a thing and follow it, the view goes with it | done, see "Following a thing". The one Dani likes most. The click that turned a pattern red was meant for this, but was too primitive and never worked well (Dani), so it is gone |
| click on a thing on the donut | done, see "Following a thing" |
| legend for the colors; coordinates under the mouse; tidy up the controls | ideas |
