import type { ColorMode } from "../coloring";
import { bodyColor, type Color, DIRECTION_COLORS, FULL_COLOR, RESTING_COLOR, UNSETTLED_COLOR } from "../kinds";
import { CALM_COLOR, distinctColor, NEW_COLOR, YOUNG_COLOR } from "../things";
import { LABEL_COLORS } from "../world/labels";

// What the colors mean, as next to a chart. They come from where things are painted,
// so that the legend cannot be wrong.

type Entry = [sample: HTMLElement, text: string];

export function createLegend(mode: ColorMode): HTMLElement[] {
    return entriesOf(mode).map(([sample, text]) => {
        const row = document.createElement("div");
        const label = document.createElement("span");
        label.textContent = text;
        row.append(sample, label);
        return row;
    });
}

function entriesOf(mode: ColorMode): Entry[] {
    const young: Entry = [swatch(YOUNG_COLOR), "still very young"];
    switch (mode) {
        case "kinds":
            return [
                [swatch(RESTING_COLOR), "rests"],
                [compass(DIRECTION_COLORS), "moves, by direction"],
                [swatch(UNSETTLED_COLOR), "small, keeps changing"],
                [swatch(...[0, 1 / 3, 2 / 3, 1].map(bodyColor)), "large body"],
                [swatch(FULL_COLOR), "full area"],
            ];
        case "things":
            return [[swatch(...[1, 2, 3, 4].map(distinctColor)), "each thing its own"], young];
        case "story":
            return [
                [swatch(NEW_COLOR), "takes new shapes"],
                [swatch(CALM_COLOR), "only shapes it had before"],
                young,
            ];
        case "ancestry":
            return [
                [swatch(...LABEL_COLORS.slice(2, 6)), "has the same ancestor"],
                [swatch(LABEL_COLORS[0]), "not colored yet"],
            ];
    }
}

// several colors stand side by side
function swatch(...colors: Color[]): HTMLElement {
    const sample = document.createElement("i");
    sample.append(...colors.map(createSpot));
    return sample;
}

// colors: counterclockwise, beginning with right
function compass(colors: Color[]): HTMLElement {
    const sample = swatch(...colors);
    sample.className = "compass";
    [...sample.children].forEach((spot, i) => {
        const angle = i * Math.PI / 4;
        (spot as HTMLElement).style.gridArea = `${2 - Math.round(Math.sin(angle))} / ${2 + Math.round(Math.cos(angle))}`;
    });
    return sample;
}

function createSpot([r, g, b]: Color): HTMLElement {
    const spot = document.createElement("b");
    spot.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
    return spot;
}
