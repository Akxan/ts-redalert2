import { getTerrainNoise, NOISE_SIZE } from '@/engine/vfx/terrain/terrainNoise';
/** The same number as `noiseAt(p, size)` of the painter of the land has in one of its channels, 0..1. */
export function noiseAt(x: number, z: number, size: number, channel: number): number {
    const data = getTerrainNoise(), u = x / size * NOISE_SIZE - 0.5, v = z / size * NOISE_SIZE - 0.5;
    const column = Math.floor(u), row = Math.floor(v), right = u - column, down = v - row;
    const upper = (row & NOISE_SIZE - 1) * NOISE_SIZE, lower = (row + 1 & NOISE_SIZE - 1) * NOISE_SIZE;
    const a = column & NOISE_SIZE - 1, b = column + 1 & NOISE_SIZE - 1;
    return ((data[(upper + a) * 4 + channel] * (1 - right) + data[(upper + b) * 4 + channel] * right) * (1 - down)
        + (data[(lower + a) * 4 + channel] * (1 - right) + data[(lower + b) * 4 + channel] * right) * down) / 255;
}
/** World units by which the outline is frayed on the ground, on top of its broad bends. More would make its soft edge hard. */
export const FRAY = 30;
/** Size of the noise that frays it, see `noiseAt`. */
export const FRAY_SIZE = 420;
/** Share of the richness that is everywhere, and what the best lode has on top of it. Together they are 1 on the mean. */
export const LODE_LEAST = 0.62, LODE_MORE = 1.05;
/** Direction of the lodes on the map: neither along the cells nor along the screen. */
const ALONG = { x: 0.8339, z: 0.5519 };
/** By how much longer than wide they are. */
const STRETCH = 0.4;
const VEIN_SIZE = 3600;
/** Size of the noise that makes the heaps: they are three to four metres wide. */
const CLUMP_SIZE = 2700;
/** As in a shader. */
export function smoothstep(from: number, to: number, value: number): number {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}
/** Where the ore runs through the ground: 1 in the middle of a vein, 0 between them. The same everywhere on the map, with ore or without. */
export function lodeAt(x: number, z: number): number {
    const bent = (noiseAt(x + 77, z, 1700, 1) - 0.5) * 90;
    const along = (x * ALONG.x + z * ALONG.z) * STRETCH, across = z * ALONG.x - x * ALONG.z + bent;
    const vein = 1 - smoothstep(0.02, 0.17, Math.abs(noiseAt(along + 400, across, VEIN_SIZE, 0) - 0.5));
    const clump = noiseAt(x + 57, z + 131, CLUMP_SIZE, 1);
    return Math.min(1, 0.62 * vein + 0.62 * clump * clump);
}
/** GLSL: the same as `lodeAt`. Expects `noiseAt` of the painter of the land. */
export const ORE_LODES = `
float lodeAt(vec2 p) {
    float bent = (noiseAt(p + vec2(77.0, 0.0), 1700.0).g - 0.5) * 90.0;
    vec2 q = vec2(dot(p, vec2(${ALONG.x}, ${ALONG.z})) * ${STRETCH.toFixed(2)} + 400.0, dot(p, vec2(${-ALONG.z}, ${ALONG.x})) + bent);
    float vein = 1.0 - smoothstep(0.02, 0.17, abs(noiseAt(q, ${VEIN_SIZE}.0).r - 0.5));
    float clump = noiseAt(p + vec2(57.0, 131.0), ${CLUMP_SIZE}.0).g;
    return min(1.0, 0.62 * vein + 0.62 * clump * clump);
}`;
