import * as glx from "../gl/glx";
import { DONUT_FRAG, DONUT_VERT } from "../shaders/donut";
import { stopwatch } from "../stopwatch";
import * as donut from "./donut";
import { type Area, ViewportControl } from "./viewport";

type Vector4 = [x: number, y: number, z: number, w: number];

const FRAME_MARGIN = 4; // pixels between a thing and the frame around it
const FRAME_MIN_SIZE = 16; // pixels, or nobody finds a tiny thing

// Draws the world on the canvas, as a square or as a donut.
export class Renderer {
    readonly viewPort: ViewportControl; // for zooming and moving
    private readonly gl: glx.GlxContext;
    private readonly canvas: HTMLCanvasElement;
    private readonly squareProgram: glx.ProgramState;
    private readonly donutProgram: glx.ProgramState;
    private readonly getTexture: () => WebGLTexture;
    private readonly aim: () => Area | null;
    private request: number | null = null; // for the next frame
    private frameCount = 0;

    // getTexture: the cells to draw, as they are at this moment
    // aim: may move the view before it is drawn, returns what gets a frame
    constructor(gl: glx.GlxContext, canvas: HTMLCanvasElement, squareProgram: glx.ProgramState,
        getTexture: () => WebGLTexture, aim: () => Area | null, onDrag: () => void) {
        this.gl = gl;
        this.canvas = canvas;
        this.squareProgram = squareProgram;
        this.getTexture = getTexture;
        this.aim = aim;
        gl.getExtension('OES_standard_derivatives'); // for the shader of the donut
        this.donutProgram = glx.createProgram(gl, DONUT_VERT, DONUT_FRAG);
        glx.setAttributes(gl, { a_corner: donut.mesh() });
        this.viewPort = new ViewportControl(canvas, () => this.requestRender(), onDrag);
    }

    // draws before the next repaint, however often it is called until then
    requestRender(): void {
        if (this.request != null) {
            return;
        }
        this.request = requestAnimationFrame(() => {
            // allow further render requests, also by render() itself
            this.request = null;
            stopwatch.time("draw", () => this.render());
            this.frameCount++;
        });
    }

    render(): void {
        const { gl, canvas } = this;
        // call resize handler for viewport,
        // as clientWIdth/height may sporadically change without resize event
        this.viewPort.handleResize();
        const framed = this.aim();

        gl.viewport(0, 0, canvas.width, canvas.height);

        //draw to canvas
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (this.viewPort.isDonut) {
            this.drawDonut(framed);
        } else {
            this.drawSquare();
            if (framed) {
                this.drawFrame(framed);
            }
        }
    }

    // how many frames there were since the last call
    takeFrameCount(): number {
        const count = this.frameCount;
        this.frameCount = 0;
        return count;
    }

    private drawSquare(): void {
        const { gl } = this;
        glx.useProgram(gl, this.squareProgram);
        glx.setUniforms(gl, {
            u_tick    : false,
            u_matrix  : this.viewPort.matrix,
            u_offset  : this.viewPort.offset,
            u_world   : this.getTexture(),
        });
        glx.draw(gl);
    }

    // One pixel wide, just outside of what it shows. Never over it: a cell is a cell.
    private drawFrame(area: Area): void {
        const { gl } = this;
        const framed = this.viewPort.findRectangle(area);
        const [left, width] = widen(framed.left, framed.width);
        const [bottom, height] = widen(framed.bottom, framed.height);
        gl.enable(gl.SCISSOR_TEST);
        gl.clearColor(1, 1, 1, 1);
        for (const [x, y, sideWidth, sideHeight] of [
            [left, bottom, width, 1], [left, bottom + height - 1, width, 1],
            [left, bottom, 1, height], [left + width - 1, bottom, 1, height],
        ]) {
            gl.scissor(x, y, sideWidth, sideHeight);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }
        gl.disable(gl.SCISSOR_TEST);
    }

    private drawDonut(framed: Area | null): void {
        const { gl } = this;
        const { offset, scale, tilt, lift } = this.viewPort;
        glx.useProgram(gl, this.donutProgram);
        glx.setUniforms(gl, {
            u_offset  : offset,
            u_scale   : scale,
            u_tilt    : tilt,
            u_tube    : donut.TUBE,
            u_distance: donut.DISTANCE,
            u_size    : donut.SIZE,
            u_lift    : lift,
            u_frame   : framed ? this.frameOnDonut(framed) : [0, 0, -1, -1],
            u_world   : this.getTexture(),
        });
        gl.enable(gl.DEPTH_TEST);
        gl.clearColor(0, 0, 0, 0); // space shines through, see main.css
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        glx.draw(gl);
        gl.disable(gl.DEPTH_TEST);
    }

    // It is drawn on the skin, so it only has the usual distance where the donut faces us.
    private frameOnDonut({ x, y, width, height }: Area): Vector4 {
        const { scale, tilt } = this.viewPort;
        const pixel = 2 / (donut.facingSpot(tilt).width * scale[0] * this.canvas.width); // share of the world
        const halfOf = (length: number) =>
            Math.max(length / 4 + FRAME_MARGIN * pixel, FRAME_MIN_SIZE / 2 * pixel);
        return [(x + 1) / 2, (y + 1) / 2, halfOf(width), halfOf(height)];
    }
}

// whole pixels
function widen(start: number, length: number): [start: number, length: number] {
    const wide = Math.max(length + 2 * FRAME_MARGIN, FRAME_MIN_SIZE);
    return [Math.round(start + (length - wide) / 2), Math.round(wide)];
}
