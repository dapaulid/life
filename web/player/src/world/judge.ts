import { BareWorld } from "./bare-world";
import { findIndex, NEIGHBORS, type Rule } from "./rule";

// Is a world worth a look? A find has room (few living cells) and a long story: it takes
// long until it repeats. The same as src/bigbang/judge.py, which tells why and how this
// was measured; tests/data/verdicts.json has the verdicts both have to give.
//
// Most rules fail early in a small world, which is cheap.

const SMALL_SIZE = 128;
const FULL_SIZE = 256;
// Until then the big bang has not gone around the small world, so if it repeats already,
// it does so in a world of any size.
const BEFORE_WRAPPING = SMALL_SIZE / 2 - 1; // ticks
const YOUNG_TICK = 150;
const MAX_YOUNG_ALIVE = 0.3; // share of the cells
const ROOM_TICKS = [300, 600];
const MAX_ALIVE = 0.05;
const MIN_STORY = 1000; // ticks
const MAX_STORY = 5000; // we do not wait longer

// dull: dies, repeats at once, gets crowded in the small world, or cannot have creatures
export type Outcome = "dull" | "crowded" | "short story" | "find";

export interface Verdict {
    outcome: Outcome;
    story: number | null; // ticks until it repeats, only of finds; null if longer than MAX_STORY
}

// what becomes of the inv bang with this rule
export function judge(rule: Rule): Verdict {
    if (!canHaveCreatures(rule) || !hasRoomWhenSmall(rule)) {
        return { outcome: "dull", story: null };
    }
    const world = new BareWorld(rule, FULL_SIZE);
    const finder = new RepeatFinder(world);
    if (finder.findUntil(MIN_STORY) != null) {
        return { outcome: "short story", story: null };
    }
    if (world.aliveShare > MAX_ALIVE) {
        return { outcome: "crowded", story: null };
    }
    const story = finder.findUntil(MAX_STORY);
    return story != null && story < MIN_STORY ? { outcome: "short story", story: null } : { outcome: "find", story };
}

// False if every pattern in an empty world grows forever, whatever it is: a lone cell
// gives birth at two of its corners.
function canHaveCreatures(rule: Rule): boolean {
    const corners = NEIGHBORS.filter(([dx, dy]) => dx != 0 && dy != 0);
    return corners.filter(corner => rule.array[findIndex([corner])] == 1).length < 2;
}

function hasRoomWhenSmall(rule: Rule): boolean {
    const world = new BareWorld(rule, SMALL_SIZE);
    if (new RepeatFinder(world).findUntil(BEFORE_WRAPPING) != null) {
        return false;
    }
    world.advanceTo(YOUNG_TICK);
    return world.aliveShare <= MAX_YOUNG_ALIVE && ROOM_TICKS.every(tick => {
        world.advanceTo(tick);
        const { aliveShare } = world;
        return aliveShare > 0 && aliveShare <= MAX_ALIVE;
    });
}

// Unlike CycleDetector it looks at every tick, because here no GPU has to be asked.
class RepeatFinder {
    private readonly world: BareWorld;
    private readonly ticks = new Map<number, number>(); // hash -> first tick with it

    constructor(world: BareWorld) {
        this.world = world;
    }

    // Advances the world up to this tick, or to where it repeats. Returns the tick from
    // which on it repeats, null if it did not. Can go on later.
    findUntil(tick: number): number | null {
        const { world, ticks } = this;
        while (true) {
            const hash = world.getHash();
            const first = ticks.get(hash) ?? world.tick;
            if (first < world.tick) {
                return first;
            }
            ticks.set(hash, first);
            if (world.tick >= tick) {
                return null;
            }
            world.advanceTo(world.tick + 1);
        }
    }
}
