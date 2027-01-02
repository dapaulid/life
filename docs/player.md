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
| saved settings (`localStorage`) | otherwise Dani loses what he has chosen, see "What a link says" |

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
* **Speed:** the same as "Things". While a world is still full, following things took 53 ms per tick for `smokers` at size 512; now 8 ms (2026-12-29). What belongs together is found with pieces of rows instead of single cells, the sizes of the things are known from the tick before, and large arrays are used again: collecting the garbage made single ticks late. A whole tick took about 12 ms of the 20 at 50 ticks per second; now it is less, see "Speed". Compared with the old code in 5 worlds, 3450 ticks: exactly the same things.
* **Compared with the preview**, which put each small thing alone into an empty world: 264 things move up (preview 283), 176 rest (181), 105 bodies (91). Not the same tick, so only roughly comparable.
* What is known about a thing (`Track`) is never changed, only replaced. So a mark can keep it for free, and the colors are the same again after going back.
* **Dani's first impression** (2026-12-29, in `smokers`): he likes very much how the resting background stands out, and that the small things are all green. The bodies feel like too many colors, because each smoker has its own. Stays as it is for now, to gather more experience.

## Speed (2026-12-29)

Dani likes to watch `smokers` at size 1024, but it only ran at 30 ticks per second, also long after the big bang. Milliseconds per tick with the colors "Kinds" and fade, drawn once per tick, from `pls bench --compare` (GeForce GTX 1050 Ti, Chrome):

| Size and time | Before | Now | Ticks per second, 50 wanted |
|---|---|---|---|
| 512, big bang | 12.0 | 4.5 | 50 |
| 512, from tick 2000 on | 7.3 | 3.0 | 50 |
| 1024, big bang | 38.7 | 10.4 | 50 instead of 29 |
| 1024, from tick 2000 on | 23.0 | 8.5 | 50 instead of 34 |

The same code differs by up to 10 % from run to run, more at size 512. Measured again by another Claude, five times on the same computer, size 1024 was slower than in the table: about 14 ms and 39 to 44 ticks per second during the big bang, 12.5 ms and 49 to 50 after it. Nobody knows why; the numbers before were the same in both. So there is no reserve yet at size 1024.

**The idea: work with pieces of rows (segments) instead of cells.** Side by side, living cells always belong to the same thing. At size 1024 there are a million cells, but `smokers` has at most about 42,000 segments, and 21,000 after the big bang.

| Step | Before | Now |
|---|---|---|
| read the cells | 4 bytes per cell | the GPU packs 32 cells into one pixel (`alive-frag.ts`), 128 KB instead of 4 MB. Only at the start and after a jump in time, see "Slow on the iPhone" |
| find and follow things | through all cells, several times | through the segments. How often two of them touch is calculated, not counted |
| paint | on the CPU, then all cells back to the GPU | the GPU draws a rectangle in the new color over each segment (`stroke.ts`). State and label are never touched |
| marks | 4 MB per mark for the things, not counted in the limit of the history | about 0.3 MB |

* So half of Dani's idea to color in the shader: the painting is there. Which cells belong together stays on the CPU: a shader only sees the surroundings of a cell, and would need many passes for a large body.
* The order in which things are found is the same as before. That matters: ids depend on it, colors on ids, and for what reaches around the whole world also its frame.
* `RowIndex` finds pieces in a row without searching, and contacts with the same thing are added up before a `Map` is asked. Without both, size 1024 took 12.1 instead of 10.0 ms after the big bang. Looking across the edge only where there is one brought the rest.
* **Not done:** a thread of its own for the colors, not needed any more, and everything that asks for things would have to wait for it. Hashing whole segments instead of cells would save up to 2.5 ms per tick, but only during the big bang.
* What is left at size 1024 after the big bang: 6.4 of the 8.5 ms are finding and following things on the CPU. Size 2048 has four times as many.
* **Compared with the old player**: 22 cases (15 rules, sizes 16 to 1024, 300 to 800 ticks each), looked at every tick up to size 256, every 4 at 512 and every 16 at 1024, all color modes, going back in time, clicking on a thing: every cell with its color, trail and label, and at every 20th look all ids and all that is known about things, were the same. That comparison noticed all of 11 mistakes made on purpose; `pls player` missed three of them, and now has checks for these (colors on the GPU, tiny worlds, contacts across the edge).
* **Other worlds at size 1024** are faster, too, also those full of single cells: `cool_maze` with a random start (145,000 segments) 61 instead of 68 ms, `loom` 17 instead of 32, `roadworks` 1.8 instead of 17 (40 ticks each, measured once).

`pls bench` measures the real player and always the same moments of `smokers`. It waits for the GPU by reading one pixel, because `gl.finish()` returns at once in Chrome. The big bang at size 1024 is measured up to tick 600, as the ticks from 300 on take the longest.

## Slow on the iPhone (solved, 2026-12-29)

On Dani's iPhone 16, `smokers` fell from 50 to about 20 ticks per second after 20 to 45 seconds, also at size 256. Reading the living cells back from the GPU was to blame; why it gets so slow is not known.

| Tried | Result |
|---|---|
| nothing selected | the same |
| start the world again | does not help |
| send the browser to the background and back | fast again |
| colors "Ancestry" | fast again at once, and stays so for more than 2 minutes |
| `measure=5` at size 512 | reading takes 11 ms at first and 57 ms from second 30 on, painting and drawing below 1 ms. Without following and painting still about 40 ms |
| on the PC in Chrome, 36,000 ticks at size 256, 20,000 at size 512 | no slower with time, memory stays below 200 MB |

**So the CPU calculates the living cells itself** (`alive-ticker.ts`), and the GPU is only asked where they are not known: at the start, after a jump in time, and after coloring patterns. It takes 0.2 ms per tick at size 512 and 0.8 ms at 1024. On the PC the player is as fast as before: what it no longer waits for, it calculates (`pls bench`, 1024 after the big bang 10.6 instead of 10.1 ms, within the usual differences). The iPhone now stays at 50 ticks per second, even at size 1024 (Dani). `pls player` compares CPU and GPU, because if they ever differed, the colors would be wrong. Rejected: reading in the background (WebGL 2), the colors would come too late, or each tick would have to wait anyway.

`pls serve` (formerly `pls phone`) shows the player on the phone without publishing it, and `measure=5` in the address tells every 5 seconds how long each step takes. The GPU works later than it is asked to, so its time shows up in the step that waits for it, formerly in reading. That is why painting and following can be left out there.

## The log (since 2026-12-30)

So that Dani can ask "What is this?" without a screenshot, and Claude can see what happens on a phone. An idea by Dani. `pls serve` offers the player, and the player tells it what happens:

```
time             tick  what      details
14:32:07.120        0  world     name=smokers size=512 start=invbang rule=020l22...
14:32:41.480     1840  paused    view=square at=57,-112 width=64 height=48 checksum=058b028f
14:32:44.007     1840  click     at=61,-109 thing=true
```

* **The name in the address is the folder:** `http://.../flicker-test/` writes to `logs/current/flicker-test/log.txt`. Not a parameter: it is shorter to type, survives the button that resets everything, and does not get into links for others. The browser remembers settings per path, so a new name is always a first visit.
* **`current/` is always the latest run.** The next start moves it to a folder named after the time it began, which stands in `started.txt`. Nothing is deleted.
* **A paused world is written down once the view rests for 0.3 seconds**, with all that `pls view` needs. The checksum tells that both show the same cells. On the donut it only has the spot that faces us, no area.
* **The button 🙋 shows Claude something** ("look 3"). It pauses, saves the picture as `look-3.png` beside the log, and writes a line that says everything by itself: world, tick, view, colors, the thing we follow, and the rule (Dani: nobody should have to read the lines around it). The picture only has the canvas, on a plain background. The button is over the picture at the top right, so that all others stay where visitors have them (tried by Dani on the iPhone, fits well), and the note stays beside it for 4 seconds. It also copies `(look: 3)`, so that Dani only has to paste it into the chat (his idea, 2027-01-02). Browsers allow this only with HTTPS or on localhost, so on a phone the note just tells the number. Rejected: a mode to switch on and off, it would be forgotten; a QR code for the address, a bookmark does it because the address stays the same.
* **A new kind of event is one line:** `log("anything", { a: 1 })`. The server does not know the kinds. Also `console.log()` and errors get there.
* **Only our server switches it on**, with a tag it adds to the page. The public player and the one from disk never send anything (checked by `pls player`).
* **`repeats=11599+2048`** in a paused line means that the world has begun to repeat, at tick 11599 with a period of 2048. The ticks in the log are those that are shown, so they go back to 11599 each time.
* The page brings the time of the server along, because the clock of a phone may be wrong. At first each event told its age instead, but the first message took 0.1 s longer than the second, so the times were not in order. The server takes at most 20 MB per name, and only from its own pages.

| Rejected | Why |
|---|---|
| JSON lines | harder to read than a table (Dani), and nothing in there is nested |
| the name of the device as folder | has to be guessed, and says less than a name we choose (Dani) |
| each tick, each movement of the mouse | slows down, and the ticks can be calculated |

### Slow again on the iPhone, but not our fault (2026-12-30)

`smokers` at size 512 ran at 19 to 33 ticks per second from the first second on, also after loading the page again, and after a moment in the background. After Dani had closed all apps, Safari among them, it was fast. The same phone, page and code, average milliseconds each time:

| | `alive` | `follow` | `paint` | `read` | TPS |
|---|---|---|---|---|---|
| before | 5 to 8 | 14 to 37 | 1.0 | 2 to 23 | 19 to 33 |
| after closing all apps | 0.1 to 0.5 | 2 to 4 | 0.1 to 0.4 | 4 to 10 | 50 |

* **What helps: close all apps**, or perhaps only Safari, which was not tried alone.
* Why is not known. It was neither the energy saving mode nor heat (90 % battery, not warm). The two calculations on the CPU did not get slower by the same factor (about 15 and 5), which does not look like a slower processor. Perhaps Safari no longer translated our code into fast machine code; only a guess.
* Reading all cells for marks and cycles (`read`) was the first suspect, and wrong: about 5 % of the time.
* The log now says `slow` and `fast` when the speed falls below 80 % of what was chosen, or comes back.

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
* **Clicking on something that moves was hard** (Dani). Calculated for small moving things in `smokers`, if the click goes to where they were 200 ms ago (an assumption), zoomed in 4 times: with 12 pixels, 89 % of the clicks found nothing. With 60 it is 1 %, and 72 % hit the right thing at 25 ticks per second, but only 38 % at 50; the others hit a neighbor. So what counts is also where things were when the button went down, not when it came up. And moving the mouse by less than 20 pixels within 250 ms is no dragging. Dani then hit 10 of 10, so the calculation was too pessimistic. An idea if it is ever needed: a frame around the thing under the mouse before the click.
* The view does not jump to the middle of the thing at each tick, because a thing that changes its shape would shake the whole world. It learns the speed (alpha-beta filter), so it does not stay behind what moves steadily. After a click it needs some ticks to learn it.
* Smokers still fidgeted (Dani), so the view follows large bodies half as fast: it trembles by 0.13 instead of 0.26 cells per tick, and is 2.6 instead of 1.8 cells away from the middle of the frame on average (only 4 bodies in `smokers`, 100 ticks, 2026-12-29). Rejected: following the center of mass instead of the middle of the frame. Alone it only gives 0.21, together 0.10, too little for more code. The frame shows how large the thing is at this tick, so it goes on fidgeting.
* It costs nothing with the colors "Things", "Kinds" and "Story", which follow all things anyway: `smokers` at size 512 still runs at 50 ticks per second. With the colors of ancestry the player follows things only as long as one is chosen.
* With the colors of ancestry, going back to a mark from before the click lets the thing go: nobody knows any more which one it was.

## The controls (2026-12-29)

Dani chose them from previews before they were built.

| What | Why |
|---|---|
| first row: time and view; second: what you see; third: the rule, folded away behind 🧬 | what is used together stands together, what is rarely used is not in the way. The size stays in the second row: it is often changed. A broken rule in a link opens the third row, otherwise nobody would see the complaint |
| header in panels of fixed width | a line of text jumped with each number that changed |
| the legend stands over the picture and lets clicks through | in a row with the controls it looked like buttons. It takes its colors from the code that paints, so it cannot be wrong |
| below 1180 pixels, what we know about the followed thing lies over the picture | there is no room in the header, and a second row would move the picture when a thing is clicked on |
| below 760 pixels (a phone) long sliders in rows of their own, no legend at first, only the last event of a dead thing | little room. The width is in `main.css` and in `settings.ts` |

Rejected: a button with an arrow to fold the rule away, it looked like a list to choose from.

## The tick slider shows the whole story (2026-12-30)

Dani's idea: if we know when a world repeats, the slider can have an end, like a video, and jump back there. He chose the look from a preview.

| What | Meaning |
|---|---|
| blue, light gray, dark gray | up to here; already calculated, so we can go there; not calculated yet, so we cannot |
| yellow line, hatched behind it | from here on the world repeats itself. Yellow like the text in the header; red looked like a warning |
| end unknown | the slider ends where we have been, as before. When the player finds the cycle by itself, it changes to the other look |

* **The world never jumps.** It goes on and on, only the tick that is shown goes back (`World.storyTick`), because all cells are the same there. So things keep their colors and what is known of them. `World.tick` counts on, for whatever follows things.
* **It no longer pauses when it repeats**, only when nothing will ever move again (a period of 1; provisional, by Claude): a running world with a tick that stands still would look broken.
* **When the worlds of the hall of fame repeat** is in `web/player/src/cycles.json`, for each size, found by the player itself: `node tools/player/cycles.ts 20` adds what is missing, with 20 seconds for each. On the GPU this is much faster than in Python, which got the same results in all 73 cases it finished. Still unknown (2026-12-30), and up to which tick we looked: `smokers` 139,000, `footbridge` 124,000 and `pyramids` 133,000 at size 512; `roadworks` 265,000 and `footbridge` 287,000 at 256; six worlds at 1024, up to at least 55,000. It depends on the size and may take long, so some are unknown. The player still looks for itself and never jumps back because of the file.
* **Fast forward** only works to where the world is already calculated, see buffering below.
* **The world stands still only while the slider is held**, and goes on from there, like a video and like the buttons beside it (Dani). Before, touching the slider paused it. Who wants to look at a moment keeps the button of the mouse pressed. A paused world stays paused.
* **TPS is not red for a second in which the world stood still**, as this says nothing about its speed.
* **The slider goes to the closest mark**, but at least to the next one, so that the mouse wheel and the arrow keys work.

**Marks are packed**, or `creatures` at size 512 would have forgotten its big bang long before its end at 13,647: until then a mark took 4 bytes per cell, 1 MB at that size, and the oldest ones were forgotten after 100 MB. Measured at size 512, with Kinds and fade:

| World | Before | Packed by `packed-cells.ts` | By the browser (deflate) |
|---|---|---|---|
| `smokers`, tick 1000 | 1024 KB | 408 KB | 194 KB |
| `loom`, tick 1000 | 1024 KB | 330 KB | 177 KB |
| `creatures`, tick 3000 | 1024 KB | 39 KB | 19 KB |

* **Why not the browser:** `CompressionStream` does not answer at once, and going back would have to wait for it everywhere. Ours takes 2 to 7 ms to pack and 1 to 2 to unpack, once per mark; 30 and 5 ms at size 1024.
* Rejected: only joining equal cells in a row. Trails fade from cell to cell, so `loom` became larger than before.
* **If 100 MB are still not enough, every second mark goes**, not the oldest ones, and new ones are set as rarely. So they always reach back to the big bang.
* What is known of the things is not counted in the 100 MB, about 0.3 MB per mark at size 1024.

### Buffering (2026-12-30, an experiment)

Dani's idea, also the option beside "Fade": the player calculates the world ahead, like a video that loads. `world/lookahead.ts` has a second copy of the world, works for 5 ms whenever it has rested at least as long, and leaves a mark every 50 ticks in the same history.

* **It finds the end of every world with a short story by itself**, also of random ones (🎲). Then the slider changes to the whole story.
* **Without a known end, the slider goes up to tick 20,000** and gives up there. Otherwise its knob would creep to the left while the end runs away. When the world itself gets there, the slider sticks to the right, as without buffering. Provisional, by Claude.
* **Only up to size 512**, larger worlds need all the time for themselves. Off by default on phones, because of the battery. The default depends on the device, so it is only in the address if somebody has chosen it, like the legend.
* **While the slider is held, only the cells are shown**, in white. The buffer paints without the colors of Ancestry, or the donut of `creatures` became green (Dani): its full area is green there, and Fade left a dark rest of it for ever (until later that day, see below). The buffer knows nothing of things, so the player has to look back 300 ticks after a jump: up to 0.9 seconds for `smokers` at 512, 0.3 for `creatures`. It does so when the slider is released.
* **Fade now ends in black** (Dani saw rings on the donut of `dandelion` that never went away, 2026-12-30). A trail loses 3 % per tick, but colors are whole numbers up to 255, and 16 * 0.97 was rounded to 16 again. So every cell that had ever lived stayed a bit brighter, up to 16 of 255, since 2020. Half a step less per tick solves it: gone after 68 ticks, before it stood still after 65.
* **Our own marks replace those of the buffer** once we get there, because they have the right colors, and the things are known.
* **The end is only believed when we get there**: the header does not say that the world repeats before it does.
* **Somebody who jumps ahead leaves out ticks**, so the player may notice a cycle late. It takes over what the buffer found, and looks for the start by halving instead of only just before.

Measured on the PC with Kinds and fade as a donut, for 10 seconds each:

| World | Ticks per second, without and with | 99 % of the ticks come within, without and with | Buffer: ticks per second |
|---|---|---|---|
| `creatures` 512 | 50, 50 | 24 to 29 ms, 30 to 33 ms | 1,600, at its end (13,647) after about 9 s |
| `smokers` 512 | 50, 50 | 25 to 30 ms, 31 to 38 ms | 1,400 |
| `smokers` 256 | 50, 50 | 24 to 25 ms, 29 to 31 ms | 3,900, at its end (19,798) after about 5 s |

At the moment it finds the end, the world stands still once for 0.1 to 0.2 seconds. Before, it was up to 0.5: to find the period, it calculated the whole cycle again.

### The dice finds worlds worth a look (2026-12-31)

Dani: "a lot of junk". Until then 🎲 rolled each entry of the rule independently, and about one rule in 250 is worth a look. Now it goes on rolling until it has one: with room, a story of at least 1,000 ticks, and no stripes around the world. It is the judgement of `pls search`, in TypeScript (`world/judge.ts`, `bands.ts`, `random-rule.ts`, on `bare-world.ts`). This is the first part of the core that player and tools shall share, see "Only TypeScript, without Python?" in [search.md](search.md).

* **In up to four threads** (`dice.ts`, Web Workers), two cores stay free. The world on the screen goes on at full speed meanwhile (50 of 50 ticks per second, `smokers` at 512).
* **The first click takes 1 to 3 seconds**, measured 8 times: 0.9 to 3.1, half of them below 1.3. The dice turns until then. After that a few worlds are kept ready, so usually the next one comes at once. The threads only start with the first click, and rest once four worlds are ready.
* **Large over the picture, at the bottom right** (Dani, from three previews): for somebody new it is the most exciting button. Rejected: small beside the list of worlds, easily missed; there with the text "New world", it would be the only button with a text.
* **It always turns to the end**, also if a world is ready. Without that, Dani would have taken it for a bug from the second click on. Then it is quicker, 0.25 instead of 0.6 seconds (Dani).
* **It always starts with the inv bang**, whatever was chosen before, because the verdict only holds for that. Until then, another start or a density gave any random rule: a trap for somebody who came from a world with a big bang. The density is gone, nothing else used it. Rejected: a second button 🎰 for any rule, nobody needs it and it confuses (Dani).
* **A rolled world runs at once**, also if the one before was paused, for example after 🙋 (Dani).
* **Whoever chooses another world while it rolls keeps that**, the find waits for the next click.
* **The threads are part of `player.js` as text**: a page opened from disk must not load a worker from a file. So `pls build` bundles them first.
* **Python is the proof:** `tests/data/verdicts.json` has rules with their verdicts, `pls check` and `pls player` compare both sides with it. When it was built, all of 1,819 random rules got the same verdict.
* **For Dani, 50 of his first 61 rolls came at once**, the others within 0.7 to 2.0 seconds (from the log of `pls serve`). In the invisible browser of our checks it sometimes takes 4 to 17 seconds, at other times 1 to 3; why is not known. Neither the load of the PC nor its clock speed explain it.
* Not measured: phones.

## What a link says (2026-12-30)

**What the link says counts. What it leaves out is as the user chose it before. If they never did, it is the default.** This is the only rule, without exceptions for certain links (Dani and Claude).

| Group | What | In the address | Remembered by the browser |
|---|---|---|---|
| world: what do I see? | `name` for a world of the hall of fame, `rule` and `initial` for all others (there, `name` is only a title) | always | no. Without a world in the link: `smokers` |
| look: how do I see it? | `size`, `view` (`donut` or `square`), `colors`, `fade` (`1` or `0`), `speed` (ticks per second) | always, the player completes it | yes, what the user changes. Defaults: 512, donut, Kinds, fade, 50 |
| panels and power | `legend`, `showrule`, `buffering` (`1` or `0`) | only if somebody chose them, because the default depends on the device | yes, too |
| moment: when and where? | `tick`, `x`, `y`, `width`, `height` | only in links from `pls view`, until the world is reset | no |

* **A link does not change what the browser remembers**, only the user does. So one look at a link of somebody else does not spoil the own settings.
* **Links of the hall of fame, the finds and `pls view` say nothing about the look, except for the size.** So all of them open as last chosen, for example as a square for examining the finds of a night (Dani). Only a link to an area is always a square, because the donut cannot show an area.
* **The size belongs to the look** (Dani, 2026-12-30): choosing another world keeps it. Before, each world had its own, and beside `smokers` at 512 all others looked unfairly coarse. The size in `data/worlds/` is for Python only. The browser does not remember sizes above 4096, otherwise every visit might freeze.
* **⚠️ marks sizes above 1024** (Dani, 2026-12-30), which do not reach 50 ticks per second. Before it was above 4096, from the time without colors. Measured on the PC with `smokers` and Kinds at 2048: 34 during the big bang, 20 from tick 1200 on; with Ancestry 50.
* **The links in the hall of fame keep their size**, because the texts and numbers there are about it (Dani). They lead to the public player, by name (2027-01-02): relative links to `index.html` showed its source code on GitHub.
* **A name is enough** (Dani, 2026-12-30): `?name=creatures&size=512`. With another rule or start, the address says both and the name is gone. If a link has a rule and a name, the rule counts. So a name must never get another rule, `tests/data/famous-names.json` guards that, with a checksum of each world (since 2027-01-01; before, it was a copy of the rule). A name that nobody knows is told on the page.
* **Links with a rule but without a size** still mean 256, see below: the only exception, for old links.
* **The speed is in ticks per second**, not the position of the slider, so that links stay right when the steps of the slider change.
* **An empty address stays empty** as long as everything is as on the first visit, so that it can become a bookmark (Dani). With the first change it says everything.
* **The button 💥 empties both**, the address and what the browser remembers: exactly what somebody sees who comes from GitHub for the first time (Dani). The page is loaded again, so the browser can go back to the world before, but the settings are gone. 💥 like the big bang; a broom 🧹 looked like a paintbrush beside the colors.
* **The price:** a bookmark keeps the look of the day it was made.

Rejected on the way, all on 2026-12-30:

| What | Why not |
|---|---|
| only the address, nothing remembered | every find of a night would open as a donut again |
| the look only in the browser, and a button that copies a complete link | browsers have a button for sharing, which takes the address; two that share different things are a trap (Dani) |
| the empty link always with the defaults | who comes back from GitHub would lose their settings each time (Dani) |
| a house that shows the beginning, but keeps the settings | sounds like navigation, and there would be no way to get rid of them (Dani) |
| buttons with words, "Share" and "Defaults" | all others have icons, they looked like inputs (Dani) |

## More love for the player (since 2026-12-29)

Wishes by Dani and ideas by Claude, one after the other. What can be seen is provisional until Dani has tried it.

| What | State |
|---|---|
| known mistakes: tick slider while running, "Fade" off on the first visit, mutate, `labelCount` | done |
| space also around the square (Dani) | done, only outside of the world: the world itself shows the truth |
| without parameters in the link, start with the donut (Dani) | done. Starts with `smokers` (`FIRST_WORLD` in `hall-of-fame.ts`) and the colors Kinds; before it was `creatures` as big bang, a green donut. Dani compared it with `creatures` as inv bang and chose `smokers`: best at size 512 with fade. At first the big bang ran at about 20 ticks per second and was orange, now at 50 and white |
| the button for donut and square shows where it leads to (Dani) | done: a black square while the donut is shown. It always showed a donut, which was confusing |
| what a link leaves out | is still 256, big bang and `creatures`, whatever the first world is. Otherwise old links would lead to other worlds |
| choose the worlds of the hall of fame (Dani) | done, a list in the second row. A world is recognized by rule and start, not by size |
| the checks in TypeScript, too (Dani) | done, in `tools/player/`. Compared with the old `player.mjs`: the same 80 messages, and the same 19 complaints about players broken on purpose in 16 ways |
| click on a thing and follow it, the view goes with it | done, see "Following a thing". The one Dani likes most. The click that turned a pattern red was meant for this, but was too primitive and never worked well (Dani), so it is gone |
| click on a thing on the donut | done, see "Following a thing" |
| the big bang comes together in the middle of the front of the donut (Dani, 2027-01-01) | done: at the start, the skin is rolled by a sixteenth of the world (`START_ROLL` in `donut.ts`), so that the edge of the square faces us exactly. Before, it was at the lower rim, seen at an angle. The square stays as it was |
| tidy up the controls, a legend for the colors | done, see "The controls" |
| what a picture looks like in the address, too, so that a link shows everybody the same (Dani, 2026-12-29) | done, see "What a link says" |
| coordinates under the mouse, to show Claude a spot | dropped (2026-12-30): rule, size and tick would still be missing. Instead, see "The log" |
| tick and area in the address while paused, to show friends a moment | idea |
| following a thing with the finger on a phone | not checked on purpose yet; `pls serve` shows the player there |
