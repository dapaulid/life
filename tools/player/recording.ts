// What the simulation of the player did when it was recorded. Also read by the tests
// in Python, which has to calculate the same.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Browser } from "./browser.ts";
import { inPage } from "./page.ts";
import { PLAYER, ROOT } from "./paths.ts";

const RECORDING = path.join(ROOT, "tests", "data", "player.json");

export interface RecordedWorld {
    name: string;
    size: number;
    start: string;
    rule: string;
    tick: number;
    alive: number;
    sha256: string; // of the cells
    labels_sha256: string;
}

export function readRecording(): RecordedWorld[] {
    return JSON.parse(fs.readFileSync(RECORDING, "utf-8")) as RecordedWorld[];
}

export function writeRecording(worlds: RecordedWorld[]): void {
    fs.writeFileSync(RECORDING, JSON.stringify(worlds, null, 2) + "\n");
    console.log(`recorded ${worlds.length} worlds in ${RECORDING}`);
}

// page: another version of the player
export function linkTo({ size, start, rule }: RecordedWorld, page = PLAYER): string {
    return `${page}?size=${size}&initial=${start}&rule=${rule}`;
}

export async function play(browser: Browser, world: RecordedWorld): Promise<RecordedWorld> {
    const { name, size, start, rule } = world;
    const state = await inPage(browser, ({ player, element, click, labelOf }, { size, start, rule, tick }) => {
        if (!player.paused) {
            click("btnPause");
        }
        element("cbxSize").value = String(size);
        element("cbxInitial").value = start;
        element("edtRule").value = rule;
        click("btnResetWorld");
        for (let i = 0; i < tick; i++) {
            player.step(1);
        }
        const state = Array.from(player.getCurrentState());
        return {
            tick: player.world.tick,
            cells: state.map(cell => (cell >>> 24) & 31).join(""),
            labels: state.map(labelOf).join(""),
        };
    }, world);
    return {
        name, size, start, rule, tick: state.tick,
        alive: [...state.cells].filter(cell => cell == "1").length,
        sha256: sha256(state.cells), labels_sha256: sha256(state.labels),
    };
}

export function sha256(text: string): string {
    return createHash("sha256").update(text).digest("hex");
}
