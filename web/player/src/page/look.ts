// The button to show Claude something, only with `pls serve`. Over the picture and not
// among the others, so that these stay where visitors have them.

import { isLogging } from "./log";
import { findElement } from "./elements";

const NOTE_MS = 4000;
const SPACE_COLOR = "#37306a"; // about as in main.css

// onLook: returns the name of the saved picture, null if there is none
export function offerLook(onLook: () => Promise<string | null>): void {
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
        note.value = await describe(await onLook());
        note.hidden = false;
        button.disabled = false;
        clearTimeout(hiding);
        hiding = setTimeout(() => note.hidden = true, NOTE_MS);
    });
}

// Also copies what the user would otherwise type into the chat.
async function describe(picture: string | null): Promise<string> {
    if (!picture) {
        return "Noted, but without a picture";
    }
    const reference = `(look: ${picture.match(/\d+/)})`;
    return await copy(reference) ? `Copied: ${reference}` : `Noted: ${reference}`;
}

async function copy(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Not allowed, or there is no clipboard at all: browsers only offer it with HTTPS
        // or on localhost, so not on a phone in the WLAN. The note still tells the number.
        return false;
    }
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
