import type { ColorMode } from "../coloring";
import type { Playback } from "../playback";
import type { ThingText } from "../pursuit";
import { Rule } from "../world/rule";
import type { World } from "../world/world";
import { findButton, findElement, findInput, findSlider } from "./elements";
import { createLegend } from "./legend";
import type { WorldConfig } from "./link";
import { type SettingName, type Settings, toFlag } from "./settings";

const SPEEDS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000]; // ticks per second
const MIN_WORLD_SIZE = 16;
const MAX_FLUENT_SIZE = 1024; // larger ones are too slow for 50 ticks per second, except with "Ancestry"
const MAX_REMEMBERED_SIZE = 4096; // larger ones might freeze the page at every visit

// what the user wants
interface Actions {
    pressCanvas(clientX: number, clientY: number): void;
    clickCanvas(clientX: number, clientY: number): void;
    togglePause(): void;
    tick(): void;
    goToPreviousMark(): void;
    goToNextMark(): void;
    moveTickSlider(): void;
    holdTickSlider(isHeld: boolean): void;
    reset(): void;
    zoomIn(): void;
    zoomOut(): void;
    resetView(): void;
    toggleDonut(): void;
    changeSpeed(): void;
    changeFade(): void;
    changeBuffering(): void;
    changeColors(): void;
    chooseFamous(name: string): void;
    mutate(): void;
    invert(): void;
    random(): void;
    labelPatterns(): void;
    saveWorld(): void;
    keepSize(size: string): void;
    keepSetting(name: SettingName, value: string): void;
    resetEverything(): void;
}

// The elements of the page. Only here they are read, and shown what is new.
export class Controls {
    readonly canvas = findElement("canvas", HTMLCanvasElement);

    private readonly outTPS = findElement("outTPS", HTMLOutputElement);
    private readonly outFPS = findElement("outFPS", HTMLOutputElement);
    private readonly thing = findElement("thing", HTMLDivElement);
    private readonly outDoing = findElement("outDoing", HTMLOutputElement);
    private readonly outCells = findElement("outCells", HTMLOutputElement);
    private readonly outAge = findElement("outAge", HTMLOutputElement);
    private readonly outEvent = findElement("outEvent", HTMLOutputElement);
    private readonly legend = findElement("legend", HTMLDivElement);
    private readonly ruleRow = findElement("ruleRow", HTMLDivElement);
    private readonly outTicksPerSec = findElement("outTicksPerSec", HTMLOutputElement);
    private readonly outTick = findElement("outTick", HTMLOutputElement);
    private readonly outCycle = findElement("outCycle", HTMLOutputElement);

    private readonly edtRule = findInput("edtRule");
    private readonly cbxFamous = findElement("cbxFamous", HTMLSelectElement);
    private readonly cbxSize = findElement("cbxSize", HTMLSelectElement);
    private readonly cbxInitial = findElement("cbxInitial", HTMLSelectElement);
    private readonly cbxColors = findElement("cbxColors", HTMLSelectElement);
    private readonly btnRandom: HTMLButtonElement;
    private hasToTurnAgain = false; // the dice
    private readonly cbxFade: HTMLInputElement;
    private readonly cbxBuffering: HTMLInputElement;
    private readonly cbxLegend: HTMLInputElement;
    private readonly rngTick: HTMLInputElement;
    private readonly rngSpeed: HTMLInputElement;

    private readonly btnDonut: HTMLButtonElement;
    private readonly btnPause: HTMLButtonElement;
    private readonly btnTick: HTMLButtonElement;
    private readonly btnPreviousMark: HTMLButtonElement;
    private readonly btnNextMark: HTMLButtonElement;
    private readonly btnLabel: HTMLButtonElement;
    private readonly btnRule: HTMLButtonElement;

    constructor(actions: Actions) {
        this.canvas.addEventListener("mousedown", e => actions.pressCanvas(e.clientX, e.clientY));
        this.canvas.addEventListener("click", e => actions.clickCanvas(e.clientX, e.clientY));
        this.canvas.addEventListener("dblclick", actions.togglePause);

        this.btnPause = findButton("btnPause", actions.togglePause);
        this.btnTick = findButton("btnTick", actions.tick);
        this.btnPreviousMark = findButton("btnPreviousMark", actions.goToPreviousMark);
        this.btnNextMark = findButton("btnNextMark", actions.goToNextMark);
        findButton("btnResetWorld", actions.reset);
        findButton("btnResetEverything", actions.resetEverything);
        findButton("btnZoomIn", actions.zoomIn);
        findButton("btnZoomOut", actions.zoomOut);
        findButton("btnResetView", actions.resetView);
        this.btnDonut = findButton("btnDonut", actions.toggleDonut);
        findButton("btnSaveWorld", actions.saveWorld);
        findButton("btnMutate", actions.mutate);
        findButton("btnInvert", actions.invert);
        this.btnRandom = findButton("btnRandom", actions.random);
        this.btnRandom.addEventListener("animationiteration", () => this.endTurn());
        this.btnLabel = findButton("btnLabel", actions.labelPatterns);
        this.btnRule = findButton("btnRule", () => {
            this.showRuleRow(!this.isRuleOpen);
            actions.keepSetting("showrule", toFlag(this.isRuleOpen));
        });

        this.rngTick = findSlider("rngTick", actions.moveTickSlider);
        this.rngTick.addEventListener("pointerdown", () => actions.holdTickSlider(true));
        // not only on the slider: the mouse may be anywhere when it lets go
        for (const end of ["pointerup", "pointercancel", "blur"]) {
            window.addEventListener(end, () => actions.holdTickSlider(false));
        }
        this.rngSpeed = findSlider("rngSpeed", actions.changeSpeed);
        this.cbxFade = findInput("cbxFade", actions.changeFade);
        this.cbxBuffering = findInput("cbxBuffering", actions.changeBuffering);
        this.cbxLegend = findInput("cbxLegend", () => this.showLegend());
        this.cbxColors.addEventListener("change", actions.changeColors);
        this.cbxColors.addEventListener("change", () => this.showLegend());
        this.cbxFamous.addEventListener("change", () => {
            if (this.cbxFamous.value) { // not the title of the list
                actions.chooseFamous(this.cbxFamous.value);
            }
        });
        // at once and not when the tab closes: the next one may already be open
        this.rngSpeed.addEventListener("input", () => actions.keepSetting("speed", String(this.ticksPerSec)));
        this.cbxFade.addEventListener("input", () => actions.keepSetting("fade", toFlag(this.isFading)));
        this.cbxBuffering.addEventListener("input", () => actions.keepSetting("buffering", toFlag(this.isBuffering)));
        this.cbxLegend.addEventListener("input", () => actions.keepSetting("legend", toFlag(this.cbxLegend.checked)));
        this.cbxColors.addEventListener("input", () => actions.keepSetting("colors", this.colorMode));
        this.cbxSize.addEventListener("input", () => {
            if (this.worldSize <= MAX_REMEMBERED_SIZE) {
                actions.keepSize(this.cbxSize.value);
            }
        });

        window.addEventListener("keydown", e => handleKey(e, actions));
    }

    // --- What the user has entered ---

    // The rule, or null after telling the user what is wrong with it.
    readRule(): Rule | null {
        let rule: Rule | null = null;
        let problem = "";
        try {
            rule = Rule.decode(this.edtRule.value.trim());
        } catch (e) {
            problem = e instanceof Error ? e.message : String(e);
        }
        if (problem) {
            this.showRuleRow(true); // otherwise nobody would see it
        }
        this.edtRule.setCustomValidity(problem);
        this.edtRule.reportValidity();
        return rule;
    }

    get config(): WorldConfig {
        return {
            size: this.cbxSize.value,
            rule: this.edtRule.value.trim(),
            initial: this.cbxInitial.value,
        };
    }

    get worldSize(): number {
        return Number(this.cbxSize.value);
    }

    get chosenTick(): number {
        return Number(this.rngTick.value);
    }

    get ticksPerSec(): number {
        return SPEEDS[Number(this.rngSpeed.value)];
    }

    get isFading(): boolean {
        return this.cbxFade.checked;
    }

    get isBuffering(): boolean {
        return this.cbxBuffering.checked;
    }

    get colorMode(): ColorMode {
        const { value } = this.cbxColors;
        return value == "ancestry" || value == "things" || value == "kinds" ? value : "story";
    }

    // --- What the program enters ---

    // what can be chosen; famous: group -> worlds by name
    offerChoices(maxSize: number, famous: Record<string, Record<string, WorldConfig>>): void {
        for (let choice = MIN_WORLD_SIZE; choice <= maxSize; choice <<= 1) {
            const label = (choice > MAX_FLUENT_SIZE ? "⚠️" : "") + choice;
            this.cbxSize.add(new Option(label, String(choice)));
        }
        for (const [title, worlds] of Object.entries(famous)) {
            const group = document.createElement("optgroup");
            group.label = title;
            group.append(...Object.keys(worlds).map(name => new Option(name)));
            this.cbxFamous.add(group);
        }
    }

    enterSettings({ speed, fade, colors, legend, showrule, buffering }: Settings): void {
        // a link may say something in between
        const reachable = SPEEDS.filter(choice => choice <= Number(speed));
        this.rngSpeed.value = String(Math.max(0, reachable.length - 1));
        this.cbxFade.checked = fade == "1";
        this.cbxBuffering.checked = buffering == "1";
        this.cbxColors.value = colors;
        this.cbxLegend.checked = legend == "1";
        this.showLegend();
        this.showRuleRow(showrule == "1");
    }

    enterConfig({ size, rule, initial }: WorldConfig): void {
        const maxSize = Number(this.cbxSize.options[this.cbxSize.length - 1].value);
        this.cbxSize.value = String(Math.min(Number(size), maxSize));
        this.cbxInitial.value = initial;
        this.enterRule(rule);
    }

    enterRule(rule: string): void {
        this.edtRule.value = rule;
    }

    // While the dice looks for a world. It always turns to the end, also if there was
    // one at once: otherwise it would seem to be broken. But then it is quick.
    showRolling(isRolling: boolean, isQuick = false): void {
        const { classList } = this.btnRandom;
        this.btnRandom.ariaBusy = String(isRolling);
        if (!isRolling) {
            return;
        }
        if (classList.contains("rolling")) {
            this.hasToTurnAgain = true; // this turn may be almost over
        } else {
            classList.toggle("quick", isQuick);
            classList.add("rolling");
        }
    }

    private endTurn(): void {
        const { classList, ariaBusy } = this.btnRandom;
        const isBusy = ariaBusy == "true";
        if (!isBusy && !this.hasToTurnAgain) {
            classList.remove("rolling");
        } else if (isBusy && classList.contains("quick")) { // this time it takes longer
            classList.remove("rolling", "quick");
            void this.btnRandom.offsetWidth; // or the browser would not notice, and jump
            classList.add("rolling");
        }
        this.hasToTurnAgain = false;
    }

    // from big bang to inv bang and back, a random start stays
    invertInitial(): void {
        if (this.cbxInitial.selectedIndex == 0) {
            this.cbxInitial.selectedIndex = 1;
        } else if (this.cbxInitial.selectedIndex == 1) {
            this.cbxInitial.selectedIndex = 0;
        }
    }

    // --- What the user sees ---

    // which buttons can be used, and where the sliders are
    showState({ paused, world }: Playback): void {
        const { storyTick: tick, history } = world;
        this.outTicksPerSec.value = this.ticksPerSec + " tick/s";
        this.btnLabel.hidden = this.colorMode != "ancestry";
        this.btnPause.className = paused ? "button icon-play" : "button icon-pause";
        this.btnTick.disabled = !paused;
        this.btnPreviousMark.disabled = history.empty() || (history.first >= tick);
        this.btnNextMark.disabled = history.empty() || (history.last <= tick);
        this.rngTick.disabled = history.count < 2;
        this.showStory(world);
    }

    // From the big bang to where everything has happened. If nobody knows when that is, to
    // where the lookahead will give up. Without one, to where we have been: then the
    // slider is on the right, unless we go back.
    private showStory({ storyTick, reached, storyEnd, loopStart, lookahead }: World): void {
        const isKnown = storyEnd != null && loopStart != null;
        const isBuffering = lookahead?.isRunning ?? false;
        const end = storyEnd ?? Math.max(1, reached, isBuffering ? lookahead!.limit : 0);
        this.rngTick.max = String(end);
        this.rngTick.value = String(isKnown || isBuffering || reached > 0 ? storyTick : end);
        const isStory = isKnown || lookahead != null;
        this.rngTick.classList.toggle("story", isStory);
        this.rngTick.title = isKnown ? `Tick, the world repeats itself from ${loopStart} to ${end}` : "Tick";
        if (isStory) {
            // for main.css, from 0 to 1; an unknown loop is beyond the end
            const shares = { "--now": Math.min(storyTick, end), "--reached": reached, "--loop": loopStart ?? 2 * end };
            for (const [name, tick] of Object.entries(shares)) {
                this.rngTick.style.setProperty(name, String(tick / end));
            }
        }
    }

    // the button shows where it leads to, not what is there now
    showView(isDonut: boolean): void {
        this.btnDonut.textContent = isDonut ? "⬛" : "🍩";
        this.btnDonut.title = isDonut ? "Show the world as a square" : "Show the world as a donut";
    }

    // the name in the hall of fame, if this world is in there
    showFamous(name: string | undefined): void {
        this.cbxFamous.value = name ?? "";
    }

    showTick({ storyTick, cycle }: World): void {
        this.outTick.value = String(storyTick);
        this.outCycle.value = cycle ? `repeats every ${cycle.period} ticks since tick ${cycle.start}` : "";
    }

    // what we know about the thing we follow, null if there is none
    showThing(text: ThingText | null): void {
        this.thing.hidden = !text;
        if (text) {
            this.thing.classList.toggle("gone", !text.isAlive);
            this.outDoing.value = text.doing;
            this.outCells.value = text.cells;
            this.outAge.value = text.age;
            this.outEvent.value = text.event;
        }
    }

    // per second
    showRates(ticks: number, frames: number, isTooSlow: boolean): void {
        this.outTPS.value = "TPS " + ticks;
        this.outTPS.classList.toggle("bad", isTooSlow);
        this.outFPS.value = "FPS " + frames;
    }

    private showLegend(): void {
        this.legend.hidden = !this.cbxLegend.checked;
        this.legend.replaceChildren(...createLegend(this.colorMode));
    }

    private get isRuleOpen(): boolean {
        return !this.ruleRow.hidden;
    }

    private showRuleRow(isOpen: boolean): void {
        this.ruleRow.hidden = !isOpen;
        this.btnRule.setAttribute("aria-pressed", String(isOpen));
    }
}

function handleKey(e: KeyboardEvent, actions: Actions): void {
    if (e.code != "Space") {
        return;
    }
    if (e.ctrlKey) {
        actions.tick();
    } else {
        actions.togglePause();
    }
    e.preventDefault();
    // is an input element focused?
    if (e.target instanceof HTMLInputElement) {
        // yes -> emit a warning, as we might "steal" its input,
        // which may not be what we want in all cases
        console.debug("global keydown handled while input element was active");
    }
}
