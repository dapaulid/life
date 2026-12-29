// Gives cells side by side a new color, each stroke is a rectangle one cell high.
export const STROKE_VERT = `
attribute vec2 a_corner; // 0 to 1
attribute vec4 a_stroke; // first and last column, row, color as a number: red + 256 green + 65536 blue

uniform float u_size; // cells in each direction

varying vec3 v_color;

void main() {
	vec2 cell = vec2(mix(a_stroke.x, a_stroke.y + 1.0, a_corner.x), a_stroke.z + a_corner.y);
	gl_Position = vec4(cell / u_size * 2.0 - 1.0, 0.0, 1.0);
	v_color = mod(floor(a_stroke.w / vec3(1.0, 256.0, 65536.0)), 256.0) / 255.0;
}
`;

export const STROKE_FRAG = `
precision mediump float;

varying vec3 v_color;

void main() {
	gl_FragColor = vec4(v_color, 1.0);
}
`;
