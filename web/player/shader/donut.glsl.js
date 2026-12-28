// Bends the square world into a donut, see donut.js

shaders["donut-vert"] = glsl`
attribute vec2      a_corner;   // of the mesh, from 0 to 1

varying vec2        v_cellCoord;
varying vec3        v_normal;

uniform vec2        u_offset;   // how far the world is rolled
uniform vec2        u_scale;
uniform float       u_tilt;
uniform float       u_shift;    // moves the picture up, in units of the donut
uniform float       u_tube;     // radius
uniform float       u_distance;
uniform float       u_size;

const float PI = 3.14159265;
const float STRETCH = 2.41421356; // 1 + sqrt(2), keeps the cells square

vec3 tilted(vec3 p) {
	float c = cos(u_tilt), s = sin(u_tilt);
	return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

void main() {
	// the middle of the picture is in front, on the outside of the ring
	vec2 angle = (a_corner - 0.5) * 2.0 * PI;
	float ring = angle.x;
	float tube = 2.0 * atan(STRETCH * sin(angle.y / 2.0), cos(angle.y / 2.0));

	vec3 normal = vec3(cos(tube) * sin(ring), sin(tube), cos(tube) * cos(ring));
	vec3 middle = (1.0 - u_tube) * vec3(sin(ring), 0.0, cos(ring));
	vec3 p = tilted(middle + u_tube * normal);

	float w = u_distance - p.z;
	vec2 picture = p.xy * u_size * u_distance + vec2(0.0, u_shift * w);
	gl_Position = vec4(picture * u_scale, -p.z / 2.0 * w, w);
	v_normal = tilted(normal);
	v_cellCoord = a_corner + u_offset;
}
`;

shaders["donut-frag"] = glsl`
#extension GL_OES_standard_derivatives : enable
precision highp float;

varying vec2        v_cellCoord;
varying vec3        v_normal;

uniform sampler2D   u_world;

const int SAMPLES = 4; // in each direction: in the hole, many cells share a pixel

void main() {
	vec2 right = dFdx(v_cellCoord), up = dFdy(v_cellCoord);
	vec3 light = vec3(0.0);
	for (int i = 0; i < SAMPLES; i++) {
		for (int j = 0; j < SAMPLES; j++) {
			vec2 part = (vec2(float(i), float(j)) + 0.5) / float(SAMPLES) - 0.5;
			vec3 color = texture2D(u_world, v_cellCoord + part.x * right + part.y * up).rgb;
			light += color * color; // squared is about what the screen emits
		}
	}
	vec3 cells = sqrt(light / float(SAMPLES * SAMPLES));

	// dead cells are not quite black, otherwise nobody would see the shape
	float lit = max(0.0, dot(normalize(v_normal), normalize(vec3(-0.3, 0.6, 0.7))));
	vec3 surface = vec3(0.03, 0.03, 0.05) + lit * vec3(0.13, 0.14, 0.20);
	float alive = max(cells.r, max(cells.g, cells.b));
	gl_FragColor = vec4(cells * (0.7 + 0.3 * lit) + surface * (1.0 - alive), 1.0);
}
`;
