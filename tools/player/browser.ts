// An invisible Chrome or Edge, controlled over the DevTools protocol.

import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.ts";

const PROFILE = path.join(ROOT, "build", "player-profile");
const PROGRAMS = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
];
// On Linux, an invisible Chromium calculates WebGL on the CPU unless told otherwise,
// so slowly that the checks seem to hang.
const GPU_OPTIONS = process.platform == "linux" ? ["--use-angle=gl"] : [];
const POLL_MS = 100;
const PATIENCE_MS = 60000; // the dice once took 17 s in the invisible browser

interface Page {
    id: string;
    type: string;
    url: string;
    webSocketDebuggerUrl: string;
}

// The answer to a command. Every command has another result, and we trust the browser.
interface Message {
    id?: number;
    method?: string;
    result?: any;
    params?: { exceptionDetails: ExceptionDetails };
}

interface ExceptionDetails {
    text: string;
    exception?: { description?: string };
}

interface OpenOptions {
    keepsSettings?: boolean;
    isFirstVisit?: boolean;
}

export async function openBrowser(profile = PROFILE, options: string[] = []): Promise<Browser> {
    const program = PROGRAMS.find(file => fs.existsSync(file));
    if (!program) {
        throw Error(`no Chrome or Edge found in any of:\n${PROGRAMS.join("\n")}`);
    }
    const portFile = path.join(profile, "DevToolsActivePort"); // written by the browser
    fs.rmSync(portFile, { force: true });
    const child = spawn(program, [
        "--headless=new", "--no-first-run", "--remote-debugging-port=0",
        `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
        ...GPU_OPTIONS, ...options, "about:blank",
    ], { stdio: "ignore" });
    try {
        const port = await waitFor(() =>
            fs.existsSync(portFile) && fs.readFileSync(portFile, "utf-8").split("\n")[0]);
        const page = await waitFor(async () => {
            const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json() as Page[];
            return pages.find(page => page.type == "page");
        });
        const browser = new Browser(child, port, await connect(page.webSocketDebuggerUrl));
        await browser.start();
        return browser;
    } catch (error) {
        child.kill();
        throw error;
    }
}

export class Browser {
    readonly exceptions: string[] = []; // of the pages
    private readonly child: ChildProcess;
    private readonly port: string;
    private readonly socket: WebSocket;
    private readonly waiting = new Map<number, (message: Message) => void>(); // for answers
    private lastId = 0;

    constructor(child: ChildProcess, port: string, socket: WebSocket) {
        this.child = child;
        this.port = port;
        this.socket = socket;
        socket.onmessage = event => this.receive(JSON.parse(String(event.data)) as Message);
    }

    async start(): Promise<void> {
        await this.send("Runtime.enable");
        await this.send("Page.enable");
    }

    async close(): Promise<void> {
        const closed = new Promise(resolve => this.child.once("exit", resolve));
        await this.send("Browser.close");
        await closed;
    }

    // As a square with the colors of ancestry, unless it is the first visit or keeps the
    // settings of the check before: the others are slower, and end long steps early.
    // Without buffering, which leaves marks where no check expects them.
    async open(address: string, { keepsSettings = false, isFirstVisit = false }: OpenOptions = {}): Promise<void> {
        if (!keepsSettings) {
            await this.send("Storage.clearDataForOrigin", { origin: "file://", storageTypes: "local_storage" });
        }
        const source = keepsSettings || isFirstVisit ? "" :
            `localStorage.setItem(location.pathname + "/view/", '{"colors":"ancestry","view":"square","buffering":"0"}');` +
            // for --compare: where it was before 2026-12-30
            `localStorage.setItem(location.pathname + "/settings/", '{"colors":"ancestry"}')`;
        const { identifier } = (await this.send("Page.addScriptToEvaluateOnNewDocument", { source })).result;
        await this.send("Page.navigate", { url: address });
        // the browser writes the drive as C:, a terminal may say c:
        const page = address.split(/[?#]/)[0].toLowerCase();
        const isReady = `location.href.toLowerCase().startsWith("${page}") && document.readyState === "complete"`;
        await waitFor(() => this.evaluate<boolean>(isReady), async () => {
            const state = await this.evaluate<string>("location.href + ' ' + document.readyState");
            return `${address} ${state} ${JSON.stringify(await this.ask("list"))}`;
        });
        await this.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }

    async evaluate<Result>(expression: string): Promise<Result> {
        const { result } = await this.send("Runtime.evaluate", { expression, returnByValue: true });
        if (result.exceptionDetails) {
            throw Error(describe(result.exceptionDetails));
        }
        return result.result.value as Result;
    }

    // the size of the page, until resetSize
    async resize(width: number, height: number): Promise<void> {
        await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 0, mobile: false });
    }

    async resetSize(): Promise<void> {
        await this.send("Emulation.clearDeviceMetricsOverride");
    }

    // a real mouse, unlike events made in the page; type: mousePressed, mouseMoved or mouseReleased
    async mouse(type: string, x: number, y: number): Promise<void> {
        await this.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });
    }

    async picture(): Promise<Buffer> {
        return Buffer.from((await this.send("Page.captureScreenshot")).result.data, "base64");
    }

    // ids of the open tabs
    async tabs(): Promise<string[]> {
        return (await this.ask<Page[]>("list")).filter(page => page.type == "page").map(page => page.id);
    }

    async openTab(address: string): Promise<string> {
        const { id } = await this.ask<Page>(`new?${encodeURIComponent(address)}`, { method: "PUT" });
        await waitFor(async () => (await this.ask<Page[]>("list")).some(page =>
            page.id == id && page.url.includes("rule="))); // the player has started
        return id;
    }

    private send(method: string, params = {}): Promise<Message> {
        return new Promise(resolve => {
            this.waiting.set(++this.lastId, resolve);
            this.socket.send(JSON.stringify({ id: this.lastId, method, params }));
        });
    }

    private receive(message: Message): void {
        if (message.id) {
            this.waiting.get(message.id)?.(message);
            this.waiting.delete(message.id);
        } else if (message.method == "Runtime.exceptionThrown" && message.params) {
            this.exceptions.push(describe(message.params.exceptionDetails));
        }
    }

    private async ask<Answer>(path: string, options?: RequestInit): Promise<Answer> {
        return await (await fetch(`http://127.0.0.1:${this.port}/json/${path}`, options)).json() as Answer;
    }
}

// Fails with the condition and what it said last, otherwise nobody can tell what hangs.
export async function waitFor<Result>(condition: () => Result | Promise<Result>,
    look: () => string | Promise<string> = () => ""): Promise<NonNullable<Exclude<Result, false | "">>> {
    const end = Date.now() + PATIENCE_MS;
    while (Date.now() < end) {
        const result = await condition();
        if (result) {
            return result as NonNullable<Exclude<Result, false | "">>;
        }
        await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }
    throw Error(`the browser does not answer: ${condition} ${await look()}`);
}

async function connect(url: string): Promise<WebSocket> {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(Error("no connection to the browser"));
    });
    return socket;
}

function describe({ exception, text }: ExceptionDetails): string {
    return exception?.description ?? text;
}
