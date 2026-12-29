// Gets the player of another commit, to compare it with the one of today.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./paths.ts";

// into this folder, which is emptied before; returns the address of the page
export async function unpack(commit: string, folder: string): Promise<string> {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    // data/worlds: the hall of fame in the player reads it
    execFileSync("git", ["archive", `--output=${folder}/old.tar`, commit, "web/player", "data/worlds"], { cwd: ROOT });
    execFileSync("tar", ["-xf", "old.tar"], { cwd: folder }); // relative, some take C: for a computer
    const old = path.join(folder, "web", "player");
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
