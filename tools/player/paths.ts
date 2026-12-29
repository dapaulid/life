import path from "node:path";
import { pathToFileURL } from "node:url";

export const ROOT = path.join(import.meta.dirname, "..", "..");
export const PLAYER = pathToFileURL(path.join(ROOT, "web", "player", "index.html")).href;
