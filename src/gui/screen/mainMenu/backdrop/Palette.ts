/**
 * The scene works with 6-bit colour numbers. The two bits above them hold a depth bank, so one byte says
 * what a pixel looks like, how strongly local light reaches it and what may be drawn over it.
 */
const HEX = [
    "050608", "0b0e12", "141a20", "1f2830", "2e3a44",
    "46545f", "66767f", "8f9ea3", "bcc8c8",
    "151a0e", "232c16", "39471f", "566b2c", "7f9640", "b0c35e",
    "5a2f05", "94540a", "d1870f", "ffb42a", "ffd966", "fff3b8",
    "2a0606", "560d0b", "8e1712", "c92a1c", "ef5136", "ff8f62",
    "07142b", "0f2a52", "1c4a86", "2f76bd", "5cabe6", "a9def7",
    "062312", "0c4722", "177a35", "33b34a", "7ee06a", "d0f8a6",
    "3a0d05", "7d1c06", "c9400a", "f3790f", "ffb52b", "ffe777", "fffbe0",
    "12110f", "24221f", "3a3733", "55514b", "77726a", "a09b91", "cbc7bd",
    "24170c", "40290f", "654419", "8d6629", "b98f47", "dcbf7d",
    "5d7488", "86a0b2", "b3c9d6", "dbe8ee", "ffffff",
];
export const COLOR_COUNT = 64;
/** First colour of every ramp, dark to light. */
export const INK = 0;
export const STEEL = 5;
export const OLIVE = 9;
export const AMBER = 15;
export const RED = 21;
export const BLUE = 27;
export const GREEN = 33;
export const FIRE = 39;
export const SMOKE = 46;
export const EARTH = 53;
export const SNOW = 59;
/** Two steps down the ramp of each colour. */
export const DARKER = (() => {
    const starts = [INK, STEEL, OLIVE, AMBER, RED, BLUE, GREEN, FIRE, SMOKE, EARTH, SNOW];
    return Uint8Array.from({ length: COLOR_COUNT }, (_, color) => {
        const start = starts.reduce((best, value) => (value <= color ? value : best), 0);
        return color - 2 >= start ? color - 2 : start === SNOW ? STEEL + color - start : start === STEEL ? INK + 2 : Math.max(start, color - 1);
    });
})();
/** Transparent pixel of a bitmap. */
export const CLEAR = 255;
export const BANK_SHIFT = 6;
export enum Bank {
    /** Sky and everything that glows by itself. */
    Air = 0,
    Far = 1,
    Mid = 2,
    Near = 3
}
export type Rgb = readonly [number, number, number];
export const RGB: Rgb[] = HEX.map((hex) => [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
]);
/** Little-endian RGBA words, ready for ImageData. */
export const RGBA = Uint32Array.from(RGB, ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
/** Linear light, 0..1. */
export const LINEAR: Rgb[] = RGB.map(([r, g, b]) => [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)]);
function labOf(r: number, g: number, b: number): [number, number, number] {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
}
const LABS = LINEAR.map(([r, g, b]) => labOf(r, g, b));
/** Dark reds, browns and greens lie close together. Wrong hues would show as coloured noise, so they count more. */
const HUE_WEIGHT = 4;
const CUBE_BITS = 5;
const CUBE_MAX = (1 << CUBE_BITS) - 1;
const cube = new Uint8Array(1 << (CUBE_BITS * 3)).fill(CLEAR);
const cubeStep = (light: number): number => Math.min(CUBE_MAX, Math.round(Math.sqrt(Math.max(0, light)) * CUBE_MAX));
/** Closest palette colour to a linear light value. Results are remembered in a coarse cube with gamma-like steps. */
export function nearestColor(r: number, g: number, b: number): number {
    const key = (cubeStep(r) << (CUBE_BITS * 2)) | (cubeStep(g) << CUBE_BITS) | cubeStep(b);
    const known = cube[key];
    return known !== CLEAR ? known : searchColor(key);
}
function searchColor(key: number): number {
    const [l0, a0, b0] = labOf(((key >> (CUBE_BITS * 2)) / CUBE_MAX) ** 2, (((key >> CUBE_BITS) & CUBE_MAX) / CUBE_MAX) ** 2, ((key & CUBE_MAX) / CUBE_MAX) ** 2);
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < COLOR_COUNT; i++) {
        const lab = LABS[i];
        const dl = lab[0] - l0;
        const da = lab[1] - a0;
        const db = lab[2] - b0;
        const distance = dl * dl + HUE_WEIGHT * (da * da + db * db);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    cube[key] = best;
    return best;
}
/** 8x8 ordered dither thresholds, 0..63. */
export const BAYER8 = (() => {
    const out = new Uint8Array(64);
    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            const q = x ^ y;
            out[y * 8 + x] =
                ((q & 1) << 5) | ((y & 1) << 4) | ((q & 2) << 2) | ((y & 2) << 1) | ((q & 4) >> 1) | ((y & 4) >> 2);
        }
    }
    return out;
})();
/** The same pattern as 0..15, for steps between light levels. */
export const BAYER4 = Uint8Array.from(BAYER8, (v) => v >> 2);
