// Tells the server of `pls serve` what happens here, so that Claude can see what Dani sees.
// Elsewhere, on the public page and from disk, nothing is ever sent.
//
// For debugging, log("anything", { a: 1 }) works everywhere, and so does console.log(),
// which also appears on the page. Not for every tick: what the cells do can be calculated.

type Value = string | number | boolean | null | undefined;
type Event = [time: number, // of the server, in ms
    tick: number, what: string, details: string];

const MAX_DETAILS_LENGTH = 2000;
const MAX_EVENTS = 50; // in one message
const MAX_WAITING = 1000; // events, if the server does not answer
const RETRY_MS = 2000;
// Such a message still arrives when the page is left. The browser allows this up to 64 KB.
const MAX_KEEPALIVE_LENGTH = 15_000;

const logSwitch = document.querySelector<HTMLMetaElement>('meta[name="log"]');
const address = logSwitch?.content;
export const isLogging = address != undefined;

// How far the clock of the server is ahead of ours. The page tells when it was sent. Not
// performance.now() for the events, which may stand still while a phone sleeps.
const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
const clockLead = Number(logSwitch?.dataset.time) - (performance.timeOrigin + (navigation?.responseStart ?? 0));

const waiting: Event[] = [];
let lostCount = 0;
let isSending = false;
let getTick = () => 0;

// The columns are the same for all events, the details differ: text, or name=value
export function log(what: string, details: string | Record<string, Value> = "", tick = getTick()): void {
    if (!isLogging) {
        return;
    }
    if (waiting.length >= MAX_WAITING) {
        lostCount++;
        return;
    }
    const text = typeof details == "string" ? details : format(details);
    waiting.push([getTime(), tick, what, text.slice(0, MAX_DETAILS_LENGTH)]);
    void send();
}

// Returns the name of its file, beside the log. Null if the server did not take it.
export async function sendPicture(kind: string, picture: Blob): Promise<string | null> {
    try {
        const response = await fetch(`picture/${kind}`, {
            method: "POST", headers: { "Content-Type": "image/png" }, body: picture,
        });
        return response.ok ? await response.text() : null;
    } catch {
        return null; // as in post()
    }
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

function getTime(): number {
    return Date.now() + clockLead;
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
                waiting.push([getTime(), getTick(), "lost", `${lostCount} events, the server did not answer`]);
                lostCount = 0;
            }
        } else {
            await new Promise(resolve => setTimeout(resolve, RETRY_MS));
        }
    }
    isSending = false;
}

async function post(address: string, events: Event[]): Promise<boolean> {
    const body = JSON.stringify(events);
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
