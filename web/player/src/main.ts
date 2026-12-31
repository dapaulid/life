import "./page/console-redirect"; // must be first to log all errors
import examples from "./examples.json";
import * as glx from "./gl/glx";
import { famousName, findCycle, findFamous, FIRST_WORLD, HALL_OF_FAME } from "./hall-of-fame";
import { Controls } from "./page/controls";
import { closeOlderTabs, type LinkParams, readLink, readMoment, updateLink, type WorldConfig } from "./page/link";
import { log, sendPicture, setTickSource } from "./page/log";
import { offerLook, takePicture } from "./page/look";
import { showMeasurements } from "./page/measurements";
import { chooseSettings, forgetSettings, rememberSetting, type SettingName, withDefaultPanels } from "./page/settings";
import { describeMoment, logMoments } from "./moments";
import { Dice } from "./dice";
import { Playback } from "./playback";
import { ThingFollower } from "./things";
import { Timer } from "./timer";
import { Pursuit } from "./pursuit";
import { Renderer } from "./view/renderer";
import type { Area } from "./view/viewport";
import { hasBands } from "./world/bands";
import { CycleDetector } from "./world/cycle";
import { History } from "./world/history";
import { judge } from "./world/judge";
import { PackedCells } from "./world/packed-cells";
import { mirror, randomRule } from "./world/random-rule";
import { Rule } from "./world/rule";
import { createCellPrograms, setFade } from "./world/simulation";
import { World } from "./world/world";

const DEFAULT_TITLE = document.title;
// Whatever a link leaves out. Must not change, or old links lead to other worlds.
const DEFAULT_CONFIG: WorldConfig = {
    size: "256",
    initial: "bigbang",
    rule: examples.creatures,
};
const DICE_INITIAL = "invbang";
const STATUS_INTERVAL_MS = 100;
const SLOW_SHARE = 0.8; // of the speed that was chosen; for the log
// A click may miss a thing by so much, because most of them move.
const CLICK_REACH_PIXELS = 60;
const MIN_CLICK_REACH = 2; // cells
const MAX_CLICK_REACH = 64;

// --- Start --------------------------------------------------------------------

const link = readLink(DEFAULT_CONFIG, FIRST_WORLD, findFamous);
if (link.tab) {
    closeOlderTabs(link.tab);
}

const controls = new Controls({
    pressCanvas,
    clickCanvas,
    togglePause: () => playback.togglePause(),
    tick: () => playback.step(1),
    goToPreviousMark: () => playback.goToPreviousMark(),
    goToNextMark: () => playback.goToNextMark(),
    moveTickSlider,
    holdTickSlider: isHeld => playback.hold(isHeld),
    reset,
    zoomIn: () => viewPort.zoom(2.0),
    zoomOut: () => viewPort.zoom(0.5),
    resetView: () => viewPort.reset(),
    toggleDonut,
    changeSpeed,
    changeFade,
    changeBuffering: () => playback.setBuffering(controls.isBuffering),
    changeColors,
    chooseFamous,
    mutate,
    invert,
    random,
    labelPatterns,
    saveWorld: () => downloadAsJson(config, config.rule),
    keepSize,
    keepSetting,
    resetEverything,
});
const gl = glx.createContext(controls.canvas, { antialias: true });
const cellPrograms = createCellPrograms(gl);
const renderer = new Renderer(gl, controls.canvas, cellPrograms.tick, () => playback.world.simulation.texture,
    aim, () => playback.stopPursuit());
const { viewPort } = renderer;

controls.offerChoices(gl.getParameter(gl.MAX_TEXTURE_SIZE), HALL_OF_FAME);
const settings = chooseSettings(link);
controls.enterSettings(withDefaultPanels(settings));
updateLink({ name: link.name, ...settings });
let config: WorldConfig = { rule: link.rule, initial: link.initial, size: settings.size }; // of the world we see
controls.enterConfig(config);
changeFade();
if (settings.view == "donut") {
    viewPort.toggleDonut();
}
controls.showView(viewPort.isDonut);

// from the link, until it becomes another world
let name = link.name ?? null;

const dice = new Dice();
let lastRate = 0; // ticks per second
let isSlow = false;
let pressed: { things: ThingFollower, id: number | null } | null = null; // see pressCanvas()

const linkedRule = controls.readRule();
const playback = new Playback(linkedRule ? createWorld(linkedRule) : createDefaultWorld(),
    controls.colorMode, controls.ticksPerSec, refresh);
setTickSource(() => playback.world.storyTick);
logWorld();
logMoments(playback, viewPort);
offerLook(look);
controls.canvas.addEventListener("webglcontextlost", () => log("lost-gpu"));
refresh();
controls.showRates(0, 0, false);
setInterval(updateRates, 1000);
updateStatus();
setInterval(updateStatus, STATUS_INTERVAL_MS);
playback.start();
if (linkedRule) {
    showMoment(link);
}
playback.setBuffering(controls.isBuffering);
if (Number(link.measure) > 0) {
    showMeasurements(Number(link.measure), reset);
}

// --- Worlds -------------------------------------------------------------------

function reset(): void {
    const rule = controls.readRule();
    if (rule) { // otherwise the current world goes on
        playback.changeWorld(createWorld(rule), controls.colorMode);
        logWorld();
    }
}

function logWorld(): void {
    log("world", describeWorld());
}

function describeWorld() {
    const { size, initial, rule } = config;
    return { name: document.title, size, start: initial, rule };
}

// the world that the controls describe, also as link and title
function createWorld(rule: Rule): World {
    const old = config;
    config = controls.config;
    if (old.rule != config.rule || old.initial != config.initial) {
        name = null;
    }
    const famous = famousName(config);
    const { size, initial, rule: code } = config;
    const isNameEnough = famous && (!name || name == famous);
    updateLink({
        size, ...(isNameEnough ? { name: famous, initial: null, rule: null } : { name, initial, rule: code }),
        // a moment of the world before means nothing in this one
        tick: null, x: null, y: null, width: null, height: null,
    });
    controls.showFamous(famous);
    document.title = name || famous || exampleName(config.rule) || DEFAULT_TITLE;
    return new World(gl, cellPrograms, rule, controls.worldSize, config.initial,
        findCycle(famous, controls.worldSize));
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
        controls.enterConfig({ ...world, size: controls.config.size });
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

// A world worth a look. But whoever chooses the density or another start is experimenting,
// and gets any rule: most have no such world, and the dice only knows the inv bang.
function random(): void {
    if (controls.density != null || controls.initial != DICE_INITIAL) {
        showRolled(Rule.random(2, controls.density).encode());
    } else if (!dice.isRolling) {
        void rollDice();
    }
}

async function rollDice(): Promise<void> {
    const { world } = playback;
    const start = performance.now();
    controls.showRolling(true);
    const roll = await dice.roll();
    controls.showRolling(false);
    if (playback.world != world) {
        dice.putBack(roll); // somebody has chosen another world in the meantime
        return;
    }
    log("dice", { ms: Math.round(performance.now() - start), tried: roll.tried });
    showRolled(roll.rule);
}

// Runs at once, also after a pause: nobody rolls the dice to see a single cell.
function showRolled(rule: string): void {
    controls.enterRule(rule);
    reset();
    playback.resume();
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

// What counts is where things were when the button went down: until it is up again,
// the fast ones are gone. Not known if nobody follows things yet.
function pressCanvas(clientX: number, clientY: number): void {
    const { things } = playback.coloring;
    pressed = things && { things, id: findThing(things, clientX, clientY) };
}

// follows the thing that was clicked on
function clickCanvas(clientX: number, clientY: number): void {
    if (viewPort.inputHandled) {
        return; // after dragging
    }
    const things = playback.coloring.watchThings();
    const id = pressed?.things == things ? pressed.id : findThing(things, clientX, clientY);
    logClick(clientX, clientY, id != null);
    if (id == null) {
        playback.stopPursuit();
    } else {
        playback.pursue(id, [toCells(viewPort.focus[0]), toCells(viewPort.focus[1])]);
    }
}

function logClick(clientX: number, clientY: number, isOnThing: boolean): void {
    const { size } = playback.world;
    const at = viewPort.positionAt(clientX, clientY)?.map(x => Math.floor(toCells(x)) - size / 2);
    log("click", { at: at?.join() ?? "outside", thing: isOnThing });
}

// Shows Claude what is to be seen now. Its line in the log says everything, so that
// nobody has to search in the others.
async function look(): Promise<string> {
    const rate = lastRate;
    if (!playback.paused) {
        playback.togglePause();
    }
    const { world, pursuit } = playback;
    const { storyTick } = world;
    renderer.render(); // the canvas only keeps its picture until this function waits
    const picture = takePicture(controls.canvas);
    const thing = pursuit?.describe(world.tick);
    const box = pursuit?.box;
    const { rule, ...others } = describeWorld();
    const details = {
        ...others, ...describeMoment(world, viewPort),
        colors: controls.colorMode, fade: controls.isFading,
        tps: `${rate}/${controls.ticksPerSec}`,
        thing: thing && [thing.doing, thing.cells, thing.age, thing.event].filter(text => text).join(", "),
        thing_at: box && [box.x, box.y].map(x => Math.floor(x) - world.size / 2).join(),
        rule,
    };
    const blob = await picture;
    const file = blob && await sendPicture("look", blob);
    log("look", { picture: file ?? "missing", ...details }, storyTick);
    return file ? `Noted: ${file.replace(".png", "")}` : "Noted, but without a picture";
}

// the id of the thing closest to this point of the window, null if there is none
function findThing(things: ThingFollower, clientX: number, clientY: number): number | null {
    const position = viewPort.positionAt(clientX, clientY);
    if (!position) {
        return null;
    }
    const [column, row] = position.map(x => Math.floor(toCells(x)));
    const reach = Math.round(viewPort.distanceAt(clientX, clientY, CLICK_REACH_PIXELS) * playback.world.size / 2);
    return things.findNear(column, row, Math.max(MIN_CLICK_REACH, Math.min(MAX_CLICK_REACH, reach)));
}

// Keeps the thing that we follow in sight, and returns where it is.
function aim(): Area | null {
    const { pursuit, world } = playback;
    if (!pursuit) {
        viewPort.isCarried = false;
        return null;
    }
    const toPosition = (cells: number) => cells / world.size * 2 - 1;
    const now = performance.now();
    const [x, y] = pursuit.moveView(now);
    viewPort.carryTo(toPosition(x), toPosition(y), now);
    if (pursuit.isGliding || viewPort.isGliding) {
        renderer.requestRender();
    }
    const { box } = pursuit;
    return box && {
        x: toPosition(box.x), y: toPosition(box.y),
        width: 2 * box.width / world.size, height: 2 * box.height / world.size,
    };
}

// from a position in the view, -1 to 1
function toCells(position: number): number {
    return (position + 1) / 2 * playback.world.size;
}

function moveTickSlider(): void {
    playback.goTowards(controls.chosenTick);
}

function changeSpeed(): void {
    playback.setSpeed(controls.ticksPerSec);
    refresh();
}

function toggleDonut(): void {
    viewPort.toggleDonut();
    controls.showView(viewPort.isDonut);
    keepSetting("view", viewPort.isDonut ? "donut" : "square");
}

// in the address for this world, and in the browser for links that leave it out
function keepSetting(name: SettingName, value: string): void {
    rememberSetting(name, value);
    log("setting", { [name]: value });
    updateLink({ [name]: value });
}

// The address keeps the size of the world we see until there is a new one.
function keepSize(size: string): void {
    rememberSetting("size", size);
    log("setting", { size });
}

// As on the first visit. By loading the page again, so that the browser can go back
// to the world that was here.
function resetEverything(): void {
    log("reset", "everything");
    forgetSettings();
    location.href = location.pathname;
}

function changeFade(): void {
    setFade(gl, cellPrograms.tick, controls.isFading);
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
    controls.showState(playback); // the lookahead goes on by itself
    controls.showTick(playback.world);
    controls.showThing(playback.pursuit?.describe(playback.world.tick) ?? null);
}

function updateRates(): void {
    const { isTooSlow, isMeasurable } = playback;
    const ticks = playback.takeTickCount();
    controls.showRates(ticks, renderer.takeFrameCount(), isTooSlow);
    if (isMeasurable) {
        lastRate = ticks;
        logSpeed(ticks);
    }
}

// only when it changes, so the log tells when it began
function logSpeed(ticks: number): void {
    const speed = controls.ticksPerSec;
    if (isSlow != ticks < speed * SLOW_SHARE) {
        isSlow = !isSlow;
        log(isSlow ? "slow" : "fast", { tps: `${ticks}/${speed}` });
    }
}

// --- For the checks -----------------------------------------------------------

// What tools/player/ needs to check the player from outside.
const playerForChecks = {
    get paused() { return playback.paused; },
    get world() {
        const { tick, storyTick, reached, cycle, size, rule, history } = playback.world;
        const { lookahead } = playback.world;
        return { tick, storyTick, reached, lookahead, cycle, width: size, height: size, rule, history, config };
    },
    get pursuit() { return playback.pursuit; },
    viewPort,
    gl,
    step: (ticks?: number) => playback.step(ticks),
    render: () => renderer.render(),
    getCurrentState: () => playback.world.simulation.read(),
    findAlive: () => playback.world.simulation.findAlive(),
    updateStatus,
    ThingFollower,
    Pursuit,
    Timer,
    PackedCells,
    History,
    CycleDetector,
    Rule,
    judge,
    hasBands,
    randomRule,
    mirror,
};
export type PlayerForChecks = typeof playerForChecks;
Object.assign(window, { player: playerForChecks });
