// Writes to the log what is to be seen while a world is paused: enough to calculate the
// same picture elsewhere, and a checksum to be sure that it is the same.

import { isLogging, log } from "./page/log";
import type { Playback } from "./playback";
import type { ViewportControl } from "./view/viewport";
import { isAlive, type Cells } from "./world/cells";
import type { World } from "./world/world";

const INTERVAL_MS = 300; // only what stays that long, so not every step of a zoom

export function logMoments(playback: Playback, viewPort: ViewportControl): void {
    if (!isLogging) {
        return;
    }
    let seen = "";
    let logged = "";
    let world: World | null = null;
    setInterval(() => {
        if (!playback.paused) {
            if (logged) {
                log("run");
            }
            seen = logged = "";
            return;
        }
        if (world != playback.world) {
            world = playback.world;
            seen = logged = "";
        }
        const moment = JSON.stringify([world.tick, describeView(viewPort, world.size)]);
        if (moment == seen && moment != logged) {
            log("paused", describeMoment(world, viewPort));
            logged = moment;
        }
        seen = moment;
    }, INTERVAL_MS);
}

export function describeMoment(world: World, viewPort: ViewportControl) {
    const { cycle } = world; // then nobody paused it, see Playback.step()
    return {
        ...describeView(viewPort, world.size),
        repeats: cycle && `${cycle.start}+${cycle.period}`,
        checksum: checksum(world.simulation.read()),
    };
}

// of the square as pls view needs it: --at, --width and --height
function describeView(viewPort: ViewportControl, size: number) {
    const [x, y] = viewPort.focus.map(position => position * size / 2); // (0, 0) is the big bang
    if (viewPort.isDonut) {
        return {
            view: "donut", at: `${Math.floor(x)},${Math.floor(y)}`,
            zoom: viewPort.zoomFactor.toFixed(2), tilt: viewPort.tilt.toFixed(2),
        };
    }
    const [width, height] = viewPort.scale.map(scale => Math.max(1, Math.min(size, Math.round(size / scale))));
    // as in src/bigbang/area.py
    const middle = (position: number, length: number) => Math.round(position - length / 2) + Math.floor(length / 2);
    return { view: "square", at: `${middle(x, width)},${middle(y, height)}`, width, height };
}

// CRC-32 with one byte per cell, the same as in src/bigbang/world.py
function checksum(cells: Cells): string {
    let crc = 0xFFFFFFFF;
    for (const cell of cells) {
        crc ^= isAlive(cell) ? 1 : 0;
        for (let bit = 0; bit < 8; bit++) {
            crc = crc & 1 ? (crc >>> 1) ^ 0xEDB88320 : crc >>> 1;
        }
    }
    return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, "0");
}
