export const TAU = Math.PI * 2;
export const DEGREE = Math.PI / 180;
export const clamp = (v, low = 0, high = 1) => (v < low ? low : v > high ? high : v);
export const smooth = (from, to, v) => {
    const t = clamp((v - from) / (to - from));
    return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (a) => scale3(a, 1 / (Math.hypot(...a) || 1));

const linearOf = Float32Array.from({ length: 1024 }, (_, i) => {
    const v = i / 1023;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
/** Screen value 0..255 to light 0..1. */
export const toLinear = (v) => linearOf[v <= 0 ? 0 : v >= 255 ? 1023 : (v * 4.0117647) | 0];
export const toScreen = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** '#rrggbb' as light. */
export const light = (color, k = 1) => {
    const n = parseInt(color.slice(1), 16);
    return [toLinear(n >> 16) * k, toLinear((n >> 8) & 255) * k, toLinear(n & 255) * k];
};
