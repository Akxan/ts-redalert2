/** Odd, so that the six main directions are among them exactly. */
const SIDE = 15;
/** Number of directions a voxel can face. Light is worked out per direction, not per voxel. */
export const DIRECTIONS = SIDE * SIDE;
/** x, y, z of every direction, spread evenly over a sphere. */
export const directions = createDirections();
export function encodeDirection(x: number, y: number, z: number): number {
    const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    let u = x / sum;
    let v = y / sum;
    if (z < 0) {
        const folded = (1 - Math.abs(v)) * (u < 0 ? -1 : 1);
        v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1);
        u = folded;
    }
    return Math.round(((u + 1) / 2) * (SIDE - 1)) + SIDE * Math.round(((v + 1) / 2) * (SIDE - 1));
}
function createDirections(): Float32Array {
    const result = new Float32Array(DIRECTIONS * 3);
    for (let i = 0; i < DIRECTIONS; i++) {
        let x = ((i % SIDE) / (SIDE - 1)) * 2 - 1;
        let y = (Math.floor(i / SIDE) / (SIDE - 1)) * 2 - 1;
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0) {
            const folded = (1 - Math.abs(y)) * (x < 0 ? -1 : 1);
            y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1);
            x = folded;
        }
        const length = Math.hypot(x, y, z);
        result.set([x / length, y / length, z / length], i * 3);
    }
    return result;
}
