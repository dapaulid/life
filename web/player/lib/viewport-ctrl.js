/* jshint esversion: 6 */

const MIN_ZOOM = 0.02;
const MAX_ZOOM = 100;
const START_TILT = 0.9; // radians: the hole looks like a narrow eye, the big bang is right behind it
const MAX_TILT = Math.PI / 2; // from straight above to straight below
const RIGHT_BUTTON = 2;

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
class ViewportControl {

	constructor(canvas, onchange) {
		this.canvas = canvas;
		this.onchange = null; // set below

		this.center = [0, 0]; // the position in the middle of the picture
		this.zoomFactor = 1;
		this.isDonut = false;
		this.tilt = START_TILT; // only of the donut

		// state variables used during user operations
		this.lastPos = null; // of the mouse or finger while dragging
		this.isRolling = false; // the skin of the donut
		this.touchDistance = null;

		// state variables for observers
		this.inputHandled = false;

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

	reset() {
		this.center = [0, 0];
		this.zoomFactor = 1;
		this.tilt = START_TILT;
		this.canvas.width = this.canvas.clientWidth;
		this.canvas.height = this.canvas.clientHeight;
		this.changed();
	}

	// shows a rectangle as large as possible, the whole world goes from -1 to 1
	showRectangle(centerX, centerY, width, height) {
		const c = this.canvas;
		const m = Math.min(c.clientWidth, c.clientHeight);
		this.zoomFactor = Math.min(2 * c.clientWidth / (width * m), 2 * c.clientHeight / (height * m));
		this.moveTo(centerX, centerY);
	}

	zoom(factor) {
		this.zoomFactor = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoomFactor * factor));
		this.changed();
	}

	toggleDonut() {
		this.isDonut = !this.isDonut;
		this.canvas.classList.toggle('space', this.isDonut);
		this.changed();
	}

	// how large the picture of the world is, 1 fills the canvas
	get scale() {
		const c = this.canvas;
		const m = Math.min(c.clientWidth, c.clientHeight);
		return [m / c.clientWidth * this.zoomFactor, m / c.clientHeight * this.zoomFactor];
	}

	get matrix() {
		return m3.scaling(...this.scale);
	}

	// how far the world is rolled, as a share of its size
	get offset() {
		return this.center.map(x => x / 2);
	}

	// the position in the world at a point of the window, null outside of the picture
	positionAt(clientX, clientY) {
		const inPicture = this.fromPictureMiddle(clientX, clientY);
		if (inPicture.some(x => Math.abs(x) > 1)) {
			return null;
		}
		return inPicture.map((x, i) => wrapPosition(x + this.center[i]));
	}

	fromPictureMiddle(clientX, clientY) {
		const rect = this.canvas.getBoundingClientRect();
		const [scaleX, scaleY] = this.scale;
		return [
			((clientX - rect.left) / this.canvas.clientWidth * 2 - 1) / scaleX,
			((clientY - rect.top) / this.canvas.clientHeight * -2 + 1) / scaleY,
		];
	}

	moveTo(x, y) {
		this.center = [wrapPosition(x), wrapPosition(y)];
		this.changed();
	}

	startDragging(point, isRolling = false) {
		this.isRolling = isRolling;
		this.lastPos = this.fromPictureMiddle(point.clientX, point.clientY);
	}

	drag(point) {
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

	handleMouseMove(e) {
		if (this.lastPos) {
			this.drag(e);
		}
	}

	handleMouseUp() {
		this.lastPos = null;
	}

	handleMouseDown(e) {
		e.preventDefault();
		this.inputHandled = false;
		this.startDragging(e, e.button === RIGHT_BUTTON);
	}

	handleZoomEvent(clientX, clientY, factor) {
		const before = this.fromPictureMiddle(clientX, clientY);
		this.zoom(factor);
		if (!this.isDonut) {
			// what is under the mouse stays there
			const after = this.fromPictureMiddle(clientX, clientY);
			this.moveTo(this.center[0] + before[0] - after[0], this.center[1] + before[1] - after[1]);
		}
	}

	handleMouseWheel(e) {
		e.preventDefault();
		this.handleZoomEvent(e.clientX, e.clientY, Math.pow(2, e.deltaY * -0.005));
	}

	getTouchDistance(e) {
		const x = e.touches[0].clientX - e.touches[1].clientX;
		const y = e.touches[0].clientY - e.touches[1].clientY;
		return Math.sqrt(x*x + y*y);
	}

	handleTouchStart(e) {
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

	handleTouchEnd(e) {
		if (e.touches.length == 1) {
			// handle transition from multiple to single touch -> moving around
			this.startDragging(e.touches[0]);
		} else if (e.touches.length == 0) {
			this.lastPos = null;
		}
	}

	handleTouchMove(e) {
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

	handleResize() {
		const c = this.canvas;
		if (c.width != c.clientWidth || c.height != c.clientHeight) {
			// reset aspect ratio
			c.width = c.clientWidth;
			c.height = c.clientHeight;
			this.changed();
		}
	}

	changed() {
		this.inputHandled = true;
		if (this.onchange) {
			this.onchange();
		}
	}
}

// from -1 up to, but not including, 1
function wrapPosition(x) {
	return x - 2 * Math.floor((x + 1) / 2);
}
