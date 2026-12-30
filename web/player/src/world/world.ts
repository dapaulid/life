import type { GlxContext } from "../gl/glx";
import { createCells } from "./cells";
import { type Cycle, CycleDetector, hashCells } from "./cycle";
import { History } from "./history";
import { labelPatterns } from "./labels";
import { PackedCells } from "./packed-cells";
import type { Rule } from "./rule";
import { type CellPrograms, Simulation } from "./simulation";

const HISTORY_BYTES = 1024*1024*100;

// One world from its first tick on, with its past.
export class World {
    readonly size: number; // cells in each direction
    readonly rule: Rule;
    readonly simulation: Simulation;
    readonly history = new History(HISTORY_BYTES);
    private currentTick = 0;
    private temporaryMark: number | null = null; // tick
    private furthestTick = 0;
    private readonly knownCycle: Cycle | null;
    private readonly cycleDetector: CycleDetector;

    // knownCycle: when it will repeat, if somebody has calculated that before
    constructor(gl: GlxContext, programs: CellPrograms, rule: Rule, size: number, initial: string,
        knownCycle: Cycle | null = null) {
        this.size = size;
        this.rule = rule;
        this.knownCycle = knownCycle;
        this.simulation = new Simulation(gl, programs, rule, size, createCells(size, initial));
        this.cycleDetector = new CycleDetector(size, (tick, offsets) => this.replay(tick, offsets));
        this.setMark();
        this.checkCycle();
    }

    get tick(): number {
        return this.currentTick;
    }

    // As if the world went back each time to where it began to repeat: all cells are
    // the same there. For whatever somebody sees.
    get storyTick(): number {
        return this.toStory(this.currentTick);
    }

    // the last tick of its story that it has been to
    get reached(): number {
        return Math.min(this.furthestTick, this.storyEnd ?? Infinity);
    }

    // here everything has happened, null if nobody knows yet
    get storyEnd(): number | null {
        const cycle = this.cycle ?? this.knownCycle;
        return cycle && cycle.start + cycle.period;
    }

    // from here on it will repeat, or does already
    get loopStart(): number | null {
        return (this.cycle ?? this.knownCycle)?.start ?? null;
    }

    // start and period, once the world has begun to repeat
    get cycle() {
        return this.cycleDetector.cycle;
    }

    // needs simulation.prepareTicks() before
    advance(): void {
        this.simulation.tick();
        this.setTick(this.currentTick + 1);
    }

    // to be called after every tick, returns true when the world has just begun to repeat
    checkCycle(): boolean {
        return this.cycleDetector.check(this.tick, () => hashCells(this.simulation.read()));
    }

    goTo(tick: number, state: PackedCells): void {
        this.simulation.write(state.unpack());
        this.setTick(tick);
    }

    // Remembers this tick, and returns its state if it was not known yet. A
    // temporary mark disappears once the world has gone on from there.
    setMark({ isTemporary = false } = {}): PackedCells | null {
        if (this.temporaryMark != null && this.temporaryMark < this.tick) {
            this.history.remove(this.temporaryMark);
            this.temporaryMark = null;
        }
        if (isTemporary) {
            this.temporaryMark = this.tick;
        }
        const { tick, history } = this;
        // when it repeats, there are marks of all that anybody can see
        if (history.has(tick) || this.storyTick != tick || !(isTemporary || history.needs(tick))) {
            return null;
        }
        const state = new PackedCells(this.simulation.read());
        history.add(tick, state);
        return state;
    }

    // Puts the cells back to a tick of the past, ready for the next one. The tick
    // of the world does not change, the caller has to bring back the cells of today.
    rewindCells(tick: number): void {
        const target = this.toStory(tick);
        const [markTick, state] = this.history.previous(target + 1);
        if (!state) {
            throw Error("the history has no room for a world of this size");
        }
        this.simulation.write(state.unpack());
        this.simulation.prepareTicks();
        for (let now = markTick; now < target; now++) {
            this.simulation.tick();
        }
    }

    // gives a color to all patterns that have none
    labelPatterns(): void {
        const cells = this.simulation.read();
        const startTime = performance.now();
        const count = labelPatterns(cells, this.size);
        console.debug("Labeled " + count + " patterns in " + (performance.now() - startTime) + " ms");
        this.simulation.write(cells);
    }

    private setTick(tick: number): void {
        this.currentTick = tick;
        this.furthestTick = Math.max(this.furthestTick, tick);
        // from here on, the world can meet itself across the edge
        if (tick == this.size / 2) {
            this.labelPatterns();
        }
    }

    // the first tick with the same cells
    private toStory(tick: number): number {
        const { cycle } = this;
        if (!cycle || tick < cycle.start + cycle.period) {
            return tick;
        }
        return cycle.start + (tick - cycle.start) % cycle.period;
    }

    // the hashes of the cells so many ticks after a tick of the past; the world stays where it is
    private replay(tick: number, offsets: number[]): number[] {
        const here = this.simulation.read();
        this.rewindCells(tick);
        let now = tick;
        const hashes = offsets.map(offset => {
            for (; now < tick + offset; now++) {
                this.simulation.tick();
            }
            return hashCells(this.simulation.read());
        });
        this.simulation.write(here);
        return hashes;
    }
}
