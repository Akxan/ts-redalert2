import * as THREE from "three";
import { VfxRandom } from "../core/VfxRandom";
const NOISE_SIZE = 256;
const COUNT = NOISE_SIZE * NOISE_SIZE;
const LEVELS = 1024;
/** Heaps of round lumps: number, smallest and largest radius in texels, how far they sit above the ones below. */
const LUMPS: readonly (readonly [count: number, from: number, to: number, lift: number])[] = [
    [34, 26, 44, 0], [120, 12, 20, 0.62], [380, 5, 9, 0.8],
];
/** Steepness that counts as fully lit or fully in the shade. */
const LIGHT_SCALE = 0.17;
/**
 * Seamless noise that all weather layers draw their shapes from. Red, green and
 * alpha are spread evenly over 0 to 1, so `noise > 1 - share` covers exactly that share.
 *
 * Red: big soft shapes. Green: heaped lumps, like banks of fog seen from above.
 * Blue: light from the upper left on these lumps, 0.5 is flat. Alpha: streaks along x.
 */
export function createNoiseTexture(random?: VfxRandom): THREE.DataTexture {
    const data = random ? createNoise(random) : (common ??= createNoise(VfxRandom.fromName("weather")));
    const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
}
/** The same for everybody who does not bring a random number of their own. */
let common: Uint8Array<ArrayBuffer> | undefined;
function createNoise(random: VfxRandom): Uint8Array<ArrayBuffer> {
    const soft = createWaves(random, [[3, 3, 1], [7, 7, 0.5], [15, 15, 0.27], [31, 31, 0.14]]);
    const lumps = createLumps(random);
    const streaks = createWaves(random, [[2, 22, 1], [5, 53, 0.8], [11, 115, 0.6]]);
    const red = equalize(soft);
    const green = equalize(lumps);
    const alpha = equalize(streaks);
    const data = new Uint8Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
        data[i * 4] = red[i];
        data[i * 4 + 1] = green[i];
        data[i * 4 + 2] = Math.min(255, Math.max(0, (0.5 + (lumps[wrap(i, 1, 1)] - lumps[wrap(i, -1, -1)]) * LIGHT_SCALE) * 255));
        data[i * 4 + 3] = alpha[i];
    }
    return data;
}
/** Index of the neighbour `dx, dy` texels away, going round at the edges. */
function wrap(index: number, dx: number, dy: number): number {
    const x = ((index % NOISE_SIZE) + dx + NOISE_SIZE) % NOISE_SIZE;
    const y = (Math.floor(index / NOISE_SIZE) + dy + NOISE_SIZE) % NOISE_SIZE;
    return x + y * NOISE_SIZE;
}
/** The red channel of the noise as a shader reads it with repeating coordinates, 0 to 1. */
export function readNoise(data: Uint8Array, u: number, v: number): number {
    const x = u * NOISE_SIZE - 0.5;
    const y = v * NOISE_SIZE - 0.5;
    const left = Math.floor(x);
    const top = Math.floor(y);
    const column = left & (NOISE_SIZE - 1), next = (left + 1) & (NOISE_SIZE - 1);
    const row = (top & (NOISE_SIZE - 1)) * NOISE_SIZE, below = ((top + 1) & (NOISE_SIZE - 1)) * NOISE_SIZE;
    const upperLeft = data[(row + column) * 4], lowerLeft = data[(below + column) * 4];
    const upper = upperLeft + (data[(row + next) * 4] - upperLeft) * (x - left);
    const lower = lowerLeft + (data[(below + next) * 4] - lowerLeft) * (x - left);
    return (upper + (lower - upper) * (y - top)) / 255;
}
/** Every lump sits on what is already there, so that small ones cover the big ones like the head of a cauliflower. */
function createLumps(random: VfxRandom): Float32Array {
    const heights = new Float32Array(COUNT);
    for (const [count, from, to, lift] of LUMPS) {
        const below = heights.slice();
        for (let i = 0; i < count; i++) {
            const radius = random.range(from, to);
            const cx = random.next() * NOISE_SIZE;
            const cy = random.next() * NOISE_SIZE;
            const base = below[Math.floor(cx) + Math.floor(cy) * NOISE_SIZE] * lift;
            const reach = Math.ceil(radius);
            for (let dy = -reach; dy <= reach; dy++) {
                for (let dx = -reach; dx <= reach; dx++) {
                    const rest = radius * radius - dx * dx - dy * dy;
                    if (rest > 0) {
                        const x = (Math.floor(cx) + dx + NOISE_SIZE) % NOISE_SIZE;
                        const y = (Math.floor(cy) + dy + NOISE_SIZE) % NOISE_SIZE;
                        const at = x + y * NOISE_SIZE;
                        heights[at] = Math.max(heights[at], base + Math.sqrt(rest) * 0.8);
                    }
                }
            }
        }
    }
    return heights;
}
/** Adds up gradient noise of several sizes, given as cells along x and y and their weight. */
function createWaves(random: VfxRandom, octaves: readonly (readonly [columns: number, rows: number, weight: number])[]): Float32Array {
    const sum = new Float32Array(COUNT);
    for (const [columns, rows, weight] of octaves) {
        const slopes = Float32Array.from({ length: columns * rows * 2 }, () => random.spread(1));
        for (let y = 0; y < NOISE_SIZE; y++) {
            const v = (y * rows) / NOISE_SIZE;
            const upper = Math.floor(v);
            const lower = (upper + 1) % rows;
            const fy = v - upper;
            const down = ease(fy);
            for (let x = 0; x < NOISE_SIZE; x++) {
                const u = (x * columns) / NOISE_SIZE;
                const left = Math.floor(u);
                const right = (left + 1) % columns;
                const fx = u - left;
                const across = ease(fx);
                const at = (column: number, row: number, dx: number, dy: number) => {
                    const i = (column + row * columns) * 2;
                    return slopes[i] * dx + slopes[i + 1] * dy;
                };
                const top = at(left, upper, fx, fy);
                const bottom = at(left, lower, fx, fy - 1);
                const topRow = top + (at(right, upper, fx - 1, fy) - top) * across;
                const bottomRow = bottom + (at(right, lower, fx - 1, fy - 1) - bottom) * across;
                sum[x + y * NOISE_SIZE] += (topRow + (bottomRow - topRow) * down) * weight;
            }
        }
    }
    return sum;
}
function ease(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
}
/** Replaces every value by its rank among all values. */
function equalize(values: Float32Array): Uint8Array {
    let low = Infinity;
    let high = -Infinity;
    for (const value of values) {
        low = Math.min(low, value);
        high = Math.max(high, value);
    }
    const scale = (LEVELS - 1) / (high - low);
    const ranks = new Float32Array(LEVELS);
    for (const value of values) {
        ranks[Math.round((value - low) * scale)]++;
    }
    let below = 0;
    for (let level = 0; level < LEVELS; level++) {
        const count = ranks[level];
        ranks[level] = ((below + count / 2) / values.length) * 255;
        below += count;
    }
    return Uint8Array.from(values, (value) => ranks[Math.round((value - low) * scale)]);
}
