// Packs the world to one bit per cell, as described in world/segments.ts: each
// pixel holds 32 cells of a row. Reading these takes much less time than all cells.
export const ALIVE_FRAG = `
precision highp float;

uniform sampler2D u_world;
uniform float u_size; // cells in each direction

// 1.0 if the cell in this column is alive
float aliveAt(float x) {
	vec2 position = vec2(x + 0.5, gl_FragCoord.y) / u_size;
	// the state is in the lower 5 bits, see world/cells.ts
	float state = mod(floor(texture2D(u_world, position).a * 255.0 + 0.5), 32.0);
	return x < u_size ? step(0.5, state) : 0.0; // a tiny world does not fill a pixel
}

float byteAt(float x) {
	float byte = 0.0;
	for (int i = 7; i >= 0; i--) {
		byte = byte * 2.0 + aliveAt(x + float(i));
	}
	return byte / 255.0;
}

void main() {
	float x = floor(gl_FragCoord.x) * 32.0;
	gl_FragColor = vec4(byteAt(x), byteAt(x + 8.0), byteAt(x + 16.0), byteAt(x + 24.0));
}
`;

// a rectangle over everything
export const ALIVE_VERT = `
attribute vec2 a_position;

void main() {
	gl_Position = vec4(a_position, 0.0, 1.0);
}
`;
