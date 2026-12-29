// How fast the real player is, in an invisible Chrome or Edge, and where the time goes.
//
// pls bench [NAME]              only the benchmarks with this text in their name
// pls bench --compare COMMIT    also the player of this commit, on the same computer at
//                               the same time. From f63c026 on, before there are no "Kinds"
//
// Milliseconds per tick, each drawn once as when somebody watches, until the GPU is done.

import fs from "node:fs";
import path from "node:path";
import { type Browser, openBrowser } from "./browser.ts";
import { inPage } from "./page.ts";
import { PLAYER, ROOT } from "./paths.ts";
import { unpack } from "./unpack.ts";

const PROFILE = path.join(ROOT, "build", "player-bench-profile");
const FOLDER = path.join(ROOT, "build", "player-bench");
const WORLD = path.join(ROOT, "data", "worlds", "invbang", "smokers.json");

const SPEED = 5; // on the slider, 50 ticks per second
const PLAY_MS = 2000; // how long the player runs by itself, to count its ticks

interface Benchmark {
    name: string;
    size: number;
    start: number; // tick
    ticks: number; // how many are measured
    colors: string;
}

// The big bang of smokers fills the world up to tick 300 at size 512, 600 at 1024.
const BENCHMARKS: Benchmark[] = [
    { name: "512-bang", size: 512, start: 0, ticks: 300, colors: "kinds" },
    { name: "512-later", size: 512, start: 2000, ticks: 300, colors: "kinds" },
    { name: "1024-bang", size: 1024, start: 0, ticks: 600, colors: "kinds" },
    { name: "1024-later", size: 1024, start: 2000, ticks: 300, colors: "kinds" },
    { name: "1024-later-ancestry", size: 1024, start: 2000, ticks: 300, colors: "ancestry" },
];

interface Times { // ms per tick
    total: number;
    slowest: number; // 95 % of the ticks are faster
    read: number; // getting the cells from the GPU, and waiting until it has calculated them
    follow: number; // finding the things
    draw: number; // on the canvas, and waiting until the GPU has done everything
    ticksPerSec: number; // when it runs by itself
}

await main(process.argv.slice(2));

async function main(args: string[]): Promise<void> {
    const compareAt = args.indexOf("--compare");
    const [commit] = compareAt < 0 ? [] : args.splice(compareAt, 2).slice(1);
    const benchmarks = BENCHMARKS.filter(({ name }) => name.includes(args[0] ?? ""));
    if (args.length > 1 || args[0]?.startsWith("-") || (compareAt >= 0 && !commit)) {
        return fail("usage: [NAME] [--compare COMMIT]");
    }
    if (benchmarks.length == 0) {
        return fail(`no benchmark with "${args[0]}" in its name: ${BENCHMARKS.map(({ name }) => name).join(", ")}`);
    }
    const versions = [{ version: "now", page: PLAYER }];
    if (commit) {
        versions.unshift({ version: commit, page: await unpack(commit, FOLDER) });
    }
    const browser = await openBrowser(PROFILE);
    try {
        console.log(row("benchmark", ["version", "ms/tick", "slowest", "read", "follow", "rest", "draw", "ticks/s"]));
        console.log(row("-".repeat(20), Array<string>(8).fill("-".repeat(8))));
        for (const benchmark of benchmarks) {
            for (const { version, page } of versions) {
                const { total, slowest, read, follow, draw, ticksPerSec } = await measure(browser, page, benchmark);
                console.log(row(benchmark.name, [version.slice(0, 8),
                    ...[total, slowest, read, follow, total - read - follow - draw, draw].map(ms => ms.toFixed(1)),
                    ticksPerSec.toFixed(0)]));
            }
        }
        console.log(`
slowest: 95 % of the ticks are faster    read: cells from the GPU, with waiting for it
follow: finding the things               rest: painting them, marks, noticing cycles
draw: on the canvas, with waiting        ticks/s: when it runs by itself, 50 are wanted`);
        if (browser.exceptions.length > 0) {
            fail(browser.exceptions.join("\n"));
        }
    } finally {
        await browser.close();
    }
}

async function measure(browser: Browser, page: string, { size, start, ticks, colors }: Benchmark): Promise<Times> {
    const { rule, initial } = JSON.parse(fs.readFileSync(WORLD, "utf-8")) as { rule: string, initial: string };
    await browser.open(`${page}?size=${size}&initial=${initial}&rule=${rule}&tick=${start || 1}`);
    const times = await inPage(browser, ({ player, click, choose, check }, { start, ticks, colors, speed }) => {
        choose("rngSpeed", speed);
        choose("cbxColors", colors);
        check("cbxFade", true);
        if (start == 0) {
            click("btnResetWorld");
        }
        const { gl } = player;
        const pixel = new Uint8Array(4);
        const readPixels = gl.readPixels.bind(gl);
        // reading is the only way to wait: in Chrome, gl.finish() returns at once
        const waitForGpu = () => readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        // replaces a method by one that also adds its time to a part
        const spent = { read: 0, follow: 0, draw: 0 };
        const watch = <Name extends string>(object: Record<Name, (...args: never[]) => unknown>, method: Name,
            part: keyof typeof spent) => {
            const original = object[method] as (...args: unknown[]) => unknown;
            object[method] = function (this: unknown, ...args: unknown[]) {
                const start = performance.now();
                const result = original.apply(this, args);
                spent[part] += performance.now() - start;
                return result;
            };
        };
        watch(gl, "readPixels", "read");
        watch(player.ThingFollower.prototype, "advance", "follow");

        const totals: number[] = [];
        waitForGpu();
        for (let i = 0; i < ticks; i++) {
            const start = performance.now();
            player.step(1);
            const stepped = performance.now();
            player.render();
            waitForGpu();
            const end = performance.now();
            spent.draw += end - stepped;
            totals.push(end - start);
        }
        const total = totals.reduce((a, b) => a + b) / ticks;
        const slowest = totals.sort((a, b) => a - b)[Math.floor(0.95 * ticks)];
        return { total, slowest, read: spent.read / ticks, follow: spent.follow / ticks, draw: spent.draw / ticks };
    }, { start, ticks, colors, speed: SPEED });
    return { ...times, ticksPerSec: await play(browser) };
}

// how many ticks per second there are when the player runs by itself
async function play(browser: Browser): Promise<number> {
    const press = () => inPage(browser, ({ player, click }) => {
        click("btnPause");
        return { tick: player.world.tick, time: performance.now() };
    });
    const start = await press();
    await new Promise(resolve => setTimeout(resolve, PLAY_MS));
    const end = await press();
    return (end.tick - start.tick) / (end.time - start.time) * 1000;
}

function row(name: string, cells: string[]): string {
    return [name.padEnd(20), cells[0].padEnd(8), ...cells.slice(1).map(cell => cell.padStart(8))].join("  ");
}

function fail(message: string): void {
    console.error(message);
    process.exitCode = 1;
}
