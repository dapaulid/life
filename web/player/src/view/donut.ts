// The world as what it is: a square whose opposite sides are connected is a
// torus. x goes around the ring, y around the tube.
//
// Cells cannot all have the same size on a donut. But if the ring is sqrt(2)
// times as large as the tube, they can all stay squares, large outside and
// small in the hole.
export const TUBE = 1 / (1 + Math.SQRT2); // radius, so that the whole donut has radius 1
export const DISTANCE = 4; // from the eye to the middle of the donut
export const SIZE = 0.92; // leaves a margin around it
export const START_TILT = 0.9; // radians: the hole looks like a narrow eye, the big bang is right behind it
const STEPS = 128; // squares along each side of the mesh
// How far the skin is rolled at the start, as a share of the world: the edge of the
// square, where everything that left the big bang meets again, faces us.
export const START_ROLL = -tubeToCorner(START_TILT);

// corners of a mesh over the world, from 0 to 1; the shader bends it
export function mesh() {
    const corners: number[] = [];
    for (let row = 0; row < STEPS; row++) {
        for (let column = 0; column < STEPS; column++) {
            const [left, bottom] = [column, row];
            const [right, top] = [column + 1, row + 1];
            corners.push(left, bottom, right, bottom, left, top, right, top, right, bottom, left, top);
        }
    }
    return {
        size: 2, // dimensions
        count: 2,
        vertices: new Float32Array(corners.map(x => x / STEPS)),
    };
}

// how far the front moves in the picture when the world is rolled by 1, right and up
export function frontSpeed(tilt: number): [right: number, up: number] {
    const nearness = SIZE * DISTANCE / (DISTANCE - Math.cos(tilt));
    // from straight above the front hardly moves up, but nobody wants to roll that fast
    return [Math.PI * nearness, Math.PI * nearness * Math.max(0.3, Math.cos(tilt))];
}

// The part of the skin that faces us: where it is in the world, from 0 to 1, as rolled
// at the start, and how high in the picture. Cells are large there, and not seen at an
// angle. Width: of the whole world in the picture, if all of it was as large as there.
export function facingSpot(tilt: number): { corner: [x: number, y: number], height: number, width: number } {
    const nearness = SIZE * DISTANCE / (DISTANCE - (1 - TUBE) * Math.cos(tilt) - TUBE);
    return {
        corner: [0, tubeToWorld(tilt)],
        height: -(1 - TUBE) * Math.sin(tilt) * nearness,
        width: 2 * Math.PI * (1 - TUBE + TUBE * Math.cos(tilt)) * nearness,
    };
}

// The place in the world that is seen at a point of the picture, from 0 to 1, as rolled
// at the start; null beside the donut. The way back from the shader.
export function cornerAt(x: number, y: number, tilt: number): [x: number, y: number] | null {
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    // from the eye through the picture
    const way = [x / (SIZE * DISTANCE), y / (SIZE * DISTANCE), -1];
    const length = Math.hypot(...way);
    const [dx, dy, dz] = way.map(part => part / length);
    let gone = DISTANCE - 2; // the donut is not that close
    while (gone < DISTANCE + 2) {
        const [px, tiltedY, tiltedZ] = [dx * gone, dy * gone, DISTANCE + dz * gone];
        const [py, pz] = [tiltedY * c + tiltedZ * s, tiltedZ * c - tiltedY * s];
        const fromRing = Math.hypot(px, pz) - (1 - TUBE);
        const free = Math.hypot(fromRing, py) - TUBE; // nothing is closer than this
        if (free < 1e-7) {
            const ring = Math.atan2(px, pz) / (2 * Math.PI);
            return [ring - Math.floor(ring), tubeToWorld(Math.atan2(py, fromRing))];
        }
        gone += free;
    }
    return null;
}

function tubeToWorld(tube: number): number {
    const place = tubeToCorner(tube) + START_ROLL;
    return place - Math.floor(place);
}

// on the mesh, from -0.5 to 0.5
function tubeToCorner(tube: number): number {
    return Math.atan(Math.tan(tube / 2) / (1 + Math.SQRT2)) / Math.PI;
}
