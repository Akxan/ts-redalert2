import { createStoneShape, type StoneShape } from './stoneShapes';
/** Four numbers 0..1 of the shader of the stones for a corner of one of them. */
function dice(x: number, y: number): [number, number, number, number] {
    let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
    n = Math.imul(n ^ n >>> 15, 2246822519);
    n = Math.imul(n ^ n >>> 13, 3266489917);
    n ^= n >>> 16;
    return [(n & 255) / 255, (n >>> 8 & 255) / 255, (n >>> 16 & 255) / 255, (n >>> 24) / 255];
}
/**
 * The corners of a stone as the shader makes them, for whoever has to know how it rolls: three numbers for every corner of every
 * triangle, with a bottom, in units of its radius.
 * @param numbers Its three random numbers, 0..255
 */
export function listStoneCorners(shape: StoneShape, [a, b, c]: ArrayLike<number> & Iterable<number>): Float32Array {
    const { positions, indices } = createStoneShape(shape, true), corners = new Float32Array(indices.length * 3), second = b / 255, third = c / 255;
    for (let i = 0; i < indices.length; i++) {
        const vertex = indices[i], [wide, high, asideX, asideZ] = dice(vertex + a * 64, b);
        const height = positions[vertex * 3 + 1];
        let x = positions[vertex * 3] * (0.74 + 0.5 * wide) + (asideX - 0.5) * 0.24, y = height + (height > 0 ? (high - 0.5) * 0.42 : 0);
        const z = (positions[vertex * 3 + 2] * (0.74 + 0.5 * wide) + (asideZ - 0.5) * 0.24) * 0.9;
        x *= 0.86 + 0.42 * third;
        y *= 0.62 + 0.5 * second;
        x += y * (second - 0.5) * 0.7;
        y += x * (third - 0.5) * 0.7;
        corners.set([x, y, z], i * 3);
    }
    return corners;
}
