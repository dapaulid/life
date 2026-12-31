// Where the elements of the page are, on a wide screen and on a phone.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER } from "../paths.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

const PHONE = [390, 760], WIDE = [1280, 800], BETWEEN = [900, 700];
const SMALLEST_WIDE = [1181, 800]; // see main.css

export async function checkLayout(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    for (const [name, [width, height]] of Object.entries({ "a wide window": WIDE, "one just as wide as needed": SMALLEST_WIDE, "a narrow one": BETWEEN, "a phone": PHONE })) {
        await browser.resize(width, height);
        await browser.open(`${linkTo(world)}&tick=300`);
        const seen = await inPage(browser, ({ player, element, choose, check }) => {
            const boxOf = (id: string) => element(id).getBoundingClientRect();
            const isInside = (box: DOMRect) => box.left >= 0 && box.top >= 0 &&
                box.right <= innerWidth && box.bottom <= innerHeight;
            const areApart = (boxes: DOMRect[]) => boxes.every((a, i) => boxes.slice(i + 1).every(b =>
                a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
            // with the longest texts there are
            choose("cbxColors", "kinds");
            const before = JSON.stringify(boxOf("canvas"));
            element("outCycle").value = "repeats every 1234 ticks since tick 12345";
            element("thing").hidden = false;
            for (const [id, text] of [["outDoing", "moving down right"], ["outCells", "12345 cells"],
                ["outAge", "over 12345 ticks old"], ["outEvent", "vanished at tick 12345"]]) {
                element(id).value = text;
            }
            check("cbxLegend", true);
            const ids = ["outTPS", "outFPS", "outCycle", "outDoing", "outCells", "outAge", "outEvent", "legend"];
            const shown = [...ids, "btnRandom"].map(boxOf).filter(box => box.width > 0);
            const isCut = ids.some(id => element(id).scrollWidth > element(id).clientWidth);
            const legend = boxOf("legend");
            const behind = document.elementFromPoint(legend.left + 20, legend.top + 20);
            const controls = [...document.querySelectorAll<HTMLElement>(".footer:not([hidden]) :is(button, select, input)")]
                .map(control => control.getBoundingClientRect()).filter(box => box.width > 0);
            player.updateStatus();
            return {
                isFitting: shown.length >= 6 && shown.every(isInside) && areApart(shown) && !isCut,
                isStill: JSON.stringify(boxOf("canvas")) == before && Number.isInteger(boxOf("canvas").top),
                isClickable: behind?.id == "canvas" && legend.height > 50,
                areControlsApart: controls.length > 12 && controls.every(isInside) && areApart(controls),
            };
        });
        report(seen.isFitting, `${name} has room for all that is said, on top of each other or cut is nothing`);
        report(seen.isStill, "and the picture stays where it is when there is more to say");
        report(seen.isClickable, "clicks go through the legend");
        report(seen.areControlsApart, "all controls can be reached");
    }

    const look = ({ element }: { element: (id: string) => HTMLInputElement }) => ({
        rule: !element("ruleRow").hidden, legend: !element("legend").hidden, isPressed: element("btnRule").ariaPressed == "true",
    });
    await browser.resize(PHONE[0], PHONE[1]);
    await browser.open(PLAYER, { isFirstVisit: true });
    const phone = await inPage(browser, look);
    await browser.resize(WIDE[0], WIDE[1]);
    await browser.open(PLAYER, { isFirstVisit: true });
    const first = await inPage(browser, look);
    const rows = await inPage(browser, ({ element, choose, click, check }) => {
        const rows = ["things", "kinds", "story", "ancestry"].map(mode => {
            choose("cbxColors", mode);
            return element("legend").innerText;
        });
        click("btnRule");
        check("cbxLegend", false);
        return rows;
    });
    await browser.open(PLAYER, { keepsSettings: true });
    const again = await inPage(browser, look);
    await browser.open(`${PLAYER}?rule=nonsense`);
    const broken = await inPage(browser, look);
    await browser.resetSize();
    report(first.legend && !first.rule && !first.isPressed && !phone.legend && !phone.rule,
        "at first there is a legend, but not on a phone, and no rule");
    report(new Set(rows).size == 4 && rows.every(row => row.length > 20), "each choice of colors has its own legend");
    report(again.rule && again.isPressed && !again.legend, "a reload remembers both");
    report(broken.rule, "a broken rule is shown, or nobody would see what is wrong with it");
}
