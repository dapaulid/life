// The button to show Claude something, only with `pls serve`. Over the picture and not
// among the others, so that these stay where visitors have them.

import { isLogging } from "./log";
import { findElement } from "./elements";

const NOTE_MS = 4000;
const SPACE_COLOR = "#37306a"; // about as in main.css

// onLook: returns what to tell the user
export function offerLook(onLook: () => Promise<string>): void {
    if (!isLogging) {
        return;
    }
    const panel = document.createElement("div");
    panel.id = "look";
    const note = document.createElement("output");
    note.className = "panel";
    note.hidden = true;
    const button = document.createElement("button");
    button.className = "button";
    button.textContent = "🙋";
    button.title = "Look at this! Pauses, and saves a picture with all that is needed to find it again";
    panel.append(note, button);
    findElement("canvas", HTMLCanvasElement).after(panel);

    let hiding: ReturnType<typeof setTimeout> | undefined;
    button.addEventListener("click", async () => {
        button.disabled = true;
        note.value = await onLook();
        note.hidden = false;
        button.disabled = false;
        clearTimeout(hiding);
        hiding = setTimeout(() => note.hidden = true, NOTE_MS);
    });
}

// Space shines through the canvas. Without it, a white donut would be lost.
export function takePicture(canvas: HTMLCanvasElement): Promise<Blob | null> {
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d")!;
    context.fillStyle = SPACE_COLOR;
    context.fillRect(0, 0, copy.width, copy.height);
    context.drawImage(canvas, 0, 0);
    return new Promise(resolve => copy.toBlob(resolve));
}
