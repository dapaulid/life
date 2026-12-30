// The table for phones, which tells where the time goes.

import { type Browser, waitFor } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER } from "../paths.ts";
import type { Report } from "../report.ts";

export async function checkMeasurements(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const isUsuallyThere = await inPage(browser, () => document.getElementById("measurements") != null);

    await browser.open(`${PLAYER}?measure=1`, { isFirstVisit: true });
    const { world, isDonut } = await inPage(browser, ({ player, element }) =>
        ({ world: element("cbxFamous").value, isDonut: player.viewPort.isDonut }));
    // the last line with numbers, after this many lines
    const lineAfter = (count: number) => waitFor(async () => {
        const lines = await inPage(browser, () =>
            document.querySelector("#measurements pre")!.textContent!.split("\n").map(line => line.trim().split(/\s+/)));
        const numbers = lines.at(-1)!;
        return lines.length > count && numbers.at(-1)!.endsWith("%") ? numbers.map(cell => parseFloat(cell)) : null;
    });
    const leaveOut = (what: string) => inPage(browser, (_, what) => {
        const choice = document.querySelector<HTMLSelectElement>("#measurements select")!;
        choice.value = what;
        choice.dispatchEvent(new Event("change"));
    }, what);
    const all = await lineAfter(2);
    await leaveOut("following");
    const withoutFollowing = await lineAfter(4); // the first one may contain the change
    await leaveOut("nothing");
    const again = await lineAfter(6);

    const [ALIVE, FOLLOW, PAINT] = [4, 5, 6];
    report(!isUsuallyThere && world == "smokers" && isDonut, "measurements only appear when asked for, with the usual first world");
    report(all.length == 10 && all.every(Number.isFinite) && all[1] > 0, "they tell how long everything takes");
    report(withoutFollowing[ALIVE] >= 0 && Number.isNaN(withoutFollowing[FOLLOW]) && Number.isNaN(withoutFollowing[PAINT]) &&
        again[PAINT] >= 0, "something can be left out, and comes back");
}
