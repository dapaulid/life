// Runs functions in the page of the player.

import type { PlayerForChecks } from "../../web/player/src/main";
import type { Browser } from "./browser.ts";

export type PageTools = ReturnType<typeof makePageTools>;

// The function is sent as text. So it knows nothing of the file it stands in, only
// the tools and what is given to it in args. Both args and the result travel as JSON.
export function inPage<Result>(browser: Browser, run: (page: PageTools) => Result): Promise<Result>;
export function inPage<Result, Args>(browser: Browser, run: (page: PageTools, args: Args) => Result,
    args: Args): Promise<Result>;
export function inPage<Result>(browser: Browser, run: (page: PageTools, args: never) => Result,
    args: unknown = null): Promise<Result> {
    return browser.evaluate<Result>(`(${run})((${makePageTools})(), ${JSON.stringify(args)})`);
}

// The checks reach the inside of the player only through window.player, see the
// end of its main.ts. Everything else they do like a user, with the elements of the
// page. This function is sent as text, too.
function makePageTools() {
    const { player } = window as unknown as { player: PlayerForChecks };
    // not all of them are inputs, but this is what the others are used like
    const element = (id: string) => document.getElementById(id) as HTMLInputElement;
    const click = (id: string) => element(id).click();
    const choose = (id: string, value: string | number) => {
        element(id).value = String(value);
        for (const type of ["input", "change"]) {
            element(id).dispatchEvent(new Event(type, { bubbles: true }));
        }
    };
    const check = (id: string, isOn: boolean) => {
        if (element(id).checked != isOn) {
            click(id);
        }
    };
    const tickTo = (tick: number) => {
        while (player.world.tick < tick) {
            player.step(1); // a long step may end early
        }
    };
    const isAlive = (cell: number) => ((cell >>> 24) & 31) != 0;
    // what ThingFollower wants to know of the cells, see world/segments.ts
    const packAlive = (state: Uint32Array) => {
        const size = Math.sqrt(state.length), words = Math.ceil(size / 32);
        const bits = new Uint32Array(words * size);
        state.forEach((cell, i) => {
            if (isAlive(cell)) {
                const x = i % size;
                bits[Math.floor(i / size) * words + (x >>> 5)] |= 1 << (x & 31);
            }
        });
        return bits;
    };
    // the thing of each cell, 0 for none
    const idsOf = (follower: InstanceType<PlayerForChecks["ThingFollower"]>, size: number) =>
        Uint32Array.from({ length: size * size }, (_, i) => follower.idAt(i % size, Math.floor(i / size)));
    // paints like the GPU: what ThingFollower.paint() returns, see Simulation.paint()
    const applyStrokes = (state: Uint32Array, strokes: Float32Array) => {
        const size = Math.sqrt(state.length);
        for (let i = 0; i < strokes.length; i += 4) {
            const [from, to, y, color] = strokes.subarray(i, i + 4);
            for (let x = from; x <= to; x++) {
                state[y * size + x] = state[y * size + x] & 0xFF000000 | color;
            }
        }
    };
    const labelOf = (cell: number) => cell >>> 29;
    const colorOf = (cell: number) => cell & 0xFFFFFF; // blue, green, red
    const cells = () => Array.from(player.getCurrentState(), cell => cell >>> 24).join();

    // What the checks of the view need, with real mouse events. Gives the canvas a
    // fixed size, so it is only for them.
    const useView = () => {
        const { viewPort, gl } = player;
        const canvas = document.getElementById("canvas") as HTMLCanvasElement;
        // Not as large as the page leaves room for: with an odd height, the middle is
        // between two pixels, and the browser rounds the position of the mouse.
        Object.assign(canvas.style, { flex: "none", width: "600px", height: "400px" });
        const box = canvas.getBoundingClientRect();
        const middleX = box.left + box.width / 2, middleY = box.top + box.height / 2;
        // x and y from the middle of the canvas
        const mouse = (type: string, x: number, y: number, options: MouseEventInit = {}) => canvas.dispatchEvent(
            new MouseEvent(type, { clientX: middleX + x, clientY: middleY + y, bubbles: true, ...options }));
        const drag = (x: number, y: number, options?: MouseEventInit) => {
            mouse("mousedown", 0, 0, options);
            mouse("mousemove", x, y, options);
            mouse("mouseup", x, y);
            mouse("click", x, y);
        };
        const side = Math.min(canvas.clientWidth, canvas.clientHeight);
        // the drawn pixels of the world, without what is around it
        const picture = () => {
            player.render();
            const pixels = new Uint8Array(4 * side * side);
            gl.readPixels((canvas.width - side) / 2, (canvas.height - side) / 2, side, side,
                gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            return pixels;
        };
        const isSamePicture = (a: Uint8Array, b: Uint8Array) => a.every((value, i) => value == b[i]);
        const isClose = (a: number, b: number) => Math.abs(a - b) < 1e-6;
        return { viewPort, gl, canvas, middleX, middleY, side, mouse, drag, picture, isSamePicture, isClose };
    };
    return {
        player, element, click, choose, check, tickTo, isAlive, packAlive, idsOf, applyStrokes, labelOf, colorOf,
        cells, useView,
    };
}
