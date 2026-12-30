// The address of the page: which world to show, which moment of it, and how.

import { DEFAULT_LOOK, isSetting, type Settings } from "./settings";

// as in the address and in saved worlds, so all of it is text
export interface WorldConfig {
    size: string;
    rule: string;
    initial: string;
}

export interface LinkParams extends WorldConfig, Partial<Settings> {
    name?: string;
    tab?: string;
    measure?: string; // seconds, see measurements.ts
    tick?: string;
    x?: string;
    y?: string;
    width?: string;
    height?: string;
}

interface Area { // in cells, (0, 0) is the big bang
    left: number;
    bottom: number;
    width: number;
    height: number;
}

interface Moment {
    tick: number;
    area: Area | null;
}

// what the address says, or would say if it were not left empty
const current = readSearchParams();
let isEmpty = current.size == 0;
let emptyMeans: Record<string, string> = {};

// defaults: for what is missing in a link; first: if it says nothing about the world
export function readLink(defaults: WorldConfig, first: WorldConfig): LinkParams {
    const { size, rule, initial } = first;
    emptyMeans = { size, rule, initial, ...DEFAULT_LOOK };
    const params = Object.fromEntries(current);
    const isAboutWorld = Object.keys(params).some(name => name != "measure" && !isSetting(name));
    return { ...(isAboutWorld ? defaults : first), ...params };
}

// Changes only these parameters, those without a value are removed. An empty address
// stays empty as long as it leads to the same, so that it can become a bookmark.
export function updateLink(params: Record<string, string | null | undefined>): void {
    for (const [key, value] of Object.entries(params)) {
        if (value) {
            current.set(key, value);
        } else {
            current.delete(key);
        }
    }
    isEmpty &&= [...current].every(([key, value]) => emptyMeans[key] == value);
    if (!isEmpty) {
        window.history.replaceState(null, '', location.pathname + '?' + current.toString());
    }
}

// the tick and the area of a link, null if it leads to the beginning
export function readMoment(params: LinkParams): Moment | null {
    const tick = Math.floor(Number(params.tick));
    if (!(Number(params.tick) > 0)) {
        return null;
    }
    const [x, y, width, height] = [params.x, params.y, params.width, params.height].map(Number);
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
        return { tick, area: null };
    }
    // as in src/bigbang/area.py
    const left = x - Math.floor(width / 2);
    const bottom = y - Math.floor(height / 2);
    return { tick, area: { left, bottom, width, height } };
}

// Like the target of a link in HTML: links with the same 'tab' share one tab.
// Browsers only allow this for tabs that have not been anywhere else before.
export function closeOlderTabs(name: string): void {
    const channel = new BroadcastChannel("tab " + name);
    channel.onmessage = () => window.close();
    channel.postMessage("opened");
}

// VS Code encodes the '=' and '&' of links that it opens. Then all parameters
// arrive as the name of a single one, and have to be taken apart again.
// The parameters may also stand behind a '#': in links of a Markdown file,
// VS Code drops everything between '?' and '#'.
function readSearchParams(): URLSearchParams {
    const searchParams = new URLSearchParams(location.search);
    new URLSearchParams(location.hash.slice(1)).forEach((value, key) => searchParams.set(key, value));
    for (const name of [...searchParams.keys()]) {
        if (name.includes("=")) {
            searchParams.delete(name);
            new URLSearchParams(name).forEach((value, key) => searchParams.set(key, value));
        }
    }
    return searchParams;
}
