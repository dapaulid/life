import type { PackedCells } from "./packed-cells";
import { SortedArray } from "./sorted-array";

export type Mark = [tick: number, state: PackedCells];
export type NoMark = [null, null];

// The marks: states of the past, to go back to. When they need too much memory, they
// get rarer, but always reach back to the first one.
export class History {
    private readonly states = new Map<number, PackedCells>(); // by tick
    private readonly ticks = new SortedArray();
    private readonly capacity: number; // bytes
    private memoryUsage = 0; // bytes
    private minGap = 0; // ticks from one mark to the next

    constructor(capacity: number) {
        this.capacity = capacity;
    }

    // whether a mark here would not be too close to the one before
    needs(tick: number): boolean {
        const [before] = this.previous(tick + 1);
        return before == null || tick - before >= Math.max(1, this.minGap);
    }

    add(tick: number, state: PackedCells): boolean {
        if (this.has(tick) || !this.makeRoom(state.byteLength)) {
            return false;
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

    get(tick: number): PackedCells | undefined {
        return this.states.get(tick);
    }

    has(tick: number): boolean {
        return this.states.has(tick);
    }

    previous(tick: number): Mark | NoMark {
        return this.markAt(this.ticks.lowerBound(tick) - 1);
    }

    next(tick: number): Mark | NoMark {
        return this.markAt(this.ticks.lowerBound(tick + 1));
    }

    nearest(tick: number): Mark | NoMark {
        const before = this.previous(tick + 1);
        const after = this.next(tick);
        if (before[0] == null || after[0] == null) {
            return before[0] == null ? after : before;
        }
        return tick - before[0] <= after[0] - tick ? before : after;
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

    private makeRoom(bytes: number): boolean {
        while (this.memoryUsage + bytes > this.capacity) {
            if (this.count < 2) {
                return false;
            }
            this.thinOut();
        }
        return true;
    }

    // removes about every second mark, never the first one
    private thinOut(): void {
        this.minGap = Math.ceil(2 * (this.last - this.first) / (this.count - 1));
        let kept = this.first;
        for (const tick of [...this.states.keys()].sort((a, b) => a - b).slice(1)) {
            if (tick - kept < this.minGap) {
                this.remove(tick);
            } else {
                kept = tick;
            }
        }
    }

    private markAt(index: number): Mark | NoMark {
        const tick = this.ticks.get(index);
        const state = this.states.get(tick);
        return state ? [tick, state] : [null, null];
    }

    private getUsagePercent(): number {
        return Math.round(this.memoryUsage / this.capacity * 100);
    }
}
