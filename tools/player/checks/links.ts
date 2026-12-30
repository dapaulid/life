// Links to a moment of a world, the title of the page, and several tabs.

import { type Browser, waitFor } from "../browser.ts";
import { inPage, type PageTools } from "../page.ts";
import { PLAYER } from "../paths.ts";
import { linkTo, type RecordedWorld, sha256 } from "../recording.ts";
import type { Report } from "../report.ts";

export async function checkMoment(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    const { size, start, rule, tick } = world;
    const link = `${linkTo(world)}&tick=${tick}`;
    await browser.open(`${link}&x=-60&y=20&width=40&height=30`);
    const seen = await inPage(browser, ({ player }, size) => {
        const { matrix, offset } = player.viewPort;
        const scale = [matrix[0], matrix[4]]; // the matrix does nothing else
        // like the vertex shader, backwards: from the canvas to the cell
        const cellAt = (x: number, y: number) => [x * 2 - 1, y * 2 - 1].map((position, i) =>
            (position / scale[i] / 2 + offset[i]) * size);
        const states = Array.from(player.getCurrentState(), cell => (cell >>> 24) & 31).join("");
        return {
            paused: player.paused, tick: player.world.tick, cells: states,
            lower: cellAt(0, 0), upper: cellAt(1, 1), url: location.href,
        };
    }, size);
    report(seen.paused && seen.tick == tick && sha256(seen.cells) == world.sha256, "a link to a tick stops there");
    const isClose = (a: number, b: number) => Math.abs(a - b) < 0.01;
    const [left, bottom] = seen.lower, [right, top] = seen.upper;
    report(isClose((left + right) / 2, -60) && isClose((bottom + top) / 2, 20) &&
        left <= -79.99 && right >= -40.01 && bottom <= 5.01 && top >= 34.99 &&
        (isClose(right - left, 40) || isClose(top - bottom, 30)), "and shows the area, as large as possible");

    const query = `size=${size}&initial=${start}&rule=${rule}&tick=50&x=-60&y=20&width=40&height=30`;
    const encoded = encodeURIComponent(query);
    for (const [what, search] of [
        ["a link encoded by VS Code works", `?${encoded}`],
        ["also with a default world behind it", `?${encoded}=&size=128&rule=${rule}&initial=bigbang`],
        ["a link with # works, for Markdown files", `#${query}`],
        ["also encoded by VS Code", `#${encoded}`],
    ]) {
        await browser.open(`${PLAYER}${search}`);
        const { address, ...opened } = await inPage(browser, ({ player }) => {
            const { tick, config } = player.world;
            return {
                tick, size: Number(config.size), start: config.initial, rule: config.rule,
                address: location.search,
            };
        });
        report(JSON.stringify(opened) == JSON.stringify({ tick: 50, size, start, rule }) &&
            !address.includes("%3D"), what);
    }

    await browser.open(link);
    const after = await inPage(browser, ({ player, click }) => {
        click("btnResetWorld");
        return { url: location.href, tick: player.world.tick };
    });
    report(seen.url.includes(`tick=${tick}`) && !/tick|width/.test(after.url) && after.tick == 0,
        "the link stays the same until the world is reset");
}

// the rule has to be one of the examples
export async function checkTitle(browser: Browser, report: Report, { rule }: RecordedWorld): Promise<void> {
    const titleAfter = (button: string) => inPage(browser, ({ click }, button) => {
        click(button);
        return document.title;
    }, button);
    await browser.open(`${PLAYER}?rule=${rule}&name=find-00008`);
    const titles = [await titleAfter("btnResetWorld"), await titleAfter("btnMutate")];
    await browser.open(`${PLAYER}?rule=${rule}`);
    titles.push(await titleAfter("btnResetWorld"));
    report(titles.join() == "find-00008,CA2D Player,race",
        "the title is the name of the world, until it becomes another one");
}

// A world of the hall of fame needs only its name.
export async function checkNames(browser: Browser, report: Report, { rule }: RecordedWorld): Promise<void> {
    const look = ({ player, element }: PageTools) => ({
        address: location.search, title: document.title, chosen: element("cbxFamous").value,
        rule: player.world.config.rule, initial: player.world.config.initial, tick: player.world.tick,
        complaint: element("console").textContent,
    });
    const open = async (search: string) => {
        await browser.open(`${PLAYER}?${search}`);
        return await inPage(browser, look);
    };
    const named = await open("name=creatures&size=64&tick=20");
    report(named.chosen == "creatures" && named.title == "creatures" && named.initial == "invbang" && named.tick == 20 &&
        named.address.startsWith("?name=creatures&size=64") && !/rule|initial/.test(named.address) && !named.complaint,
        "the name of a famous world is enough");
    const old = await open(`size=64&initial=invbang&rule=${named.rule}`);
    report(old.address.includes("name=creatures") && !/rule|initial/.test(old.address) && old.rule == named.rule,
        "a link with its rule still works, and becomes shorter");
    const scene = await open(`size=64&initial=invbang&rule=${named.rule}&name=my-scene`);
    report(scene.title == "my-scene" && /name=my-scene/.test(scene.address) && scene.address.includes("rule="),
        "with a name of its own it keeps both");

    const [mutated, started] = await inPage(browser, ({ choose, click }) => {
        choose("cbxFamous", "creatures");
        click("btnMutate");
        const mutated = location.search;
        choose("cbxFamous", "creatures");
        choose("cbxInitial", "random");
        click("btnResetWorld");
        return [mutated, location.search];
    });
    report([mutated, started].every(address => /rule=.+/.test(address) && /initial=/.test(address) && !address.includes("name=")),
        "with another rule or start the address tells both, and no name");

    const wrong = await open(`name=creatures&rule=${rule}`);
    report(wrong.rule == rule && wrong.chosen == "", "a rule counts more than a name");
    for (const name of ["nobody", "toString"]) {
        const unknown = await open(`name=${name}`);
        report(unknown.chosen == "smokers" && unknown.title == "smokers" && unknown.complaint!.includes(name),
            `a name that nobody knows is told, "${name}"`);
    }
}

export async function checkTabs(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const lag = await inPage(browser, ({ player }) => {
        const timer = new player.Timer(() => {}, 10);
        const clock = timer as unknown as { startTime: number }; // it is private
        timer.start();
        clock.startTime -= 5000; // as if the tab had slept
        timer.tick();
        timer.stop();
        return performance.now() - clock.startTime;
    });
    report(lag < 1000, "after a time in the background, a world does not run in fast motion");

    const link = `${PLAYER}#tab=album`;
    const first = await browser.openTab(link);
    const second = await browser.openTab(link);
    await waitFor(async () => !(await browser.tabs()).includes(first));
    const left = await browser.tabs();
    report(left.includes(second) && left.length == 2, "links with the same tab share one, others stay");
}
