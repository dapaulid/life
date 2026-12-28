// Checks the real player in an invisible Chrome or Edge.
//
// pls player             does it still simulate as recorded in tests/data/player.json,
//                        does it explain rules that are wrong, open links to a moment,
//                        roll the world, show it as a donut, follow things, notice when a world repeats,
//                        and behave in several tabs?
// pls player --record    record again, only after changing the simulation on purpose
//
// In JavaScript and not in Python, because Node speaks to the browser (DevTools
// protocol over a WebSocket) without any package.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const RECORDING = path.join(ROOT, "tests", "data", "player.json");
const PLAYER = pathToFileURL(path.join(ROOT, "web", "player", "index.html")).href;
const PROFILE = path.join(ROOT, "build", "player-profile");
const BROWSERS = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
];
// How the world of this scene repeats at this size, calculated in Python
const CYCLE_SCENE = path.join(ROOT, "data", "scenes", "oncoming-traffic.json");
const CYCLE = { size: 128, start: 316, period: 384 };
const POLL_MS = 100;
const PATIENCE_MS = 20000;

// --- What is checked ----------------------------------------------------------

async function main() {
    const recorded = JSON.parse(fs.readFileSync(RECORDING, "utf-8"));
    const browser = await openBrowser();
    const problems = [];
    try {
        await browser.open(PLAYER);
        const played = [];
        for (const world of recorded) {
            played.push(await play(browser, world));
        }
        if (process.argv.includes("--record")) {
            fs.writeFileSync(RECORDING, JSON.stringify(played, null, 2) + "\n");
            console.log(`recorded ${played.length} worlds in ${RECORDING}`);
        } else {
            played.forEach((world, i) => {
                const isSame = JSON.stringify(world) === JSON.stringify(recorded[i]);
                report(problems, isSame, `${world.name} ${world.size} ${world.start}, tick ${world.tick}`);
            });
        }
        await checkWrongRules(browser, problems, recorded[0].rule);
        await checkMoment(browser, problems, recorded[2]);
        await checkRolling(browser, problems, recorded[2]);
        await checkDonut(browser, problems, recorded[2]);
        await checkColors(browser, problems, recorded[2]);
        await checkCycle(browser, problems);
        await checkTitle(browser, problems, recorded[3].rule);
        await checkTabs(browser, problems);
    } catch (error) {
        problems.push(error.message);
    } finally {
        problems.unshift(...browser.exceptions); // these come first, they are often the cause
        await browser.close();
    }
    if (problems.length > 0) {
        console.error("FAILED:\n" + problems.join("\n"));
        process.exitCode = 1;
    }
}

function report(problems, isGood, what) {
    console.log(`${isGood ? "ok     " : "WRONG  "}${what}`);
    if (!isGood) {
        problems.push(what);
    }
}

async function play(browser, { name, size, start, rule, tick }) {
    const state = await browser.evaluate(`(() => {
        if (!paused) pause();
        cbxSize.value = ${size}; cbxInitial.value = "${start}"; edtRule.value = "${rule}";
        reset();
        for (let i = 0; i < ${tick}; i++) step(1);
        const cells = Array.from(getCurrentState());
        return {
            tick: world.tick,
            cells: cells.map(x => (x >>> 24) & 31).join(""),
            labels: cells.map(x => x >>> 29).join(""),
        };
    })()`);
    const alive = [...state.cells].filter(cell => cell === "1").length;
    const sha256 = text => createHash("sha256").update(text).digest("hex");
    return {
        name, size, start, rule, tick: state.tick, alive,
        sha256: sha256(state.cells), labels_sha256: sha256(state.labels),
    };
}

async function checkWrongRules(browser, problems, rule) {
    const enter = text => browser.evaluate(`(() => {
        edtRule.value = ${JSON.stringify(text)};
        reset();
        return { message: edtRule.validationMessage, tick: world.tick };
    })()`);
    const before = await browser.evaluate("world.tick");
    const short = await enter(rule.slice(0, 84));
    report(problems, short.message.includes("84 characters") && short.tick === before,
        "a rule that is too short is explained, and the world goes on");
    report(problems, (await enter(rule.slice(0, 85) + "é")).message.includes("'é'"),
        "a wrong character is explained");
    const good = await enter(`  ${rule} `);
    report(problems, good.message === "" && good.tick === 0, "spaces around a rule do not matter");

    await browser.open(`${PLAYER}?rule=${rule.slice(0, 84)}`);
    const opened = await browser.evaluate(
        "({ message: edtRule.validationMessage, hasWorld: world.rule !== null })");
    report(problems, opened.message.includes("84 characters") && opened.hasWorld,
        "a link with a broken rule still opens the player");
}

async function checkMoment(browser, problems, { size, start, rule, tick, sha256 }) {
    const link = `${PLAYER}?size=${size}&initial=${start}&rule=${rule}`;
    await browser.open(`${link}&tick=${tick}&x=-60&y=20&width=40&height=30`);
    const seen = await browser.evaluate(`(() => {
        const box = canvas.getBoundingClientRect();
        // like the vertex shader, backwards: from the canvas to the cell
        const cellAt = (x, y) => m3.transformPoint(m3.inverse(gui.viewPort.matrix),
            [x * 2 - 1, y * 2 - 1]).map((position, i) => (position / 2 + gui.viewPort.offset[i]) * ${size});
        const cells = Array.from(getCurrentState(), x => (x >>> 24) & 31).join("");
        return { paused, tick: world.tick, cells, lower: cellAt(0, 0), upper: cellAt(1, 1), url: location.href };
    })()`);
    report(problems, seen.paused && seen.tick === tick &&
        createHash("sha256").update(seen.cells).digest("hex") === sha256, "a link to a tick stops there");
    const close = (a, b) => Math.abs(a - b) < 0.01;
    const [left, bottom, right, top] = [...seen.lower, ...seen.upper];
    report(problems, close((left + right) / 2, -60) && close((bottom + top) / 2, 20) &&
        left <= -79.99 && right >= -40.01 && bottom <= 5.01 && top >= 34.99 &&
        (close(right - left, 40) || close(top - bottom, 30)), "and shows the area, as large as possible");
    const query = `size=${size}&initial=${start}&rule=${rule}&tick=50&x=-60&y=20&width=40&height=30`;
    const encoded = encodeURIComponent(query);
    for (const [what, search] of [
        ["a link encoded by VS Code works", `?${encoded}`],
        ["also with a default world behind it", `?${encoded}=&size=128&rule=${rule}&initial=bigbang`],
        ["a link with # works, for Markdown files", `#${query}`],
        ["also encoded by VS Code", `#${encoded}`],
    ]) {
        await browser.open(`${PLAYER}${search}`);
        const { address, ...opened } = await browser.evaluate(`({
            tick: world.tick, size: Number(world.config.size), start: world.config.initial,
            rule: world.config.rule, address: location.search })`);
        report(problems, JSON.stringify(opened) === JSON.stringify({ tick: 50, size, start, rule }) &&
            !address.includes("%3D"), what);
    }

    await browser.open(`${link}&tick=${tick}`);
    const after = await browser.evaluate("reset(), { url: location.href, tick: world.tick }");
    report(problems, seen.url.includes("tick=900") && !/tick|width/.test(after.url) && after.tick === 0,
        "the link stays the same until the world is reset");
}

// With real mouse events. Also defines what the checks of the view need in the page.
const VIEW_TOOLS = `
    const box = canvas.getBoundingClientRect();
    const [middleX, middleY] = [box.left + box.width / 2, box.top + box.height / 2];
    const mouse = (type, x, y, options = {}) => canvas.dispatchEvent(new MouseEvent(type,
        { clientX: middleX + x, clientY: middleY + y, bubbles: true, ...options }));
    const drag = (x, y, options) => {
        mouse("mousedown", 0, 0, options); mouse("mousemove", x, y, options); mouse("mouseup", x, y); mouse("click", x, y);
    };
    const side = Math.min(canvas.clientWidth, canvas.clientHeight);
    const cells = () => Array.from(getCurrentState(), x => x >>> 24).join();
    // the drawn pixels of the world, without what is around it
    const picture = () => {
        render();
        const pixels = new Uint8Array(4 * side * side);
        gl.readPixels((canvas.width - side) / 2, (canvas.height - side) / 2, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
    };
    const close = (a, b) => Math.abs(a - b) < 1e-6;
`;

async function checkRolling(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await browser.evaluate(`(() => {
        ${VIEW_TOOLS}
        const before = cells(), straight = picture();
        drag(90, 40); // whole pixels, the browser rounds the others
        const [x, y] = gui.viewPort.center;
        const isRolled = picture().some((value, i) => value !== straight[i]);
        gui.viewPort.moveTo(0, 0);
        for (const [x, y] of [[1, 0], [1, 0], [0, 1], [0, 1]]) drag(x * side / 2, y * side / 2);
        const isBack = picture().every((value, i) => value === straight[i]);
        const isUntouched = cells() === before;

        gui.viewPort.moveTo(0.9, 0);
        const edge = gui.viewPort.positionAt(middleX + side / 4, middleY);
        const outside = gui.viewPort.positionAt(middleX + side, middleY);
        const underMouse = () => gui.viewPort.positionAt(middleX + 50, middleY + 30);
        const unzoomed = underMouse();
        canvas.dispatchEvent(new WheelEvent("wheel", { clientX: middleX + 50, clientY: middleY + 30, deltaY: -200 }));
        const keepsPlace = underMouse().every((x, i) => close(x, unzoomed[i])) && gui.viewPort.zoomFactor > 1;
        return { drags: close(x, -180 / side) && close(y, 80 / side) && isRolled, isBack, isUntouched,
            wraps: close(edge[0], -0.6) && outside === null, keepsPlace };
    })()`);
    report(problems, seen.drags, "dragging rolls the world");
    report(problems, seen.isBack, "once around the world, everything looks as before");
    report(problems, seen.isUntouched, "rolling does not touch the cells");
    report(problems, seen.wraps, "the world goes on behind its edge");
    report(problems, seen.keepsPlace, "zooming keeps the place under the mouse");
}

async function checkDonut(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await browser.evaluate(`(() => {
        ${VIEW_TOOLS}
        const square = picture();
        for (let i = 0; i < 100; i++) step(1);
        const expected = cells();
        btnResetWorld.click();
        step(300);
        btnDonut.click();
        const front = picture();
        const isDrawn = gl.getError() === 0 && front.some((value, i) => value !== square[i]);
        const { tilt } = gui.viewPort;
        drag(0, 20);
        const isTilted = gui.viewPort.tilt > tilt && gui.viewPort.center.every(x => x === 0);
        drag(30, 0);
        const isTurned = gui.viewPort.center[0] < 0 && gui.viewPort.center[1] === 0;
        const before = gui.viewPort.tilt;
        drag(0, 30, { button: 2 });
        const isRolled = gui.viewPort.center[1] > 0 && gui.viewPort.tilt === before;
        for (let i = 0; i < 100; i++) { step(1); render(); }
        const isSame = cells() === expected;
        btnDonut.click();
        gui.viewPort.reset();
        btnResetWorld.click();
        step(300);
        return { isDrawn, isTilted, isTurned, isRolled, isSame, isBack: picture().every((value, i) => value === square[i]) };
    })()`);
    report(problems, seen.isDrawn, "the donut is drawn");
    report(problems, seen.isTilted && seen.isTurned, "it can be turned and tilted");
    report(problems, seen.isRolled, "and its skin rolled with the right button");
    report(problems, seen.isSame, "the world on it is the same");
    report(problems, seen.isBack, "and the square comes back unchanged");
}

async function checkColors(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await browser.evaluate(`(() => {
        ${VIEW_TOOLS}
        const choose = colors => { cbxColors.value = colors; cbxColors.dispatchEvent(new Event("change")); };
        const living = () => getCurrentState().map(x => isAlive(x) ? x : 0).join();
        // how many patterns have more than one color
        const mixed = () => {
            const state = getCurrentState();
            const patterns = new ThingFollower(world.width, 0, state).ids;
            const colors = new Map();
            state.forEach((x, i) => isAlive(x) && colors.set(patterns[i], (colors.get(patterns[i]) || new Set()).add(x & 0xFFFFFF)));
            return [...colors.values()].filter(set => set.size > 1).length;
        };
        choose("ancestry");
        const ancestry = living();
        const mixedBefore = mixed();
        choose("things");
        const mixedAfter = mixed();
        const isDrawn = living() !== ancestry;
        choose("ancestry");
        const isBack = living() === ancestry;
        step(100);
        const expected = cells();
        const isAncestry = living();
        const results = {};
        for (const mode of ["things", "story"]) {
            choose(mode);
            btnResetWorld.click();
            while (world.tick < 300) step(1); // a long step would end early
            setMark();
            for (let i = 0; i < 100; i++) step(1);
            const colors = living();
            const isSame = cells() === expected;
            world.tempLastMark = null;
            moveToMark(world.history.tickToIndex(300));
            for (let i = 0; i < 100; i++) step(1);
            results[mode] = { isSame, isRepeated: living() === colors };
        }
        choose("ancestry");
        const isAncestryAgain = living() === isAncestry;
        return { mixedBefore, mixedAfter, isDrawn, isBack, isAncestryAgain, tick: world.tick, ...results };
    })()`);
    report(problems, seen.isDrawn && seen.mixedBefore > 0 && seen.mixedAfter === 0, "each thing has one color");
    report(problems, seen.isBack && seen.isAncestryAgain, "the colors of ancestry come back unchanged");
    report(problems, seen.things.isSame && seen.story.isSame, "coloring things does not touch the cells");
    report(problems, seen.things.isRepeated && seen.story.isRepeated, "after going back, the colors are the same again");
}

async function checkCycle(browser, problems) {
    const scene = JSON.parse(fs.readFileSync(CYCLE_SCENE, "utf-8"));
    const link = `${PLAYER}?size=${CYCLE.size}&initial=${scene.initial}&rule=${scene.rule}`;
    const look = `(updateStatus(), { paused, tick: world.tick, text: outCycle.value })`;
    const text = `↻ ${CYCLE.period} since ${CYCLE.start}`;
    const first = Math.ceil((CYCLE.start + CYCLE.period) / 16) * 16; // looks every 16 ticks

    await browser.open(`${link}&tick=${first - 1}`);
    const before = await browser.evaluate(look);
    report(problems, before.text === "" && before.tick === first - 1, "before a world repeats, nothing is shown");
    await browser.open(`${link}&tick=${first + 5}`);
    const linked = await browser.evaluate(look);
    report(problems, linked.text === text && linked.tick === first + 5, "start and period of a cycle are exact");

    await browser.open(link);
    await browser.evaluate("rngSpeed.value = 9, updateTicksPerSec()");
    const isPaused = () => browser.evaluate("paused");
    await waitFor(isPaused);
    const played = await browser.evaluate(look);
    report(problems, played.text === text && played.tick === first, "a running world pauses when it repeats");
    await browser.evaluate("pause()");
    await waitFor(() => browser.evaluate(`world.tick > ${first + CYCLE.period + 16}`));
    report(problems, !(await isPaused()), "but only once");
    const again = await browser.evaluate(`(() => {
        if (paused) pause();
        reset();
        while (!paused) step(1);
        reset();
        updateStatus();
        return { paused, text: outCycle.value };
    })()`);
    report(problems, !again.paused && again.text === "", "and the next world runs again");
}

async function checkTitle(browser, problems, rule) {
    const titleAfter = action => browser.evaluate(`(${action}, document.title)`);
    await browser.open(`${PLAYER}?rule=${rule}&name=find-00008`);
    const titles = [await titleAfter("reset()"), await titleAfter("mutate()")];
    await browser.open(`${PLAYER}?rule=${rule}`);
    titles.push(await titleAfter("reset()"));
    report(problems, titles.join() === "find-00008,CA2D Player,race",
        "the title is the name of the world, until it becomes another one");
}

async function checkTabs(browser, problems) {
    await browser.open(PLAYER);
    const lag = await browser.evaluate(`(() => {
        const timer = new Timer(() => {}, 10);
        timer.start();
        timer.startTime -= 5000; // as if the tab had slept
        timer.tick();
        timer.stop();
        return performance.now() - timer.startTime;
    })()`);
    report(problems, lag < 1000, "after a time in the background, a world does not run in fast motion");

    const link = `${PLAYER}#tab=album`;
    const first = await browser.openTab(link);
    const second = await browser.openTab(link);
    await waitFor(async () => !(await browser.tabs()).includes(first));
    const left = await browser.tabs();
    report(problems, left.includes(second) && left.length === 2, "links with the same tab share one, others stay");
}

// --- The browser --------------------------------------------------------------

async function openBrowser() {
    const program = BROWSERS.find(file => fs.existsSync(file));
    if (!program) {
        throw Error(`no Chrome or Edge found in any of:\n${BROWSERS.join("\n")}`);
    }
    const portFile = path.join(PROFILE, "DevToolsActivePort"); // written by the browser
    fs.rmSync(portFile, { force: true });
    const child = spawn(program, [
        "--headless=new", "--no-first-run", "--remote-debugging-port=0",
        `--user-data-dir=${PROFILE}`, "--enable-unsafe-swiftshader", "about:blank",
    ], { stdio: "ignore" });
    try {
        const port = await waitFor(() =>
            fs.existsSync(portFile) && fs.readFileSync(portFile, "utf-8").split("\n")[0]);
        const page = await waitFor(async () => {
            const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
            return pages.find(page => page.type === "page");
        });
        return await connect(child, page.webSocketDebuggerUrl, port);
    } catch (error) {
        child.kill();
        throw error;
    }
}

async function connect(child, url, port) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(Error("no connection to the browser"));
    });
    const waiting = new Map();
    const exceptions = [];
    let lastId = 0;
    socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.id) {
            waiting.get(message.id)(message);
            waiting.delete(message.id);
        } else if (message.method === "Runtime.exceptionThrown") {
            const details = message.params.exceptionDetails;
            exceptions.push(details.exception?.description ?? details.text);
        }
    };
    const send = (method, params = {}) => new Promise(resolve => {
        waiting.set(++lastId, resolve);
        socket.send(JSON.stringify({ id: lastId, method, params }));
    });
    const evaluate = async expression => {
        const { result } = await send("Runtime.evaluate", { expression, returnByValue: true });
        if (result.exceptionDetails) {
            throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
        }
        return result.result.value;
    };
    await send("Runtime.enable");
    await send("Page.enable");
    const ask = async (path, options) =>
        (await fetch(`http://127.0.0.1:${port}/json/${path}`, options)).json();
    return {
        exceptions,
        evaluate,
        async tabs() {
            return (await ask("list")).filter(page => page.type === "page").map(page => page.id);
        },
        async openTab(address) {
            const { id } = await ask(`new?${encodeURIComponent(address)}`, { method: "PUT" });
            await waitFor(async () => (await ask("list")).some(page =>
                page.id === id && page.url.includes("rule="))); // the player has started
            return id;
        },
        async open(address) {
            await send("Page.navigate", { url: address });
            const isReady = `location.href.startsWith("${PLAYER}") && document.readyState === "complete"`;
            await waitFor(() => evaluate(isReady), async () =>
                `${address} ${await evaluate("location.href + ' ' + document.readyState")} ${JSON.stringify(await ask("list"))}`);
        },
        async close() {
            const closed = new Promise(resolve => child.once("exit", resolve));
            await send("Browser.close");
            await closed;
        },
    };
}

// Fails with the condition and what it said last, otherwise nobody can tell what hangs.
async function waitFor(condition, look = () => "") {
    const end = Date.now() + PATIENCE_MS;
    while (Date.now() < end) {
        const result = await condition();
        if (result) {
            return result;
        }
        await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }
    throw Error(`the browser does not answer: ${condition} ${await look()}`);
}

await main();
