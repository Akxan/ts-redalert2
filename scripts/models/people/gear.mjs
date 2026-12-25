// What people carry on the back, around the body and on belts. Drawn in the frame of the body: origin in the hips, z along the
// spine; the back is at x = -2.4, the chest at x = 2.5, the shoulders at z = 8.
import { M, S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { TEAM, brass, cloth, copper, gun, gunLight, leather, metal, web } from './cloth.mjs';
import { hull, shell } from './body.mjs';

const teamPaint = metal(TEAM), teamCloth = cloth(TEAM), black = leather('ink:4');

// ---- on the back
export const pack = ({ mat = cloth('sand:3'), roll = cloth('olive:4.2'), spade = true } = {}) => (q) => {
    q.box(-5, -2.5, 1.6, -1.9, 2.5, 7.2, mat, { bevel: 0.7 });
    q.box(-5.7, -1.6, 2, -4.9, 1.6, 4.8, mat);
    q.rod([-3.6, -3.1, 8.1], [-3.6, 3.1, 8.1], 1.25, roll, { n: 6 });
    q.detail(() => {
        for (const y of [-1.7, 1.2]) q.box(-5.15, y, 1.7, -4.7, y + 0.6, 7.6, black);
        if (spade) { q.beam([-4.4, 2.8, 1], [-4.4, 2.8, 6.6], 0.6, 0.5, leather('wood:4')); q.box(-5.1, 2.5, -1, -3.7, 3.1, 1.4, gunLight); }
        q.rod([-3.6, -3, 2.6], [-3.6, -3, 4.8], 0.9, metal('olive:4.4'), { n: 5 });
    });
};
export const radio = (q) => {
    q.box(-4.9, -2, 1.6, -1.9, 2, 7.4, metal('olive:3.2'));
    q.box(-5.1, -1.5, 4.8, -4.8, 1.5, 6.7, S.louvreDark);
    q.rod([-3.4, -1.5, 7.2], [-3.9, -1.7, 15.5], 0.42, gun, { n: 4, r1: 0.3 });
    q.detail(() => { for (const y of [-0.9, 0.3]) q.box(-5.2, y, 2.6, -4.8, y + 0.6, 3.2, M.light('acid')); });
};
export const jetPack = (q) => {
    q.box(-4.4, -1.4, 0.6, -2, 1.4, 7.6, metal('white:4.8'), { bevel: 0.5 });
    q.both(() => {
        shell(q.push().move(-3.9, 2.3, 0), [[1.55, -0.4], [1.75, 1.4], [1.75, 6.4], [1.2, 8.2], [0, 9.2]], teamPaint, { n: 6, bands: [metal('white:5'), teamPaint, metal('white:5'), teamPaint] });
        shell(q, [[1.75, -2.6], [1.05, -1.1], [1.4, -0.3]], gunLight);
        q.poly(Array.from({ length: 6 }, (_, i) => [1.4 * Math.cos((i * TAU) / 6), 1.4 * Math.sin((i * TAU) / 6), -1.9]), [0, 0, -1], M.light('hot'));
        q.pop();
        // Fin that sticks out to the side
        q.extrude('x', [[3.6, 1], [6.9, 0.2], [6.9, 1.8], [3.6, 5]], -4.3, -3.7, teamPaint);
        q.detail(() => { q.beam([-3.2, 2.6, 4], [2.3, 3.1, 1.8], 0.7, 0.7, gun); q.box(2, 2.5, 1.2, 3.6, 3.6, 2.4, gun); });
    });
    q.box(-4.7, -0.7, 4.6, -4.3, 0.7, 6.4, S.louvreDark);
};
export const coilPack = (q) => {
    q.box(-4.4, -2.6, 0.8, -2, 2.6, 7.4, metal('steel:3.4'), { bevel: 0.6 });
    const core = (profile, mat, opt) => { shell(q.push().move(-4.2, 0, 0), profile, mat, opt); q.pop(); }, winding = (z) => core([[1.3, z - 0.7], [2.45, z], [1.3, z + 0.7]], copper, { n: 7, smooth: false });
    core([[1.35, 1.6], [1.35, 10.6]], metal('steel:2.6'));
    winding(5.4);
    winding(9.4);
    q.ball(-4.2, 0, 11.7, 1.55, M.light('tesla'), { n: 6, rows: 3 });
    q.detail(() => { winding(7.4); q.both(() => q.pipe([[-3.6, 2.4, 3], [-3.6, 4, 4.4], [-1.6, 4.4, 6.6]], 0.6, copper, { n: 4 })); });
    q.point('coil', -4.2, 0, 12);
};
export const tanks = ({ mat = metal('olive:4.4'), glow = M.light('acid') } = {}) => (q) => {
    q.box(-3.6, -2.4, 0.8, -1.9, 2.4, 7, gun);
    q.both(() => {
        shell(q.push().move(-4, 1.75, 0), [[1.2, -0.3], [1.7, 0.8], [1.7, 7], [1.1, 8.3], [0, 8.6]], mat, { n: 7 });
        shell(q, [[1.76, 2.6], [1.76, 5.4]], glow, { n: 7, from: 1.6, to: 4.7 });
        q.detail(() => q.rod([0, 0, 8.3], [0, 0, 9.4], 0.55, gunLight, { n: 5 }));
        q.pop();
    });
    q.detail(() => { q.beam([-4, -1.8, 9.1], [-4, 1.8, 9.1], 0.6, 0.6, gunLight); q.box(-5.9, -0.7, 1.4, -5.4, 0.7, 2.8, S.hazard); });
};
export const chronoPack = (q) => {
    q.box(-4.8, -2.8, 1, -1.9, 2.8, 8, metal('white:5'), { bevel: 0.9 });
    q.push().move(-4.9, 0, 4.8).rotY(-Math.PI / 2);
    shell(q, [[2.1, -0.2], [2.1, 0.5], [1.5, 0.8]], teamPaint, { n: 8, smooth: false });
    shell(q, [[1.55, 0.5], [0, 1]], M.light('tesla'), { n: 8 });
    q.pop();
    q.both(() => { q.oneSided(() => q.rod([-3.4, 2, 7.8], [-4, 2.9, 11.2], 0.6, gunLight, { n: 4, open: true, bottom: null })); q.ball(-4.1, 3, 11.6, 0.95, M.light('tesla'), { n: 5, rows: 3 }); });
    q.detail(() => q.both(() => q.box(-5, 1.9, 1.6, -4.7, 2.4, 2.6, M.light('tesla'))));
    q.point('chrono', -4.6, 0, 9);
};
export const divePack = ({ mat = gunLight } = {}) => (q) => {
    shell(q.push().move(-3.6, 0, 0), [[0, 0.6], [1.6, 1.2], [1.9, 2], [1.9, 6.6], [1.2, 7.8], [0, 8.2]], mat, { n: 8 });
    q.pop();
    q.rod([-3.6, 0, 8], [-3.6, 0, 9], 0.6, gun, { n: 5 });
    q.box(-5.7, -1.95, 3.4, -1.7, 1.95, 4.2, black);
    q.detail(() => q.pipe([[-3.6, 0.4, 8.8], [-1.6, 2.4, 9.8], [1.4, 1.8, 9.4], [2.6, 0.4, 9.7]], 0.45, black, { n: 4 }));
};
export const satchel = (mat = leather('wood:3.4')) => (q) => { q.box(-4.4, -2, 1, -1.9, 2, 5.4, mat, { bevel: 0.5 }); q.box(-4.6, -2.1, 3.4, -3.6, 2.1, 5.6, mat); };
export const rucksack = (mat = teamCloth) => (q) => { q.box(-4.7, -2.2, 1.4, -1.9, 2.2, 7.4, mat, { bevel: 0.9 }); q.box(-5.4, -1.4, 1.8, -4.6, 1.4, 4.2, mat); };
export const quiverOfBombs = (q) => { const stick = M.paint('red:3.8', { kind: 'none' }); q.box(-4.2, -2.2, 1, -1.9, 2.2, 4.6, leather('wood:2.4')); for (const y of [-1.5, 0, 1.5]) q.rod([-3.2, y, 3], [-3.2, y, 7.4], 0.8, stick, { n: 5, top: M.flat('timber:5') }); };

// ---- on the chest and the belt
export const pouches = ({ mat = web, n = 3 } = {}) => (q) => q.detail(() => { for (let i = 0; i < n; i++) { const y = (i - (n - 1) / 2) * 1.75; q.box(2, y - 0.75, 2.2, 3.35, y + 0.75, 4.2, mat); } });
export const vest = (mat, { z0 = 2.6, z1 = 8.1, grow = 0.28 } = {}) => (q, L) => { const w = L.wide * (0.55 + 0.45 * (L.bulk ?? 1)); hull(q, [[3.1 * w + grow, 2.25 + grow, z0], [3.65 * w + grow, 2.5 + grow, 5.7], [3.1 * w + grow, 2 + grow, z1 - 0.3], [2 * w, 1.6, z1 + 0.35]], mat); };
export const bandolier = (mat = brass) => (q) => { q.beam([2.4, -2.5, 2.4], [2.2, 2.2, 7.6], 1.3, 0.7, leather('wood:2.2')); q.detail(() => { for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5; q.box(2.6, -2.5 + 4.7 * t - 0.25, 1.9 + 5.2 * t, 3.05, -2.5 + 4.7 * t + 0.35, 3 + 5.2 * t, mat); } }); };
export const sticks = (n = 5) => (q) => { const stick = M.paint('red:3.8', { kind: 'none' }); for (let i = 0; i < n; i++) { const y = (i - (n - 1) / 2) * 1.35; q.oneSided(() => q.rod([2.7, y, 2], [2.7, y, 5], 0.68, stick, { n: 5, bottom: null, top: M.flat('timber:5') })); } q.box(2.2, -3.2, 3.1, 3.55, 3.2, 3.9, black); q.detail(() => { q.box(3.3, -0.6, 2.9, 3.8, 0.6, 4.1, S.black); q.box(3.75, -0.3, 3.3, 3.9, 0.3, 3.8, M.light('tail')); }); };
export const epaulettes = (mat = brass) => (q, L) => q.both(() => q.push().move(0, 3.2 * (L.bulk ?? 1), 8.35).rotX(-0.3).box(-1.2, -1.5, -0.3, 1.2, 1.6, 0.35, mat).pop());
export const medals = (q) => q.detail(() => { for (const [y, c] of [[-2.1, 'gold:5'], [-1.1, 'red:4.4']]) q.box(2.1, y - 0.4, 5.6, 2.9, y + 0.4, 6.6, M.flat(c)); });
export const collar = (mat, { high = 1.9, wide = 2.7 } = {}) => (q) => { q.push().move(0.1, 0, 8); q.lathe(0, 0, [[wide - 0.6, -0.4], [wide + 0.35, high]], mat, { n: 7, open: true, bottom: null, from: 0.75, to: TAU - 0.75 }); q.pop(); };
export const scarf = (mat = teamCloth) => (q) => { hull(q, [[1.9, 1.9, 8], [2.5, 2.4, 8.5], [2, 1.9, 9.3]], mat); q.box(1.6, 0.6, 4.6, 2.9, 2, 8.6, mat); };
export const holster = (side = 1) => (q) => { q.push().scale(1, side, 1); q.box(-0.9, 2.6, -2.6, 0.9, 3.7, 0.6, leather('wood:2.6')); q.box(-0.6, 2.8, 0.4, 0.6, 3.6, 1.2, gun); q.pop(); };
export const beltPouches = (mat = web) => (q) => q.detail(() => q.both(() => { q.box(0.8, 2.2, -0.7, 2.6, 3.4, 1.1, mat); q.box(-2, 2.4, -0.9, -0.2, 3.5, 1.2, mat); }));
