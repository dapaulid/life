import "./console-redirect"; // must be first to log all errors
import coloring from "./coloring.json";
import { CycleDetector, hashCells } from "./cycle";
import * as donut from "./donut";
import examples from "./examples.json";
import * as glx from "./gl/glx";
import * as m3 from "./gl/m3";
import * as guiu from "./gui-utils";
import { Rule } from "./rule";
import { CA2D_FRAG } from "./shaders/ca2d-frag";
import { CA2D_VERT } from "./shaders/ca2d-vert";
import { DONUT_FRAG, DONUT_VERT } from "./shaders/donut";
import { SortedArray } from "./sorted-array";
import { isAlive, type Snapshot, ThingFollower } from "./things";
import { ViewportControl } from "./viewport";

// Cells as numbers of 32 bits, one after the other: 24 bits color, 5 state, 3 label
type Cells = Uint32Array;
type Mark = [tick: number, state: Cells];
type Color = [r: number, g: number, b: number, a: number];

// as in the input fields and in links, so all of it is text
interface WorldConfig {
    size: string;
    initial: string;
    rule: string;
}

interface Moment {
    tick?: string;
    x?: string;
    y?: string;
    width?: string;
    height?: string;
}

interface UrlParams extends WorldConfig, Moment {
    name?: string;
    tab?: string;
}

interface Settings {
    speed?: string; // index
    fade?: boolean;
    colors?: string;
}

// all of these are set by init()
let gui: ReturnType<typeof findGui>;
let viewPort: ViewportControl;
let gl: glx.GlxContext;
let currentState: WebGLTexture;
let lastState: WebGLTexture;
let frameBuffer: WebGLFramebuffer;
let squareProgram: glx.ProgramState; // also runs the simulation
let donutProgram: glx.ProgramState;

function ci(state: number, label: number): number {
    return state | (label << 5);
}

const stateColors = [
    color(0x00, 0x00, 0x00, ci(0, 0)),
    color(0xFF, 0xFF, 0xFF, ci(1, 0)),
];

const LABEL_COLORS = coloring.labels.map(({ color: [r, g, b] }, label): Color => [r, g, b, ci(0, label)]);

const DEFAULT_TITLE = document.title;

const default_config: WorldConfig = {
    size: "256",
    initial: 'bigbang',
    rule: examples.creatures,
};

const default_settings = {
    fade: true,
    speed: 5, // index
    colors: "ancestry",
};

// Following things needs to know what they did before: when it starts in the
// middle of a world, it looks back this far.
const FOLLOW_BACK_TICKS = 300;
// Following things is slow in large worlds. Rather fall behind than freeze the page.
const MAX_STEP_MS = 50;

const HISTORY_BYTES = 1024*1024*100;

class History {
    private readonly states = new Map<number, Cells>(); // by tick
    private readonly ticks = new SortedArray();
    private readonly capacity: number; // bytes
    private memoryUsage = 0; // bytes

    constructor(capacity: number) {
        this.capacity = capacity;
    }

    add(tick: number, state: Cells): boolean {
        if (this.has(tick)) {
            return false;
        }
        if (this.memoryUsage + state.byteLength > this.capacity) {
            // make room
            if (!this.freeMemory(state.byteLength)) {
                return false;
            }
        }
        this.states.set(tick, state);
        this.ticks.add(tick);
        this.memoryUsage += state.byteLength;
        console.debug("[History] added tick " + tick + ", memory usage: " + this.getUsagePercent() + "%");
        return true;
    }

    remove(tick: number): boolean {
        const state = this.get(tick);
        if (!state) {
            return false;
        }
        this.states.delete(tick);
        this.ticks.remove(tick);
        this.memoryUsage -= state.byteLength;
        console.debug("[History] removed tick " + tick + ", memory usage: " + this.getUsagePercent() + "%");
        return true;
    }

    get(tick: number): Cells | undefined {
        return this.states.get(tick);
    }

    has(tick: number): boolean {
        return this.states.has(tick);
    }

    indexToTick(index: number): number {
        return this.ticks.get(index);
    }

    tickToIndex(tick: number): number {
        return this.ticks.lowerBound(tick);
    }

    previous(tick: number): Mark | [null, null] {
        return this.best((mark, best) => mark < tick && (best == null || mark > best));
    }

    next(tick: number): Mark | [null, null] {
        return this.best((mark, best) => mark > tick && (best == null || mark < best));
    }

    get count(): number {
        return this.states.size;
    }

    get first(): number {
        return this.ticks.first;
    }

    get last(): number {
        return this.ticks.last;
    }

    empty(): boolean {
        return this.states.size == 0;
    }

    private freeMemory(bytes: number): boolean {
        // the oldest first, a Map keeps the order
        for (const [tick, state] of this.states) {
            if (bytes <= 0) {
                break;
            }
            this.remove(tick);
            bytes -= state.byteLength;
        }
        return bytes <= 0;
    }

    private best(isBetter: (tick: number, best: number | null) => boolean): Mark | [null, null] {
        let best: Mark | [null, null] = [null, null];
        for (const mark of this.states) {
            if (isBetter(mark[0], best[0])) {
                best = mark;
            }
        }
        return best;
    }

    private getUsagePercent(): number {
        return Math.round(this.memoryUsage / this.capacity * 100);
    }
}

// without cells until the first reset()
const world = {
    config: default_config,
    name: null as string | null, // from the link, until it becomes another world
    width: 0,
    height: 0,
    rule: null as Rule | null,
    tick: 0,
    history: new History(HISTORY_BYTES),
    tempLastMark: null as number | null,
    initialState: undefined as Cells | undefined, // missing if it is too large for the history
    cycleDetector: new CycleDetector(0, replay),
    follower: null as ThingFollower | null, // of things, only while their colors are shown
    followed: new WeakMap<Cells, Snapshot>(), // state in the history -> where the things were
    isPausedByCycle: false,
};

const speeds = [
    1, 2, 5, 10, 25, 50, 100, 250, 500, 1000
];

let framecount = 0;
let tickcount = 0;
let ticksPerSec = 0;

const stepTimer: guiu.Timer = new guiu.Timer(() => {
    const ticksPerStep = ticksPerSec / 1000 * stepTimer.interval;
    step(ticksPerStep);
});
const minStepInterval = 1000 / 60; // ms

// the elements of the page, with what happens when they are used
function findGui() {
    const canvas = guiu.findElement("canvas", HTMLCanvasElement);
    canvas.addEventListener("click", handleClick);
    canvas.addEventListener("dblclick", pause);
    const cbxColors = guiu.findElement("cbxColors", HTMLSelectElement);
    cbxColors.addEventListener("change", changeColors);
    return {
        canvas,
        // outputs
        outTPS: guiu.findElement("outTPS", HTMLOutputElement),
        outFPS: guiu.findElement("outFPS", HTMLOutputElement),
        outTicksPerSec: guiu.findElement("outTicksPerSec", HTMLOutputElement),
        outTick: guiu.findElement("outTick", HTMLOutputElement),
        outCycle: guiu.findElement("outCycle", HTMLOutputElement),
        // inputs
        cbxFade: guiu.findInput("cbxFade", fade),
        edtRule: guiu.findInput("edtRule"),
        cbxSize: guiu.findElement("cbxSize", HTMLSelectElement),
        cbxInitial: guiu.findElement("cbxInitial", HTMLSelectElement),
        cbxColors,
        nbrDensity: guiu.findInput("nbrDensity"),
        // buttons
        btnPause: guiu.findButton("btnPause", pause),
        btnTick: guiu.findButton("btnTick", () => step(1)),
        btnPreviousMark: guiu.findButton("btnPreviousMark", previousMark),
        btnNextMark: guiu.findButton("btnNextMark", nextMark),
        btnResetWorld: guiu.findButton("btnResetWorld", reset),
        btnZoomIn: guiu.findButton("btnZoomIn", zoomIn),
        btnZoomOut: guiu.findButton("btnZoomOut", zoomOut),
        btnResetView: guiu.findButton("btnResetView", resetView),
        btnDonut: guiu.findButton("btnDonut", () => viewPort.toggleDonut()),
        btnMutate: guiu.findButton("btnMutate", mutate),
        btnInvert: guiu.findButton("btnInvert", invert),
        btnRandom: guiu.findButton("btnRandom", random),
        btnLabel: guiu.findButton("btnLabel", labelPatterns),
        btnSaveWorld: guiu.findButton("btnSaveWorld", saveWorld),
        // sliders
        rngTick: guiu.findSlider("rngTick", () => {
            if (!paused) {
                pause();
            }
            moveToMark(Number(gui.rngTick.value));
        }),
        rngSpeed: guiu.findSlider("rngSpeed", updateTicksPerSec),
    };
}

function init(): void {

    gui = findGui();

    // init WebGL
    gl = glx.createContext(gui.canvas,
        CA2D_VERT, CA2D_FRAG,
        { antialias: true });
    gl.disable(gl.DEPTH_TEST);
    glx.setAttributes(gl, {
        a_position  : glx.rectangle(-1.0, -1.0, 2.0, 2.0),
        a_cellCoord : glx.rectangle( 0.0,  0.0, 1.0, 1.0),
    });
    frameBuffer = gl.createFramebuffer();
    squareProgram = glx.getState(gl);

    gl.getExtension('OES_standard_derivatives'); // for the shader of the donut
    donutProgram = glx.createProgram(gl, DONUT_VERT, DONUT_FRAG);
    glx.setAttributes(gl, { a_corner: donut.mesh() });
    glx.useProgram(gl, squareProgram);

    // create viewport for zooming and moving the canvas
    viewPort = new ViewportControl(gui.canvas, changed);

    // update framerate every second
    setIntervalAndRun(() => {
        // get rid of "fractional ticks"
        tickcount = Math.round(tickcount);
        gui.outTPS.value = "TPS: " + tickcount;
        gui.outTPS.classList.toggle("bad", (tickcount < ticksPerSec) && !paused);
        tickcount = 0;
        gui.outFPS.value = "FPS: " + framecount;
        framecount = 0;
    }, 1000);

    // populate world sizes
    const maxSize: number = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    for (let size = 16; size <= maxSize; size <<= 1) {
        const label = (size > 4096 ? "⚠️" : "") + size;
        gui.cbxSize.add(new Option(label, String(size)));
    }

    window.addEventListener('keydown', (e) => {
        // handle key
        switch (e.code) {
        case 'Space':
            if (e.ctrlKey) {
                step(1);
            } else {
                pause();
            }
            break;
        default:
            // ignore
            return;
        }
        // when we get here, we handled the key
        e.preventDefault();
        // is an input element focused?
        if (e.target instanceof HTMLInputElement) {
            // yes -> emit a warning, as we might "steal" its input,
            // which may not be what we want in all cases
            console.debug("global keydown handled while input element was active");
        }
    });

    // handle persistent settings
    const settings = (guiu.loadSettings() ?? {}) as Settings;
    // without settings this is no number, and the browser puts the slider in the middle
    gui.rngSpeed.value = String(settings.speed);
    gui.cbxColors.value = settings.colors || default_settings.colors;
    gui.cbxFade.checked = Boolean(settings.fade);
    fade();

    // at once and not when the tab closes: the next one may already be open
    for (const input of [gui.rngSpeed, gui.cbxFade, gui.cbxColors]) {
        input.addEventListener('input', saveSettings);
    }

    // read configuration from URL
    const params = getUrlParams(default_config);
    if (params.tab) {
        closeOlderTabs(params.tab);
    }
    world.config = params;
    world.name = params.name ?? null;
    gui.cbxSize.value = String(Math.min(Number(world.config.size), maxSize));
    gui.cbxInitial.value = world.config.initial;
    gui.edtRule.value = world.config.rule;

    reset();
    if (world.rule == null) {
        // the link has a broken rule: show another world, and what is wrong with the rule
        const brokenRule = gui.edtRule.value;
        gui.edtRule.value = default_config.rule;
        reset();
        gui.edtRule.value = brokenRule;
        readRule();
    }
    setIntervalAndRun(updateStatus, 100);
    stepTimer.start();
    if (world.rule != null && !gui.edtRule.validationMessage) {
        showMoment(params);
    }
}

let animate: number | null = null;
function changed(): void {
    // rendering already requested?
    if (animate != null) {
        // yes -> nothing to do
        return;
    }
    // schedule rendering before the next repaint
    animate = requestAnimationFrame(() => {
        // render a frame
        render();
        framecount++;
        // allow further render requests
        animate = null;
    });
}

function render(): void {

    // call resize handler for viewport,
    // as clientWIdth/height may sporadically change without resize event
    viewPort.handleResize();

    gl.viewport(0, 0, gui.canvas.width, gui.canvas.height);

    //draw to canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (viewPort.isDonut) {
        renderDonut();
        return;
    }
    glx.setUniforms(gl, {
        u_tick    : false,
        u_matrix  : viewPort.matrix,
        u_offset  : viewPort.offset,
        u_world   : currentState,
    });
    glx.draw(gl);
}

function renderDonut(): void {
    const { offset, scale, tilt } = viewPort;
    glx.useProgram(gl, donutProgram);
    glx.setUniforms(gl, {
        u_offset  : offset,
        u_scale   : scale,
        u_tilt    : tilt,
        u_tube    : donut.TUBE,
        u_distance: donut.DISTANCE,
        u_size    : donut.SIZE,
        u_world   : currentState,
    });
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0); // space shines through, see main.css
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    glx.draw(gl);
    gl.disable(gl.DEPTH_TEST);
    glx.useProgram(gl, squareProgram);
}

function prepareTicks(): void {
    gl.viewport(0, 0, world.width, world.height);

    glx.setUniforms(gl, {
        u_tick    : true,
        u_matrix  : m3.identity(),
        u_offset  : [0, 0],
        u_world   : currentState,
    });

    // lastState will receive output from fragment shader
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
}

// only the cells, without counting the tick
function simulateTick(): void {
    gl.bindTexture(gl.TEXTURE_2D, currentState);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lastState, 0);
    glx.draw(gl);

    // lastState is now our new currentState
    [currentState, lastState] = [lastState, currentState];
}

function step(ticks = 1): void {

    prepareTicks();

    // determine number of ticks considering last "fractional tick"
    const intTicks = Math.floor(ticks + tickcount % 1);
    const startTime = performance.now();

    for (let i = 0; i < intTicks; i++) {

        simulateTick();

        // increase time
        setTick(world.tick + 1);

        if (world.follower) {
            followThings(world.follower);
        }

        // set a navigation mark every second
        if (world.tick % ticksPerSec == 0) {
            setMark();
        }

        tickcount++;

        // stop where the world starts to repeat, but not on the way to the tick of a link
        if (checkCycle() && !paused) {
            pause();
            world.isPausedByCycle = true;
            break;
        }
        if (world.follower && performance.now() - startTime > MAX_STEP_MS) {
            break;
        }
    }

    // remember "fractional tick"
    tickcount += ticks - intTicks;

    updateControls();
    changed();
}

function checkCycle(): boolean {
    return world.cycleDetector.check(world.tick, () => hashCells(getCurrentState()));
}

// the hashes of the cells so many ticks after a tick of the past; the world stays where it is
function replay(tick: number, offsets: number[]): number[] {
    const here = getCurrentState();
    const [markTick, mark] = world.history.previous(tick + 1);
    // the first marks may be gone, to save memory
    setCurrentState(mark || firstState());
    prepareTicks();
    let now = markTick || 0;
    const hashes = offsets.map(offset => {
        for (; now < tick + offset; now++) {
            simulateTick();
        }
        return hashCells(getCurrentState());
    });
    setCurrentState(here);
    return hashes;
}

function firstState(): Cells {
    if (!world.initialState) {
        throw Error("the history has no room for a world of this size");
    }
    return world.initialState;
}

// --- Colors of things ---

function followThings(follower: ThingFollower): void {
    const cells = getCurrentState();
    follower.advance(world.tick, cells);
    follower.paint(cells, gui.cbxColors.value);
    setCurrentState(cells);
}

// begins to follow things as if we had done so for a while; the world stays where it is
function startFollowing(): void {
    const here = getCurrentState();
    const start = Math.max(0, world.tick - FOLLOW_BACK_TICKS);
    const [markTick, mark] = world.history.previous(start + 1);
    setCurrentState(mark || firstState());
    prepareTicks();
    for (let tick = markTick || 0; tick < start; tick++) {
        simulateTick();
    }
    const follower = new ThingFollower(world.width, start, getCurrentState());
    world.follower = follower;
    let cells = here;
    for (let tick = start + 1; tick <= world.tick; tick++) {
        simulateTick();
        cells = getCurrentState();
        follower.advance(tick, cells);
        follower.paint(cells, gui.cbxColors.value);
        setCurrentState(cells); // the shader makes the fading trails from it
    }
    // the labels were not calculated again
    setCurrentState(cells.map((cell, i) => (cell & 0x00FFFFFF) | (here[i] & 0xFF000000)));
}

function changeColors(): void {
    gui.btnLabel.disabled = gui.cbxColors.value != "ancestry";
    if (gui.cbxColors.value == "ancestry") {
        world.follower = null;
        setCurrentState(getCurrentState().map(cell => isAlive(cell) ?
            (cell & 0xFF000000) | (color(...LABEL_COLORS[cell >>> 29]) & 0x00FFFFFF) : cell));
    } else if (!world.follower) {
        startFollowing();
    } else {
        const cells = getCurrentState();
        world.follower.paint(cells, gui.cbxColors.value);
        setCurrentState(cells);
    }
}

// after going to a state in the history
function followFrom(state: Cells): void {
    const things = world.followed.get(state);
    if (world.follower && things) {
        world.follower.goTo(things);
    } else {
        world.follower = null; // starts again if needed
    }
    changeColors(); // it may have been stored with others
}

function posToIndex(pos: [number, number]): number {
    const x = pos[0] & (world.width - 1);
    const y = pos[1] & (world.height - 1);
    return x + world.width * y;
}

function indexToPos(i: number): [number, number] {
    return [i % world.width, i / world.width];
}

function floodFill(cells: Cells, startPos: [number, number], label: number): number {

    const color = LABEL_COLORS[label];
    const newCell = color[0] | (color[1] << 8) | (color[2] << 16) | (label << 29);

    let count = 0;
    const queue: number[] = [];
    for (let index: number | undefined = posToIndex(startPos); index !== undefined; index = queue.pop()) {
        const cell = cells[index];
        if (((cell & 0x1F000000) !== 0) && ((cell & 0xE0000000) === 0)) {
            cells[index] = newCell | (cell & 0x1F000000);
            count++;
            const pos = indexToPos(index);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx || dy) {
                        queue.push(posToIndex([pos[0] + dx, pos[1] + dy]));
                    }
                }
            }
        }
    }

    return count;
}

function labelPatterns(): void {
    let numPatterns = 0;

    const state = getCurrentState();

    const startTime = performance.now();
    let nextLabel = 2;
    for (let i = 0; i < state.length; i++) {
        const cell = state[i];
        if (((cell & 0x1F000000) != 0) && ((cell & 0xE0000000) == 0)) {
            const count = floodFill(state, indexToPos(i), nextLabel);
            if (count > 0) {
                numPatterns++;
                nextLabel = (nextLabel - 2 + 1) % 6 + 2;
            }
        }
    }
    console.debug("Labeled " + numPatterns + " patterns in " + (performance.now() - startTime) + " ms");
    setCurrentState(state);

    changed();
}

function handleClick(e: MouseEvent): void {
    if (viewPort.inputHandled) {
        // not for us
        return;
    }
    if (world.follower) {
        // things have their own colors
        return;
    }

    // which cell of the donut was hit is not calculated yet
    const pos = viewPort.isDonut ? null : viewPort.positionAt(e.clientX, e.clientY);
    if (!pos) {
        // outside
        return;
    }
    pos[0] = Math.floor((pos[0] + 1) * 0.5 * world.width);
    pos[1] = Math.floor((pos[1] + 1) * 0.5 * world.height);

    const state = getCurrentState();
    const count = floodFill(state, pos, 1);
    if (count > 0) {
        changed();
    }
    console.debug("Filled pixels:", count);
    setCurrentState(state);
}

let paused = false;
function pause(): void {
    world.isPausedByCycle = false;
    if (paused) {
        stepTimer.start();
        paused = false;
    } else {
        stepTimer.stop();
        paused = true;
    }
    updateControls();
}

function fade(): void {
    glx.setUniforms(gl, {
        u_fade: gui.cbxFade.checked
    });
}

// the rule from the input field, or null after telling the user what is wrong with it
function readRule(): Rule | null {
    let rule: Rule | null = null;
    let problem = "";
    try {
        rule = Rule.decode(gui.edtRule.value.trim());
    } catch (e) {
        problem = e instanceof Error ? e.message : String(e);
    }
    gui.edtRule.setCustomValidity(problem);
    gui.edtRule.reportValidity();
    return rule;
}

function reset(): void {

    const newRule = readRule();
    if (newRule == null) {
        return; // the current world goes on
    }

    // update world config from GUI
    if ((world.config.rule != gui.edtRule.value.trim()) || (world.config.initial != gui.cbxInitial.value)) {
        world.name = null;
    }
    world.config = {
        size: gui.cbxSize.value,
        rule: gui.edtRule.value.trim(),
        initial: gui.cbxInitial.value,
    };
    setUrlParams({ ...world.config });
    // a moment of the world before means nothing in this one
    setUrlParams({ tick: null, x: null, y: null, width: null, height: null, name: world.name });
    document.title = world.name || exampleName(world.config.rule) || DEFAULT_TITLE;

    // initialize world state from config
    world.width = Number(world.config.size);
    world.height = world.width;
    world.rule = newRule;
    world.history = new History(HISTORY_BYTES);
    world.tempLastMark = null;
    world.follower = null;
    world.followed = new WeakMap(); // forgets what the history forgets

    // build initial state
    let init = new Uint32Array(world.width * world.height);
    if (world.config.initial == "bigbang") {
        init.fill(stateColors[0]);
        init[init.length/2 + world.width/2] = stateColors[1];
    } else if (world.config.initial == "invbang") {
        init.fill(stateColors[1]);
        init[init.length/2 + world.width/2] = stateColors[0];
    } else if (world.config.initial == "random") {
        const probability = 0.15;
        init = init.map(() => stateColors[Math.random() < probability ? 1 : 0]);
    } else {
        throw Error("Invalid initial state: " + world.config.initial);
    }

    // empty texture
    lastState = glx.createTexture(gl, {
        src: null,
        width: world.width,
        height: world.height,
        min: gl.NEAREST,
        mag: gl.NEAREST,
        wrap: gl.REPEAT, // needs power of 2
    });
    // initial state
    currentState = glx.createTexture(gl, {
        src: init,
        width: world.width,
        height: world.height,
        min: gl.NEAREST,
        mag: gl.NEAREST,
        wrap: gl.REPEAT, // needs power of 2
    });

    // generate rule pixel data
    const rule = new Uint32Array(512);
    for (let i = 0; i < world.rule.length; i++) {
        rule[i] = stateColors[world.rule.array[i]];
    }

/*
    convolution kernel:

	 4 | 3 | 2
	---+---+---
	 5 | 0 | 1
	---+---+---
	 6 | 7 | 8

*/
    const [dx, dy] = [1.0 / world.width, 1.0 / world.height];
    const neighCoord = [
         0.0 * dx,  0.0 * dy,
         1.0 * dx,  0.0 * dy,
         1.0 * dx,  1.0 * dy,
         0.0 * dx,  1.0 * dy,
        -1.0 * dx,  1.0 * dy,
        -1.0 * dx,  0.0 * dy,
        -1.0 * dx, -1.0 * dy,
         0.0 * dx, -1.0 * dy,
         1.0 * dx, -1.0 * dy,
    ];

    glx.setUniforms(gl, {
        u_states  : world.rule.states,
        u_ruleSize: world.rule.length,
        u_neighCoord: neighCoord,
        u_labelColors: glx.colorToVec4(LABEL_COLORS),
        u_rule: glx.createTexture(gl, {
            src: rule,
            width: rule.length,
            height: 1,
            min: gl.NEAREST,
            mag: gl.NEAREST,
            wrap: gl.CLAMP_TO_EDGE,
        }),
    });

    // big bang conditions
    setTick(0);

    // remember initial state
    setMark();
    world.initialState = world.history.get(0);
    changeColors();
    world.cycleDetector = new CycleDetector(world.width, replay);
    checkCycle();
    if (world.isPausedByCycle) {
        pause(); // only the world before has come to its end
    }

    // ready to render
    updateControls();
    updateTicksPerSec();
    changed();
}

// goes to the tick and the area of a link, if it has any, and pauses there
function showMoment({ tick, x, y, width, height }: Moment): void {
    if (!(Number(tick) > 0)) {
        return;
    }
    pause();
    world.follower = null; // much faster, and only the last ticks count
    step(Math.floor(Number(tick)));
    changeColors();
    const area = [x, y, width, height].map(Number);
    if (area.every(Number.isFinite) && area[2] > 0 && area[3] > 0) {
        // as in src/bigbang/area.py
        const left = area[0] - Math.floor(area[2] / 2);
        const bottom = area[1] - Math.floor(area[3] / 2);
        viewPort.showRectangle(
            (2 * left + area[2]) / world.width, (2 * bottom + area[3]) / world.height,
            2 * area[2] / world.width, 2 * area[3] / world.height);
    }
    // reset() has removed them, but reloading the page should lead here again
    setUrlParams({ tick, x, y, width, height });
}

function zoomIn(): void {
    viewPort.zoom(2.0);
}

function zoomOut(): void {
    viewPort.zoom(0.5);
}

function resetView(): void {
    viewPort.reset();
}

function setCurrentState(data: Cells): void {
    // also selects its texture unit, otherwise we might replace the rule in another one
    glx.setUniforms(gl, { u_world: currentState });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA,
        world.width, world.height, 0, gl.RGBA,
        gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
    changed();
}

function getCurrentState(): Cells {
    const data = new Uint8Array(world.width * world.height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, currentState, 0);
    gl.readPixels(0, 0, world.width, world.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return new Uint32Array(data.buffer);
}

function random(): void {
    const density = gui.nbrDensity.value;
    gui.edtRule.value = Rule.random(2, density ? Number(density) : null).encode();
    reset();
}

function mutate(): void {
    const rule = readRule();
    if (rule == null) {
        return;
    }
    rule.mutate();
    gui.edtRule.value = rule.encode();
    reset();
}

function invert(): void {
    const rule = readRule();
    if (rule == null) {
        return;
    }
    gui.edtRule.value = rule.inverted().encode();
    if (gui.cbxInitial.selectedIndex == 0) {
        gui.cbxInitial.selectedIndex = 1;
    } else if (gui.cbxInitial.selectedIndex == 1) {
        gui.cbxInitial.selectedIndex = 0;
    }
    reset();
}

function updateStatus(): void {
    gui.outTick.value = String(world.tick);
    const cycle = world.cycleDetector.cycle;
    gui.outCycle.value = cycle ? `↻ ${cycle.period} since ${cycle.start}` : "";
}

function updateTicksPerSec(): void {
    ticksPerSec = speeds[Number(gui.rngSpeed.value)];
    gui.outTicksPerSec.value = ticksPerSec + " tick/s";
    stepTimer.setInterval(Math.max(1000 / ticksPerSec, minStepInterval));
}

function updateControls(): void {
    // update button states
    gui.btnPause.className = paused ? "button icon-play" : "button icon-pause";
    gui.btnTick.disabled = !paused;
    gui.btnPreviousMark.disabled = world.history.empty() || (world.history.first >= world.tick);
    gui.btnNextMark.disabled = world.history.empty() || (world.history.last <= world.tick);
    if (world.history.count > 1) {
        gui.rngTick.max = String(world.history.count-1);
        gui.rngTick.value = String(world.history.tickToIndex(world.tick));
        gui.rngTick.disabled = false;
    } else {
        // initial position: make slider appear on the right
        gui.rngTick.max = "1";
        gui.rngTick.value = "1";
        gui.rngTick.disabled = true;
    }
}

function setTick(tick: number): void {
    world.tick = tick;

    if (world.tick == Math.max(world.width, world.height) / 2) {
        labelPatterns();
    }
}

function setMark(): number {
    // did we surpass a temporary mark?
    if ((world.tempLastMark != null) && (world.tempLastMark < world.tick)) {
        // yes -> remove it
        world.history.remove(world.tempLastMark);
        world.tempLastMark = null;
    }
    // update history
    if (!world.history.has(world.tick)) {
        const state = getCurrentState();
        world.history.add(world.tick, state);
        if (world.follower) {
            world.followed.set(state, world.follower.snapshot());
        }
    }
    // update tick slider
    updateControls();
    return world.tick;
}

function moveToMark(index: number): void {
    const tick = world.history.indexToTick(index);
    const state = world.history.get(tick);
    if (!state) {
        throw Error("there is no mark " + index);
    }
    setCurrentState(state);
    setTick(tick);
    followFrom(state);
    updateControls();
}

function previousMark(): void {
    // do we have a mark here yet?
    if (world.history.last < world.tick) {
        // no -> set a temporary mark here so that we'll find back
        world.tempLastMark = setMark();
    }
    const [tick, state] = world.history.previous(world.tick);
    if (tick == null) {
        return;
    }
    setCurrentState(state);
    setTick(tick);
    followFrom(state);
    updateControls();
}

function nextMark(): void {
    const [tick, state] = world.history.next(world.tick);
    if (tick == null) {
        return;
    }
    setCurrentState(state);
    setTick(tick);
    followFrom(state);
    updateControls();
}

function downloadObjectAsJson(exportObj: object, exportName: string): void {
    const json = JSON.stringify(exportObj, null, 2);
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(json);
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href",     dataStr);
    downloadAnchorNode.setAttribute("download", exportName + ".json");
    document.body.appendChild(downloadAnchorNode); // required for firefox
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
}

function saveWorld(): void {
    downloadObjectAsJson(world.config, world.config.rule);
}

//------------------------------------------------------------------------------
// helpers
//------------------------------------------------------------------------------

function color(r: number, g: number, b: number, a: number): number {
    return r | (g << 8) | (b << 16) | (a << 24);
}

function setIntervalAndRun(handler: () => void, timeout: number): void {
    handler();
    setInterval(handler, timeout);
}

function saveSettings(): void {
    const settings: Settings = { speed: gui.rngSpeed.value, fade: gui.cbxFade.checked, colors: gui.cbxColors.value };
    guiu.saveSettings(settings);
}

// Like the target of a link in HTML: links with the same 'tab' share one tab.
// Browsers only allow this for tabs that have not been anywhere else before.
function closeOlderTabs(name: string): void {
    const channel = new BroadcastChannel("tab " + name);
    channel.onmessage = () => window.close();
    channel.postMessage("opened");
}

// VS Code encodes the '=' and '&' of links that it opens. Then all parameters
// arrive as the name of a single one, and have to be taken apart again.
// The parameters may also stand behind a '#': in links of a Markdown file,
// VS Code drops everything between '?' and '#'.
function readSearchParams(): URLSearchParams {
    const searchParams = new URLSearchParams(location.search);
    new URLSearchParams(location.hash.slice(1)).forEach((value, key) => searchParams.set(key, value));
    for (const name of [...searchParams.keys()]) {
        if (name.includes("=")) {
            searchParams.delete(name);
            new URLSearchParams(name).forEach((value, key) => searchParams.set(key, value));
        }
    }
    return searchParams;
}

function setUrlParams(params: Record<string, string | null | undefined>): void {
    const searchParams = readSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value) {
            searchParams.set(key, value);
        } else {
            searchParams.delete(key);
        }
    }
    window.history.replaceState(null, '', location.pathname + '?' + searchParams.toString());
}

function getUrlParams(defaults: WorldConfig): UrlParams {
    return { ...defaults, ...Object.fromEntries(readSearchParams()) };
}

// The examples all start with the big bang. These are for the inv bang:
//   triangle_to_grid  QrehILZSPUZUvQKfbKRJPDXvTBYrRDe--.BvV-WvQZvp--.7vQKPfmCXhTnvG-.-hWvlZVmZZrPvLSL-iXP-T3
//   growing_spark     gP000w0wU00wc400604sibwgC-wc225M84i02yk10j05w12bma00e00gM4zzz0018k12Ek84ig03gg102g0iE0
//   cool_maze         as in the examples
function exampleName(rule: string): string | undefined {
    return Object.entries(examples).find(([, example]) => example == rule)?.[0];
}

init();

// What tools/player.mjs needs to check the player from outside.
Object.assign(window, { player: {
    get paused() { return paused; },
    get world() { return world; },
    get viewPort() { return viewPort; },
    get gl() { return gl; },
    step,
    render,
    getCurrentState,
    updateStatus,
    ThingFollower,
    Timer: guiu.Timer,
} });
