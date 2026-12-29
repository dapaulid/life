import { type AliveBits, wordsPerRow } from "./segments";

// Calculates on the CPU which cells live after the next tick, as the GPU does.
// Asking the GPU for them means waiting for it, which takes up to 60 ms on a phone.
//
// Four cells at a time, as in src/bigbang/ticker.py: they depend on a block of 3 rows
// with 6 cells, and a table has the answer for each such block.

const BLOCK_BITS = 18;
// from the bit in the index of a rule to the neighbor, see Simulation.setRule()
const NEIGHBORS = [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

export class AliveTicker {
    private readonly size: number;
    private readonly answers: Uint8Array;
    private readonly wide: AliveBits; // the cells before the tick, in whole words
    private readonly mask: number; // the cells in the last word of a row

    // rule: for two states
    constructor(rule: readonly number[], size: number) {
        this.size = size;
        this.answers = findAnswers(rule);
        this.wide = new Uint32Array(wordsPerRow(size) * size);
        this.mask = size < 32 ? (1 << size) - 1 : ~0;
    }

    // replaces the cells by those after the next tick
    tick(alive: AliveBits): void {
        const { size, answers, wide, mask } = this;
        const words = wordsPerRow(size);
        wide.set(alive);
        // A tiny world is repeated until it fills a word: this is what its cells see, too.
        for (let i = 0; i < wide.length; i++) {
            for (let width = size; width < 32; width *= 2) {
                wide[i] |= wide[i] << width;
            }
        }
        for (let y = 0; y < size; y++) {
            const row = y * words;
            const below = ((y - 1) & (size - 1)) * words, above = ((y + 1) & (size - 1)) * words;
            // the words of the three rows: left of here, here, and right of here
            let a0 = wide[below + words - 1], b0 = wide[row + words - 1], c0 = wide[above + words - 1];
            let a = wide[below], b = wide[row], c = wide[above];
            for (let x = 0; x < words; x++) {
                const right = x + 1 < words ? x + 1 : 0;
                const a1 = wide[below + right], b1 = wide[row + right], c1 = wide[above + right];
                // the first and the last four cells also have neighbors in the next words
                let next = answers[
                    (a << 1 | a0 >>> 31) & 63 | ((b << 1 | b0 >>> 31) & 63) << 6 | ((c << 1 | c0 >>> 31) & 63) << 12];
                for (let shift = 3; shift < 27; shift += 4) {
                    next |= answers[a >>> shift & 63 | (b >>> shift & 63) << 6 | (c >>> shift & 63) << 12] << shift + 1;
                }
                next |= answers[
                    a >>> 27 | (a1 & 1) << 5 | (b >>> 27 | (b1 & 1) << 5) << 6 | (c >>> 27 | (c1 & 1) << 5) << 12] << 28;
                alive[row + x] = next & mask;
                [a0, b0, c0] = [a, b, c];
                [a, b, c] = [a1, b1, c1];
            }
        }
    }
}

// For each block, the lowest row in the lowest bits, the four cells in its middle after the tick.
function findAnswers(rule: readonly number[]): Uint8Array {
    // the same for a block of 3 x 3 cells and the one in its middle
    const single = Array.from({ length: 1 << 9 }, (_, cells) =>
        rule[NEIGHBORS.reduce((index, [dx, dy], bit) => index | (cells >> (3 * (dy + 1) + dx + 1) & 1) << bit, 0)]);
    const answers = new Uint8Array(1 << BLOCK_BITS);
    for (let block = 0; block < answers.length; block++) {
        for (let cell = 0; cell < 4; cell++) {
            const cells = block >> cell & 7 | (block >> 6 + cell & 7) << 3 | (block >> 12 + cell & 7) << 6;
            answers[block] |= single[cells] << cell;
        }
    }
    return answers;
}
