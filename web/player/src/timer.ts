// Later than this, a timer does not try to catch up any more. Browsers slow
// down tabs in the background, and the world would run in fast motion afterwards.
const MAX_LAG_MS = 250;

export class Timer {
    interval = 0; // ms
    private readonly handler: () => void;
    private readonly tickCallback = () => this.tick();
    private handle: ReturnType<typeof setTimeout> | null = null;
    private ticks = 0;
    private startTime = 0;

    constructor(handler: () => void, interval = 0) {
        this.handler = handler;
        this.interval = interval;
    }

    start(): void {
        if (!this.active) {
            this.ticks = 0;
            this.startTime = performance.now();
            this.handle = setTimeout(this.tickCallback, this.interval);
        }
    }

    stop(): void {
        if (this.handle != null) {
            clearTimeout(this.handle);
            this.handle = null;
        }
    }

    setInterval(interval: number): void {
        this.interval = interval;
        if (this.active) {
            this.stop();
            this.start();
        }
    }

    tick(): void {
        this.ticks++;
        this.handler();
        const nextTickTime = (this.ticks + 1) * this.interval;
        const elapsed = performance.now() - this.startTime;
        let timeout = nextTickTime - elapsed;
        if (timeout < 0) {
            // we exceeded the cycle time!
            // that's the best we can do for trying to keep up
            if (-timeout > MAX_LAG_MS) {
                this.ticks = 0;
                this.startTime = performance.now();
            }
            timeout = 0;
        }
        // schedule next tick only if not stopped in the meantime
        if (this.active) {
            this.handle = setTimeout(this.tickCallback, timeout);
        }
    }

    get active(): boolean {
        return this.handle != null;
    }
}
