// When do the worlds of the hall of fame repeat? Writes web/player/src/cycles.json,
// for the end of the tick slider. The real player looks for it, on the GPU, which is
// much faster than Python; tests/test_cycles.py compares some of them.
//
// node tools/player/cycles.ts [SECONDS] [--again]
// SECONDS for each world and size, by default 20. Only looks for what is missing in the
// file, or with --again for everything.

import fs from "node:fs";
import path from "node:path";
import { openBrowser } from "./browser.ts";
import { inPage } from "./page.ts";
import { PLAYER, ROOT } from "./paths.ts";

type Cycles = Record<string, Record<string, { start: number, period: number }>>; // name -> size

const FILE = path.join(ROOT, "web", "player", "src", "cycles.json");
const PROFILE = path.join(ROOT, "build", "player-cycles-profile");
const SIZES = [16, 32, 64, 128, 256, 512, 1024];
const DEFAULT_SECONDS = 20;
const TICKS_AT_ONCE = 1000;

await main(process.argv.slice(2));

async function main(args: string[]): Promise<void> {
    const isAgain = args.includes("--again");
    const seconds = Number(args.find(arg => arg != "--again") ?? DEFAULT_SECONDS);
    const cycles = isAgain ? {} : JSON.parse(fs.readFileSync(FILE, "utf-8")) as Cycles;
    const browser = await openBrowser(PROFILE);
    try {
        await browser.open(PLAYER);
        const names = await inPage(browser, () =>
            [...(document.getElementById("cbxFamous") as HTMLSelectElement).options].map(({ value }) => value).filter(name => name));
        for (const size of SIZES) {
            for (const name of names.filter(name => !cycles[name]?.[size])) {
                // with these colors, nobody has to follow the things
                await browser.open(`${PLAYER}?name=${name}&size=${size}&colors=ancestry`);
                const { cycle, tick } = await inPage(browser, ({ player, click }, { seconds, ticks }) => {
                    if (!player.paused) {
                        click("btnPause");
                    }
                    const end = performance.now() + 1000 * seconds;
                    while (!player.world.cycle && performance.now() < end) {
                        player.step(ticks);
                    }
                    return { cycle: player.world.cycle, tick: player.world.tick };
                }, { seconds, ticks: TICKS_AT_ONCE });
                console.log(name.padEnd(12), String(size).padStart(4), " ",
                    cycle ? `from ${cycle.start}, every ${cycle.period}` : `not until ${tick}`);
                if (cycle) {
                    (cycles[name] ??= {})[size] = cycle;
                    write(cycles, names);
                }
            }
        }
        if (browser.exceptions.length > 0) {
            throw Error(browser.exceptions.join("\n"));
        }
    } finally {
        await browser.close();
    }
}

// one line for each world
function write(cycles: Cycles, names: string[]): void {
    const lines = names.filter(name => cycles[name]).map(name => {
        const sizes = Object.entries(cycles[name]).map(([size, { start, period }]) =>
            `"${size}": { "start": ${start}, "period": ${period} }`);
        return `    "${name}": { ${sizes.join(", ")} }`;
    });
    fs.writeFileSync(FILE, `{\n${lines.join(",\n")}\n}\n`);
}
