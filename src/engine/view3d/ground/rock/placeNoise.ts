import { hash } from '../../things/hash';
/** Mixes the numbers of a lattice so that its two axes can share one argument of `hash`. */
const ROW = 7919;
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
/** Smooth noise from -1 to 1 that belongs to the place. One wave is about two units long. */
export function noise2(x: number, y: number, kind: number): number {
    const left = Math.floor(x), top = Math.floor(y), fx = ease(x - left), fy = ease(y - top);
    const upper = hash(left, top, kind) * (1 - fx) + hash(left + 1, top, kind) * fx;
    const lower = hash(left, top + 1, kind) * (1 - fx) + hash(left + 1, top + 1, kind) * fx;
    return (upper * (1 - fy) + lower * fy) * 2 - 1;
}
/** The same in space. */
export function noise3(x: number, y: number, z: number, kind: number): number {
    const deep = Math.floor(z), fz = ease(z - deep);
    return noise2(x, y + deep * ROW, kind) * (1 - fz) + noise2(x, y + (deep + 1) * ROW, kind) * fz;
}
export function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}
export function smoothstep(from: number, to: number, value: number): number {
    return ease(clamp01((value - from) / (to - from)));
}
export function mix(from: number, to: number, share: number): number {
    return from + (to - from) * share;
}
