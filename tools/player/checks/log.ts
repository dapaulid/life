// The log of `pls serve`: with the real server, from the click to the line in the file.

import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { type Browser, waitFor } from "../browser.ts";
import { inPage, type PageTools } from "../page.ts";
import { PLAYER, ROOT } from "../paths.ts";
import type { RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

const LOGS = path.join(ROOT, "build", "player-logs");
const RETRY_MS = 2000; // as in page/log.ts
const PYTHON = path.join(ROOT, ".venv", process.platform == "win32" ? "Scripts/python.exe" : "bin/python");

interface Line {
    time: string;
    tick: number;
    what: string;
    details: string;
}

export async function checkLog(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    fs.rmSync(LOGS, { recursive: true, force: true });
    const server = spawn(PYTHON, ["-u", "tools/serve.py", "--port", "0", "--logs", LOGS], { cwd: ROOT });
    try {
        const address = await readAddress(server);
        await browser.open(`${address}check/?size=${world.size}&initial=${world.start}&rule=${world.rule}`);
        await inPage(browser, ({ player, click, tickTo }) => {
            click("btnPause");
            tickTo(90);
            const { canvas } = player.gl;
            player.viewPort.showRectangle(0.1, -0.2, 0.5, 0.5 * canvas.height / canvas.width);
        });
        const paused = await waitForLine("paused");
        await inPage(browser, ({ choose }) => {
            choose("cbxColors", "things");
            console.warn("two\nlines", { a: 1 });
            setTimeout(() => { throw Error("on purpose"); });
        });
        await waitForLine("error");
        await inPage(browser, ({ click }: PageTools) => click("btnPause"));
        await waitForLine("run");
        await inPage(browser, ({ click }: PageTools) => click("btnResetEverything"));
        await waitFor(() => readLog().filter(({ what }) => what == "start").length == 2);

        const lines = readLog();
        const has = (what: string, details: string) =>
            lines.some(line => line.what == what && line.details.includes(details));
        report(lines[1].what == "start" && lines[1].details.includes("Chrome") && has("world", world.rule),
            "the log begins with the device and the world");
        const times = lines.map(({ time }) => time);
        const now = new Date().toTimeString().slice(0, 5);
        report(times.join() == [...times].sort().join() && times.at(-1)!.startsWith(now), "in the order in which it happened");
        report(has("setting", "colors=things") && has("reset", "everything"), "it tells what the user does");
        report(has("warn", String.raw`two\nlines`) && has("error", "on purpose"),
            "also what goes to the console, and errors");
        // the middle at 12.8 -25.6, a quarter of the world wide
        report(paused.details.includes("at=13,-26 width=64 "), "it tells which part of a paused world is to be seen");
        report(paused.tick == 90 && calculate(world, paused).includes(checksumOf(paused)),
            "a paused moment is enough for pls view to calculate the same cells");
        expectException(browser, "on purpose");

        await browser.open(`${address}cycle/?size=16&speed=500&rule=${world.rule}`);
        await waitFor(() => readLog("cycle").some(line => line.what == "paused" && /repeats=\d+\+\d+/.test(line.details)),
            () => JSON.stringify(readLog("cycle")));
        report(true, "it tells when a world stopped because it repeats");
    } finally {
        server.kill();
    }

    await browser.open(PLAYER);
    await inPage(browser, ({ click }) => {
        Object.assign(window, { requests: 0 });
        window.fetch = () => {
            (window as any).requests++;
            return Promise.reject(Error("only counted"));
        };
        click("btnPause");
        console.log("nobody should get this");
    });
    // if it had tried before, it would try again after this time
    await new Promise(resolve => setTimeout(resolve, RETRY_MS + 500));
    const requests = await inPage(browser, () => (window as any).requests as number);
    report(requests == 0, "without our server nothing is sent");
}

async function readAddress(server: ChildProcess): Promise<string> {
    let output = "";
    server.stdout!.on("data", data => output += data);
    server.stderr!.on("data", data => output += data);
    return await waitFor(() => output.match(/http:\/\/localhost:\d+\//)?.[0], () => output);
}

function readLog(name = "check"): Line[] {
    const file = path.join(LOGS, "current", name, "log.txt");
    if (!fs.existsSync(file)) {
        return [];
    }
    return fs.readFileSync(file, "utf-8").trim().split(/\r?\n/).slice(1).map(line => {
        const [, time, tick, what, details] = line.match(/^(\S+) +(\d+) +(\S+) *(.*)$/)!;
        return { time, tick: Number(tick), what, details };
    });
}

async function waitForLine(what: string): Promise<Line> {
    return await waitFor(() => readLog().find(line => line.what == what), () => JSON.stringify(readLog()));
}

function checksumOf({ details }: Line): string {
    return details.match(/checksum=(\w+)/)![1];
}

// with what stands in the log
function calculate({ size, start, rule }: RecordedWorld, { tick, details }: Line): string {
    const [x, y, width, height] = details.match(/at=(-?\d+),(-?\d+) width=(\d+) height=(\d+)/)!.slice(1);
    // --at=X would only take one number, and a rule may begin with "-"
    return execFileSync(PYTHON, ["tools/view.py", "--size", String(size), "--start", start, "--tick", String(tick),
        "--ticks", "1", "--at", x, y, "--width", width, "--height", height, "--", rule], { cwd: ROOT, encoding: "utf-8" });
}

// it was ours
function expectException(browser: Browser, text: string): void {
    const index = browser.exceptions.findIndex(exception => exception.includes(text));
    browser.exceptions.splice(index, index < 0 ? 0 : 1);
}
