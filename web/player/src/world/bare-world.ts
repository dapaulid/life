import { AliveTicker } from "./alive-ticker";
import { type AliveBits, wordsPerRow } from "./segments";
import type { Rule } from "./rule";

// A world without colors, history and picture, only on the CPU: to find out quickly what
// becomes of it. Needs nothing of the browser. Begins with the inv bang, all cells alive
// but one.

export class BareWorld {
    readonly size: number;
    readonly alive: AliveBits;
    tick = 0;
    private readonly ticker: AliveTicker;

    // size: at least 32, a power of 2
    constructor(rule: Rule, size: number) {
        this.size = size;
        this.ticker = new AliveTicker(rule.array, size);
        this.alive = new Uint32Array(wordsPerRow(size) * size).fill(~0);
        this.alive[this.alive.length / 2] = ~1;
    }

    advanceTo(tick: number): void {
        while (this.tick < tick) {
            this.ticker.tick(this.alive);
            this.tick++;
        }
    }

    // of all cells
    get aliveShare(): number {
        return countBits(this.alive) / this.size ** 2;
    }

    // 53 bits, all that a number can hold exactly
    getHash(): number {
        let a = 0x811C9DC5, b = 0x9E3779B9;
        for (const word of this.alive) {
            // Multiplying only carries to higher bits, so the higher ones are mixed in again.
            a = Math.imul(a ^ word, 0x01000193);
            a ^= a >>> 15;
            b = Math.imul(b + word, 0x5BD1E995);
            b ^= b >>> 13;
        }
        return (a >>> 0) * 2 ** 21 + (b >>> 11);
    }
}

export function countBits(words: Uint32Array): number {
    let count = 0;
    for (let bits of words) {
        // adds up neighboring groups of 1, 2 and 4 bits, then all bytes at once
        bits -= bits >>> 1 & 0x55555555;
        bits = (bits & 0x33333333) + (bits >>> 2 & 0x33333333);
        count += Math.imul(bits + (bits >>> 4) & 0x0F0F0F0F, 0x01010101) >>> 24;
    }
    return count;
}
