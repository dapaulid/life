// How the user looks at the worlds. What the link says counts. What it leaves out
// is as the user chose it before, which the browser remembers, or else the default.

import type { LinkParams } from "./link";

// as in the address, so all of it is text
export interface Settings {
    size: string; // of all worlds, so that they can be compared
    view: string; // "donut" or "square"
    colors: string;
    fade: string; // "1" or "0", as for the others that are on or off
    speed: string; // ticks per second
    legend: string;
    showrule: string; // whether its row is open
    buffering: string; // whether to calculate ahead
}

export type SettingName = keyof Settings;

// Always in the address, so that a link shows everybody the same.
type Look = Pick<Settings, "size" | "view" | "colors" | "fade" | "speed">;
export const DEFAULT_LOOK: Look = { size: "512", view: "donut", colors: "kinds", fade: "1", speed: "50" };

const isPhone = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
// Depend on the device, so they are only in the address if somebody has chosen them.
const DEFAULT_PANELS = {
    legend: toFlag(!matchMedia("(max-width: 760px)").matches), // as in main.css; it would hide too much there
    showrule: "0",
    buffering: toFlag(!isPhone), // needs a lot of power
};

// anybody can write an address
const isFlag = (text: string) => text == "0" || text == "1";
const IS_VALID: Record<SettingName, (text: string) => boolean> = {
    size: text => Number(text) > 0,
    view: text => ["donut", "square"].includes(text),
    colors: text => ["things", "kinds", "story", "ancestry"].includes(text),
    fade: isFlag,
    speed: text => Number(text) > 0,
    legend: isFlag,
    showrule: isFlag,
    buffering: isFlag,
};

export function toFlag(isOn: boolean): string {
    return isOn ? "1" : "0";
}

// what belongs into the address
export function chooseSettings(link: LinkParams): Look & Partial<Settings> {
    // an area cannot be shown on the donut
    const forArea = link.width ? { view: "square" } : {};
    return { ...DEFAULT_LOOK, ...onlyValid(loadSettings()), ...forArea, ...onlyValid(link) };
}

export function withDefaultPanels(chosen: Look & Partial<Settings>): Settings {
    return { ...DEFAULT_PANELS, ...chosen };
}

// Only what the user has changed, not what came with a link of somebody else.
export function rememberSetting(name: SettingName, value: string): void {
    localStorage.setItem(getStorageKey(), JSON.stringify({ ...loadSettings(), [name]: value }));
}

export function forgetSettings(): void {
    localStorage.removeItem(getStorageKey());
}

export function isSetting(name: string): boolean {
    return name in IS_VALID;
}

function loadSettings(): Partial<Settings> {
    return (JSON.parse(localStorage.getItem(getStorageKey()) ?? "null") ?? {}) as Partial<Settings>;
}

function onlyValid(settings: Partial<Settings>): Partial<Settings> {
    return Object.fromEntries(Object.entries(settings).filter(([name, value]) =>
        isSetting(name) && IS_VALID[name as SettingName](value as string)));
}

function getStorageKey(): string {
    return window.location.pathname + '/view/';
}
