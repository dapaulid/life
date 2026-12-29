import { type ColorMode, Coloring } from "./coloring";
import { Pursuit } from "./pursuit";
import { Timer } from "./timer";
import type { Mark, NoMark } from "./world/history";
import type { World } from "./world/world";

// Following things is slow in large worlds. Rather fall behind than freeze the page.
const MAX_STEP_MS = 50;
const MIN_STEP_INTERVAL_MS = 1000 / 60;

// Lets a world run, pauses it, and goes back in time.
export class Playback {
    private currentWorld: World;
    private currentColoring: Coloring;
    private currentPursuit: Pursuit | null = null;
    private readonly onChange: () => void;
    private readonly timer = new Timer(() => this.step(this.ticksPerSec / 1000 * this.timer.interval));
    private ticksPerSec = 0;
    private isPaused = false;
    private isPausedByCycle = false;
    // Since the last takeTickCount(). A step may be shorter than a tick: then
    // the fraction waits here until it is a whole one.
    private tickCount = 0;

    // onChange: something may look different now
    constructor(world: World, colorMode: ColorMode, ticksPerSec: number, onChange: () => void) {
        this.currentWorld = world;
        this.currentColoring = new Coloring(world, colorMode);
        this.onChange = onChange;
        this.setSpeed(ticksPerSec);
    }

    get world(): World {
        return this.currentWorld;
    }

    get coloring(): Coloring {
        return this.currentColoring;
    }

    // of a single thing
    get pursuit(): Pursuit | null {
        return this.currentPursuit;
    }

    // Follows the thing closest to this cell. Without one within this distance, it
    // stops to follow anything. From: the middle of the view, in cells.
    pursue(column: number, row: number, reach: number, from: [x: number, y: number]): void {
        const { world, coloring } = this;
        const things = coloring.watchThings();
        const id = things.findNear(column, row, reach);
        if (id == null) {
            this.stopPursuit();
            return;
        }
        this.currentPursuit = new Pursuit(things, world.size, id, from);
        this.onChange();
    }

    stopPursuit(): void {
        this.currentPursuit = null;
        this.coloring.stopWatching();
        this.onChange();
    }

    get paused(): boolean {
        return this.isPaused;
    }

    get isTooSlow(): boolean {
        return !this.isPaused && Math.round(this.tickCount) < this.ticksPerSec;
    }

    start(): void {
        this.timer.start();
    }

    // goes on with another world, running or paused as before
    changeWorld(world: World, colorMode: ColorMode): void {
        this.currentWorld = world;
        this.currentColoring = new Coloring(world, colorMode);
        this.currentPursuit = null;
        if (this.isPausedByCycle) {
            this.togglePause(); // only the world before has come to its end
        }
        this.setSpeed(this.ticksPerSec); // starts the clock again: do not catch up on the time this took
        this.onChange();
    }

    setSpeed(ticksPerSec: number): void {
        this.ticksPerSec = ticksPerSec;
        this.timer.setInterval(Math.max(1000 / ticksPerSec, MIN_STEP_INTERVAL_MS));
    }

    togglePause(): void {
        this.isPausedByCycle = false;
        if (this.isPaused) {
            this.timer.start();
        } else {
            this.timer.stop();
        }
        this.isPaused = !this.isPaused;
        this.onChange();
    }

    step(ticks = 1): void {
        const { world, coloring } = this;
        world.simulation.prepareTicks();

        // determine number of ticks considering last "fractional tick"
        const wholeTicks = Math.floor(ticks + this.tickCount % 1);
        const startTime = performance.now();

        for (let i = 0; i < wholeTicks; i++) {
            world.advance();
            coloring.followTick();
            this.currentPursuit?.advance();
            // set a navigation mark every second
            if (world.tick % this.ticksPerSec == 0) {
                this.setMark();
            }
            this.tickCount++;

            // stop where the world starts to repeat, but not on the way to the tick of a link
            if (world.checkCycle() && !this.isPaused) {
                this.togglePause();
                this.isPausedByCycle = true;
                break;
            }
            if (coloring.isFollowing && performance.now() - startTime > MAX_STEP_MS) {
                break;
            }
        }

        // remember "fractional tick"
        this.tickCount += ticks - wholeTicks;
        this.onChange();
    }

    // how many ticks there were since the last call
    takeTickCount(): number {
        const count = Math.round(this.tickCount);
        this.tickCount = 0;
        return count;
    }

    goToMark(index: number): void {
        const { history } = this.world;
        const tick = history.indexToTick(index);
        const state = history.get(tick);
        if (!state) {
            throw Error("there is no mark " + index);
        }
        this.goTo([tick, state]);
    }

    goToPreviousMark(): void {
        const { history, tick } = this.world;
        if (history.last < tick) {
            // no mark here yet: set one so that we'll find back
            this.setMark({ isTemporary: true });
        }
        this.goTo(history.previous(tick));
    }

    goToNextMark(): void {
        const { history, tick } = this.world;
        this.goTo(history.next(tick));
    }

    private setMark(options?: { isTemporary: boolean }): void {
        const state = this.world.setMark(options);
        if (state) {
            this.coloring.remember(state);
        }
    }

    private goTo([tick, state]: Mark | NoMark): void {
        if (tick != null) {
            const { things } = this.coloring;
            this.world.goTo(tick, state);
            this.coloring.comeBackTo(state);
            if (this.coloring.things == things) {
                this.currentPursuit?.jump();
            } else if (this.currentPursuit) {
                this.stopPursuit(); // nobody knows any more which thing it was
            }
        }
        this.onChange();
    }
}
