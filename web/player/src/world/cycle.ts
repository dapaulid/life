// Notices when a world repeats: it has no randomness and a limited size, so
// sooner or later all its cells are as they were before.

// Reading the cells back from the GPU takes much longer than a tick (1.7 against
// 0.1 ms at size 256), so this only happens every few ticks. A power of two,
// because most periods are multiples of the world size.
const MIN_CYCLE_INTERVAL = 16; // ticks
// Up to this size it costs about the same. Beyond, we look less often.
const MAX_CHEAP_SIZE = 512;

export interface Cycle {
    start: number; // ticks
    period: number; // ticks
}

// has to return the hash of the world at a tick of the past
type HashAt = (tick: number) => number;

export class CycleDetector {
    cycle: Cycle | null = null; // once it is known
    private readonly interval: number; // ticks
    private readonly getHashAt: HashAt;
    private readonly ticks = new Map<number, number>(); // hash -> first tick with it

    constructor(size: number, getHashAt: HashAt) {
        this.interval = MIN_CYCLE_INTERVAL * Math.max(1, size / MAX_CHEAP_SIZE) ** 2;
        this.getHashAt = getHashAt;
    }

    // to be called after every tick, returns true when it has just found the cycle
    check(tick: number, getHash: () => number): boolean {
        if (this.cycle || tick % this.interval != 0) {
            return false;
        }
        const hash = getHash();
        const before = this.ticks.get(hash);
        if (before === undefined) {
            this.ticks.set(hash, tick);
            return false;
        }
        if (before >= tick) {
            return false; // the user went back in time
        }
        this.cycle = {
            start: this.findStart(before, tick - before),
            period: this.findPeriod(tick, tick - before, hash),
        };
        return true;
    }

    // The first tick that is the same so many ticks later. Before is one of them, and so
    // are all after it: halving finds it with few of them.
    private findStart(before: number, distance: number): number {
        const isSame = (tick: number) => this.getHashAt(tick) == this.getHashAt(tick + distance);
        // Usually it was still different the last time we looked. But the user may have
        // left out some ticks.
        const lastLook = Math.max(-1, before - this.interval);
        let [different, same] = lastLook < 0 || !isSame(lastLook) ? [lastLook, before] : [-1, lastLook];
        while (same - different > 1) {
            const middle = (different + same) >> 1;
            if (isSame(middle)) {
                same = middle;
            } else {
                different = middle;
            }
        }
        return same;
    }

    // The distance we saw may be several periods. So it is divided as long as the cells
    // are still the same.
    private findPeriod(tick: number, distance: number, hash: number): number {
        let period = distance;
        for (let divisor = 2, rest = distance; rest > 1; divisor++) {
            for (; rest % divisor == 0; rest /= divisor) {
                if (this.getHashAt(tick - period / divisor) == hash) {
                    period /= divisor;
                }
            }
        }
        return period;
    }
}

// of the states only: the colors of a pattern tell its ancestry, and may
// differ although the world goes on in the same way
export function hashCells(cells: Uint32Array): number {
    let a = 0x811C9DC5;
    let b = 0x9E3779B9;
    for (let i = 0; i < cells.length; i++) {
        const state = (cells[i] >>> 24) & 0x1F;
        a = Math.imul(a ^ state, 0x01000193);
        b = Math.imul(b + state, 0x5BD1E995) ^ (b >>> 15);
    }
    // 53 bits, all that a number can hold exactly
    return (a >>> 0) * 2 ** 21 + (b >>> 11);
}
