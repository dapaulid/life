/* jshint esversion: 6 */

// The world as what it is: a square whose opposite sides are connected is a
// torus. x goes around the ring, y around the tube.
//
// Cells cannot all have the same size on a donut. But if the ring is sqrt(2)
// times as large as the tube, they can all stay squares, large outside and
// small in the hole.
const donut = {
    TUBE: 1 / (1 + Math.SQRT2), // radius, so that the whole donut has radius 1
    DISTANCE: 4, // from the eye to the middle of the donut
    SIZE: 0.92, // leaves a margin around it
    BACKGROUND: [0.42, 0.42, 0.42], // bright enough for a black donut
    STEPS: 128, // squares along each side of the mesh

    // corners of a mesh over the world, from 0 to 1; the shader bends it
    mesh() {
        const corners = [];
        for (let row = 0; row < donut.STEPS; row++) {
            for (let column = 0; column < donut.STEPS; column++) {
                const [left, bottom] = [column, row];
                const [right, top] = [column + 1, row + 1];
                corners.push(left, bottom, right, bottom, left, top, right, top, right, bottom, left, top);
            }
        }
        return {
            size: 2, // dimensions
            count: 2,
            vertices: new Float32Array(corners.map(x => x / donut.STEPS)),
            usage: 'STATIC_DRAW',
        };
    },

    // how far the front moves in the picture when the world is rolled by 1, right and up
    frontSpeed(tilt) {
        const nearness = donut.SIZE * donut.DISTANCE / (donut.DISTANCE - Math.cos(tilt));
        // from straight above the front hardly moves up, but nobody wants to roll that fast
        return [Math.PI * nearness, Math.PI * nearness * Math.max(0.3, Math.cos(tilt))];
    },

    // where the front is in the picture: zooming in should lead there
    frontHeight(tilt) {
        return -Math.sin(tilt) * donut.SIZE * donut.DISTANCE / (donut.DISTANCE - Math.cos(tilt));
    },
};
