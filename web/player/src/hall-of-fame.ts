// The worlds of docs/hall-of-fame.md, in the same order; tests/test_hall_of_fame.py
// compares them.

import campfires from "../../../data/worlds/invbang/campfires.json";
import creatures from "../../../data/worlds/invbang/creatures.json";
import crystals from "../../../data/worlds/invbang/crystals.json";
import dandelion from "../../../data/worlds/invbang/dandelion.json";
import downpour from "../../../data/worlds/invbang/downpour.json";
import fireworks from "../../../data/worlds/invbang/fireworks.json";
import footbridge from "../../../data/worlds/invbang/footbridge.json";
import homecoming from "../../../data/worlds/invbang/homecoming.json";
import lastEmbers from "../../../data/worlds/invbang/last-embers.json";
import loom from "../../../data/worlds/invbang/loom.json";
import minuet from "../../../data/worlds/invbang/minuet.json";
import mirage from "../../../data/worlds/invbang/mirage.json";
import nomads from "../../../data/worlds/invbang/nomads.json";
import popcorn from "../../../data/worlds/invbang/popcorn.json";
import pyramids from "../../../data/worlds/invbang/pyramids.json";
import reunion from "../../../data/worlds/invbang/reunion.json";
import roadworks from "../../../data/worlds/invbang/roadworks.json";
import sisyphus from "../../../data/worlds/invbang/sisyphus.json";
import smokers from "../../../data/worlds/invbang/smokers.json";
import voyagers from "../../../data/worlds/invbang/voyagers.json";
import CYCLES from "./cycles.json";
import type { WorldConfig } from "./page/link";
import type { Cycle } from "./world/cycle";

// Links may contain only the name. So a name has to lead to the same world forever.
export const HALL_OF_FAME: Record<string, Record<string, WorldConfig>> = {
    "Dani's favorites": {
        creatures, dandelion, crystals, "last-embers": lastEmbers, roadworks, mirage, smokers, popcorn,
        reunion, voyagers,
    },
    "Claude's favorites": {
        campfires, loom, nomads, footbridge, minuet, pyramids, fireworks, downpour, sisyphus,
        homecoming,
    },
};

// what somebody sees who comes without a link
export const FIRST_WORLD = "smokers";

export function findFamous(name: string): WorldConfig | undefined {
    return Object.values(HALL_OF_FAME).find(worlds => Object.hasOwn(worlds, name))?.[name];
}

// When this world will repeat, calculated by tools/player/cycles.ts. Null if nobody knows.
export function findCycle(name: string | undefined, size: number): Cycle | null {
    const cycles: Record<string, Record<string, Cycle>> = CYCLES;
    return (name && cycles[name]?.[size]) || null;
}

// the size does not matter, a world keeps its name in a larger one
export function famousName({ rule, initial }: Omit<WorldConfig, "size">): string | undefined {
    return Object.values(HALL_OF_FAME).flatMap(worlds => Object.entries(worlds))
        .find(([, world]) => world.rule == rule && world.initial == initial)?.[0];
}
