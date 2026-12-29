// Does the player still look as in another commit?

import fs from "node:fs";
import path from "node:path";
import { type Browser, openBrowser } from "./browser.ts";
import { inPage, type PageTools } from "./page.ts";
import { PLAYER, ROOT } from "./paths.ts";
import { linkTo, readRecording } from "./recording.ts";
import { unpack } from "./unpack.ts";

// not the same as for the checks: the browser remembers the size of its window there
const PROFILE = path.join(ROOT, "build", "player-compare-profile");
const FOLDER = path.join(ROOT, "build", "player-compare");

export async function compare(commit: string): Promise<void> {
    const oldPage = await unpack(commit, FOLDER);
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
