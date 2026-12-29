// Noticing when a world repeats.

import fs from "node:fs";
import path from "node:path";
import { type Browser, waitFor } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER, ROOT } from "../paths.ts";
import type { Report } from "../report.ts";

// How the world of this scene repeats at this size, calculated in Python
const SCENE = path.join(ROOT, "data", "scenes", "oncoming-traffic.json");
const CYCLE = { size: 128, start: 316, period: 384 };
const CHECK_TICKS = 16; // the player looks this often

export async function checkCycle(browser: Browser, report: Report): Promise<void> {
    const scene = JSON.parse(fs.readFileSync(SCENE, "utf-8")) as { initial: string, rule: string };
    const link = `${PLAYER}?size=${CYCLE.size}&initial=${scene.initial}&rule=${scene.rule}`;
    const look = () => inPage(browser, ({ player, element }) => {
        player.updateStatus();
        return { tick: player.world.tick, text: element("outCycle").value };
    });
    const text = `repeats every ${CYCLE.period} ticks since tick ${CYCLE.start}`;
    const first = Math.ceil((CYCLE.start + CYCLE.period) / CHECK_TICKS) * CHECK_TICKS;

    await browser.open(`${link}&tick=${first - 1}`);
    const before = await look();
    report(before.text == "" && before.tick == first - 1, "before a world repeats, nothing is shown");
    await browser.open(`${link}&tick=${first + 5}`);
    const linked = await look();
    report(linked.text == text && linked.tick == first + 5, "start and period of a cycle are exact");

    await browser.open(link);
    await inPage(browser, ({ choose }) => choose("rngSpeed", 9));
    const isPaused = () => inPage(browser, ({ player }) => player.paused);
    await waitFor(isPaused);
    const played = await look();
    report(played.text == text && played.tick == first, "a running world pauses when it repeats");
    await inPage(browser, ({ click }) => click("btnPause"));
    const later = first + CYCLE.period + CHECK_TICKS;
    await waitFor(() => inPage(browser, ({ player }, later) => player.world.tick > later, later));
    report(!(await isPaused()), "but only once");
    const again = await inPage(browser, ({ player, element, click }) => {
        if (player.paused) {
            click("btnPause");
        }
        click("btnResetWorld");
        while (!player.paused) {
            player.step(1);
        }
        click("btnResetWorld");
        player.updateStatus();
        return { paused: player.paused, text: element("outCycle").value };
    });
    report(!again.paused && again.text == "", "and the next world runs again");
}
