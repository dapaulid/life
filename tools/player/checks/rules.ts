// Entering, changing and choosing rules.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER } from "../paths.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

export async function checkWrongRules(browser: Browser, report: Report, { rule }: RecordedWorld): Promise<void> {
    const enter = (text: string) => inPage(browser, ({ player, element, click }, text) => {
        element("edtRule").value = text;
        click("btnResetWorld");
        return { message: element("edtRule").validationMessage, tick: player.world.tick };
    }, text);
    const before = await inPage(browser, ({ player }) => player.world.tick);
    const short = await enter(rule.slice(0, 84));
    report(short.message.includes("84 characters") && short.tick == before,
        "a rule that is too short is explained, and the world goes on");
    report((await enter(rule.slice(0, 85) + "é")).message.includes("'é'"), "a wrong character is explained");
    const good = await enter(`  ${rule} `);
    report(good.message == "" && good.tick == 0, "spaces around a rule do not matter");

    await browser.open(`${PLAYER}?rule=${rule.slice(0, 84)}`);
    const opened = await inPage(browser, ({ player, element }) =>
        ({ message: element("edtRule").validationMessage, hasWorld: Boolean(player.world.rule) }));
    report(opened.message.includes("84 characters") && opened.hasWorld, "a link with a broken rule still opens the player");
}

export async function checkRuleButtons(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=50`);
    const seen = await inPage(browser, ({ player, element, click, isAlive }) => {
        const states = () => Array.from(player.getCurrentState(), isAlive);
        const entered = () => element("edtRule").value + " " + element("cbxInitial").value;
        // a new world has begun, and the link leads to it
        const isNew = () => {
            const famous = element("cbxFamous").value; // the inverse of a world may be a famous one
            const expected = famous ? `name=${famous}` : `rule=${element("edtRule").value}`;
            return player.world.tick == 0 && location.search.includes(expected);
        };
        const press = (id: string) => {
            player.step(1);
            click(id);
            return { rule: player.world.rule.array, isNew: isNew() };
        };

        const before = { states: states(), entered: entered() };
        const inverted = press("btnInvert");
        const isOther = entered() != before.entered;
        player.step(50);
        const isNegative = states().every((isOn, i) => isOn != before.states[i]);
        const isInverted = inverted.isNew && isOther && isNegative;
        click("btnInvert");
        const isBack = entered() == before.entered;

        const changes = Array.from({ length: 10 }, () => {
            const old = player.world.rule.array;
            const { rule, isNew } = press("btnMutate");
            return isNew ? rule.filter((state, i) => state != old[i]).length : NaN;
        });
        const isMutated = changes.every(count => count == 1);

        const pressRandom = (density: string) => {
            element("nbrDensity").value = density;
            const { rule, isNew } = press("btnRandom");
            return { isNew, text: rule.join(""), living: rule.filter(state => state == 1).length };
        };
        const random = Array.from({ length: 5 }, () => pressRandom("50"));
        const isRandom = random.every(({ isNew }) => isNew) && new Set(random.map(({ text }) => text)).size > 1;
        const isEmptyQuiet = random.every(({ text }) => text[0] == "0");
        const density = ["0", "100"].map(density => pressRandom(density).living).join();
        return { isInverted, isBack, isMutated, isRandom, isEmptyQuiet, density };
    });
    report(seen.isInverted, "inverting shows the negative of the world");
    report(seen.isBack, "inverting twice leads back");
    report(seen.isMutated, "a mutation changes one entry of the rule and starts again");
    report(seen.isRandom && seen.isEmptyQuiet, "random with a density gives another rule, where nothing comes from nothing");
    report(seen.density == "0,511", "the density tells how many entries bring life");
}

export async function checkFamous(browser: Browser, report: Report): Promise<void> {
    await browser.open(`${PLAYER}?initial=random`);
    const seen = await inPage(browser, ({ player, click, choose }) => {
        const list = document.getElementById("cbxFamous") as HTMLSelectElement;
        const look = () => ({
            chosen: list.value, title: document.title, tick: player.world.tick,
            initial: player.world.config.initial, size: player.world.width,
        });
        const before = look();
        const names = [...list.options].map(option => option.value).filter(name => name);
        const worlds = names.map(name => {
            player.step(1);
            choose("cbxFamous", name);
            return look();
        });
        choose("cbxFamous", "smokers");
        const smokers = look();
        choose("cbxSize", 128);
        const waiting = { size: player.world.width, address: location.search };
        click("btnResetWorld");
        const smaller = look();
        choose("cbxFamous", "creatures");
        const other = look();
        choose("cbxFamous", "smokers");
        click("btnMutate");
        return { before, names, worlds, smokers, waiting, smaller, other, mutated: look() };
    });
    report(seen.names.length > 0 && seen.worlds.every(({ chosen, title, tick, initial }, i) =>
        chosen == seen.names[i] && title == seen.names[i] && tick == 0 && initial == "invbang"),
        "each world of the hall of fame can be chosen");
    report(seen.names[0] == "creatures", "first of all the creatures, they were the first");
    report(seen.smaller.size == 128 && seen.smaller.chosen == "smokers", "a world is still the same in another size");
    report([seen.before, ...seen.worlds, seen.smokers].every(({ size }) => size == 256) && seen.other.size == 128,
        "all worlds have the size that was chosen");
    report(seen.waiting.size == 256 && seen.waiting.address.includes("size=256"),
        "the address tells the size of the world we see, not of the next one");
    report(seen.before.chosen == "" && seen.mutated.chosen == "", "other worlds are not in there");
}
