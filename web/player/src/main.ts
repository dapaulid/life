import "./page/console-redirect"; // must be first to log all errors
import examples from "./examples.json";
import * as glx from "./gl/glx";
import { famousName, findFamous, FIRST_WORLD, HALL_OF_FAME } from "./hall-of-fame";
import { Controls } from "./page/controls";
import { closeOlderTabs, type LinkParams, readLink, readMoment, updateLink, type WorldConfig } from "./page/link";
import { loadSettings, saveSettings } from "./page/settings";
import { Playback } from "./playback";
import { ThingFollower } from "./things";
import { Timer } from "./timer";
import { Renderer } from "./view/renderer";
import { RED } from "./world/labels";
import { Rule } from "./world/rule";
import { createCellProgram, setFade } from "./world/simulation";
import { World } from "./world/world";

const DEFAULT_TITLE = document.title;
// Whatever a link leaves out. Must not change, or old links lead to other worlds.
const DEFAULT_CONFIG: WorldConfig = {
    size: "256",
    initial: "bigbang",
    rule: examples.creatures,
};
const STATUS_INTERVAL_MS = 100;

// --- Start --------------------------------------------------------------------

const link = readLink(DEFAULT_CONFIG, FIRST_WORLD);
if (link.tab) {
    closeOlderTabs(link.tab);
}

const controls = new Controls({
    clickCanvas,
    togglePause: () => playback.togglePause(),
    tick: () => playback.step(1),
    goToPreviousMark: () => playback.goToPreviousMark(),
    goToNextMark: () => playback.goToNextMark(),
    moveTickSlider,
    reset,
    zoomIn: () => viewPort.zoom(2.0),
    zoomOut: () => viewPort.zoom(0.5),
    resetView: () => viewPort.reset(),
    toggleDonut,
    changeSpeed,
    changeFade,
    changeColors,
    chooseFamous,
    mutate,
    invert,
    random,
    labelPatterns,
    saveWorld: () => downloadAsJson(config, config.rule),
    saveSettings: () => saveSettings(controls.settings),
});
const gl = glx.createContext(controls.canvas, { antialias: true });
const cellProgram = createCellProgram(gl);
const renderer = new Renderer(gl, controls.canvas, cellProgram, () => playback.world.simulation.texture);
const { viewPort } = renderer;

controls.offerChoices(gl.getParameter(gl.MAX_TEXTURE_SIZE), HALL_OF_FAME);
controls.enterSettings(loadSettings());
controls.enterConfig(link);
changeFade();
if (link.view == "donut") {
    toggleDonut();
}

// of the world we see; the name comes from the link, until it becomes another world
let config: WorldConfig = link;
let name = link.name ?? null;

const linkedRule = controls.readRule();
const playback = new Playback(linkedRule ? createWorld(linkedRule) : createDefaultWorld(),
    controls.colorMode, controls.ticksPerSec, refresh);
refresh();
controls.showRates(0, 0, false);
setInterval(updateRates, 1000);
updateStatus();
setInterval(updateStatus, STATUS_INTERVAL_MS);
playback.start();
if (linkedRule) {
    showMoment(link);
}

// --- Worlds -------------------------------------------------------------------

function reset(): void {
    const rule = controls.readRule();
    if (rule) { // otherwise the current world goes on
        playback.changeWorld(createWorld(rule), controls.colorMode);
    }
}

// the world that the controls describe, also as link and title
function createWorld(rule: Rule): World {
    const old = config;
    config = controls.config;
    if (old.rule != config.rule || old.initial != config.initial) {
        name = null;
    }
    // a moment of the world before means nothing in this one
    updateLink({ ...config, tick: null, x: null, y: null, width: null, height: null, name });
    const famous = famousName(config);
    controls.showFamous(famous);
    document.title = name || famous || exampleName(config.rule) || DEFAULT_TITLE;
    return new World(gl, cellProgram, rule, controls.worldSize, config.initial);
}

// instead of a link with a broken rule, which stays to be seen with what is wrong with it
function createDefaultWorld(): World {
    controls.enterRule(DEFAULT_CONFIG.rule);
    const world = createWorld(Rule.decode(DEFAULT_CONFIG.rule));
    controls.enterRule(link.rule);
    controls.readRule();
    return world;
}

function chooseFamous(famous: string): void {
    const world = findFamous(famous);
    if (world) {
        controls.enterConfig(world);
        reset();
    }
}

function mutate(): void {
    const rule = controls.readRule();
    if (rule) {
        rule.mutate();
        controls.enterRule(rule.encode());
        reset();
    }
}

function invert(): void {
    const rule = controls.readRule();
    if (rule) {
        controls.enterRule(rule.inverted().encode());
        controls.invertInitial();
        reset();
    }
}

function random(): void {
    controls.enterRule(Rule.random(2, controls.density).encode());
    reset();
}

// goes to the tick and the area of a link, if it has any, and pauses there
function showMoment(params: LinkParams): void {
    const moment = readMoment(params);
    if (!moment) {
        return;
    }
    const { world, coloring } = playback;
    playback.togglePause();
    coloring.stopFollowing(); // much faster, and only the last ticks count
    playback.step(moment.tick);
    coloring.repaint();
    if (moment.area) {
        const { left, bottom, width, height } = moment.area;
        viewPort.showRectangle(
            (2 * left + width) / world.size, (2 * bottom + height) / world.size,
            2 * width / world.size, 2 * height / world.size);
    }
    // createWorld() has removed them, but reloading the page should lead here again
    const { tick, x, y, width, height } = params;
    updateLink({ tick, x, y, width, height });
}

// The examples all start with the big bang. These are for the inv bang:
//   triangle_to_grid  QrehILZSPUZUvQKfbKRJPDXvTBYrRDe--.BvV-WvQZvp--.7vQKPfmCXhTnvG-.-hWvlZVmZZrPvLSL-iXP-T3
//   growing_spark     gP000w0wU00wc400604sibwgC-wc225M84i02yk10j05w12bma00e00gM4zzz0018k12Ek84ig03gg102g0iE0
//   cool_maze         as in the examples
function exampleName(rule: string): string | undefined {
    return Object.entries(examples).find(([, example]) => example == rule)?.[0];
}

function downloadAsJson(value: object, fileName: string): void {
    const anchor = document.createElement("a");
    anchor.href = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(value, null, 2));
    anchor.download = fileName + ".json";
    document.body.appendChild(anchor); // required for firefox
    anchor.click();
    anchor.remove();
}

// --- What the user does with this world ---------------------------------------

function clickCanvas(clientX: number, clientY: number): void {
    // after dragging, and things have their own colors
    if (viewPort.inputHandled || playback.coloring.isFollowing) {
        return;
    }
    // which cell of the donut was hit is not calculated yet
    const position = viewPort.isDonut ? null : viewPort.positionAt(clientX, clientY);
    if (!position) {
        return; // outside
    }
    const { world } = playback;
    const [column, row] = position.map(x => Math.floor((x + 1) * 0.5 * world.size));
    world.labelPatternAt(column, row, RED);
    renderer.requestRender();
}

function moveTickSlider(): void {
    const index = controls.markIndex; // pausing puts the slider back to where we are
    if (!playback.paused) {
        playback.togglePause();
    }
    playback.goToMark(index);
}

function changeSpeed(): void {
    playback.setSpeed(controls.ticksPerSec);
    refresh();
}

// the address remembers it, for reloading the page and for links
function toggleDonut(): void {
    viewPort.toggleDonut();
    updateLink({ view: viewPort.isDonut ? "donut" : null });
}

function changeFade(): void {
    setFade(gl, cellProgram, controls.isFading);
}

function changeColors(): void {
    playback.coloring.setMode(controls.colorMode);
    refresh();
}

function labelPatterns(): void {
    playback.world.labelPatterns();
    renderer.requestRender();
}

// --- What the user sees -------------------------------------------------------

function refresh(): void {
    controls.showState(playback);
    renderer.requestRender();
}

function updateStatus(): void {
    controls.showTick(playback.world);
}

function updateRates(): void {
    const { isTooSlow } = playback;
    controls.showRates(playback.takeTickCount(), renderer.takeFrameCount(), isTooSlow);
}

// --- For the checks -----------------------------------------------------------

// What tools/player/ needs to check the player from outside.
const playerForChecks = {
    get paused() { return playback.paused; },
    get world() {
        const { tick, size, rule, history } = playback.world;
        return { tick, width: size, height: size, rule, history, config };
    },
    viewPort,
    gl,
    step: (ticks?: number) => playback.step(ticks),
    render: () => renderer.render(),
    getCurrentState: () => playback.world.simulation.read(),
    updateStatus,
    ThingFollower,
    Timer,
};
export type PlayerForChecks = typeof playerForChecks;
Object.assign(window, { player: playerForChecks });
