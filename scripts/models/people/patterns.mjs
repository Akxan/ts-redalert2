// What is painted on clothes: patterns for the cloth of fabric.mjs, paint(o, p) by the place on the person at rest, in centimetres.
import { hash, noise3 } from '../lib/noise.mjs';
import { AT, M, set } from './fabric.mjs';

const { abs, floor, sin } = Math, { mod } = M;
/** Heights above the hips, as on the body. */
const up = (z) => AT.hip + z;

// ---- how a jacket is made
/** Edge of the opening in front with a row of buttons. */
export const buttons = (c = 'gold:4.8', { y = 0, from = 17, to = 48, pitch = 8.4, rows = 1 } = {}) => (o, p) => {
    if (p.x < 4 || p.z < up(from - 26) || p.z > up(to)) return;
    if (abs(p.y - y + 2.2) < 0.8) o.tone -= 1.1;
    for (let i = 0; i < rows; i++) if (p.z > up(from) && abs(abs(p.y - y) - (rows > 1 ? 5.4 : 0)) < 1.1 && mod(p.z, pitch) < 2.1) set(o, c);
};
/** Pockets with a flap on the chest; low = on the hips too. */
export const pockets = ({ z = 37, wide = 9.6, high = 11, low = false, y = 8.4 } = {}) => (o, p) => {
    if (p.x < 0) return;
    for (const at of low ? [z, 3] : [z]) {
        const a = abs(abs(p.y) - y) / (wide / 2), b = (p.z - up(at)) / high;
        if (a > 1 || b < 0 || b > 1) continue;
        if (a > 0.82 || b < 0.1) o.tone -= 0.9; else if (b > 0.6 && b < 0.72) o.tone -= 1.4; else if (b >= 0.72) o.tone += 0.55;
    }
};
/** Pockets on the thighs. */
export const cargo = ({ z = -26, high = 16 } = {}) => (o, p) => {
    const side = abs(p.y) - 14.4, b = (p.z - up(z)) / high, a = abs(p.x) / 7.4;
    if (side < 0 || b < 0 || b > 1 || a > 1) return;
    if (a > 0.84 || b < 0.08) o.tone -= 0.9; else if (b > 0.64 && b < 0.74) o.tone -= 1.3; else if (b >= 0.74) o.tone += 0.5;
};
/** Stripe down the outside of trousers and sleeves. */
export const stripe = (c, wide = 3) => (o, p) => { if (abs(p.x) < wide / 2 && abs(p.y) > 12) set(o, c); };
/** Colour of everything between two heights above the hips; the sleeve ends at -9, the shoulder is at 50. */
export const band = (from, to, c) => (o, p) => { if (p.z > up(from) && p.z < up(to)) set(o, c); };
/** Band around the upper arm, for sleeves. */
export const armBand = (c = 'team:4.3', from = 11, to = 18) => band(50 - to, 50 - from, c);
/** Cloth over the shoulders. */
export const yoke = (c, from = 43) => (o, p) => { if (p.z > up(from)) set(o, c); else if (p.z > up(from) - 1.2) o.tone -= 0.8; };
/** Trousers that reach up over the breast with straps over the shoulders. */
export const bib = (c, { top = 37, wide = 9, clasp = 'gold:4.6' } = {}) => (o, p) => {
    const z = p.z - AT.hip, y = abs(p.y), isStrap = z >= top && y > 5.4 && y < 9.8;
    if (p.x < 0 ? !(isStrap || (z < top && y < 6 + (top - z) * 0.5)) : !(isStrap || (z < top && y < wide))) return;
    set(o, c);
    if (p.x > 0 && z > top - 2 && z < top + 1 && y > 5.8 && y < 9.2) set(o, clasp);
    else if (p.x > 0 && y < 5.4 && z > top - 13 && z < top - 3) o.tone += z > top - 5 ? -1.2 : y > 4.4 ? -0.9 : 0.4;
    else if (z < top && z > top - 1.2) o.tone += 0.7;
};
/** Folds like bellows between two heights above the hips: joints of a stiff suit. */
export const bellows = (from, to, pitch = 3.6) => (o, p) => { const z = p.z - AT.hip; if (z > from && z < to) o.tone += mod(z, pitch) < pitch * 0.4 ? -1.5 : 0.4; };
/** What shows in a coat that stands open: wide at the neck, narrow at the belt. */
export const opening = (c, { wide = 5, low = 0, narrow = 2 } = {}) => (o, p) => {
    if (p.x < 0 || p.z < up(low)) return;
    const half = narrow + (wide - narrow) * ((p.z - up(low)) / (54 - low)), y = abs(p.y);
    if (y < half) set(o, c); else if (y < half + 1.4) o.tone -= 1.1; else if (y < half + 5 && p.z > up(24)) o.tone += 0.35;
};
/** Shirt and tie between the lapels. */
export const tie = (c, shirt = 'white:5.4') => (o, p) => {
    opening(shirt, { wide: 8.4, low: 24, narrow: 1 })(o, p);
    if (p.x > 0 && p.z > up(25) && abs(p.y) < 1.5 + (up(54) - p.z) * 0.045) set(o, c, p.z > up(50) ? 0.8 : 1);
};
/** Padded lines: 'z' runs around the body, 'y' up and down. */
export const quilted = (pitch = 7.8, deep = 1.5, along = 'y') => (o, p) => { const q = mod(along === 'y' ? p.y + pitch / 2 : p.z, pitch); if (q < 1.7) o.tone -= deep; else if (q < 3.4) o.tone += 0.6; };
export const star = (c, y, z, r) => (o, p) => {
    if (p.x < 0) return;
    const a = Math.atan2(p.y - y, p.z - up(z)), far = Math.hypot(p.y - y, p.z - up(z)), step = (Math.PI * 2) / 5, off = abs(mod(a + step / 2, step) - step / 2);
    if (far * Math.cos(off) + far * sin(off) * 1.9 < r) set(o, c);
};

// ---- printed cloth
/** Blots like leaves and earth. */
export const spots = (...list) => (o, p) => list.forEach((c, i) => { if (noise3(p.x * 0.13 + i * 17, p.y * 0.13, p.z * 0.1) > 0.6) set(o, c); });
export const checks = (c, pitch = 7, wide = 2.6) => (o, p) => { const n = (mod(p.y + p.x * 0.6, pitch) < wide) + (mod(p.z, pitch) < wide); if (n) set(o, c, n === 2 ? 0.76 : 1); };
export const stripes = (c, pitch = 6, wide = 2.4, along = 'z') => (o, p) => { if (mod(along === 'z' ? p.z : p.y + p.x * 0.5, pitch) < wide) set(o, c); };
/** Flowers of a summer dress, each on its own place. */
export const flowers = (...list) => (o, p) => {
    const u = (p.y + p.x) / 7, v = p.z / 7, a = floor(u), b = floor(v), n = hash(a, b, 3), x = u - a - 0.3 - n * 0.4, y = v - b - 0.3 - hash(b, a, 5) * 0.4, far = Math.hypot(x, y);
    if (n > 0.8) return;
    if (far < 0.12) set(o, 'gold:5'); else if (far < 0.32) set(o, list[floor(n * 7.9) % list.length]);
};
