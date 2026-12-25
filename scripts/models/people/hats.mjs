// Hats and helmets, in the frame of the head (see heads.mjs): brows at 19, top of the skull at 28.6, ears at x = -1.4, y = 7.5.
import { orb, pick, sleeve, strap, tiers, wrap } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import { AT, TEAM, brass, canvas, flat, gun, leather, metal, painted, set, web } from './fabric.mjs';

const { abs, atan2, cos, sin, max } = Math;

// ---- steel helmets. The rim runs from the brow over the ears down to the neck.
const M1 = { rim: [20.2, 15.6, 13.6], top: 34, deep: 13.4, wide: 11.9, visor: 1.4, flare: 0.8, full: 0.5 };
const rimAt = ({ rim: [front, side, back] }, a) => { const c = cos(a); return c > 0 ? side + (front - side) * c ** 1.5 : side + (back - side) * abs(c) ** 1.4; };
const shellRow = (form, n, lift) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, r = lift < 0 ? 1 : cos(lift) ** form.full, z = rimAt(form, a) + (form.top - rimAt(form, a)) * (lift < 0 ? 0 : sin(lift)), out = lift < 0 ? form.flare : 0, x = cos(a), y = sin(a);
    return [-0.6 + x * (form.deep * r + out + (lift < 0.05 ? form.visor * max(0, x) ** 3 : 0)), y * (form.wide * r + out), z];
});
// Rows from the rim (-1) to the top as angles, and the nearness from which they count.
const LIFTS = [[-1, 0], [0.16, 2], [0.44, 0], [0.86, 1], [1.16, 2], [TAU / 4, 0]];
/** Paints a band around a helmet that follows its rim. */
export const banded = (c, band = TEAM, { from = 2.4, to = 5.6, form = M1 } = {}, ...paints) => painted((o, p) => {
    const h = p.z - AT.neck, a = atan2(p.y, p.x + 0.6), up = h - rimAt(form, a);
    set(o, c);
    if (band && up > from && up < to) set(o, band, up > to - 1 ? 1.12 : 1);
    else if (band && up > from - 1.1 && up < to + 0.9) o.tone -= up < from ? 0.9 : -0.35;
    for (const paint of paints) paint(o, p, h, a);
}, { surface: 'plate', edge: 0.9 });
export const helmet = (mat, { form = M1, inside = leather('wood:1.6') } = {}) => (q) => tiers(q, (near) => {
    const rows = LIFTS.filter((r) => r[1] <= near).map(([lift]) => shellRow(form, pick(near, 7, 9, 14), lift)), lower = rows[0];
    q.oneSided(() => {
        q.loft(rows, mat, { caps: false, crease: 80 });
        // The liner closes the gap between steel and head.
        q.skin([lower.map(([x, y, z]) => [-0.6 + (x + 0.6) * 0.76, y * 0.78, z + 1.2]), lower], inside, { crease: 80 });
    });
});
// Strap below the chin.
export const chinStrap = (mat = web, { from = 16 } = {}) => (q) => q.fine(() => {
    const half = (s) => [[[0.4, s * 8.1, from], [0, s, 0]], [[2.8, s * 7.8, 10.6], [0.2, s, 0]], [[6, s * 5.4, 6.2], [0.5, s, -0.5]]];
    strap(q, [...half(-1), [[8.2, 0, 4.4], [0.6, 0, -1]], ...half(1).reverse()], 1.9, 0.5, mat);
});

// ---- forms of hats
/** Round cover of the head from stations of lib/bodies.mjs. */
export const cover = (q, stations, mat, opt) => tiers(q, (near) => sleeve(q, pick(near, 6, 9, 14), near, stations, mat, opt));
/** The same that leaves the face free, or lies before it only. */
export const shawl = (q, stations, mat, { facets = [4, 6, 10], ...opt } = {}) => tiers(q, (near) => wrap(q, pick(near, ...facets), near, stations, mat, opt));
/** Pushed back (or down to the eyes) by an angle. */
export const tilted = (angle, fn) => (q, L) => { q.push().move(-1, 0, 19).rotY(-angle).move(1, 0, -19); fn(q, L); q.pop(); };
/** Star with five points, flat on the front. */
export const badge = (q, [x, y, z], r, mat = flat('red:4.6'), lean = 0) => { q.push().move(x, y, z).rotY(TAU / 4 - lean).poly(Array.from({ length: 10 }, (_, i) => { const a = (i * TAU) / 10, far = i & 1 ? r * 0.42 : r; return [-far * cos(a), far * sin(a), 0]; }), [0, 0, 1], mat).pop(); };
/** Peak over the eyes. */
const peak = (q, mat, { from = 6, to = 17.6, wide = 8, z = 18.6, down = 0.2 } = {}) => q.push().move(from, 0, z).rotY(down).extrude('z', [[0, -wide], [(to - from) * 0.66, -wide * 0.78], [to - from, 0], [(to - from) * 0.66, wide * 0.78], [0, wide]], -0.5, 0.5, mat).pop();

// ---- soft hats
// Fur hat of the east: the flap in front is turned up, those of the ears are tied over the crown.
export const ushanka = (mat, { top = mat, star = flat('red:4.6') } = {}) => (q) => {
    cover(q, [[18.4, 10.2, 8.8], [19.6, 12.6, 11, 0, 0, 1, 1], [26, 12.8, 11.2], [27.8, 11, 9.4]], mat);
    cover(q, [[26.4, 11, 9.4], [31.4, 9.8, 8.4, 0, 0, 1, 1], [34, 5, 4.4, 0, 0, 1, 2], [34.6, 0, 0]], top);
    q.box(10.4, -7.6, 21.2, 14.2, 7.6, 31, mat, { bevel: 1.6 });
    q.detail(() => { for (const s of [1, -1]) q.push().move(-1.6, s * 11.4, 20).rotX(s * 0.16).box(-6, -1.6, 0, 5.4, 1.6, 12.6, mat, { bevel: 1 }).pop(); });
    q.fine(() => { q.beam([-1.6, -8.6, 32.8], [-1.6, 8.6, 32.8], 0.9, 0.7, leather('wood:1.6')); badge(q, [14.3, 0, 26.2], 4.3, flat('gold:4.6')); });
    badge(q, [14.4, 0, 26.2], 3.6, star);
};
const TILT = (y, z, k) => (p) => [p[0], p[1], p[2] - max(0, p[1] - y) * k];
export const beret = (mat, { rim = leather('ink:4'), pin = brass } = {}) => (q) => {
    cover(q, [[18.6, 9.8, 8.3], [18.8, 10.6, 9], [21, 10.6, 9]], rim);
    cover(q, [[20.8, 10.2, 8.6], [23.6, 13.2, 11.4, -0.4, 1.6], [27.2, 12.2, 10.8, -0.6, 2.2, 1, 1], [29.8, 8, 7, -0.6, 2, 1, 2], [30.8, 0, 0, -0.6, 1.6]], mat, { bend: TILT(0, 0, 0.42) });
    q.detail(() => q.box(10.2, -5.8, 20.4, 12.4, -2.4, 25, pin, { bevel: 0.6 }));
};
export const peakedCap = (mat, { band = M.flat(TEAM), visor = leather('ink:3'), pin = flat('gold:5') } = {}) => (q) => {
    cover(q, [[19.8, 9.8, 8.4], [20.2, 10.7, 9.1], [24, 10.8, 9.2, 0, 0, 1, 0, band], [28, 14.4, 12.6, 0, 0], [30, 13.4, 11.6, 0, 0, 1, 1], [30.6, 0, 0]], mat, { bend: ([x, y, z]) => [x, y, z + (z > 24 ? max(-3, x) * 0.2 : 0)] });
    peak(q, visor, { from: 7, to: 15.8, z: 20.6, down: 0.4 });
    badge(q, [13.4, 0, 27.4], 3, pin, 0.5);
    q.fine(() => q.pipe([[8, -7.6, 21.4], [11.4, -4, 21.2], [12, 0, 21.2], [11.4, 4, 21.2], [8, 7.6, 21.4]], 0.6, pin, { n: 4 }));
};
export const cap = (mat, { visor = mat, pin, back = false } = {}) => (q) => {
    q.push().rotZ(back ? TAU / 2 : 0);
    cover(q, [[19, 9.8, 8.4], [19.2, 10.7, 9.1], [23.6, 10.9, 9.3, 0, 0, 1, 1], [27.6, 8.8, 7.6], [30.2, 4.4, 4, 0, 0, 1, 2], [30.8, 0, 0]], mat);
    peak(q, visor, { from: 7.6, to: 17.4, z: 20, down: 0.14 });
    q.fine(() => { q.cyl(0, 0, 30.4, 31.6, 1, 0.8, visor, { n: 6 }); if (pin) q.box(10.2, -2.4, 21, 11.6, 2.4, 25.4, pin); });
    q.pop();
};
// Hats with a brim: [height, half depth, half width] of its edge, then the crown.
const brimmed = (q, [z, d, w], crown, mat, bend) => cover(q, [[19, 9.8, 8.4], [z, d, w, 0.3], [z + 0.9, d, w, 0.3, 0, 1, 1], [20.2, 10.8, 9.2], ...crown], mat, { bend });
export const fedora = (mat, band = leather('ink:4')) => (q) => brimmed(q, [18.4, 16.6, 14.4], [[23.8, 10.6, 9, 0, 0, 1, 0, band], [30, 9.6, 7.6, 0, 0, 1, 1], [32.6, 7.8, 5.2], [30.6, 0, 0]], mat, ([x, y, z]) => [x, y, z < 20 ? z - (abs(x) > 11 ? x * 0.12 : 0) : z + x * 0.1]);
export const strawHat = (mat = canvas('timber:5.2'), band = flat('red:4.4'), wide = 1) => (q) => brimmed(q, [18.2, 21 * wide, 19.4 * wide], [[23.4, 10.6, 9.1, 0, 0, 1, 0, band], [28.6, 9.6, 8.2], [30.6, 6, 5, 0, 0, 1, 2], [31, 0, 0]], mat, ([x, y, z]) => [x, y, z + (z < 20 ? sin(y * 0.3) * 0.5 - max(0, x - 10) * 0.12 : 0)]);
export const cowboyHat = (mat, band = leather('ink:4')) => (q) => brimmed(q, [19, 19, 15.6], [[24, 10.6, 8.8, 0, 0, 1, 0, band], [31, 9.8, 7.6, 0, 0, 1, 1], [34, 7.8, 5.2], [31.4, 0, 0]], mat, ([x, y, z]) => [x, y, z < 21 && abs(y) > 9 ? z + (abs(y) - 9) * 0.95 : z < 21 ? z - abs(x) * 0.08 + 0.8 : z]);
export const bobbleHat = (mat, { rim = mat, ball = rim } = {}) => (q) => {
    cover(q, [[17, 9.8, 8.4], [17.2, 11.4, 9.8], [22.4, 11.6, 10], [22.8, 10.6, 9, 0, 0, 1, 1]], rim);
    cover(q, [[22, 10.8, 9.2], [28, 9, 7.8, 0, 0, 1, 1], [32, 5, 4.4], [33.6, 0, 0]], mat);
    orb(q, [0, 0, 35.4], 4, ball);
};
/** Kerchief around the head with its knot behind. */
export const headband = (mat) => (q) => {
    cover(q, [[19.6, 9.8, 8], [19.8, 11.2, 9.1], [23.8, 11.1, 9.1], [24, 9.6, 8]], mat);
    q.detail(() => { q.box(-13.6, -1.8, 19.4, -10.4, 1.8, 23.6, mat); for (const s of [1, -1]) q.beam([-12.4, s, 20], [-14.6, s * 3.4, 9], 3, 0.8, mat); });
};
// ---- helmets of plastic, with a lamp
export const hardHat = (mat = metal('gold:4.8', { surface: 'none' })) => (q) => {
    cover(q, [[18.6, 10.4, 9], [17.8, 13.8, 11.6, 0.6], [18.8, 13.8, 11.6, 0.6, 0, 1, 2], [20, 12, 10.4, 0, 0, 1, 1], [26, 11.4, 9.9], [30.8, 7.8, 6.8, 0, 0, 1, 1], [33, 0, 0]], mat);
    q.extrude('y', [[-11.6, 21], [11.8, 21], [8.8, 30], [0, 34.4], [-8.6, 30]], -1.5, 1.5, mat);
    q.detail(() => { q.box(11, -2.8, 21.4, 14.6, 2.8, 26.6, gun, { bevel: 0.8 }); q.box(14.2, -1.9, 22.4, 15, 1.9, 25.6, M.light('head')); });
    q.fine(() => { for (const s of [1, -1]) q.extrude('y', [[-9, 22], [9, 22], [6.6, 29.4], [0, 32.6], [-6.4, 29.4]], s * 5.6 - 0.7, s * 5.6 + 0.7, mat); });
};
/** Low round helmet of the east with a small rim all around. */
export const ROUND = { rim: [18.8, 16.6, 15], top: 33.6, deep: 12.8, wide: 11.6, visor: 0.4, flare: 1.4, full: 0.42 };
