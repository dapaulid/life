// Going back in time.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

// The player sets a mark every second, so the speed decides where they are.
export const MARK_SPEED = 5; // position of the slider: 50 ticks per second

export async function checkMarks(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(linkTo(world));
    const seen = await inPage(browser, ({ player, element, click, choose, cells }, markSpeed) => {
        if (!player.paused) {
            click("btnPause");
        }
        choose("rngSpeed", markSpeed);
        click("btnResetWorld");
        const isOff = (id: string) => element(id).disabled;
        const isStartOff = isOff("btnPreviousMark") && isOff("btnNextMark") && isOff("rngTick");
        const past = new Map([[0, cells()]]);
        const play = (tick: number) => {
            while (player.world.tick < tick) {
                player.step(1);
                past.set(player.world.tick, cells());
            }
        };
        play(120);
        // where we are, if everything looks as it did then
        const here = () => cells() == past.get(player.world.tick) ? player.world.tick : "wrong cells";
        const press = (id: string, times: number) => Array.from({ length: times }, () => {
            click(id);
            return here();
        }).join();

        const back = press("btnPreviousMark", 3);
        const isFirst = isOff("btnPreviousMark") && !isOff("btnNextMark");
        const forth = press("btnNextMark", 3);
        const isLast = !isOff("btnPreviousMark") && isOff("btnNextMark");
        play(130);
        const passed = press("btnPreviousMark", 1) + " " + press("btnNextMark", 1);
        click("btnPreviousMark");
        click("btnPreviousMark");
        const expected = past.get(130);
        play(130);
        const isRepeated = cells() == expected;

        const { min, max } = element("rngTick");
        const slide = (position: string | number) => {
            choose("rngTick", position);
            return here();
        };
        const slid = [min, 1, 2, max].map(slide).join();
        click("btnPreviousMark");
        const position = element("rngTick").value;
        click("btnPause");
        const wasRunning = !player.paused;
        const slidRunning = slide(1);
        return {
            isStartOff, back, isFirst, forth, isLast, passed, isRepeated, slid, position,
            isPaused: wasRunning && player.paused && slidRunning == 50,
        };
    }, MARK_SPEED);
    report(seen.back == "100,50,0", "the button goes back from mark to mark");
    report(seen.forth == "50,100,120", "and forward again, to where we came from");
    report(seen.passed == "100 130", "this temporary mark is gone when the world has gone on");
    report(seen.isRepeated, "from a mark, the world goes on as before");
    report(seen.isStartOff && seen.isFirst && seen.isLast, "without a mark to go to, the buttons are off");
    report(seen.slid == "0,50,100,130" && seen.position == "2", "the slider goes to the marks, and shows where we are");
    report(seen.isPaused, "also while the world is running, which pauses it");
}
