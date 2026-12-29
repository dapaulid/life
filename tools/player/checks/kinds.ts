// The colors by kind, with things made by hand, so that we know what they do. No rule
// is needed: the player only follows what it is shown.

import fs from "node:fs";
import path from "node:path";
import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER, ROOT } from "../paths.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

const COLORING = path.join(ROOT, "web", "player", "src", "coloring.json");

type Thing = [x: number, y: number][]; // its cells

export async function checkKinds(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const seen = await inPage(browser, ({ player, packAlive, applyStrokes, colorOf }) => {
        const SIZE = 128, ALIVE = 0x01FFFFFF, WHITE = 0xFFFFFF;
        const rectangle = (left: number, bottom: number, width: number, height: number): Thing =>
            Array.from({ length: width * height }, (_, i) => [left + i % width, bottom + Math.floor(i / width)]);
        // what is alive at a tick -> the color of the first cell of each thing, at each tick
        const watch = (thingsAt: (tick: number) => Thing[], ticks: number) => {
            const follower = new player.ThingFollower(SIZE, -1, packAlive(new Uint32Array(SIZE * SIZE)));
            return Array.from({ length: ticks }, (_, tick) => {
                const spots = thingsAt(tick).map(thing =>
                    thing.map(([x, y]) => (x & (SIZE - 1)) + (y & (SIZE - 1)) * SIZE));
                const state = new Uint32Array(SIZE * SIZE);
                for (const spot of spots.flat()) {
                    state[spot] = ALIVE;
                }
                follower.advance(tick, packAlive(state));
                applyStrokes(state, follower.paint("kinds"));
                return spots.map(([first]) => colorOf(state[first]));
            });
        };
        const areDifferent = (colors: number[]) => new Set(colors).size == colors.length;
        const areSame = (colors: number[]) => new Set(colors).size == 1;

        const resters = watch(tick => [
            rectangle(60, 60, 2, 2),
            tick % 2 == 1 ? rectangle(70, 60, 3, 1) : rectangle(71, 59, 1, 3),
        ], 24);
        // each one alone, because they would meet when they cross the edge
        const directions = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
        const movers = directions.map(([dx, dy]) => watch(tick =>
            [rectangle(64 + dx * (50 + tick), 64 + dy * (50 + tick), 2, 1)], 24).flat());
        const first = [...resters[0], ...movers.map(colors => colors[0])];
        const [resting, blinking] = resters[23];
        const moving = movers.map(colors => colors[23]);
        const last = [resting, blinking, ...moving];

        // two bodies touch at tick 30, and part for good from tick 40 on
        const bodies = watch(tick => [
            rectangle(20, 20, 5, 4),
            rectangle(tick == 30 ? 27 : 28 + Math.max(0, tick - 40), 20, 4, 4),
        ], 60);
        // the full area with a hole, and something in the hole
        const [full, inside] = watch(() => [
            rectangle(0, 0, SIZE, SIZE).filter(([x, y]) => Math.max(Math.abs(x - 64), Math.abs(y - 64)) > 20),
            rectangle(62, 62, 5, 5),
        ], 2)[1];
        const shrinking = watch(tick => [rectangle(20, 20, tick < 8 && tick % 2 == 0 ? 8 : 7, 2)], 40).flat();

        return {
            isNewUnsettled: areSame(first) && !last.includes(first[0]),
            isResting: resting == blinking && !moving.includes(resting),
            isMoving: areDifferent(moving) && movers.every(colors => areSame(colors.slice(1))),
            isBodyApart: areDifferent(bodies[29]) && !bodies[29].some(color => [...first, ...last].includes(color)),
            isCalm: areSame(bodies[31]) && bodies[30][0] == bodies[31][0],
            isOwnLater: areDifferent(bodies[59]),
            isFullWhite: full == WHITE && inside != full,
            isStillBody: areSame(shrinking.slice(0, 8)) && shrinking[39] == resting,
        };
    });
    report(seen.isNewUnsettled, "by kind, what is small and new has one color, until a shape comes back");
    report(seen.isResting, "what rests has one color, also if it blinks");
    report(seen.isMoving, "each direction has another one, also across the edge");
    report(seen.isBodyApart, "large bodies have their own");
    report(seen.isCalm && seen.isOwnLater, "bodies that touch only change color when they stay apart");
    report(seen.isFullWhite, "the full area of a big bang is white, what is born in its hole is not");
    report(seen.isStillBody, "a body does not flicker when it is a little smaller at times, only later it is none");
}

// The player searches with shortcuts for cells that belong together. Here without any.
export async function checkGroups(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const { reach } = JSON.parse(fs.readFileSync(COLORING, "utf-8")) as { reach: number };
    const differences = await inPage(browser, ({ player, isAlive, packAlive, idsOf }, reach) => {
        const SIZE = 64;
        const groupsOf = (state: Uint32Array) => {
            const groups = new Uint32Array(state.length);
            let count = 0;
            state.forEach((cell, first) => {
                if (!isAlive(cell) || groups[first] != 0) {
                    return;
                }
                groups[first] = ++count;
                const found = [first];
                for (const spot of found) { // grows while we go through it
                    for (let dy = -reach; dy <= reach; dy++) {
                        for (let dx = -reach; dx <= reach; dx++) {
                            // SIZE is a power of 2, so spot + dx stays in its row
                            const x = (spot + dx) & (SIZE - 1), y = (Math.floor(spot / SIZE) + dy) & (SIZE - 1);
                            const other = x + y * SIZE;
                            if (isAlive(state[other]) && groups[other] == 0) {
                                groups[other] = count;
                                found.push(other);
                            }
                        }
                    }
                }
            });
            return groups;
        };
        // from single cells to a full world; in between, things reach around it
        return [0.01, 0.02, 0.03, 0.04, 0.05, 0.1, 0.5, 0.9, 1].filter(density => {
            const state = new Uint32Array(SIZE * SIZE).map(() => Math.random() < density ? 0x01FFFFFF : 0);
            const follower = new player.ThingFollower(SIZE, 0, packAlive(state));
            return idsOf(follower, SIZE).join() != groupsOf(state).join();
        });
    }, reach);
    report(differences.length == 0, "what belongs together is found as by a simple search");
}

// A single cell steps across the edge: only there the player can see that it is still
// the same thing.
export async function checkEdges(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const isSame = await inPage(browser, ({ player, packAlive }) => {
        const SIZE = 64;
        const step = (from: [number, number], to: [number, number]) => {
            const cellAt = ([x, y]: [number, number]) => {
                const state = new Uint32Array(SIZE * SIZE);
                state[y * SIZE + x] = 0x01FFFFFF;
                return packAlive(state);
            };
            const follower = new player.ThingFollower(SIZE, 0, cellAt(from));
            const id = follower.idAt(...from);
            follower.advance(1, cellAt(to));
            return id != 0 && follower.idAt(...to) == id;
        };
        const last = SIZE - 1;
        return step([last, 5], [0, 5]) && step([0, 5], [last, 5]) && step([5, last], [5, 0]) &&
            step([5, 0], [5, last]) && step([last, last], [0, 0]) && !step([5, 5], [7, 5]);
    });
    report(isSame, "what steps across the edge is still the same thing");
}

// The GPU packs and paints the cells. Here the same without it, also in a world so
// tiny that a row does not fill a pixel of the packed cells.
export async function checkPainting(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    for (const size of [16, 64]) {
        await browser.open(linkTo({ ...world, size, start: "random" }));
        const isSame = await inPage(browser, ({ player, click, choose, packAlive, applyStrokes }, size) => {
            if (!player.paused) {
                click("btnPause");
            }
            return (["things", "kinds", "story"] as const).every(mode => {
                choose("cbxColors", mode);
                click("btnResetWorld");
                const state = player.getCurrentState();
                const follower = new player.ThingFollower(size, 0, packAlive(state));
                for (let tick = 1; tick <= 40; tick++) {
                    player.step(1);
                    const seen = player.getCurrentState(), expected = seen.slice();
                    follower.advance(tick, packAlive(seen));
                    applyStrokes(expected, follower.paint(mode));
                    if (seen.join() != expected.join()) {
                        return false;
                    }
                }
                return true;
            });
        }, size);
        report(isSame, `the GPU gives each cell the color of its thing, size ${size}`);
    }
}
