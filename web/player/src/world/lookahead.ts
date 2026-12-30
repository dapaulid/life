import type { Cycle } from "./cycle";
import type { World } from "./world";

const MARK_INTERVAL = 50; // ticks
// Some worlds never come to an end. Those of which we know the end may take longer.
const MAX_TICKS = 20000;
const WORK_MS = 5; // at once, or somebody would see it
const REST_MS = 5; // at least as long as it has worked

// Calculates a world ahead of what we see, whenever there is time, and leaves marks to
// go to. So it often knows when the world will repeat long before we get there.
export class Lookahead {
    readonly limit: number; // here it stops at the latest
    private readonly twin: World;
    private handle: ReturnType<typeof setTimeout> | null = null;

    constructor(world: World) {
        this.twin = world.createTwin();
        this.limit = Math.max(MAX_TICKS, 2 * (world.storyEnd ?? 0));
    }

    get tick(): number {
        return this.twin.tick;
    }

    get cycle(): Cycle | null {
        return this.twin.cycle;
    }

    get isRunning(): boolean {
        return this.handle != null;
    }

    start(): void {
        if (!this.isRunning && !this.isDone) {
            this.handle = setTimeout(() => this.work(), REST_MS);
        }
    }

    stop(): void {
        if (this.handle != null) {
            clearTimeout(this.handle);
            this.handle = null;
        }
    }

    private get isDone(): boolean {
        return this.cycle != null || this.tick >= this.limit;
    }

    private work(): void {
        const { twin } = this;
        const startTime = performance.now();
        let spent = 0; // ms
        twin.simulation.prepareTicks();
        while (!this.isDone && spent < WORK_MS) {
            twin.advance();
            if (twin.tick % MARK_INTERVAL == 0) {
                twin.setMark();
            }
            twin.checkCycle(); // often waits for the GPU, so the time is right
            spent = performance.now() - startTime;
        }
        this.handle = this.isDone ? null : setTimeout(() => this.work(), Math.max(REST_MS, spent));
    }
}
