import type { Cells } from "./cells";
import { SortedArray } from "./sorted-array";

export type Mark = [tick: number, state: Cells];
export type NoMark = [null, null];

// The marks: states of the past, to go back to. The oldest ones are forgotten
// when they need too much memory.
export class History {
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

    previous(tick: number): Mark | NoMark {
        return this.best((mark, best) => mark < tick && (best == null || mark > best));
    }

    next(tick: number): Mark | NoMark {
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

    private best(isBetter: (tick: number, best: number | null) => boolean): Mark | NoMark {
        let best: Mark | NoMark = [null, null];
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
