import type { GlxContext } from "../gl/glx";
import { ALIVE, createCells, isAlive, withColor } from "./cells";
import { type Cycle, CycleDetector, hashCells } from "./cycle";
import { History } from "./history";
import { labelPatterns } from "./labels";
import type { Lookahead } from "./lookahead";
import { PackedCells } from "./packed-cells";
import type { Rule } from "./rule";
import { type CellPrograms, Simulation } from "./simulation";

const HISTORY_BYTES = 1024*1024*100;

// One world from its first tick on, with its past.
export class World {
    readonly size: number; // cells in each direction
    readonly rule: Rule;
    readonly simulation: Simulation;
    readonly history: History;
    lookahead: Lookahead | null = null; // if somebody calculates ahead
    private readonly gl: GlxContext;
    private readonly programs: CellPrograms;
    private readonly initial: string;
    private currentTick = 0;
    private readonly ownStates = new WeakSet<PackedCells>(); // of the history, without those of the lookahead
    private temporaryMark: number | null = null; // tick
    private furthestTick = 0;
    private readonly knownCycle: Cycle | null;
    private readonly cycleDetector: CycleDetector;

    // knownCycle: when it will repeat, if somebody has calculated that before
    constructor(gl: GlxContext, programs: CellPrograms, rule: Rule, size: number, initial: string,
        knownCycle: Cycle | null = null, history = new History(HISTORY_BYTES)) {
        this.gl = gl;
        this.programs = programs;
        this.initial = initial;
        this.history = history;
        this.size = size;
        this.rule = rule;
        this.knownCycle = knownCycle;
        this.simulation = new Simulation(gl, programs, rule, size, createCells(size, initial));
        this.cycleDetector = new CycleDetector(size, tick => this.getHashAt(tick));
        this.setMark();
        this.checkCycle();
    }

    get tick(): number {
        return this.currentTick;
    }

    // The same world again, from the last mark on. It leaves its own marks beside ours.
    // White, because its trails stay to be seen after going there, whatever colors the
    // user has chosen. The full area of creatures would be green.
    createTwin(): World {
        const twin = new World(this.gl, this.programs, this.rule, this.size, this.initial, null, this.history);
        twin.simulation.isWhite = true;
        const [tick, state] = this.history.previous(Infinity);
        if (state) { // otherwise it begins with the first tick, too
            twin.goTo(tick, state);
        }
        return twin;
    }

    // As if the world went back each time to where it began to repeat: all cells are
    // the same there. For whatever somebody sees.
    get storyTick(): number {
        return this.toStory(this.currentTick);
    }

    // the last tick of its story that is calculated
    get reached(): number {
        return Math.min(Math.max(this.furthestTick, this.lookahead?.tick ?? 0), this.storyEnd ?? Infinity);
    }

    // here everything has happened, null if nobody knows yet
    get storyEnd(): number | null {
        const { expectedCycle } = this;
        return expectedCycle && expectedCycle.start + expectedCycle.period;
    }

    // from here on it will repeat, or does already
    get loopStart(): number | null {
        return this.expectedCycle?.start ?? null;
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
        const { cycleDetector, lookahead } = this;
        // It has seen all ticks, we may have left out some.
        if (!cycleDetector.cycle && lookahead?.cycle && this.tick >= lookahead.cycle.start + lookahead.cycle.period) {
            cycleDetector.cycle = lookahead.cycle;
            return true;
        }
        return cycleDetector.check(this.tick, () => hashCells(this.simulation.read()));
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
        const known = history.get(tick);
        // ours are better: they have the colors that the user has chosen
        const isReplacing = known && !this.ownStates.has(known);
        // when it repeats, there are marks of all that anybody can see
        if (this.storyTick != tick || !(isReplacing || !known && (isTemporary || history.needs(tick)))) {
            return null;
        }
        const state = new PackedCells(this.simulation.read());
        history.remove(tick);
        history.add(tick, state);
        this.ownStates.add(state);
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
        const { isWhite } = this.simulation;
        this.simulation.write(isWhite ? cells.map(cell => isAlive(cell) ? withColor(cell, ALIVE) : cell) : cells);
    }

    // when it will repeat, or does already
    private get expectedCycle(): Cycle | null {
        return this.cycle ?? this.lookahead?.cycle ?? this.knownCycle;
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

    // the hash of the cells at a tick of the past; the world stays where it is
    private getHashAt(tick: number): number {
        const here = this.simulation.read();
        this.rewindCells(tick);
        const hash = hashCells(this.simulation.read());
        this.simulation.write(here);
        return hash;
    }
}
