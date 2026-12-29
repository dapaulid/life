// What the browser remembers from visit to visit.

export interface Settings {
    speed?: string; // position of the slider
    fade?: boolean;
    colors?: string;
}

const DEFAULT_SETTINGS = {
    fade: true,
    speed: 5,
    colors: "ancestry",
};

export function loadSettings(): Settings {
    const saved = (JSON.parse(localStorage.getItem(getStorageKey()) ?? "null") ?? {}) as Settings;
    return { ...saved, colors: saved.colors || DEFAULT_SETTINGS.colors };
}

export function saveSettings(settings: Settings): void {
    localStorage.setItem(getStorageKey(), JSON.stringify(settings));
}

function getStorageKey(): string {
    return window.location.pathname + '/settings/';
}
