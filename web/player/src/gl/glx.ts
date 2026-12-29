// A thin layer over WebGL: programs with their uniforms and attributes by name.

const GLX_STATE = Symbol("GLX_STATE"); // of the program in use
const GLX_UNITS = Symbol("GLX_UNITS"); // texture units, shared by all programs
const GLX_INSTANCING = Symbol("GLX_INSTANCING"); // the extension for it

export type GlxContext = WebGLRenderingContext & {
    [GLX_STATE]?: ProgramState;
    [GLX_UNITS]?: number;
    [GLX_INSTANCING]?: ANGLE_instanced_arrays;
};

type Vector = readonly number[] | Float32Array;
type UniformValue = number | boolean | Vector | WebGLTexture;

interface Uniform {
    type: GLenum;
    location: WebGLUniformLocation | null;
    unit: number; // only of textures
}

interface AttributeData {
    size: number; // dimensions
    count: number; // numbers per vertex
    vertices: Float32Array;
}

interface Attribute {
    location: number;
    size: number; // dimensions, once it has data
    buffer: WebGLBuffer | null;
    isPerInstance: boolean; // otherwise per vertex
}

export interface ProgramState {
    program: WebGLProgram;
    setters: Map<string, (value: UniformValue) => void>;
    attributes: Map<string, Attribute>;
    numElements: number;
    numInstances: number | null; // null if it is only drawn once
}

interface TextureOptions {
    src: Uint32Array | null;
    width: number;
    height: number;
    min: GLenum;
    mag: GLenum;
    wrap: GLenum;
}

// --- Public API ---------------------------------------------------------------

export function createContext(canvas: HTMLCanvasElement, attributes: WebGLContextAttributes): GlxContext {
    const gl: GlxContext | null = canvas.getContext('webgl', attributes);
    if (!gl) {
        throw Error("this browser offers no WebGL");
    }
    const instancing = gl.getExtension("ANGLE_instanced_arrays");
    if (!instancing) {
        throw Error("the WebGL of this browser cannot draw many things at once (ANGLE_instanced_arrays)");
    }
    gl[GLX_INSTANCING] = instancing;
    return gl;
}

// uses it from now on, and returns it for useProgram
export function createProgram(gl: GlxContext, vertSrc: string, fragSrc: string): ProgramState {
    const vertShader = compile(gl, gl.VERTEX_SHADER, vertSrc);
    const fragShader = compile(gl, gl.FRAGMENT_SHADER, fragSrc);

    const program = gl.createProgram();
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    // delayed error checking to make use of parallelism
    if (!gl.getShaderParameter(vertShader, gl.COMPILE_STATUS)) {
        throw Error("failed to compile vertex shader:\n" + gl.getShaderInfoLog(vertShader));
    }
    if (!gl.getShaderParameter(fragShader, gl.COMPILE_STATUS)) {
        throw Error("failed to compile fragment shader:\n" + gl.getShaderInfoLog(fragShader));
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error("failed to link WebGL program:\n" + gl.getProgramInfoLog(program));
    }

    gl.useProgram(program);
    const state = readState(gl, program);
    gl[GLX_STATE] = state;
    return state;
}

export function useProgram(gl: GlxContext, state: ProgramState): void {
    if (gl[GLX_STATE] === state) {
        return;
    }
    gl.useProgram(state.program);
    gl[GLX_STATE] = state;
    for (const attribute of state.attributes.values()) {
        bindAttribute(gl, attribute);
    }
}

export function setUniforms(gl: GlxContext, uniforms: Record<string, UniformValue>): void {
    const { setters } = getState(gl);
    for (const name in uniforms) {
        const setter = setters.get(name);
        if (!setter) {
            throw Error("unknown uniform: " + name);
        }
        setter(uniforms[name]);
    }
}

export function setAttributes(gl: GlxContext, attributes: Record<string, AttributeData>): void {
    const state = getState(gl);
    for (const name in attributes) {
        const attribute = state.attributes.get(name);
        if (!attribute) {
            throw Error("unknown attribute: " + name);
        }
        const { size, count, vertices } = attributes[name];
        attribute.size = size;
        attribute.buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, attribute.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        bindAttribute(gl, attribute);
        state.numElements = vertices.length / count;
    }
}

// From now on, the program draws everything once for each of these: so many numbers
// of data in a row as the attribute has dimensions, for the next draw().
export function setInstances(gl: GlxContext, name: string, size: number, data: Float32Array): void {
    const state = getState(gl);
    const attribute = state.attributes.get(name);
    if (!attribute) {
        throw Error("unknown attribute: " + name);
    }
    if (!attribute.buffer) {
        Object.assign(attribute, { size, buffer: gl.createBuffer(), isPerInstance: true });
        bindAttribute(gl, attribute);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, attribute.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    state.numInstances = data.length / size;
}

export function draw(gl: GlxContext): void {
    const { numElements, numInstances } = getState(gl);
    if (numInstances == null) {
        gl.drawArrays(gl.TRIANGLES, 0, numElements);
    } else {
        gl[GLX_INSTANCING]?.drawArraysInstancedANGLE(gl.TRIANGLES, 0, numElements, numInstances);
    }
}

export function createTexture(gl: GlxContext, options: TextureOptions): WebGLTexture {
    const { src, width, height, min, mag, wrap } = options;
    const pixels = src && new Uint8Array(src.buffer);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
}

export function rectangle(left: number, top: number, width: number, height: number): AttributeData {
    const [right, bottom] = [left + width, top + height];
    return {
        size: 2,
        count: 2,
        vertices: new Float32Array([
            left,top,      right,top,  left,bottom,
            right,bottom,  right,top,  left,bottom,
        ]),
    };
}

export function colorToVec4(colors: number[][]): Float32Array {
    return new Float32Array(colors.flat().map(x => x / 255));
}

// --- Internals ----------------------------------------------------------------

function getState(gl: GlxContext): ProgramState {
    const state = gl[GLX_STATE];
    if (!state) {
        throw Error("gl object has no GLX_STATE");
    }
    return state;
}

function compile(gl: GlxContext, type: GLenum, source: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) {
        throw Error("failed to create a shader");
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
}

function readState(gl: GlxContext, program: WebGLProgram): ProgramState {
    const state: ProgramState = { program, setters: new Map(), attributes: new Map(), numElements: 0, numInstances: null };

    const numUniforms: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < numUniforms; i++) {
        const info = gl.getActiveUniform(program, i);
        if (!info) {
            continue; // only without a context
        }
        const isVector = info.name.endsWith('[0]');
        const name = isVector ? info.name.slice(0, -3) : info.name;
        const uniform = { type: info.type, location: gl.getUniformLocation(program, info.name), unit: 0 };
        if (info.type == gl.SAMPLER_2D) {
            uniform.unit = gl[GLX_UNITS] ?? 0;
            gl[GLX_UNITS] = uniform.unit + 1;
        }
        state.setters.set(name, createSetter(gl, uniform, isVector));
    }

    const numAttributes: number = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < numAttributes; i++) {
        const info = gl.getActiveAttrib(program, i);
        if (info) {
            const location = gl.getAttribLocation(program, info.name);
            state.attributes.set(info.name, { location, size: 0, buffer: null, isPerInstance: false });
        }
    }
    return state;
}

function bindAttribute(gl: GlxContext, attribute: Attribute): void {
    gl.bindBuffer(gl.ARRAY_BUFFER, attribute.buffer);
    // Point an attribute to the currently bound VBO
    gl.vertexAttribPointer(attribute.location, attribute.size, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(attribute.location);
    // belongs to the location, which the next program uses for something else
    gl[GLX_INSTANCING]?.vertexAttribDivisorANGLE(attribute.location, attribute.isPerInstance ? 1 : 0);
}

// only for the types that our shaders use
function createSetter(gl: GlxContext, { type, location, unit }: Uniform,
    isVector: boolean): (value: UniformValue) => void {
    if (isVector) {
        switch (type) {
            case gl.FLOAT_VEC2: return value => gl.uniform2fv(location, asVector(value));
            case gl.FLOAT_VEC4: return value => gl.uniform4fv(location, asVector(value));
        }
    } else {
        switch (type) {
            case gl.FLOAT: return value => gl.uniform1f(location, asNumber(value));
            case gl.FLOAT_VEC2: return value => gl.uniform2fv(location, asVector(value));
            case gl.FLOAT_VEC4: return value => gl.uniform4fv(location, asVector(value));
            case gl.INT:
            case gl.BOOL: return value => gl.uniform1i(location, asNumber(value));
            case gl.FLOAT_MAT3: return value => gl.uniformMatrix3fv(location, false, asVector(value));
            case gl.SAMPLER_2D:
                return value => {
                    gl.uniform1i(location, unit);
                    gl.activeTexture(gl.TEXTURE0 + unit);
                    gl.bindTexture(gl.TEXTURE_2D, asTexture(value));
                };
        }
    }
    throw Error("Unknown WebGL uniform type: " + type);
}

function asNumber(value: UniformValue): number {
    if (typeof value === "number" || typeof value === "boolean") {
        return Number(value);
    }
    throw TypeError("this uniform needs a number");
}

function asVector(value: UniformValue): Float32Array {
    if (value instanceof Float32Array) {
        return value;
    }
    if (Array.isArray(value)) {
        return new Float32Array(value);
    }
    throw TypeError("this uniform needs several numbers");
}

function asTexture(value: UniformValue): WebGLTexture {
    if (value instanceof WebGLTexture) {
        return value;
    }
    throw TypeError("this uniform needs a texture");
}
