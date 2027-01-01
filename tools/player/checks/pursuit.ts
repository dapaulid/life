// Following a single thing, and the view that goes with it.

import type { Browser } from "../browser.ts";
import { inPage } from "../page.ts";
import { PLAYER } from "../paths.ts";
import { linkTo, type RecordedWorld } from "../recording.ts";
import type { Report } from "../report.ts";
import { MARK_SPEED } from "./marks.ts";

type Box = [left: number, bottom: number, width: number, height: number];

// With things made by hand, as in checkKinds().
export async function checkPursuit(browser: Browser, report: Report): Promise<void> {
    await browser.open(PLAYER);
    const seen = await inPage(browser, ({ player, packAlive }) => {
        const SIZE = 128;
        const draw = (boxes: Box[]) => {
            const state = new Uint32Array(SIZE * SIZE);
            for (const [left, bottom, width, height] of boxes) {
                for (let i = 0; i < width * height; i++) {
                    const x = left + i % width, y = bottom + Math.floor(i / width);
                    state[(x & (SIZE - 1)) + (y & (SIZE - 1)) * SIZE] = 0x01FFFFFF;
                }
            }
            return packAlive(state);
        };
        // follows the thing at this cell from tick 0 on
        const follow = (boxesAt: (tick: number) => Box[], column: number, row: number) => {
            const follower = new player.ThingFollower(SIZE, 0, draw(boxesAt(0)));
            const id = follower.findNear(column, row, 2) ?? NaN;
            const pursuit = new player.Pursuit(follower, SIZE, id, [column, row]);
            let now = 0;
            const goTo = (tick: number) => {
                while (now < tick) {
                    follower.advance(++now, draw(boxesAt(now)));
                    pursuit.advance();
                }
            };
            const goBack = (snapshot: ReturnType<typeof follower.snapshot>) => {
                follower.goTo(snapshot);
                now = snapshot.tick;
                pursuit.jump();
            };
            const settle = () => pursuit.moveView(performance.now() + 60000); // it glides for a moment
            const text = () => {
                const { doing, cells, age, event } = pursuit.describe(now) ?? { doing: "" };
                return [doing, cells, age, event].filter(part => part).join(", ");
            };
            return { follower, pursuit, goTo, goBack, settle, text };
        };
        const apart = (a: number, b: number) => Math.abs((a - b + 1.5 * SIZE) % SIZE - SIZE / 2);

        // up and to the right, around the world
        const mover = follow(tick => [[100 + tick, 100 + tick, 2, 1], [20, 60, 3, 3]], 100, 100);
        const start = mover.pursuit.moveView(performance.now());
        mover.settle();
        let farthest = 0;
        for (let tick = 1; tick <= 100; tick++) {
            mover.goTo(tick);
            const [x, y] = mover.settle();
            farthest = Math.max(farthest, tick < 60 ? 0 : apart(x, 101 + tick), tick < 60 ? 0 : apart(y, 100.5 + tick));
        }

        // it changes its width by 6 cells all the time, the view should hardly notice
        const shaker = follow(tick => [[40, 40, tick % 2 == 0 ? 4 : 10, 4]], 41, 41);
        const xs = Array.from({ length: 100 }, (_, i) => {
            shaker.goTo(i + 1);
            return shaker.settle()[0];
        }).slice(60);

        // a small thing touches a large one at tick 20
        const joining = follow(tick => [[60, 60, 6, 6], [Math.max(66, 86 - tick), 60, 2, 2]], 86, 60);
        joining.goTo(10);
        const early = joining.follower.snapshot(), earlyText = joining.text();
        joining.goTo(30);
        const joinedText = joining.text(), joinedBox = joining.pursuit.box;
        joining.goBack(early);
        const textInPast = joining.text();
        joining.goTo(30);
        const isJoinedAgain = joining.text() == joinedText;

        // falls apart at tick 10, into 4 and 12 cells
        const splitting = follow(tick => tick < 10 ? [[40, 40, 8, 2]] : [[40 - tick + 9, 40, 2, 2], [42, 40, 6, 2]], 40, 40);
        splitting.goTo(20);
        const larger = splitting.pursuit.box;

        const dying = follow(tick => tick < 20 ? [[50, 50, 2, 2]] : [], 50, 50);
        dying.goTo(5);
        const alive = dying.follower.snapshot();
        const before = dying.settle();
        dying.goTo(40);
        const dead = { text: dying.text(), box: dying.pursuit.box, place: dying.settle() };
        dying.goBack(alive);
        const isAliveAgain = dying.pursuit.box != null && dying.text().endsWith("5 ticks old");

        // the full area comes closer to what is in its hole
        const around = (hole: number): Box[] => [[0, 0, 64 - hole, SIZE], [64 + hole, 0, 64 - hole, SIZE],
            [0, 0, SIZE, 64 - hole], [0, 64 + hole, SIZE, 64 - hole]];
        const swallowed = follow(tick => [...around(Math.max(2, 30 - tick)), [63, 63, 2, 2]], 63, 63);
        swallowed.goTo(40);

        const near = new player.ThingFollower(SIZE, 0, draw([...around(40), [60, 60, 1, 1], [70, 60, 1, 1]]));
        const [left, right] = [near.findNear(60, 60, 0), near.findNear(70, 60, 0)];
        return {
            startsHere: apart(start[0], 100) < 1 && apart(start[1], 100) < 1,
            farthest, tremble: Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i]))), moverText: mover.text(),
            earlyText, joinedText, joinedBox, textInPast, isJoinedAgain, larger, dead, before, isAliveAgain,
            swallowedText: swallowed.text(),
            isNearest: left != null && right != null && left != right &&
                near.findNear(64, 60, 6) == left && near.findNear(66, 60, 6) == right &&
                near.findNear(65, 70, 4) == null && near.findNear(20, 60, 4) == null,
        };
    });
    report(seen.isNearest, "a click finds the closest thing, but nothing far away and not the full area");
    report(seen.startsHere && seen.farthest < 0.5, "the view stays with what moves, also across the edge");
    report(seen.tremble < 0.13, "and is calm when a large body changes its shape");
    report(seen.moverText == "moving up right, 2 cells, 100 ticks old", "it says what a thing does");
    report(seen.earlyText == "moving left, 4 cells, 10 ticks old" && seen.joinedBox?.width == 8 &&
        /^resting, 40 cells, 30 ticks old, joined at tick \d+$/.test(seen.joinedText),
        "what becomes part of a larger thing is followed there");
    report(seen.isJoinedAgain && seen.textInPast == "resting, 36 cells, 10 ticks old", "also after going back");
    report(seen.larger?.width == 6, "when it falls apart, the larger part is followed");
    report(seen.dead.text == "dead, 20 ticks old, died at tick 20" && seen.dead.box == null &&
        seen.dead.place.join() == seen.before.join(), "where it died, the view stops");
    report(seen.isAliveAgain, "it lives again after going back");
    report(/^in the full area, \d+ ticks old, vanished at tick \d+$/.test(seen.swallowedText),
        "nobody follows the full area");
}

// With the mouse, in a real world.
export async function checkClicks(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=300`);
    const seen = await inPage(browser, (page, { size, markSpeed }) => {
        const { player, element, click, choose, tickTo } = page;
        const { viewPort, canvas, side, mouse, drag, picture, middleX, middleY } = page.useView();
        const settle = () => {
            player.render();
            player.pursuit?.moveView(performance.now() + 60000);
            player.render();
        };
        const text = () => {
            player.updateStatus();
            const parts = ["outDoing", "outCells", "outAge", "outEvent"].map(id => element(id).value);
            return element("thing").hidden ? "" : parts.filter(part => part).join(", ");
        };
        const wrap = (cells: number) => ((cells % size) + 1.5 * size) % size - size / 2; // around 0
        const clickCell = (column: number, row: number) => {
            const pixels = side * viewPort.zoomFactor / size;
            const x = Math.round(wrap(column + 0.5 - (viewPort.center[0] + 1) / 2 * size) * pixels);
            const y = -Math.round(wrap(row + 0.5 - (viewPort.center[1] + 1) / 2 * size) * pixels);
            for (const type of ["mousedown", "mouseup", "click"]) {
                mouse(type, x, y);
            }
        };
        choose("rngSpeed", markSpeed);
        const state = () => player.getCurrentState().join();
        const untouched = state();
        const follower = new player.ThingFollower(size, 0, page.packAlive(player.getCurrentState()));
        const ids = page.idsOf(follower, size);
        let chosen = 0; // a cell of the thing
        const clickThing = () => clickCell(chosen % size, Math.floor(chosen / size));
        const empty = ids.findIndex((_, i) =>
            follower.findNear(i % size, Math.floor(i / size), 8) == null);

        const isFreeAtFirst = player.pursuit == null && text() == "";
        // one that moves, otherwise nobody would notice when the view stays behind
        const firstCells = [...new Set(ids)].filter(id => id != 0).map(id => ids.indexOf(id));
        for (chosen of firstCells) {
            clickThing();
            if (text().startsWith("moving ")) {
                break;
            }
            click("btnResetView");
        }
        const isChosen = /^moving .* ticks old$/.test(text());
        settle();
        const distance = () => {
            const box = player.pursuit?.box;
            return box ? Math.hypot(wrap(box.x - (viewPort.center[0] + 1) / 2 * size),
                wrap(box.y - (viewPort.center[1] + 1) / 2 * size)) : NaN;
        };
        const isInMiddle = distance() < 0.1;
        for (let i = 0; i < 3; i++) {
            click("btnZoomIn");
        }
        const zoomed = viewPort.center.join();
        canvas.dispatchEvent(new WheelEvent("wheel", { clientX: middleX + 50, clientY: middleY + 30, deltaY: -100 }));
        const isMiddleKept = viewPort.center.join() == zoomed;

        // the frame is all that disappears when we let the thing go
        const framed = picture();
        clickCell(empty % size, Math.floor(empty / size));
        const isLetGo = player.pursuit == null && text() == "";
        const plain = picture();
        const changed: [x: number, y: number][] = [];
        let isWhite = true;
        for (let i = 0; i < side * side; i++) {
            const pixel = [0, 1, 2].map(c => framed[4 * i + c]);
            if (pixel.some((value, c) => value != plain[4 * i + c])) {
                changed.push([i % side, Math.floor(i / side)]);
                isWhite &&= pixel.every(value => value == 255);
            }
        }
        const range = (axis: 0 | 1) => {
            const values = changed.map(pixel => pixel[axis]);
            return [Math.min(...values), Math.max(...values)];
        };
        const [[left, right], [bottom, top]] = [range(0), range(1)];
        const isFrame = changed.length > 0.9 * 2 * (right - left + top - bottom) && isWhite &&
            changed.every(([x, y]) => x == left || x == right || y == bottom || y == top) &&
            Math.abs(left + right - side) <= 3 && Math.abs(bottom + top - side) <= 3;

        click("btnResetView");
        clickThing();
        mouse("mousedown", 0, 0);
        mouse("mousemove", 12, 9); // the hand is in a hurry
        mouse("mouseup", 12, 9);
        const isStillChosen = player.pursuit != null;
        drag(30, 20);
        const isDragged = isStillChosen && player.pursuit == null;
        clickThing();
        mouse("mousedown", 0, 0);
        for (const end = performance.now() + 300; performance.now() < end;);
        mouse("mousemove", 5, 3); // slowly, so it is meant
        mouse("mouseup", 5, 3);
        const isSlowDrag = player.pursuit == null;
        const isUntouched = state() == untouched;

        // the thing goes on while the button is down
        const chase = (ticksBefore: number, ticksWhile: number, x = 0) => {
            click("btnResetWorld");
            click("btnResetView");
            choose("cbxColors", "kinds");
            viewPort.zoom(8);
            viewPort.moveTo((chosen % size + 0.5) / size * 2 - 1, (Math.floor(chosen / size) + 0.5) / size * 2 - 1);
            tickTo(300 + ticksBefore);
            mouse("mousedown", x, 0);
            tickTo(player.world.tick + ticksWhile);
            mouse("mouseup", x, 0);
            mouse("click", x, 0);
            tickTo(330);
            return JSON.stringify(player.pursuit?.box ?? null);
        };
        const atOnce = chase(0, 0);
        const isPressed = atOnce != "null" && chase(0, 30) == atOnce && chase(30, 0) != atOnce;
        const isNearEnough = chase(0, 0, 50) == atOnce; // pixels beside it, 4 cells
        choose("cbxColors", "ancestry");

        // going on with and without following gives the same, also the colors of ancestry
        const isSame = ["ancestry", "kinds"].map(mode => {
            const run = (isFollowing: boolean) => {
                click("btnResetWorld");
                click("btnResetView");
                choose("cbxColors", mode);
                tickTo(300);
                if (isFollowing) {
                    clickThing();
                }
                const isRight = (player.pursuit != null) == isFollowing;
                tickTo(360);
                return isRight ? state() : "";
            };
            const without = run(false);
            return without != "" && run(true) == without;
        });
        const pursuit = player.pursuit;
        const place = () => pursuit?.box ?? { x: NaN, y: NaN };
        const isClose = (cells: number) => {
            settle();
            return distance() < cells;
        };
        const later = place();
        const isCarried = isClose(1);
        click("btnPreviousMark");
        const isElsewhere = Math.hypot(wrap(place().x - later.x), wrap(place().y - later.y)) > 2;
        const isBack = player.world.tick < 360 && isElsewhere && player.pursuit == pursuit && isClose(0.1);
        choose("cbxColors", "ancestry");
        tickTo(360);
        // it learns the speed again, and is a little behind at first
        const isKeptByColors = player.pursuit == pursuit && isClose(2) &&
            place().x == later.x && place().y == later.y;
        click("btnResetWorld");
        return {
            isFreeAtFirst, isChosen, isInMiddle, isMiddleKept, isLetGo, isFrame, isDragged, isSlowDrag, isPressed, isNearEnough, isUntouched,
            isSame, isCarried, isBack, isKeptByColors, isGone: player.pursuit == null && text() == "",
        };
    }, { size: world.size, markSpeed: MARK_SPEED });
    report(seen.isFreeAtFirst && seen.isChosen, "a click on a thing follows it and tells about it");
    report(seen.isNearEnough, "also a click some cells beside it");
    report(seen.isPressed, "what counts is where it was when the button went down");
    report(seen.isInMiddle && seen.isMiddleKept, "it is in the middle, also when zooming");
    report(seen.isCarried, "and stays there while the world goes on");
    report(seen.isFrame, "with a thin frame around it, and nothing else");
    report(seen.isLetGo && seen.isDragged && seen.isSlowDrag && seen.isGone, "a click beside it, dragging or another world lets it go");
    report(seen.isUntouched && seen.isSame.every(isSame => isSame), "following does not touch cells and colors");
    report(seen.isBack && seen.isKeptByColors, "it is still followed after going back, and in other colors");
}

export async function checkDonutClicks(browser: Browser, report: Report, world: RecordedWorld): Promise<void> {
    await browser.open(`${linkTo(world)}&tick=300`);
    const seen = await inPage(browser, (page, size) => {
        const { player, click, choose, check, tickTo, isAlive, cells, useView } = page;
        const { viewPort, side, mouse, drag, picture, middleX, middleY } = useView();
        check("cbxFade", false); // only living cells have a color
        choose("cbxColors", "kinds"); // much faster than to begin following with each click
        player.step(1);
        const toCell = (position: number) => (position + 1) / 2 * size;
        const wrap = (cells: number) => ((cells % size) + 1.5 * size) % size - size / 2; // around 0
        const settle = () => {
            player.render();
            player.pursuit?.moveView(performance.now() + 60000);
            viewPort.carryTo(...viewPort.focus, performance.now() + 60000);
            player.render();
        };
        // How often it is wrong: near 0 if the picture fits, above 1 with a mistake in the geometry.
        // Is there a living cell where the picture is bright? x and y from the middle, up
        const countErrors = () => {
            const state = player.getCurrentState(), pixels = picture();
            let errors = 0, living = 0;
            for (let y = -side / 2 + 5; y < side / 2; y += 3) {
                for (let x = -side / 2 + 5; x < side / 2; x += 3) {
                    const i = 4 * (x + side / 2 + (y + side / 2) * side);
                    const position = viewPort.positionAt(middleX + x + 0.5, middleY - y - 0.5);
                    if (!position) {
                        errors += Number(pixels[i + 3] == 255); // space is transparent
                        continue;
                    }
                    // the edges of cells are blurred
                    if (position.some(p => Math.abs(toCell(p) % 1 - 0.5) > 0.35)) {
                        continue;
                    }
                    const [column, row] = position.map(p => Math.floor(toCell(p)) & (size - 1));
                    const isLiving = isAlive(state[column + row * size]);
                    living += Number(isLiving);
                    errors += Number(isLiving != Math.max(...pixels.subarray(i, i + 3)) > 60);
                }
            }
            return living > 20 ? errors / living : 1;
        };
        const chooseThing = () => {
            for (let y = -100; y > -190; y -= 10) {
                for (let x = -60; x <= 60; x += 10) {
                    for (const type of ["mousedown", "mouseup", "click"]) {
                        mouse(type, x, -y);
                    }
                    if (player.pursuit) {
                        return viewPort.positionAt(middleX + x, middleY - y);
                    }
                }
            }
            return null;
        };
        const frameSpot = () => { // where the frame is in the picture
            const withFrame = picture();
            const box = player.pursuit?.box;
            const spot = { x: 0, y: 0, count: 0, box };
            const pursuit = player.pursuit;
            if (!pursuit) {
                return spot;
            }
            Object.defineProperty(pursuit, "box", { value: null, configurable: true });
            const without = picture();
            Reflect.deleteProperty(pursuit, "box");
            for (let i = 0; i < side * side; i++) {
                if ([0, 1, 2].some(c => withFrame[4 * i + c] - without[4 * i + c] > 40)) {
                    spot.x += i % side - side / 2;
                    spot.y += Math.floor(i / side) - side / 2;
                    spot.count++;
                }
            }
            return { ...spot, x: spot.x / spot.count, y: spot.y / spot.count };
        };

        click("btnDonut");
        viewPort.moveTo(1, 1); // the big bang in front
        viewPort.zoom(4);
        const errors = [countErrors()];
        viewPort.moveTo(0.8, 1.025); // where many cells live
        viewPort.tilt = 0.4;
        errors.push(countErrors());
        click("btnResetView");
        viewPort.moveTo(1, 1);
        errors.push(viewPort.positionAt(middleX + side / 2 - 2, middleY + side / 2 - 2) ? 1 : 0);

        const untouched = cells();
        const from = [...viewPort.focus];
        const clicked = chooseThing();
        const isChosen = clicked != null && player.pursuit != null;
        const start = player.pursuit?.moveView(performance.now()) ?? [NaN, NaN];
        const isGliding = start.every((x, i) => Math.abs(wrap(x - toCell(from[i]))) < size / 8);
        settle();
        const isFacing = () => {
            const box = player.pursuit?.box;
            return box != null && [box.x, box.y].every((x, i) => Math.abs(wrap(x - toCell(viewPort.focus[i]))) < 2);
        };
        const isInFront = isFacing();
        const spot = frameSpot();
        viewPort.zoom(3);
        settle();
        const zoomed = frameSpot();
        errors.push(countErrors());
        // both in pixels; the middle of all lines is only roughly the middle of the thing
        const isPlaceKept = spot.count > 30 && zoomed.count > 30 && Math.abs(spot.x) < 5 && Math.abs(zoomed.x) < 15 &&
            Math.abs(zoomed.y - spot.y) < 15 && spot.y < -50;

        // already zoomed in when the click comes: the picture must not jump either
        click("btnResetView");
        viewPort.zoom(2);
        player.render();
        drag(40, 0);
        player.render();
        // the way must begin with the click, not when it last followed something
        for (const end = performance.now() + 700; performance.now() < end;);
        chooseThing();
        player.render();
        const lifts = [viewPort.lift];
        settle();
        lifts.push(viewPort.lift);
        const isLiftGliding = player.pursuit != null && lifts[1] < -0.1 && lifts[0] > lifts[1] / 2;

        const { tilt } = viewPort, pursuit = player.pursuit;
        drag(3, 40);
        settle();
        const isTilted = viewPort.tilt != tilt && player.pursuit == pursuit && isFacing();
        tickTo(player.world.tick + 30);
        const isUntouchedWorld = cells() != untouched;
        const isLetGo = [() => drag(40, 3), () => drag(0, 40, { button: 2 }), () => {
            for (const type of ["mousedown", "mouseup", "click"]) {
                mouse(type, side / 2 - 2, side / 2 - 2); // space
            }
        }].map(letGo => {
            click("btnResetView");
            player.render();
            chooseThing();
            settle();
            const hadOne = player.pursuit != null;
            letGo();
            return hadOne && player.pursuit == null;
        });
        return {
            errors, isChosen, isGliding, isLiftGliding, isInFront, isPlaceKept, isTilted, isLetGo,
            isRunning: isUntouchedWorld && player.gl.getError() == 0,
        };
    }, world.size);
    report(seen.errors.every(share => share < 0.6), "on the donut, the player knows which cell is under the mouse");
    report(seen.isChosen && seen.isGliding && seen.isLiftGliding && seen.isInFront, "a thing that was clicked on glides to the front");
    report(seen.isPlaceKept, "with a frame on the skin, and stays there when zooming");
    report(seen.isTilted && seen.isRunning, "the donut can be tilted without letting it go");
    report(seen.isLetGo.every(isLetGo => isLetGo), "turning, rolling or a click into space lets it go");
}
