import { type Color, follow, kindColor, type Track } from "./kinds";
import { type Pattern, PatternFinder } from "./patterns";
import { type AliveBits, Segments } from "./world/segments";
import { NUMBERS_PER_STROKE } from "./world/simulation";

// Follows single things from tick to tick, to color them. A thing is a group of
// cells close together and whatever becomes of it: a living cell can only come from
// living cells next to it. The same idea as in src/bigbang/tracks.py.

const MIN_AGE = 16; // ticks; younger things are mostly debris, and stay gray
const STORY_TICKS = 32; // how long a new shape makes a thing glow
// Dead things are kept, because the user may go back in time. Not forever, to save memory.
const MAX_THINGS = 100000;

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

// where a thing goes on
interface Successor {
    pattern: Pattern;
    id: number; // of the thing that goes on in this pattern, 0 as long as unknown
    origin: number; // id of the thing it has the most contacts with, 0 for none
}

export interface Snapshot {
    tick: number;
    segments: Segments;
    ids: Uint32Array; // of the thing in each segment
    tracks: Map<number, Track>;
    nextId: number;
}

export const YOUNG_COLOR = [95, 95, 100];
export const CALM_COLOR = [60, 90, 150]; // only shapes it already had
export const NEW_COLOR = [255, 170, 30]; // only new ones

export class ThingFollower {
    keptId = 0; // of a thing we never forget, because somebody follows it
    private readonly size: number;
    private readonly things = new Map<number, Thing>(); // by id
    private tracks = new Map<number, Track>(); // by id, only living things
    private nextId = 1;
    private readonly firstTick: number;
    private tick = 0;
    private readonly finder: PatternFinder;
    private segments: Segments;
    private ids: Uint32Array; // of the thing in each segment
    // of the tick before, to be used again: new ones each time are a lot of garbage, and
    // cleaning up interrupts the player
    private spareSegments: Segments;
    private spareIds: Uint32Array;
    private strokes = new Float32Array(0); // grows when needed

    // starts with the things in these cells, as if they had just been born
    constructor(size: number, tick: number, alive: AliveBits) {
        this.size = size;
        this.firstTick = tick;
        this.finder = new PatternFinder(size);
        this.segments = new Segments(size);
        this.spareSegments = new Segments(size);
        this.ids = new Uint32Array(size * size / 2);
        this.spareIds = new Uint32Array(size * size / 2);
        this.advance(tick, alive);
    }

    // to be called for every tick, with the living cells
    advance(tick: number, alive: AliveBits): void {
        this.tick = tick;
        const { finder, spareSegments: segments, spareIds: ids } = this;
        segments.find(alive);
        const patterns = finder.find(segments);
        const { heirs, successors } = this.findHeirs(patterns, segments);
        const tracks = new Map<number, Track>();
        for (const heir of heirs) {
            const id = heir.id = heir.id || this.nextId++;
            let thing = this.things.get(id);
            if (!thing) {
                thing = { born: tick, shapes: new Map(), news: [], end: null };
                this.things.set(id, thing);
            }
            const { start, end, cells, shape, x, y, width, height } = heir.pattern;
            // when the user has gone back in time, the thing already knows this shape
            if (!thing.shapes.has(shape)) {
                thing.shapes.set(shape, tick);
                thing.news.push(tick);
            }
            tracks.set(id, follow(id, this.tracks.get(id), this.tracks.get(heir.origin),
                { tick, shape, x, y }, { cells, width, height }, this.size));
            for (let i = start; i < end; i++) {
                ids[finder.queue[i]] = id;
            }
        }
        for (const id of this.tracks.keys()) {
            const thing = this.things.get(id);
            if (thing && !tracks.has(id)) {
                thing.end = { tick, heir: successors.get(id)?.id ?? null };
            }
        }
        [this.segments, this.spareSegments] = [segments, this.segments];
        [this.ids, this.spareIds] = [ids, this.ids];
        this.tracks = tracks;
        if (this.things.size > MAX_THINGS) {
            this.forgetDead();
        }
    }

    // The colors of all living cells, for Simulation.paint(). Only right until the next call.
    paint(mode: ThingMode): Float32Array {
        const { count, from, to, y } = this.segments;
        const length = count * NUMBERS_PER_STROKE;
        if (this.strokes.length < length) {
            this.strokes = new Float32Array(2 * length); // so that it does not happen each tick
        }
        const { strokes, ids } = this;
        const colors = new Map<number, number>();
        for (let i = 0, next = 0; i < count; i++) {
            const id = ids[i];
            let rgb = colors.get(id);
            if (rgb === undefined) {
                const [r, g, b] = this.colorOf(id, mode);
                rgb = r | (g << 8) | (b << 16);
                colors.set(id, rgb);
            }
            strokes[next++] = from[i];
            strokes[next++] = to[i];
            strokes[next++] = y[i];
            strokes[next++] = rgb;
        }
        return strokes.subarray(0, length);
    }

    // id of the thing at this cell, 0 for none
    idAt(column: number, row: number): number {
        const { from, rowStart, index } = this.segments;
        const end = rowStart[row + 1];
        const i = index.find(row, column, end);
        return i < end && from[i] <= column ? this.ids[i] : 0;
    }

    // The id of the thing closest to this cell, null if there is none within this
    // distance. The full area is no thing in this sense, but what everything comes from.
    findNear(column: number, row: number, reach: number): number | null {
        const last = this.size - 1;
        let nearest: number | null = null;
        let shortest = reach;
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const id = this.idAt((column + dx) & last, (row + dy) & last);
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
        const segments = new Segments(this.size, this.segments.count);
        segments.copyFrom(this.segments);
        const ids = this.ids.slice(0, segments.count);
        return { tick: this.tick, segments, ids, tracks: this.tracks, nextId: this.nextId };
    }

    goTo({ tick, segments, ids, tracks, nextId }: Snapshot): void {
        this.segments.copyFrom(segments); // it has to stay as it is, for coming back again
        this.ids.set(ids);
        [this.tick, this.tracks, this.nextId] = [tick, tracks, nextId];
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

    // Tells which thing goes on in each pattern. If a thing falls apart, it goes on where it
    // has the most contacts; if things meet, the largest goes on. Successors: for each
    // thing the one where its cells are now.
    private findHeirs(patterns: Pattern[], segments: Segments):
        { heirs: Successor[], successors: Map<number, Successor> } {
        const { tracks } = this;
        const best = new Map<number, { heir: Successor, count: number }>(); // id -> the one with the most contacts
        const heirs = patterns.map(pattern => {
            const heir: Successor = { pattern, id: 0, origin: 0 };
            let most = 0;
            for (const [id, count] of this.countContacts(pattern, segments)) {
                if (count > most || (count == most && id < heir.origin)) {
                    heir.origin = id;
                    most = count;
                }
                const known = best.get(id);
                if (!known || count > known.count) {
                    best.set(id, { heir, count });
                }
            }
            return heir;
        });
        const successors = new Map<number, Successor>();
        for (const [id, { heir }] of best) {
            successors.set(id, heir);
            const rival = heir.id;
            // of the same size, the older one: only then is it the same after going back in time
            const [cells, rivalCells] = [id, rival].map(id => tracks.get(id)?.cells ?? 0);
            if (rival == 0 || cells > rivalCells || (cells == rivalCells && id < rival)) {
                heir.id = id;
            }
        }
        return { heirs, successors };
    }

    // Id of a thing -> how often a cell of the pattern had a cell of this thing next to
    // it, or at the same place, in the tick before.
    private countContacts({ start, end }: Pattern, segments: Segments): Map<number, number> {
        const { size, ids, segments: before, finder: { queue } } = this;
        const contacts = new Map<number, number>();
        // neighbors mostly belong to the same thing, so they are added up before the Map is asked
        let id = 0, count = 0;
        const add = () => {
            if (count > 0) {
                contacts.set(id, (contacts.get(id) ?? 0) + count);
            }
        };
        for (let i = start; i < end; i++) {
            const segment = queue[i];
            const first = segments.from[segment], last = segments.to[segment], y = segments.y[segment];
            // also what is next to it across the left and the right edge
            const firstShift = first == 0 ? -size : 0, lastShift = last == size - 1 ? size : 0;
            for (let dy = -1; dy <= 1; dy++) {
                const row = (y + dy) & (size - 1);
                for (let shift = firstShift; shift <= lastShift; shift += size) {
                    const from = first - shift, to = last - shift;
                    const rowEnd = before.rowStart[row + 1];
                    for (let other = before.index.find(row, from - 1, rowEnd);
                        other < rowEnd && before.from[other] <= to + 1; other++) {
                        if (ids[other] != id) {
                            add();
                            [id, count] = [ids[other], 0];
                        }
                        count += countNeighbors(from, to, before.from[other], before.to[other]);
                    }
                }
            }
        }
        add(); // the last ones
        return contacts;
    }

    // the oldest first, a Map keeps the order
    private forgetDead(): void {
        const alive = this.tracks;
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

// how many pairs of cells, one from each segment, are at most one column apart
function countNeighbors(from: number, to: number, otherFrom: number, otherTo: number): number {
    let count = 0;
    for (let dx = -1; dx <= 1; dx++) {
        count += Math.max(0, Math.min(to + dx, otherTo) - Math.max(from + dx, otherFrom) + 1);
    }
    return count;
}

// Steps of the golden ratio around the color wheel: things born one after the
// other look very different.
export function distinctColor(id: number): Color {
    const hue = (id * 0.618034) % 1 * 6;
    const lowest = [0.15, 0.5][id % 2]; // strong or pale
    return [0, 4, 2].map(shift => {
        const strength = Math.min(1, Math.max(0, Math.abs((hue + shift) % 6 - 3) - 1));
        return Math.round(255 * (lowest + (1 - lowest) * strength));
    });
}
