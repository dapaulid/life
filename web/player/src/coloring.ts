import { type Snapshot, ThingFollower, type ThingMode } from "./things";
import { type Cells, COLOR_MASK, withColor } from "./world/cells";
import { paintLabels } from "./world/labels";
import type { World } from "./world/world";

// ancestry: the labels, which the simulation passes on by itself
export type ColorMode = ThingMode | "ancestry";

// Following things needs to know what they did before: when it starts in the
// middle of a world, it looks back this far.
const FOLLOW_BACK_TICKS = 300;

// The colors of the cells in a world, painted over what the simulation gave them.
export class Coloring {
    private readonly world: World;
    private mode: ColorMode;
    private follower: ThingFollower | null = null; // only while the colors of things are shown
    private buffer: Cells | undefined; // for the cells of each tick, saves a lot of garbage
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
        if (this.mode == "ancestry") {
            this.follower = null;
            simulation.write(paintLabels(simulation.read()));
        } else if (this.follower) {
            const cells = simulation.read();
            this.follower.paint(cells, this.mode);
            simulation.write(cells);
        } else {
            this.follower = this.startFollowing(this.mode);
        }
    }

    // to be called after every tick
    followTick(): void {
        if (!this.follower || this.mode == "ancestry") {
            return;
        }
        const { simulation, tick } = this.world;
        const cells = this.buffer = simulation.read(this.buffer);
        this.follower.advance(tick, cells);
        this.follower.paint(cells, this.mode);
        simulation.write(cells);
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
    private startFollowing(mode: ThingMode): ThingFollower {
        const { simulation, size, tick: now } = this.world;
        const here = simulation.read();
        const start = Math.max(0, now - FOLLOW_BACK_TICKS);
        this.world.rewindCells(start);
        const follower = new ThingFollower(size, start, simulation.read());
        let cells = here;
        for (let tick = start + 1; tick <= now; tick++) {
            simulation.tick();
            cells = simulation.read();
            follower.advance(tick, cells);
            follower.paint(cells, mode);
            simulation.write(cells); // the shader makes the fading trails from it
        }
        // the labels were not calculated again
        simulation.write(cells.map((cell, i) => withColor(here[i], cell & COLOR_MASK)));
        return follower;
    }
}
