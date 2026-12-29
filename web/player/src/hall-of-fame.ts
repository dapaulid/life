// The worlds of docs/hall-of-fame.md, in the same order; tests/test_hall_of_fame.py
// compares them.

import campfires from "../../../data/worlds/invbang/campfires.json";
import creatures from "../../../data/worlds/invbang/creatures.json";
import crystals from "../../../data/worlds/invbang/crystals.json";
import dandelion from "../../../data/worlds/invbang/dandelion.json";
import footbridge from "../../../data/worlds/invbang/footbridge.json";
import lastEmbers from "../../../data/worlds/invbang/last-embers.json";
import loom from "../../../data/worlds/invbang/loom.json";
import minuet from "../../../data/worlds/invbang/minuet.json";
import mirage from "../../../data/worlds/invbang/mirage.json";
import nomads from "../../../data/worlds/invbang/nomads.json";
import pyramids from "../../../data/worlds/invbang/pyramids.json";
import roadworks from "../../../data/worlds/invbang/roadworks.json";
import smokers from "../../../data/worlds/invbang/smokers.json";
import type { WorldConfig } from "./page/link";

export const HALL_OF_FAME: Record<string, Record<string, WorldConfig>> = {
    "Dani's favorites": {
        dandelion, crystals, "last-embers": lastEmbers, roadworks, mirage, smokers, creatures,
    },
    "Claude's favorites": {
        campfires, loom, nomads, footbridge, minuet, pyramids,
    },
};

// what somebody sees who comes without a link
export const FIRST_WORLD = HALL_OF_FAME["Dani's favorites"].smokers;

export function findFamous(name: string): WorldConfig | undefined {
    return Object.values(HALL_OF_FAME).find(worlds => name in worlds)?.[name];
}

// the size does not matter, a world keeps its name in a larger one
export function famousName({ rule, initial }: WorldConfig): string | undefined {
    return Object.values(HALL_OF_FAME).flatMap(worlds => Object.entries(worlds))
        .find(([, world]) => world.rule == rule && world.initial == initial)?.[0];
}
