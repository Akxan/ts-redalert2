// Foliage: surfaces made of small leaves, and the lumps, tufts and cards that carry them.
import { M } from '../lib/kit.mjs';
import { TAU, add, clamp, cross, norm, scale } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';

// Nearest and second nearest leaf around a point: every cell of a loose grid holds one.
const near = { d: 0, e: 0, x: 0, y: 0, z: 0, id: 0 };
export function leafAt(x, y, z, seed = 0) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    near.d = near.e = 9;
    for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
        const q = hash(a + seed, b, c), X = a + q, Y = b + ((q * 7.3) % 1), Z = c + ((q * 53.7) % 1), d = Math.hypot(X - x, Y - y, Z - z);
        if (d < near.d) { near.e = near.d; near.d = d; near.x = X; near.y = Y; near.z = Z; near.id = q; }
        else if (d < near.e) near.e = d;
    }
    return near;
}
// Leaves of `size` units. Each leaf has one tone, so that clean patches arise: lighter towards the top of the lump it grows
// on (body = [z of the middle, half height]), darker below. tips = another colour for a share of them;
// gaps (0..1) = holes between the leaves, for the ragged outer layer; fringe = units over which the lower border is torn;
// rim = how much lighter that border is than what lies above it, the tips gather there; tall = leaves longer than wide (strands, needles).
export const foliage = (c, { size = 2.1, tall = 1, gaps = 0, fringe = 0, tips, share = 0.14, body, deep = 1.3, relief = 1.5, rim = 0, seed = 0, ...props } = {}) => M.make((o, s, t, w, h) => {
    const leaf = leafAt(o.x / size, o.y / size, o.z / size / tall, seed), z = leaf.z * size * tall;
    if ((gaps && leaf.d > 0.88 - gaps * 0.6) || (fringe && t < fringe * (0.12 + ((leaf.id * 41.3) % 1) * 0.88))) { o.index = 0; return; }
    const patch = noise3((leaf.x * size) / 6 + seed, (leaf.y * size) / 6, z / 6), lot = (leaf.id * 91.7) % 1;
    M.set(o, tips && lot < (rim ? share * 3.4 * (1 - t / h) ** 2.5 : share + (patch - 0.5) * 0.5) ? tips : c);
    o.tone += (patch - 0.5) * 2 + ((leaf.id * 17.3) % 1 - 0.5) * 0.9 + (rim ? (0.45 - t / h) * rim : 0);
    if (body) { const up = clamp((z - body[0]) / body[1], -1, 1); o.tone += up * (up > 0 ? relief * 0.6 : relief * 1.25); }
    if (leaf.e - leaf.d < 0.12) o.tone -= deep;
}, { cut: gaps + fringe > 0, edge: 0, kind: 'none', ...props });

// Lumpy ball around `at` with the radii R; its underside is left out below `low` (-1..1). full < 1 makes it boxier.
export function puff(m, at, R, mat, { n = 7, rows = 4, seed = 1, rough = 0.3, grow = 0, low = -0.75, full = 1, crease = 85 } = {}) {
    const a0 = Math.asin(low), turn = hash(seed, 3, 5) * TAU;
    const ring = (r) => {
        const a = a0 + ((TAU / 4 - a0) * r) / rows, h = Math.sign(a) * Math.abs(Math.sin(a)) ** full, q = Math.abs(Math.cos(a)) ** full;
        return Array.from({ length: n }, (_, k) => {
            const b = turn + ((k + (r & 1) * 0.5) * TAU) / n, x = Math.cos(b) * q, y = Math.sin(b) * q, f = 1 + (noise3(x * 1.7 + seed * 3.1, y * 1.7 + seed, h * 1.7) - 0.5) * rough * 2;
            return [at[0] + x * (R[0] * f + grow), at[1] + y * (R[1] * f + grow), at[2] + h * (R[2] * f + grow)];
        });
    };
    return m.skin(Array.from({ length: rows + 1 }, (_, r) => ring(r)), mat, { crease });
}
// Directions spread evenly over the part of a ball above `low`.
export const spread = (count, low, turn) => Array.from({ length: count }, (_, i) => {
    const z = 1 - ((1 - low) * (i + 0.5)) / count, a = i * 2.39996 + turn, q = Math.sqrt(1 - z * z);
    return [Math.cos(a) * q, Math.sin(a) * q, z];
});
// Everything drawn by fn sways, the more the farther it is from the trunk and the higher it lies.
export function windy(m, { z0, z1, reach, amount = 0.5, at = [0, 0] }, fn) {
    const before = m.wind, [x0, y0, foot] = m.at3([at[0], at[1], z0]), high = z1 - z0;
    m.sway((x, y, z) => amount * clamp(clamp((z - foot) / high) * 0.55 + (Math.hypot(x - x0, y - y0) / reach) * 0.45));
    fn();
    m.sway(before);
    return m;
}
// Card with a bend, growing from `foot` along `way`; w = its width (w1 at the end), droop = how far its end sinks.
export function card(m, foot, way, side, w, l, mat, { droop = 0, steps = 2, w1 = w } = {}) {
    const d = norm(way), q = norm(side), up = norm(cross(q, d));
    const row = (t) => { const p = add(foot, add(scale(d, l * t), [0, 0, -droop * t * t])), k = (w + (w1 - w) * t) / 2; return [add(p, scale(q, -k)), add(p, scale(q, k))]; };
    return m.skin(Array.from({ length: steps + 1 }, (_, i) => row(i / steps)), mat, { closed: false, crease: 85, flip: up[2] < 0 });
}
