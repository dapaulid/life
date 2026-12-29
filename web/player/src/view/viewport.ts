import * as donut from "./donut";
import * as m3 from "../gl/m3";

const MIN_ZOOM = 0.02;
const MAX_ZOOM = 100;
const START_TILT = 0.9; // radians: the hole looks like a narrow eye, the big bang is right behind it
const MAX_TILT = Math.PI / 2; // from straight above to straight below
const RIGHT_BUTTON = 2;
const MIN_DRAG_PIXELS = 4; // a hand is never quite still while it clicks

type Position = [x: number, y: number];
type Point = Pick<MouseEvent | Touch, "clientX" | "clientY">; // in the window

export interface Rectangle { // in pixels, from the lower left corner of the canvas
    left: number;
    bottom: number;
    width: number;
    height: number;
}

/**
 * Which part of the world we look at, by mouse or touch.
 *
 * The world wraps around, so it has no edge and no fixed middle. Dragging does
 * not move the picture but rolls the world: what leaves on one side comes back
 * on the other. Positions go from -1 to 1, (0, 0) is the big bang.
 *
 * As a donut, dragging turns and tilts it. With the right button, its skin rolls
 * instead, also through the hole.
 */
export class ViewportControl {
    center: Position = [0, 0]; // the position in the middle of the picture
    zoomFactor = 1;
    isDonut = false;
    tilt = START_TILT; // only of the donut

    // state variables for observers
    inputHandled = false;
    // While it goes with a thing, zooming keeps the middle in place. Dragging ends it.
    isCarried = false;

    private readonly canvas: HTMLCanvasElement;
    private readonly onchange: (() => void) | null = null;
    private readonly onDrag: () => void;

    // state variables used during user operations
    private lastPos: Position | null = null; // of the mouse or finger while dragging
    private dragStart: Point | null = null; // until it is far enough to be no click
    private isRolling = false; // the skin of the donut
    private touchDistance = 0;

    constructor(canvas: HTMLCanvasElement, onchange: () => void, onDrag: () => void) {
        this.canvas = canvas;
        this.onDrag = onDrag;

        // setup event listeners
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        window.addEventListener('mousemove', this.handleMouseMove.bind(this));
        window.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('contextmenu', e => {
            if (this.isDonut) {
                e.preventDefault(); // the right button is needed
            }
        });
        this.canvas.addEventListener('wheel', this.handleMouseWheel.bind(this));
        window.addEventListener('resize', this.handleResize.bind(this));

        // touch related
        this.canvas.addEventListener('touchstart', this.handleTouchStart.bind(this));
        this.canvas.addEventListener('touchend', this.handleTouchEnd.bind(this));
        this.canvas.addEventListener('touchmove', this.handleTouchMove.bind(this));

        // go to initial state
        this.reset();

        // set callback last to not trigger a change during initial reset
        this.onchange = onchange;
    }

    reset(): void {
        this.center = [0, 0];
        this.zoomFactor = 1;
        this.tilt = START_TILT;
        this.canvas.width = this.canvas.clientWidth;
        this.canvas.height = this.canvas.clientHeight;
        this.changed();
    }

    // shows a rectangle as large as possible, the whole world goes from -1 to 1
    showRectangle(centerX: number, centerY: number, width: number, height: number): void {
        const c = this.canvas;
        const m = Math.min(c.clientWidth, c.clientHeight);
        this.zoomFactor = Math.min(2 * c.clientWidth / (width * m), 2 * c.clientHeight / (height * m));
        this.moveTo(centerX, centerY);
    }

    zoom(factor: number): void {
        this.zoomFactor = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoomFactor * factor));
        this.changed();
    }

    toggleDonut(): void {
        this.isDonut = !this.isDonut;
        this.changed();
    }

    // how large the picture of the world is, 1 fills the canvas
    get scale(): Position {
        const c = this.canvas;
        const m = Math.min(c.clientWidth, c.clientHeight);
        return [m / c.clientWidth * this.zoomFactor, m / c.clientHeight * this.zoomFactor];
    }

    get matrix(): m3.Matrix3 {
        return m3.scaling(...this.scale);
    }

    // how far the world is rolled, as a share of its size
    get offset(): Position {
        return [this.center[0] / 2, this.center[1] / 2];
    }

    // the position in the world at a point of the window, null outside of the picture
    positionAt(clientX: number, clientY: number): Position | null {
        const [x, y] = this.fromPictureMiddle(clientX, clientY);
        if (Math.abs(x) > 1 || Math.abs(y) > 1) {
            return null;
        }
        return [wrapPosition(x + this.center[0]), wrapPosition(y + this.center[1])];
    }

    private fromPictureMiddle(clientX: number, clientY: number): Position {
        const rect = this.canvas.getBoundingClientRect();
        const [scaleX, scaleY] = this.scale;
        return [
            ((clientX - rect.left) / this.canvas.clientWidth * 2 - 1) / scaleX,
            ((clientY - rect.top) / this.canvas.clientHeight * -2 + 1) / scaleY,
        ];
    }

    moveTo(x: number, y: number): void {
        this.center = [wrapPosition(x), wrapPosition(y)];
        this.changed();
    }

    // like moveTo(), but not done by the user, and while the picture is drawn
    carryTo(x: number, y: number): void {
        this.center = [wrapPosition(x), wrapPosition(y)];
    }

    // Where a part of the world is in the picture. All in positions, x and y are its middle.
    findRectangle(x: number, y: number, width: number, height: number): Rectangle {
        const { canvas, scale } = this;
        const [pixelsX, pixelsY] = [scale[0] * canvas.width / 2, scale[1] * canvas.height / 2];
        return {
            left: canvas.width / 2 + (wrapPosition(x - this.center[0]) - width / 2) * pixelsX,
            bottom: canvas.height / 2 + (wrapPosition(y - this.center[1]) - height / 2) * pixelsY,
            width: width * pixelsX,
            height: height * pixelsY,
        };
    }

    private startDragging(point: Point, isRolling = false): void {
        this.isRolling = isRolling;
        this.dragStart = point;
        this.lastPos = this.fromPictureMiddle(point.clientX, point.clientY);
    }

    private drag(point: Point): void {
        if (!this.lastPos) {
            return;
        }
        if (this.dragStart) {
            const { clientX, clientY } = this.dragStart;
            if (Math.hypot(point.clientX - clientX, point.clientY - clientY) < MIN_DRAG_PIXELS) {
                return;
            }
            this.dragStart = null;
            this.onDrag();
        }
        const pos = this.fromPictureMiddle(point.clientX, point.clientY);
        let [dx, dy] = [pos[0] - this.lastPos[0], pos[1] - this.lastPos[1]];
        this.lastPos = pos;
        if (this.isDonut) {
            // the front should follow the mouse
            const [perX, perY] = donut.frontSpeed(this.tilt);
            dx /= perX;
            if (this.isRolling) {
                dy /= perY;
            } else {
                this.tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, this.tilt - dy));
                dy = 0;
            }
        }
        this.moveTo(this.center[0] - dx, this.center[1] - dy);
    }

    private handleMouseMove(e: MouseEvent): void {
        this.drag(e);
    }

    private handleMouseUp(): void {
        this.lastPos = null;
    }

    private handleMouseDown(e: MouseEvent): void {
        e.preventDefault();
        this.inputHandled = false;
        this.startDragging(e, e.button === RIGHT_BUTTON);
    }

    private handleZoomEvent(clientX: number, clientY: number, factor: number): void {
        const before = this.fromPictureMiddle(clientX, clientY);
        this.zoom(factor);
        if (!this.isDonut && !this.isCarried) {
            // what is under the mouse stays there
            const after = this.fromPictureMiddle(clientX, clientY);
            this.moveTo(this.center[0] + before[0] - after[0], this.center[1] + before[1] - after[1]);
        }
    }

    private handleMouseWheel(e: WheelEvent): void {
        e.preventDefault();
        this.handleZoomEvent(e.clientX, e.clientY, Math.pow(2, e.deltaY * -0.005));
    }

    private getTouchDistance(e: TouchEvent): number {
        const x = e.touches[0].clientX - e.touches[1].clientX;
        const y = e.touches[0].clientY - e.touches[1].clientY;
        return Math.sqrt(x*x + y*y);
    }

    private handleTouchStart(e: TouchEvent): void {
        this.inputHandled = false;
        if (e.touches.length > 1) {
            // handle multiple touch -> pinch zooming
            // Save current finger distance
            this.touchDistance = this.getTouchDistance(e);
        } else {
            // handle single touch -> moving around
            this.startDragging(e.touches[0]);
        }
    }

    private handleTouchEnd(e: TouchEvent): void {
        if (e.touches.length == 1) {
            // handle transition from multiple to single touch -> moving around
            this.startDragging(e.touches[0]);
        } else if (e.touches.length == 0) {
            this.lastPos = null;
        }
    }

    private handleTouchMove(e: TouchEvent): void {
        e.preventDefault(); // Stop the window from moving
        if (e.touches.length > 1) {
            // handle multiple touch -> pinch zooming
            // get current finger distance
            const oldTouchDistance = this.touchDistance;
            this.touchDistance = this.getTouchDistance(e);
            // zoom into center
            const clientX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
            const clientY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
            // zoom is proportional to change
            this.handleZoomEvent(clientX, clientY, Math.abs(this.touchDistance / oldTouchDistance));
        } else {
            // handle single touch -> moving around
            this.drag(e.touches[0]);
        }
    }

    handleResize(): void {
        const c = this.canvas;
        if (c.width != c.clientWidth || c.height != c.clientHeight) {
            // reset aspect ratio
            c.width = c.clientWidth;
            c.height = c.clientHeight;
            this.changed();
        }
    }

    private changed(): void {
        this.inputHandled = true;
        if (this.onchange) {
            this.onchange();
        }
    }
}

// from -1 up to, but not including, 1
function wrapPosition(x: number): number {
    return x - 2 * Math.floor((x + 1) / 2);
}
