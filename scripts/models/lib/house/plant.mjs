// Plant: steel stacks with ladder and platform, round platforms, stairs around tanks, ducts for hot gas with bellows, pumps, gauges, warning lamps that blink,
// lattice masts, fork lifts, cameras.
import { M, MAT, SIZE, TAU, bar, bolted, cloth, hash, lamp, rails, louvre, once, onceOf, plate, post, scorch, seg, segCoarse, sideOf, stand, tube } from './base.mjs';
import { insulator } from './services.mjs';
import { bolts } from './small.mjs';
import { ladder } from './steel.mjs';

export const SAFETY = plate('gold:4.8');
const ANGLE = { '+x': 0, '+y': TAU / 4, '-x': TAU / 2, '-y': (TAU * 3) / 4 };
// Direction of a side as an angle around a round thing: 0 = east, a quarter turn = south.
export const angleOf = (side) => (typeof side === 'number' ? side : ANGLE[sideOf(side)]);

// Warning lamp that blinks; the part and its animation carry the same name. Sets `beacon`.
export function beacon(m, name, x, y, z, { r = 0.7, seconds = 1.6, on: share = 0.5, offset = 0, colour = 'red' } = {}) {
    const now = m.now;
    m.detail(() => { m.cyl(x, y, z, z + 0.6, r * 1.15, r, MAT.steelDark, { n: 7 }); m.ball(x, y, z + 0.6 + r * 0.5, r * 0.78, MAT.black, { n: 5, rows: 2 }); });
    m.part(name, { parent: m.parts[now].name, pivot: [x, y, z], casts: false });
    m.level(() => m.ball(x, y, z + 0.6 + r * 0.55, r, lamp(colour), { n: 6, rows: 2 }), () => m.ball(x, y, z + 0.6 + r * 0.55, r, lamp(colour), { n: 10, rows: 6 }));
    m.now = now;
    m.anim(name, { kind: 'blink', part: name, seconds, on: share, offset });
    return m.point('beacon', x, y, z + 1 + r);
}
// Round platform of grating around a stack or a tank: r0 = its shell, r1 = outer edge, z = upper side, on brackets.
//   hole = [side or angle, width]: left open for a ladder; gaps = [[side or angle, width], ...]: no railing there
export function ringPlatform(m, x, y, z, r0, r1, { hole, gaps = [], mat = MAT.steel, rail = SAFETY, deck = MAT.grating, brackets = 6 } = {}) {
    const at = (r, a, q) => [x + r * Math.cos(a), y + r * Math.sin(a), q], half = ([side, w], r) => [angleOf(side), Math.asin(Math.min(0.95, w / 2 / r))], n = Math.max(12, Math.round(r1 * 1.4));
    const [h, k] = hole ? half(hole, (r0 + r1) / 2) : [0, 0], from = h + k, to = h + TAU - k;
    m.core(() => m.lathe(x, y, [[r1 - 0.3, z - 0.9], [r1, z], [r0 - 0.2, z]], mat, { n: 9, from, to, open: true, bottom: null }));
    return m.detail(() => {
        m.texels(4, () => m.lathe(x, y, [[r1 - 0.2, z], [r0 - 0.2, z]], deck, { n, from, to, open: true, bottom: null }));
        m.level(() => m.lathe(x, y, [[r1, z - 1.1], [r1, z + 0.12]], mat, { n, from, to, open: true, bottom: null }), () => m.lathe(x, y, [[r1 - 0.24, z - 1.1], [r1, z - 1.1], [r1, z + 0.12], [r1 - 0.24, z + 0.12]], mat, { n, from, to, open: true, bottom: null }));
        for (let i = 0; i < brackets; i++) {
            const a = from + ((to - from) * (i + 0.5)) / brackets;
            m.fine(() => m.beam(at(r0 - 0.2, a, z - 0.7), at(r1 - 0.1, a, z - 0.7), 0.44, 0.9, mat)); m.beam(at(r0 - 0.2, a, z - 5.4), at(r1 - 0.7, a, z - 1), 0.44, 0.44, mat);
            m.fine(() => m.beam(at(r0 - 0.05, a, z - 6.2), at(r0 - 0.05, a, z - 0.3), 0.9, 0.3, mat));
        }
        if (hole) for (const a of [from, to]) m.beam(at(r0 - 0.2, a, z - 0.5), at(r1 - 0.1, a, z - 0.5), 0.24, 1.2, mat);
        ringRailing(m, x, y, z, r1 - 0.12, { gaps: hole ? [...gaps, hole] : gaps, mat: rail, n: (n * TAU) / (to - from) });
    });
}
// Railing on a circle of the radius r around (x, y) at the height z: gaps = [[side or angle, width], ...] where it is open, from, to = angles of an arc.
export function ringRailing(m, x, y, z, r, { gaps = [], mat = SAFETY, n = Math.max(12, Math.round(r * 1.4)), from = 0, to = from + TAU } = {}) {
    const at = (a, q) => [x + r * Math.cos(a), y + r * Math.sin(a), q], whole = to - from > TAU - 1e-6, half = ([side, w]) => [angleOf(side), Math.asin(Math.min(0.95, w / 2 / r))];
    const free = gaps.map(half).map(([a, w]) => { const c = ((a - from) % TAU + TAU) % TAU + from; return [c - w, c + w]; }).sort((p, q) => p[0] - q[0]);
    const arcs = whole ? (free.length ? free.map(([, q], i) => [q, i + 1 < free.length ? free[i + 1][0] : free[0][0] + TAU]) : [[from, to]]) : [...free, [to, 0]].reduce((list, [p, q], i, all) => [...list, [i ? all[i - 1][1] : from, p]], []);
    return m.detail(() => { for (const [a0, p] of arcs) {
        const steps = Math.max(1, Math.round(((p - a0) / TAU) * n)), closed = whole && !free.length, ring = (q) => Array.from({ length: steps + 1 }, (_, i) => at(a0 + ((p - a0) * i) / steps, q)), P = ring(z);
        if (p - a0 < 0.1) continue;
        const L = (p - a0) * r, top = z + SIZE.rail + 0.2;
        m.with('until', Math.min(m.until, 1), () => m.texels(4, () => P.slice(1).forEach((b, i) => { const a = P[i], n0 = [(a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y, 0], [s0, s1] = [(L * i) / steps, (L * (i + 1)) / steps]; m.poly([a, b, [b[0], b[1], top], [a[0], a[1], top]], n0, rails(mat, 8), [[s0, 0], [s1, 0], [s1, SIZE.rail + 0.2], [s0, SIZE.rail + 0.2]], [L, SIZE.rail + 0.2]); })));
        m.fine(() => {
            m.pipe(ring(z + SIZE.rail), 0.2, mat, { n: 4 }); m.pipe(ring(z + SIZE.rail * 0.52), 0.13, mat, { n: 3 });
            for (let i = 0; i <= steps - (closed ? 1 : 0); i += i + 2 > steps && i < steps ? 1 : 2) bar(m, P[i], [P[i][0], P[i][1], z + SIZE.rail], 0.18, mat);
            for (let i = 0; i < steps; i++) m.beam([P[i][0], P[i][1], z + 0.7], [P[i + 1][0], P[i + 1][1], z + 0.7], 0.1, 1.1, mat);
        });
    } });
}
// Stairs that climb around a tank of the radius r from z0 to z1: from = side or angle of the lowest step, dir = 1 towards larger angles (east, south, west), -1 the
// other way; wide = width of the steps; skip = [height, height] of a piece that a shell has torn away. Returns the angle at which they arrive.
export function spiralStairs(m, x, y, r, z0, z1, { from = 0, dir = 1, wide = 5, mat = MAT.steel, rail = SAFETY, skip } = {}) {
    const n = Math.max(2, Math.round((z1 - z0) / SIZE.rise)), rise = (z1 - z0) / n, r0 = r + 0.35, r1 = r + 0.35 + wide, step = (dir * SIZE.run) / ((r0 + r1) / 2), a0 = angleOf(from), at = (R, i, q) => [x + R * Math.cos(a0 + step * i), y + R * Math.sin(a0 + step * i), q], z = (i) => z0 + rise * i, gone = (i) => skip && z(i) > skip[0] && z(i) < skip[1];
    const runs = []; for (let i = 0; i < n; i++) if (!gone(i)) { if (runs.length && runs.at(-1)[1] === i) runs.at(-1)[1] = i + 1; else runs.push([i, i + 1]); }
    const strip = (R, lo, hi, q, c, uv) => { for (const [a, b] of runs) for (let i = a; i < b; i += q) { const j = Math.min(b, i + q), f = dir > 0 ? [i, j] : [j, i], P = [at(R, f[0], z(f[0]) + lo), at(R, f[1], z(f[1]) + lo), at(R, f[1], z(f[1]) + hi), at(R, f[0], z(f[0]) + hi)], mid = a0 + (step * (i + j)) / 2, s = SIZE.run * 1.17; m.poly(P, [Math.cos(mid), Math.sin(mid), 0], c, uv && [[(f[0] - a) * s, 0], [(f[1] - a) * s, 0], [(f[1] - a) * s, uv], [(f[0] - a) * s, uv]], uv && [(b - a) * s, uv]); } };
    m.core(() => { for (const [a, b] of runs) for (let i = a; i < b; i += 4) { const j = Math.min(b, i + 4); m.poly([at(r0, i, z(i) + rise), at(r1, i, z(i) + rise), at(r1, j, z(j)), at(r0, j, z(j))], [0, 0, 1], mat); } });
    m.detail(() => {
        for (const [a, b] of runs) for (let i = a; i < b; i++) {
            const top = z(i + 1), P = (q) => [at(r0, i, q), at(r1, i, q), at(r1, i + 1, q), at(r0, i + 1, q)], back = [Math.sin(a0 + step * i) * dir, -Math.cos(a0 + step * i) * dir, 0];
            m.texels(4, () => m.poly(P(top), [0, 0, 1], MAT.grating)); m.poly([at(r0, i, top - 0.4), at(r1, i, top - 0.4), at(r1, i, top), at(r0, i, top)], back, mat);
            m.fine(() => m.poly([at(r0, i + 1, top - 0.4), at(r1, i + 1, top - 0.4), at(r1, i + 1, top), at(r0, i + 1, top)], back, mat));
        }
        m.level(() => { strip(r1, -0.7, 1.5, 2, mat); m.texels(4, () => strip(r1, 1.2, 1.2 + SIZE.rail, 2, rails(rail, 7, 0, false), SIZE.rail)); }, () => {
            strip(r1, -0.7, 1.5, 1, mat); strip(r0, -0.7, 1.5, 1, mat);
            for (const [a, b] of runs) { const line = (h) => Array.from({ length: b - a + 1 }, (_, i) => at(r1 - 0.1, a + i, z(a + i) + h)); m.pipe(line(1.2 + SIZE.rail), 0.2, rail, { n: 4 }); m.pipe(line(1.2 + SIZE.rail * 0.5), 0.13, rail, { n: 3 }); for (let i = a; i <= b; i += i + 3 > b && i < b ? b - i : 3) bar(m, at(r1 - 0.1, i, z(i) + 0.4), at(r1 - 0.1, i, z(i) + 1.2 + SIZE.rail), 0.18, rail); }
        });
        for (const [a, b] of runs) for (let i = a + 2; i < b; i += 5) { m.beam(at(r - 0.2, i, z(i) - 3.4), at(r1 - 0.3, i, z(i) + 0.1), 0.4, 0.6, mat); m.fine(() => m.beam(at(r + 0.05, i, z(i) - 4.2), at(r + 0.05, i, z(i) + 0.8), 0.9, 0.3, mat)); }
    });
    return a0 + step * n;
}
// Fins that wind around the upper part of a slender stack so that the wind does not make it swing.
export const strakes = (m, x, y, r, z0, z1, { n = 3, turns = 1, deep = 1, mat = plate('white:5.2') } = {}) => m.detail(() => m.level(() => fins(m, x, y, r, z0, z1, n, turns, deep, mat, 9), () => fins(m, x, y, r, z0, z1, n, turns, deep, mat, 22)));
const fins = (m, x, y, r, z0, z1, n, turns, deep, mat, k) => { for (let j = 0; j < n; j++) m.skin(Array.from({ length: k + 1 }, (_, i) => { const a = TAU * (j / n + (turns * i) / k), z = z0 + ((z1 - z0) * i) / k, d = Math.min(1, 4 * Math.min(i, k - i) / k + 0.2); return [r - 0.2, r + deep * d].map((R) => [x + R * Math.cos(a), y + R * Math.sin(a), z]); }), mat, { closed: false, crease: 60 }); };
// A material with rings of other ones: bands = [[from, to, material], ...] heights in the model.
const numbers = new WeakMap(); let count = 0;
const numberOf = (mat) => { if (!numbers.has(mat)) numbers.set(mat, ++count); return numbers.get(mat); };
const banded = (mat, bands) => (bands.length ? onceOf(mat, `banded ${bands.map(([a, b, q]) => `${a} ${b} ${numberOf(q)}`)}`, () => ({ ...mat, place: true, shade: (o, s, t, w, h, X, Y, Z, ...rest) => (bands.find(([a, b]) => Z > a && Z < b)?.[2] ?? mat).shade(o, s, t, w, h, X, Y, Z, ...rest) })) : mat);
// Round shell of the radius r from z0 to z1 with a hole that a shell has torn: a = its direction, z = its middle, w x h = its size. Ragged lips, dark inside,
// soot around it. For stacks, tanks and silos of the state `damaged`.
export function tornShell(m, x, y, r, z0, z1, mat, { a = 0, z = (z0 + z1) / 2, w = r * 1.4, h = r * 1.6, n = Math.max(10, segCoarse(r)), lip = plate('gun:3.6'), dark = MAT.dark, teeth = 3 } = {}) {
    const step = TAU / n, wide = Math.max(1, Math.round(w / r / step)), first = Math.round((angleOf(a) - (wide * step) / 2) / step), q0 = first * step, q1 = (first + wide) * step, lo = Math.max(z0 + 1, z - h / 2), hi = Math.min(z1 - 1, z + h / 2);
    const at = (q, v, out = 0) => [x + (r + out) * Math.cos(q), y + (r + out) * Math.sin(q), v], open = { open: true, bottom: null }, seed = Math.round(x * 3 + y * 5 + z);
    m.lathe(x, y, [[r, z0], [r, lo]], mat, { n, ...open }); m.lathe(x, y, [[r, hi], [r, z1]], mat, { n, ...open });
    m.lathe(x, y, [[r, lo], [r, hi]], mat, { n: n - wide, from: q1, to: q0 + TAU, ...open });
    m.lathe(x, y, [[r - 0.3, Math.min(z1, hi + h * 0.4)], [r - 0.3, Math.max(z0, lo - h * 0.4)]], dark, { n: Math.max(7, Math.round(n * 0.7)), ...open });
    // Lips: from every edge some teeth bent out into the open.
    const tooth = (p, q, tip, i) => { const v = hash(i, seed, 3); m.poly([p, q, tip(0.35 + v * 0.65, 0.4 + 1.5 * hash(i, seed, 5))], [Math.cos((q0 + q1) / 2), Math.sin((q0 + q1) / 2), 0], v > 0.5 ? lip : mat); };
    m.detail(() => { for (let i = 0; i < teeth; i++) {
        const u = (k) => q0 + ((q1 - q0) * k) / teeth, v = (k) => lo + ((hi - lo) * k) / teeth, mid = u(i + 0.5), up = v(i + 0.5), deep = h * 0.3, side = ((q1 - q0) * 0.6) / 2;
        tooth(at(u(i), hi), at(u(i + 1), hi), (k, out) => at(mid, hi - deep * k, out), i); tooth(at(u(i), lo), at(u(i + 1), lo), (k, out) => at(mid, lo + deep * k, out), i + 10);
        tooth(at(q0, v(i)), at(q0, v(i + 1)), (k, out) => at(q0 + side * k, up, out), i + 20); tooth(at(q1, v(i)), at(q1, v(i + 1)), (k, out) => at(q1 - side * k, up, out), i + 30);
    } });
    return scorch(m, ...at((q0 + q1) / 2, z), Math.max(w, h) * 0.5, 0.8);
}
// Puddle of oil or water on the ground, drawn as one flat piece.
export const puddle = (m, x, y, z, r, { mat = once('oil', () => M.paint('ink:3.4', { kind: 'none', surface: 'glass', edge: 0 })), n = 9 } = {}) => m.detail(() => m.poly(Array.from({ length: n }, (_, i) => { const a = (TAU * i) / n, R = r * (0.7 + 0.5 * hash(i, Math.round(x), Math.round(y))); return [x + R * Math.cos(a), y + R * 0.8 * Math.sin(a), z + 0.08]; }), [0, 0, 1], mat));
// Steel stack on a foundation: z0 = its upper side, z1 = the rim, r = radius. Skirt with stiffeners on anchor bolts, courses with flanges, open mouth.
//   bands = [[from, to, material], ...] heights of painted rings; ground = height of the yard; climb = side of a ladder with cage that leads up to `deck`
//   door = side of the clean-out door in the skirt; tear = { a, z, w, h } hole in the shell of the state `damaged`, see tornShell().
//   Sets `chimney` in the middle of the mouth.
export function stack(m, x, y, z0, z1, { r = 6, mat = plate('white:5.2'), bands = [], foot = 3.4, skirt = 11, ground = 0.8, climb, deck, door, tear, course = 16, cap = MAT.steelDark, point = 'chimney' } = {}) {
    const octagon = (R) => Array.from({ length: 8 }, (_, i) => [x + R * Math.cos((TAU * (i + 0.5)) / 8), y + R * Math.sin((TAU * (i + 0.5)) / 8)]), R = r + 1.5;
    m.core(() => m.prism(octagon(R + foot), Math.min(ground, z0) - 2.4, z0, MAT.foot)); m.detail(() => m.prism(octagon(R + foot), Math.min(ground, z0) - 2.4, z0, MAT.foot, { bevel: 0.4 }));
    // The bands are painted on the shell.
    const rim = z1 - 1.6, of = (z) => bands.find(([a, b]) => z > a && z < b)?.[2] ?? mat, paint = banded(mat, bands), hole = m.damaged && tear, mouth = [[r, rim], [r + 0.5, rim], [r + 0.5, z1], [r - 0.7, z1], [r - 0.7, z1 - 4]], shell = (n) => {
        if (!hole) return m.lathe(x, y, [[R, z0], [r, z0 + skirt], ...mouth], mat, { n, bottom: null, top: MAT.void, bands: [mat, paint, cap, cap, cap, MAT.dark] });
        m.lathe(x, y, [[R, z0], [r, z0 + skirt]], mat, { n, bottom: null, open: true }); m.lathe(x, y, mouth, cap, { n, bottom: null, top: MAT.void, bands: [cap, cap, cap, MAT.dark] });
        return tornShell(m, x, y, r, z0 + skirt, rim, paint, { n, ...hole });
    };
    m.core(() => m.lathe(x, y, [[R, z0], [r, z0 + skirt], [r, rim], [r + 0.4, z1]], mat, { n: 8, bottom: null, top: MAT.void, bands: [mat, paint, cap] }));
    const facets = segCoarse(r), near = Math.round(seg(r) * 0.82);
    m.detail(() => m.level(() => shell(facets), () => shell(near)));
    m.point(point, x, y, z1);
    m.detail(() => {
        m.level(() => m.lathe(x, y, [[R + 1.5, z0], [R - 0.2, z0 + 1]], mat, { n: 12, open: true, bottom: null }), () => { m.lathe(x, y, [[R + 1.4, z0], [R + 1.4, z0 + 0.5], [R - 0.2, z0 + 0.5]], mat, { n: 16, open: true, bottom: null }); m.lathe(x, y, [[R - 0.6, z0 + 2.6], [R + 1.2, z0 + 2.6], [R + 1.2, z0 + 3], [R - 0.6, z0 + 3]], mat, { n: 16, open: true, bottom: null }); });
        m.fine(() => { for (let i = 0; i < 8; i++) { const a = (TAU * (i + 0.5)) / 8; m.push().move(x, y).rotZ(a).box(R - 0.6, -0.14, z0 + 0.4, R + 1.1, 0.14, z0 + 2.7, mat, { skip: '-x -z +z' }).pop(); } });
        bolts(m, x, y, z0 + 0.5, R + 0.8, 8, { size: 0.5, high: 0.7 });
        for (let z = z0 + skirt; z < z1 - 6; z += course) if (!hole || Math.abs(z - hole.z) > hole.h / 2 + 0.6) m.oneSided(() => m.level(() => m.lathe(x, y, [[r + 0.4, z - 0.45], [r + 0.2, z + 0.55]], bolted(of(z)), { n: facets, open: true, bottom: null }), () => m.lathe(x, y, [[r + 0.4, z - 0.45], [r + 0.4, z + 0.45], [r - 0.1, z + 0.45]], bolted(of(z)), { n: near, open: true, bottom: null })));
        // Lightning rods and the wire that leads down.
        for (const a of [0.6, 0.6 + TAU / 2]) m.rod([x + (r + 0.6) * Math.cos(a), y + (r + 0.6) * Math.sin(a), z1 - 3], [x + (r + 0.6) * Math.cos(a), y + (r + 0.6) * Math.sin(a), z1 + 5], 0.12, MAT.zinc, { n: 4, r1: 0.05 });
        m.fine(() => { const a = 0.6 + TAU / 2, p = (q) => [x + (r + 0.5) * Math.cos(a), y + (r + 0.5) * Math.sin(a), q]; m.rod(p(z0 + skirt), p(z1 - 3), 0.08, MAT.zinc, { n: 3 }); });
    });
    if (door !== undefined) m.push().move(x, y, z0).rotZ(angleOf(door) - TAU / 4).move(0, R - 0.5).detail(() => { m.box(-2, -0.4, 3.6, 2, 0.5, 8.6, MAT.steelDark, { bevel: 0.2 }); m.box(-1.6, 0.5, 4, 1.6, 0.8, 8.2, mat, { bevel: 0.1 }); m.fine(() => { for (const s of [-1.8, 1.8]) for (const z of [4.4, 6.1, 7.8]) m.box(s - 0.2, 0.4, z - 0.2, s + 0.2, 0.75, z + 0.2, MAT.zinc); m.box(-0.8, 0.8, 5.9, 0.8, 1.1, 6.2, MAT.black); }); }).pop();
    if (climb) { const s = sideOf(climb), sign = s[0] === '+' ? 1 : -1; ladder(m, s, (s[1] === 'x' ? x : y) + sign * r, s[1] === 'x' ? y : x, z0 + 3.4, deck, { off: 2 }); }
    return m;
}
// Duct for hot gas between two points: insulated sheets with stiffeners, w x h; bellows = places 0..1 of soft joints of cloth between two flanges.
export function hotDuct(m, a, b, w, h, { mat = plate('steel:5.4'), frames: pitch = 5, bellows = [] } = {}) {
    return m.along(a, b, (l) => {
        const cuts = bellows.map((t) => [t * l - 1.3, t * l + 1.3]);
        m.core(() => m.box(-w / 2, -h / 2, 0, w / 2, h / 2, l, mat));
        m.detail(() => {
            let from = 0;
            for (const [p, q] of [...cuts, [l, 0]]) { m.box(-w / 2, -h / 2, from, w / 2, h / 2, p, mat); const n = Math.max(1, Math.round((p - from) / pitch)); for (let i = 0; i <= n; i++) { const z = Math.min(p - 0.35, from - 0.1 + ((p - from) * i) / n); m.box(-w / 2 - 0.4, -h / 2 - 0.4, z, w / 2 + 0.4, h / 2 + 0.4, z + 0.45, mat); } from = q; }
            for (const [p, q] of cuts) { m.box(-w / 2 + 0.7, -h / 2 + 0.7, p - 0.2, w / 2 - 0.7, h / 2 - 0.7, q + 0.2, MAT.rubber); for (const k of [0.3, 0.7]) m.box(-w / 2 + 0.2, -h / 2 + 0.2, p + (q - p) * k - 0.3, w / 2 - 0.2, h / 2 - 0.2, p + (q - p) * k + 0.3, MAT.rubber); }
        });
    });
}
// Pump with its motor on a frame, l along x: motor with cooling ribs, guard over the coupling, casing with the pressure pipe going up to `out`.
export function pump(m, x, y, z, { turn = 0, mat = plate('teal:3.8'), out = 6, r = 1.5 } = {}) {
    return stand(m, x, y, z, turn, () => {
        const c = r + 1.2, along = (x0, x1, r0, r1, q, opt) => m.push().move(x0, 0, c).rotY(TAU / 4).cyl(0, 0, 0, x1 - x0, r0, r1, q, opt).pop();
        m.box(-5, -r - 0.4, 0, 4.4, r + 0.4, 0.6, MAT.steelDark);
        m.round(r, (n) => { const k = Math.max(8, n); along(-4.6, 0, r, r, once('motor', () => M.ribbed('teal:4', { pitch: 0.5, depth: 0.5, sheet: 99, dir: 1 })), { n: k }); along(-5.1, -4.5, r * 0.8, r, MAT.steelDark, { n: k }); along(1.6, 3.6, r * 1.15, r * 1.15, mat, { n: k }); });
        m.detail(() => {
            for (const s of [-3.6, -1]) m.box(s - 0.5, -r * 0.8, 0.5, s + 0.5, r * 0.8, c - r * 0.6, MAT.steelDark);
            m.box(2, -r * 0.7, 0.5, 3.2, r * 0.7, c - r * 0.6, MAT.steelDark);
            m.push().move(0, 0, c).rotY(TAU / 4).lathe(0, 0, [[r * 0.62, -0.1], [r * 0.62, 1.7]], SAFETY, { n: 8, open: true, bottom: null }).pop();
            m.box(-3.4, -0.7, c + r - 0.2, -1.6, 0.7, c + r + 0.7, MAT.steelDark);
            post(m, 2.6, 0, c, c + out, r * 0.45, mat); m.round(r * 0.7, (n) => m.cyl(2.6, 0, c + out - 0.5, c + out, r * 0.75, r * 0.75, mat, { n: Math.max(7, n) }));
        });
    });
}
// Hand wheel of a valve or a lid that lies flat at the height z on a stem that comes from below.
export const handwheel = (m, x, y, z, r = 1.1, { mat = plate('red:4.4'), stem = 2 } = {}) => m.detail(() => { m.cyl(x, y, z - stem, z + 0.14, 0.22, 0.22, MAT.zinc, { n: 6, bottom: null }); m.round(r, (n) => m.torus(x, y, z, r, 0.15, mat, { n: Math.max(9, n), k: 4 })); for (const a of [0.3, 0.3 + TAU / 4]) m.push().move(x, y).rotZ(a).box(-r, -0.12, z - 0.1, r, 0.12, z + 0.1, mat).pop(); });
// Round gauge facing +y of the frame at (x, z), r = radius.
export const gauge = (m, x, z, { r = 0.8, y = 0, red = 0.3 } = {}) => m.detail(() => { m.push().move(x, y, z).rotX(-TAU / 4); m.cyl(0, 0, -0.2, 0.45, r, r, MAT.steelDark, { n: 9, top: MAT.ceramic }); m.fine(() => { m.rotZ(-0.9 + red * 3); m.box(-0.07, -r * 0.2, 0.45, 0.07, r * 0.75, 0.55, plate('red:4.4')); }); m.pop(); });
// Row of gas bottles of a fire extinguishing plant in a frame, along x, with the pipe that joins them.
export const bottles = (m, x, y, z, { n = 5, turn = 0, c = 'red:4.2', h = 11 } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    const w = n * 2.3, r = 0.95;
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 2.3; m.level(() => m.lathe(a, 1.3, [[r, 0.1], [r, h - 2.2], [0.3, h - 0.3]], plate(c), { n: 5 }), () => m.lathe(a, 1.3, [[r, 0.1], [r, h - 2.2], [r * 0.6, h - 1.2], [0.3, h - 0.8], [0.3, h]], plate(c), { n: 7, smooth: true })); }
    for (const q of [h * 0.3, h * 0.68]) { m.box(-w / 2 - 0.2, 0, q, w / 2 + 0.2, 0.3, q + 0.5, MAT.steelDark); m.box(-w / 2 - 0.2, 2.35, q + 0.1, w / 2 + 0.2, 2.5, q + 0.4, MAT.zinc); }
    for (const s of [-1, 1]) m.box((s * (w + 0.6)) / 2 - 0.25, 0, 0, (s * (w + 0.6)) / 2 + 0.25, 2.5, h * 0.72 + 0.5, MAT.steelDark);
    tube(m, [[-w / 2 + 1, 1.3, h - 0.1], [w / 2 + 0.4, 1.3, h - 0.1], [w / 2 + 0.4, 1.3, h + 2]], 0.3, plate(c));
}));
// Louvres in a frame on a wall, in its frame: x0 z0 x1 z1.
export const grille = (m, x0, z0, x1, z1, { mat = MAT.steelDark, slats: c = 'gun:4', out = 0.3 } = {}) => { m.box(x0, -0.1, z0, x1, out, z1, mat, { skip: '-y', front: louvre(c, 0.8) }); return m.fine(() => { m.box(x0 - 0.4, -0.1, z0 - 0.4, x0 + 0.1, out + 0.2, z1 + 0.4, mat, { skip: '-y' }); m.box(x1 - 0.1, -0.1, z0 - 0.4, x1 + 0.4, out + 0.2, z1 + 0.4, mat, { skip: '-y' }); m.box(x0, -0.1, z1 - 0.1, x1, out + 0.2, z1 + 0.4, mat, { skip: '-y' }); m.box(x0, -0.1, z0 - 0.4, x1, out + 0.2, z0 + 0.1, mat, { skip: '-y' }); }); };
// Ends of cables that come out of the ground: n insulators in a row along x on a trestle h high. Wires begin at the height h + 4.2.
export const cableHeads = (m, x, y, z, { n = 3, pitch = 3, h = 9, turn = 0, mat = MAT.steelDark } = {}) => stand(m, x, y, z, turn, () => {
    const w = ((n - 1) * pitch) / 2;
    for (const s of [-1, 1]) m.box(s * (w + 0.9) - 0.35, -0.35, 0, s * (w + 0.9) + 0.35, 0.35, h, mat);
    m.box(-w - 1.3, -0.6, h - 0.5, w + 1.3, 0.6, h, mat);
    m.detail(() => { for (let i = 0; i < n; i++) { const a = i * pitch - w; insulator(m, a, 0, h - 0.1, 3.6, { r: 0.62 }); tube(m, [[a, 0.9, 0], [a, 0.9, h - 2.6], [a, 0.2, h - 0.4]], 0.34, MAT.black); } for (const s of [-1, 1]) m.box(s * (w + 0.9) - 0.9, -0.9, 0, s * (w + 0.9) + 0.9, 0.9, 0.3, mat); });
});
// Warning of high voltage in the frame of a wall, its middle at (x, z), s = side of the triangle.
export const danger = (m, x, z, s = 3, { y = 0 } = {}) => m.detail(() => {
    const at = (k, d) => [[x - s * 0.5 * k, y + d, z - s * 0.29 * k], [x + s * 0.5 * k, y + d, z - s * 0.29 * k], [x, y + d, z + s * 0.58 * k]], black = plate('ink:4', { kind: 'metal' });
    m.extrude('y', at(1, 0).map(([a, , c]) => [a, c]), y, y + 0.16, black); m.poly(at(0.8, 0.26), [0, 1, 0], plate('gold:5.2'));
    m.fine(() => m.poly([[0.16, 0.36], [-0.24, -0.02], [0, -0.02], [-0.12, -0.24], [0.24, 0.1], [0.02, 0.1]].map(([a, b]) => [x + a * s * 0.62, y + 0.36, z + b * s * 0.62]), [0, 1, 0], black));
});
// Wooden reel with cable, standing on its rims, its axle along x (lying = toppled on one flange). r = radius of the flanges, w = width, full = how much is wound on it.
export const cableReel = (m, x, y, z, { turn = 0, r = 4.8, w = 5.4, full = 0.78, lying = false, wedge = !lying, end = !lying } = {}) => stand(m, x, y, z, turn, () => {
    const wound = once('wound', () => M.ribbed('ink:4.8', { pitch: 0.7, depth: 0.6, sheet: 99, dir: 1 }));
    m.push(); if (!lying) m.move(-w / 2, 0, r).rotY(TAU / 4);
    m.core(() => m.cyl(0, 0, 0, w, r, r, MAT.board, { n: 8 }));
    m.detail(() => m.round(r, (n) => { for (const q of [0, w - 0.55]) m.cyl(0, 0, q, q + 0.55, r, r, MAT.board, { n }); m.lathe(0, 0, [[r * full, 0.5], [r * full, w - 0.5]], wound, { n, open: true, bottom: null }); }));
    m.detail(() => { for (const [q, d] of [[0.05, -0.25], [w - 0.05, 0.25]]) { m.cyl(0, 0, Math.min(q, q + d), Math.max(q, q + d), 1.1, 1.1, MAT.steelDark, { n: 8, bottom: MAT.void, top: MAT.void }); m.fine(() => { for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6; m.push().rotZ(a).box(r * 0.62 - 0.3, -0.3, Math.min(q, q + d * 0.7), r * 0.62 + 0.3, 0.3, Math.max(q, q + d * 0.7), MAT.zinc).pop(); } }); } });
    m.pop();
    m.detail(() => { if (wedge) for (const s of [-1, 1]) m.extrude('x', [[s * 1.5, 0], [s * 4, 0], [s * 4, 1.5]], -w / 2 - 0.1, -w / 2 + 1.4, MAT.oak); if (end) tube(m, [[w * 0.2, r * full - 0.1, r], [w * 0.2, r * full + 0.2, r * 0.4], [w * 0.16, r * full + 1, 0.4], [w * 0.05, r * full + 3.4, 0.36], [-w * 0.25, r * full + 4.6, 0.36]], 0.34, MAT.black); });
});
// Step ladder, h high, its steps to -y of its frame.
export const stepLadder = (m, x, y, z, { turn = 0, h = 14, w = 4.2, mat = plate('steel:6') } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    const d = h * 0.3, n = Math.round(h / 2.2);
    for (const s of [-1, 1]) { m.beam([(s * w) / 2, -d, 0], [s * w * 0.4, -0.3, h], 0.3, 0.6, mat); m.beam([(s * w) / 2, d, 0], [s * w * 0.4, 0.3, h], 0.3, 0.4, mat); m.fine(() => m.rod([s * w * 0.46, -d * 0.55, h * 0.42], [s * w * 0.46, d * 0.55, h * 0.42], 0.08, MAT.black, { n: 3 })); }
    for (let i = 1; i < n; i++) { const t = i / n, k = w * (0.5 - 0.1 * t); m.box(-k, -d * (1 - t) - 0.5, h * t - 0.16, k, -d * (1 - t) + 0.5, h * t, mat); }
    m.box(-w * 0.44, -0.9, h - 0.1, w * 0.44, 0.9, h + 0.24, plate('red:4.2'));
}));
// Open tool box with its two trays.
export const toolbox = (m, x, y, z, { turn = 0, c = 'red:4.2' } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    const mat = plate(c); m.box(-2, -0.9, 0, 2, 0.9, 1.5, mat, { top: MAT.void });
    for (const s of [-1, 1]) { m.box(-2, s * 1, 1.9, 2, s * 2.4, 2.3, mat, { top: MAT.black }); for (const q of [-1.9, 1.9]) m.beam([q, s * 0.7, 1.2], [q, s * 1.6, 2], 0.12, 0.3, MAT.zinc); m.fine(() => { for (let i = 0; i < 4; i++) m.rod([-1.6 + i * 0.2, s * (1.25 + i * 0.3), 2.45], [0.9 + (i % 2) * 0.6, s * (1.25 + i * 0.3), 2.45], 0.13, i % 3 ? MAT.chrome : plate('gold:4.6'), { n: 5 }); }); }
}));
// Jacket that hangs over a rail between x0 and x1 at the height z, in the frame of the rail (y = 0).
export const jacket = (m, x, z, { w = 3.6, long = 5, c = 'orange:4.4' } = {}) => m.detail(() => { const row = (y, q, k) => Array.from({ length: 5 }, (_, i) => [x + ((i - 2) * w) / 4, y + (i & 1 ? k : -k), q]); m.skin([row(-0.7, z - long * 0.7, 0.25), row(-0.5, z - 1, 0.1), row(-0.2, z + 0.3, 0), row(0.25, z + 0.3, 0), row(0.6, z - 1, 0.12), row(0.85, z - long, 0.3)], cloth(c), { closed: false, crease: 50 }); });
// Fork lift truck, its forks towards +y of the frame and `lift` above the ground; load(m) draws what lies on them, with the middle of the forks as its origin.
export function forklift(m, x, y, z, { turn = 0, lift = 0.7, mat = SAFETY, load } = {}) {
    const black = MAT.black, iron = plate('gun:4.2');
    return stand(m, x, y, z, turn, () => {
        m.core(() => { m.box(-3.6, -8.6, 0.6, 3.6, 5, 8, mat); m.box(-3, -5, 8, 3, 3, 17, iron); m.box(-2.6, 5, 0.4, 2.6, 6.6, 16.4, iron); });
        m.detail(() => { for (const [q, r, w] of [[3.2, 2.6, 1.7], [-6, 2.1, 1.5]]) for (const s of [-1, 1]) {
            m.push().move(s * 3.7, q, r).rotY((s * TAU) / 4);
            m.round(r, (n) => m.lathe(0, 0, [[r * 0.8, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.86, w / 2], [r * 0.56, w / 2], [r * 0.5, w * 0.3], [0, w * 0.34]], MAT.rubber, { n: Math.max(9, n), bands: [MAT.rubber, MAT.rubber, MAT.rubber, MAT.rubber, mat, mat], open: true }));
            m.pop();
        }
        m.box(-3, -6.4, 1.5, 3, 4.4, 5.6, iron); m.box(-3.6, 1, 2.6, 3.6, 5, 9, mat, { bevel: 0.5 });
        m.level(() => m.box(-4, -9, 1.5, 4, -4.8, 8, mat, { bevel: 1 }), () => m.rounded(-4.1, -9.2, 1.4, 4.1, -4.8, 8, 2.2, mat, { edge: 1.2 }));
        m.box(-3.3, -5, 5.5, 3.3, -0.6, 8, iron); });
        m.detail(() => {
            m.box(-1.7, -4.6, 8, 1.7, -1.2, 8.8, black, { bevel: 0.3 }); m.push().move(0, -4.4, 8.6).rotX(0.16); m.box(-1.7, -0.5, 0, 1.7, 0.2, 4.4, black, { bevel: 0.3 }); m.pop();
            m.rod([0, 2.6, 8.6], [0, 1, 11.2], 0.16, black, { n: 5 }); m.push().move(0, 1, 11.2).rotX(0.55); handwheel(m, 0, 0, 0, 1.2, { mat: black, stem: 0.4 }); m.pop();
            for (const s of [-1, 1]) { m.beam([s * 3.4, 4.2, 8.6], [s * 3.1, 2.6, 17], 0.5, 0.5, iron); m.beam([s * 3.4, -6.2, 7.6], [s * 3.1, -5, 17], 0.5, 0.5, iron); m.beam([s * 3.1, 3, 17.2], [s * 3.1, -5.4, 17.2], 0.5, 0.6, iron); }
            for (let i = 0; i < 6; i++) m.box(-3, -5.2 + i * 1.6, 17.1, 3, -4.7 + i * 1.6, 17.5, iron);
            for (const s of [-1, 1]) m.box(s * 2.7 - 0.6, 5, 6.6, s * 2.7 + 0.6, 5.3, 7.8, black, { front: lamp('white') });
            m.push().move(-2.6, -7, 9.1).rotY(TAU / 4); m.round(1.1, (n) => m.lathe(0, 0, [[0.6, 0], [1.1, 0.4], [1.1, 4.4], [0.6, 4.9]], plate('steel:5.6'), { n: Math.max(8, n) })); m.pop();
        });
        // Mast, carriage and forks.
        m.detail(() => { for (const s of [-1, 1]) m.box(s * 2.2 - 0.45, 5.4, 0.5, s * 2.2 + 0.45, 6.6, 16.4, iron);
        for (const q of [1.6, 15.4]) m.box(-2.4, 5.5, q, 2.4, 6.3, q + 0.8, iron);
        for (const s of [-1, 1]) m.box(s * 1.9 - 0.55, 7.1, lift, s * 1.9 + 0.55, 16.4, lift + 0.42, black); });
        m.detail(() => {
            for (const s of [-1, 1]) { m.box(s * 1.9 - 0.55, 6.9, lift, s * 1.9 + 0.55, 7.4, lift + 4, black); m.box(s * 1 - 0.12, 5.8, lift + 3, s * 1 + 0.12, 6, 15.4, black); }
            for (const q of [lift + 0.6, lift + 3]) m.box(-3.3, 6.5, q, 3.3, 7, q + 0.7, iron);
            for (const a of [-3.1, -1.05, 1.05, 3.1]) m.box(a - 0.14, 6.6, lift + 3.6, a + 0.14, 6.9, lift + 9, iron); m.box(-3.25, 6.6, lift + 8.8, 3.25, 6.9, lift + 9.2, iron);
        });
        if (load) m.at(0, 11.9, lift + 0.42, () => load(m));
    });
}
// Camera that watches a yard, on its bracket in the frame of a wall at (x, z): yaw and tilt in radians.
export const camera = (m, x, z, { yaw = 0, tilt = 0.4 } = {}) => m.detail(() => { m.box(x - 0.5, -0.1, z - 0.6, x + 0.5, 0.2, z + 0.6, MAT.steelDark); m.beam([x, 0.1, z], [x, 1.6, z + 0.3], 0.3, 0.3, MAT.steelDark); m.push().move(x, 1.7, z + 0.3).rotZ(-yaw).rotX(-tilt); m.box(-0.5, -0.7, -0.45, 0.5, 1.9, 0.45, plate('white:5.8'), { front: MAT.black }); m.box(-0.62, -0.8, 0.45, 0.62, 2.4, 0.6, plate('white:5.8')); m.pop(); });
// Bag of cloth on a pole that shows the wind, h = height of the pole, turn = where it points in still air.
export const windsock = (m, x, y, z, { h = 16, turn = 0, l = 9, mat = cloth('orange:4.6'), other = cloth('white:5.8') } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    const before = m.wind, A = m.at3([0, 0.9, h]), r = (t) => 1.5 - 0.7 * t, P = (t, a) => [r(t) * Math.cos(a), 0.9 + l * t, h - 1.8 * t * t + r(t) * Math.sin(a)];
    bar(m, [0, 0, 0], [0, 0, h + 0.4], 0.24, MAT.galvanised); m.box(-0.9, -0.9, 0, 0.9, 0.9, 0.3, MAT.steelDark);
    m.push().move(0, 0.9, h).rotX(-TAU / 4); m.torus(0, 0, 0, 1.5, 0.12, MAT.steelDark, { n: 8, k: 3 }); m.pop(); m.rod([0, 0, h], [0, 0.9, h + 1.4], 0.1, MAT.steelDark, { n: 3 }); m.rod([0, 0, h - 0.4], [0, 0.9, h - 1.4], 0.1, MAT.steelDark, { n: 3 });
    m.wind = (...p) => Math.min(1, Math.hypot(p[0] - A[0], p[1] - A[1]) / l) ** 1.3 * 0.6;
    const bag = (k, n) => m.skin(Array.from({ length: k + 1 }, (_, i) => Array.from({ length: n }, (_, j) => P(i / k, (TAU * j) / n))), mat, { crease: 60, mats: (q) => (Math.floor((q * 5) / k) & 1 ? other : mat) });
    m.level(() => bag(5, 6), () => bag(10, 10));
    m.wind = before;
}));
