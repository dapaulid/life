// The first visit, and what the player remembers for the next one.

import type { Browser } from "../browser.ts";
import { inPage, type PageTools } from "../page.ts";
import { PLAYER } from "../paths.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

export async function checkSettings(browser: Browser, report: Report): Promise<void> {
    const look = ({ player, element, click, tickTo, isAlive, colorOf }: PageTools) => {
        if (!player.paused) {
            click("btnPause");
        }
        tickTo(100);
        const state = player.getCurrentState();
        return {
            speed: element("outTicksPerSec").value,
            fade: element("cbxFade").checked,
            hasTrails: state.some(cell => !isAlive(cell) && colorOf(cell) != 0),
            colors: element("cbxColors").value,
            // so early, ancestry has not colored anything yet
            isColored: state.some(cell => isAlive(cell) && colorOf(cell) != 0xFFFFFF),
        };
    };
    const reloadWith = async (settings: { speed: number, fade: boolean, colors: string }) => {
        await inPage(browser, ({ choose, check }, { speed, fade, colors }) => {
            choose("rngSpeed", speed);
            check("cbxFade", fade);
            choose("cbxColors", colors);
        }, settings);
        await browser.open(PLAYER, { keepsSettings: true });
        return await inPage(browser, look);
    };
    await browser.open(PLAYER);
    const first = await reloadWith({ speed: 7, fade: true, colors: "things" });
    const second = await reloadWith({ speed: 2, fade: false, colors: "ancestry" });
    report(first.speed == "250 tick/s" && second.speed == "5 tick/s", "the speed is still the same after a reload");
    report(first.fade && first.hasTrails && !second.fade && !second.hasTrails, "also fade");
    report(first.colors == "things" && first.isColored && second.colors == "ancestry" && !second.isColored,
        "and the colors");
}

export async function checkFirstVisit(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    const look = ({ player, element }: PageTools) => ({
        isDonut: player.viewPort.isDonut, fade: element("cbxFade").checked,
        colors: element("cbxColors").value, world: element("cbxFamous").value, url: location.href,
    });
    await browser.open(PLAYER, { isFirstVisit: true });
    const first = await inPage(browser, look);
    await browser.open(first.url); // the player has completed the address, this is like reloading
    const reloaded = await inPage(browser, look);
    await inPage(browser, ({ click }) => click("btnDonut"));
    const square = await inPage(browser, look);
    await browser.open(square.url);
    const reloadedSquare = await inPage(browser, look);
    await browser.open(linkTo(world));
    const linked = await inPage(browser, look);
    await browser.open(`${PLAYER}?rule=${world.rule}`);
    const { size, initial } = await inPage(browser, ({ player }) => player.world.config);
    report(first.isDonut && first.fade && first.colors == "kinds" && first.world == "smokers",
        "who comes for the first time sees the smokers on a donut, with fade and by kind");
    report(size == "256" && initial == "bigbang", "old links that leave out something still lead to the same world");
    report(reloaded.isDonut && !square.isDonut && !reloadedSquare.isDonut, "a reload shows the same as before");
    report(!linked.isDonut, "a link to a world still shows the square");
}
