import { type ColorMode, Coloring } from "./coloring";
import { Pursuit } from "./pursuit";
import { stopwatch } from "./stopwatch";
import { Timer } from "./timer";
import type { Mark, NoMark } from "./world/history";
import { Lookahead } from "./world/lookahead";
import type { World } from "./world/world";

// Following things is slow in large worlds. Rather fall behind than freeze the page.
const MAX_STEP_MS = 50;
const MIN_STEP_INTERVAL_MS = 1000 / 60;
// In larger worlds there is no time left to calculate them ahead.
const MAX_BUFFERED_SIZE = 512;

// Lets a world run, pauses it, and goes back in time.
export class Playback {
    private currentWorld: World;
    private currentColoring: Coloring;
    private currentPursuit: Pursuit | null = null;
    private readonly onChange: () => void;
    private readonly timer = new Timer(() =>
        stopwatch.time("step", () => this.step(this.ticksPerSec / 1000 * this.timer.interval)));
    private ticksPerSec = 0;
    private isPaused = false;
    private isPausedByRest = false;
    private isHeld = false;
    private isBuffering = false;
    private hasStopped = false; // since the last takeTickCount(), so it says nothing about the speed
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

    // Id: of a thing in coloring.things. From: the middle of the view, in cells.
    pursue(id: number, from: [x: number, y: number]): void {
        const { world, coloring } = this;
        this.currentPursuit = new Pursuit(coloring.watchThings(), world.size, id, from);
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
        return this.isMeasurable && Math.round(this.tickCount) < this.ticksPerSec;
    }

    // whether the ticks since the last takeTickCount() tell how fast it is
    get isMeasurable(): boolean {
        return !this.isPaused && !this.isHeld && !this.hasStopped;
    }

    start(): void {
        this.timer.start();
    }

    // goes on with another world, running or paused as before
    changeWorld(world: World, colorMode: ColorMode): void {
        this.currentWorld.lookahead?.stop();
        this.currentWorld = world;
        this.currentColoring = new Coloring(world, colorMode);
        this.currentPursuit = null;
        this.setBuffering(this.isBuffering);
        if (this.isPausedByRest) {
            this.togglePause(); // only the world before has come to its end
        }
        this.setSpeed(this.ticksPerSec); // starts the clock again: do not catch up on the time this took
        this.onChange();
    }

    setSpeed(ticksPerSec: number): void {
        this.ticksPerSec = ticksPerSec;
        this.timer.setInterval(Math.max(1000 / ticksPerSec, MIN_STEP_INTERVAL_MS));
    }

    // Calculates ahead, so that the slider can go there.
    setBuffering(isOn: boolean): void {
        this.isBuffering = isOn;
        const { world } = this;
        if (isOn && world.size <= MAX_BUFFERED_SIZE) {
            world.lookahead ??= new Lookahead(world);
            world.lookahead.start();
        } else {
            world.lookahead?.stop();
        }
        this.onChange();
    }

    resume(): void {
        if (this.isPaused) {
            this.togglePause();
        }
    }

    togglePause(): void {
        this.isPausedByRest = false;
        this.isPaused = !this.isPaused;
        this.startOrStop();
        this.onChange();
    }

    // Stands still for as long as somebody holds the slider. This is no pause: if it was
    // running, it goes on afterwards.
    hold(isHeld: boolean): void {
        const isReleased = this.isHeld && !isHeld;
        this.isHeld = isHeld;
        if (isReleased) {
            this.coloring.repaint(); // see goTo()
            this.onChange();
        }
        this.startOrStop();
    }

    step(ticks = 1): void {
        const { world, coloring } = this;
        world.simulation.prepareTicks();

        // determine number of ticks considering last "fractional tick"
        const wholeTicks = Math.floor(ticks + this.tickCount % 1);
        const startTime = performance.now();

        for (let i = 0; i < wholeTicks; i++) {
            stopwatch.time("tick", () => world.advance());
            coloring.followTick();
            this.currentPursuit?.advance();
            // set a navigation mark every second
            if (world.tick % this.ticksPerSec == 0) {
                this.setMark();
            }
            this.tickCount++;

            // stop when nothing will ever move again, but not on the way to the tick of a link
            if (world.checkCycle() && world.cycle?.period == 1 && !this.isPaused) {
                this.togglePause();
                this.isPausedByRest = true;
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
        this.hasStopped = this.isPaused || this.isHeld;
        return count;
    }

    // to the mark closest to this tick, but at least to the next one in this direction
    goTowards(target: number): void {
        const { history, storyTick } = this.world;
        this.markEnd();
        const [nearest, state] = history.nearest(target);
        if (nearest != storyTick || target == storyTick) {
            this.goTo([nearest, state] as Mark | NoMark);
        } else {
            this.goTo(target < storyTick ? history.previous(storyTick) : history.next(storyTick));
        }
    }

    goToPreviousMark(): void {
        this.markEnd();
        this.goTo(this.world.history.previous(this.world.storyTick));
    }

    goToNextMark(): void {
        this.goTo(this.world.history.next(this.world.storyTick));
    }

    private startOrStop(): void {
        if (this.isPaused || this.isHeld) {
            this.timer.stop();
            this.hasStopped = true;
        } else {
            this.timer.start();
        }
    }

    // so that we find back to where we are, if there is no mark from here on
    private markEnd(): void {
        const { history, storyTick } = this.world;
        if (history.last < storyTick) {
            this.setMark({ isTemporary: true });
        }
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
            this.coloring.comeBackTo(state, this.isHeld); // the slider may go on at once
            if (this.coloring.things == things) {
                this.currentPursuit?.jump();
            } else if (this.currentPursuit) {
                this.stopPursuit(); // nobody knows any more which thing it was
            }
        }
        this.onChange();
    }
}
