// Rolling and zooming the world, as a square and as a donut.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";

export async function checkRolling(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=300`);
    const seen = await inPage(browser, ({ cells, useView }) => {
        const { viewPort, canvas, middleX, middleY, side, drag, picture, isSamePicture, isClose } = useView();
        const before = cells(), straight = picture();
        drag(90, 40); // whole pixels, the browser rounds the others
        const [x, y] = viewPort.center;
        const isRolled = !isSamePicture(picture(), straight);
        viewPort.moveTo(0, 0);
        for (const [x, y] of [[1, 0], [1, 0], [0, 1], [0, 1]]) {
            drag(x * side / 2, y * side / 2);
        }
        const isBack = isSamePicture(picture(), straight);
        const isUntouched = cells() == before;

        viewPort.moveTo(0.9, 0);
        const edge = viewPort.positionAt(middleX + side / 4, middleY);
        const outside = viewPort.positionAt(middleX + side, middleY);
        const underMouse = () => viewPort.positionAt(middleX + 50, middleY + 30) ?? [NaN, NaN];
        const unzoomed = underMouse();
        canvas.dispatchEvent(new WheelEvent("wheel", { clientX: middleX + 50, clientY: middleY + 30, deltaY: -200 }));
        const keepsPlace = underMouse().every((x, i) => isClose(x, unzoomed[i])) && viewPort.zoomFactor > 1;
        return {
            drags: isClose(x, -180 / side) && isClose(y, 80 / side) && isRolled, isBack, isUntouched,
            wraps: edge != null && isClose(edge[0], -0.6) && outside == null, keepsPlace,
        };
    });
    report(seen.drags, "dragging rolls the world");
    report(seen.isBack, "once around the world, everything looks as before");
    report(seen.isUntouched, "rolling does not touch the cells");
    report(seen.wraps, "the world goes on behind its edge");
    report(seen.keepsPlace, "zooming keeps the place under the mouse");
}

export async function checkViewButtons(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=300`);
    const seen = await inPage(browser, ({ click, useView }) => {
        const { viewPort, middleX, middleY, side, drag, picture, isSamePicture, isClose } = useView();
        const whole = picture();
        // how far from the middle of the world is what we see there?
        const shownAt = (x: number) => viewPort.positionAt(middleX + x, middleY)?.[0] ?? NaN;
        const before = shownAt(side / 4);
        click("btnZoomIn");
        const isLarger = isClose(shownAt(side / 4), before / 2) && !isSamePicture(picture(), whole);
        click("btnZoomOut");
        const isBack = isSamePicture(picture(), whole);
        click("btnZoomOut");
        const isSmaller = isClose(shownAt(side / 8), before) && !isSamePicture(picture(), whole);
        drag(90, 40);
        click("btnResetView");
        const isReset = isSamePicture(picture(), whole);

        click("btnDonut");
        const donut = picture();
        drag(30, 20);
        click("btnZoomIn");
        const isTurned = !isSamePicture(picture(), donut);
        click("btnResetView");
        return { isLarger, isBack, isSmaller, isReset, isDonutReset: isTurned && isSamePicture(picture(), donut) };
    });
    report(seen.isLarger && seen.isSmaller, "the buttons zoom in and out");
    report(seen.isBack, "in and out again, everything looks as before");
    report(seen.isReset, "resetting the view shows the whole world again");
    report(seen.isDonutReset, "also as a donut");
}

export async function checkDonut(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=300`);
    const seen = await inPage(browser, ({ player, element, click, cells, useView }) => {
        const { viewPort, gl, drag, picture, isSamePicture, isClose } = useView();
        const square = picture();
        for (let i = 0; i < 100; i++) {
            player.step(1);
        }
        const expected = cells();
        click("btnResetWorld");
        player.step(300);
        const button = element("btnDonut");
        const labels = [button.textContent];
        click("btnDonut");
        labels.push(button.textContent);
        const front = picture();
        const isDrawn = gl.getError() == 0 && !isSamePicture(front, square);
        // the edge of the square is on both sides, -1 is the same as 1
        const isEdgeInFront = viewPort.focus.every(x => isClose(Math.abs(x), 1));
        const { tilt } = viewPort;
        drag(0, 20);
        const isTilted = viewPort.tilt > tilt && viewPort.center.every(x => x == 0);
        drag(30, 0);
        const isTurned = viewPort.center[0] < 0 && viewPort.center[1] == 0;
        const before = viewPort.tilt;
        drag(0, 30, { button: 2 });
        const isRolled = viewPort.center[1] > 0 && viewPort.tilt == before;
        for (let i = 0; i < 100; i++) {
            player.step(1);
            player.render();
        }
        const isSame = cells() == expected;
        click("btnDonut");
        labels.push(button.textContent);
        click("btnResetView");
        click("btnResetWorld");
        player.step(300);
        return { isLabeled: labels.join() == "🍩,⬛,🍩", isDrawn, isEdgeInFront, isTilted, isTurned, isRolled, isSame, isBack: isSamePicture(picture(), square) };
    });
    report(seen.isDrawn, "the donut is drawn");
    report(seen.isEdgeInFront, "what is opposite of the big bang faces us");
    report(seen.isLabeled, "the button shows where it leads to");
    report(seen.isTilted && seen.isTurned, "it can be turned and tilted");
    report(seen.isRolled, "and its skin rolled with the right button");
    report(seen.isSame, "the world on it is the same");
    report(seen.isBack, "and the square comes back unchanged");
}
