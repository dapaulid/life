// Calculating a world ahead of what we see.

import fs from "node:fs";
import path from "node:path";
import { type Browser, waitFor } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER, ROOT } from "../paths.ts";
import type { Report } from "../report.ts";

// The player does not know in advance how this world repeats. Calculated in Python.
const SCENE = path.join(ROOT, "data", "scenes", "oncoming-traffic.json");
const CYCLE = { size: 128, start: 316, period: 384 };
const LIMIT = 20000; // ticks, for worlds without a known end

export async function checkBuffering(browser: Browser, report: Report): Promise<void> {
    const scene = JSON.parse(fs.readFileSync(SCENE, "utf-8")) as { initial: string, rule: string };
    const link = `${PLAYER}?size=${CYCLE.size}&initial=${scene.initial}&rule=${scene.rule}&colors=kinds&speed=50`;
    const end = CYCLE.start + CYCLE.period;
    const targets = [250, 600, end + 90];

    // as it is without buffering
    await browser.open(`${link}&buffering=0`);
    const expected = await inPage(browser, ({ player, click, cells, tickTo }, targets) => {
        if (!player.paused) {
            click("btnPause");
        }
        return { cells: targets.map(tick => {
            tickTo(tick);
            return cells();
        }), isOff: !player.world.lookahead };
    }, targets);

    await browser.open(`${link}&buffering=1`);
    await inPage(browser, ({ player, click }) => {
        if (!player.paused) {
            click("btnPause");
        }
        click("btnResetWorld");
    });
    await waitFor(() => inPage(browser, ({ player }) => !!player.world.lookahead?.cycle));
    const seen = await inPage(browser, ({ player, element, click, choose, cells, tickTo, isAlive, colorOf }, [back, ahead, beyond]) => {
        player.updateStatus();
        const slider = element("rngTick");
        const { tick, reached, cycle, lookahead } = player.world;
        const story = { tick, reached, cycle, found: lookahead?.cycle, max: slider.max,
            text: element("outCycle").value, loop: Number(slider.style.getPropertyValue("--loop")) };
        const buffered = player.world.history.get(50);
        tickTo(60);
        const isReplaced = !!buffered && player.world.history.get(50) != buffered;

        const colors = () => player.getCurrentState().filter(isAlive).map(colorOf).join();
        slider.dispatchEvent(new Event("pointerdown"));
        choose("rngTick", back);
        const held = { tick: player.world.tick, colors: colors(), cells: cells() };
        window.dispatchEvent(new Event("pointerup"));
        const released = { colors: colors(), cells: cells() };
        choose("rngTick", ahead);
        const jumped = { tick: player.world.tick, cells: cells() };
        choose("rngTick", back);
        const direct = colors(); // without holding it
        choose("rngTick", ahead);
        tickTo(beyond);
        const looped = { tick: player.world.storyTick, cycle: player.world.cycle, cells: cells() };
        click("btnResetWorld");
        const old = player.world.lookahead;
        click("btnResetWorld");
        return { story, isReplaced, held, released, direct, jumped, looped, isStopped: !old?.isRunning,
            goesOn: player.world.lookahead?.isRunning };
    }, targets);
    const { story, held, released, jumped, looped } = seen;
    const isCycle = (cycle?: { start: number, period: number } | null) =>
        cycle?.start == CYCLE.start && cycle.period == CYCLE.period;
    report(expected.isOff && story.tick == 0 && isCycle(story.found), "buffering finds the end of a world while it stands still");
    report(story.max == String(end) && story.reached == end && Math.abs(story.loop - CYCLE.start / end) < 1e-6,
        "then the slider shows the whole story");
    report(!story.cycle && !story.text, "but nobody says yet that the world repeats");
    report(held.tick == targets[0] && jumped.tick == targets[1] &&
        [held.cells, released.cells, jumped.cells].join() == [expected.cells[0], expected.cells[0], expected.cells[1]].join(),
        "the slider leads to where nobody has been, and all cells are right");
    report(held.colors != released.colors && released.colors == seen.direct, "the things there get their colors when it is released");
    report(looped.tick == CYCLE.start + 90 && isCycle(looped.cycle) && looped.cells == expected.cells[2],
        "from there, the world begins again where it should");
    report(seen.isReplaced, "where we have been, our own marks count");
    report(seen.isStopped && !!seen.goesOn, "another world is calculated ahead instead of the one before");

    await checkNeutral(browser, report);
    await browser.open(`${PLAYER}?name=smokers&size=512&buffering=1`);
    const endless = await inPage(browser, ({ player, element }) => {
        player.updateStatus();
        return { max: element("rngTick").max, isStory: element("rngTick").classList.contains("story") };
    });
    report(endless.max == String(LIMIT) && endless.isStory, "without a known end, the slider ends where buffering gives up");
    await browser.open(`${PLAYER}?name=smokers&size=1024&buffering=1`);
    report(await inPage(browser, ({ player }) => !player.world.lookahead), "large worlds are not calculated ahead");
}

// The full area of this world would be green in the colors of Ancestry, and what is left of
// its trail stays for ever.
async function checkNeutral(browser: Browser, report: Report): Promise<void> {
    const target = 500;
    const link = `${PLAYER}?name=creatures&size=128&fade=1`;
    await browser.open(`${link}&colors=ancestry&buffering=0`);
    const expected = await inPage(browser, ({ player, click, tickTo, isAlive }, target) => {
        if (!player.paused) {
            click("btnPause");
        }
        click("btnResetWorld");
        tickTo(target);
        return player.getCurrentState().filter(isAlive).join();
    }, target);
    await browser.open(`${link}&colors=kinds&buffering=1`);
    await inPage(browser, ({ player, click }) => {
        if (!player.paused) {
            click("btnPause");
        }
        click("btnResetWorld"); // so that all marks are of the buffer
    });
    await waitFor(() => inPage(browser, ({ player }, target) => player.world.lookahead!.tick > target, target));
    const { isHeldGray, trails, isSettled, ancestry } = await inPage(browser, ({ player, choose, element, isAlive, colorOf }, target) => {
        const isGray = (color: number) => (color & 255) == (color >> 8 & 255) && (color & 255) == color >> 16;
        element("rngTick").dispatchEvent(new Event("pointerdown"));
        choose("rngTick", target);
        const held = Array.from(player.getCurrentState());
        window.dispatchEvent(new Event("pointerup"));
        const released = Array.from(player.getCurrentState());
        const colorful = released.filter(cell => !isAlive(cell) && !isGray(colorOf(cell)));
        const dark = released.filter((cell, i) => !isAlive(cell) && colorOf(cell) == colorOf(held[i]));
        choose("cbxColors", "ancestry");
        return {
            isHeldGray: held.every(cell => isGray(colorOf(cell))),
            trails: colorful.length, isSettled: dark.length > released.length / 2,
            ancestry: player.getCurrentState().filter(isAlive).join(),
        };
    }, target);
    report(isHeldGray, "while the slider is held, everything is white or gray");
    report(isSettled && trails > 0, "afterwards only the trails of things have colors, not the ground");
    report(ancestry == expected, "Ancestry has the right colors there, too");
}

export async function checkBufferingDefault(browser: Browser, report: Report): Promise<void> {
    const look = () => inPage(browser, ({ player, element }) =>
        [element("cbxBuffering").checked, !!player.world.lookahead?.isRunning].join());
    await browser.open(PLAYER, { isFirstVisit: true });
    const computer = await look();
    const off = await inPage(browser, ({ player, check }) => {
        check("cbxBuffering", false);
        return !player.world.lookahead?.isRunning && location.search.includes("buffering=0");
    });
    await browser.open(PLAYER, { keepsSettings: true });
    const again = await look();
    await browser.resize(390, 664);
    await browser.open(PLAYER, { isFirstVisit: true });
    const phone = await look();
    await browser.resetSize();
    report(computer == "true,true" && phone == "false,false", "buffering is on at first, but not on phones");
    report(off && again == "false,false", "it can be turned off, also for the next visit");
}

// Somebody who jumps ahead leaves out ticks. The cycle has to be right nevertheless.
export async function checkSkipping(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const wrong = await inPage(browser, ({ player }) => {
        const wrong: string[] = [];
        for (const start of [0, 1, 15, 16, 17, 500, 1000]) {
            for (const period of [1, 2, 7, 12, 96, 360, 2048]) {
                for (const [from, to] of [[0, 0], [100, 480], [300, 1500], [16, 5008]]) {
                    const hashAt = (tick: number) => tick < start ? tick : start + (tick - start) % period;
                    const detector = new player.CycleDetector(128, hashAt);
                    for (let tick = 0; tick < 12000 && !detector.cycle; tick = tick == from ? Math.max(to, tick + 1) : tick + 1) {
                        detector.check(tick, () => hashAt(tick));
                    }
                    const { cycle } = detector;
                    if (cycle?.start != start || cycle.period != period) {
                        wrong.push(`${start}+${period} from ${from} to ${to}: ${JSON.stringify(cycle)}`);
                    }
                }
            }
        }
        return wrong;
    });
    report(wrong.length == 0, `a cycle is exact, also if ticks were left out ${wrong.slice(0, 5).join(", ")}`);
}
