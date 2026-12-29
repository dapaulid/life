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

export type ThingMode = "things" | "kinds" | "story";

interface Thing {
    born: number; // tick
    shapes: Map<number, number>; // hash -> first tick with it
    news: number[]; // ticks with a new shape
}

// a group of cells, as a part of the queue
interface Pattern {
    start: number;
    end: number;
    shape: number; // hash
    x: number; // of its lower left corner
    y: number;
    origin: number; // id of the thing it has the most contacts with, 0 for none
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
    ids: Uint32Array; // of the thing at each cell, 0 for none
    private readonly size: number;
    private readonly things = new Map<number, Thing>(); // by id
    private tracks = new Map<number, Track>(); // by id, only living things
    private nextId = 1;
    private tick = 0;
    private readonly patternOf: Int32Array; // number of the pattern, from 1
    private readonly queue: Int32Array; // cells, one pattern after the other
    private readonly xs: Int32Array; // of the cells in the queue, not wrapped at the edge
    private readonly ys: Int32Array;

    // starts with the things in these cells, as if they had just been born
    constructor(size: number, tick: number, cells: Cells) {
        this.size = size;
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
        const heirs = this.findHeirs(patterns);
        const ids = new Uint32Array(this.ids.length);
        const tracks = new Map<number, Track>();
        for (const pattern of patterns) {
            const id = heirs.get(pattern) || this.nextId++;
            let thing = this.things.get(id);
            if (!thing) {
                thing = { born: tick, shapes: new Map(), news: [] };
                this.things.set(id, thing);
            }
            // when the user has gone back in time, the thing already knows this shape
            if (!thing.shapes.has(pattern.shape)) {
                thing.shapes.set(pattern.shape, tick);
                thing.news.push(tick);
            }
            const { start, end, shape, x, y, origin } = pattern;
            tracks.set(id, follow(id, this.tracks.get(id), this.tracks.get(origin),
                { tick, shape, x, y }, end - start, this.size));
            for (let i = start; i < end; i++) {
                ids[this.queue[i]] = id;
            }
        }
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

    // where everything is now, for going back to it later
    snapshot(): Snapshot {
        return { tick: this.tick, ids: this.ids, tracks: this.tracks, nextId: this.nextId };
    }

    goTo({ tick, ids, tracks, nextId }: Snapshot): void {
        [this.tick, this.ids, this.tracks, this.nextId] = [tick, ids, tracks, nextId];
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
        const { size, patternOf, queue, xs, ys } = this;
        const patterns: Pattern[] = [];
        patternOf.fill(0);
        let end = 0;
        for (let first = 0; first < cells.length; first++) {
            if (!isAlive(cells[first]) || patternOf[first] != 0) {
                continue;
            }
            const start = end;
            const number = patterns.length + 1;
            let [left, bottom] = [first % size, Math.floor(first / size)];
            patternOf[first] = number;
            queue[end] = first;
            xs[end] = left;
            ys[end++] = bottom;
            for (let i = start; i < end; i++) {
                const x = xs[i], y = ys[i];
                left = Math.min(left, x);
                bottom = Math.min(bottom, y);
                for (let dy = -REACH; dy <= REACH; dy++) {
                    const row = ((y + dy) & (size - 1)) * size;
                    for (let dx = -REACH; dx <= REACH; dx++) {
                        const spot = row + ((x + dx) & (size - 1));
                        if (patternOf[spot] == 0 && isAlive(cells[spot])) {
                            patternOf[spot] = number;
                            queue[end] = spot;
                            xs[end] = x + dx;
                            ys[end++] = y + dy;
                        }
                    }
                }
            }
            const shape = this.hashShape(start, end, left, bottom);
            patterns.push({ start, end, shape, x: left & (size - 1), y: bottom & (size - 1), origin: 0 });
        }
        return patterns;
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

    // For each pattern the id of the thing that goes on in it. If a thing falls
    // apart, it goes on where it has the most contacts; if things meet, the largest goes on.
    private findHeirs(patterns: Pattern[]): Map<Pattern, number> {
        const { size, ids, queue } = this;
        const sizes = new Map<number, number>();
        for (const id of ids) {
            if (id != 0) {
                sizes.set(id, (sizes.get(id) || 0) + 1);
            }
        }
        const best = new Map<number, { pattern: Pattern, count: number }>(); // id -> the pattern with the most contacts
        for (const pattern of patterns) {
            const contacts = new Map<number, number>();
            let [last, count] = [0, 0]; // neighbors mostly belong to the same thing
            for (let i = pattern.start; i < pattern.end; i++) {
                const x = queue[i] % size, y = Math.floor(queue[i] / size);
                for (let dy = -1; dy <= 1; dy++) {
                    const row = ((y + dy) & (size - 1)) * size;
                    for (let dx = -1; dx <= 1; dx++) {
                        const id = ids[row + ((x + dx) & (size - 1))];
                        if (id == 0) {
                            continue;
                        }
                        if (id != last) {
                            contacts.set(last, (contacts.get(last) || 0) + count);
                            [last, count] = [id, 0];
                        }
                        count++;
                    }
                }
            }
            contacts.set(last, (contacts.get(last) || 0) + count);
            contacts.delete(0);
            let most = 0;
            for (const [id, count] of contacts) {
                if (count > most) {
                    [pattern.origin, most] = [id, count];
                }
                const known = best.get(id);
                if (!known || count > known.count) {
                    best.set(id, { pattern, count });
                }
            }
        }
        const heirs = new Map<Pattern, number>(); // pattern -> id
        for (const [id, { pattern }] of best) {
            const rival = heirs.get(pattern);
            // of the same size, the older one: only then is it the same after going back in time
            const [size, rivalSize] = [sizes.get(id) ?? 0, sizes.get(rival ?? 0) ?? 0];
            if (!rival || size > rivalSize || (size == rivalSize && id < rival)) {
                heirs.set(pattern, id);
            }
        }
        return heirs;
    }

    // the oldest first, a Map keeps the order
    private forgetDead(): void {
        const alive = new Set(this.ids);
        for (const id of this.things.keys()) {
            if (this.things.size <= MAX_THINGS / 2) {
                break;
            }
            if (!alive.has(id)) {
                this.things.delete(id);
            }
        }
    }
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
