import type { GlxContext, ProgramState } from "../gl/glx";
import { type Cells, createCells } from "./cells";
import { CycleDetector, hashCells } from "./cycle";
import { History } from "./history";
import { labelPattern, labelPatterns } from "./labels";
import type { Rule } from "./rule";
import { Simulation } from "./simulation";

const HISTORY_BYTES = 1024*1024*100;

// One world from its first tick on, with its past.
export class World {
    readonly size: number; // cells in each direction
    readonly rule: Rule;
    readonly simulation: Simulation;
    readonly history = new History(HISTORY_BYTES);
    private currentTick = 0;
    private temporaryMark: number | null = null; // tick
    private readonly initialState: Cells | undefined; // missing if it is too large for the history
    private readonly cycleDetector: CycleDetector;

    constructor(gl: GlxContext, program: ProgramState, rule: Rule, size: number, initial: string) {
        this.size = size;
        this.rule = rule;
        this.simulation = new Simulation(gl, program, rule, size, createCells(size, initial));
        this.setMark();
        this.initialState = this.history.get(0);
        this.cycleDetector = new CycleDetector(size, (tick, offsets) => this.replay(tick, offsets));
        this.checkCycle();
    }

    get tick(): number {
        return this.currentTick;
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

    goTo(tick: number, state: Cells): void {
        this.simulation.write(state);
        this.setTick(tick);
    }

    // Remembers this tick, and returns its state if it was not known yet. A
    // temporary mark disappears once the world has gone on from there.
    setMark({ isTemporary = false } = {}): Cells | null {
        if (this.temporaryMark != null && this.temporaryMark < this.tick) {
            this.history.remove(this.temporaryMark);
            this.temporaryMark = null;
        }
        if (isTemporary) {
            this.temporaryMark = this.tick;
        }
        if (this.history.has(this.tick)) {
            return null;
        }
        const state = this.simulation.read();
        this.history.add(this.tick, state);
        return state;
    }

    // Puts the cells back to a tick of the past, ready for the next one. The tick
    // of the world does not change, the caller has to bring back the cells of today.
    rewindCells(tick: number): void {
        const [markTick, mark] = this.history.previous(tick + 1);
        // the first marks may be gone, to save memory
        const state = mark || this.initialState;
        if (!state) {
            throw Error("the history has no room for a world of this size");
        }
        this.simulation.write(state);
        this.simulation.prepareTicks();
        for (let now = markTick || 0; now < tick; now++) {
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

    // gives a color to the pattern at this cell, if there is one without
    labelPatternAt(column: number, row: number, label: number): void {
        const cells = this.simulation.read();
        const count = labelPattern(cells, this.size, [column, row], label);
        console.debug("Filled pixels:", count);
        this.simulation.write(cells);
    }

    private setTick(tick: number): void {
        this.currentTick = tick;
        // from here on, the world can meet itself across the edge
        if (tick == this.size / 2) {
            this.labelPatterns();
        }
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
