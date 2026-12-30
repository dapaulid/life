// Going back in time.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER } from "../paths.ts";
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
        const slid = [min, 40, 110, max].map(slide).join();
        click("btnPreviousMark");
        const position = element("rngTick").value;
        click("btnPause");
        const wasRunning = !player.paused;
        const slidRunning = slide(50);
        return {
            isStartOff, back, isFirst, forth, isLast, passed, isRepeated, slid, position,
            goesOn: wasRunning && !player.paused && slidRunning == 50,
        };
    }, MARK_SPEED);
    report(seen.back == "100,50,0", "the button goes back from mark to mark");
    report(seen.forth == "50,100,120", "and forward again, to where we came from");
    report(seen.passed == "100 130", "this temporary mark is gone when the world has gone on");
    report(seen.isRepeated, "from a mark, the world goes on as before");
    report(seen.isStartOff && seen.isFirst && seen.isLast, "without a mark to go to, the buttons are off");
    report(seen.slid == "0,50,100,130" && seen.position == "100", "the slider goes to the marks, and shows where we are");
    report(seen.goesOn, "also while the world is running, which goes on");
}

// With a real mouse, as only this tells whether the browser reports what we wait for.
export async function checkSliding(browser: Browser, report: Report): Promise<void> {
    await browser.open(`${PLAYER}?name=creatures&size=256&colors=kinds&speed=50`);
    const { left, y, width } = await inPage(browser, ({ player, element }) => {
        while (player.world.tick < 2000) {
            player.step(50);
        }
        const { left, top, width, height } = element("rngTick").getBoundingClientRect();
        return { left, y: top + height / 2, width };
    });
    const look = () => inPage(browser, ({ player, element }) =>
        ({ tick: player.world.tick, paused: player.paused, isRed: element("outTPS").classList.contains("bad") }));
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const drag = async () => {
        await browser.mouse("mousePressed", left + width * 0.3, y);
        await browser.mouse("mouseMoved", left + width * 0.2, y);
        await browser.mouse("mouseMoved", left + width * 0.1, y - 100); // beside the slider
        const start = await look();
        const looks: Awaited<ReturnType<typeof look>>[] = [];
        for (let i = 0; i < 5; i++) {
            await wait(300); // the speed is shown once per second
            looks.push(await look());
        }
        await browser.mouse("mouseReleased", left + width * 0.1, y - 100);
        await wait(300);
        return { start, looks, after: await look() };
    };
    const running = await drag();
    report(running.start.tick > 0 && running.start.tick < 700 && running.looks.every(({ tick }) => tick == running.start.tick),
        "the world stands still while the slider is held");
    report(running.looks.every(({ isRed, paused }) => !isRed && !paused), "which is neither a pause nor too slow");
    report(!running.after.paused && running.after.tick > running.start.tick, "and goes on from there afterwards");
    await inPage(browser, ({ click }) => click("btnPause"));
    const paused = await drag();
    report(paused.after.paused && paused.after.tick == paused.start.tick, "a paused world stays paused");
}

// The marks need little memory, and get rarer when there is no more.
export async function checkHistory(browser: Browser, report: Report): Promise<void> {
    await browser.open(`${PLAYER}?name=smokers&size=256&colors=things`);
    const { wrong, share, ticks, usage, first, near } = await inPage(browser, ({ player, click, tickTo }) => {
        if (!player.paused) {
            click("btnPause");
        }
        tickTo(300);
        const real = player.getCurrentState();
        const make = (length: number, cell: (i: number) => number) => Uint32Array.from({ length }, (_, i) => cell(i));
        let seed = 1;
        const random = () => seed = Math.imul(seed, 48271) + 11 >>> 0;
        const cases = {
            real,
            empty: make(5000, () => 0),
            "long and equal": make(200000, () => 7),
            "one color more than fits": make(65537, i => i),
            "all colors that fit": make(65536, i => i),
            "nothing twice": make(150000, i => i % 60000 * (i < 60000 ? 1 : i) % 65000),
            random: make(100000, () => random() >>> 24),
            "random pairs": make(100000, () => random() >>> 31),
            tiny: make(2, i => i),
            "distant copy": make(200000, i => (i < 70000 ? i % 50000 : i > 130000 ? (i - 130000) % 50000 : 0)),
        };
        const wrong = Object.entries(cases).filter(([, cells]) => {
            const back = new player.PackedCells(cells).unpack();
            return back.length != cells.length || !back.every((cell, i) => cell == cells[i]);
        }).map(([name]) => name);
        const share = new player.PackedCells(real).byteLength / real.byteLength;

        const cells = new player.PackedCells(make(1000, i => i));
        const capacity = 10.5 * cells.byteLength;
        const history = new player.History(capacity);
        const ticks: number[][] = [];
        for (let tick = 0; tick <= 3000; tick += 50) {
            if (history.needs(tick)) {
                history.add(tick, cells);
            }
            if (tick % 1000 == 0) {
                const marks = [0];
                for (let next = history.next(0)[0]; next != null; next = history.next(next)[0]) {
                    marks.push(next);
                }
                ticks.push(marks);
            }
        }
        const small = new player.History(cells.byteLength / 2);
        return { wrong, share, ticks, usage: history.count * cells.byteLength / capacity,
            first: small.add(0, cells), near: [history.nearest(790)[0], history.nearest(810)[0], history.nearest(1e6)[0]] };
    });
    report(wrong.length == 0, `packed cells are the same afterwards ${wrong.join(", ")}`);
    report(share < 0.6, "and need much less memory");
    const gaps = ticks.map(marks => new Set(marks.slice(1).map((tick, i) => tick - marks[i])));
    report(ticks.every(marks => marks[0] == 0 && marks.length <= 10) && gaps.every(({ size }) => size <= 1) && usage <= 1,
        `without room, the marks get rarer, but reach back to the big bang ${JSON.stringify(ticks)}`);
    report(!first && near[2] == ticks.at(-1)!.at(-1) && near.every(tick => tick != null && ticks.at(-1)!.includes(tick)),
        "a history without any room does not freeze");
}
