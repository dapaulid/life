// A cell is a number of 32 bits, as in the textures of the simulation:
// 8 bits each for red, green and blue, then 5 for its state and 3 for its label.
export type Cells = Uint32Array;

const STATE_MASK = 0x1F000000;
const LABEL_MASK = 0xE0000000;
export const COLOR_MASK = 0x00FFFFFF;
export const LABEL_SHIFT = 29;

export const DEAD = packCell(0x00, 0x00, 0x00, packData(0, 0));
export const ALIVE = packCell(0xFF, 0xFF, 0xFF, packData(1, 0));

const RANDOM_DENSITY = 0.15; // of living cells

export function packCell(r: number, g: number, b: number, data: number): number {
    return r | (g << 8) | (b << 16) | (data << 24);
}

// state and label, what the shader finds in the alpha channel
export function packData(state: number, label: number): number {
    return state | (label << 5);
}

export function isAlive(cell: number): boolean {
    return (cell & STATE_MASK) != 0;
}

export function hasLabel(cell: number): boolean {
    return (cell & LABEL_MASK) != 0;
}

// the same cell with the color of another one
export function withColor(cell: number, color: number): number {
    return (cell & ~COLOR_MASK) | (color & COLOR_MASK);
}

// how a world begins
export function createCells(size: number, initial: string): Cells {
    const cells = new Uint32Array(size * size);
    const middle = cells.length/2 + size/2;
    switch (initial) {
        case "bigbang":
            cells.fill(DEAD);
            cells[middle] = ALIVE;
            return cells;
        case "invbang":
            cells.fill(ALIVE);
            cells[middle] = DEAD;
            return cells;
        case "random":
            return cells.map(() => Math.random() < RANDOM_DENSITY ? ALIVE : DEAD);
        default:
            throw Error("Invalid initial state: " + initial);
    }
}
