import { getTerrainNoise, NOISE_SIZE } from '@/engine/vfx/terrain/terrainNoise';
/** The noise of the ground as `noiseAt` of the shaders reads it. @param channel 0 hollows, 1 patches, 2 lit drifts */
export function noiseAt(x: number, z: number, size: number, channel: 0 | 1 | 2): number {
    const data = getTerrainNoise(), mask = NOISE_SIZE - 1;
    const u = (x / size) * NOISE_SIZE - 0.5, v = (z / size) * NOISE_SIZE - 0.5, left = Math.floor(u), top = Math.floor(v), fx = u - left, fz = v - top;
    const x0 = left & mask, x1 = (left + 1) & mask, y0 = (top & mask) * NOISE_SIZE, y1 = ((top + 1) & mask) * NOISE_SIZE;
    return ((data[(x0 + y0) * 4 + channel] * (1 - fx) + data[(x1 + y0) * 4 + channel] * fx) * (1 - fz)
        + (data[(x0 + y1) * 4 + channel] * (1 - fx) + data[(x1 + y1) * 4 + channel] * fx) * fz) / 255;
}
/** Four independent numbers for a cell, a byte each: `dice` of the shaders before it divides them by 255. */
export function dice(x: number, y: number): number {
    let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
    n = Math.imul(n ^ (n >>> 15), 2246822519);
    n = Math.imul(n ^ (n >>> 13), 3266489917);
    return (n ^ (n >>> 16)) >>> 0;
}
/** One of the four numbers of `dice`, 0..1. */
export function byte(number: number, index: 0 | 1 | 2 | 3): number {
    return ((number >>> (index * 8)) & 255) / 255;
}
/** World units between the joints that run up through a layer of rock: least, and how much more it may be. */
export const BLOCK = [66, 130] as const;
/** How far joints may lean over, world units per unit of height. */
export const JOINT_LEAN = 0.9;
/** How far the cells of one layer lie from those of the next one, so that the joints of two layers never meet. */
export const LAYER_STEP = [57, 31] as const;
/** Row of the numbers that a layer has as a whole. */
export const LAYER_ROW = 43;
/** The numbers of the block of rock that a place belongs to, see `blockOf` of the shader. */
export function blockAt(x: number, y: number, z: number, layer: number): number {
    const bed = dice(layer, LAYER_ROW), size = BLOCK[0] + BLOCK[1] * byte(bed, 0) ** 2, lean = (byte(bed, 1) - 0.5) * JOINT_LEAN * y;
    const u = (x + lean) / size, v = (z + lean) / size, left = Math.floor(u), top = Math.floor(v);
    let least = Infinity, found = 0;
    for (let i = 0; i < 9; i++) {
        const cx = left + (i % 3) - 1, cz = top + Math.floor(i / 3) - 1, number = dice(cx + layer * LAYER_STEP[0], cz + layer * LAYER_STEP[1]);
        const dx = cx + 0.15 + 0.7 * byte(number, 0) - u, dz = cz + 0.15 + 0.7 * byte(number, 1) - v, way = dx * dx + dz * dz;
        if (way < least) {
            least = way;
            found = number;
        }
    }
    return found;
}
