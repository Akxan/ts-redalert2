// What people hold in the right hand, in the frame of the weapon: origin at the grip, x along the barrel, z up.
// Nothing is thinner than one unit of the game (1.5 units here), thinner barrels fall apart at the classic zoom.
import { M, S } from '../lib/kit.mjs';
import { TEAM, brass, gun, gunLight, leather, metal, stock, web } from './cloth.mjs';
import { shell } from './body.mjs';

const barrel = (q, x0, x1, z, r, mat = gun, opt = {}) => q.rod([x0, 0, z], [x1, 0, z], r, mat, { n: 6, ...opt });
const grip = (q, mat = gun, x = -0.4) => q.extrude('y', [[x, 0.2], [x + 1.4, 0.2], [x + 0.9, -2.1], [x - 0.4, -2.1]], -0.5, 0.5, mat);
const teamPaint = metal(TEAM);

export const machineGun = (q) => {
    q.extrude('y', [[-5.4, -1.5], [-1.2, -0.4], [-1.2, 1.2], [-5.4, 1.4]], -0.62, 0.62, stock);
    q.box(-1.4, -0.8, -0.35, 5.2, 0.8, 1.55, gun);
    q.box(5.2, -0.72, 0, 8.6, 0.72, 1.35, stock);
    barrel(q, 8.4, 13.4, 0.75, 0.62);
    barrel(q, 12.4, 14, 0.75, 0.86);
    grip(q);
    q.box(1.4, 0.5, -2.7, 4, 2.4, 0.4, web);
    q.detail(() => {
        q.beam([1.2, 0, 1.9], [4.4, 0, 1.9], 0.5, 0.6, gunLight);
        for (const y of [-0.95, 0.95]) q.beam([9.6, y * 0.6, 0.3], [6.6, y, -0.7], 0.55, 0.55, gunLight);
        q.box(12, -0.25, 1.3, 12.6, 0.25, 2.3, gun);
        for (let i = 0; i < 3; i++) q.box(1.8 + i * 0.8, 0.7, 0.5, 2.3 + i * 0.8, 1.5, 1.05, brass);
    });
    q.point('muzzle', 14.4, 0, 0.75);
};
export const drumGun = (q) => {
    q.extrude('y', [[-5.6, -1.9], [-1, -0.4], [4.4, -0.5], [4.4, 0.5], [-1.4, 1], [-5.6, 0.4]], -0.62, 0.62, stock);
    q.box(-1.2, -0.66, 0.3, 4.6, 0.66, 1.6, gun);
    q.box(4.4, -0.7, 0, 9.6, 0.7, 1.5, M.grille('gun:4.6', { pitch: 1.6 }));
    barrel(q, 9.4, 10.6, 0.75, 0.5);
    // Drum below the receiver
    q.rod([2.8, -0.95, -1.4], [2.8, 0.95, -1.4], 1.75, gunLight, { n: 8 });
    q.detail(() => { q.box(9, -0.25, 1.5, 9.5, 0.25, 2.2, gun); q.box(0.4, 0.6, 0.8, 1.4, 1.2, 1.3, gunLight); });
    q.point('muzzle', 11, 0, 0.75);
};
export const silenced = (q) => {
    q.beam([-4.4, 0, 0.9], [-0.6, 0, 0.9], 0.7, 0.7, gun);
    q.box(-4.9, -0.55, -0.8, -4, 0.55, 1.5, gun);
    q.box(-1, -0.75, -0.2, 4.2, 0.75, 1.7, gun);
    q.box(4, -0.85, -0.1, 5.8, 0.85, 1.4, gunLight);
    barrel(q, 5.6, 11, 0.7, 0.85, metal('gun:2'));
    grip(q);
    q.extrude('y', [[1.6, 0], [3, 0], [3.8, -3], [2.5, -3.2]], -0.5, 0.5, gunLight);
    q.detail(() => { barrel(q, 0.2, 3.4, 2.3, 0.6); q.box(3.3, -0.35, 2, 3.6, 0.35, 2.6, M.light('tail')); });
    q.point('muzzle', 11.4, 0, 0.7);
};
const pistolBody = (q, long = 4.4) => {
    q.box(-0.8, -0.62, 0, long, 0.62, 1.4, gunLight);
    grip(q, leather('wood:2.6'), -0.6);
    q.detail(() => q.box(long, -0.35, 0.4, long + 0.5, 0.35, 1.1, gun));
};
export const pistol = (q) => { pistolBody(q); q.point('muzzle', 5.2, 0, 0.7); };
// The pistol of the left hand hangs on the lower arm and points where that points to.
export const secondPistol = (q) => { q.push().move(0.3, 0, -4.7).rotY(Math.PI / 2); pistolBody(q); q.point('muzzle2', 5.2, 0, 0.7); q.pop(); };
export const revolver = (q) => {
    barrel(q, 1.6, 6.2, 0.9, 0.55, metal('steel:4.6'));
    q.rod([0, 0, 0.7], [2, 0, 0.7], 0.95, metal('steel:3.4'), { n: 6 });
    q.extrude('y', [[-0.5, 1.2], [0.6, 0.4], [0, -1.9], [-1.4, -1.9]], -0.5, 0.5, stock);
    q.point('muzzle', 6.7, 0, 0.9);
};
export const sniperRifle = (q) => {
    q.extrude('y', [[-5.8, -1.7], [-3.2, -1.1], [-1, -0.5], [6.4, -0.3], [6.4, 0.7], [-1.4, 0.9], [-5.8, 1]], -0.65, 0.65, stock);
    q.box(-1.2, -0.6, 0.6, 5.4, 0.6, 1.5, gun);
    barrel(q, 5.2, 16.4, 1, 0.55);
    barrel(q, 15.4, 17.4, 1, 0.85);
    barrel(q, -0.8, 1.2, 2.7, 0.95, gun, { r1: 0.62 });
    barrel(q, 1.2, 4, 2.7, 0.62);
    barrel(q, 4, 5.6, 2.7, 0.62, gun, { r1: 1.05, top: S.glass });
    q.detail(() => {
        for (const x of [0.6, 3.4]) q.box(x, -0.3, 1.4, x + 0.6, 0.3, 2.3, gunLight);
        for (const y of [-0.9, 0.9]) q.beam([9.4, y * 0.5, 0.5], [5.6, y, -0.7], 0.5, 0.5, gunLight);
        q.box(1.2, 0.5, 1, 2, 1.5, 1.5, gunLight);
    });
    q.point('muzzle', 17.8, 0, 1);
};
export const launcher = ({ tube = metal('olive:3.4'), mouth = teamPaint, drum = true } = {}) => (q) => {
    barrel(q, -7.4, 7, 2.2, 1.5, tube, { n: 8 });
    barrel(q, -9, -7, 2.2, 2.1, gun, { n: 8, r1: 1.5 });
    q.rod([7, 0, 2.2], [9.6, 0, 2.2], 2.05, mouth, { n: 8, top: S.dark });
    grip(q, stock);
    q.box(-0.6, -0.8, 0, 3.4, 0.8, 1.2, gun);
    if (drum) q.rod([-3.8, -1.7, -0.2], [-3.8, 1.7, -0.2], 2.1, gunLight, { n: 8 });
    q.detail(() => { q.box(3.8, -0.4, -1.8, 4.8, 0.4, 1, stock); q.box(0.4, -2.3, 2.4, 2.2, -1.2, 4, gun); q.box(2.2, -2.1, 2.6, 2.4, -1.4, 3.8, S.glass); });
    q.point('muzzle', 10.2, 0, 2.2);
    q.point('backblast', -9.4, 0, 2.2);
};
export const radCannon = (q) => {
    const body = metal('olive:3');
    barrel(q, -5, 1, 0.8, 1.5, body, { n: 8 });
    q.box(-1.6, -1.5, -0.7, 5, 1.5, 2.2, gun);
    q.rod([5, 0, 0.8], [8.6, 0, 0.8], 1.25, M.light('acid'), { n: 6 });
    const bar = (y, z) => q.beam([4.8, y, z], [10.4, y * 1.15, z], 0.62, 0.62, gunLight);
    bar(1.3, 0.8);
    bar(-1.3, 0.8);
    q.rod([8.6, 0, 0.8], [11.4, 0, 0.8], 1.3, body, { n: 8, r1: 2.1, top: S.dark });
    grip(q);
    q.detail(() => { q.box(0, 1.4, 0, 2.6, 1.75, 1.6, S.hazard); q.pipe([[-4.8, 0, 1.4], [-5.8, 0.2, 2.4], [-6.6, 0.4, 1.4]], 0.6, leather('ink:4'), { n: 5 }); q.box(0.2, -0.5, 2.2, 3.4, 0.5, 3.2, gun); bar(0, 2.1); bar(0, -0.5); });
    q.point('muzzle', 12, 0, 0.8);
};
export const neutronRifle = (q) => {
    const plate = metal('white:5');
    q.box(-4.8, -1, -1.3, -0.6, 1, 1.9, plate, { bevel: 0.5 });
    q.box(-0.9, -1.1, -0.4, 5.4, 1.1, 2.2, plate, { bevel: 0.5 });
    q.box(0, -1.25, 0.4, 4.2, 1.25, 1.3, teamPaint);
    const coil = (x) => q.rod([x, 0, 0.9], [x + 0.9, 0, 0.9], 1.6, gunLight, { n: 6 });
    coil(5.6);
    coil(9.2);
    barrel(q, 5.2, 10.4, 0.9, 0.95, M.light('tesla'));
    q.rod([10.1, 0, 0.9], [12.6, 0, 0.9], 1, plate, { n: 7, r1: 1.9, top: M.light('tesla') });
    grip(q);
    q.detail(() => { coil(7.4); barrel(q, 0.6, 3.6, 2.9, 0.62); q.pipe([[-3.6, 0.5, 1.8], [-1, 0.7, 3.4], [2, 0.4, 2.4]], 0.45, M.light('tesla'), { n: 4 }); });
    q.point('muzzle', 13.2, 0, 0.9);
};
export const autoCannon = (q) => {
    q.box(-3, -1.1, -0.4, 4, 1.1, 2.2, gun);
    for (const [y, z] of [[0.62, 1.4], [-0.62, 1.4], [0, 0.4]]) q.rod([3.8, y, z], [10.6, y, z], 0.55, gunLight, { n: 5 });
    const clamp = (x) => q.rod([x, 0, 1.05], [x + 0.7, 0, 1.05], 1.45, teamPaint, { n: 7 });
    clamp(9);
    q.detail(() => clamp(6));
    q.rod([-0.6, 0.6, -1.4], [2, 0.6, -1.4], 1.4, gunLight, { n: 7 });
    grip(q);
    q.point('muzzle', 11, 0, 1.05);
};
export const dartGun = (q) => {
    q.box(-4.8, -0.7, -1, -0.8, 0.7, 1.2, metal('white:4.8'));
    q.box(-1, -0.8, -0.2, 5, 0.8, 1.7, metal('white:4.8'));
    barrel(q, 5, 13.6, 0.8, 0.6, gunLight);
    q.rod([0.6, 0, 1.4], [0.6, 0, 3.6], 0.95, M.light('plasma'), { n: 6 });
    q.rod([0.6, 0, 3.4], [0.6, 0, 4], 1.15, gun, { n: 6 });
    grip(q);
    q.point('muzzle', 14, 0, 0.8);
};

// ---- things without a barrel; the item hangs below the fist
export const toolCase = (q) => {
    const red = metal('red:4.2');
    q.box(-3.1, -1.3, -5.2, 3.7, 1.3, -1.4, red);
    q.box(-3.3, -1.45, -3.5, 3.9, 1.45, -2.7, metal('white:4.6'));
    q.beam([-1, 0, -0.1], [1.6, 0, -0.1], 0.75, 0.75, gun);
    for (const x of [-1, 1.6]) q.beam([x, 0, -1.6], [x, 0, 0.1], 0.75, 0.6, gun);
    q.detail(() => { for (const y of [-1.5, 1.5]) for (const x of [-1.9, 1.7]) q.box(x, y - 0.12, -3.6, x + 0.8, y + 0.12, -2.4, brass); });
    q.point('tool', 3, 0, -3);
};
// Bundle of dynamite with a clock and a burning fuse.
export const dynamite = (q) => {
    const stick = M.paint('red:3.8', { kind: 'none' });
    for (const [x, y] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) q.oneSided(() => q.rod([x, y, -2.4], [x, y, 2.2], 0.9, stick, { n: 5, bottom: null, top: M.flat('timber:5') }));
    q.box(-1.75, -1.75, -0.5, 1.75, 1.75, 0.4, leather('ink:4'));
    q.box(1.6, -0.9, -0.9, 2.2, 0.9, 0.9, S.black);
    q.detail(() => { q.box(2.15, -0.6, -0.5, 2.35, 0.6, 0.5, M.light('tail')); q.pipe([[0, 0, 2.1], [0.2, 0.3, 3.4], [-0.5, 0.4, 4.4]], 0.32, web, { n: 4 }); });
    q.ball(-0.6, 0.4, 4.8, 0.75, M.light('hot'), { n: 5, rows: 3 });
    q.point('fuse', -0.6, 0.4, 4.9);
};
export const detonator = (q) => { q.box(-0.8, -0.8, -1.4, 0.8, 0.8, 1.7, metal('red:3.4')); q.rod([0, 0, 1.6], [0, 0, 2.6], 0.55, M.light('hot'), { n: 5 }); q.detail(() => q.rod([0, 0.6, 1.6], [0, 0.6, 4.6], 0.3, gun, { n: 4 })); };
export const handbag = (mat) => (q) => { q.box(-1.7, -0.8, -4.4, 1.9, 0.8, -1.8, mat); q.pipe([[-1.2, 0, -1.9], [-0.6, 0, 0], [0.8, 0, 0], [1.4, 0, -1.9]], 0.32, mat, { n: 4, open: true }); };
export const clipboard = (q) => { q.box(-0.6, -2.2, 0, 4, 1.4, 0.4, stock); q.box(-0.2, -1.8, 0.4, 3.6, 1, 0.55, M.flat('white:6')); };
export const bat = (q) => { q.push().rotY(Math.PI / 2); shell(q, [[0.55, -1.4], [0.55, 1.4], [1, 6], [1.15, 9], [0.7, 9.8], [0, 10]], M.paint('timber:4.4', { kind: 'wood' }), { n: 6 }); q.pop(); q.ball(-1.3, 0, 0, 0.8, M.paint('timber:3.4'), { n: 5, rows: 3 }); };
export const camera = (q) => { q.box(-0.4, -1.5, -0.8, 1.2, 1.5, 1.3, S.black); q.rod([1.2, 0, 0.2], [2.4, 0, 0.2], 0.8, gun, { n: 6, top: S.glass }); };
export const drink = (q) => { q.rod([0, 0, -1.6], [0, 0, 1.6], 0.8, M.paint('orange:5', { kind: 'none' }), { n: 6, r1: 1.05 }); q.detail(() => { q.beam([0.3, 0.2, 1.5], [0.7, 0.5, 3.2], 0.4, 0.4, M.flat('red:4')); q.box(-0.9, -0.2, 1.4, 0.3, 0.2, 2.6, M.flat('gold:5')); }); };
