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
const CYCLES = path.join(ROOT, "web", "player", "src", "cycles.json");
const CHECK_TICKS = 16; // the player looks this often

export async function checkCycle(browser: Browser, report: Report): Promise<void> {
    const scene = JSON.parse(fs.readFileSync(SCENE, "utf-8")) as { initial: string, rule: string };
    const link = `${PLAYER}?size=${CYCLE.size}&initial=${scene.initial}&rule=${scene.rule}`;
    const look = () => inPage(browser, ({ player, element }) => {
        player.updateStatus();
        return { tick: player.world.storyTick, shown: element("outTick").value, text: element("outCycle").value };
    });
    const text = `repeats every ${CYCLE.period} ticks since tick ${CYCLE.start}`;
    const first = Math.ceil((CYCLE.start + CYCLE.period) / CHECK_TICKS) * CHECK_TICKS;

    await browser.open(`${link}&tick=${first - 1}`);
    const before = await look();
    report(before.text == "" && before.tick == first - 1, "before a world repeats, nothing is shown");
    await browser.open(`${link}&tick=${first + 5}`);
    const linked = await look();
    report(linked.text == text && linked.tick == first + 5 - CYCLE.period && linked.shown == String(linked.tick),
        "start and period of a cycle are exact");


    // far beyond, where marks from the first time have to be enough
    const { lastMark, isSame, isRunning, isColored, back } = await inPage(browser, ({ player, click, choose, cells, tickTo }, cycle) => {
        choose("rngSpeed", 5);
        choose("cbxColors", "ancestry");
        click("btnResetWorld");
        if (player.paused) {
            click("btnPause");
        }
        tickTo(cycle.start + 100);
        const once = cells();
        tickTo(cycle.start + 100 + 5 * cycle.period);
        const isRunning = !player.paused;
        const isSame = cells() == once && player.world.storyTick == cycle.start + 100;
        const lastMark = player.world.history.last;
        const states = () => Array.from(player.getCurrentState(), cell => cell >>> 24 & 31).join();
        const before = states();
        choose("cbxColors", "kinds");
        const isColored = states() == before && player.world.storyTick == cycle.start + 100;
        click("btnPreviousMark");
        return { lastMark, isSame, isRunning, isColored, back: player.world.tick };
    }, CYCLE);
    report(isRunning && isSame, "a world that repeats goes on, and its ticks begin again");
    report(isColored, "also with other colors");
    report(lastMark <= first, "it needs no more marks then");
    report(back == Math.floor((CYCLE.start + 99) / 50) * 50, "from there, the marks of the first time lead back");
}

// The end of this world is known, see cycles.json.
export async function checkStory(browser: Browser, report: Report): Promise<void> {
    const cycle = (JSON.parse(fs.readFileSync(CYCLES, "utf-8")) as Record<string, Record<string, typeof CYCLE>>).creatures[64];
    const end = cycle.start + cycle.period;
    await browser.open(`${PLAYER}?name=creatures&size=64&colors=kinds&speed=50`);
    const seen = await inPage(browser, ({ player, element, click, choose, cells, tickTo }, end) => {
        if (!player.paused) {
            click("btnPause");
        }
        const slider = element("rngTick");
        const look = () => {
            player.updateStatus();
            const share = (name: string) => Number(slider.style.getPropertyValue(name)) * Number(slider.max);
            return [slider.value, slider.max, ...["--now", "--reached", "--loop"].map(share).map(Math.round),
                player.world.tick, element("outTick").value].join();
        };
        click("btnResetWorld");
        const isStory = slider.classList.contains("story");
        tickTo(330);
        const last = cells();
        const running = look();
        choose("rngTick", 120);
        const back = look();
        choose("rngTick", end);
        const again = look();
        const isSame = cells() == last;
        choose("rngTick", 329); // as the mouse wheel does it
        const step = look();
        tickTo(end + 40);
        const looping = look();
        const { title } = slider;
        player.updateStatus();
        const { text } = { text: element("outCycle").value };
        element("cbxSize").value = "64";
        click("btnMutate");
        return { isStory, running, back, again, isSame, step, looping, title, text,
            isOther: !slider.classList.contains("story") && slider.title == "Tick" };
    }, end);
    const { start } = cycle;
    report(seen.isStory && seen.running == [330, end, 330, 330, start, 330, 330].join(),
        "the slider shows the whole story from the beginning, if its end is known");
    report(seen.back == [100, end, 100, 330, start, 100, 100].join(), "going back, it shows how far we have been");
    report(seen.again == seen.running && seen.isSame, "not further, but exactly to where we were");
    report(seen.step == [300, end, 300, 330, start, 300, 300].join(), "a small step leads at least to the next mark");
    report(seen.looping == [start + 40, end, start + 40, end, start, end + 40, start + 40].join(),
        "at the end it jumps to where the world began to repeat");
    report(seen.text == `repeats every ${cycle.period} ticks since tick ${start}` && seen.title.includes(`${start} to ${end}`),
        "the player finds the same cycle as Python");
    report(seen.isOther, "other worlds have the slider without an end");
}

export async function checkRest(browser: Browser, report: Report): Promise<void> {
    await browser.open(`${PLAYER}?name=creatures&size=16`);
    await inPage(browser, ({ choose }) => choose("rngSpeed", 9));
    await waitFor(() => inPage(browser, ({ player }) => player.paused));
    const seen = await inPage(browser, ({ player, click }) => {
        const { storyTick } = player.world;
        click("btnPause");
        player.step(40);
        const goesOn = !player.paused;
        click("btnResetWorld");
        for (let i = 0; i < 100 && !player.paused; i++) {
            player.step(1);
        }
        const isPaused = player.paused;
        click("btnResetWorld");
        return { storyTick, goesOn, isPaused, runsAgain: !player.paused };
    });
    report(seen.storyTick == 44 && seen.goesOn, "a world pauses once when nothing will ever move again");
    report(seen.isPaused && seen.runsAgain, "and the next world runs again");
}
