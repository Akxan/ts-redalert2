import { WeatherDice } from './WeatherDice';
/** The pattern of the ground is made of squares with so many places along a side, 16 world units from one to the next. */
export const NOISE_SIZE = 256;
export const NOISE_TEXEL = 16;
export const NOISE_SEED = 20011;
const CELL = 256;
/** Places along the side of a cell that are looked at, and how many of them are a square metre of its 25. */
const PLACES = 12;
const SQUARE_METRE = 6;
/** Up to this height lies the deepest square metre of so many percent of all cells. */
const HEIGHTS: readonly (readonly [height: number, percent: number])[] = [
    [0, 0], [0.036, 2], [0.058, 5], [0.0914, 10], [0.1495, 20], [0.2051, 30], [0.2558, 40], [0.3048, 50], [0.3566, 60], [0.4128, 70], [0.48, 80], [0.571, 90], [0.7315, 99], [1.01, 100],
];
let hollows: Uint8Array | undefined;
const ranks = new Map<number, number>();
/**
 * How high open ground lies within its unevenness at a place of the world, 0 the deepest hollow to 1. Water stands in the deepest ones
 * first. Part of the rules, because current runs through puddles, and the picture of the ground shows its puddles by the same numbers.
 */
export function getHollow(x: number, z: number): number {
    return 0.62 * sample(x / NOISE_TEXEL, z / NOISE_TEXEL) + 0.38 * sample(x / 11.3 + 71, z / 11.3 + 23);
}
/**
 * How soon a cell gets a puddle when it rains, 0 to 99, the deepest hollows first. Always the same for a cell, in every match. As many
 * cells have one rank as another, so a limit of 30 stands for 30 percent of them.
 */
export function getPuddleRank(rx: number, ry: number): number {
    const key = rx + ry * 65536;
    let rank = ranks.get(key);
    if (rank === undefined) {
        ranks.set(key, rank = findRank(rx, ry));
    }
    return rank;
}
/** The first layer of the pattern, 0 to 255. */
export function createHollows(random: { next(): number }): Uint8Array {
    return Uint8Array.from(spread(layers(random, [[8, 1], [16, 0.55], [32, 0.3], [64, 0.12]])), (value) => value * 255);
}
/** Sum of tiling value noise. Each layer: number of knots along one side, weight. */
export function layers(random: { next(): number }, list: [number, number][]): Float32Array {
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
/** Replaces every value by its rank, so that a threshold of 0.3 covers 30 percent of the ground. */
export function spread(values: Float32Array): Float32Array {
    // Equal values keep their order, so that no browser finds another one.
    const order = Uint32Array.from(values, (_, index) => index).sort((a, b) => values[a] - values[b] || a - b);
    const result = new Float32Array(values.length);
    order.forEach((index, rank) => (result[index] = rank / (values.length - 1)));
    return result;
}
function findRank(rx: number, ry: number): number {
    const heights = new Float64Array(PLACES * PLACES);
    for (let i = 0; i < heights.length; i++) {
        heights[i] = getHollow((rx + ((i % PLACES) + 0.5) / PLACES) * CELL, (ry + (Math.floor(i / PLACES) + 0.5) / PLACES) * CELL);
    }
    const height = heights.sort()[SQUARE_METRE - 1];
    const next = HEIGHTS.findIndex(([limit]) => height < limit);
    const [low, before] = HEIGHTS[next - 1], [high, after] = HEIGHTS[next];
    return Math.floor(before + ((after - before) * (height - low)) / (high - low));
}
function sample(u: number, v: number): number {
    const data = (hollows ??= createHollows(new WeatherDice(NOISE_SEED)));
    u -= 0.5;
    v -= 0.5;
    const x = Math.floor(u);
    const y = Math.floor(v);
    const fx = u - x;
    const fy = v - y;
    const upper = (y & 255) * NOISE_SIZE;
    const lower = ((y + 1) & 255) * NOISE_SIZE;
    const left = x & 255;
    const right = (x + 1) & 255;
    return ((data[left + upper] * (1 - fx) + data[right + upper] * fx) * (1 - fy) + (data[left + lower] * (1 - fx) + data[right + lower] * fx) * fy) / 255;
}
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
