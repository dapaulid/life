// Elements of the page with their events, timers, and what the browser remembers.

type Listener<E extends Event = Event> = (event: E) => void;

// Later than this, a timer does not try to catch up any more. Browsers slow
// down tabs in the background, and the world would run in fast motion afterwards.
const MAX_LAG_MS = 250;

// the element with this id, which must be of this type
export function findElement<E extends HTMLElement>(id: string, type: new () => E): E {
    const element = document.getElementById(id);
    if (!element) {
        throw Error("DOM element with id '" + id + "' does not exist");
    }
    if (!(element instanceof type)) {
        throw Error("DOM element with id '" + id + "' is no " + type.name);
    }
    return element;
}

export function findButton(id: string, onClick: Listener<MouseEvent>): HTMLButtonElement {
    const button = findElement(id, HTMLButtonElement);
    button.addEventListener("click", onClick);
    return button;
}

export function findInput(id: string, onInput?: Listener): HTMLInputElement {
    const input = findElement(id, HTMLInputElement);
    if (onInput) {
        input.addEventListener("input", onInput);
    }
    return input;
}

// a slider that also follows the mouse wheel
export function findSlider(id: string, onInput: Listener): HTMLInputElement {
    const slider = findInput(id, onInput);
    slider.addEventListener("wheel", e => {
        if (e.deltaY == 0) {
            return;
        }
        slider.value = String(Number(slider.value) + (e.deltaY < 0 ? 1 : -1));
        slider.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
    }, { passive: true });
    return slider;
}

// Whatever was saved, null if nothing. The caller has to know what it is.
export function loadSettings(): unknown {
    return JSON.parse(localStorage.getItem(getStorageKey()) ?? "null");
}

export function saveSettings(settings: object): void {
    localStorage.setItem(getStorageKey(), JSON.stringify(settings));
}

function getStorageKey(): string {
    return window.location.pathname + '/settings/';
}

export class Timer {
    interval = 0; // ms
    private readonly handler: () => void;
    private readonly tickCallback = () => this.tick();
    private handle: number | null = null;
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
