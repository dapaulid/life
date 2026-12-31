// Checks the real player in an invisible Chrome or Edge.
//
// pls player             does it still simulate as recorded in tests/data/player.json,
//                        and does everything else work? See checks/
// pls player --record    record again, only after changing the simulation on purpose
// pls player --compare HEAD    does it still look as in this commit? Pictures of the whole
//                        page, pixel by pixel. Needs window.player, so not before 98f29e6
//
// Not in Python, because Node speaks to the browser (DevTools protocol over a
// WebSocket) without any package. Node runs TypeScript as it is: it only removes the
// types. That is why imports here end in .ts. The types are checked by pls check.

import { type Browser, openBrowser } from "./browser.ts";
import { checkColoring, checkColors, checkFade, checkRemembered } from "./checks/colors.ts";
import { checkBuffering, checkBufferingDefault, checkSkipping } from "./checks/buffering.ts";
import { checkCycle, checkRest, checkStory } from "./checks/cycle.ts";
import { checkDice, checkJudge, checkMirrored } from "./checks/dice.ts";
import { checkEdges, checkGroups, checkKinds, checkPainting } from "./checks/kinds.ts";
import { checkLayout } from "./checks/layout.ts";
import { checkMoment, checkNames, checkTabs, checkTitle } from "./checks/links.ts";
import { checkHistory, checkSliding, checkMarks } from "./checks/marks.ts";
import { checkAlive } from "./checks/alive.ts";
import { checkLog } from "./checks/log.ts";
import { checkMeasurements } from "./checks/measure.ts";
import { checkFamous, checkRuleButtons, checkWrongRules } from "./checks/rules.ts";
import { checkClicks, checkDonutClicks, checkPursuit } from "./checks/pursuit.ts";
import { checkDonut, checkRolling, checkViewButtons } from "./checks/view.ts";
import { checkFirstVisit, checkResetEverything, checkSettings, checkSize } from "./checks/visits.ts";
import { compare } from "./compare.ts";
import { PLAYER } from "./paths.ts";
import { play, type RecordedWorld, readRecording, writeRecording } from "./recording.ts";

const compareAt = process.argv.indexOf("--compare");
if (compareAt >= 0) {
    await compare(process.argv[compareAt + 1] ?? "HEAD");
} else {
    await check(process.argv.includes("--record"));
}

async function check(isRecording: boolean): Promise<void> {
    const browser = await openBrowser();
    const problems: string[] = [];
    const report = (isGood: boolean, what: string) => {
        console.log(`${isGood ? "ok     " : "WRONG  "}${what}`);
        if (!isGood) {
            problems.push(what);
        }
    };
    try {
        const recorded = readRecording();
        const played = await playAll(browser, recorded);
        if (isRecording) {
            writeRecording(played);
        } else {
            played.forEach((world, i) => {
                const isSame = JSON.stringify(world) == JSON.stringify(recorded[i]);
                report(isSame, `${world.name} ${world.size} ${world.start}, tick ${world.tick}`);
            });
        }
        await checkWrongRules(browser, report, recorded[0]);
        await checkMoment(browser, report, recorded[2]);
        await checkRolling(browser, report, recorded[2]);
        await checkViewButtons(browser, report, recorded[2]);
        await checkDonut(browser, report, recorded[2]);
        await checkColors(browser, report, recorded[2]);
        await checkRemembered(browser, report, recorded[2]);
        await checkKinds(browser, report);
        await checkGroups(browser, report);
        await checkEdges(browser, report);
        await checkAlive(browser, report);
        await checkPainting(browser, report, recorded[2]);
        await checkPursuit(browser, report);
        await checkClicks(browser, report, recorded[2]);
        await checkDonutClicks(browser, report, recorded[2]);
        await checkColoring(browser, report, recorded[1]);
        await checkFade(browser, report, recorded[2]);
        await checkMarks(browser, report, recorded[1]);
        await checkRuleButtons(browser, report, recorded[1]);
        await checkSettings(browser, report);
        await checkLayout(browser, report, recorded[2]);
        await checkMeasurements(browser, report);
        await checkLog(browser, report, recorded[2]);
        await checkFirstVisit(browser, report, recorded[2]);
        await checkSize(browser, report, recorded[2]);
        await checkResetEverything(browser, report, recorded[2]);
        await checkFamous(browser, report);
        await checkJudge(browser, report);
        await checkMirrored(browser, report);
        await checkDice(browser, report);
        await checkCycle(browser, report);
        await checkStory(browser, report);
        await checkRest(browser, report);
        await checkHistory(browser, report);
        await checkSliding(browser, report);
        await checkSkipping(browser, report);
        await checkBuffering(browser, report);
        await checkBufferingDefault(browser, report);
        await checkTitle(browser, report, recorded[3]);
        await checkNames(browser, report, recorded[3]);
        await checkTabs(browser, report);
    } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
    } finally {
        problems.unshift(...browser.exceptions); // these come first, they are often the cause
        await browser.close();
    }
    if (problems.length > 0) {
        console.error("FAILED:\n" + problems.join("\n"));
        process.exitCode = 1;
    }
}

async function playAll(browser: Browser, worlds: RecordedWorld[]): Promise<RecordedWorld[]> {
    await browser.open(PLAYER);
    const played: RecordedWorld[] = [];
    for (const world of worlds) {
        played.push(await play(browser, world));
    }
    return played;
}
