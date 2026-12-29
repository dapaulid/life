import coloring from "./coloring.json";
import { RowIndex, type Segments } from "./world/segments";

// Finds out which living cells belong together.

// Cells of a thing may be this far apart, as in src/bigbang/species.py. With 1,
// large things fall apart all the time and never get older than a few ticks.
const REACH = coloring.reach;

// a group of cells close together
export interface Pattern {
    start: number; // its segments, as a part of the queue
    end: number;
    cells: number; // how many
    shape: number; // hash
    x: number; // of its lower left corner
    y: number;
    width: number;
    height: number;
}

// Pieces of rows whose living cells are close enough to belong together: segments
// with small gaps in between. In the same order as these.
interface Runs {
    count: number;
    from: Uint16Array; // first living cell
    to: Uint16Array; // last living cell
    y: Uint16Array;
    firstSegment: Uint32Array; // and the count of segments at the end
    rowStart: Uint32Array; // number of the first run in each row, and the count at the end
    index: RowIndex;
    isFound: Uint8Array;
    // to where the pattern reaches across an edge
    shiftX: Int32Array;
    shiftY: Int32Array;
}

export class PatternFinder {
    readonly queue: Uint32Array; // numbers of segments, one pattern after the other
    private readonly size: number;
    private readonly runs: Runs;

    constructor(size: number) {
        const capacity = size * size / 2; // as for the segments
        this.size = size;
        this.queue = new Uint32Array(capacity);
        this.runs = {
            count: 0,
            from: new Uint16Array(capacity),
            to: new Uint16Array(capacity),
            y: new Uint16Array(capacity),
            firstSegment: new Uint32Array(capacity + 1),
            rowStart: new Uint32Array(size + 1),
            index: new RowIndex(size),
            isFound: new Uint8Array(capacity),
            shiftX: new Int32Array(capacity),
            shiftY: new Int32Array(capacity),
        };
    }

    // in the order of their first cells; the queue is only right until the next call
    find(segments: Segments): Pattern[] {
        const { size, runs, queue } = this;
        this.findRuns(segments);
        const patterns: Pattern[] = [];
        const members: number[] = []; // runs of a pattern
        let end = 0;
        for (let first = 0; first < runs.count; first++) {
            if (runs.isFound[first]) {
                continue;
            }
            const start = end;
            let cells = 0;
            let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
            members.length = 0;
            members.push(first);
            runs.isFound[first] = 1;
            for (const run of members) { // grows while we go through it
                this.findNeighbors(run, members);
                const y = runs.y[run] + runs.shiftY[run];
                left = Math.min(left, runs.from[run] + runs.shiftX[run]);
                right = Math.max(right, runs.to[run] + runs.shiftX[run]);
                bottom = Math.min(bottom, y);
                top = Math.max(top, y);
                for (let i = runs.firstSegment[run]; i < runs.firstSegment[run + 1]; i++) {
                    cells += segments.to[i] - segments.from[i] + 1;
                    queue[end++] = i;
                }
            }
            patterns.push({
                start, end, cells, shape: this.hashShape(segments, members, left, bottom),
                x: left & (size - 1), y: bottom & (size - 1),
                width: right - left + 1, height: top - bottom + 1,
            });
        }
        return patterns;
    }

    private findRuns(segments: Segments): void {
        const { size, runs } = this;
        let count = 0;
        for (let y = 0; y < size; y++) {
            runs.rowStart[y] = count;
            for (let i = segments.rowStart[y]; i < segments.rowStart[y + 1]; i++) {
                if (i > segments.rowStart[y] && segments.from[i] - segments.to[i - 1] <= REACH) {
                    runs.to[count - 1] = segments.to[i];
                    continue;
                }
                runs.from[count] = segments.from[i];
                runs.to[count] = segments.to[i];
                runs.y[count] = y;
                runs.firstSegment[count++] = i;
            }
        }
        runs.rowStart[size] = runs.count = count;
        runs.firstSegment[count] = segments.count;
        runs.index.build(runs);
        for (const array of [runs.isFound, runs.shiftX, runs.shiftY]) {
            array.fill(0, 0, count);
        }
    }

    // Adds the runs that belong to this one and are not found yet. The gaps in a run
    // are so small that only its ends matter: if two runs overlap, some of their cells
    // are close enough, too.
    private findNeighbors(run: number, found: number[]): void {
        const { size, runs } = this;
        const left = runs.from[run] - REACH, right = runs.to[run] + REACH;
        // also what is close across the left and the right edge
        const firstShift = left < 0 ? -size : 0, lastShift = right >= size ? size : 0;
        for (let dy = -REACH; dy <= REACH; dy++) {
            const y = runs.y[run] + dy;
            const row = y & (size - 1);
            for (let shift = firstShift; shift <= lastShift; shift += size) {
                const from = left - shift, to = right - shift;
                const end = runs.rowStart[row + 1];
                for (let other = runs.index.find(row, from, end); other < end && runs.from[other] <= to; other++) {
                    if (!runs.isFound[other]) {
                        runs.isFound[other] = 1;
                        runs.shiftX[other] = runs.shiftX[run] + shift;
                        runs.shiftY[other] = runs.shiftY[run] + y - row;
                        found.push(other);
                    }
                }
            }
        }
    }

    // the same wherever the shape is, and in whatever order its cells were found
    private hashShape(segments: Segments, members: number[], left: number, bottom: number): number {
        const { runs } = this;
        let a = 0, b = 0;
        for (const run of members) {
            const shiftX = runs.shiftX[run] - left;
            const y = runs.y[run] + runs.shiftY[run] - bottom;
            for (let i = runs.firstSegment[run]; i < runs.firstSegment[run + 1]; i++) {
                const end = segments.to[i] + shiftX;
                for (let x = segments.from[i] + shiftX; x <= end; x++) {
                    let h = Math.imul(x * 65536 + y + 1, 0x9E3779B1);
                    h = Math.imul(h ^ (h >>> 15), 0x85EBCA77);
                    a = (a + (h ^ (h >>> 13))) | 0;
                    b = (b + Math.imul(h ^ (h >>> 16), 0xC2B2AE3D)) | 0;
                }
            }
        }
        // 53 bits, all that a number can hold exactly
        return (a >>> 0) * 2 ** 21 + (b >>> 11);
    }
}
