import * as glx from "../gl/glx";
import * as m3 from "../gl/m3";
import { stopwatch } from "../stopwatch";
import { ALIVE_FRAG, ALIVE_VERT } from "../shaders/alive-frag";
import { CA2D_FRAG } from "../shaders/ca2d-frag";
import { CA2D_VERT } from "../shaders/ca2d-vert";
import { STROKE_FRAG, STROKE_VERT } from "../shaders/stroke";
import { AliveTicker } from "./alive-ticker";
import { ALIVE, type Cells, DEAD } from "./cells";
import { LABEL_COLORS } from "./labels";
import type { Rule } from "./rule";
import { type AliveBits, wordsPerRow } from "./segments";

export const NUMBERS_PER_STROKE = 4;
const COLORS = glx.colorToVec4(LABEL_COLORS);
// the same labels, but nobody sees them
const WHITE = glx.colorToVec4(LABEL_COLORS.map(([, , , data]) => [255, 255, 255, data]));
// Beyond so many ticks, the GPU is asked again: nobody wanted to know for a while.
const MAX_TICKS_BEHIND = 50;

// the same for all worlds
export interface CellPrograms {
    tick: glx.ProgramState; // also draws the world as a square
    alive: glx.ProgramState; // which cells are alive, as bits
    stroke: glx.ProgramState; // new colors for some cells
}

export function createCellPrograms(gl: glx.GlxContext): CellPrograms {
    const alive = glx.createProgram(gl, ALIVE_VERT, ALIVE_FRAG);
    glx.setAttributes(gl, { a_position: glx.rectangle(-1.0, -1.0, 2.0, 2.0) });
    const stroke = glx.createProgram(gl, STROKE_VERT, STROKE_FRAG);
    glx.setAttributes(gl, { a_corner: glx.rectangle(0.0, 0.0, 1.0, 1.0) });
    const tick = glx.createProgram(gl, CA2D_VERT, CA2D_FRAG);
    glx.setAttributes(gl, {
        a_position  : glx.rectangle(-1.0, -1.0, 2.0, 2.0),
        a_cellCoord : glx.rectangle( 0.0,  0.0, 1.0, 1.0),
    });
    return { tick, alive, stroke };
}

// whether dying cells leave a trail, from the next tick on
export function setFade(gl: glx.GlxContext, program: glx.ProgramState, isOn: boolean): void {
    glx.useProgram(gl, program);
    glx.setUniforms(gl, { u_fade: isOn });
}

// The cells of one world, on the GPU.
export class Simulation {
    isWhite = false; // whether living cells are white, whatever label they have
    private readonly gl: glx.GlxContext;
    private readonly programs: CellPrograms;
    private readonly size: number;
    private readonly frameBuffer: WebGLFramebuffer;
    private readonly aliveBits: WebGLTexture;
    private readonly rule: Rule;
    private aliveTicker: AliveTicker | null = null; // once it is needed
    private alive: AliveBits | null = null; // which cells lived so many ticks ago, if we know it
    private ticksBehind = 0;
    private currentState: WebGLTexture;
    private lastState: WebGLTexture;

    constructor(gl: glx.GlxContext, programs: CellPrograms, rule: Rule, size: number, cells: Cells) {
        this.gl = gl;
        this.programs = programs;
        this.size = size;
        this.rule = rule;
        this.frameBuffer = gl.createFramebuffer();
        this.lastState = this.createState(null);
        this.currentState = this.createState(cells);
        this.aliveBits = glx.createTexture(gl, {
            src: null,
            width: wordsPerRow(size),
            height: size,
            min: gl.NEAREST,
            mag: gl.NEAREST,
            wrap: gl.CLAMP_TO_EDGE,
        });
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

        glx.useProgram(gl, this.programs.tick);
        glx.setUniforms(gl, {
            u_tick    : true,
            u_matrix  : m3.identity(),
            u_offset  : [0, 0],
            u_world   : this.currentState,
            u_labelColors: this.isWhite ? WHITE : COLORS,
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
        this.ticksBehind++;
    }

    // Slow, the GPU has to finish its work first. Into target, if there is one.
    read(target?: Cells): Cells {
        return stopwatch.time("read", () => this.readCells(target));
    }

    private readCells(target?: Cells): Cells {
        const { gl, size } = this;
        const cells = target ?? new Uint32Array(size * size);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.currentState, 0);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(cells.buffer));
        return cells;
    }

    // Which cells are alive now, only right until the next call. Calculated on the CPU if we
    // know them from before, because waiting for the GPU is very slow on phones.
    findAlive(): AliveBits {
        if (!this.alive || this.ticksBehind > MAX_TICKS_BEHIND || this.rule.states != 2) {
            this.alive = this.readAlive(this.alive);
        } else if (this.ticksBehind > 0) {
            this.aliveTicker ??= new AliveTicker(this.rule.array, this.size);
            for (let i = 0; i < this.ticksBehind; i++) {
                this.aliveTicker.tick(this.alive);
            }
        }
        this.ticksBehind = 0;
        return this.alive;
    }

    // From the GPU, into target if there is one.
    private readAlive(target: AliveBits | null): AliveBits {
        const { gl, size } = this;
        const width = wordsPerRow(size);
        const alive = target ?? new Uint32Array(width * size);
        glx.useProgram(gl, this.programs.alive);
        glx.setUniforms(gl, { u_world: this.currentState, u_size: size });
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.aliveBits, 0);
        gl.viewport(0, 0, width, size);
        glx.draw(gl);
        gl.readPixels(0, 0, width, size, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(alive.buffer));
        this.prepareTicks();
        return alive;
    }

    // Gives cells new colors, their states and labels stay. For each stroke first and
    // last column, row and color, the latter as in a cell.
    paint(strokes: Float32Array): void {
        const { gl, size } = this;
        glx.useProgram(gl, this.programs.stroke);
        glx.setUniforms(gl, { u_size: size });
        glx.setInstances(gl, "a_stroke", NUMBERS_PER_STROKE, strokes);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.currentState, 0);
        gl.viewport(0, 0, size, size);
        gl.colorMask(true, true, true, false);
        glx.draw(gl);
        gl.colorMask(true, true, true, true);
        this.prepareTicks();
    }

    write(cells: Cells): void {
        const { gl, size } = this;
        this.alive = null;
        // also selects its texture unit, otherwise we might replace the rule in another one
        glx.useProgram(gl, this.programs.tick);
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

        glx.useProgram(gl, this.programs.tick);
        glx.setUniforms(gl, {
            u_states  : rule.states,
            u_ruleSize: rule.length,
            u_neighCoord: neighCoord,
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
