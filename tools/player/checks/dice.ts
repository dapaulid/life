// The dice, and whether it judges worlds as the search in Python does.

import fs from "node:fs";
import path from "node:path";
import { type Browser, waitFor } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER, ROOT } from "../paths.ts";
import type { Report } from "../report.ts";

// calculated in Python, see tests/test_judge.py
const VERDICTS = path.join(ROOT, "tests", "data", "verdicts.json");

const LATE = 1000; // ticks, more than a new world gets to until we look at it

interface ExpectedVerdict {
    rule: string;
    outcome: string;
    story: number | null;
    has_bands?: boolean; // only of finds
}

export async function checkJudge(browser: Browser, report: Report): Promise<void> {
    const expected = JSON.parse(fs.readFileSync(VERDICTS, "utf-8")) as ExpectedVerdict[];
    await browser.open(PLAYER);
    const wrong = await inPage(browser, ({ player }, expected) => {
        const { Rule, judge, hasBands } = player;
        return expected.filter(({ rule, outcome, story, has_bands }) => {
            const verdict = judge(Rule.decode(rule));
            return verdict.outcome != outcome || verdict.story != story
                || (has_bands !== undefined && hasBands(Rule.decode(rule)) != has_bands);
        }).map(({ rule }) => rule);
    }, expected);
    report(expected.length > 0 && wrong.length == 0, `worlds are judged as in Python ${wrong.join()}`.trim());
}

export async function checkMirrored(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const seen = await inPage(browser, ({ player }) => {
        const { randomRule, mirror } = player;
        const countBreaks = (breaks: number | null) => {
            const { array } = randomRule(breaks);
            return array.filter((state, i) => state != array[mirror(i)]).length / 2;
        };
        const rolls = Array.from({ length: 50 }, () => randomRule(null).array);
        return {
            // the neighbors right and left change places, above stays
            isLeftRight: mirror(1 << 1) == 1 << 5 && mirror(1 << 3) == 1 << 3,
            isAlike: Array.from({ length: 20 }, () => countBreaks(0)).every(count => count == 0),
            // two of the changes may meet in the same pair
            most: Math.max(...Array.from({ length: 20 }, () => countBreaks(8))),
            isQuiet: rolls.every(array => array[0] == 0 && array[511] == 1),
        };
    });
    report(seen.isAlike && seen.isLeftRight, "mirrored rules treat left and right alike");
    report(seen.most > 4 && seen.most <= 8, "except for some entries, if there are to be breaks");
    report(seen.isQuiet, "empty space stays empty, and full space full");
}

export async function checkDice(browser: Browser, report: Report): Promise<void> {
    await browser.open(`${PLAYER}?name=smokers&size=64`);
    const look = () => inPage(browser, ({ player, element }) => ({
        rule: player.world.config.rule, tick: player.world.tick, paused: player.paused,
        isRolling: element("btnRandom").ariaBusy == "true",
    }));
    const roll = async () => {
        const before = await look();
        const isBusy = await inPage(browser, ({ player, click, element }, { LATE }) => {
            if (!player.paused) {
                click("btnPause");
            }
            player.step(LATE);
            click("btnRandom");
            return element("btnRandom").ariaBusy == "true";
        }, { LATE });
        await waitFor(async () => (await look()).rule != before.rule);
        return { ...await look(), isBusy };
    };
    const rolls = [await roll(), await roll(), await roll()];
    const isGood = await inPage(browser, ({ player }, rules) => rules.every(text => {
        const rule = player.Rule.decode(text);
        return player.judge(rule).outcome == "find" && !player.hasBands(rule);
    }), rolls.map(({ rule }) => rule));
    report(isGood && new Set(rolls.map(({ rule }) => rule)).size == rolls.length,
        "the dice finds worlds with room and a long story");
    report(rolls[0].isBusy && rolls.every(({ isRolling, tick }) => !isRolling && tick < LATE),
        "it rolls until then, and the world starts from the beginning");
    report(rolls.every(({ paused }) => !paused), "and runs at once, also after a pause");

    // on a new page nothing is ready yet
    await browser.open(`${PLAYER}?name=smokers&size=64`);
    const isStill = await inPage(browser, ({ click, choose, element }) => {
        if (element("ruleRow").hidden) {
            click("btnRule");
        }
        click("btnRandom");
        const { documentElement: page } = document;
        const animations = document.getAnimations();
        const fits = Array.from({ length: 8 }, (_, i) => {
            for (const animation of animations) {
                animation.currentTime = i * 75; // an eighth of a turn
            }
            return page.scrollWidth <= innerWidth && page.scrollHeight <= innerHeight;
        });
        choose("cbxFamous", "creatures");
        return animations.length > 0 && fits.every(fit => fit);
    });
    report(isStill, "the page gets no scrollbars while the dice turns");
    const chosen = await look();
    await waitFor(async () => !(await look()).isRolling);
    report(chosen.isRolling && (await look()).rule == chosen.rule,
        "somebody who has chosen another world in the meantime keeps it");

    const plain = await inPage(browser, ({ player, element, click, choose }) => {
        const isAtOnce = () => {
            const before = player.world.config.rule;
            click("btnRandom");
            return player.world.config.rule != before && element("btnRandom").ariaBusy != "true";
        };
        choose("nbrDensity", 30);
        const withDensity = isAtOnce();
        choose("nbrDensity", "");
        choose("cbxInitial", "bigbang");
        return withDensity && isAtOnce();
    });
    report(plain, "with a density or another start, any rule comes at once");
}
