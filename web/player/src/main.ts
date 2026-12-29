// Entry of the bundle player.js. The page does not load it yet: until all files
// are moved here, it runs the JavaScript files one folder up, and a change has to
// be made there too. See docs/player-typescript.md.
import { CycleDetector, hashCells } from "./cycle";

// Under the same global names as in cycle.js, where main.js looks for them, so
// that player.js can take the place of cycle.js. Goes away once main.js is a module.
Object.assign(window, { CycleDetector, hashCells });
