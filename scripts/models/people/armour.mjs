// Plates, pads, badges and small things that are worn on the body. Trunk: frame of webbing.mjs, belt at 12.5, shoulders at 54. Limbs: the
// frame of their part, the bone runs down from the joint. For `add` and `torso` of person().
import { all, around, pick, pouch, ring, sleeve, strap, tiers, wrap } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import { hash } from '../lib/noise.mjs';
import { brass, canvas, flat, gun, gunLight, leather, metal, steel } from './fabric.mjs';
import { girth, onTrunk } from './figure.mjs';

/** The same drawing for several parts: onParts('shinL shinR', fn). */
export const onParts = (names, ...list) => Object.fromEntries(names.split(' ').map((name) => [name, all(...list)]));
/** Joins such lists; what lies on the same part is drawn together. */
export const parts = (...lists) => lists.reduce((sum, list) => { for (const [name, fn] of Object.entries(list)) sum[name] = sum[name] ? all(sum[name], fn) : fn; return sum; }, {});

// ---- the trunk
// From afar the shirt below is painted like them, see band() in patterns.mjs.
const plated = (q, L, heights, grow, mat, opt) => q.detail(() => tiers(q, (near) => sleeve(q, pick(near, 7, 9, 13), near, heights.map(([z, more = 0, n = 0, m]) => { const [d, w, x] = girth(L, z, grow + more); return [z, d, w, x, 0, 0.92, n, m]; }), mat, opt)));
/** Vest without sleeves from z0 up to the shoulders. */
export const vest = (mat, { from = 16, to = 50, grow = 1.6 } = {}) => (q, L) => plated(q, L, [[from, -1.6, 2], [from + 0.4], [(from + to) / 2], [to - 5, 0.4, 2], [to], [to + 2.6, -2.4]], grow, mat);
/** Hard shell around the breast, lower half of bands that let him bend. */
export const cuirass = (mat, { bands = mat, grow = 2.4 } = {}) => (q, L) => {
    plated(q, L, [[27, -2, 2], [27.4], [39, 0.8], [47, 0.6, 1], [51, -1], [53, -4, 1]], grow, mat);
    plated(q, L, [[13, -1.4, 2], [13.4, 0.2], [18.4, 0.6, 2], [18.6, -0.4, 2], [23.4, 0.2, 2], [23.6, -0.8, 2], [28, -0.4]], grow, bands);
};
/** Collar of cloth that stands up or of fur that lies on the shoulders. */
export const collar = (mat, { high = 7, wide = 1, open = 0.6 } = {}) => (q) => q.detail(() => tiers(q, (near) => {
    const row = (z, d, w, x, from = 0) => [z, d * wide, w * wide, x, 0, 1, from, open];
    wrap(q, pick(near, 5, 6, 10), near, [row(54.6, 9.4, 11, -1.8), row(54.6 + high * 0.7, 8.4, 9.4, -2.2, 2), row(55 + high, 8.8, 9.8, -2.6), row(55 + high, 7.4, 8.2, -2.4), row(55, 7, 7.4, -2)], mat);
}));
/** Lapels along the opening of a coat: how far from the middle they are at the collar and at their lower end. */
export const lapels = (mat, { low = 25, wide = 5, from = 7.6, to = 1.8 } = {}) => (q, L) => q.detail(() => { for (const s of [1, -1]) strap(q, [52, 42, low].map((z) => onTrunk(L, z, s * (to + ((from - to) * (z - low)) / (52 - low)), 1, 0.2)), wide, 0.7, mat); });
/** Roll of fur or wool around the neck. */
export const furCollar = (mat, r = 3.4) => (q) => tiers(q, (near) => { const n = pick(near, 6, 8, 12), at = (z, k) => ring(n, [z, 8.4 + k, 9.8 + k, -1.8]); q.oneSided(() => q.loft([at(55, r * 0.6), at(57.4, r), at(60, r * 0.6), at(60.6, -1.4)], mat, { caps: false, crease: 80 })); });
/** Scarf with one end over the breast; roll = false when a collar hides what is around the neck. */
export const scarf = (mat, { long = 24, side = 1, roll = true } = {}) => (q, L) => {
    if (roll) furCollar(mat, 1.6)(q, L);
    const way = [54, 48, 42, 54 - long].map((z, i) => onTrunk(L, z, side * (4 + i * 0.5), 1, 0.6));
    q.detail(() => strap(q, way, 7.4, 1.2, mat));
};
export const epaulettes = (mat = brass, fringe) => (q) => { for (const s of [1, -1]) q.push().move(-0.6, s * 15.6, 53.4).rotX(-s * 0.3).box(-4.4, -5.6, 0, 4.4, 5.6, 1.8, mat, { bevel: 0.5 }).pop(); if (fringe) q.detail(() => { for (const s of [1, -1]) q.box(-4.6, s * 20.6 - 0.9, 47.6, 4.2, s * 20.6 + 0.9, 51.6, fringe); }); };
/** Small coloured things on the breast: [y, z, width, height, material]. */
export const badges = (...list) => (q, L) => q.detail(() => { for (const [y, z, w, h, mat] of list) { const [p, out] = onTrunk(L, z, y, 1, 0); q.push().move(...p).rotZ(Math.atan2(out[1], out[0])).box(-1, -w / 2, -h / 2, 0.8, w / 2, h / 2, mat).pop(); } });
export const medals = badges([-9.6, 40, 3, 5.6, flat('gold:5')], [-6, 40, 3, 5.6, flat('red:4.6')], [-7.8, 46, 7.4, 2, flat('teal:4.4')]);
/** Belt with cartridges from the left shoulder to the right hip. */
export const bandolier = (mat = brass, belt = leather('wood:2.2')) => (q, L) => {
    const at = (t) => onTrunk(L, 50 - 32 * t, -9 + 20 * t, 1, 0.4);
    q.detail(() => strap(q, [0, 0.33, 0.66, 1].map(at), 6.4, 1.2, belt));
    q.level(() => {}, () => { for (let i = 0; i < 9; i++) { const [p, out] = at((i + 0.7) / 10); q.push().move(...p).rotZ(Math.atan2(out[1], out[0])).rotX(-0.5).cyl(2, 0, -3.4, 3.4, 0.95, 0.7, mat, { n: 5 }).pop(); } });
};
/** Broad ribbon from the right shoulder to the left hip and back up. */
export const sash = (mat) => (q, L) => q.detail(() => { for (const way of [1, -1]) strap(q, [0, 0.33, 0.66, 1].map((t) => onTrunk(L, 53 - 38 * t, 9 - 21 * t, way, 0.3)), 7.6, 0.8, mat); });
/** Row of pouches over the breast. */
export const chestRig = (mat = canvas('olive:3.6'), { n = 4, z = 25, high = 13 } = {}) => (q, L) => q.detail(() => {
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.52; around(q, a, girth(L, z, 0.6), z, (r) => pouch(r, [-1, 4.6], 8.4, high, mat, { flap: mat })); }
});
/** Strips of cloth in the colours of the ground that break up the outline, around places [x, y, z] of a part: [how many, half depth, half width]. */
export const strips = (list, places) => (q) => q.fine(() => { let no = 0; for (const [x, y, z, n, d, w] of places) for (let i = 0; i < n; i++) { const a = ((i + hash(no, 1, 9) * 0.7) / n) * TAU, c = Math.cos(a), s = Math.sin(a), long = 7 + 7 * hash(no, 2, 9), up = z + 3 * hash(no, 3, 9), at = [x + c * d, y + s * w]; q.poly([[at[0] - s * 1.7, at[1] + c * 1.7, up], [at[0] + s * 1.7, at[1] - c * 1.7, up], [at[0] + c * 2.4, at[1] + s * 2.4, up - long]], [c, s, 0.3], list[no++ % list.length]); } });
const cup = (q, r, mat, { lo = -7, hi = 6, wide = 1 } = {}) => tiers(q, (near) => sleeve(q, pick(near, 6, 7, 11), near, [[lo, r, r * wide], [lo + 1, r * 1.12, r * 1.12 * wide, 0, 0, 1, 2], [0, r * 1.06, r * 1.06 * wide], [hi * 0.7, r * 0.72, r * 0.72 * wide, 0, 0, 1, 1], [hi, 0, 0]], mat));

// ---- limbs
/** Shoulder piece. */
export const pauldron = (mat, r = 8.6) => (q) => { cup(q, r, mat, { lo: -8, hi: 7.4 }); q.fine(() => sleeve(q, 11, 2, [[-8.4, r, r], [-8.2, r * 1.16, r * 1.16], [-6, r * 1.16, r * 1.16]], gunLight)); };
const LIMB = { arm: [7, 6.6], fore: [6.4, 6], thigh: [10.4, 9.6], shin: [8.2, 7.8] };
/** Tube around a limb: tubeOf('fore', mat, -4, -20). */
export const tubeOf = (limb, mat, from, to, grow = 0) => (q) => { const [d, w] = LIMB[limb]; q.detail(() => tiers(q, (near) => sleeve(q, pick(near, 5, 6, 10), near, [[to, d * 0.8, w * 0.8, 0, 0, 1, 2], [to + 0.6, d * 0.92 + grow, w * 0.92 + grow], [from - 0.6, d + grow, w + grow], [from, d * 0.8, w * 0.8]], mat))); };
export const kneePad = (mat) => (q) => q.detail(() => { q.level(() => q.box(4.4, -5.4, -6, 9.4, 5.4, 6, mat), () => q.box(4.4, -5.4, -6.4, 9.6, 5.4, 6.4, mat, { bevel: 1.6 })); q.fine(() => sleeve(q, 9, 2, [[-1.3, 8.3, 8, 0.2], [1.3, 8.4, 8.1, 0.2]], leather('ink:3'))); });
export const watch = (mat = steel) => (q) => q.fine(() => { sleeve(q, 8, 2, [[-26, 3, 2.6, 0.4], [-25.9, 3.8, 3.4, 0.4], [-24.4, 3.8, 3.4, 0.4], [-24.3, 3, 2.6, 0.4]], leather('ink:3')); q.push().move(0.4, -3.2, -25.2).rotX(TAU / 4).cyl(0, 0, 0, 1, 1.9, 1.7, mat, { n: 8 }).pop(); });

// ---- on the belt
/** Pistol in its bag, hangs beside the thigh; for onBelt(). */
export const holster = (mat = leather('wood:2.4'), butt = gun) => (q) => { q.detail(() => q.extrude('x', [[-4.4, 1], [5, 1], [3, -17], [-1.6, -17]], -0.4, 4, mat)); q.fine(() => q.box(0.6, -3.4, 0.6, 3, 1.2, 6.4, butt)); };
export const radioBox = (q) => q.detail(() => { q.box(-0.6, -3.6, -9, 3.6, 3.6, 4, metal('ink:5')); q.fine(() => q.rod([1.6, 2.4, 4], [1.6, 2.4, 18], 0.5, gun, { n: 4 })); });
