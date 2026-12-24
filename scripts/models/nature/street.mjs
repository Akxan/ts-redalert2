// Things that players set: flags, beacons, mines. Origin at the foot in the middle.
import { K, M, S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';

// Flag of the player on a mast.
export function flag(m, { h = 40, w = 20, mat = M.cloth('team:4.6', { fold: 0.14 }) } = {}) {
    m.lathe(0, 0, [[4.4, -0.3], [4.4, 1], [3, 1.6], [2.8, 3], [1.4, 3.6]], S.concreteLight, { n: 10 });
    m.rod([0, 0, 3.6], [0, 0, h], 0.8, M.paint('white:5'), { r1: 0.55, n: 8 });
    m.ball(0, 0, h + 0.8, 1.3, M.paint('gold:5'), { n: 8, rows: 5 });
    m.detail(() => { m.rod([1.1, 0, 5], [1.1, 0, h - 1], 0.18, S.pipe, { n: 3 }); m.box(0.5, -0.5, 6, 1.6, 0.5, 7.4, S.steelDark); });
    m.sheer(() => m.flag(0.8, 0, h - 0.6, w, 12, mat, { steps: 8 }));
}
// Beacon that players set: tripod with a dish, a ring of light and a lamp that blinks.
export function beacon(m) {
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 + 0.5; m.beam([Math.cos(a) * 7, Math.sin(a) * 7, 0], [Math.cos(a) * 1.4, Math.sin(a) * 1.4, 11], 1.2, 1.2, S.steelDark); m.cyl(Math.cos(a) * 7, Math.sin(a) * 7, -0.3, 1, 1.8, 1.4, S.steel, { n: 6 }); }
    m.lathe(0, 0, [[2.4, 9], [3.4, 10.4], [3.4, 15], [2.2, 16.4]], S.steelLight, { n: 10, bands: [S.steelDark, S.house, S.steelDark] });
    m.rod([0, 0, 16.4], [0, 0, 27], 0.7, S.pipeDark, { n: 6, r1: 0.5 });
    m.detail(() => { m.lathe(0, 0, [[2.2, 20], [2.2, 21]], S.house, { n: 10 }); m.lathe(0, 0, [[1.7, 23], [1.7, 23.8]], S.house, { n: 8 }); K.fusebox(m, '+y', -1.6, 3.2, 10.8, 3.2, 3.6); });
    m.part('lamp', { casts: false });
    m.ball(0, 0, 28, 1.7, M.light('red'), { n: 8, rows: 5 });
    m.point('light', 0, 0, 28);
    m.anim('BLINK', { kind: 'blink', part: 'lamp', seconds: 1.2, on: 0.6 });
}
// Mine that floats in the sea, half below the water.
export function seamine(m, { r = 6 } = {}) {
    m.ball(0, 0, 1.4, r, M.steel('gun:3', { px: 8, py: 6 }), { n: 10, rows: 6 });
    m.lathe(0, 0, [[r + 0.25, 0.8], [r + 0.5, 1.4], [r + 0.25, 2]], M.paint('red:3.6'), { n: 10, open: true, bottom: null });
    for (const [n, z, q] of [[1, 1, 0], [5, 0.52, 0.85], [6, -0.02, 1]]) for (let i = 0; i < n; i++) { const a = (i * TAU) / n + z, d = [Math.cos(a) * q, Math.sin(a) * q, z], l = Math.hypot(...d), p = (k) => d.map((v, c) => (v / l) * k + (c === 2 ? 1.4 : 0)); m.rod(p(r * 0.96), p(r + 2), 0.75, S.steelDark, { n: 6, r1: 0.5, top: M.paint('red:4.4') }); }
}
export function landmine(m, { r = 5 } = {}) {
    m.lathe(0, 0, [[r, -0.3], [r, 1.2], [r * 0.86, 2], [r * 0.5, 2.1]], M.steel('olive:3.4', { px: 6, py: 6 }), { n: 12 });
    m.lathe(0, 0, [[r * 0.42, 2.1], [r * 0.42, 2.9], [r * 0.3, 3.2]], S.house, { n: 8 });
    m.cyl(0, 0, 3.2, 3.8, 0.7, 0.6, M.light('red'), { n: 6 });
    m.detail(() => { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.cyl(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 1.7, 2.5, 0.35, 0.35, S.pipe, { n: 5 }); } m.pipe([[r * 0.5, 0, 2.3], [0, 1.8, 3.4], [-r * 0.5, 0, 2.3]], 0.25, S.pipe, { n: 4 }); });
}
