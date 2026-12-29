import { stopwatch } from "./stopwatch";
import { type Snapshot, ThingFollower, type ThingMode } from "./things";
import { type Cells, COLOR_MASK, withColor } from "./world/cells";
import { paintLabels } from "./world/labels";
import type { AliveBits } from "./world/segments";
import type { World } from "./world/world";

// ancestry: the labels, which the simulation passes on by itself
export type ColorMode = ThingMode | "ancestry";

// Following things needs to know what they did before: when it starts in the
// middle of a world, it looks back this far.
const FOLLOW_BACK_TICKS = 300;

// for page/measurements.ts: what is not done at each tick, to see what it costs
export type LeftOut = "nothing" | "painting" | "following"; // without following, there is nothing to paint
export const experiment: { leftOut: LeftOut } = { leftOut: "nothing" };

// The colors of the cells in a world, painted over what the simulation gave them.
export class Coloring {
    private readonly world: World;
    private mode: ColorMode;
    private follower: ThingFollower | null = null; // only while somebody needs it
    private isWatched = false; // by somebody else than the colors
    private buffer: AliveBits | undefined; // for the living cells of each tick, saves garbage
    // state in the history -> where the things were; forgets what the history forgets
    private readonly followed = new WeakMap<Cells, Snapshot>();

    constructor(world: World, mode: ColorMode) {
        this.world = world;
        this.mode = mode;
        this.repaint();
    }

    get isFollowing(): boolean {
        return this.follower != null;
    }

    // for somebody who wants to know about things, whatever the colors are
    watchThings(): ThingFollower {
        this.isWatched = true;
        return this.follower ??= this.startFollowing();
    }

    stopWatching(): void {
        this.isWatched = false;
        if (this.mode == "ancestry") {
            this.follower = null;
        }
    }

    // changes when it had to start again; what was known of the things is lost then
    get things(): ThingFollower | null {
        return this.follower;
    }

    setMode(mode: ColorMode): void {
        this.mode = mode;
        this.repaint();
    }

    // until the next repaint(), which then looks back
    stopFollowing(): void {
        this.follower = null;
    }

    repaint(): void {
        const { simulation } = this.world;
        if (this.mode != "ancestry" || this.isWatched) {
            this.follower ??= this.startFollowing();
        } else {
            this.follower = null;
        }
        if (this.mode == "ancestry") {
            simulation.write(paintLabels(simulation.read()));
        } else if (this.follower) {
            simulation.paint(this.follower.paint(this.mode));
        }
    }

    // to be called after every tick
    followTick(): void {
        const { follower, mode } = this;
        if (!follower) {
            return;
        }
        const { simulation, tick } = this.world;
        const alive = this.buffer = stopwatch.time("read", () => simulation.readAlive(this.buffer));
        if (experiment.leftOut == "following") {
            return;
        }
        stopwatch.time("follow", () => follower.advance(tick, alive));
        if (mode != "ancestry" && experiment.leftOut != "painting") {
            stopwatch.time("paint", () => simulation.paint(follower.paint(mode)));
        }
    }

    // where the things are now, for coming back to this state
    remember(state: Cells): void {
        if (this.follower) {
            this.followed.set(state, this.follower.snapshot());
        }
    }

    // after the world went to a state in the history
    comeBackTo(state: Cells): void {
        const things = this.followed.get(state);
        if (this.follower && things) {
            this.follower.goTo(things);
        } else {
            this.follower = null; // starts again if needed
        }
        this.repaint(); // it may have been stored with others
    }

    // begins to follow things as if we had done so for a while; the world stays where it is
    private startFollowing(): ThingFollower {
        const { mode } = this;
        const { simulation, size, tick: now } = this.world;
        const here = simulation.read();
        const start = Math.max(0, now - FOLLOW_BACK_TICKS);
        this.world.rewindCells(start);
        const follower = new ThingFollower(size, start, simulation.readAlive());
        for (let tick = start + 1; tick <= now; tick++) {
            simulation.tick();
            follower.advance(tick, simulation.readAlive());
            if (mode != "ancestry") {
                simulation.paint(follower.paint(mode)); // the shader makes the fading trails from it
            }
        }
        if (mode == "ancestry" || start == now) {
            simulation.write(here);
            return follower;
        }
        // the labels were not calculated again
        simulation.write(simulation.read().map((cell, i) => withColor(here[i], cell & COLOR_MASK)));
        return follower;
    }
}
