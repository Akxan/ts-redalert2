export const TAU = Math.PI * 2;
export const DEGREE = Math.PI / 180;
export const clamp = (v, low = 0, high = 1) => (v < low ? low : v > high ? high : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (from, to, v) => {
    const t = clamp((v - from) / (to - from));
    return t * t * (3 - 2 * t);
};
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const normalize = (a) => {
    const l = Math.hypot(...a) || 1;
    return a.map((v) => v / l);
};

/** Numbers between 0 and 1 that are the same in every run. */
export function rng(seed) {
    let s = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), s | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export const hash = (x, y = 0, z = 0) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const slope = (ix, iy, iz, x, y, z) => {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = (h ^ (h >>> 16)) & 15;
    const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
};
/** Gradient noise, about -1 to 1. */
export function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const a = lerp(slope(xi, yi, zi, xf, yf, zf), slope(xi + 1, yi, zi, xf - 1, yf, zf), u);
    const b = lerp(slope(xi, yi + 1, zi, xf, yf - 1, zf), slope(xi + 1, yi + 1, zi, xf - 1, yf - 1, zf), u);
    const c = lerp(slope(xi, yi, zi + 1, xf, yf, zf - 1), slope(xi + 1, yi, zi + 1, xf - 1, yf, zf - 1), u);
    const d = lerp(slope(xi, yi + 1, zi + 1, xf, yf - 1, zf - 1), slope(xi + 1, yi + 1, zi + 1, xf - 1, yf - 1, zf - 1), u);
    return lerp(lerp(a, b, v), lerp(c, d, v), w);
}
export const noise2 = (x, y, seed = 0) => noise3(x, y, seed * 7.31 + 0.5);
/** Several octaves, about -1 to 1. */
export function fbm(x, y, z, octaves = 4, gain = 0.5) {
    let sum = 0, a = 1, total = 0;
    for (let i = 0; i < octaves; i++) {
        sum += noise3(x, y, z) * a;
        total += a;
        a *= gain;
        x = x * 2.03 + 17.1;
        y = y * 2.03 + 3.7;
        z = z * 2.03 + 11.3;
    }
    return sum / total;
}
/** Round lumps, 0 to 1: the heads of a cauliflower. */
export function billow(x, y, z, octaves = 4, gain = 0.5) {
    let sum = 0, a = 1, total = 0;
    for (let i = 0; i < octaves; i++) {
        const n = noise3(x, y, z);
        sum += (1 - Math.min(1, Math.abs(n) * 1.9)) * a;
        total += a;
        a *= gain;
        x = x * 2.07 + 17.1;
        y = y * 2.07 + 3.7;
        z = z * 2.07 + 11.3;
    }
    return 1 - sum / total;
}

const linearOf = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
export const toLinear = (v) => linearOf[v];
export const toScreen = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** '#rrggbb' as light, 0 to 1 per channel. */
export const light = (hex, k = 1) => rgbOf(hex).map((v) => toLinear(v) * k);

/** OKLab: equal steps look equally large. */
export const labOf = ([r, g, b]) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
export const lightOfLab = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(v));
};
export const labOfHex = (hex) => labOf(light(hex));

/** Colours through anchors [place, '#rrggbb'], even to the eye. Returns a function place -> lab. */
export function ramp(anchors) {
    const list = anchors.map(([at, hex]) => [at, labOfHex(hex)]);
    return (t) => {
        if (t <= list[0][0]) {
            return list[0][1];
        }
        for (let i = 1; i < list.length; i++) {
            if (t <= list[i][0]) {
                return mix3(list[i - 1][1], list[i][1], (t - list[i - 1][0]) / (list[i][0] - list[i - 1][0]));
            }
        }
        return list[list.length - 1][1];
    };
}
