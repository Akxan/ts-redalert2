import { FRAME } from "./Skeleton";
import { mix, multiply, rotate, setFromAxes, type Numbers } from "./turns";
/** Reads where the parts are from the matrices of a pose, rows of 3 x 4. @param turn Of the whole figure */
export function readFrames(matrices: Float32Array, turn: Numbers, parents: Int8Array, frames: Float32Array): void {
    for (let i = 0; i < parents.length; i++) {
        const m = i * 12, at = i * FRAME;
        if (!matrices[m] && !matrices[m + 1] && !matrices[m + 2]) {
            // Hidden: it is where the part is on which it hangs.
            const from = Math.max(0, parents[i]) * FRAME;
            frames.copyWithin(at, from, from + FRAME);
            continue;
        }
        rotate(turn, 0, matrices[m + 3], matrices[m + 7], matrices[m + 11], frames, at);
        setFromAxes(frames, at + 3, [matrices[m], matrices[m + 4], matrices[m + 8]], [matrices[m + 1], matrices[m + 5], matrices[m + 9]],
            [matrices[m + 2], matrices[m + 6], matrices[m + 10]]);
        multiply(turn, 0, frames, at + 3, frames, at + 3);
    }
}
/** Lets one set of frames pass over into another. @param share 0 = from .. 1 = to */
export function mixFrames(from: Float32Array, to: Float32Array, share: number, out: Float32Array): void {
    for (let at = 0; at < out.length; at += FRAME) {
        for (let i = 0; i < 3; i++) {
            out[at + i] = from[at + i] + (to[at + i] - from[at + i]) * share;
        }
        mix(from, at + 3, to, at + 3, share, out, at + 3);
    }
}
/**
 * Writes the matrices for the graphics card.
 * @param isMissing Parts that are not shown
 * @param height What is left of the height above the ground, 1 = everything
 * @param width How much wider he is than before, about the place where he is
 * @param slope Rise of the ground along x and z, for what is pressed onto it
 */
export function writeFrames(frames: Float32Array, isMissing: Uint8Array, matrices: Float32Array, height = 1, width = 1, slope = FLAT): void {
    for (let i = 0; i < isMissing.length; i++) {
        const m = i * 12, at = i * FRAME;
        if (isMissing[i]) {
            matrices.fill(0, m, m + 12);
            continue;
        }
        const x = frames[at + 3], y = frames[at + 4], z = frames[at + 5], w = frames[at + 6];
        matrices[m] = 1 - 2 * (y * y + z * z);
        matrices[m + 1] = 2 * (x * y - z * w);
        matrices[m + 2] = 2 * (x * z + y * w);
        matrices[m + 3] = frames[at];
        matrices[m + 4] = 2 * (x * y + z * w);
        matrices[m + 5] = 1 - 2 * (x * x + z * z);
        matrices[m + 6] = 2 * (y * z - x * w);
        matrices[m + 7] = frames[at + 1];
        matrices[m + 8] = 2 * (x * z - y * w);
        matrices[m + 9] = 2 * (y * z + x * w);
        matrices[m + 10] = 1 - 2 * (x * x + y * y);
        matrices[m + 11] = frames[at + 2];
        if (height < 1) {
            // The ground stays where it is, and everything above it comes closer.
            for (let column = 0; column < 4; column++) {
                matrices[m + column] *= width;
                matrices[m + 8 + column] *= width;
                const ground = slope.x * matrices[m + column] + slope.y * matrices[m + 8 + column];
                matrices[m + 4 + column] = ground + (matrices[m + 4 + column] - ground) * height;
            }
        }
    }
}
const FLAT = { x: 0, y: 0 };
