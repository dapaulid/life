// Rolls rules until a world is worth a look. Only about one in 250 is, so several threads
// search at the same time. The others go on until each has found one, too: while
// somebody watches a world, the next ones get ready.

// Bundled before the player, see pls.yml. As text, because a page that was opened from
// disk must not load a worker from a file.
import workerSource from "../../../build/dice-worker.txt";
import type { Roll } from "./dice-worker";

const MAX_WORKERS = 4;
const FREE_CORES = 2; // for the player and everything else

export class Dice {
    private readonly ready: Roll[] = [];
    private readonly idle: Worker[] = [];
    private hasWorkers = false; // only once somebody rolls
    private take: ((roll: Roll) => void) | null = null; // who waits for a roll

    get isRolling(): boolean {
        return this.take != null;
    }

    // whether the next roll comes at once
    get isReady(): boolean {
        return this.ready.length > 0;
    }

    // Not while it is rolling.
    roll(): Promise<Roll> {
        if (!this.hasWorkers) {
            this.hasWorkers = true;
            this.startWorkers();
        }
        const roll = this.ready.shift();
        const result = roll ? Promise.resolve(roll) : new Promise<Roll>(resolve => this.take = resolve);
        // somebody who waits gets all threads
        const missing = roll ? this.idle.length - this.ready.length : this.idle.length;
        for (const worker of this.idle.splice(0, Math.max(0, missing))) {
            worker.postMessage(null);
        }
        return result;
    }

    // for the next time, because nobody wants it any more
    putBack(roll: Roll): void {
        this.ready.unshift(roll);
    }

    private startWorkers(): void {
        const address = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
        const count = Math.min(MAX_WORKERS, Math.max(1, navigator.hardwareConcurrency - FREE_CORES));
        for (let i = 0; i < count; i++) {
            const worker = new Worker(address);
            worker.addEventListener("message", ({ data }: MessageEvent<Roll>) => {
                this.idle.push(worker);
                this.accept(data);
            });
            worker.addEventListener("error", ({ message }) => {
                throw Error(`The dice is broken: ${message}`); // shown on the page
            });
            this.idle.push(worker);
        }
    }

    private accept(roll: Roll): void {
        if (this.take) {
            const take = this.take;
            this.take = null;
            take(roll);
        } else {
            this.ready.push(roll);
        }
    }
}
