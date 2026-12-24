// What people carry on the back, in the frame of the trunk (webbing.mjs): the back is at x = -12, the shoulders at z = 54. It hangs in the part
// `gear`, which lags a little behind the body.
import { orb, pick, tiers, turned } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import { brass, canvas, copper, flat, gun, gunLight, leather, metal, rubber, teamPlate } from './fabric.mjs';
import { sticks } from './things.mjs';

const hose = rubber('ink:4');
/** Bottle that stands: x, y of its middle, from z0 to z1, r thick. */
const bottle = (q, [x, y], z0, z1, r, mat, { cap = gunLight } = {}) => {
    q.push().move(x, y, 0);
    turned(q, [[0, z0], [r * 0.7, z0 + r * 0.2, 2], [r, z0 + r * 0.7], [r, z1 - r * 0.9], [r * 0.66, z1 - r * 0.2, 2], [0, z1]], mat, [5, 7, 10], { smooth: true });
    q.pop();
    q.detail(() => q.cyl(x, y, z1 - 0.6, z1 + 4, r * 0.32, r * 0.32, cap, { n: 6 }));
};
/** Band of iron around an upright bottle, seen from near only. */
const hoop = (q, [x, y], z, r, mat) => { q.push().move(x, y, z); turned(q, [[r, -1], [r, 1]], mat, [0, 0, 10]); q.pop(); };
const loops = (q, mat = leather('ink:4')) => q.fine(() => { for (const s of [1, -1]) q.beam([-12.6, s * 9.4, 20], [-12.6, s * 9.6, 48], 3.6, 1.4, mat); });

export const satchel = (mat = leather('wood:3.4'), { flap = mat } = {}) => (q) => {
    q.box(-22, -13, 14, -11, 13, 34, mat, { bevel: 2 });
    q.detail(() => { q.box(-23, -13.4, 21, -14, 13.4, 34.6, flap, { bevel: 1.4 }); for (const s of [1, -1]) q.box(-23.8, s * 7 - 1, 17, -22.4, s * 7 + 1, 25, leather('wood:1.8')); });
};
export const rucksack = (mat, { pocket = mat, lid = mat } = {}) => (q) => {
    q.box(-28, -14, 14, -11, 14, 46, mat, { bevel: 4 });
    q.box(-29, -13, 40, -12, 13, 51, lid, { bevel: 3 });
    q.detail(() => { q.box(-33, -9, 17, -27, 9, 32, pocket, { bevel: 2 }); for (const s of [1, -1]) q.box(-26, s * 16.4 - 2.8, 17, -16, s * 16.4 + 2.8, 32, pocket, { bevel: 1.6 }); });
    q.fine(() => { for (const s of [1, -1]) q.box(-29.6, s * 6 - 1.1, 33, -28, s * 6 + 1.1, 43, leather('ink:4')); });
    loops(q);
};
/** Roll of blanket across the back, worn over one shoulder. */
export const blanketRoll = (mat = canvas('steel:3.6'), straps = leather('wood:2')) => (q) => {
    const way = [[-15, -17, 12], [-17.4, -8, 24], [-17.6, 4, 38], [-14, 14.6, 50]];
    tiers(q, (near) => q.pipe(way, 5.6, mat, { n: pick(near, 5, 6, 9) }));
    q.fine(() => { for (const [a, b] of [[way[0], way[1]], [way[2], way[3]]]) { const p = a.map((v, i) => v * 0.6 + b[i] * 0.4), d = a.map((v, i) => (b[i] - v) * 0.12); q.rod(p, p.map((v, i) => v + d[i]), 6.4, straps, { n: 9 }); } });
};
/** Radio with a whip aerial and lamps. */
export const radio = (mat = metal('olive:3.4')) => (q) => {
    q.box(-26, -13, 14, -11.4, 13, 46, mat, { bevel: 1.2 });
    q.rod([-20, -9.6, 45], [-23, -11, 98], 0.9, gun, { n: 4, r1: 0.5 });
    q.detail(() => { q.box(-26.8, -9.6, 31, -25.6, 9.6, 43, M.louvre('ink:4')); q.box(-27, -10, 18, -25.6, 10, 28, metal('olive:4.4')); q.pipe([[-22, 11, 45], [-16, 15, 50], [-4, 16, 46]], 1, hose, { n: 4 }); });
    q.fine(() => { for (const y of [-6, -1]) q.rod([-28, y, 23], [-26.8, y, 23], 1.8, gun, { n: 8 }); for (const y of [4, 7.4]) q.box(-27.4, y - 1, 22, -26.8, y + 1, 24, M.light(y > 5 ? 'red' : 'acid')); q.torus(-23, -11, 97.4, 0.9, 0.4, gun, { n: 5 }); });
    loops(q);
};
// Two engines on a frame, tanks between them. jets = where the flames come out.
const ENGINES = [[[6.8, 5], [6.8, 40], [0, 51]], [[6.8, 5], [6.8, 30], [6.8, 41], [0, 51]], [[4.6, 2], [6.8, 7], [6.8, 30], [6.8, 41], [4.6, 48], [0, 51]]];
export const jetPack = ({ mat = metal('white:4.8'), fins = teamPlate } = {}) => (q) => {
    q.box(-20, -7, 12, -11, 7, 48, metal('steel:3.6'));
    for (const s of [1, -1]) {
        q.push().move(-20, s * 12, 0);
        tiers(q, (near) => q.oneSided(() => q.lathe(0, 0, ENGINES[near], mat, { n: pick(near, 5, 8, 11), open: true, bottom: null, bands: pick(near, [], [null, fins], [null, null, fins]) })));
        turned(q, [[5.4, -6], [4.4, 3]], gunLight, [4, 8, 11], { bottom: M.light('hot') });
        q.fine(() => hoop(q, [0, 0], 41, 7.3, gunLight));
        q.pop();
        q.extrude('x', [[17, 12], [30, 8], [31, 14], [18, 34]].map(([y, z]) => [y * s, z]), -21, -19, fins);
        q.detail(() => { q.beam([-14, s * 14, 24], [10, s * 17.4, 14], 2.4, 2.2, gun); q.box(8, s * 17.4 - 2, 12.6, 15, s * 17.4 + 2, 16.6, gun); });
        q.fine(() => { q.rod([13, s * 17.4, 16], [13, s * 17.4, 20], 1, M.light('red'), { n: 5 }); q.pipe([[-19, s * 5, 49], [-20, s * 8, 53], [-20, s * 12, 50]], 1.1, copper, { n: 4 }); });
        q.point('exhaust', -20, s * 12, -7);
    }
    q.detail(() => { q.box(-21.4, -4, 26, -20, 4, 40, M.louvre('ink:4')); });
    loops(q);
};
// Storage battery with a coil that stands above the head.
export const coilPack = (q) => {
    q.box(-26, -14, 12, -12, 14, 46, metal('steel:3.4'), { bevel: 2 });
    const coil = (z) => turned(q, [[5, z - 2], [9.4, z], [5, z + 2]], copper, [5, 7, 11]);
    q.push().move(-20, 0, 0);
    turned(q, [[5.6, 45], [5, 62]], metal('steel:2.6'), [4, 6, 9]);
    coil(58);
    q.detail(() => { coil(49); coil(53.5); });
    q.pop();
    orb(q, [-20, 0, 66.4], 6, M.light('tesla'));
    q.detail(() => {
        q.box(-27, -10, 17, -25.8, 10, 28, M.louvre('ink:4'));
        for (const s of [1, -1]) q.level(() => q.beam([-20, s * 13, 40], [-6, s * 23, 49], 3.6, 3.6, copper), () => q.pipe([[-20, s * 13, 40], [-18, s * 21, 46], [-6, s * 23, 49]], 2.2, copper, { n: 4 }));
    });
    q.fine(() => { q.box(-27, -8, 33, -25.8, -2, 39, M.light('tesla')); q.rod([-27, 5, 36], [-25.8, 5, 36], 3, flat('white:5.6'), { n: 9 }); for (const s of [1, -1]) q.beam([-26.6, s * 12, 14], [-26.6, s * 12, 44], 1.2, 1, metal('steel:4.8')); });
    q.point('coil', -20, 0, 72);
};
/** Two bottles with a window that shows what is in them. */
export const tanks = ({ mat = metal('olive:4.4'), glow = M.light('acid') } = {}) => (q) => {
    q.box(-17, -13, 16, -11, 13, 42, gun, { bevel: 1 });
    for (const s of [1, -1]) {
        bottle(q, [-21, s * 8.6], 9, 48, 7.4, mat);
        q.detail(() => q.box(-29.2, s * 8.6 - 2.2, 19, -27.6, s * 8.6 + 2.2, 38, glow));
        q.fine(() => { for (const z of [13, 41]) hoop(q, [-21, s * 8.6], z, 8.2, gunLight); q.pipe([[-21, s * 8.6, 51], [-20, s * 4, 55], [-18, 0, 54]], 1.3, copper, { n: 4 }); });
    }
    q.detail(() => { q.beam([-21, -9, 52], [-21, 9, 52], 2, 2, gunLight); q.pipe([[-20, 9, 52], [-12, 18, 50], [2, 19, 30], [12, 16, 18]], 1.8, hose, { n: 4 }); });
};
// Machine of those who jump through time: a ring that glows in a white shell, two horns with rings of copper.
export const chronoPack = ({ mat = metal('white:5') } = {}) => (q) => {
    q.level(() => q.box(-25, -15, 14, -11.6, 15, 48, mat), () => q.box(-25, -15, 14, -11.6, 15, 48, mat, { bevel: 3 }));
    q.push().move(-25, 0, 31).rotY(-TAU / 4);
    turned(q, [[11, -0.4], [11, 3, 1], [7.6, 4]], teamPlate, [5, 8, 12]);
    turned(q, [[7.8, 2.6], [0, 4.4]], M.light('tesla'), [5, 8, 12]);
    q.pop();
    for (const s of [1, -1]) {
        q.push().move(-18, s * 11, 46).rotX(-s * 0.3).rotY(-0.24);
        turned(q, [[2.6, 0], [1.8, 18]], gunLight, [3, 5, 7]);
        q.fine(() => { for (const z of [7, 12]) turned(q, [[2, z - 1.4], [3.8, z], [2, z + 1.4]], copper, [0, 0, 7]); });
        orb(q, [0, 0, 20], 3.8, M.light('tesla'));
        q.pop();
        q.fine(() => q.box(-26, s * 11 - 1.6, 17, -24.8, s * 11 + 1.6, 22, M.light('tesla')));
    }
    loops(q);
    q.point('chrono', -23, 0, 56);
};
/** One big bottle of air across which the hoses run. */
export const divePack = ({ mat = metal('gun:4.6') } = {}) => (q) => {
    bottle(q, [-20, 0], 8, 50, 8, mat);
    q.detail(() => { for (const z of [20, 40]) tiers(q, (near) => q.lathe(-20, 0, [[8.6, z], [8.6, z + 4]], hose, { n: pick(near, 5, 7, 11) })); q.pipe([[-20, 2, 53], [-10, 10, 60], [6, 9, 60], [11, 2, 61]], 1.2, hose, { n: 5 }); q.box(-13, -8, 18, -11, 8, 46, hose); });
    q.fine(() => { q.rod([-20, -5, 52], [-20, 5, 52], 1.6, gunLight, { n: 7 }); q.rod([-20, 5, 52], [-20, 7, 52], 2.6, metal('gold:4.4'), { n: 8 }); });
};
/** Box of leather with sticks of dynamite standing in it. */
export const bombBox = (q) => {
    q.box(-26, -13, 12, -11.4, 13, 32, leather('wood:2.4'), { bevel: 1.6 });
    q.push().move(-18.6, 0, 34);
    sticks(q, [[-3, -9], [3, -4.6], [-3, 0], [3, 4.6], [-3, 9]], { r: 2.7, long: 20 });
    q.pop();
    q.detail(() => { q.box(-26.8, -13.8, 25, -11, 13.8, 28, leather('wood:1.6')); q.box(-28, -5, 15, -25.8, 5, 23, M.hazard({ pitch: 0.7 })); });
};
/** Two more rockets for the tube, in their cases beside a satchel. */
export const rocketRack = ({ mat = canvas('olive:3.4'), tip = flat('cream:5') } = {}) => (q) => {
    satchel(mat)(q);
    for (const s of [1, -1]) {
        q.push().move(-19, s * 8.4, 0).rotX(-s * 0.1);
        turned(q, [[4.4, 10], [4.4, 50], [0, 62]], metal('olive:4.2'), [4, 6, 9], { bands: [null, tip] });
        q.fine(() => { for (const z of [15, 44]) hoop(q, [0, 0], z, 4.9, gun); });
        q.pop();
    }
    loops(q);
};
/** Tube with rolled plans, a folding rule and a spanner in a bag of canvas. */
export const plansAndTools = (q) => {
    q.box(-20, -13, 14, -11.4, 13, 31, canvas('sand:3.4'), { bevel: 1.6 });
    q.push().move(-16, -5, 24).rotX(-0.34);
    turned(q, [[4.4, -8], [4.4, 34], [3.6, 34.4], [0, 34]], canvas('wood:3.4'), [4, 6, 10]);
    q.detail(() => turned(q, [[2.9, 33], [2.6, 39], [0, 38.6]], flat('white:6'), [0, 5, 9]));
    q.pop();
    q.detail(() => {
        q.box(-21, -13.4, 22, -13, 13.4, 32.6, canvas('sand:4.2'), { bevel: 1.2 });
        q.extrude('x', [[7, 28], [9.4, 28], [9.4, 42], [12, 45], [11.4, 49], [9.4, 47], [7.4, 47], [5.2, 49], [4.8, 45], [7, 42]], -17.4, -16, metal('steel:4.8'));
        q.box(-15.4, -12.6, 29, -13.6, -9.4, 41, flat('gold:4.6'));
    });
};
const SHELL_HEAD = flat('red:4');
/** Shells for a flak, noses up. */
export const shellRack = (q) => {
    q.box(-25, -14, 12, -11.4, 14, 28, metal('steel:3'), { bevel: 1 });
    q.level(() => q.box(-20.6, -11.4, 28, -16, 11.4, 47, SHELL_HEAD), () => {});
    q.detail(() => { for (const y of [-9.4, -3.1, 3.1, 9.4]) tiers(q, (near) => q.lathe(-18.4, y, near === 2 ? [[2.9, 26], [2.9, 41], [2.3, 45], [0, 51]] : [[2.9, 26], [2.9, 41], [0, 51]], brass, { n: pick(near, 0, 5, 8), bottom: null, open: true, bands: [null, SHELL_HEAD, SHELL_HEAD] })); });
    q.detail(() => q.box(-25.8, -14.6, 21, -10.8, 14.6, 24, leather('wood:1.8')));
};
