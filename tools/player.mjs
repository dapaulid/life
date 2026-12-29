// Checks the real player in an invisible Chrome or Edge.
//
// pls player             does it still simulate as recorded in tests/data/player.json,
//                        does it explain rules that are wrong, open links to a moment,
//                        roll and zoom the world, show it as a donut, follow and color things, tell their kinds, leave trails,
//                        go back in time, change rules, remember settings, notice when a world repeats,
//                        and behave in several tabs?
// pls player --record    record again, only after changing the simulation on purpose
// pls player --compare HEAD    does it still look as in this commit? Pictures of the whole
//                        page, pixel by pixel. Needs window.player, so not before 98f29e6
//
// In JavaScript and not in Python, because Node speaks to the browser (DevTools
// protocol over a WebSocket) without any package.

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const RECORDING = path.join(ROOT, "tests", "data", "player.json");
const PLAYER = pathToFileURL(path.join(ROOT, "web", "player", "index.html")).href;
const PROFILE = path.join(ROOT, "build", "player-profile");
// not the same: the browser remembers the size of its window there
const COMPARE_PROFILE = path.join(ROOT, "build", "player-compare-profile");
const BROWSERS = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
];
// How the world of this scene repeats at this size, calculated in Python
const CYCLE_SCENE = path.join(ROOT, "data", "scenes", "oncoming-traffic.json");
// how far apart the cells of a thing may be
const { reach: REACH } = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "player", "src", "coloring.json"), "utf-8"));
const CYCLE = { size: 128, start: 316, period: 384 };
// The player sets a mark every second, so the speed decides where they are.
const MARK_SPEED = 5; // position of the slider: 50 ticks per second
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
        await checkViewButtons(browser, problems, recorded[2]);
        await checkDonut(browser, problems, recorded[2]);
        await checkColors(browser, problems, recorded[2]);
        await checkRemembered(browser, problems, recorded[2]);
        await checkKinds(browser, problems);
        await checkGroups(browser, problems);
        await checkColoring(browser, problems, recorded[1]);
        await checkFade(browser, problems, recorded[1]);
        await checkMarks(browser, problems, recorded[1]);
        await checkRuleButtons(browser, problems, recorded[1]);
        await checkSettings(browser, problems);
        await checkFirstVisit(browser, problems, recorded[2]);
        await checkFamous(browser, problems);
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

// The checks reach the inside of the player only through window.player, see the
// end of main.ts. Everything else they do like a user, with the elements of the page.
const PAGE_TOOLS = `
    const player = window.player;
    const element = id => document.getElementById(id);
    const click = id => element(id).click();
    const choose = (id, value) => {
        element(id).value = value;
        for (const type of ["input", "change"]) element(id).dispatchEvent(new Event(type, { bubbles: true }));
    };
    const check = (id, isOn) => { if (element(id).checked !== isOn) click(id); };
    const tickTo = tick => { while (player.world.tick < tick) player.step(1); }; // a long step may end early
    const isAlive = cell => ((cell >>> 24) & 31) !== 0;
    const labelOf = cell => cell >>> 29;
    const cells = () => Array.from(player.getCurrentState(), x => x >>> 24).join();
`;

// runs the body of a function in the page
function inPage(browser, body) {
    return browser.evaluate(`(() => { ${PAGE_TOOLS} ${body} })()`);
}

async function play(browser, { name, size, start, rule, tick }) {
    const state = await inPage(browser, `
        if (!player.paused) click("btnPause");
        element("cbxSize").value = ${size};
        element("cbxInitial").value = "${start}";
        element("edtRule").value = "${rule}";
        click("btnResetWorld");
        for (let i = 0; i < ${tick}; i++) player.step(1);
        const state = Array.from(player.getCurrentState());
        return {
            tick: player.world.tick,
            cells: state.map(x => (x >>> 24) & 31).join(""),
            labels: state.map(labelOf).join(""),
        };
    `);
    const alive = [...state.cells].filter(cell => cell === "1").length;
    const sha256 = text => createHash("sha256").update(text).digest("hex");
    return {
        name, size, start, rule, tick: state.tick, alive,
        sha256: sha256(state.cells), labels_sha256: sha256(state.labels),
    };
}

async function checkWrongRules(browser, problems, rule) {
    const enter = text => inPage(browser, `
        element("edtRule").value = ${JSON.stringify(text)};
        click("btnResetWorld");
        return { message: element("edtRule").validationMessage, tick: player.world.tick };
    `);
    const before = await browser.evaluate("window.player.world.tick");
    const short = await enter(rule.slice(0, 84));
    report(problems, short.message.includes("84 characters") && short.tick === before,
        "a rule that is too short is explained, and the world goes on");
    report(problems, (await enter(rule.slice(0, 85) + "é")).message.includes("'é'"),
        "a wrong character is explained");
    const good = await enter(`  ${rule} `);
    report(problems, good.message === "" && good.tick === 0, "spaces around a rule do not matter");

    await browser.open(`${PLAYER}?rule=${rule.slice(0, 84)}`);
    const opened = await inPage(browser,
        `return { message: element("edtRule").validationMessage, hasWorld: player.world.rule !== null };`);
    report(problems, opened.message.includes("84 characters") && opened.hasWorld,
        "a link with a broken rule still opens the player");
}

async function checkMoment(browser, problems, { size, start, rule, tick, sha256 }) {
    const link = `${PLAYER}?size=${size}&initial=${start}&rule=${rule}`;
    await browser.open(`${link}&tick=${tick}&x=-60&y=20&width=40&height=30`);
    const seen = await inPage(browser, `
        const { matrix, offset } = player.viewPort;
        const scale = [matrix[0], matrix[4]]; // the matrix does nothing else
        // like the vertex shader, backwards: from the canvas to the cell
        const cellAt = (x, y) => [x * 2 - 1, y * 2 - 1].map((position, i) =>
            (position / scale[i] / 2 + offset[i]) * ${size});
        const states = Array.from(player.getCurrentState(), x => (x >>> 24) & 31).join("");
        return { paused: player.paused, tick: player.world.tick, cells: states,
            lower: cellAt(0, 0), upper: cellAt(1, 1), url: location.href };
    `);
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
        const { address, ...opened } = await inPage(browser, `
            const { tick, config } = player.world;
            return { tick, size: Number(config.size), start: config.initial, rule: config.rule,
                address: location.search };
        `);
        report(problems, JSON.stringify(opened) === JSON.stringify({ tick: 50, size, start, rule }) &&
            !address.includes("%3D"), what);
    }

    await browser.open(`${link}&tick=${tick}`);
    const after = await inPage(browser,
        `click("btnResetWorld"); return { url: location.href, tick: player.world.tick };`);
    report(problems, seen.url.includes("tick=900") && !/tick|width/.test(after.url) && after.tick === 0,
        "the link stays the same until the world is reset");
}

// With real mouse events. Also defines what the checks of the view need in the page.
const VIEW_TOOLS = `
    const { viewPort, gl } = player;
    const canvas = element("canvas");
    // Not as large as the page leaves room for: with an odd height, the middle is
    // between two pixels, and the browser rounds the position of the mouse.
    Object.assign(canvas.style, { flex: "none", width: "600px", height: "400px" });
    const box = canvas.getBoundingClientRect();
    const [middleX, middleY] = [box.left + box.width / 2, box.top + box.height / 2];
    const mouse = (type, x, y, options = {}) => canvas.dispatchEvent(new MouseEvent(type,
        { clientX: middleX + x, clientY: middleY + y, bubbles: true, ...options }));
    const drag = (x, y, options) => {
        mouse("mousedown", 0, 0, options); mouse("mousemove", x, y, options); mouse("mouseup", x, y); mouse("click", x, y);
    };
    const side = Math.min(canvas.clientWidth, canvas.clientHeight);
    // the drawn pixels of the world, without what is around it
    const picture = () => {
        player.render();
        const pixels = new Uint8Array(4 * side * side);
        gl.readPixels((canvas.width - side) / 2, (canvas.height - side) / 2, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
    };
    const isSamePicture = (a, b) => a.every((value, i) => value === b[i]);
    const close = (a, b) => Math.abs(a - b) < 1e-6;
`;

async function checkRolling(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await inPage(browser, `
        ${VIEW_TOOLS}
        const before = cells(), straight = picture();
        drag(90, 40); // whole pixels, the browser rounds the others
        const [x, y] = viewPort.center;
        const isRolled = !isSamePicture(picture(), straight);
        viewPort.moveTo(0, 0);
        for (const [x, y] of [[1, 0], [1, 0], [0, 1], [0, 1]]) drag(x * side / 2, y * side / 2);
        const isBack = isSamePicture(picture(), straight);
        const isUntouched = cells() === before;

        viewPort.moveTo(0.9, 0);
        const edge = viewPort.positionAt(middleX + side / 4, middleY);
        const outside = viewPort.positionAt(middleX + side, middleY);
        const underMouse = () => viewPort.positionAt(middleX + 50, middleY + 30);
        const unzoomed = underMouse();
        canvas.dispatchEvent(new WheelEvent("wheel", { clientX: middleX + 50, clientY: middleY + 30, deltaY: -200 }));
        const keepsPlace = underMouse().every((x, i) => close(x, unzoomed[i])) && viewPort.zoomFactor > 1;
        return { drags: close(x, -180 / side) && close(y, 80 / side) && isRolled, isBack, isUntouched,
            wraps: close(edge[0], -0.6) && outside === null, keepsPlace };
    `);
    report(problems, seen.drags, "dragging rolls the world");
    report(problems, seen.isBack, "once around the world, everything looks as before");
    report(problems, seen.isUntouched, "rolling does not touch the cells");
    report(problems, seen.wraps, "the world goes on behind its edge");
    report(problems, seen.keepsPlace, "zooming keeps the place under the mouse");
}

async function checkViewButtons(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await inPage(browser, `
        ${VIEW_TOOLS}
        const whole = picture();
        // how far from the middle of the world is what we see there?
        const shownAt = x => viewPort.positionAt(middleX + x, middleY)?.[0];
        const before = shownAt(side / 4);
        click("btnZoomIn");
        const isLarger = close(shownAt(side / 4), before / 2) && !isSamePicture(picture(), whole);
        click("btnZoomOut");
        const isBack = isSamePicture(picture(), whole);
        click("btnZoomOut");
        const isSmaller = close(shownAt(side / 8), before) && !isSamePicture(picture(), whole);
        drag(90, 40);
        click("btnResetView");
        const isReset = isSamePicture(picture(), whole);

        click("btnDonut");
        const donut = picture();
        drag(30, 20);
        click("btnZoomIn");
        const isTurned = !isSamePicture(picture(), donut);
        click("btnResetView");
        return { isLarger, isBack, isSmaller, isReset, isDonutReset: isTurned && isSamePicture(picture(), donut) };
    `);
    report(problems, seen.isLarger && seen.isSmaller, "the buttons zoom in and out");
    report(problems, seen.isBack, "in and out again, everything looks as before");
    report(problems, seen.isReset, "resetting the view shows the whole world again");
    report(problems, seen.isDonutReset, "also as a donut");
}

async function checkDonut(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await inPage(browser, `
        ${VIEW_TOOLS}
        const square = picture();
        for (let i = 0; i < 100; i++) player.step(1);
        const expected = cells();
        click("btnResetWorld");
        player.step(300);
        click("btnDonut");
        const front = picture();
        const isDrawn = gl.getError() === 0 && !isSamePicture(front, square);
        const { tilt } = viewPort;
        drag(0, 20);
        const isTilted = viewPort.tilt > tilt && viewPort.center.every(x => x === 0);
        drag(30, 0);
        const isTurned = viewPort.center[0] < 0 && viewPort.center[1] === 0;
        const before = viewPort.tilt;
        drag(0, 30, { button: 2 });
        const isRolled = viewPort.center[1] > 0 && viewPort.tilt === before;
        for (let i = 0; i < 100; i++) { player.step(1); player.render(); }
        const isSame = cells() === expected;
        click("btnDonut");
        click("btnResetView");
        click("btnResetWorld");
        player.step(300);
        return { isDrawn, isTilted, isTurned, isRolled, isSame, isBack: isSamePicture(picture(), square) };
    `);
    report(problems, seen.isDrawn, "the donut is drawn");
    report(problems, seen.isTilted && seen.isTurned, "it can be turned and tilted");
    report(problems, seen.isRolled, "and its skin rolled with the right button");
    report(problems, seen.isSame, "the world on it is the same");
    report(problems, seen.isBack, "and the square comes back unchanged");
}

async function checkColors(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=300`);
    const seen = await inPage(browser, `
        const living = () => player.getCurrentState().map(x => isAlive(x) ? x : 0).join();
        // how many patterns have more than one color
        const mixed = () => {
            const state = player.getCurrentState();
            const patterns = new player.ThingFollower(player.world.width, 0, state).ids;
            const colors = new Map();
            state.forEach((x, i) => isAlive(x) && colors.set(patterns[i], (colors.get(patterns[i]) || new Set()).add(x & 0xFFFFFF)));
            return [...colors.values()].filter(set => set.size > 1).length;
        };
        choose("rngSpeed", ${MARK_SPEED});
        choose("cbxColors", "ancestry");
        const ancestry = living();
        const mixedBefore = mixed();
        choose("cbxColors", "things");
        const mixedAfter = mixed();
        const isDrawn = living() !== ancestry;
        choose("cbxColors", "ancestry");
        const isBack = living() === ancestry;
        player.step(100);
        const expected = cells();
        const isAncestry = living();
        const results = {};
        for (const mode of ["things", "kinds", "story"]) {
            choose("cbxColors", mode);
            click("btnResetWorld");
            tickTo(400); // leaves a mark at 300
            const colors = living();
            const isSame = cells() === expected;
            choose("rngTick", player.world.history.tickToIndex(300));
            const isBackInTime = player.world.tick === 300;
            tickTo(400);
            results[mode] = { isSame, isRepeated: isBackInTime && living() === colors };
        }
        choose("cbxColors", "ancestry");
        const isAncestryAgain = living() === isAncestry;
        return { mixedBefore, mixedAfter, isDrawn, isBack, isAncestryAgain, results: Object.values(results) };
    `);
    report(problems, seen.isDrawn && seen.mixedBefore > 0 && seen.mixedAfter === 0, "each thing has one color");
    report(problems, seen.isBack && seen.isAncestryAgain, "the colors of ancestry come back unchanged");
    report(problems, seen.results.every(({ isSame }) => isSame), "coloring things does not touch the cells");
    report(problems, seen.results.every(({ isRepeated }) => isRepeated), "after going back, the colors are the same again");
}

// Up to tick 300, the player finds the same colors again by looking back to the
// beginning. Only later they depend on what it remembers with a mark.
async function checkRemembered(browser, problems, { start, rule }) {
    await browser.open(`${PLAYER}?size=128&initial=${start}&rule=${rule}&tick=1`);
    const seen = await inPage(browser, `
        const colors = () => player.getCurrentState().join();
        choose("rngSpeed", ${MARK_SPEED});
        return ["things", "kinds", "story"].map(mode => {
            choose("cbxColors", mode);
            click("btnResetWorld");
            tickTo(400); // leaves a mark there
            const atMark = colors();
            tickTo(430);
            const later = colors();
            click("btnPreviousMark");
            const isBack = player.world.tick === 400 && colors() === atMark;
            tickTo(430);
            const isRepeated = colors() === later;
            // What it remembers must not change when the world goes on. With the slider,
            // because the button also remembers where we are.
            const slideBack = () => {
                choose("rngTick", player.world.history.tickToIndex(400));
                return player.world.tick === 400 && colors() === atMark;
            };
            const isBackAgain = slideBack();
            tickTo(430);
            return isBack && isRepeated && isBackAgain && slideBack();
        });
    `);
    report(problems, seen.every(isSame => isSame), "also from a late mark, where the player has to remember the things");
}

// Things made by hand, so that we know what they do. No rule is needed: the player
// only follows what it is shown.
async function checkKinds(browser, problems) {
    await browser.open(PLAYER);
    const seen = await inPage(browser, `
        const SIZE = 128, ALIVE = 0x01FFFFFF;
        const rectangle = (left, bottom, width, height) => Array.from({ length: width * height },
            (_, i) => [left + i % width, bottom + Math.floor(i / width)]);
        // what is alive at a tick -> the color of the first cell of each thing, at each tick
        const watch = (thingsAt, ticks) => {
            let follower;
            return Array.from({ length: ticks }, (_, tick) => {
                const things = thingsAt(tick);
                const spots = things.map(thing => thing.map(([x, y]) => (x & (SIZE - 1)) + (y & (SIZE - 1)) * SIZE));
                const state = new Uint32Array(SIZE * SIZE);
                spots.flat().forEach(spot => { state[spot] = ALIVE; });
                if (follower) follower.advance(tick, state);
                else follower = new player.ThingFollower(SIZE, tick, state);
                follower.paint(state, "kinds");
                return spots.map(([first]) => state[first] & 0xFFFFFF);
            });
        };
        const areDifferent = colors => new Set(colors).size === colors.length;

        const resters = watch(tick => [
            rectangle(60, 60, 2, 2),
            tick % 2 ? rectangle(70, 60, 3, 1) : rectangle(71, 59, 1, 3),
        ], 24);
        // each one alone, because they would meet when they cross the edge
        const directions = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
        const movers = directions.map(([dx, dy]) => watch(tick =>
            [rectangle(64 + dx * (50 + tick), 64 + dy * (50 + tick), 2, 1)], 24).flat());
        const first = [...resters[0], ...movers.map(colors => colors[0])];
        const [resting, blinking] = resters.at(-1);
        const moving = movers.map(colors => colors.at(-1));
        const last = [resting, blinking, ...moving];

        // two bodies touch for a moment, and then part for good
        const bodies = watch(tick => [
            rectangle(20, 20, 5, 4), rectangle(tick === 30 ? 27 : 28 + Math.max(0, tick - 40), 20, 4, 4),
        ].map((thing, i) => i === 1 && tick === 31 ? rectangle(28, 20, 4, 4) : thing), 60);
        // the full area with a hole, and something in the hole
        const [full, inside] = watch(tick => [
            rectangle(0, 0, SIZE, SIZE).filter(([x, y]) => Math.max(Math.abs(x - 64), Math.abs(y - 64)) > 20),
            rectangle(62, 62, 5, 5),
        ], 2).at(-1);
        const shrinking = watch(tick => [rectangle(20, 20, tick < 8 && tick % 2 === 0 ? 8 : 7, 2)], 40).flat();

        return {
            isNewUnsettled: new Set(first).size === 1 && !last.includes(first[0]),
            isResting: resting === blinking && !moving.includes(resting),
            isMoving: areDifferent(moving) && movers.every(colors => new Set(colors.slice(1)).size === 1),
            isBodyApart: areDifferent(bodies[29]) && !bodies[29].some(color => [...first, ...last].includes(color)),
            isCalm: bodies[31][0] === bodies[31][1] && bodies[30][0] === bodies[31][0],
            isOwnLater: areDifferent(bodies[59]),
            isFullWhite: full === 0xFFFFFF && inside !== full,
            isStillBody: new Set(shrinking.slice(0, 8)).size === 1 && shrinking[39] === resting,
        };
    `);
    report(problems, seen.isNewUnsettled, "by kind, what is small and new has one color, until a shape comes back");
    report(problems, seen.isResting, "what rests has one color, also if it blinks");
    report(problems, seen.isMoving, "each direction has another one, also across the edge");
    report(problems, seen.isBodyApart, "large bodies have their own");
    report(problems, seen.isCalm && seen.isOwnLater, "bodies that touch only change color when they stay apart");
    report(problems, seen.isFullWhite, "the full area of a big bang is white, what is born in its hole is not");
    report(problems, seen.isStillBody, "a body does not flicker when it is a little smaller at times, only later it is none");
}

// The player searches with shortcuts for cells that belong together. Here without any.
async function checkGroups(browser, problems) {
    await browser.open(PLAYER);
    const differences = await inPage(browser, `
        const SIZE = 64, REACH = ${REACH};
        const groupsOf = state => {
            const groups = new Uint32Array(state.length);
            let count = 0;
            state.forEach((cell, first) => {
                if (!isAlive(cell) || groups[first]) return;
                groups[first] = ++count;
                for (const queue = [first]; queue.length > 0;) {
                    const spot = queue.pop();
                    for (let dy = -REACH; dy <= REACH; dy++) {
                        for (let dx = -REACH; dx <= REACH; dx++) {
                            const x = (spot + dx) & (SIZE - 1), y = (Math.floor(spot / SIZE) + dy) & (SIZE - 1);
                            const other = x + y * SIZE; // spot + dx wraps within its row, SIZE is a power of 2
                            if (isAlive(state[other]) && !groups[other]) {
                                groups[other] = count;
                                queue.push(other);
                            }
                        }
                    }
                }
            });
            return groups;
        };
        // from single cells to a full world; in between, things reach around it
        return [0.01, 0.02, 0.03, 0.04, 0.05, 0.1, 0.5, 0.9, 1].filter(density => {
            const state = new Uint32Array(SIZE * SIZE).map(() => Math.random() < density ? 0x01FFFFFF : 0);
            return new player.ThingFollower(SIZE, 0, state).ids.join() !== groupsOf(state).join();
        });
    `);
    report(problems, differences.length === 0, "what belongs together is found as by a simple search");
}

// Only patterns without a color can be colored, so all of this has to happen
// before tick size / 2, when the player colors them by itself.
async function checkColoring(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=${size / 2 - 10}`);
    const seen = await inPage(browser, `
        ${VIEW_TOOLS}
        const RED = 0x0000FF; // the cells store blue, green, red
        const isRed = cell => isAlive(cell) && (cell & 0xFFFFFF) === RED;
        const isWhite = cell => isAlive(cell) && (cell & 0xFFFFFF) === 0xFFFFFF;
        const neighbors = i => [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx =>
            ((i + dx) & (${size} - 1)) + ((Math.floor(i / ${size}) + dy) & (${size} - 1)) * ${size}));
        // no two cells that touch each other have different colors
        const isWhole = state => state.every((cell, i) => !isAlive(cell) ||
            neighbors(i).every(j => !isAlive(state[j]) || (state[j] & 0xFFFFFF) === (cell & 0xFFFFFF)));

        const before = player.getCurrentState();
        // inside of a pattern, not a single cell
        const target = before.findIndex((cell, i) => isAlive(cell) && neighbors(i).filter(j => isAlive(before[j])).length > 3);
        const toPixels = cell => ((cell + 0.5) / ${size} - 0.5) * side;
        const [x, y] = [toPixels(target % ${size}), -toPixels(Math.floor(target / ${size}))];
        const untouched = cells();
        // the world follows the mouse, so the pattern is still under it at the end
        mouse("mousedown", x, y); mouse("mousemove", x + 40, y); mouse("mouseup", x + 40, y); mouse("click", x + 40, y);
        const isDragOnly = viewPort.center[0] !== 0 && cells() === untouched;
        click("btnResetView");

        mouse("mousedown", x, y); mouse("mouseup", x, y); mouse("click", x, y);
        const after = player.getCurrentState();
        const isPatternRed = before.every(cell => !isAlive(cell) || isWhite(cell)) && isRed(after[target]) &&
            isWhole(after) && after.some(isWhite) && after.every((cell, i) => isAlive(cell) === isAlive(before[i]));
        player.step(5);
        const isInherited = player.getCurrentState().some(isRed);

        click("btnResetWorld");
        player.step(${size / 2 - 10});
        click("btnLabel");
        const colored = player.getCurrentState();
        const colors = new Set(colored.filter(isAlive).map(cell => cell & 0xFFFFFF));
        const isColored = isWhole(colored) && !colored.some(isWhite) && colors.size > 1 &&
            colored.every((cell, i) => isAlive(cell) === isAlive(before[i]));
        choose("cbxColors", "things");
        const isOff = element("btnLabel").disabled;
        choose("cbxColors", "ancestry");
        return { isDragOnly, isPatternRed, isInherited, isColored, isOnlyForAncestry: isOff && !element("btnLabel").disabled };
    `);
    report(problems, seen.isPatternRed, "a click turns a pattern red, and only this one");
    report(problems, seen.isInherited, "what becomes of it is red, too");
    report(problems, seen.isDragOnly, "dragging a pattern does not color it");
    report(problems, seen.isColored, "the button gives all patterns a color");
    report(problems, seen.isOnlyForAncestry, "but only with the colors of ancestry");
}

async function checkFade(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=100`);
    const seen = await inPage(browser, `
        ${VIEW_TOOLS}
        const trails = () => player.getCurrentState().filter(cell => !isAlive(cell) && (cell & 0xFFFFFF) !== 0).length;
        const look = () => ({ cells: cells(), picture: picture(), trails: trails() });
        const again = () => { click("btnResetWorld"); player.step(100); return look(); };
        check("cbxFade", false);
        const without = again();
        check("cbxFade", true);
        const faded = again();
        check("cbxFade", false);
        player.step(1);
        const trailsAfter = trails();
        const last = again();
        return {
            isFaded: without.trails === 0 && faded.trails > 0 && !isSamePicture(faded.picture, without.picture),
            isSame: faded.cells === without.cells,
            isOff: trailsAfter === 0 && isSamePicture(last.picture, without.picture),
        };
    `);
    report(problems, seen.isFaded, "with fade, dying cells leave a trail");
    report(problems, seen.isSame, "trails do not touch the cells");
    report(problems, seen.isOff, "without fade, the trails are gone");
}

async function checkMarks(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}`);
    const seen = await inPage(browser, `
        if (!player.paused) click("btnPause");
        choose("rngSpeed", ${MARK_SPEED});
        click("btnResetWorld");
        const isOff = id => element(id).disabled;
        const isStartOff = isOff("btnPreviousMark") && isOff("btnNextMark") && isOff("rngTick");
        const past = new Map([[0, cells()]]);
        const play = tick => {
            while (player.world.tick < tick) { player.step(1); past.set(player.world.tick, cells()); }
        };
        play(120);
        // where we are, if everything looks as it did then
        const here = () => cells() === past.get(player.world.tick) ? player.world.tick : "wrong cells";
        const press = (id, times) => Array.from({ length: times }, () => { click(id); return here(); }).join();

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
        const isRepeated = cells() === expected;

        const { min, max } = element("rngTick");
        const slide = position => { choose("rngTick", position); return here(); };
        const slid = [min, 1, 2, max].map(slide).join();
        click("btnPreviousMark");
        const position = element("rngTick").value;
        click("btnPause");
        const wasRunning = !player.paused;
        const slidRunning = slide(1);
        return { isStartOff, back, isFirst, forth, isLast, passed, isRepeated, slid, position,
            isPaused: wasRunning && player.paused && slidRunning === 50 };
    `);
    report(problems, seen.back === "100,50,0", "the button goes back from mark to mark");
    report(problems, seen.forth === "50,100,120", "and forward again, to where we came from");
    report(problems, seen.passed === "100 130", "this temporary mark is gone when the world has gone on");
    report(problems, seen.isRepeated, "from a mark, the world goes on as before");
    report(problems, seen.isStartOff && seen.isFirst && seen.isLast, "without a mark to go to, the buttons are off");
    report(problems, seen.slid === "0,50,100,130" && seen.position === "2", "the slider goes to the marks, and shows where we are");
    report(problems, seen.isPaused, "also while the world is running, which pauses it");
}

async function checkRuleButtons(browser, problems, { size, start, rule }) {
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}&tick=50`);
    const seen = await inPage(browser, `
        const states = () => Array.from(player.getCurrentState(), isAlive);
        const entered = () => element("edtRule").value + " " + element("cbxInitial").value;
        // a new world has begun, and the link leads to it
        const isNew = () => player.world.tick === 0 && location.search.includes(element("edtRule").value);
        const press = id => {
            player.step(1);
            click(id);
            return { rule: player.world.rule.array, isNew: isNew() };
        };

        const before = { states: states(), entered: entered() };
        const inverted = press("btnInvert");
        const isOther = entered() !== before.entered;
        player.step(50);
        const isNegative = states().every((isOn, i) => isOn !== before.states[i]);
        const isInverted = inverted.isNew && isOther && isNegative;
        click("btnInvert");
        const isBack = entered() === before.entered;

        const changes = Array.from({ length: 10 }, () => {
            const old = player.world.rule.array;
            const { rule, isNew } = press("btnMutate");
            return isNew ? rule.filter((state, i) => state !== old[i]).length : NaN;
        });
        const isMutated = changes.every(count => count === 1);

        const pressRandom = density => {
            element("nbrDensity").value = density;
            const { rule, isNew } = press("btnRandom");
            return { isNew, text: rule.join(""), living: rule.filter(state => state === 1).length };
        };
        const random = Array.from({ length: 5 }, () => pressRandom(""));
        const isRandom = random.every(({ isNew }) => isNew) && new Set(random.map(({ text }) => text)).size > 1;
        const isEmptyQuiet = random.every(({ text }) => text[0] === "0");
        const density = [0, 100].map(density => pressRandom(density).living).join();
        return { isInverted, isBack, isMutated, isRandom, isEmptyQuiet, density };
    `);
    report(problems, seen.isInverted, "inverting shows the negative of the world");
    report(problems, seen.isBack, "inverting twice leads back");
    report(problems, seen.isMutated, "a mutation changes one entry of the rule and starts again");
    report(problems, seen.isRandom && seen.isEmptyQuiet, "random gives another rule, where nothing comes from nothing");
    report(problems, seen.density === "0,511", "the density tells how many entries bring life");
}

async function checkSettings(browser, problems) {
    await browser.open(PLAYER);
    const look = `
        if (!player.paused) click("btnPause");
        tickTo(100);
        const state = player.getCurrentState();
        const hasTrails = state.some(cell => !isAlive(cell) && (cell & 0xFFFFFF) !== 0);
        // so early, ancestry has not colored anything yet
        const isColored = state.some(cell => isAlive(cell) && (cell & 0xFFFFFF) !== 0xFFFFFF);
        return { speed: element("outTicksPerSec").value, fade: element("cbxFade").checked, hasTrails,
            colors: element("cbxColors").value, isColored };
    `;
    await inPage(browser, `choose("rngSpeed", 7); check("cbxFade", true); choose("cbxColors", "things");`);
    await browser.open(PLAYER, { keepsSettings: true });
    const first = await inPage(browser, look);
    await inPage(browser, `choose("rngSpeed", 2); check("cbxFade", false); choose("cbxColors", "ancestry");`);
    await browser.open(PLAYER, { keepsSettings: true });
    const second = await inPage(browser, look);
    report(problems, first.speed === "250 tick/s" && second.speed === "5 tick/s", "the speed is still the same after a reload");
    report(problems, first.fade && first.hasTrails && !second.fade && !second.hasTrails, "also fade");
    report(problems, first.colors === "things" && first.isColored && second.colors === "ancestry" && !second.isColored,
        "and the colors");
}

async function checkFirstVisit(browser, problems, { size, start, rule }) {
    const look = `return { isDonut: player.viewPort.isDonut, fade: element("cbxFade").checked,
        colors: element("cbxColors").value, world: element("cbxFamous").value, url: location.href };`;
    await browser.open(PLAYER, { isFirstVisit: true });
    const first = await inPage(browser, look);
    await browser.open(first.url); // the player has completed the address, this is like reloading
    const reloaded = await inPage(browser, look);
    const square = await inPage(browser, `click("btnDonut"); ${look}`);
    await browser.open(square.url);
    const reloadedSquare = await inPage(browser, look);
    await browser.open(`${PLAYER}?size=${size}&initial=${start}&rule=${rule}`);
    const linked = await inPage(browser, look);
    await browser.open(`${PLAYER}?rule=${rule}`);
    const { size: defaultSize, initial } = await inPage(browser, `return player.world.config;`);
    report(problems, first.isDonut && first.fade && first.colors === "kinds" && first.world === "smokers",
        "who comes for the first time sees the smokers on a donut, with fade and by kind");
    report(problems, defaultSize === "256" && initial === "bigbang", "old links that leave out something still lead to the same world");
    report(problems, reloaded.isDonut && !square.isDonut && !reloadedSquare.isDonut, "a reload shows the same as before");
    report(problems, !linked.isDonut, "a link to a world still shows the square");
}

async function checkFamous(browser, problems) {
    await browser.open(`${PLAYER}?initial=random`);
    const seen = await inPage(browser, `
        const list = element("cbxFamous");
        const look = () => ({ chosen: list.value, title: document.title, tick: player.world.tick,
            initial: player.world.config.initial, size: player.world.size ?? player.world.width });
        const before = look();
        const names = [...list.options].map(option => option.value).filter(name => name);
        const worlds = names.map(name => { player.step(1); choose("cbxFamous", name); return look(); });
        choose("cbxFamous", "smokers");
        const smokers = look();
        choose("cbxSize", 128);
        click("btnResetWorld");
        const smaller = look();
        click("btnMutate");
        return { before, names, worlds, smokers, smaller, mutated: look() };
    `);
    report(problems, seen.names.length > 0 && seen.worlds.every(({ chosen, title, tick, initial }, i) =>
        chosen === seen.names[i] && title === seen.names[i] && tick === 0 && initial === "invbang"),
        "each world of the hall of fame can be chosen");
    report(problems, seen.smokers.size === 512 && seen.smaller.size === 128 && seen.smaller.chosen === "smokers",
        "in its own size, but it is still the same in another one");
    report(problems, seen.before.chosen === "" && seen.mutated.chosen === "", "other worlds are not in there");
}

async function checkCycle(browser, problems) {
    const scene = JSON.parse(fs.readFileSync(CYCLE_SCENE, "utf-8"));
    const link = `${PLAYER}?size=${CYCLE.size}&initial=${scene.initial}&rule=${scene.rule}`;
    const look = () => inPage(browser, `
        player.updateStatus();
        return { paused: player.paused, tick: player.world.tick, text: element("outCycle").value };
    `);
    const text = `↻ ${CYCLE.period} since ${CYCLE.start}`;
    const first = Math.ceil((CYCLE.start + CYCLE.period) / 16) * 16; // looks every 16 ticks

    await browser.open(`${link}&tick=${first - 1}`);
    const before = await look();
    report(problems, before.text === "" && before.tick === first - 1, "before a world repeats, nothing is shown");
    await browser.open(`${link}&tick=${first + 5}`);
    const linked = await look();
    report(problems, linked.text === text && linked.tick === first + 5, "start and period of a cycle are exact");

    await browser.open(link);
    await inPage(browser, `choose("rngSpeed", 9);`);
    const isPaused = () => browser.evaluate("window.player.paused");
    await waitFor(isPaused);
    const played = await look();
    report(problems, played.text === text && played.tick === first, "a running world pauses when it repeats");
    await inPage(browser, `click("btnPause");`);
    await waitFor(() => browser.evaluate(`window.player.world.tick > ${first + CYCLE.period + 16}`));
    report(problems, !(await isPaused()), "but only once");
    const again = await inPage(browser, `
        if (player.paused) click("btnPause");
        click("btnResetWorld");
        while (!player.paused) player.step(1);
        click("btnResetWorld");
        player.updateStatus();
        return { paused: player.paused, text: element("outCycle").value };
    `);
    report(problems, !again.paused && again.text === "", "and the next world runs again");
}

async function checkTitle(browser, problems, rule) {
    const titleAfter = button => inPage(browser, `click("${button}"); return document.title;`);
    await browser.open(`${PLAYER}?rule=${rule}&name=find-00008`);
    const titles = [await titleAfter("btnResetWorld"), await titleAfter("btnMutate")];
    await browser.open(`${PLAYER}?rule=${rule}`);
    titles.push(await titleAfter("btnResetWorld"));
    report(problems, titles.join() === "find-00008,CA2D Player,race",
        "the title is the name of the world, until it becomes another one");
}

async function checkTabs(browser, problems) {
    await browser.open(PLAYER);
    const lag = await inPage(browser, `
        const timer = new player.Timer(() => {}, 10);
        timer.start();
        timer.startTime -= 5000; // as if the tab had slept
        timer.tick();
        timer.stop();
        return performance.now() - timer.startTime;
    `);
    report(problems, lag < 1000, "after a time in the background, a world does not run in fast motion");

    const link = `${PLAYER}#tab=album`;
    const first = await browser.openTab(link);
    const second = await browser.openTab(link);
    await waitFor(async () => !(await browser.tabs()).includes(first));
    const left = await browser.tabs();
    report(problems, left.includes(second) && left.length === 2, "links with the same tab share one, others stay");
}

// --- Pictures -----------------------------------------------------------------

async function compare(commit) {
    const folder = path.join(ROOT, "build", "player-compare");
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    execFileSync("git", ["archive", `--output=${folder}/old.tar`, commit, "web/player"], { cwd: ROOT });
    execFileSync("tar", ["-xf", "old.tar"], { cwd: folder }); // relative, some take C: for a computer
    const old = path.join(folder, "web", "player");
    const source = path.join(old, "src", "main.ts");
    if (fs.existsSync(source)) { // it was plain JavaScript before
        const { build } = await import("esbuild"); // options as in pls.yml
        await build({ entryPoints: [source], outfile: path.join(old, "player.js"),
            bundle: true, format: "iife", target: "es2022" });
    }

    // drawn by the GPU, the sliders differ by one shade from run to run
    const browser = await openBrowser(COMPARE_PROFILE, ["--window-size=1100,900", "--disable-gpu-rasterization"]);
    try {
        const before = await takePictures(browser, pathToFileURL(path.join(old, "index.html")).href);
        const now = await takePictures(browser, PLAYER);
        const different = [...now.keys()].filter(name => !now.get(name).equals(before.get(name)));
        for (const name of different) {
            fs.writeFileSync(path.join(folder, `${name}-old.png`), before.get(name));
            fs.writeFileSync(path.join(folder, `${name}-new.png`), now.get(name));
        }
        console.log(`${now.size} pictures, ${different.length} differ from ${commit}`);
        if (different.length > 0 || browser.exceptions.length > 0) {
            console.error([...browser.exceptions, ...different, `see ${folder}`].join("\n"));
            process.exitCode = 1;
        }
    } finally {
        await browser.close();
    }
}

async function takePictures(browser, page) {
    const pictures = new Map();
    const take = async (name, action) => {
        // TPS and FPS are different every time
        await inPage(browser, `${action};
            element("outTPS").style.visibility = element("outFPS").style.visibility = "hidden";
            player.updateStatus(); player.render();`);
        pictures.set(name, await browser.picture());
    };
    for (const { name, size, start, rule, tick } of JSON.parse(fs.readFileSync(RECORDING, "utf-8"))) {
        const link = `${page}?size=${size}&initial=${start}&rule=${rule}&tick=${tick}`;
        await browser.open(link);
        for (const shape of ["square", "donut"]) {
            for (const mode of ["ancestry", "things", "kinds", "story"]) {
                await take(`${name}-${size}-${tick}-${shape}-${mode}`, `choose("cbxColors", "${mode}")`);
            }
            await inPage(browser, `click("btnDonut")`);
        }
        await take(`${name}-${size}-${tick}-fade`, `check("cbxFade", true); tickTo(${tick + 50})`);
        await browser.open(`${link}&x=20&y=-10&width=40&height=30`);
        await take(`${name}-${size}-${tick}-area`, "");
    }
    return pictures;
}

// --- The browser --------------------------------------------------------------

async function openBrowser(profile = PROFILE, options = []) {
    const program = BROWSERS.find(file => fs.existsSync(file));
    if (!program) {
        throw Error(`no Chrome or Edge found in any of:\n${BROWSERS.join("\n")}`);
    }
    const portFile = path.join(profile, "DevToolsActivePort"); // written by the browser
    fs.rmSync(portFile, { force: true });
    const child = spawn(program, [
        "--headless=new", "--no-first-run", "--remote-debugging-port=0",
        `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader", ...options, "about:blank",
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
        async picture() {
            return Buffer.from((await send("Page.captureScreenshot")).result.data, "base64");
        },
        // With the colors of ancestry, unless it is the first visit or keeps the settings
        // of the check before: the others are slower, and end long steps early.
        async open(address, { keepsSettings = false, isFirstVisit = false } = {}) {
            if (!keepsSettings) {
                await send("Storage.clearDataForOrigin", { origin: "file://", storageTypes: "local_storage" });
            }
            const source = keepsSettings || isFirstVisit ? "" :
                `localStorage.setItem(location.pathname + "/settings/", '{"colors":"ancestry"}')`;
            const { identifier } = (await send("Page.addScriptToEvaluateOnNewDocument", { source })).result;
            await send("Page.navigate", { url: address });
            // the browser writes the drive as C:, a terminal may say c:
            const isReady = `location.href.toLowerCase().startsWith("${address.split(/[?#]/)[0].toLowerCase()}") && document.readyState === "complete"`;
            await waitFor(() => evaluate(isReady), async () =>
                `${address} ${await evaluate("location.href + ' ' + document.readyState")} ${JSON.stringify(await ask("list"))}`);
            await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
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

const compareAt = process.argv.indexOf("--compare");
await (compareAt < 0 ? main() : compare(process.argv[compareAt + 1] ?? "HEAD"));
