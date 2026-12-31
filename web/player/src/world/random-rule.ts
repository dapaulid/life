import { findIndex, NEIGHBORS, Rule } from "./rule";

// Random rules to search in, as in src/bigbang/random_rules.py. Those that treat left and
// right nearly alike led to more worlds with something to see, see docs/search.md.

const MAX_BREAKS = 8; // entries that are changed again in a mirrored rule
const MIRRORED_SHARE = 0.5; // of all rules

// Empty space stays empty, and full space full, as needed for the inv bang.
export function rollRule(): Rule {
    const isMirrored = Math.random() < MIRRORED_SHARE;
    return randomRule(isMirrored ? Math.floor(Math.random() * (MAX_BREAKS + 1)) : null);
}

// With a number of breaks, left and right are alike except for so many entries.
export function randomRule(breaks: number | null): Rule {
    const { array } = Rule.random(2, null);
    if (breaks != null) {
        array.forEach((_, i) => array[i] = array[Math.min(i, mirror(i))]);
        const lopsided = array.map((_, i) => i).filter(i => mirror(i) != i);
        for (let i = 0; i < breaks; i++) {
            const [entry] = lopsided.splice(Math.floor(Math.random() * lopsided.length), 1);
            array[entry] = 1 - array[entry];
        }
    }
    array[0] = 0;
    array[array.length - 1] = 1;
    return new Rule(array);
}

// the entry for the same neighborhood with left and right swapped
export function mirror(index: number): number {
    return findIndex(NEIGHBORS.filter((_, bit) => index >> bit & 1).map(([dx, dy]) => [-dx, dy]));
}
