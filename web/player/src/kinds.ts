// Tells things apart by what they do: rest, move, or grow to a body. A small thing
// is recognized by its shapes: one that comes back at the same place rests, at
// another place it moves. All limits and colors are provisional (2026-12-29).

const BODY_CELLS = 15; // from this size on, a thing is a body, whatever it does
// It stays one for a while if it does not shrink further than this, otherwise things
// of about 15 cells flicker.
const SHRUNK_BODY_CELLS = 10;
const SHRUNK_BODY_TICKS = 16;
// Bodies touch and part all the time, in smokers half of the parts are back after 2
// ticks. So a part only gets a color of its own after this time.
const APART_TICKS = 16;
const MEMORY_TICKS = 64; // a shape has to come back within this time

// A body with this share of the world is no creature but the full area, which empties
// itself after an inv bang. In smokers, creatures and dandelion it shrinks from 99 % to
// under 0.5 % without a stop, creatures stay below 1 %.
const FULL_SHARE = 0.02;

export type Color = readonly number[]; // red, green, blue

// a shape that a thing had, and where
export interface Visit {
    tick: number;
    shape: number; // hash
    x: number; // of its lower left corner
    y: number;
}

// how large a thing is
export interface Extent {
    cells: number;
    width: number;
    height: number;
}

// What we know about a living thing. Never changed, only replaced, so that the
// player can keep it for going back in time.
export interface Track {
    readonly cells: number; // how many
    readonly width: number;
    readonly height: number;
    readonly born: number; // tick
    readonly isBody: boolean;
    readonly isFull: boolean; // too large for a creature
    readonly lastLarge: number; // tick when it last had enough cells for a body
    readonly colorId: number; // of the thing whose color it has as a body
    readonly visits: readonly Visit[]; // the last one of each shape, the latest first
    readonly motion: readonly [number, number] | null; // until its shape came back; null if it did not
}

export const FULL_COLOR = [255, 255, 255];
export const RESTING_COLOR = [105, 105, 115];
export const UNSETTLED_COLOR = [200, 190, 120];
// counterclockwise, beginning with right; the diagonals are paler
export const DIRECTION_COLORS = [
    [0, 200, 220], [140, 230, 200], // right, up right
    [60, 210, 90], [185, 225, 130], // up, up left
    [170, 110, 255], [200, 170, 255], // left, down left
    [70, 120, 255], [140, 190, 255], // down, down right
];
// the hues of bodies: from pink over red to orange, as parts of the color wheel
const FIRST_HUE = 0.9;
const HUE_RANGE = 0.21;

// What we know about a thing after one more tick. Before is missing if it is new;
// then origin is the thing it came from, if there is one.
export function follow(id: number, before: Track | undefined, origin: Track | undefined,
    now: Visit, { cells, width, height }: Extent, size: number): Track {
    const born = before?.born ?? now.tick;
    const isApart = now.tick - born >= APART_TICKS;
    const inherited = before?.colorId ?? (origin?.isBody ? origin.colorId : id);
    const lastLarge = cells >= BODY_CELLS ? now.tick : before?.lastLarge ?? -Infinity;
    const visits = before?.visits ?? [];
    const last = visits.find(({ shape }) => shape == now.shape);
    return {
        cells,
        width,
        height,
        born,
        isBody: cells >= SHRUNK_BODY_CELLS && now.tick - lastLarge < SHRUNK_BODY_TICKS,
        isFull: cells >= BODY_CELLS && cells >= FULL_SHARE * size * size,
        lastLarge,
        colorId: isApart ? id : inherited,
        visits: [now, ...visits.filter(visit => visit != last && visit.tick > now.tick - MEMORY_TICKS)],
        motion: last ? [distance(last.x, now.x, size), distance(last.y, now.y, size)] : null,
    };
}

export function kindColor({ isFull, isBody, colorId, motion }: Track): Color {
    if (isFull) {
        return FULL_COLOR;
    }
    if (isBody) {
        // steps of the golden ratio, so that bodies born one after the other look different
        return bodyColor(colorId * 0.618034 % 1);
    }
    if (!motion) {
        return UNSETTLED_COLOR;
    }
    const [dx, dy] = motion;
    if (dx == 0 && dy == 0) {
        return RESTING_COLOR;
    }
    const eighth = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return DIRECTION_COLORS[(eighth + 8) % 8];
}

// the short way around the world, which has no edge
function distance(from: number, to: number, size: number): number {
    const way = (to - from + size) % size;
    return way > size / 2 ? way - size : way;
}

// part: 0 to 1, which one of all colors of bodies
export function bodyColor(part: number): Color {
    const hue = (FIRST_HUE + HUE_RANGE * part) % 1 * 6;
    return [0, 4, 2].map(shift => {
        const strength = Math.min(1, Math.max(0, Math.abs((hue + shift) % 6 - 3) - 1));
        return Math.round(255 * (0.15 + 0.85 * strength));
    });
}
