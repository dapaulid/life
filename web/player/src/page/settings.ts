// What the browser remembers from visit to visit.

export interface Settings {
    speed?: string; // position of the slider
    fade?: boolean;
    colors?: string;
    legend?: boolean;
    rule?: boolean; // whether its row is open
}

const DEFAULT_SETTINGS = {
    fade: true,
    speed: "5",
    colors: "kinds",
    legend: !matchMedia("(max-width: 760px)").matches, // as in main.css; it would hide too much there
    rule: false,
};

export function loadSettings(): Settings {
    const saved = (JSON.parse(localStorage.getItem(getStorageKey()) ?? "null") ?? {}) as Settings;
    return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings: Settings): void {
    localStorage.setItem(getStorageKey(), JSON.stringify(settings));
}

function getStorageKey(): string {
    return window.location.pathname + '/settings/';
}
