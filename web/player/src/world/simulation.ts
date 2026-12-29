import * as glx from "../gl/glx";
import * as m3 from "../gl/m3";
import { CA2D_FRAG } from "../shaders/ca2d-frag";
import { CA2D_VERT } from "../shaders/ca2d-vert";
import { ALIVE, type Cells, DEAD } from "./cells";
import { LABEL_COLORS } from "./labels";
import type { Rule } from "./rule";

// The program with the shader that calculates a tick. It also draws the world as
// a square, and is the same for all worlds.
export function createCellProgram(gl: glx.GlxContext): glx.ProgramState {
    const program = glx.createProgram(gl, CA2D_VERT, CA2D_FRAG);
    glx.setAttributes(gl, {
        a_position  : glx.rectangle(-1.0, -1.0, 2.0, 2.0),
        a_cellCoord : glx.rectangle( 0.0,  0.0, 1.0, 1.0),
    });
    return program;
}

// whether dying cells leave a trail, from the next tick on
export function setFade(gl: glx.GlxContext, program: glx.ProgramState, isOn: boolean): void {
    glx.useProgram(gl, program);
    glx.setUniforms(gl, { u_fade: isOn });
}

// The cells of one world, on the GPU.
export class Simulation {
    private readonly gl: glx.GlxContext;
    private readonly program: glx.ProgramState;
    private readonly size: number;
    private readonly frameBuffer: WebGLFramebuffer;
    private currentState: WebGLTexture;
    private lastState: WebGLTexture;

    constructor(gl: glx.GlxContext, program: glx.ProgramState, rule: Rule, size: number, cells: Cells) {
        this.gl = gl;
        this.program = program;
        this.size = size;
        this.frameBuffer = gl.createFramebuffer();
        this.lastState = this.createState(null);
        this.currentState = this.createState(cells);
        this.setRule(rule);
    }

    // of the cells as they are now, changes with every tick
    get texture(): WebGLTexture {
        return this.currentState;
    }

    // to be called before the first tick after anything else was drawn
    prepareTicks(): void {
        const { gl } = this;
        gl.viewport(0, 0, this.size, this.size);

        glx.useProgram(gl, this.program);
        glx.setUniforms(gl, {
            u_tick    : true,
            u_matrix  : m3.identity(),
            u_offset  : [0, 0],
            u_world   : this.currentState,
        });

        // lastState will receive output from fragment shader
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
    }

    tick(): void {
        const { gl } = this;
        gl.bindTexture(gl.TEXTURE_2D, this.currentState);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.lastState, 0);
        glx.draw(gl);

        // lastState is now our new currentState
        [this.currentState, this.lastState] = [this.lastState, this.currentState];
    }

    // Slow, the GPU has to finish its work first. Into target, if there is one.
    read(target?: Cells): Cells {
        const { gl, size } = this;
        const cells = target ?? new Uint32Array(size * size);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.currentState, 0);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(cells.buffer));
        return cells;
    }

    write(cells: Cells): void {
        const { gl, size } = this;
        // also selects its texture unit, otherwise we might replace the rule in another one
        glx.useProgram(gl, this.program);
        glx.setUniforms(gl, { u_world: this.currentState });
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA,
            size, size, 0, gl.RGBA,
            gl.UNSIGNED_BYTE, new Uint8Array(cells.buffer));
    }

    private createState(cells: Cells | null): WebGLTexture {
        const { gl, size } = this;
        return glx.createTexture(gl, {
            src: cells,
            width: size,
            height: size,
            min: gl.NEAREST,
            mag: gl.NEAREST,
            wrap: gl.REPEAT, // needs power of 2
        });
    }

    private setRule(rule: Rule): void {
        const { gl, size } = this;
        const pixels = new Uint32Array(rule.array.map(state => state == 1 ? ALIVE : DEAD));
/*
    convolution kernel:

	 4 | 3 | 2
	---+---+---
	 5 | 0 | 1
	---+---+---
	 6 | 7 | 8

*/
        const [dx, dy] = [1.0 / size, 1.0 / size];
        const neighCoord = [
             0.0 * dx,  0.0 * dy,
             1.0 * dx,  0.0 * dy,
             1.0 * dx,  1.0 * dy,
             0.0 * dx,  1.0 * dy,
            -1.0 * dx,  1.0 * dy,
            -1.0 * dx,  0.0 * dy,
            -1.0 * dx, -1.0 * dy,
             0.0 * dx, -1.0 * dy,
             1.0 * dx, -1.0 * dy,
        ];

        glx.useProgram(gl, this.program);
        glx.setUniforms(gl, {
            u_states  : rule.states,
            u_ruleSize: rule.length,
            u_neighCoord: neighCoord,
            u_labelColors: glx.colorToVec4(LABEL_COLORS),
            u_rule: glx.createTexture(gl, {
                src: pixels,
                width: pixels.length,
                height: 1,
                min: gl.NEAREST,
                mag: gl.NEAREST,
                wrap: gl.CLAMP_TO_EDGE,
            }),
        });
    }
}
