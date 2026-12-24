// Tubes, cannons and weapons that shoot rays, in the frame of the weapon like firearms.mjs. Tubes lie on the right shoulder: their axis is 14
// above the grip, the second grip 20 before the first one.
import { pick, tiers } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import { bar, dark, muzzle, plate, ringed, sling, wood } from './firearms.mjs';
import { flat, gun, gunLight, leather, metal, rubber, teamPlate } from './fabric.mjs';

const acid = M.light('acid'), tesla = M.light('tesla'), hose = rubber('ink:4');
const grips = (q) => { plate(q, [[-2.6, 6], [3.2, 6], [1.6, -5.6], [-3.4, -5.6]], 3.2, gun); q.detail(() => plate(q, [[17.4, 8], [22.8, 8], [21.8, -3.4], [18, -3.4]], 3, gun)); };
/** A tube of rings [x, radius] around the axis z. */
const tube = (q, z, rings, mat, facets, opt) => tiers(q, (near) => { q.push().move(0, 0, z).rotY(TAU / 4); q.lathe(0, 0, rings.map(([x, r]) => [r, x]), mat, { n: pick(near, ...facets), ...opt }); q.pop(); });

// Rocket launcher, 1.16 m: soft caps at both ends, the aiming box with its eyepiece on the left, the head of the rocket in the mouth.
const LAUNCH_TUBE = M.make((o, s, t) => { M.set(o, 'olive:4'); const x = t * 12.5; if (x > 8 && x < 12) M.set(o, 'gold:4.4'); else if (M.mod(x, 27) < 1.4) o.tone -= 1.4; }, { kind: 'metal', surface: 'plate', edge: 0.6 });
export const launcher = (q) => {
    tube(q, 14, [[-46, 6.4], [54, 6.4]], LAUNCH_TUBE, [6, 8, 12]);
    for (const [x, r0, r1] of [[-52, 8.6, 7.4], [54, 7.4, 8.6]]) tube(q, 14, [[x, r0], [x + 9, r1]], metal('ink:5'), [6, 8, 12]);
    grips(q);
    q.box(4, -19, 9, 17, -6, 21, gun, { bevel: 1.4 });
    q.detail(() => {
        q.box(16.8, -16.6, 11.6, 17.6, -8.6, 18.6, M.glass());
        q.rod([4, -15, 16], [-1.4, -16, 16], 2.4, rubber('ink:3'), { n: 6, r1: 3 });
        tube(q, 14, [[63, 5.4], [68, 2.6], [70, 0]], metal('cream:5'), [5, 6, 10], { smooth: true, open: true });
        q.box(-16, 0.5, 5, 0, 5.5, 8.4, leather('ink:4'), { bevel: 1 });
    });
    q.fine(() => { q.box(5.6, -19.3, 11, 9.6, -18.8, 13, M.light('green')); q.box(11, -19.3, 11, 14, -18.8, 13, gunLight); for (const x of [-30, 34]) tube(q, 14, [[x, 7], [x + 3, 7]], gun, [6, 8, 12]); });
    sling(q, [-38, 8], [46, 8], 17, undefined, 2);
    q.point('muzzle', 72, 0, 14);
    q.point('backblast', -54, 0, 14);
};
// Flak on the shoulder, 1.18 m: breech with a drum of shells, ribbed barrel with a flash funnel, small shield for the face.
export const flakCannon = (q) => {
    const steel = metal('steel:3.2'), ribs = ringed('gun:3.4', 5, 2.2);
    q.box(-44, -6, 7, -2, 6, 20, steel, { bevel: 2 });
    tube(q, 14, [[-2, 4.6], [44, 4.2]], ribs, [5, 7, 11]);
    tube(q, 14, [[44, 3.4], [50, 4.6], [62, 6.8]], gun, [5, 7, 11], { top: M.dark() });
    // The drum lies across behind the grip
    q.push().move(-15, 0, 1.4).rotX(TAU / 4);
    tiers(q, (near) => q.lathe(0, 0, near === 2 ? [[8.4, -7], [9.6, -5.6], [9.6, 5.6], [8.4, 7]] : [[9.4, -6.6], [9.4, 6.6]], gunLight, { n: pick(near, 5, 7, 11) }));
    q.fine(() => { q.cyl(0, 0, 6.8, 8, 3, 2.4, gun, { n: 6 }); q.cyl(0, 0, -8, -6.8, 2.4, 3, gun, { n: 6 }); });
    q.pop();
    grips(q);
    q.detail(() => {
        q.extrude('x', [[-21, 9], [-6, 9], [-6, 24], [-17, 26], [-21, 20]], 25, 26.6, teamPlate);
        q.box(-52, -4.6, 9, -44, 4.6, 19, rubber('ink:3'), { bevel: 1.4 });
        q.beam([-34, 0, 21], [2, 0, 21], 3, 2.6, gun);
    });
    q.fine(() => { q.torus(26.4, -13.5, 17, 2.8, 0.7, gunLight, { n: 8 }); for (const x of [6, 36]) tube(q, 14, [[x, 5.6], [x + 2.6, 5.6]], gunLight, [5, 7, 11]); q.beam([-30, 6, 16], [-30, 11, 16], 1.6, 1.6, gunLight); });
    q.point('muzzle', 64, 0, 14);
    q.point('backblast', -53, 0, 14);
};
// Three barrels that turn, for men in the air, 0.88 m: motor above the grip, drum below.
export const autoCannon = (q) => {
    q.box(-29, -5, 1, 14, 5, 12, gun, { bevel: 1.6 });
    for (const [y, z] of [[2.3, 8], [-2.3, 8], [0, 4]]) bar(q, 14, 60, z, 1.7, gunLight, { y, facets: [3, 4, 6], top: M.dark() });
    q.push().move(3, 0, -5).rotX(TAU / 4);
    tiers(q, (near) => q.lathe(0, 0, [[7, -5], [7, 5]], gunLight, { n: pick(near, 6, 7, 12) }));
    q.pop();
    q.detail(() => { for (const x of [27, 52]) tube(q, 6.7, [[x, 5.4], [x + 4, 5.4]], x > 40 ? teamPlate : gun, [5, 7, 11]); plate(q, [[-14, 2], [-8.6, 2], [-9.6, -8], [-15, -8]], 3.4, wood); q.beam([24, 0, 1.4], [35, 0, -1.6], 3, 3, wood); });
    q.fine(() => { q.box(-20, -5.3, 4, -6, -4.8, 9, M.hazard({ pitch: 0.6 })); q.rod([-30.6, 0, 6.5], [-29, 0, 6.5], 3.6, dark, { n: 8 }); plate(q, [[-2, 12], [4, 12], [3, 15.6], [-1, 15.6]], 1.6, gun); });
    muzzle(q, 62, 6.7, { r: 0.1 });
};

// ---- rays
// White shell with rings of light; from: how far the light shows. Weapon of those who travel in time.
const shell = metal('white:5');
export const neutronRifle = (q) => {
    q.box(-29, -4.4, -4, -8, 4.4, 10, shell, { bevel: 2 });
    q.box(-8, -4.8, 2.4, 24, 4.8, 13, shell, { bevel: 2 });
    bar(q, 24, 56, 7.4, 3.2, tesla, { facets: [4, 5, 8] });
    for (const x of [24, 37, 50]) tube(q, 7.4, [[x, 5.2], [x + 5, 5.2]], gunLight, [5, 7, 12]);
    tube(q, 7.4, [[55, 3.6], [68, 6.4]], shell, [5, 7, 12], { top: tesla });
    q.detail(() => {
        plate(q, [[-3.4, 3], [2.6, 3], [1, -6.4], [-4.8, -6.4]], 3.4, gun);
        q.box(-2, -5.2, 5.6, 20, 5.2, 8.4, teamPlate);
        q.box(2, -2.4, 13, 15, 2.4, 17.4, gun, { bevel: 1 });
        q.pipe([[-22, 3, 9], [-8, 5.6, 17], [6, 5, 13]], 1.4, tesla, { n: 5 });
    });
    q.fine(() => { q.box(14.8, -1.6, 14, 15.3, 1.6, 16.6, tesla); for (const s of [1, -1]) q.beam([28, s * 4.6, 7.4], [56, s * 4.6, 7.4], 1.4, 1.4, shell); q.box(-24, -4.7, 0, -14, 4.7, 5, gunLight); });
    q.point('muzzle', 69, 0, 7.4);
};
// Laser of the men from the moon: slim white body, gold lens, a battery with cooling fins.
export const laserRifle = (q) => {
    plate(q, [[-29, -4], [-12, 2], [18, 2], [22, 5], [22, 11], [-10, 12], [-29, 9]], 6, shell);
    bar(q, 22, 52, 7.4, 2.4, gunLight, { facets: [4, 5, 8] });
    tube(q, 7.4, [[50, 3], [62, 5]], M.paint('gold:4.8', { gloss: 0.9, surface: 'plate' }), [5, 7, 12], { top: M.light('plasma') });
    q.box(4, -4.4, -10, 16, 4.4, 2, metal('steel:3.4'));
    q.detail(() => { plate(q, [[-3.4, 3], [2.6, 3], [1, -6.4], [-4.8, -6.4]], 3.4, gun); for (const x of [26, 33, 40]) tube(q, 7.4, [[x, 4.4], [x + 2, 4.4]], shell, [5, 7, 10]); q.box(-4, -2, 12, 14, 2, 15.6, teamPlate, { bevel: 1 }); });
    q.fine(() => { for (let i = 0; i < 4; i++) q.box(3.4, -4.9, -8.6 + i * 2.6, 16.6, 4.9, -7.6 + i * 2.6, gunLight); q.box(5.6, -4.8, -9.6, 7.4, 4.8, 1, M.light('plasma')); q.box(-22, -3.3, 1, -12, 3.3, 4, gunLight); });
    q.point('muzzle', 63, 0, 7.4);
};
// Radiation cannon for the hip, 1.12 m: lead drum, glowing core between four bars, funnel. The front handle stands on top.
export const radCannon = (q) => {
    const body = metal('olive:3.4');
    tube(q, 2, [[-34, 7], [-30, 9.4], [-8, 9.4], [-4, 7.6]], body, [5, 7, 11]);
    q.box(-6, -6.4, -6.6, 26, 6.4, 7.4, gun, { bevel: 1.6 });
    bar(q, 26, 58, 1, 5, acid, { facets: [5, 6, 10] });
    tube(q, 1, [[58, 5.4], [64, 6], [76, 9.6]], body, [5, 7, 11], { top: M.dark() });
    q.detail(() => {
        for (const y of [5.6, -5.6]) bar(q, 24, 60, 1, 1.4, gunLight, { y, facets: [0, 3, 4] });
        q.pipe([[23, -3, 7], [25, -3, 13], [35, -3, 13], [37, -3, 7]], 1.4, gun, { n: 5 });
        plate(q, [[-3, 12], [3, 12], [3.4, -1], [-3.4, -1]], 2.6, gun);
        tube(q, 1, [[41, 7.4], [44, 7.4]], gunLight, [0, 7, 11]);
        q.box(6, -6.8, -4, 18, 6.8, 4, M.hazard({ pitch: 0.7 }));
        q.pipe([[-30, 0, 10], [-34, 4, 18], [-42, 8, 14], [-46, 6, 4]], 1.8, hose, { n: 4 });
    });
    q.fine(() => { for (const x of [-27, -13]) tube(q, 2, [[x, 10.1], [x + 2.4, 10.1]], gunLight, [0, 0, 11]); q.rod([8, 0, 7.4], [8, 0, 9.4], 2.8, metal('steel:5'), { n: 8, top: flat('white:5.4') }); q.box(16, -1.4, 7.3, 21, 1.4, 8.4, M.light('red')); });
    q.point('muzzle', 78, 0, 1);
};
// Rifle that shoots darts full of a disease, 1.21 m: white body, glass of violet fluid on top, thin barrel.
export const dartGun = (q) => {
    plate(q, [[-29, -4.6], [-18, -1], [-8, 2], [28, 2.4], [28, 9.6], [-8, 9.6], [-29, 7.4]], 4.6, metal('white:4.8'));
    bar(q, 28, 84, 7.4, 1.7, gunLight, { facets: [3, 4, 7] });
    q.rod([12, 0, 9], [12, 0, 21], 3.6, M.light('plasma'), { n: 7 });
    q.detail(() => {
        plate(q, [[-3.4, 3], [2.4, 3], [1, -6.4], [-4.8, -6.4]], 3.2, metal('violet:3'));
        q.cyl(12, 0, 19.6, 23, 4.2, 3.6, gun, { n: 8 }); q.cyl(12, 0, 8.6, 11, 4.2, 4.2, gun, { n: 8 });
        bar(q, -8, 6, 16, 2, gun, { facets: [4, 5, 8] });
        tube(q, 7.4, [[80, 2], [84, 3.2], [92, 2.2]], metal('violet:3.4'), [4, 6, 9]);
        q.pipe([[12, 0, 22], [20, 3, 24], [30, 2, 14], [34, 0, 9]], 1, M.light('plasma'), { n: 4 });
    });
    q.fine(() => { q.rod([-10, 0, 16], [-8, 0, 16], 2.6, M.glass(), { n: 8 }); for (const x of [-6, 4]) q.box(x, -0.9, 9.4, x + 2, 0.9, 15, gun); for (const x of [40, 52]) tube(q, 7.4, [[x, 2.5], [x + 2, 2.5]], metal('violet:3.4'), [4, 5, 8]); q.box(-24, -2.5, 1, -14, 2.5, 4.4, metal('violet:3')); });
    muzzle(q, 92, 7.4, { r: 1 });
};
