import coloring from "../coloring.json";
import { type Cells, hasLabel, isAlive, LABEL_SHIFT, packCell, packData, withColor } from "./cells";

// Labels are the colors of ancestry: a pattern gets one, and the shader passes it
// on to its descendants. 0 is white and means none.

type Color = [r: number, g: number, b: number, data: number];
type Position = [column: number, row: number];

export const RED = 1; // the label for clicks, all others are given in turn
const FIRST_LABEL = 2;

export const LABEL_COLORS = coloring.labels.map(({ color: [r, g, b] }, label): Color =>
    [r, g, b, packData(0, label)]);

// gives each pattern without a label the next one, and returns how many these were
export function labelPatterns(cells: Cells, size: number): number {
    let count = 0;
    for (let i = 0; i < cells.length; i++) {
        if (isAlive(cells[i]) && !hasLabel(cells[i])) {
            const label = FIRST_LABEL + count % (LABEL_COLORS.length - FIRST_LABEL);
            labelPattern(cells, size, indexToPosition(i, size), label);
            count++;
        }
    }
    return count;
}

// labels the pattern at this position, if it has no label yet, and returns its size in cells
export function labelPattern(cells: Cells, size: number, position: Position, label: number): number {
    let count = 0;
    const queue: number[] = [];
    for (let i: number | undefined = positionToIndex(position, size); i !== undefined; i = queue.pop()) {
        if (!isAlive(cells[i]) || hasLabel(cells[i])) {
            continue;
        }
        cells[i] = withColor(cells[i], packCell(...LABEL_COLORS[label])) | (label << LABEL_SHIFT);
        count++;
        const [column, row] = indexToPosition(i, size);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx || dy) {
                    queue.push(positionToIndex([column + dx, row + dy], size));
                }
            }
        }
    }
    return count;
}

// the same cells in the colors of their labels
export function paintLabels(cells: Cells): Cells {
    return cells.map(cell => isAlive(cell) ?
        withColor(cell, packCell(...LABEL_COLORS[cell >>> LABEL_SHIFT])) : cell);
}

function positionToIndex([column, row]: Position, size: number): number {
    return (column & (size - 1)) + size * (row & (size - 1));
}

function indexToPosition(i: number, size: number): Position {
    return [i % size, i / size];
}
