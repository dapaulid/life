import coloring from "./coloring.json";
import { type Color, follow, kindColor, type Track } from "./kinds";
import { type Cells, isAlive, withColor } from "./world/cells";

// Follows single things from tick to tick, to color them. A thing is a group of
// cells close together and whatever becomes of it: a living cell can only come from
// living cells next to it. The same idea as in src/bigbang/tracks.py.

// Cells of a thing may be this far apart, as in src/bigbang/species.py. With 1,
// large things fall apart all the time and never get older than a few ticks.
const REACH = coloring.reach;
const MIN_AGE = 16; // ticks; younger things are mostly debris, and stay gray
const STORY_TICKS = 32; // how long a new shape makes a thing glow
// Dead things are kept, because the user may go back in time. Not forever, to save memory.
const MAX_THINGS = 100000;

const MIXED = -1; // no id

export type ThingMode = "things" | "kinds" | "story";

interface Thing {
    born: number; // tick
    shapes: Map<number, number>; // hash -> first tick with it
    news: number[]; // ticks with a new shape
    end: End | null; // may be in the future, if the user has gone back in time
}

interface End {
    tick: number; // the first one without it
    heir: number | null; // id of the thing it became a part of
}

// what there is to know about a thing at the present tick
interface ThingState {
    born: number; // tick
    isOlder: boolean; // it was already there when we began to follow
    track: Track | null; // while it is alive
    end: End | null; // once it is not alive any more
}

// a group of cells, as a part of the queue
interface Pattern {
    start: number;
    end: number;
    shape: number; // hash
    x: number; // of its lower left corner
    y: number;
    width: number;
    height: number;
    id: number; // of the thing that goes on in it, 0 as long as unknown
    origin: number; // id of the thing it has the most contacts with, 0 for none
}

// Pieces of rows whose living cells are close enough to belong together, all rows
// one after the other. While a world is full there is one per row instead of
// hundreds of cells.
interface Runs {
    count: number;
    from: number[]; // first living cell
    to: number[]; // last living cell
    y: number[];
    rowStart: Int32Array; // number of the first run in each row, and the count at the end
    isFound: Uint8Array;
    // to where the thing reaches across an edge, see xs and ys
    shiftX: Int32Array;
    shiftY: Int32Array;
}

export interface Snapshot {
    tick: number;
    ids: Uint32Array;
    tracks: Map<number, Track>;
    nextId: number;
}

const YOUNG_COLOR = [95, 95, 100];
const CALM_COLOR = [60, 90, 150]; // only shapes it already had
const NEW_COLOR = [255, 170, 30]; // only new ones

export class ThingFollower {
    ids: Uint32Array; // of the thing at each cell, 0 for none; only right until the next tick
    // From the tick before, to be used again: a new one each time is a lot of garbage,
    // and cleaning up interrupts the player. Missing if a snapshot needs it.
    private spareIds: Uint32Array | null = null;
    private isInSnapshot = false; // ids
    keptId = 0; // of a thing we never forget, because somebody follows it
    private readonly size: number;
    private readonly things = new Map<number, Thing>(); // by id
    private tracks = new Map<number, Track>(); // by id, only living things
    private nextId = 1;
    private readonly firstTick: number;
    private tick = 0;
    private readonly patternOf: Int32Array; // number of the pattern, from 1
    private readonly queue: Int32Array; // cells, one pattern after the other
    private readonly xs: Int32Array; // of the cells in the queue, not wrapped at the edge
    private readonly ys: Int32Array;

    // starts with the things in these cells, as if they had just been born
    constructor(size: number, tick: number, cells: Cells) {
        this.size = size;
        this.firstTick = tick;
        this.ids = new Uint32Array(size * size);
        this.patternOf = new Int32Array(size * size);
        this.queue = new Int32Array(size * size);
        this.xs = new Int32Array(size * size);
        this.ys = new Int32Array(size * size);
        this.advance(tick, cells);
    }

    // to be called for every tick, with the cells as numbers of 32 bits
    advance(tick: number, cells: Cells): void {
        this.tick = tick;
        const patterns = this.findPatterns(cells);
        const successors = this.findHeirs(patterns);
        const ids = this.spareIds?.fill(0) ?? new Uint32Array(this.ids.length);
        const tracks = new Map<number, Track>();
        for (const pattern of patterns) {
            const id = pattern.id = pattern.id || this.nextId++;
            let thing = this.things.get(id);
            if (!thing) {
                thing = { born: tick, shapes: new Map(), news: [], end: null };
                this.things.set(id, thing);
            }
            // when the user has gone back in time, the thing already knows this shape
            if (!thing.shapes.has(pattern.shape)) {
                thing.shapes.set(pattern.shape, tick);
                thing.news.push(tick);
            }
            const { start, end, shape, x, y, width, height, origin } = pattern;
            tracks.set(id, follow(id, this.tracks.get(id), this.tracks.get(origin),
                { tick, shape, x, y }, { cells: end - start, width, height }, this.size));
            for (let i = start; i < end; i++) {
                ids[this.queue[i]] = id;
            }
        }
        for (const id of this.tracks.keys()) {
            const thing = this.things.get(id);
            if (thing && !tracks.has(id)) {
                thing.end = { tick, heir: successors.get(id)?.id ?? null };
            }
        }
        this.spareIds = this.isInSnapshot ? null : this.ids;
        this.isInSnapshot = false;
        this.ids = ids;
        this.tracks = tracks;
        if (this.things.size > MAX_THINGS) {
            this.forgetDead();
        }
    }

    // gives the living cells their colors; the rest of each cell stays
    paint(cells: Cells, mode: ThingMode): void {
        const colors = new Map<number, number>();
        for (let i = 0; i < cells.length; i++) {
            const id = this.ids[i];
            if (id == 0) {
                continue;
            }
            let rgb = colors.get(id);
            if (rgb === undefined) {
                const [r, g, b] = this.colorOf(id, mode);
                rgb = r | (g << 8) | (b << 16);
                colors.set(id, rgb);
            }
            cells[i] = withColor(cells[i], rgb);
        }
    }

    // The id of the thing closest to this cell, null if there is none within this
    // distance. The full area is no thing in this sense, but what everything comes from.
    findNear(column: number, row: number, reach: number): number | null {
        const last = this.size - 1;
        let nearest: number | null = null;
        let shortest = reach;
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const id = this.ids[((row + dy) & last) * this.size + ((column + dx) & last)];
                const distance = Math.hypot(dx, dy);
                if (id != 0 && distance <= shortest && !this.tracks.get(id)?.isFull) {
                    [nearest, shortest] = [id, distance];
                }
            }
        }
        return nearest;
    }

    // null if we never knew it, or have forgotten it
    lookAt(id: number): ThingState | null {
        const thing = this.things.get(id);
        if (!thing) {
            return null;
        }
        const { born, end } = thing;
        return {
            born,
            isOlder: born == this.firstTick && born > 0,
            track: this.tracks.get(id) ?? null,
            end: end && end.tick <= this.tick ? end : null,
        };
    }

    // where everything is now, for going back to it later
    snapshot(): Snapshot {
        this.isInSnapshot = true;
        return { tick: this.tick, ids: this.ids, tracks: this.tracks, nextId: this.nextId };
    }

    goTo({ tick, ids, tracks, nextId }: Snapshot): void {
        [this.tick, this.ids, this.tracks, this.nextId] = [tick, ids, tracks, nextId];
        this.isInSnapshot = true;
    }

    private colorOf(id: number, mode: ThingMode): Color {
        const track = this.tracks.get(id);
        if (mode == "kinds" && track) {
            return kindColor(track);
        }
        const { born, news } = this.things.get(id) || { born: this.tick, news: [] };
        const age = this.tick - born;
        if (age < MIN_AGE) {
            return YOUNG_COLOR;
        }
        if (mode == "things") {
            return distinctColor(id);
        }
        // there may be news from the future, if the user has gone back in time
        let count = 0;
        for (let i = news.length - 1; i >= 0 && news[i] > this.tick - STORY_TICKS; i--) {
            count += Number(news[i] <= this.tick);
        }
        const newness = count / Math.min(STORY_TICKS, age + 1);
        return CALM_COLOR.map((calm, i) => Math.round(calm + (NEW_COLOR[i] - calm) * newness));
    }

    private findPatterns(cells: Cells): Pattern[] {
        const { size, queue, xs, ys } = this;
        const runs = findRuns(cells, size);
        const patterns: Pattern[] = [];
        this.patternOf.fill(0);
        const members: number[] = []; // runs of a pattern
        let end = 0;
        for (let first = 0; first < runs.count; first++) {
            if (runs.isFound[first]) {
                continue;
            }
            const start = end;
            const number = patterns.length + 1;
            let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
            members.length = 0;
            members.push(first);
            runs.isFound[first] = 1;
            for (const run of members) { // grows while we go through it
                this.findNeighbors(runs, run, members);
                const row = runs.y[run] * size;
                const shiftX = runs.shiftX[run], y = runs.y[run] + runs.shiftY[run];
                left = Math.min(left, runs.from[run] + shiftX);
                right = Math.max(right, runs.to[run] + shiftX);
                bottom = Math.min(bottom, y);
                top = Math.max(top, y);
                for (let x = runs.from[run]; x <= runs.to[run]; x++) {
                    if (isAlive(cells[row + x])) {
                        this.patternOf[row + x] = number;
                        queue[end] = row + x;
                        xs[end] = x + shiftX;
                        ys[end++] = y;
                    }
                }
            }
            const shape = this.hashShape(start, end, left, bottom);
            patterns.push({
                start, end, shape, x: left & (size - 1), y: bottom & (size - 1),
                width: right - left + 1, height: top - bottom + 1, id: 0, origin: 0,
            });
        }
        return patterns;
    }

    // Adds the runs that belong to this one and are not found yet. The gaps in a run
    // are so small that only its ends matter: if two runs overlap, some of their cells
    // are close enough, too.
    private findNeighbors(runs: Runs, run: number, found: number[]): void {
        const { size } = this;
        for (let dy = -REACH; dy <= REACH; dy++) {
            const y = runs.y[run] + dy;
            const row = y & (size - 1);
            // also what is close across the left and the right edge
            for (let shift = -size; shift <= size; shift += size) {
                const from = runs.from[run] - REACH - shift, to = runs.to[run] + REACH - shift;
                if (to < 0 || from >= size) {
                    continue;
                }
                const end = runs.rowStart[row + 1];
                for (let other = findFirstRun(runs, row, from); other < end && runs.from[other] <= to; other++) {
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
    private hashShape(start: number, end: number, left: number, bottom: number): number {
        let a = 0, b = 0;
        for (let i = start; i < end; i++) {
            let h = Math.imul((this.xs[i] - left) * 65536 + this.ys[i] - bottom + 1, 0x9E3779B1);
            h = Math.imul(h ^ (h >>> 15), 0x85EBCA77);
            a = (a + (h ^ (h >>> 13))) | 0;
            b = (b + Math.imul(h ^ (h >>> 16), 0xC2B2AE3D)) | 0;
        }
        // 53 bits, all that a number can hold exactly
        return (a >>> 0) * 2 ** 21 + (b >>> 11);
    }

    // Gives each pattern the id of the thing that goes on in it. If a thing falls
    // apart, it goes on where it has the most contacts; if things meet, the largest goes
    // on. Returns for each thing the pattern where its cells are now.
    private findHeirs(patterns: Pattern[]): Map<number, Pattern> {
        const { tracks } = this;
        const contacts = this.countContacts(patterns.length);
        const best = new Map<number, { pattern: Pattern, count: number }>(); // id -> the pattern with the most contacts
        patterns.forEach((pattern, i) => {
            let most = 0;
            for (const [id, count] of contacts[i]) {
                if (count > most || (count == most && id < pattern.origin)) {
                    pattern.origin = id;
                    most = count;
                }
                const known = best.get(id);
                if (!known || count > known.count) {
                    best.set(id, { pattern, count });
                }
            }
        });
        const successors = new Map<number, Pattern>();
        for (const [id, { pattern }] of best) {
            successors.set(id, pattern);
            const rival = pattern.id;
            // of the same size, the older one: only then is it the same after going back in time
            const [cells, rivalCells] = [id, rival].map(id => tracks.get(id)?.cells ?? 0);
            if (rival == 0 || cells > rivalCells || (cells == rivalCells && id < rival)) {
                pattern.id = id;
            }
        }
        return successors;
    }

    // For each pattern: id of a thing -> how often a cell of the pattern has a cell of
    // this thing next to it, or did have it at the same place.
    private countContacts(patternCount: number): Map<number, number>[] {
        const { size, ids, patternOf } = this;
        const contacts = Array.from({ length: patternCount }, () => new Map<number, number>());
        // neighbors mostly belong to the same thing, so they are collected before the Map is asked
        let pattern = 0, thing = 0, count = 0;
        const add = (toPattern: number, id: number, times: number) => {
            if (toPattern != pattern || id != thing) {
                if (count > 0 && thing != 0) {
                    const known = contacts[pattern - 1];
                    known.set(thing, (known.get(thing) || 0) + count);
                }
                pattern = toPattern;
                thing = id;
                count = 0;
            }
            count += times;
        };
        for (let y = 0; y < size; y++) {
            const rows = [y - 1, y, y + 1].map(y => (y & (size - 1)) * size);
            const [below, here, above] = rows;
            // the thing in all three cells of a column, or MIXED
            const thingIn = (x: number) => {
                const id = ids[here + x];
                return id == ids[below + x] && id == ids[above + x] ? id : MIXED;
            };
            let known = -2; // the column for which the next three are right
            let left = 0, middle = 0, right = 0;
            for (let x = 0; x < size; x++) {
                const number = patternOf[here + x];
                if (number == 0) {
                    continue;
                }
                const isNext = known == x - 1;
                left = isNext ? middle : thingIn((x - 1) & (size - 1));
                middle = isNext ? right : thingIn(x);
                right = thingIn((x + 1) & (size - 1));
                known = x;
                if (left == middle && middle == right && middle != MIXED) {
                    add(number, middle, 9);
                    continue;
                }
                for (const row of rows) {
                    for (let dx = -1; dx <= 1; dx++) {
                        add(number, ids[row + ((x + dx) & (size - 1))], 1);
                    }
                }
            }
        }
        add(0, 0, 0); // the last ones
        return contacts;
    }

    // the oldest first, a Map keeps the order
    private forgetDead(): void {
        const alive = new Set(this.ids);
        for (const id of this.things.keys()) {
            if (this.things.size <= MAX_THINGS / 2) {
                break;
            }
            if (!alive.has(id) && id != this.keptId) {
                this.things.delete(id);
            }
        }
    }
}

function findRuns(cells: Cells, size: number): Runs {
    const from: number[] = [], to: number[] = [], ys: number[] = [];
    const rowStart = new Int32Array(size + 1);
    for (let y = 0; y < size; y++) {
        const row = y * size;
        rowStart[y] = from.length;
        let last = -Infinity; // living cell in this row
        for (let x = 0; x < size; x++) {
            if (!isAlive(cells[row + x])) {
                continue;
            }
            if (x - last > REACH) {
                if (last >= 0) {
                    to.push(last);
                }
                from.push(x);
                ys.push(y);
            }
            last = x;
        }
        if (last >= 0) {
            to.push(last);
        }
    }
    const count = from.length;
    rowStart[size] = count;
    return {
        count, from, to, y: ys, rowStart,
        isFound: new Uint8Array(count), shiftX: new Int32Array(count), shiftY: new Int32Array(count),
    };
}

// the first run of a row that does not end before x
function findFirstRun(runs: Runs, row: number, x: number): number {
    let low = runs.rowStart[row], high = runs.rowStart[row + 1];
    while (low < high) {
        const middle = (low + high) >> 1;
        if (runs.to[middle] < x) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return low;
}

// Steps of the golden ratio around the color wheel: things born one after the
// other look very different.
function distinctColor(id: number): Color {
    const hue = (id * 0.618034) % 1 * 6;
    const lowest = [0.15, 0.5][id % 2]; // strong or pale
    return [0, 4, 2].map(shift => {
        const strength = Math.min(1, Math.max(0, Math.abs((hue + shift) % 6 - 3) - 1));
        return Math.round(255 * (lowest + (1 - lowest) * strength));
    });
}
