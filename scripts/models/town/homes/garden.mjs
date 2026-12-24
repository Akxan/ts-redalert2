// What people put into their gardens: glass house, pond, gnome, walls, roses, things that wait for somebody at the door.
import { H, M, MAT, TAU } from '../../lib/house.mjs';

const WHITE = H.wood('white:6');
const WATER = M.make((o, s, t, w, h, X, Y) => { M.set(o, 'teal:2.6', 0.85 + H.noise3(X * 0.5, Y * 0.5, 3) * 0.5); if (H.noise3(X * 0.9 + 7, Y * 2.4, 1) > 0.66) M.set(o, 'glass:5.4'); }, { edge: 0, surface: 'glass', kind: 'none' });
// ---------------------------------------------------------------- walls
// Low garden wall with a coping of stone along points [x, y], with a pier and a ball where a list says so: piers = numbers of the points.
export function gardenWall(m, points, { h = 5.6, t = 1.9, mat = H.brick('brick:3.8'), coping = MAT.light, piers = [], tall = h + 3.4 } = {}) {
    points.slice(1).forEach((b, i) => { const a = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); H.stand(m, a[0], a[1], 0, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => { const from = i ? t / 2 : -t / 2; m.box(from, -t / 2, -1, l + t / 2, t / 2, h, mat); m.box(from + (i ? 0.4 : -0.4), -t / 2 - 0.4, h - 0.1, l + t / 2 + 0.4, t / 2 + 0.4, h + 0.7, coping); }); });
    for (const i of piers) { const [x, y] = points[i], r = t / 2 + 0.7; m.box(x - r, y - r, -1, x + r, y + r, tall, mat); m.box(x - r - 0.5, y - r - 0.5, tall, x + r + 0.5, y + r + 0.5, tall + 0.8, coping); m.detail(() => m.round(1.3, (n) => m.ball(x, y, tall + 1.8, 1.25, coping, { n: Math.min(n, 10), rows: 5 }))); }
    return m;
}
// Garden gate of wrought iron in the frame of its hinge: x along it, w wide.
export const ironGate = (m, x, y, turn = 0, { w = 7.4, h = 7.6, mat = H.cast('conifer:2.8'), open = -1.2, z = 0 } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    m.push().rotZ(open);
    for (const q of [0.2, w - 0.2]) m.rod([q, 0, 0.5], [q, 0, h - 1], 0.24, mat, { n: 5 });
    for (const q of [1.2, h - 2]) m.rod([0.2, 0, q], [w - 0.2, 0, q], 0.18, mat, { n: 4 });
    const bow = Array.from({ length: 5 }, (_, i) => [0.2 + ((w - 0.4) * i) / 4, 0, h - 1 + 1.6 * Math.sin((Math.PI * i) / 4)]);
    m.pipe(bow, 0.2, mat, { n: 4 });
    for (let i = 1; i < 5; i++) m.rod([(w * i) / 5, 0, 1.2], [(w * i) / 5, 0, h - 1.2 + 1.6 * Math.sin((Math.PI * i) / 5)], 0.12, mat, { n: 3 });
    m.pop();
}));

// ---------------------------------------------------------------- glass house
// Glass one looks through: the sky in slanted stripes, and panes that were whitened against the sun.
const STREAKS = M.make((o, s, t) => { const u = M.mod(s * 1.1 + t, 9.5); if (u < 3.4 || (u > 4.2 && u < 5)) M.set(o, 'glass:5.8', 1.05 - u * 0.03); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass' });
const CHALK = M.make((o, s, t, w, h, X, Y) => M.set(o, 'glass:6.4', 0.94 + H.noise3(X * 0.6, Y * 0.3, 2) * 0.14), { edge: 0, surface: 'glass' });
const glazed = M.glass('glass:3.8', { px: 4.6, py: 7, frame: 'white:6' }), TOMATO = { size: 0.8, blossom: 'red:4.8', share: 0.2 };
// Lean-to of glass on a wall that faces S: rect = its plan (y0 lies at the house), low and high = its eaves and where it leans on the wall. The door is in
// the end `door` ('E' or 'W') and stands ajar. Behind the panes grow tomatoes, on the bench stand pots.
export function glassHouse(m, [x0, y0, x1, y1], z, { low = 13, high = 20.5, sill = 5, door = 'E', mat = H.brick('brick:3.8'), wood = WHITE } = {}) {
    const deep = y1 - y0, n = Math.round((x1 - x0) / 4.7), p = (x1 - x0) / n, up = (y) => z + low + ((high - low) * (y1 - y)) / deep, d = H.dice(m, `glass ${x0}`), E = door === 'E', [near, far] = E ? [x1, x0] : [x0, x1], way = E ? 1 : -1, gap = [y0 + 3.4, y0 + 10.4];
    // Brick up to the sill, with a gap for the door; floor of slabs.
    m.box(x0 + 0.1, y0 - 0.2, -1, x1 - 0.1, y1 - 0.2, z, MAT.kerb);
    m.box(x0, y1 - 1.6, z - 0.2, x1, y1, z + sill, mat); m.box(far, y0 - 0.1, z - 0.2, far + way * 1.6, y1 - 1.6, z + sill, mat); m.box(near - way * 1.6, gap[1], z - 0.2, near, y1 - 1.6, z + sill, mat);
    m.core(() => { m.poly([[x0, y1 - 0.1, z + sill], [x1, y1 - 0.1, z + sill], [x1, y1 - 0.1, z + low], [x0, y1 - 0.1, z + low]], [0, 1, 0], glazed); m.poly([[x0, y1, z + low], [x1, y1, z + low], [x1, y0, z + high], [x0, y0, z + high]], [0, high - low, deep], glazed); for (const [x, s] of [[x0 + 0.1, -1], [x1 - 0.1, 1]]) m.poly([[x, y0, z], [x, y1, z], [x, y1, z + low], [x, y0, z + high]], [s, 0, 0], glazed); });
    const pane = (pts, mat) => { if (!(m.damaged && d.chance(0.45))) m.sheer(() => m.poly(pts, undefined, mat)); };
    m.detail(() => {
        const b = 0.34;
        m.box(x0 - 0.3, y1 - 1.8, z + sill, x1 + 0.3, y1 + 0.3, z + sill + 0.6, wood); m.box(x0 - 0.1, y1 - 0.9, z + low - 0.5, x1 + 0.1, y1 + 0.1, z + low + 0.4, wood); m.box(x0 - 0.1, y0 - 0.1, z + high - 0.7, x1 + 0.1, y0 + 0.7, z + high + 0.5, wood);
        for (let i = 0; i <= n; i++) { const x = Math.min(x1 - b, Math.max(x0 + b, x0 + i * p)); m.box(x - b, y1 - 0.8, z + sill + 0.5, x + b, y1, z + low - 0.4, wood); m.beam([x, y1 - 0.4, z + low + 0.1], [x, y0 + 0.4, z + high], b * 2, 0.7, wood); }
        for (let i = 0; i < n; i++) { const [a, c] = [x0 + i * p + 0.3, x0 + (i + 1) * p - 0.3]; pane([[a, y1 - 0.4, z + sill + 0.6], [c, y1 - 0.4, z + sill + 0.6], [c, y1 - 0.4, z + low - 0.5], [a, y1 - 0.4, z + low - 0.5]], STREAKS); pane([[a, y1 - 0.6, up(y1 - 0.6) + 0.1], [c, y1 - 0.6, up(y1 - 0.6) + 0.1], [c, y0 + 0.6, up(y0 + 0.6) + 0.1], [a, y0 + 0.6, up(y0 + 0.6) + 0.1]], i & 1 ? CHALK : STREAKS); }
        for (const [x, s, from] of [[far, way, z + sill], [near, -way, z]]) {
            m.beam([x + s * 0.4, y1 - 0.4, z + low - 0.1], [x + s * 0.4, y0 + 0.3, z + high - 0.2], 0.7, 0.8, wood);
            for (const y of from === z ? [gap[0] - 0.4, gap[1] + 0.4] : [(y0 + y1) / 2 - 2.4, (y0 + y1) / 2 + 2.4]) m.box(x + s * 0.1, y - b, from - 0.1, x + s * 0.8, y + b, up(y) - 0.3, wood);
            m.box(x + s * 0.2, y0, z + low - 0.6, x + s * 0.7, y1 - 0.4, z + low, wood);
        }
        // The door, its lower half boarded.
        m.push().move(near, gap[0], z); m.rotZ(way * -0.9); const w = gap[1] - gap[0] - 0.2, h = low - 0.8;
        for (const [a, c] of [[0, 0.8], [w - 0.8, w]]) m.box(-0.3, a, 0.3, 0.3, c, h, wood); for (const [a, c] of [[0.3, 1.1], [4.2, 4.9], [h - 0.8, h]]) m.box(-0.25, 0.7, a, 0.25, w - 0.7, c, wood); m.box(-0.15, 0.7, 1, 0.15, w - 0.7, 4.3, wood);
        m.pop();
    });
    // Tomatoes along the house wall, the bench with pots at the front.
    m.detail(() => {
        const leaf = H.foliage('leaf:4.6', TOMATO), k = Math.floor((x1 - x0 - 5) / 5.4);
        for (let i = 0; i < k; i++) { const x = x0 + 3.4 + ((x1 - x0 - 6.8) * i) / (k - 1), h = d(9, 13.4); m.rod([x, y0 + 1.8, z], [x, y0 + 1.8, z + h + 1], 0.13, MAT.pine, { n: 3 }); m.lathe(x, y0 + 1.8, [[0.5, z], [1.5, z + h * 0.35], [1.2, z + h * 0.75], [0.1, z + h]], leaf, { n: 5, bottom: null, open: true, smooth: true }); }
        m.box(x0 + 2, y1 - 5.6, z + 4, x1 - 2.2, y1 - 2, z + 4.5, MAT.board); for (const x of [x0 + 2.6, (x0 + x1) / 2, x1 - 2.8]) m.box(x - 0.3, y1 - 5.4, z - 0.1, x + 0.3, y1 - 4.8, z + 4.1, MAT.board);
        for (let i = 0; i < 4; i++) { const x = x0 + 4 + i * ((x1 - x0 - 8) / 3), r = d(0.8, 1.1); m.cyl(x, y1 - 3.8, z + 4.5, z + 4.5 + r * 1.5, r * 0.7, r, MAT.potClay, { n: 7 }); H.blossoms(m, x, y1 - 3.8, z + 4.4 + r * 1.5, r * 1.2, d(1.8, 3), ['field:5.4', 'gold:5.4', 'field:4.6', 'violet:5'][i], d); }
    });
    return m;
}

// ---------------------------------------------------------------- water
// Small pond with a rim of stones and lilies, rx x ry its half axes.
export function pond(m, x, y, { rx = 5.4, ry = 3.8, z = 0, lilies = 3 } = {}) {
    const n = 11, d = H.dice(m, `pond ${x}`), rim = Array.from({ length: n }, (_, i) => { const a = (TAU * i) / n; return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; });
    m.prism(rim, z - 0.6, z + 0.22, WATER);
    return m.detail(() => {
        rim.forEach(([a, b], i) => { const s = H.stone(['stone:4.6', 'stone:5.4', 'stone:4'][i % 3]), l = d(1.5, 2); m.push().move(a, b, z - d(0.35, 0.7)).rotZ((TAU * i) / n + d(-0.3, 0.3)); m.box(-d(0.9, 1.3), -l, 0, d(0.7, 1.1), l, d(0.9, 1.5), s, { bevel: 0.4 }); m.pop(); });
        for (let i = 0; i < lilies; i++) { const a = i * 2.3 + 0.5, X = x + rx * 0.45 * Math.cos(a), Y = y + ry * 0.45 * Math.sin(a), r = d(0.8, 1.2); m.cyl(X, Y, z + 0.2, z + 0.34, r, r, H.wood('leaf:4.2'), { n: 8 }); if (i === 1) m.lathe(X, Y, [[0.2, z + 0.34], [0.7, z + 0.9], [0.1, z + 0.9]], H.ceramic('blossom:6'), { n: 7 }); }
    });
}
// Garden gnome, 60 cm high, looking to +y; rod = he fishes.
export const gnome = (m, x, y, z = 0, { turn = 0, coat = 'cloth:3.6', cap = 'red:4.4', rod = false } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    const glaze = (c) => H.ceramic(c);
    m.lathe(0, 0, [[0.95, 0], [1.05, 0.7], [0.72, 1.9], [0.45, 2.5]], glaze(coat), { n: 9, smooth: true }); m.ball(0, 0.06, 2.95, 0.62, glaze('skin:5'), { n: 9, rows: 6 });
    m.lathe(0, 0, [[0.72, 3.05], [0.6, 3.5], [0.02, 5.1]], glaze(cap), { n: 9 }); m.lathe(0, 0.34, [[0.04, 1.4], [0.56, 2.5], [0.48, 2.9]], glaze('white:6'), { n: 8, smooth: true });
    m.fine(() => { m.ball(0, 0.68, 2.95, 0.17, glaze('blossom:4.6'), { n: 6, rows: 4 }); for (const s of [-1, 1]) m.box(s * 0.5 - 0.35, 0.3, 0, s * 0.5 + 0.35, 1.3, 0.5, glaze('wood:2.4'), { bevel: 0.15 }); });
    for (const s of [-1, 1]) m.rod([s * 0.6, 0.1, 2.1], [s * 0.5, 1, 1.4], 0.22, glaze(coat), { n: 5 });
    if (rod) { m.rod([0.5, 0.9, 1.3], [0.2, 4.4, 4.2], 0.09, MAT.oak, { n: 4, r1: 0.05 }); m.rod([0.2, 4.4, 4.2], [0.2, 4.5, 0.2], 0.04, H.wood('white:5'), { n: 3 }); }
}));
// Bath for birds: bowl of stone on a foot.
export const birdBath = (m, x, y, z = 0, { mat = MAT.light } = {}) => m.level(() => m.lathe(x, y, [[1.5, z], [0.6, z + 2], [0.6, z + 5], [2.4, z + 6.6]], mat, { n: 7, top: WATER }), () => { m.lathe(x, y, [[1.7, z], [1.5, z + 0.7], [0.75, z + 1.2], [0.6, z + 3], [0.75, z + 4.8], [1.3, z + 5.4], [2.5, z + 6.2], [2.6, z + 6.8], [2.3, z + 6.8], [2.1, z + 6.4]], mat, { n: 14, top: WATER }); });

// ---------------------------------------------------------------- small things
// Rose on a stem as gardeners like it: a ball of flowers at the height of a hip, tied to a stake.
export const standardRose = (m, x, y, { z = 0, h = 8.4, r = 2, c = 'red:4.6' } = {}) => m.detail(() => {
    m.rod([x, y, z - 0.2], [x, y, z + h], 0.2, H.wood('wood:3.2'), { n: 4 }); m.sway(0.08);
    const ball = H.foliage('leaf:3.6', { size: 0.8, blossom: c, share: 0.42 });
    m.level(() => m.ball(x, y, z + h, r, ball, { n: 7, rows: 4 }), () => m.ball(x, y, z + h, r, ball, { n: 11, rows: 6 })); m.sway(0);
});
// Two bottles of milk and the morning paper, as they wait on a doorstep.
export const milkBottles = (m, x, y, z) => m.detail(() => {
    const glass = H.ceramic('white:6.6'), foil = H.plate('steel:5.6');
    for (const [a, b, c] of [[0, 0, 0.42], [1.1, 0.3, 0.42]]) m.level(() => m.cyl(x + a, y + b, z, z + 1.9, c, c * 0.7, glass, { n: 6 }), () => m.lathe(x + a, y + b, [[c, z], [c, z + 1.2], [c * 0.55, z + 1.7], [c * 0.62, z + 2]], glass, { n: 8, top: foil }));
    m.rod([x - 2.6, y + 0.6, z + 0.34], [x - 0.9, y + 1.2, z + 0.34], 0.34, H.cloth('white:5.4'), { n: 6 });
});
// Watering can, its spout to +x.
export const wateringCan = (m, x, y, z = 0, { turn = 0, c = 'steel:5' } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    const mat = H.plate(c); m.round(1, (n) => m.lathe(0, 0, [[1.05, 0], [1, 2.2], [0.8, 2.6]], mat, { n: Math.min(n, 10), top: MAT.void }));
    m.rod([0.9, 0, 0.6], [2.9, 0, 2.9], 0.2, mat, { n: 5 }); m.rod([2.7, 0, 2.6], [3.2, 0, 3.2], 0.22, mat, { n: 7, r1: 0.55 }); m.pipe([[-0.9, 0, 0.8], [-1.7, 0, 1.8], [-0.8, 0, 3.3], [0.6, 0, 3], [0.8, 0, 2.5]], 0.13, mat, { n: 4 });
}));
