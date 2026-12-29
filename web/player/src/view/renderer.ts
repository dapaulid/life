import * as glx from "../gl/glx";
import { DONUT_FRAG, DONUT_VERT } from "../shaders/donut";
import * as donut from "./donut";
import { ViewportControl } from "./viewport";

// Draws the world on the canvas, as a square or as a donut.
export class Renderer {
    readonly viewPort: ViewportControl; // for zooming and moving
    private readonly gl: glx.GlxContext;
    private readonly canvas: HTMLCanvasElement;
    private readonly squareProgram: glx.ProgramState;
    private readonly donutProgram: glx.ProgramState;
    private readonly getTexture: () => WebGLTexture;
    private request: number | null = null; // for the next frame
    private frameCount = 0;

    // getTexture: the cells to draw, as they are at this moment
    constructor(gl: glx.GlxContext, canvas: HTMLCanvasElement, squareProgram: glx.ProgramState,
        getTexture: () => WebGLTexture) {
        this.gl = gl;
        this.canvas = canvas;
        this.squareProgram = squareProgram;
        this.getTexture = getTexture;
        gl.getExtension('OES_standard_derivatives'); // for the shader of the donut
        this.donutProgram = glx.createProgram(gl, DONUT_VERT, DONUT_FRAG);
        glx.setAttributes(gl, { a_corner: donut.mesh() });
        this.viewPort = new ViewportControl(canvas, () => this.requestRender());
    }

    // draws before the next repaint, however often it is called until then
    requestRender(): void {
        if (this.request != null) {
            return;
        }
        this.request = requestAnimationFrame(() => {
            this.render();
            this.frameCount++;
            // allow further render requests
            this.request = null;
        });
    }

    render(): void {
        const { gl, canvas } = this;
        // call resize handler for viewport,
        // as clientWIdth/height may sporadically change without resize event
        this.viewPort.handleResize();

        gl.viewport(0, 0, canvas.width, canvas.height);

        //draw to canvas
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (this.viewPort.isDonut) {
            this.drawDonut();
        } else {
            this.drawSquare();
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

    private drawDonut(): void {
        const { gl } = this;
        const { offset, scale, tilt } = this.viewPort;
        glx.useProgram(gl, this.donutProgram);
        glx.setUniforms(gl, {
            u_offset  : offset,
            u_scale   : scale,
            u_tilt    : tilt,
            u_tube    : donut.TUBE,
            u_distance: donut.DISTANCE,
            u_size    : donut.SIZE,
            u_world   : this.getTexture(),
        });
        gl.enable(gl.DEPTH_TEST);
        gl.clearColor(0, 0, 0, 0); // space shines through, see main.css
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        glx.draw(gl);
        gl.disable(gl.DEPTH_TEST);
    }
}
