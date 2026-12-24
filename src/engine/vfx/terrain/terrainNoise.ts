import { VfxRandom } from "../core/VfxRandom";
export const NOISE_SIZE = 256;
/** World units per texel. The pattern repeats after 16 tiles. */
export const NOISE_TEXEL = 16;
let noise: Uint8Array | undefined;
/**
 * Tiling noise for the ground, four channels from 0 to 255: broad hollows (where puddles
 * form), patches of snow and grass, snow drifts lit from the top left, single grains.
 */
export function getTerrainNoise(): Uint8Array {
    return (noise ??= createTerrainNoise());
}
/** The channel for hollows as the shader sees it, 0 (deepest) to 1. */
export function hollowNoise(x: number, z: number): number {
    return 0.62 * sample(x / NOISE_TEXEL, z / NOISE_TEXEL) + 0.38 * sample(x / 11.3 + 71, z / 11.3 + 23);
}
function sample(u: number, v: number): number {
    u -= 0.5;
    v -= 0.5;
    const x = Math.floor(u);
    const y = Math.floor(v);
    const fx = u - x;
    const fy = v - y;
    const data = getTerrainNoise();
    const upper = (y & 255) * NOISE_SIZE;
    const lower = ((y + 1) & 255) * NOISE_SIZE;
    const left = x & 255;
    const right = (x + 1) & 255;
    return ((data[(left + upper) * 4] * (1 - fx) + data[(right + upper) * 4] * fx) * (1 - fy)
        + (data[(left + lower) * 4] * (1 - fx) + data[(right + lower) * 4] * fx) * fy) / 255;
}
function createTerrainNoise(): Uint8Array {
    const random = new VfxRandom(20011);
    const hollows = spread(layers(random, [[8, 1], [16, 0.55], [32, 0.3], [64, 0.12]]));
    const patches = spread(layers(random, [[16, 1], [32, 0.7], [64, 0.5], [128, 0.3]]));
    const drifts = layers(random, [[16, 1], [32, 0.5], [64, 0.25]]);
    const lit = new Float32Array(drifts.length);
    for (let y = 0; y < NOISE_SIZE; y++) {
        for (let x = 0; x < NOISE_SIZE; x++) {
            // Light comes from the side of smaller x: ground that rises away from it is bright.
            lit[x + y * NOISE_SIZE] = drifts[((x + 2) & 255) + y * NOISE_SIZE] - drifts[((x - 2) & 255) + y * NOISE_SIZE];
        }
    }
    const shades = spread(lit);
    const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
    for (let i = 0; i < shades.length; i++) {
        data[i * 4] = hollows[i] * 255;
        data[i * 4 + 1] = patches[i] * 255;
        data[i * 4 + 2] = shades[i] * 255;
        data[i * 4 + 3] = random.next() * 255;
    }
    return data;
}
/** Sum of tiling value noise. Each layer: number of knots along one side, weight. */
function layers(random: VfxRandom, list: [number, number][]): Float32Array {
    const result = new Float32Array(NOISE_SIZE * NOISE_SIZE);
    for (const [knots, weight] of list) {
        const values = Float32Array.from({ length: knots * knots }, () => random.next());
        const step = NOISE_SIZE / knots;
        for (let y = 0; y < NOISE_SIZE; y++) {
            for (let x = 0; x < NOISE_SIZE; x++) {
                const kx = Math.floor(x / step);
                const ky = Math.floor(y / step);
                const fx = ease(x / step - kx);
                const fy = ease(y / step - ky);
                const at = (i: number, j: number) => values[((kx + i) % knots) + ((ky + j) % knots) * knots];
                result[x + y * NOISE_SIZE] += weight *
                    ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy);
            }
        }
    }
    return result;
}
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
/** Replaces every value by its rank, so that a threshold of 0.3 covers 30 percent of the ground. */
function spread(values: Float32Array): Float32Array {
    const order = Uint32Array.from(values, (_, index) => index).sort((a, b) => values[a] - values[b]);
    const result = new Float32Array(values.length);
    order.forEach((index, rank) => (result[index] = rank / (values.length - 1)));
    return result;
}
