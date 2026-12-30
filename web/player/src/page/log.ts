// Tells the server of `pls serve` what happens here, so that Claude can see what Dani sees.
// Elsewhere, on the public page and from disk, nothing is ever sent.
//
// For debugging, log("anything", { a: 1 }) works everywhere, and so does console.log(),
// which also appears on the page. Not for every tick: what the cells do can be calculated.

type Value = string | number | boolean | null | undefined;
type Event = [time: number, tick: number, what: string, details: string];

const MAX_DETAILS_LENGTH = 2000;
const MAX_EVENTS = 50; // in one message
const MAX_WAITING = 1000; // events, if the server does not answer
const RETRY_MS = 2000;
// Such a message still arrives when the page is left. The browser allows this up to 64 KB.
const MAX_KEEPALIVE_LENGTH = 15_000;

const address = document.querySelector<HTMLMetaElement>('meta[name="log"]')?.content;
export const isLogging = address != undefined;

const waiting: Event[] = [];
let lostCount = 0;
let isSending = false;
let getTick = () => 0;

// The columns are the same for all events, the details differ: text, or name=value
export function log(what: string, details: string | Record<string, Value> = ""): void {
    if (!isLogging) {
        return;
    }
    if (waiting.length >= MAX_WAITING) {
        lostCount++;
        return;
    }
    const text = typeof details == "string" ? details : format(details);
    waiting.push([performance.now(), getTick(), what, text.slice(0, MAX_DETAILS_LENGTH)]);
    void send();
}

export function setTickSource(source: () => number): void {
    getTick = source;
}

if (isLogging) {
    log("start", {
        window: `${innerWidth}x${innerHeight}`, pixels: devicePixelRatio,
        link: location.search || "none", device: navigator.userAgent,
    });
    // an iPhone became fast again after it had been in the background
    document.addEventListener("visibilitychange", () => log(document.visibilityState));
}

function format(details: Record<string, Value>): string {
    return Object.entries(details)
        .filter(([, value]) => value != null)
        .map(([name, value]) => `${name}=${/\s/.test(String(value)) ? JSON.stringify(value) : value}`)
        .join(" ");
}

// one message after the other, so that the order stays
async function send(): Promise<void> {
    if (isSending || !address) {
        return;
    }
    isSending = true;
    while (waiting.length > 0) {
        const events = waiting.slice(0, MAX_EVENTS);
        if (await post(address, events)) {
            waiting.splice(0, events.length);
            if (lostCount > 0) {
                waiting.push([performance.now(), getTick(), "lost", `${lostCount} events, the server did not answer`]);
                lostCount = 0;
            }
        } else {
            await new Promise(resolve => setTimeout(resolve, RETRY_MS));
        }
    }
    isSending = false;
}

async function post(address: string, events: Event[]): Promise<boolean> {
    const now = performance.now();
    const body = JSON.stringify(events.map(([time, ...others]) => [now - time, ...others]));
    try {
        const response = await fetch(address, {
            method: "POST", headers: { "Content-Type": "application/json" }, body,
            keepalive: body.length < MAX_KEEPALIVE_LENGTH,
        });
        return response.ok;
    } catch {
        return false; // the server has ended or the WLAN is gone; the browser says so in its console
    }
}
