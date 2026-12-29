// The colors of ancestry and of things, and the trails of dying cells.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";
import { MARK_SPEED } from "./marks.ts";

export async function checkColors(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=300`);
    const seen = await inPage(browser, ({ player, click, choose, tickTo, isAlive, colorOf, cells }, markSpeed) => {
        const living = () => player.getCurrentState().map(cell => isAlive(cell) ? cell : 0).join();
        // how many patterns have more than one color
        const countMixed = () => {
            const state = player.getCurrentState();
            const patterns = new player.ThingFollower(player.world.width, 0, state).ids;
            const colors = new Map<number, Set<number>>();
            state.forEach((cell, i) => {
                if (isAlive(cell)) {
                    colors.set(patterns[i], (colors.get(patterns[i]) ?? new Set()).add(colorOf(cell)));
                }
            });
            return [...colors.values()].filter(set => set.size > 1).length;
        };
        choose("rngSpeed", markSpeed);
        choose("cbxColors", "ancestry");
        const ancestry = living();
        const mixedBefore = countMixed();
        choose("cbxColors", "things");
        const mixedAfter = countMixed();
        const isDrawn = living() != ancestry;
        choose("cbxColors", "ancestry");
        const isBack = living() == ancestry;
        player.step(100);
        const expected = cells();
        const laterAncestry = living();
        const results = ["things", "kinds", "story"].map(mode => {
            choose("cbxColors", mode);
            click("btnResetWorld");
            tickTo(400); // leaves a mark at 300
            const colors = living();
            const isSame = cells() == expected;
            choose("rngTick", player.world.history.tickToIndex(300));
            const isBackInTime = player.world.tick == 300;
            tickTo(400);
            return { isSame, isRepeated: isBackInTime && living() == colors };
        });
        choose("cbxColors", "ancestry");
        const isAncestryAgain = living() == laterAncestry;
        return { mixedBefore, mixedAfter, isDrawn, isBack, isAncestryAgain, results };
    }, MARK_SPEED);
    report(seen.isDrawn && seen.mixedBefore > 0 && seen.mixedAfter == 0, "each thing has one color");
    report(seen.isBack && seen.isAncestryAgain, "the colors of ancestry come back unchanged");
    report(seen.results.every(({ isSame }) => isSame), "coloring things does not touch the cells");
    report(seen.results.every(({ isRepeated }) => isRepeated), "after going back, the colors are the same again");
}

// Up to tick 300, the player finds the same colors again by looking back to the
// beginning. Only later they depend on what it remembers with a mark.
export async function checkRemembered(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo({ ...world, size: 128 })}&tick=1`);
    const seen = await inPage(browser, ({ player, click, choose, tickTo }, markSpeed) => {
        const colors = () => player.getCurrentState().join();
        choose("rngSpeed", markSpeed);
        return ["things", "kinds", "story"].map(mode => {
            choose("cbxColors", mode);
            click("btnResetWorld");
            tickTo(400); // leaves a mark there
            const atMark = colors();
            tickTo(430);
            const later = colors();
            click("btnPreviousMark");
            const isBack = player.world.tick == 400 && colors() == atMark;
            tickTo(430);
            const isRepeated = colors() == later;
            // What it remembers must not change when the world goes on. With the slider,
            // because the button also remembers where we are.
            const slideBack = () => {
                choose("rngTick", player.world.history.tickToIndex(400));
                return player.world.tick == 400 && colors() == atMark;
            };
            const isBackAgain = slideBack();
            tickTo(430);
            return isBack && isRepeated && isBackAgain && slideBack();
        });
    }, MARK_SPEED);
    report(seen.every(isSame => isSame), "also from a late mark, where the player has to remember the things");
}

// Only patterns without a color can be colored, so all of this has to happen
// before tick size / 2, when the player colors them by itself.
export async function checkColoring(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    const early = world.size / 2 - 10;
    await browser.open(`${linkTo(world)}&tick=${early}`);
    const seen = await inPage(browser, (page, { size, early }) => {
        const { player, element, click, choose, isAlive, colorOf, cells } = page;
        const { viewPort, side, mouse } = page.useView();
        const RED = 0x0000FF, WHITE = 0xFFFFFF; // the cells store blue, green, red
        const isRed = (cell: number) => isAlive(cell) && colorOf(cell) == RED;
        const isWhite = (cell: number) => isAlive(cell) && colorOf(cell) == WHITE;
        const neighbors = (i: number) => [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx =>
            ((i + dx) & (size - 1)) + ((Math.floor(i / size) + dy) & (size - 1)) * size));
        // no two cells that touch each other have different colors
        const isWhole = (state: Uint32Array) => state.every((cell, i) => !isAlive(cell) ||
            neighbors(i).every(j => !isAlive(state[j]) || colorOf(state[j]) == colorOf(cell)));

        const before = player.getCurrentState();
        const isSameLife = (state: Uint32Array) => state.every((cell, i) => isAlive(cell) == isAlive(before[i]));
        // inside of a pattern, not a single cell
        const target = before.findIndex((cell, i) =>
            isAlive(cell) && neighbors(i).filter(j => isAlive(before[j])).length > 3);
        const toPixels = (cell: number) => ((cell + 0.5) / size - 0.5) * side;
        const x = toPixels(target % size), y = -toPixels(Math.floor(target / size));
        const untouched = cells();
        // the world follows the mouse, so the pattern is still under it at the end
        mouse("mousedown", x, y);
        mouse("mousemove", x + 40, y);
        mouse("mouseup", x + 40, y);
        mouse("click", x + 40, y);
        // the click must not have colored it, which would only show in the color
        const isDragOnly = viewPort.center[0] != 0 && cells() == untouched && !player.getCurrentState().some(isRed);
        click("btnResetView");

        mouse("mousedown", x, y);
        mouse("mouseup", x, y);
        mouse("click", x, y);
        const after = player.getCurrentState();
        const isPatternRed = before.every(cell => !isAlive(cell) || isWhite(cell)) && isRed(after[target]) &&
            isWhole(after) && after.some(isWhite) && isSameLife(after);
        player.step(5);
        const isInherited = player.getCurrentState().some(isRed);

        click("btnResetWorld");
        player.step(early);
        click("btnLabel");
        const colored = player.getCurrentState();
        const colors = new Set(colored.filter(isAlive).map(colorOf));
        const isColored = isWhole(colored) && !colored.some(isWhite) && colors.size > 1 && isSameLife(colored);
        choose("cbxColors", "things");
        const isOff = element("btnLabel").disabled;
        choose("cbxColors", "ancestry");
        return { isDragOnly, isPatternRed, isInherited, isColored, isOnlyForAncestry: isOff && !element("btnLabel").disabled };
    }, { size: world.size, early });
    report(seen.isPatternRed, "a click turns a pattern red, and only this one");
    report(seen.isInherited, "what becomes of it is red, too");
    report(seen.isDragOnly, "dragging a pattern does not color it");
    report(seen.isColored, "the button gives all patterns a color");
    report(seen.isOnlyForAncestry, "but only with the colors of ancestry");
}

export async function checkFade(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=100`);
    const seen = await inPage(browser, ({ player, click, check, isAlive, colorOf, cells, useView }) => {
        const { picture, isSamePicture } = useView();
        const countTrails = () =>
            player.getCurrentState().filter(cell => !isAlive(cell) && colorOf(cell) != 0).length;
        const again = () => {
            click("btnResetWorld");
            player.step(100);
            return { cells: cells(), picture: picture(), trails: countTrails() };
        };
        check("cbxFade", false);
        const without = again();
        check("cbxFade", true);
        const faded = again();
        check("cbxFade", false);
        player.step(1);
        const trailsAfter = countTrails();
        const last = again();
        return {
            isFaded: without.trails == 0 && faded.trails > 0 && !isSamePicture(faded.picture, without.picture),
            isSame: faded.cells == without.cells,
            isOff: trailsAfter == 0 && isSamePicture(last.picture, without.picture),
        };
    });
    report(seen.isFaded, "with fade, dying cells leave a trail");
    report(seen.isSame, "trails do not touch the cells");
    report(seen.isOff, "without fade, the trails are gone");
}
