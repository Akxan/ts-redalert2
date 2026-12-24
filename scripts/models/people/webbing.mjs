// What people carry on the body, in the frame of the trunk: origin in the hips, belt at z = 12.5, shoulders at 54, chest at x = 13, back at
// x = -12. Everything hangs on a belt, a strap or a ring.
import { around, pick, pouch, strap, tiers, turned } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import { brass, canvas, leather, metal, web } from './fabric.mjs';
import { girth, onTrunk } from './figure.mjs';

// ---- straps
// Way over the shoulder: from the belt in front at y0 to the belt at the back at y1.
const overShoulder = (L, y0, top, y1, grow = 0.3) => [
    ...[[15, 0], [30, 0.45], [42, 0.82], [50, 1]].map(([z, t]) => onTrunk(L, z, y0 + (top - y0) * t, 1, grow)),
    [[-1, top, 55.2 + grow], [0, 0, 1]],
    ...[[49, 0], [35, 0.5], [15, 1]].map(([z, t]) => onTrunk(L, z, top + (y1 - top) * t, -1, grow)),
];
export const suspenders = (mat = web, { front = 8.6, top = 9.6, back = 6, wide = 4.2 } = {}) => (q, L) => {
    q.detail(() => { for (const s of [1, -1]) strap(q, overShoulder(L, s * front, s * top, s * back), wide, 0.9, mat); });
    q.fine(() => { for (const s of [1, -1]) { const [p, out] = onTrunk(L, 38, s * 9.2, 1, 0.6); q.push().move(...p).rotZ(Math.atan2(out[1], out[0])).box(-0.4, -2.5, -1.4, 1, 2.5, 1.4, brass).pop(); } });
};
// ---- on the belt: fn draws at the origin with x = outwards, y = along the belt, z = up.
export const onBelt = (angle, fn, { z = 12.5, grow = 1.4 } = {}) => (q, L) => around(q, angle, girth(L, 12.5, grow), z, (r) => fn(r, L));
export const ammo = (mat = web, { wide = 11, high = 14, deep = 5.4, flap = mat } = {}) => (q) => q.detail(() => pouch(q, [-1, deep], wide, high, mat, { z: -3.5, flap }));
export const canteen = (cover = canvas('olive:4.2'), cap = metal('gun:4')) => (q) => q.detail(() => tiers(q, (near) => {
    const n = pick(near, 5, 5, 8), oval = (z, k) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * TAU; return [2.6 + Math.cos(a) * 3.4 * k, Math.sin(a) * 6 * k, z]; });
    q.loft([oval(-13, 0.9), oval(-1, 1), oval(2.2, 0.55)], cover, { crease: 60 });
    if (near === 2) q.cyl(2.6, 0, 2, 4.6, 1.8, 1.8, cap, { n: 6 });
}));
export const spade = (cover = canvas('olive:3.8')) => (q) => q.detail(() => {
    q.extrude('x', [[-7, -6], [-4, -14.5], [0, -17.5], [4, -14.5], [7, -6], [7, 2.4], [-7, 2.4]], -0.6, 2.6, cover);
    q.fine(() => q.rod([1, 0, -16], [1, 0, -27], 1.5, leather('wood:4'), { n: 5 }));
});
export const bayonet = (sheath = leather('ink:4'), grip = leather('wood:3')) => (q) => { q.detail(() => q.box(-0.4, -1.5, -22, 1.6, 1.5, 0, sheath)); q.fine(() => { q.box(-0.2, -1.2, 0, 1.8, 1.2, 9, grip); q.box(-0.4, -2.4, -0.4, 2, 2.4, 0.8, metal('steel:4')); }); };
export const smallPouch = (mat = web, { wide = 8, high = 8, deep = 3.4 } = {}) => (q) => q.detail(() => pouch(q, [-0.8, deep], wide, high, mat, { z: -1 }));
export const grenade = (mat = metal('olive:3.6')) => (q) => q.detail(() => {
    q.push().move(1.8, 0, 0);
    turned(q, [[0, -4.4], [2.8, -2.4], [2.9, 1], [0, 4]], mat, [0, 4, 7], { smooth: true });
    q.pop();
    q.fine(() => q.beam([2.2, 0, 5.4], [4.9, 0, -0.4], 1.4, 1, metal('steel:4.6')));
});
// ---- on the back
export const backpack = ({ mat = canvas('sand:3.2'), flap = mat, roll = canvas('olive:4.2'), straps = leather('wood:2.4'), wide = 15, z = [17, 47], deep = 15 } = {}) => (q) => {
    const [lo, hi] = z, x = -12.4, far = x - deep;
    q.box(far, -wide, lo, x + 1.4, wide, hi, mat, { bevel: 3 });
    q.detail(() => {
        q.box(far - 0.9, -wide + 0.6, hi - 13, x, wide - 0.6, hi - 1.2, flap);
        for (const s of [1, -1]) q.box(x - 11.5, s * (wide - 0.8), lo + 2, x - 2, s * (wide + 4), lo + 16, mat, { bevel: 1.4 });
        q.box(far - 4, -8, lo + 2, far + 1, 8, lo + 14, mat, { bevel: 1.5 });
    });
    q.fine(() => { for (const s of [1, -1]) q.box(far - 1.6, s * 8.6 - 1.2, lo + 1, far, s * 8.6 + 1.2, hi - 3, straps); });
    if (roll) bedroll(q, [x - deep * 0.45, hi + 5.6], wide + 3.5, 6.4, roll, straps);
};
const bedroll = (q, [x, z], half, r, mat, straps) => {
    tiers(q, (near) => q.rod([x, -half, z], [x, half, z], r, mat, { n: pick(near, 5, 6, 10) }));
    q.fine(() => { for (const s of [1, -1]) q.push().move(x, s * 8.6 - 1.2, z).rotX(-TAU / 4).lathe(0, 0, [[r + 0.7, 0], [r + 0.7, 2.4]], straps, { n: 10, open: true, bottom: null }).pop(); });
};
