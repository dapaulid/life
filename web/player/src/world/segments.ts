// The living cells of a world as pieces of rows. There are far fewer of them than
// cells, both in a full and in an empty world: smokers at size 1024 has at most
// about 42,000, of a million cells.

// One bit per cell, whether it is alive: 32 cells of a row in each number, the
// leftmost in the lowest bit. All rows one after the other.
export type AliveBits = Uint32Array;

const CELLS_PER_WORD = 32;

export function wordsPerRow(size: number): number {
    return Math.ceil(size / CELLS_PER_WORD);
}

// Living cells side by side, row by row from left to right. They end at the edge
// of the world, although it goes on there on the other side.
export class Segments {
    count = 0;
    readonly from: Uint16Array; // first cell
    readonly to: Uint16Array; // last cell
    readonly y: Uint16Array;
    readonly rowStart: Uint32Array; // number of the first one in each row, and the count at the end
    readonly index: RowIndex;
    private readonly size: number;

    // capacity: by default, room for whatever there may be
    constructor(size: number, capacity = size * size / 2) {
        this.size = size;
        this.from = new Uint16Array(capacity);
        this.to = new Uint16Array(capacity);
        this.y = new Uint16Array(capacity);
        this.rowStart = new Uint32Array(size + 1);
        this.index = new RowIndex(size);
    }

    find(alive: AliveBits): void {
        const { size, from, to, y: ys, rowStart } = this;
        const words = wordsPerRow(size);
        let count = 0;
        for (let y = 0; y < size; y++) {
            rowStart[y] = count;
            let isInside = false;
            let last = 0; // cell of the word before
            for (let word = 0; word < words; word++) {
                const bits = alive[y * words + word];
                // where a cell is not like the one to the left of it
                let changes = bits ^ (bits << 1 | last);
                last = bits >>> 31;
                while (changes != 0) {
                    const x = word * CELLS_PER_WORD + 31 - Math.clz32(changes & -changes); // the lowest bit
                    changes &= changes - 1; // without it
                    if (isInside) {
                        to[count++] = x - 1;
                    } else {
                        from[count] = x;
                        ys[count] = y;
                    }
                    isInside = !isInside;
                }
            }
            if (isInside) {
                to[count++] = size - 1;
            }
        }
        rowStart[size] = this.count = count;
        this.index.build(this);
    }

    copyFrom(other: Segments): void {
        const { count } = other;
        this.from.set(other.from.subarray(0, count));
        this.to.set(other.to.subarray(0, count));
        this.y.set(other.y.subarray(0, count));
        this.rowStart.set(other.rowStart);
        this.count = count;
        this.index.build(this);
    }
}

// Finds pieces of rows by their column, segments or others in the same order. Asked
// about 100,000 times per tick at size 1024, too often for searching the rows.
export class RowIndex {
    private readonly words: number; // per row
    private readonly first: Uint32Array; // for every 32nd column, the answer of find()
    private to: Uint16Array = new Uint16Array(0);

    constructor(size: number) {
        this.words = wordsPerRow(size);
        this.first = new Uint32Array(this.words * size);
    }

    build({ to, rowStart }: { to: Uint16Array, rowStart: Uint32Array }): void {
        const { words, first } = this;
        this.to = to;
        for (let row = 0; row < rowStart.length - 1; row++) {
            let i = rowStart[row];
            for (let word = 0; word < words; word++) {
                while (i < rowStart[row + 1] && to[i] < word * CELLS_PER_WORD) {
                    i++;
                }
                first[row * words + word] = i;
            }
        }
    }

    // The first piece of this row that does not end before x, or end if there is none.
    // End: number of the first piece in the next row.
    find(row: number, x: number, end: number): number {
        const { to } = this;
        // >> 5 divides by 32, measurably faster than with Math.floor()
        let i = this.first[row * this.words + (Math.max(0, x) >> 5)];
        while (i < end && to[i] < x) {
            i++;
        }
        return i;
    }
}
