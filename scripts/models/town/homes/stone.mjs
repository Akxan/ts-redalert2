// What the mason of a villa makes: columns, balustrades, pediments, urns, a fountain, and the clipped trees that stand before it.
import { H, M, MAT, TAU } from '../../lib/house.mjs';

export const STONE = H.concrete('cream:6');
// ---------------------------------------------------------------- columns
// Tuscan column from z0 to z1, r = radius of its foot; high = share of it that still stands.
export function column(m, x, y, z0, z1, { r = 1.5, mat = STONE, high = 1 } = {}) {
    const h = z1 - z0, k = r * 0.84, whole = high >= 1, top = z0 + h * high, core = [[r * 1.2, z0], [whole ? r : r * 0.95, whole ? z1 : top]];
    const fine = [[r * 1.34, z0 + 0.8], [r * 1.38, z0 + 1.2], [r * 1.12, z0 + 1.7], [r, z0 + 2.1], [r * 1.01, z0 + h * 0.34], ...(whole ? [[k, z1 - 3], [k * 1.14, z1 - 2.7], [k, z1 - 2.2], [k, z1 - 1.7], [r * 1.2, z1 - 0.9]] : [[r * 0.97, Math.max(z0 + h * 0.35, top - 1.4)], [r * 0.6, top]])];
    m.core(() => m.lathe(x, y, core, mat, { n: 6 }));
    return m.detail(() => { m.box(x - r * 1.45, y - r * 1.45, z0, x + r * 1.45, y + r * 1.45, z0 + 0.9, mat); m.level(() => m.lathe(x, y, [[r * 1.3, z0 + 0.8], [r, z0 + 1.9], ...(whole ? [[k, z1 - 1.8], [r * 1.2, z1 - 0.9]] : [[r * 0.95, top - 1], [r * 0.6, top]])], mat, { n: 9, smooth: true }), () => m.lathe(x, y, fine, mat, { n: 14, smooth: true })); if (whole) m.box(x - r * 1.4, y - r * 1.4, z1 - 1, x + r * 1.4, y + r * 1.4, z1, mat); });
}
// Drum of a fallen column that lies on the ground.
export const fallenDrum = (m, x, y, { r = 1.4, l = 7, turn = 0, mat = STONE } = {}) => { m.push().move(x, y, r * 0.86).rotZ(turn).rotY(TAU / 4); m.round(r, (n) => m.cyl(0, 0, -l / 2, l / 2, r, r * 0.95, mat, { n: Math.min(n, 14) })); return m.pop(); };

// ---------------------------------------------------------------- balustrades
// Balusters from afar: their outline cut out of one plane.
const profile = (t) => 0.3 + 0.36 * Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - 0.12) / 0.6)) * Math.PI)) + (t < 0.09 || t > 0.9 ? 0.3 : 0);
const cut = (c, pitch) => H.once(`balusters ${c} ${pitch}`, () => M.make((o, s, t, w, h) => { const u = Math.abs(M.mod(s, pitch) - pitch / 2); if (u < profile(t / h) * 1.05) M.set(o, c, 1.06 - u * 0.5); else o.index = 0; }, { cut: true, edge: 0, kind: 'masonry' }));
// Balustrade of stone along points [x, y] at height z: plinth, handrail, a pier at every point, balusters between them.
export function balusters(m, points, z, { h = 8, mat = STONE, c = 'cream:6', pitch = 2.4, piers = points.map((_, i) => i) } = {}) {
    points.slice(1).forEach((b, i) => { const a = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); H.stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        const [s, e] = [i, i + 1].map((k, j) => (piers.includes(k) ? 1 : 0) * (j ? -1 : 1) + j * l);
        m.box(s, -0.7, 0, e, 0.7, 0.9, mat); m.box(s, -0.8, h - 1.1, e, 0.8, h - 0.1, mat);
        m.level(() => m.sheer(() => m.texels(4, () => m.poly([[0, 0, 0.9], [l, 0, 0.9], [l, 0, h - 1.1], [0, 0, h - 1.1]], [0, 1, 0], cut(c, pitch)))), () => { const n = Math.max(1, Math.round((l - 1.6) / pitch)); for (let j = 0; j < n; j++) { const x = 0.8 + ((j + 0.5) * (l - 1.6)) / n; m.lathe(x, 0, [[0.4, 0.8], [0.72, 2.7], [0.3, 5.2], [0.55, h - 1]], mat, { n: 5, smooth: true }); } });
    }); });
    for (const i of piers) { const [x, y] = points[i]; m.box(x - 1.15, y - 1.15, z - 0.1, x + 1.15, y + 1.15, z + h, mat); m.detail(() => m.box(x - 1.4, y - 1.4, z + h - 0.1, x + 1.4, y + 1.4, z + h + 0.7, mat)); }
    return m;
}
// Row of teeth under a cornice, in the frame of a wall from x0 to x1, their upper edge at z.
export const dentils = (m, x0, x1, z, { pitch = 2.6, out = 0.7, mat = STONE } = {}) => m.fine(() => { const n = Math.round((x1 - x0) / pitch); for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) * (x1 - x0)) / n; m.box(x - 0.6, -0.1, z - 1.1, x + 0.6, out, z, mat, { skip: '-y' }); } });
// Urn of stone with a flowering plant; plant = null: with a lid.
export const urn = (m, x, y, z, { r = 1.7, mat = STONE, plant = 'red:4.6' } = {}) => m.detail(() => {
    m.level(() => m.lathe(x, y, [[r * 0.6, z], [r * 0.35, z + r * 0.6], [r, z + r * 1.6], [r * 1.05, z + r * 1.9]], mat, { n: 7, smooth: true, top: MAT.earth }), () => m.lathe(x, y, [[r * 0.66, z], [r * 0.6, z + r * 0.3], [r * 0.3, z + r * 0.55], [r * 0.5, z + r * 0.75], [r * 0.95, z + r * 1.3], [r * 0.9, z + r * 1.6], [r * 1.12, z + r * 1.8], [r * 1.08, z + r * 1.95]], mat, { n: 13, smooth: true, top: MAT.earth }));
    if (plant) H.blossoms(m, x, y, z + r * 1.8, r * 1.05, r * 1.7, plant, H.dice(m, `urn ${x} ${y}`));
});

// ---------------------------------------------------------------- before the house
const WATER = M.make((o, s, t, w, h, X, Y) => { const v = H.noise3(X * 0.7, Y * 0.7, 3); M.set(o, 'teal:4', 0.9 + v * 0.4); if (Math.abs(M.mod(Math.hypot(s - w / 2, t - h / 2), 2.6) - 1.3) < 0.24) M.set(o, 'glass:6'); }, { edge: 0, surface: 'glass', kind: 'none' });
const SPRAY = M.make((o, s, t) => { if (M.H(Math.floor(s / 0.3), Math.floor(t / 0.9), 5) < 0.52) M.set(o, 'glass:6.6'); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass', kind: 'none' });
// Fountain: basin of radius r, on a foot a bowl out of which the water runs over.
export function fountain(m, x, y, { r = 8, z = 0, bowl = 3.4, h = 8.4, mat = STONE, dry = false } = {}) {
    const wall = [[r + 0.5, z + 3.4], [r - 0.9, z + 3.4], [r - 0.9, z + 0.6]], sides = (n) => Math.min(Math.max(10, n), 24), foot = [[1.4, z + 0.4], [0.7, z + 3], [0.7, z + h - 2.6], [bowl, z + h]];
    m.core(() => { m.lathe(x, y, [[r + 0.5, z - 0.6], ...wall], mat, { n: 8, top: MAT.dark }); m.lathe(x, y, [[1.2, z + 0.4], [0.7, z + h - 2.6], [bowl, z + h]], mat, { n: 5 }); });
    m.detail(() => m.round(r, (n) => m.lathe(x, y, [[r + 0.5, z - 0.6], [r + 0.5, z + 0.8], [r, z + 0.9], [r, z + 2.6], [r + 0.5, z + 2.7], ...wall], mat, { n: sides(n), top: dry ? MAT.dark : undefined, open: !dry })));
    if (!dry) m.detail(() => m.round(r, (n) => m.cyl(x, y, z + 0.4, z + 2.5, r - 0.8, r - 0.8, WATER, { n: sides(n), bottom: null })));
    m.detail(() => m.level(() => m.lathe(x, y, [...foot, [bowl - 0.5, z + h], [0.8, z + h - 1.2]], mat, { n: 9, smooth: true }), () => m.lathe(x, y, [[1.6, z + 0.4], [1.5, z + 2.8], [0.75, z + 3.4], [1, z + 4.6], [0.6, z + h - 2.6], [1.6, z + h - 2], [bowl, z + h - 0.3], [bowl, z + h], [bowl - 0.4, z + h], [1, z + h - 1.2]], mat, { n: 16, smooth: true })));
    return dry ? m : m.detail(() => { m.cyl(x, y, z + h - 0.9, z + h - 0.1, bowl - 0.6, bowl - 0.5, WATER, { n: 12 }); m.sway(0.05); m.sheer(() => m.lathe(x, y, [[bowl + 0.5, z + 2.4], [bowl + 0.35, z + h - 2], [bowl + 0.05, z + h]], SPRAY, { n: 12, smooth: true, open: true, bottom: null })); m.sheer(() => m.lathe(x, y, [[0.5, z + h - 0.2], [0.2, z + h + 3], [0.9, z + h + 3.6], [1.4, z + h + 2.4]], SPRAY, { n: 8, open: true, bottom: null })); m.sway(0); });
}
// Clipped box tree in a square tub: 'cone', 'ball' or 'spiral' of balls.
export function topiary(m, x, y, z = 0, { h = 13, r = 2.4, kind = 'cone', tub = H.wood('white:5.8'), c = 'leaf:3.4' } = {}) {
    const leaf = H.foliage(c, { size: 0.7, cover: 0.64 }), foot = z + 3.6;
    m.box(x - 1.9, y - 1.9, z, x + 1.9, y + 1.9, foot, tub, { top: MAT.earth });
    m.sway(0.04);
    if (kind === 'cone') m.level(() => m.lathe(x, y, [[0.5, foot - 0.1], [r, foot + 0.9], [0.1, foot + h]], leaf, { n: 7 }), () => m.lathe(x, y, [[0.5, foot - 0.1], [r * 0.9, foot + 0.6], [r, foot + 1.4], [0.1, foot + h]], leaf, { n: 12, smooth: true }));
    else for (const [q, k] of kind === 'ball' ? [[h * 0.5, 1.15]] : [[1.9, 1], [h * 0.46, 0.76], [h * 0.78, 0.5]]) { m.rod([x, y, foot - 0.2], [x, y, foot + q], 0.3, MAT.oak, { n: 4 }); m.level(() => m.ball(x, y, foot + q, r * k, leaf, { n: 7, rows: 4 }), () => m.ball(x, y, foot + q, r * k, leaf, { n: 12, rows: 7 })); }
    return m.sway(0);
}
// Slender cypress, h high and w thick, cut into a spindle.
export function cypress(m, x, y, { h = 50, w = 5, c = 'conifer:3.6', z = 0 } = {}) {
    const leaf = H.foliage(c, { size: 0.9, cover: 0.7 }), r = w / 2, rings = [[0.6, 3], [0.8, 8], [1, 18], [0.9, 32], [0.55, 44], [0.06, 50]].map(([q, u]) => [q * r, z + (u * h) / 50]);
    m.sway(0.03);
    m.core(() => m.lathe(x, y, [rings[0], rings[2], rings[5]], leaf, { n: 6 }));
    m.detail(() => { m.cyl(x, y, z - 0.6, z + 5, 0.7, 0.6, MAT.oak, { n: 5 }); m.level(() => m.lathe(x, y, rings, leaf, { n: 7 }), () => m.lathe(x, y, rings, leaf, { n: 12 })); });
    return m.sway(0);
}
// Couch for the sun, its head to -y, with a towel.
export const lounger = (m, x, y, z, turn = 0, { frame = H.wood('timber:4.6'), cloth = H.canvas('white:6'), towel } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    for (const s of [-1, 1]) { m.box(s * 2.2 - 0.25, -4.6, 2, s * 2.2 + 0.25, 8, 2.5, frame); for (const q of [-3.4, 7]) m.box(s * 2.2 - 0.3, q - 0.3, 0, s * 2.2 + 0.3, q + 0.3, 2.1, frame); }
    m.box(-2, -0.6, 2.2, 2, 7.8, 2.9, cloth, { bevel: 0.2 }); m.push().move(0, -0.5, 2.4).rotX(-0.7); m.box(-2, -5.4, 0, 2, 0.2, 0.7, cloth, { bevel: 0.2 }); m.pop();
    if (towel) m.box(-1.7, 1.4, 2.85, 1.9, 6.6, 3.05, H.cloth(towel));
}));
