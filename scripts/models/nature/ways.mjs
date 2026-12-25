// Railway tracks and fences, one piece per cell. Origin in the middle of the cell, x and y run along its sides.
import { M, S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { hash } from '../lib/noise.mjs';

const BALLAST = M.make((o, s, t) => { const q = hash(Math.floor(o.x / 1.1), Math.floor(o.y / 1.1), Math.floor(o.z / 1.1)); M.set(o, 'stone:3.7', 0.78 + q * 0.4); if (q > 0.86) M.set(o, 'sand:4.4'); }, { edge: 0, kind: 'masonry' });
const SLEEPER = M.make((o, s, t, w, h) => { const along = Math.max(w, h) === w ? s : t; M.set(o, 'wood:2.6', 0.84 + M.H(Math.min(s, t) / 0.8, along / 5, 3) * 0.34); }, { edge: 0.5, kind: 'wood' });
const RAIL = M.paint('copper:2.6', { kind: 'metal', edge: 0.4 }), SHINE = M.paint('steel:5.8', { edge: 0 });
const EDGE = 20, GAUGE = 5.4;
// Middle line of a piece: a curve that leaves its cell square to the side (or through the corner) at both ends.
const bow = (a, b, bend = 0) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; return (t) => [a[0] + (b[0] - a[0]) * t + n[0] * bend * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t + n[1] * bend * 4 * t * (1 - t)]; };
const around = (cx, cy, R, a0, a1) => (t) => [cx + Math.cos(a0 + (a1 - a0) * t) * R, cy + Math.sin(a0 + (a1 - a0) * t) * R];
export const LINES = {
    x: bow([-EDGE, 0], [EDGE, 0]), y: bow([0, -EDGE], [0, EDGE]), down: bow([-EDGE, -EDGE], [EDGE, EDGE]), across: bow([-EDGE, EDGE], [EDGE, -EDGE]),
    // From the middle of a side to a corner opposite to it.
    ...Object.fromEntries([[-1, 1], [-1, -1], [1, 1], [1, -1]].flatMap(([s, c]) => [[`x${s}${c}`, bow([s * EDGE, 0], [-s * EDGE, c * EDGE], s * c * 2.2)], [`y${s}${c}`, bow([0, s * EDGE], [c * EDGE, -s * EDGE], -s * c * 2.2)]])),
    // Quarter turns between two sides.
    ...Object.fromEntries([[1, 1, Math.PI], [-1, 1, -Math.PI / 2], [-1, -1, 0], [1, -1, Math.PI / 2]].map(([a, b, from]) => [`turn${a}${b}`, around(a * EDGE, b * EDGE, EDGE, from, from + Math.PI / 2)])),
};
export function track(m, line, { sleepers, stop = false } = {}) {
    const at = (t) => { const p = line(t), q = line(Math.min(1, t + 0.01)), o = line(Math.max(0, t - 0.01)), l = Math.hypot(q[0] - o[0], q[1] - o[1]); return { p, d: [(q[0] - o[0]) / l, (q[1] - o[1]) / l] }; };
    const steps = Math.hypot(line(0.5)[0] - (line(0)[0] + line(1)[0]) / 2, line(0.5)[1] - (line(0)[1] + line(1)[1]) / 2) > 0.1 ? 5 : 1, length = Array.from({ length: 12 }, (_, i) => Math.hypot(line((i + 1) / 12)[0] - line(i / 12)[0], line((i + 1) / 12)[1] - line(i / 12)[1])).reduce((a, b) => a + b);
    const ribbon = (profile, mat, opt) => m.skin(Array.from({ length: steps + 1 }, (_, i) => { const { p, d } = at(i / steps); return profile.map(([o, z]) => [p[0] - d[1] * o, p[1] + d[0] * o, z]); }), mat, { closed: false, crease: 40, flip: true, ...opt });
    m.oneSided(() => ribbon([[-11.5, -0.4], [-8.6, 1.4], [8.6, 1.4], [11.5, -0.4]], BALLAST));
    for (const [t, w] of [[0, -1], [1, 1]]) { const { p, d } = at(t), end = (profile, mat) => m.poly(profile.map(([o, z]) => [p[0] - d[1] * o, p[1] + d[0] * o, z]), [d[0] * w, d[1] * w, 0], mat); end([[-11.5, -0.4], [-8.6, 1.4], [8.6, 1.4], [11.5, -0.4]], BALLAST); for (const s of [-1, 1]) end([[s * GAUGE - 0.75, 1.4], [s * GAUGE - 0.75, 3.7], [s * GAUGE + 0.75, 3.7], [s * GAUGE + 0.75, 1.4]], RAIL); }
    const n = sleepers ?? Math.max(3, Math.round(length / 6.6));
    for (let i = 0; i < n; i++) { const { p, d } = at((i + 0.5) / n); m.push().move(p[0], p[1], 0).rotZ(Math.atan2(d[1], d[0])).box(-1.5, -8.2, 0.9, 1.5, 8.2, 2.2, SLEEPER).pop(); }
    for (const s of [-1, 1]) m.oneSided(() => { ribbon([[s * GAUGE - 0.75, 1.4], [s * GAUGE - 0.75, 3.7], [s * GAUGE + 0.75, 3.7], [s * GAUGE + 0.75, 1.4]], RAIL, { crease: 1, mats: (r, c) => (c === 1 ? SHINE : RAIL) }); });
    if (stop) { const { p, d } = at(0.94); m.push().move(p[0], p[1], 0).rotZ(Math.atan2(d[1], d[0])); m.box(-1.4, -8, 5, 0.6, 8, 8, S.hazard); for (const s of [-1, 1]) { m.beam([0, s * GAUGE, 0], [0, s * GAUGE, 8], 1.6, 1.6, S.steelDark); m.beam([-9, s * GAUGE, 2], [0, s * GAUGE, 7], 1.2, 1.2, S.steelDark); } m.pop(); }
}
// Mouth of a tunnel: a wall of stone blocks across the cell, the track leads into the dark. The line runs along x.
export function portal(m) {
    const stone = M.brick('stone:4.4', { bw: 6, bh: 4, mortar: 0.72, kind: 'masonry' }), arch = (r, z) => Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI) / 8; return [Math.cos(a) * r, z + Math.sin(a) * r * 0.9]; });
    track(m, bow([-EDGE, 0], [EDGE, 0]));
    m.extrude('x', [[-19, 0], [-12, 0], [-12, 17], ...arch(12, 17).reverse().slice(1, -1), [12, 17], [12, 0], [19, 0], [19, 36], [-19, 36]], -EDGE, -EDGE + 7, stone, { end: stone });
    m.box(-EDGE - 0.4, -13, 0, -EDGE + 0.8, 13, 29, stone);
    m.poly([[-EDGE + 1, -12, 0], [-EDGE + 1, 12, 0], [-EDGE + 1, 12, 17], ...arch(12, 17).map(([y, z]) => [-EDGE + 1, y, z]), [-EDGE + 1, -12, 17]], [1, 0, 0], S.dark);
    m.box(-EDGE - 0.6, -20, 36, -EDGE + 8, 20, 39, S.concreteLight, { bevel: 0.6 });
    for (const s of [-1, 1]) m.box(-EDGE + 7, s * 13, 0, EDGE - 8, s * 19, 10, stone, { bevel: 0.8 });
    m.detail(() => { m.box(-EDGE + 7, -3, 30, -EDGE + 8.4, 3, 34, S.steelDark, { side: S.amber }); m.box(-EDGE + 7, -12.4, 31, -EDGE + 7.8, 12.4, 32, S.hazard); });
}
const POST = M.paint('timber:3.4', { grain: 0.3, spread: 3, kind: 'wood' }), HERD = M.make((o, s, t) => M.set(o, 'timber:4', 0.86 + M.H(t / 1, s / 9, 3) * 0.28), { edge: 0.6, kind: 'wood' });
// Fence of rails between the middle of the cell and the given sides: '+x', '-x', '+y', '-y'
export function fence(m, sides) {
    const pillar = (x, y) => m.box(x - 1.1, y - 1.1, -0.3, x + 1.1, y + 1.1, 10.8, POST, { bevel: 0.4 });
    pillar(0, 0);
    for (const side of sides) {
        m.push().rotZ({ '+x': 0, '+y': TAU / 4, '-x': TAU / 2, '-y': (TAU * 3) / 4 }[side]);
        pillar(EDGE - 1, 0);
        for (const [z, k] of [[2.6, 0], [5.6, 1], [8.6, 2]]) m.beam([-1, 0.4, z], [EDGE + 0.4, 0.4, z + (hash(k, 3) - 0.5) * 0.8], 0.7, 1.7, HERD);
        m.pop();
    }
}
