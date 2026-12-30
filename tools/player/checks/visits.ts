// The first visit, and what the player remembers for the next one.

import { type Browser, waitFor } from "../browser.ts";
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
        view: player.viewPort.isDonut ? "donut" : "square", fade: element("cbxFade").checked,
        colors: element("cbxColors").value, speed: element("outTicksPerSec").value,
        world: element("cbxFamous").value, hasLegend: element("cbxLegend").checked, url: location.href,
    });
    const change = ({ click, choose, check }: PageTools) => {
        click("btnDonut");
        choose("cbxColors", "things");
        choose("rngSpeed", 3);
        check("cbxFade", false);
    };
    const isDefault = ({ view, fade, colors, speed }: ReturnType<typeof look>) =>
        view == "donut" && fade && colors == "kinds" && speed == "50 tick/s";
    const isChanged = ({ view, fade, colors, speed }: ReturnType<typeof look>) =>
        view == "square" && !fade && colors == "things" && speed == "10 tick/s";

    await browser.open(PLAYER, { isFirstVisit: true });
    const first = await inPage(browser, look);
    report(isDefault(first) && first.world == "smokers",
        "who comes for the first time sees the smokers on a donut, with fade and by kind");
    const [restarted, filled] = await inPage(browser, ({ click, choose }) => {
        click("btnResetWorld");
        const restarted = location.href;
        choose("cbxColors", "things");
        choose("cbxColors", "kinds");
        return [restarted, location.href];
    });
    report(first.url.endsWith(".html") && restarted == first.url,
        "the address stays empty for a bookmark, as long as nothing is changed");
    report(["size", "name", "view", "colors", "fade", "speed"].every(name => filled.includes(`${name}=`)) &&
        !/legend|rule|initial/.test(filled), "then it says all that others need to see the same");
    // open() has other settings in the browser, so this is somebody else who gets the link
    await browser.open(filled);
    report(isDefault(await inPage(browser, look)), "a link shows everybody the same, whatever they prefer");

    await browser.open(PLAYER, { isFirstVisit: true });
    await inPage(browser, change);
    const changed = await inPage(browser, look);
    await browser.open(linkTo(world), { keepsSettings: true });
    report(isChanged(await inPage(browser, look)), "a link that says nothing about it looks as chosen before");
    await browser.open(`${linkTo(world)}&view=donut&colors=nonsense&speed=60&fade=1`, { keepsSettings: true });
    const linked = await inPage(browser, look);
    report(linked.view == "donut" && linked.colors == "things" && linked.speed == "50 tick/s" && linked.fade,
        "what a link says counts, but not nonsense");
    await browser.open(linkTo(world), { keepsSettings: true });
    report(isChanged(await inPage(browser, look)), "and it does not change what was chosen before");
    await browser.open(changed.url);
    report(isChanged(await inPage(browser, look)), "a reload shows the same as before");

    await browser.open(linkTo(world), { isFirstVisit: true });
    const donut = await inPage(browser, look);
    await browser.open(`${linkTo(world)}&tick=50&x=0&y=0&width=40&height=30`, { isFirstVisit: true });
    const area = await inPage(browser, look);
    report(donut.view == "donut" && area.view == "square", "a link to a world shows the donut, one to an area the square");

    await browser.open(`${PLAYER}?rule=${world.rule}`);
    const { size, initial } = await inPage(browser, ({ player }) => player.world.config);
    report(size == "256" && initial == "bigbang", "old links that leave out something still lead to the same world");
}

export async function checkSize(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    const sizeOf = async (address: string) => {
        await browser.open(address, { keepsSettings: true });
        return await inPage(browser, ({ player }) => player.world.width);
    };
    await browser.open(PLAYER, { isFirstVisit: true });
    const first = await inPage(browser, ({ player, choose }) => {
        const { width } = player.world;
        choose("cbxSize", 128);
        return width;
    });
    const empty = await sizeOf(PLAYER), named = await sizeOf(`${PLAYER}?name=creatures`);
    const linked = await sizeOf(`${PLAYER}?name=creatures&size=64`), again = await sizeOf(PLAYER);
    report(first == 512 && empty == 128 && named == 128, "the size is as chosen before, at first 512");
    report(linked == 64 && again == 128, "a link with a size counts, but is not remembered");
    report(await sizeOf(`${PLAYER}?rule=${world.rule}`) == 256, "an old link without a size still means 256");
    const marked = await inPage(browser, ({ choose }) => {
        const options = [...(document.getElementById("cbxSize") as HTMLSelectElement).options];
        choose("cbxSize", options.at(-1)!.value);
        return options.filter(option => option.text.startsWith("⚠️")).map(option => option.value);
    });
    report(marked[0] == "2048", "sizes that are too slow are marked");
    report(await sizeOf(PLAYER) == 128, "a size that may freeze the page is not remembered");
}

export async function checkResetEverything(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    const look = ({ player, element }: PageTools) => ({
        isDonut: player.viewPort.isDonut, colors: element("cbxColors").value, world: element("cbxFamous").value,
        saved: Object.values(localStorage).join(),
    });
    const isLoaded = (address: string) => waitFor(() => browser.evaluate<boolean>(
        `${address} && document.readyState === "complete" && !!window.player`));
    await browser.open(linkTo(world), { isFirstVisit: true });
    await inPage(browser, ({ choose, click }) => {
        choose("cbxColors", "things");
        click("btnDonut");
        click("btnResetEverything");
    });
    await isLoaded('!location.search');
    const reset = await inPage(browser, look);
    await inPage(browser, () => history.back());
    await isLoaded('location.search.includes("colors=things")');
    const back = await inPage(browser, ({ player }) => ({ rule: player.world.config.rule, isDonut: player.viewPort.isDonut }));
    report(reset.isDonut && reset.colors == "kinds" && reset.world == "smokers" && !reset.saved,
        "the big bang button leads back to the first visit");
    report(back.rule == world.rule && !back.isDonut, "and the browser can go back to the world that was there");
}
