// The cells of a mark, packed: 4 to 45 % of their size, depending on the world.
//
// Trails look alike, so what was there before is only referred to (LZ77, as in ZIP).
// The browser could pack to half of that, but does not answer at once, which the
// slider needs. Cells have few different values, so each one becomes a number of
// 16 bits, its place in a palette.

import type { Cells } from "./cells";

const HASH_BITS = 15;
const MIN_MATCH = 3; // cells
const MAX_COPIED = 0xFFFF; // cells
const MAX_FRESH = 0xFFFF - MIN_MATCH; // cells, as the last ones are added without looking for a match
const MAX_COLORS = 0x10000;

export class PackedCells {
    readonly byteLength: number;
    private readonly length: number;
    private readonly palette: Uint32Array;
    // Again and again: how many new cells, how many to copy, from how far back (low
    // and high part), and then the new cells. Missing if there are too many colors.
    private readonly pieces: Uint16Array | null;

    constructor(cells: Cells) {
        this.length = cells.length;
        const indexed = toPalette(cells);
        this.palette = indexed?.palette ?? cells.slice();
        this.pieces = indexed && pack(indexed.indices);
        this.byteLength = this.palette.byteLength + (this.pieces?.byteLength ?? 0);
    }

    unpack(): Cells {
        const { palette, pieces } = this;
        if (!pieces) {
            return palette.slice();
        }
        const cells = new Uint32Array(this.length);
        let at = 0;
        for (let i = 0; i < pieces.length;) {
            const fresh = pieces[i++], copied = pieces[i++];
            const distance = pieces[i++] | (pieces[i++] << 16);
            for (const end = at + fresh; at < end; at++) {
                cells[at] = palette[pieces[i++]];
            }
            if (distance == 1) {
                cells.fill(cells[at - 1], at, at + copied);
                at += copied;
            } else {
                // one by one, because it may copy what it has just written
                for (const end = at + copied; at < end; at++) {
                    cells[at] = cells[at - distance];
                }
            }
        }
        return cells;
    }
}

function toPalette(cells: Cells): { palette: Uint32Array, indices: Uint16Array } | null {
    const palette = new Map<number, number>(); // cell -> index
    const indices = new Uint16Array(cells.length);
    let last = -1; // no cell
    let index = 0;
    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (cell != last) { // much faster, most cells are like the one before
            last = cell;
            const known = palette.get(cell);
            index = known ?? palette.size;
            if (known === undefined) {
                if (index == MAX_COLORS) {
                    return null;
                }
                palette.set(cell, index);
            }
        }
        indices[i] = index;
    }
    return { palette: Uint32Array.from(palette.keys()), indices };
}

function pack(cells: Uint16Array): Uint16Array {
    const { length } = cells;
    const seen = new Int32Array(1 << HASH_BITS).fill(-1); // hash of two cells -> where they were last
    const pieces = new Uint16Array(2 * length + 16); // more than it can ever need
    let count = 0;
    let from = 0; // of the cells that are new
    const addPiece = (to: number, copied: number, distance: number) => {
        pieces[count++] = to - from;
        pieces[count++] = copied;
        pieces[count++] = distance & 0xFFFF;
        pieces[count++] = distance >>> 16;
        for (; from < to; from++) {
            pieces[count++] = cells[from];
        }
        from += copied;
    };
    for (let i = 0; i + MIN_MATCH <= length;) {
        const hash = Math.imul(cells[i] | (cells[i + 1] << 16), 0x9E3779B1) >>> (32 - HASH_BITS);
        const before = seen[hash];
        seen[hash] = i;
        let copied = 0;
        if (before >= 0) {
            const max = Math.min(MAX_COPIED, length - i);
            while (copied < max && cells[before + copied] == cells[i + copied]) {
                copied++;
            }
        }
        if (copied >= MIN_MATCH) {
            addPiece(i, copied, i - before);
            i += copied;
        } else if (++i - from == MAX_FRESH) {
            addPiece(i, 0, 0);
        }
    }
    addPiece(length, 0, 0);
    return pieces.slice(0, count);
}
