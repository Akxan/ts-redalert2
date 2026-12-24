// What people hold in the right hand that is no gun, in the frame of the weapon: origin in the middle of the fist, x = forward, z = up.
import { orb, pick, tiers } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import { brass, canvas, flat, gun, gunLight, leather, metal, steel, wood } from './fabric.mjs';

const dark = metal('gun:2');
// ---- tools
// Case of steel, 46 cm long: ribs, clasps, corners, a sign with a wheel.
export const toolCase = (q) => {
    const red = metal('red:4.2');
    q.box(-23, -7, -34, 23, 7, -6, red, { bevel: 1.4 });
    q.beam([-7, 0, 0], [7, 0, 0], 3, 3, gun);
    for (const x of [-7, 7]) q.beam([x, 0, -7], [x, 0, 1], 2, 1.8, gun);
    q.detail(() => {
        q.box(-23.6, -7.6, -18, 23.6, 7.6, -15.6, metal('white:4.6'));
        for (const s of [1, -1]) for (const x of [-15, 10]) q.box(x, s * 7.6 - 0.8, -20, x + 5, s * 7.6 + 0.8, -13, brass);
    });
    q.fine(() => {
        for (const x of [-23.6, 20]) for (const z of [-34.4, -9]) q.box(x, -7.5, z, x + 3.6, 7.5, z + 3.4, gunLight);
        for (const s of [1, -1]) { q.push().move(0, s * 7, -26).rotX(-s * TAU / 4).cyl(0, 0, 0, 0.7, 4.2, 4.2, flat('white:5.4'), { n: 10 }).torus(0, 0, 0.8, 2.6, 0.7, flat('cloth:3'), { n: 8 }).pop(); }
    });
    q.point('tool', 20, 0, -20);
};
// Shovel with a pointed blade, 1.2 m.
export const shovel = (q) => {
    tiers(q, (near) => q.rod([-8, 0, 0], [82, 0, 0], 1.7, wood('wood:4.6'), { n: pick(near, 4, 5, 7) }));
    q.extrude('z', [[80, -8.6], [96, -10.4], [107, -7], [112, 0], [107, 7], [96, 10.4], [80, 8.6]], -1.2, 0.4, metal('steel:4.6'));
    q.detail(() => { q.rod([74, 0, 0], [88, 0, 0.4], 2.4, metal('steel:3.4'), { n: 6, r1: 1.6 }); q.beam([-9, -6, 0], [-9, 6, 0], 2.6, 2.6, wood('wood:3.4')); });
};
// ---- bombs
const DYNAMITE = M.make((o, s, t) => { M.set(o, 'red:3.8'); if (t * 12.5 > 13.4 && t * 12.5 < 16) M.set(o, 'cream:4.4'); }, { kind: 'none', surface: 'none', edge: 0.4 });
/** Sticks of dynamite that stand around the middle at places [x, y]; from afar one block. */
export const sticks = (q, places, { r = 2.4, long = 20, mat = DYNAMITE } = {}) => tiers(q, (near) => {
    if (near) { for (const [x, y] of places) q.oneSided(() => q.rod([x, y, -long / 2], [x, y, long / 2], r, mat, { n: pick(near, 0, 4, 7), bottom: null, top: flat('timber:5') })); return; }
    const [xs, ys] = [0, 1].map((i) => places.map((p) => p[i]));
    q.box(Math.min(...xs) - r, Math.min(...ys) - r, -long / 2, Math.max(...xs) + r, Math.max(...ys) + r, long / 2, mat);
});
export const dynamite = (q) => {
    sticks(q, [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]);
    q.detail(() => { for (const z of [-7.4, 4.6]) q.box(-5.4, -5.4, z, 5.4, 5.4, z + 2.6, leather('ink:4')); q.box(4.8, -3.8, -3.6, 7.4, 3.8, 3.4, metal('steel:3.4')); });
    q.fine(() => { q.box(7.3, -2.8, -1.4, 7.7, 2.8, 2.4, M.light('tail')); q.pipe([[5, 3, 3], [4, 4, 12], [2.6, 2.6, 10]], 0.5, flat('gold:4'), { n: 3 }); q.pipe([[5, -3, 3], [4, -4, 12], [2.6, -2.6, 10]], 0.5, flat('cloth:4'), { n: 3 }); });
    q.detail(() => q.pipe([[0, 0, 9.6], [0.6, 1, 15], [-2, 2, 18]], 0.7, canvas('cream:4.6'), { n: 4 }));
    orb(q, [-2.4, 2.2, 19.4], 2, M.light('hot'));
    q.point('fuse', -2.4, 2.2, 19.4);
};
export const detonator = (q) => { tiers(q, (near) => q.cyl(0, 0, -7, 8, 2.4, 2.4, metal('red:3.4'), { n: pick(near, 5, 6, 9) })); q.rod([0, 0, 8], [0, 0, 11], 1.7, M.light('hot'), { n: 6 }); q.detail(() => { q.rod([0, 2, 7], [0, 2, 22], 0.5, gun, { n: 3 }); q.pipe([[0, 0, -7], [-3, 1, -14], [-9, 4, -15]], 0.6, flat('ink:4'), { n: 4 }); }); };
/** A flame that hangs over the open hand. */
export const flame = (q) => { orb(q, [0, 0, 9], 5.4, M.light('fire')); q.lathe(0, 0, [[4.6, 11], [2.6, 18], [0, 25]], M.light('hot'), { n: 6, open: true, bottom: null, smooth: true }); q.detail(() => { q.lathe(2.4, 2.6, [[2, 9], [0, 20]], M.light('fire'), { n: 5, open: true, bottom: null }); q.lathe(-2.6, -2.2, [[2, 8], [0, 18]], M.light('fire'), { n: 5, open: true, bottom: null }); }); q.point('muzzle', 3, 0, 10); };

// ---- of civilians
export const handbag = (mat) => (q) => { q.box(-12, -4, -30, 12, 4, -13, mat, { bevel: 2.4 }); q.detail(() => { q.pipe([[-8, 0, -14], [-5, 0, -4], [0, 0, 0], [5, 0, -4], [8, 0, -14]], 0.9, mat, { n: 5 }); q.box(-12.4, -4.5, -21, 12.4, 4.5, -13, leather('ink:4'), { bevel: 2 }); }); q.fine(() => q.box(-1.8, 4, -23, 1.8, 5.2, -19.6, brass)); };
export const clipboard = (q) => { q.box(-4, -16, -1, 26, 6, 0.4, wood('timber:3.8')); q.box(-2, -14.6, 0.4, 24, 4.6, 0.9, M.make((o, s, t, w, h) => { M.set(o, 'white:6'); if (M.mod(t * 12.5, 3) < 1.2 && s > 0.12 && s < w * 0.8) M.set(o, 'steel:4'); }, { kind: 'none', edge: 0, surface: 'none' })); q.detail(() => q.box(21, -9, 0.6, 26.6, -1, 2, gunLight)); };
export const bat = (q) => { const ash = wood('timber:4.6'); q.push().rotY(TAU / 4); tiers(q, (near) => q.lathe(0, 0, [[2.4, -8], [1.6, -5.6], [1.6, 22], [3.3, 48], [3.4, 74], [0, 78]], ash, { n: pick(near, 5, 6, 10), smooth: true, open: true })); q.fine(() => q.lathe(0, 0, [[1.9, -5], [1.9, 18]], leather('ink:4'), { n: 8, open: true, bottom: null })); q.pop(); };
export const camera = (q) => { q.box(0, -7, -4.6, 6.4, 7, 5, metal('ink:5'), { bevel: 1 }); q.rod([6, 0, 0], [13, 0, 0], 3.8, dark, { n: 8, top: M.glass() }); q.detail(() => { q.box(1, -2.4, 4.8, 5, 2.4, 7.8, metal('ink:5')); q.box(-0.2, -7.2, 0.6, 6.6, 7.2, 2.4, metal('steel:4.8')); q.box(5.8, 3.6, 3, 6.8, 6.4, 4.6, flat('white:6.4')); }); };
export const drink = (q) => { tiers(q, (near) => q.lathe(0, 0, [[3, -8], [4.2, 8]], M.paint('orange:5', { kind: 'none', surface: 'glass' }), { n: pick(near, 5, 7, 11) })); q.detail(() => { q.beam([1, 0.6, 7], [4, 3, 17], 1, 1, flat('red:4.4')); q.push().move(-3.4, 0, 8.6).rotX(0.2).rotZ(0.5).extrude('x', [[-3, 0], [3, 0], [2.2, 3], [0, 4.2], [-2.2, 3]], -0.5, 0.5, flat('gold:5')).pop(); }); };
/** Loop of the leash in the fist; it hangs down to the dog. */
export const leash = (q) => { const strap = leather('wood:2.6'); q.torus(0, 0, -1, 5, 1, strap, { n: 8 }); q.pipe([[4, 0, -5], [14, 0, -22], [34, 0, -36], [58, 0, -36]], 0.9, strap, { n: 4 }); q.detail(() => q.torus(60, 0, -36, 2.4, 0.7, steel, { n: 7 })); };
export const briefcase = (q) => { q.box(-21, -5, -34, 21, 5, -6, leather('wood:2.2'), { bevel: 1.6 }); q.beam([-6, 0, 0], [6, 0, 0], 2.6, 2.4, leather('ink:4')); for (const x of [-6, 6]) q.beam([x, 0, -7], [x, 0, 0.6], 1.6, 1.6, brass); q.detail(() => { q.box(-21.5, -5.5, -14, 21.5, 5.5, -12.6, leather('wood:1.4')); for (const x of [-13, 9]) q.box(x, 4.8, -16, x + 4, 5.8, -11.6, brass); }); };
