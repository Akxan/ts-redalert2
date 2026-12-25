// Weapons in true size, in the frame of the weapon: origin in the middle of the fist around the grip, x along the barrel, z up. Centimetres.
// The other hand holds, the butt lies and the eye looks where the stance of its rig says, see stances.mjs.
import { pick, ribbon, sagging, tiers } from '../lib/bodies.mjs';
import { CM, LENGTHS } from '../lib/human.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import { flat, gun, gunLight, leather, metal, web } from './fabric.mjs';

export const wood = leather('wood:3.8', { kind: 'wood' }), dark = metal('gun:1.8');
// Rings around a barrel or a grip, every `pitch` centimetres along it.
export const ringed = (c, pitch = 4.4, deep = 1.7, props) => M.make((o, s, t) => { M.set(o, c); const p = M.mod(t / CM, pitch); if (p < pitch * 0.36) o.tone -= deep; else if (p > pitch * 0.8) o.tone += 0.6; }, { kind: 'metal', surface: 'none', edge: 0.4, ...props });

// Round bar along the barrel. facets: from afar, for everybody, from near.
export const bar = (q, x0, x1, z, r, mat = gun, { y = 0, facets = [4, 4, 6], ...opt } = {}) => tiers(q, (near) => q.rod([x0, y, z], [x1, y, z], r, mat, { n: pick(near, ...facets), ...opt }));
// Side view cut out of a plate: outline [[x, z], ...], thick across.
export const plate = (q, outline, thick, mat, y = 0) => q.extrude('y', outline, y - thick / 2, y + thick / 2, mat);
/** The dark bore and the point from which it fires. */
export const muzzle = (q, x, z, { r = 0.7, y = 0, name = 'muzzle' } = {}) => { q.fine(() => q.rod([x - 0.1, y, z], [x + 0.05, y, z], r, flat('ink:1'), { n: 5 })); q.point(name, x + 0.8, y, z); };
// Sling: hangs in a bow from the stock to the fore-end, close to the gun.
export const sling = (q, from, to, sag, mat = web, side = 1) => q.fine(() => ribbon(q, sagging([from[0], side * 3, from[1]], [to[0], side * 3, to[1]], sag, [0, side, 0]), 2.8, mat));

// Assault rifle, 0.98 m: carrying handle with the rear sight, round fore-end, magazine for 30 rounds.
const HAND_GUARD = ringed('gun:3.2', 4.6);
export const assaultRifle = (q) => {
    plate(q, [[-29, -3.4], [-8, 2.2], [-7, 9.8], [-29, 10]], 4, gun);
    plate(q, [[-7, 3], [16.5, 3], [16.5, 9.8], [-7, 9.8]], 4.8, gunLight);
    bar(q, 16.5, 45, 7.2, 3.4, HAND_GUARD, { facets: [4, 5, 8], r1: 2.9 });
    bar(q, 45, 69, 7.2, 1.5, gunLight, { facets: [3, 4, 6] });
    plate(q, [[7.4, 4], [14, 4], [15.8, -6], [18.8, -12.6], [12.8, -14.6], [9.2, -7]], 3, gun);
    q.detail(() => {
        plate(q, [[-3.2, 3.6], [2.4, 3.6], [1, -6.4], [-4.6, -6.4]], 3.4, gun);
        // Handle over the receiver, with a gap below
        plate(q, [[-5, 9.8], [-3, 9.8], [-1.4, 13], [11, 12.6], [13, 9.8], [15, 9.8], [12.4, 14.8], [-3.4, 16.6]], 2.2, gun);
        plate(q, [[46, 8], [50.6, 8], [48.6, 16.4], [47.4, 16.4]], 1.8, gun);
    });
    q.fine(() => {
        bar(q, 62, 69.2, 7.2, 2, gun);
        q.box(-29.8, -2.2, -3.6, -28.8, 2.2, 10.2, leather('ink:3'));
        q.box(1, 2.2, 6, 8.6, 2.8, 9, dark);
        plate(q, [[2, 3.4], [8, 3.4], [7.4, 0.6], [2.8, 0.6]], 1.6, gun);
        bar(q, 28, 56, 3.4, 0.8, dark);
    });
    sling(q, [-24, -1], [44, 4], 7);
    muzzle(q, 69.2, 7.2);
};
// Machine pistol with a drum, 0.84 m: wooden stock, barrel jacket with slots.
const JACKET = ringed('gun:3.4', 5, 2.2), DRUM = metal('gun:4.4', { edge: 1 });
export const drumGun = (q) => {
    plate(q, [[-30, -6.6], [-7, -0.6], [6, 1], [26, 1], [26, 5], [-6, 5.4], [-30, 6]], 4.2, wood);
    plate(q, [[-6, 4.6], [22, 4.6], [22, 9.6], [-3, 9.6], [-6, 8]], 4, gun);
    bar(q, 22, 51, 7, 2.5, JACKET, { facets: [4, 5, 8] });
    q.push().move(18.6, 0, -5.4).rotX(TAU / 4);
    tiers(q, (near) => q.lathe(0, 0, near === 2 ? [[6.6, -3.4], [7.8, -2.4], [7.8, 2.4], [6.6, 3.4]] : [[7.6, -3.2], [7.6, 3.2]], DRUM, { n: pick(near, 6, 7, 14) }));
    q.fine(() => { q.cyl(0, 0, 3.2, 4.1, 2.4, 2, gun, { n: 6 }); q.cyl(0, 0, -4.1, -3.2, 2, 2.4, gun, { n: 6 }); });
    q.pop();
    q.fine(() => {
        plate(q, [[47, 9], [50, 9], [49.4, 12], [48, 12]], 1.4, gun);
        plate(q, [[8, 9.2], [13, 9.2], [12.6, 11.4], [8.6, 11.4]], 2.4, gun);
        q.box(-30.8, -2.2, -6.8, -29.8, 2.2, 6.2, gunLight);
        q.box(2, 1.8, 6.8, 5, 4.2, 8.2, gunLight);
        plate(q, [[2.4, 1], [9.4, 1], [8.8, -2], [3, -2]], 1.2, gun);
    });
    sling(q, [-25, -3.4], [24, 0.6], 7, leather('wood:2.6'));
    muzzle(q, 51, 7);
};
// Belt-fed machine gun on its bipod, 0.98 m: slotted jacket, box with the belt on the left hand side. Its feet stand 18 below the grip.
const SLOTS = ringed('gun:3', 5.4, 2.4), BELT = M.make((o, s, t) => M.set(o, M.mod(s / CM, 2.4) < 1.5 ? 'gold:4.6' : 'gun:2'), { kind: 'metal', edge: 0, surface: 'none' });
export const machineGun = (q) => {
    plate(q, [[-28, -4.6], [-20, -3.4], [-10, 2.4], [-10, 9.6], [-28, 9.4]], 4.4, gun);
    plate(q, [[-10, 1.8], [22, 1.8], [22, 10.6], [-10, 10.6]], 7, gunLight);
    bar(q, 22, 60, 7.2, 3.1, SLOTS, { facets: [4, 5, 8] });
    for (const s of [1, -1]) q.beam([50, s * 1.6, 5], [54, s * 15, -18], 1.9, 1.9, gun);
    q.box(-2, -15, -8.6, 14, -4, 3, metal('olive:3.4'));
    q.detail(() => {
        bar(q, 60, 69, 7.2, 1.5, gunLight, { facets: [4, 4, 6] });
        plate(q, [[-3.2, 2], [2.4, 2], [1, -6.8], [-4.6, -6.8]], 3.4, wood);
        q.box(-4, -4, 10.4, 17, 4, 12.4, gun, { bevel: 0.8 });
        q.skin([[[1, -10, 3], [13, -10, 3]], [[1, -9, 8.6], [13, -9, 8.6]], [[1, -3.6, 9.4], [13, -3.6, 9.4]]], BELT, { closed: false });
        plate(q, [[26, 10], [28, 10], [30, 15], [40, 15], [40, 16.8], [28.6, 16.8]], 1.8, wood, 1.6);
    });
    q.fine(() => {
        q.box(-29, -2.4, -5, -28, 2.4, 9.8, leather('ink:3'));
        plate(q, [[57, 9], [60, 9], [59, 16.4], [58, 16.4]], 1.6, gun);
        plate(q, [[-7, 12.2], [-3, 12.2], [-4, 16.5], [-6, 16.5]], 2.4, gun);
        q.box(3, 3.4, 6.4, 8, 5.8, 8, dark);
        for (const s of [1, -1]) q.box(51.6, s * 15 - 2, -18.4, 56.6, s * 15 + 2, -17, gun);
        bar(q, 65.6, 69.2, 7.2, 2.2, gun);
        q.box(-2.2, -15.2, -2.8, 14.2, -3.8, -1.8, metal('olive:4.6'));
    });
    muzzle(q, 69.2, 7.2);
};
// Short machine pistol with a thick silencer, 0.72 m: folding stock of wire, red dot on top.
export const silenced = (q) => {
    plate(q, [[-8, 2.6], [20, 2.6], [22, 9.6], [-8, 10]], 4.6, gun);
    bar(q, 21, 56, 7, 2.8, metal('gun:2.2'), { facets: [4, 5, 8] });
    plate(q, [[8, 3], [13, 3], [16.4, -9], [12.4, -10.4]], 2.8, gunLight);
    q.beam([-29, 0, 8.4], [-8, 0, 8.4], 2.4, 2, gun);
    q.box(-30, -2, -4, -27.8, 2, 10, gun);
    q.detail(() => {
        plate(q, [[-3, 3], [2.4, 3], [1.2, -6.4], [-4, -6.4]], 3.2, gun);
        q.box(2, -1.8, 9.8, 10, 1.8, 13.8, gunLight, { bevel: 0.6 });
        plate(q, [[18, 2.8], [21.4, 2.8], [21, -5.4], [19, -5.4]], 2.8, dark);
    });
    q.fine(() => { q.box(9.9, -1.1, 10.8, 10.2, 1.1, 13, M.light('tail')); q.beam([-28, 0, -3], [-9, 0, 4], 1.2, 1.2, gun); for (const x of [24, 52]) bar(q, x, x + 1.6, 7, 3.1, gunLight); });
    sling(q, [-26, 7], [20, 5], 9);
    muzzle(q, 56, 7, { r: 0.9 });
};
// Carbine with a curved magazine, 0.88 m: stock and fore-end of wood, a lamp below the barrel that points out the target.
export const carbine = (q) => {
    plate(q, [[-30, -5.4], [-8, 1], [-7, 7.4], [-30, 5]], 4, wood);
    plate(q, [[-8, 2.4], [18, 2.4], [18, 9.4], [-6, 9.8]], 4.4, gun);
    plate(q, [[18, 3.4], [36, 4], [36, 9.8], [18, 9.8]], 4.8, wood);
    bar(q, 36, 51, 7, 1.6, gunLight, { facets: [3, 4, 6] });
    plate(q, [[7, 3], [13.6, 3], [16.4, -7], [21.6, -13], [16.4, -16.4], [10.4, -8.6]], 3, metal('copper:2.6'));
    q.detail(() => { plate(q, [[-3, 2.8], [2.4, 2.8], [0.6, -6.6], [-4.4, -6.6]], 3.2, wood); plate(q, [[43, 7], [46.4, 7], [45.6, 13], [44, 13]], 1.6, gun); bar(q, 26, 42, 1.4, 1.7, dark, { facets: [4, 4, 6] }); });
    q.fine(() => { bar(q, 41.9, 42.2, 1.4, 1.4, M.light('tail')); q.box(-31, -2.1, -5.8, -29.9, 2.1, 5.4, gun); plate(q, [[14, 9.4], [19, 9.4], [18, 12.2], [15, 12.2]], 2.2, gun); bar(q, 46, 51.2, 7, 2, gun); q.box(2, 2, 6.6, 8, 3.8, 8, dark); });
    sling(q, [-24, -1], [34, 4], 8, leather('wood:2.4'));
    muzzle(q, 51, 7);
};
// Rifle for the long shot, 1.21 m: big glass, heavy barrel, legs folded forward, strips of cloth that break its outline.
const LENS = metal('ink:3');
export const scope = (q, x, z, long, mat = LENS) => {
    bar(q, x, x + long, z, 1.6, mat, { facets: [4, 4, 7] });
    q.detail(() => { bar(q, x + long, x + long + 9, z, 1.8, mat, { facets: [4, 5, 8], r1: 2.9, top: M.glass() }); bar(q, x - 6, x, z, 2.4, mat, { facets: [4, 5, 8], r1: 1.7 }); });
    q.fine(() => { q.cyl(x + long / 2, 0, z + 1, z + 3.6, 1.4, 1.4, mat, { n: 6 }); q.rod([x + long / 2, 1, z], [x + long / 2, 3.4, z], 1.3, mat, { n: 6 }); });
};
export const sniperRifle = (q) => {
    const stock = leather('olive:3.4');
    plate(q, [[-29, -5], [-20, -4.4], [-8, 1.6], [34, 2.4], [34, 6.4], [-6, 7.6], [-10, 5.6], [-29, 6.6]], 4.6, stock);
    plate(q, [[-7, 6], [20, 6], [20, 10], [-7, 10]], 3.8, gun);
    bar(q, 20, 86, 7.8, 1.7, gun, { facets: [3, 4, 7], r1: 1.3 });
    scope(q, 0, 16.5, 16);
    q.detail(() => {
        plate(q, [[-3.4, 2], [2, 2], [0.4, -6.4], [-4.8, -6.4]], 3.4, stock);
        for (const x of [2, 13]) q.box(x, -1.2, 9.6, x + 2.4, 1.2, 15.4, gunLight);
        bar(q, 84, 92, 7.8, 2.4, gun, { facets: [4, 4, 7] });
        for (const s of [1, -1]) q.beam([32, s * 2.6, 3], [57, s * 3.6, 2], 1.6, 1.6, gunLight);
    });
    q.fine(() => {
        plate(q, [[-26, 6.4], [-13, 5.8], [-13, 8.8], [-26, 9.4]], 3.4, leather('olive:4.4'));
        q.beam([2, 1.6, 8.4], [1, 7, 6.4], 1, 1, gunLight); q.ball(0.8, 7.4, 6.2, 1.4, gunLight, { n: 6, rows: 3 });
        plate(q, [[8, 2.6], [17, 2.6], [17.6, -2.4], [9, -2.4]], 2.6, gun);
        for (const [x, z] of [[38, 0], [47, -1.6], [70, 2]]) q.push().move(x, 0, 7.8).rotX(x).box(-2, -0.4, -7 - z * 0.4, 1, 0.4, 0, web).pop();
    });
    sling(q, [-24, -2], [30, 2], 9, leather('olive:2.6'));
    muzzle(q, 92, 7.8, { r: 1 });
};
// ---- pistols
const pistolBody = (q, long, grips = leather('wood:2.6')) => {
    q.box(-4, -1.6, 2.6, long, 1.6, 6.4, gunLight);
    plate(q, [[-4, 3], [1.6, 3], [0.4, -6.6], [-5.2, -6.6]], 2.8, grips);
    q.fine(() => { plate(q, [[2, 3], [7.4, 3], [6.6, 0.4], [2.6, 0.4]], 1.2, gun); plate(q, [[long - 3, 6.2], [long - 1, 6.2], [long - 1.4, 7.6], [long - 2.6, 7.6]], 1, gun); q.box(-3.6, -1.75, 3.2, 0.4, 1.75, 6, dark); });
};
export const pistol = (q) => { pistolBody(q, 14.5); muzzle(q, 14.6, 4.8, { r: 0.8 }); };
export const silencedPistol = (q) => { pistolBody(q, 13); bar(q, 13, 29, 4.8, 1.8, metal('gun:2.2'), { facets: [4, 5, 8] }); muzzle(q, 29, 4.8, { r: 0.8 }); };
// The pistol of the left hand belongs to the lower arm and points where that points to.
export const secondPistol = (q) => { q.push().move(0, 0, -LENGTHS.FORE).rotY(TAU / 4).rotX(TAU / 2); pistolBody(q, 14.5); muzzle(q, 14.6, 4.8, { r: 0.8, name: 'muzzle2' }); q.pop(); };
const nickel = metal('steel:4.8');
export const revolver = (q) => {
    bar(q, 5, 20, 5.4, 1.3, nickel, { facets: [4, 4, 7] });
    bar(q, -0.6, 5, 4.6, 2.3, metal('steel:3.6'), { facets: [4, 5, 7] });
    plate(q, [[-5, 6], [-0.6, 7.4], [-0.6, 2], [-1, -6.4], [-6, -7], [-4.4, -1]], 2.8, wood);
    q.fine(() => { q.box(-1, -1.1, 5.8, 19, 1.1, 7.2, nickel); plate(q, [[-3.6, 6.6], [-1, 7], [-3, 9.6], [-5, 9]], 1, nickel); plate(q, [[1, 2.6], [6, 2.8], [5, -0.2], [1.6, -0.2]], 1.1, nickel); plate(q, [[18, 7], [19.6, 7], [18.4, 8.8]], 0.8, nickel); });
    muzzle(q, 20, 5.4, { r: 0.8 });
};
