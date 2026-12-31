// The CPU calculates which cells live. If it ever differed from the GPU, the colors would be wrong.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER } from "../paths.ts";
import type { Report } from "../report.ts";

const TICKS = 100;
const SIZES = [16, 32, 64, 256]; // tiny ones see themselves across the edge

export async function checkAlive(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const seen = await inPage(browser, ({ player, element, choose, click, packAlive }, { TICKS, SIZES }) => {
        const isSame = () => {
            const real = packAlive(player.getCurrentState());
            const calculated = player.findAlive();
            return real.length == calculated.length && real.every((word, i) => word == calculated[i]);
        };
        // How often it was read from the GPU: only that asks for so few pixels.
        let reads = 0;
        const { gl } = player;
        const readPixels = gl.readPixels;
        gl.readPixels = function (this: unknown, ...args: unknown[]) {
            reads += Number(args[2] != args[3]);
            return Reflect.apply(readPixels, gl, args);
        } as typeof gl.readPixels;
        if (!player.paused) {
            click("btnPause");
        }
        choose("cbxColors", "kinds");
        const wrong: string[] = [];
        let changes = 0;
        for (const size of SIZES) {
            choose("cbxSize", size);
            for (let world = 0; world < 3; world++) {
                choose("cbxInitial", "random");
                element("edtRule").value = player.Rule.random().encode();
                click("btnResetWorld");
                let before = "";
                for (let i = 0; i < TICKS; i++) {
                    player.step(1);
                    if (!isSame()) {
                        wrong.push(`size ${size}, tick ${player.world.tick}, ${player.world.config.rule}`);
                        break;
                    }
                    const now = player.findAlive().join();
                    changes += Number(now != before);
                    before = now;
                }
            }
        }
        choose("cbxSize", 256);
        choose("cbxFamous", "smokers");
        choose("cbxSize", 256);
        const tickTimes = (ticks: number) => {
            for (let i = 0; i < ticks; i++) {
                player.step(1);
            }
        };
        tickTimes(300);
        reads = 0;
        tickTimes(40); // without a mark in between it would be 0
        const readsWhileRunning = reads;
        click("btnPreviousMark");
        const isSameInThePast = isSame();
        tickTimes(20);
        const isSameAfterwards = isSame();
        choose("cbxColors", "ancestry");
        isSame(); // from here on, it is known
        reads = 0;
        tickTimes(7);
        player.findAlive();
        const isCaughtUp = reads == 0;
        const isSameSoonAfter = isCaughtUp && isSame();
        tickTimes(120); // nobody asked for so long that the GPU has to help
        const isSameMuchLater = isSame();
        choose("cbxColors", "kinds");
        tickTimes(3);
        const isSameWithColors = isSame();
        gl.readPixels = readPixels;
        return { wrong, changes, readsWhileRunning,
            isSameAnyway: isSameInThePast && isSameAfterwards && isSameSoonAfter && isSameMuchLater && isSameWithColors };
    }, { TICKS, SIZES });
    report(seen.wrong.length == 0 && seen.changes > 500,
        `the CPU knows which cells live, in worlds of all sizes ${seen.wrong.join("; ")}`);
    report(seen.isSameAnyway, "also after going back in time, and after nobody asked for it");
    report(seen.readsWhileRunning == 0, "without asking the GPU");

    await browser.open(`${PLAYER}?size=5`);
    report(await inPage(browser, ({ player }) => player.world.width == 0), "a size that does not exist does not freeze the page");
}
