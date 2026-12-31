import { BareWorld, countBits } from "./bare-world";
import type { Rule } from "./rule";
import { type AliveBits, wordsPerRow } from "./segments";

// Bands: stripes that lie around the whole world. They dominate many random worlds, and
// there is little to see. The same as src/bigbang/bands.py.

const SIZE = 256;
const BAND_TICKS = [600, 1000, 2000, 3000];
const MIN_BANDS = 0.5; // share of the living cells that is in bands
// With bands in both directions it is a grid or simply full, and no longer striped.
const MAX_CROSSING = 0.05;
const MAX_GAP = 32; // from one living cell to the next, in a line that still counts as closed

export function hasBands(rule: Rule): boolean {
    const world = new BareWorld(rule, SIZE);
    let rows = 0, columns = 0;
    for (const tick of BAND_TICKS) {
        world.advanceTo(tick);
        rows += findBandShare(world.alive, SIZE) / BAND_TICKS.length;
        columns += findBandShare(transpose(world.alive, SIZE), SIZE) / BAND_TICKS.length;
    }
    return Math.max(rows, columns) >= MIN_BANDS && Math.min(rows, columns) <= MAX_CROSSING;
}

// which part of the living cells is in rows that are closed around the world
function findBandShare(alive: AliveBits, size: number): number {
    const words = wordsPerRow(size);
    const rowAt = (y: number) => alive.subarray((y & size - 1) * words, ((y & size - 1) + 1) * words);
    let inBands = 0;
    for (let y = 0; y < size; y++) {
        const row = rowAt(y), below = rowAt(y - 1), above = rowAt(y + 1);
        // with the neighbor rows, because bands may wobble by a cell
        if (findLargestGap(row.map((word, i) => word | below[i] | above[i]), size) <= MAX_GAP) {
            inBands += countBits(row);
        }
    }
    return inBands / Math.max(1, countBits(alive));
}

function findLargestGap(row: AliveBits, size: number): number {
    let first = -1, last = -1, largest = 0;
    for (let x = 0; x < size; x++) {
        if (row[x >>> 5] >>> (x & 31) & 1) {
            if (first < 0) {
                first = x;
            } else {
                largest = Math.max(largest, x - last);
            }
            last = x;
        }
    }
    return first < 0 ? size : Math.max(largest, first + size - last);
}

function transpose(alive: AliveBits, size: number): AliveBits {
    const words = wordsPerRow(size);
    const turned = new Uint32Array(alive.length);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            turned[x * words + (y >>> 5)] |= (alive[y * words + (x >>> 5)] >>> (x & 31) & 1) << (y & 31);
        }
    }
    return turned;
}
