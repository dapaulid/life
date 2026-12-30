import { type LeftOut, experiment } from "../coloring";
import { stopwatch, type Task } from "../stopwatch";
import { findElement } from "./elements";
import { log } from "./log";

// A table over the picture, only with measure=SECONDS in the address: every so many
// seconds a line that tells how long everything took. For phones, which have no tools
// to look inside.

const COLUMNS: Task[] = ["tick", "alive", "follow", "paint", "read", "draw"];
const HEADER = ["sec", "TPS", "FPS", ...COLUMNS, "busy"];
const FIRST_LINES = 2; // stay, to compare with
const LAST_LINES = 14;
const COLUMN_WIDTH = 6; // characters, more if the title needs it; all together have to fit on a phone
// Without them we see which one is to blame: the GPU works later than it is asked to,
// so the time shows up in whatever has to wait for it.
const CHOICES: Record<LeftOut, string> = {
    nothing: "measure everything",
    painting: "without paint",
    following: "without follow and paint",
};

// onChoice: something is left out now, or not any more
export function showMeasurements(intervalSeconds: number, onChoice: () => void): void {
    const panel = document.createElement("div");
    panel.id = "measurements";
    const choice = document.createElement("select");
    choice.append(...Object.entries(CHOICES).map(([value, text]) => new Option(text, value)));
    const table = document.createElement("pre");
    panel.append(choice, table);
    findElement("canvas", HTMLCanvasElement).after(panel);

    let lines: string[] = [];
    const start = performance.now();
    let last = start;
    const show = () => {
        table.textContent = [line(HEADER), ...lines].join("\n");
    };
    choice.addEventListener("change", () => {
        experiment.leftOut = choice.value as LeftOut;
        lines.push(CHOICES[experiment.leftOut] + ":");
        log("measure", CHOICES[experiment.leftOut]);
        show();
        onChoice();
        stopwatch.takeLaps(); // starting again is not what we measure
        last = performance.now();
    });
    stopwatch.isOn = true;
    show();
    setInterval(() => {
        const now = performance.now();
        const cells = measure(now - start, now - last);
        lines.push(line(cells));
        log("measure", Object.fromEntries(HEADER.map((title, i) => [title, cells[i]])));
        last = now;
        if (lines.length > FIRST_LINES + LAST_LINES) {
            lines = [...lines.slice(0, FIRST_LINES), ...lines.slice(-LAST_LINES)];
        }
        show();
    }, intervalSeconds * 1000);
}

// Milliseconds each time, on average. Busy: the share of the time in which our code runs or waits.
function measure(sinceStart: number, elapsed: number): string[] {
    const lapOf = stopwatch.takeLaps();
    const perSecond = (task: Task) => (lapOf(task).count / elapsed * 1000).toFixed(0);
    const busy = (lapOf("step").ms + lapOf("draw").ms) / elapsed;
    return [
        (sinceStart / 1000).toFixed(0), perSecond("tick"), perSecond("draw"),
        ...COLUMNS.map(task => {
            const { count, ms } = lapOf(task);
            return count > 0 ? (ms / count).toFixed(1) : "-";
        }),
        `${(busy * 100).toFixed(0)}%`,
    ];
}

function line(cells: string[]): string {
    return cells.map((cell, i) => cell.padStart(Math.max(COLUMN_WIDTH, HEADER[i].length + 1))).join("");
}
