// Does the player still look as in another commit?

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { type Browser, openBrowser } from "./browser.ts";
import { inPage, type PageTools } from "./page.ts";
import { PLAYER, ROOT } from "./paths.ts";
import { linkTo, readRecording } from "./recording.ts";

// not the same as for the checks: the browser remembers the size of its window there
const PROFILE = path.join(ROOT, "build", "player-compare-profile");
const FOLDER = path.join(ROOT, "build", "player-compare");

export async function compare(commit: string): Promise<void> {
    const oldPage = await unpack(commit);
    // drawn by the GPU, the sliders differ by one shade from run to run
    const browser = await openBrowser(PROFILE, ["--window-size=1100,900", "--disable-gpu-rasterization"]);
    try {
        const before = await takePictures(browser, oldPage);
        const now = await takePictures(browser, PLAYER);
        const different: string[] = [];
        for (const [name, picture] of now) {
            const old = before.get(name);
            if (old && !picture.equals(old)) {
                different.push(name);
                fs.writeFileSync(path.join(FOLDER, `${name}-old.png`), old);
                fs.writeFileSync(path.join(FOLDER, `${name}-new.png`), picture);
            }
        }
        console.log(`${now.size} pictures, ${different.length} differ from ${commit}`);
        if (different.length > 0 || browser.exceptions.length > 0) {
            console.error([...browser.exceptions, ...different, `see ${FOLDER}`].join("\n"));
            process.exitCode = 1;
        }
    } finally {
        await browser.close();
    }
}

// the player of this commit, returns its address
async function unpack(commit: string): Promise<string> {
    fs.rmSync(FOLDER, { recursive: true, force: true });
    fs.mkdirSync(FOLDER, { recursive: true });
    // data/worlds: the hall of fame in the player reads it
    execFileSync("git", ["archive", `--output=${FOLDER}/old.tar`, commit, "web/player", "data/worlds"], { cwd: ROOT });
    execFileSync("tar", ["-xf", "old.tar"], { cwd: FOLDER }); // relative, some take C: for a computer
    const old = path.join(FOLDER, "web", "player");
    const source = path.join(old, "src", "main.ts");
    if (fs.existsSync(source)) { // it was plain JavaScript before
        const { build } = await import("esbuild"); // options as in pls.yml
        await build({
            entryPoints: [source], outfile: path.join(old, "player.js"),
            bundle: true, format: "iife", target: "es2022",
        });
    }
    return pathToFileURL(path.join(old, "index.html")).href;
}

async function takePictures(browser: Browser, page: string): Promise<Map<string, Buffer>> {
    const pictures = new Map<string, Buffer>();
    const take = async (name: string) => {
        await inPage(browser, ({ player, element }) => {
            // different every time
            element("outTPS").style.visibility = element("outFPS").style.visibility = "hidden";
            player.updateStatus();
            player.render();
        });
        pictures.set(name, await browser.picture());
    };
    const toggleDonut = ({ click }: PageTools) => click("btnDonut");
    for (const world of readRecording()) {
        const { name, size, tick } = world;
        const link = `${linkTo(world, page)}&tick=${tick}`;
        await browser.open(link);
        for (const shape of ["square", "donut"]) {
            for (const mode of ["ancestry", "things", "kinds", "story"]) {
                await inPage(browser, ({ choose }, mode) => choose("cbxColors", mode), mode);
                await take(`${name}-${size}-${tick}-${shape}-${mode}`);
            }
            await inPage(browser, toggleDonut);
        }
        await inPage(browser, ({ check, tickTo }, end) => {
            check("cbxFade", true);
            tickTo(end);
        }, tick + 50);
        await take(`${name}-${size}-${tick}-fade`);
        await browser.open(`${link}&x=20&y=-10&width=40&height=30`);
        await take(`${name}-${size}-${tick}-area`);
    }
    return pictures;
}
