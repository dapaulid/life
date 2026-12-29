// The world as what it is: a square whose opposite sides are connected is a
// torus. x goes around the ring, y around the tube.
//
// Cells cannot all have the same size on a donut. But if the ring is sqrt(2)
// times as large as the tube, they can all stay squares, large outside and
// small in the hole.
export const TUBE = 1 / (1 + Math.SQRT2); // radius, so that the whole donut has radius 1
export const DISTANCE = 4; // from the eye to the middle of the donut
export const SIZE = 0.92; // leaves a margin around it
const STEPS = 128; // squares along each side of the mesh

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
