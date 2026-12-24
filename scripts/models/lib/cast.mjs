// Smooth bodies poured in one piece, with an outline of their own at every height: turrets, bows, hoods.
//
//   const DOME = [ringAt(12.9, [[9, 0], [7, 5], [0, 8], [-7, 5], [-9, 0]]), ringAt(15, …), …];     control points from the front over the right side to the rear
//   pour(m, DOME, A.cast, { top: A.armour });
//   const { p, n } = onPour(DOME, 0.8, 15);                                                          place and normal: 0.8 radians to the right of the front, 15 high
//   const { p, n } = onRibs(BOW, 19, 4);                                                             the same on top of a body of upright ribs (ribAt) at x = 19, y = 4
//
// The points pull the surface towards them, they do not lie on it (cubic B-spline): it has no dents, and corners get round. All rings have the same number of points.
import { lod } from './gear.mjs';
import { cross, lerp, norm, sub } from './math.mjs';

const mirrored = (half) => [...half, ...half.filter(([, y]) => y > 1e-6).reverse().map(([a, b]) => [a, -b])];
/** Level ring at the height z: half = [[x, y], …]. */
export const ringAt = (z, half) => mirrored(half).map(([x, y]) => [x, y, z]);
/** Upright rib at x: half = [[z, y], …] from the top over the right side to the bottom. */
export const ribAt = (x, half) => mirrored(half).map(([z, y]) => [x, y, z]);

// k points per piece of the way through `list`; an open way starts and ends at its first and last point.
function soften(list, k, closed) {
    const n = list.length, end = (a, b) => a.map((v, i) => 2 * v - b[i]), at = (i) => (closed ? list[((i % n) + n) % n] : i < 0 ? end(list[0], list[1]) : i >= n ? end(list[n - 1], list[n - 2]) : list[i]), out = [];
    const mix = (i, t) => { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3]; return b.map((_, q) => (a[q] * w[0] + b[q] * w[1] + c[q] * w[2] + d[q] * w[3]) / 6); };
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < k; j++) out.push(mix(i, j / k));
    if (!closed) out.push(list[n - 1]);
    return out;
}
/** Rows of points of the finished surface: around = points per control point of a ring, up = rows per control ring. */
export const surfaceOf = (rings, around, up) => soften(rings.map((ring) => soften(ring, around, true).flat()), up, false).map((row) => Array.from({ length: row.length / 3 }, (_, i) => row.slice(i * 3, i * 3 + 3)));

/** Draws it. top, bottom = material of the lids, null = none; far, near, fine = [around, up] of the three levels; leave = rings that the levels before the fine one do without. */
export function pour(m, rings, mat, { top = mat, bottom = null, far = [1, 1], near = [2, 1], fine = [4, 2], leave = [], crease = 60 } = {}) {
    const draw = ([around, up], skip = () => false) => {
        const rows = surfaceOf(rings, around, up).filter((_, i, all) => i === 0 || i === all.length - 1 || !skip(i));
        m.oneSided(() => { m.loft(rows, mat, { crease, caps: false }); for (const [row, to, lid] of [[rows[0], rows[1], bottom], [rows.at(-1), rows.at(-2), top]]) if (lid) m.poly(row, sub(middle(row), middle(to)), lid); });
    };
    return lod(m, () => draw(far, (i) => i % 2), () => draw(near, (i) => leave.includes(i)), () => draw(fine));
}
const middle = (row) => row.reduce((a, p) => a.map((v, i) => v + p[i] / row.length), [0, 0, 0]);

const known = new WeakMap(), rowsOf = (rings) => known.get(rings) ?? known.set(rings, surfaceOf(rings, 6, 6)).get(rings);
// Row of points at the place v of the way from row to row, which grows along the coordinate c.
const between = (rows, c, v) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0][c] < v) i++; return [rows[i], rows[i + 1], (v - rows[i][0][c]) / (rows[i + 1][0][c] - rows[i][0][c])]; };
/** Point p and normal n on a body of level rings, seen from its axis at x = cx: angle 0 = front, PI / 2 = right. */
export function onPour(rings, angle, z, cx = 0) {
    const rows = rowsOf(rings);
    const cut = (row, a) => {
        const d = [Math.cos(a), Math.sin(a)], side = ([x, y]) => d[0] * y - d[1] * (x - cx);
        for (let i = 0; i < row.length; i++) { const p = row[i], q = row[(i + 1) % row.length], s = side(p), t = side(q); if (s <= 0 && t > 0) { const r = lerp(p, q, s / (s - t)); if ((r[0] - cx) * d[0] + r[1] * d[1] > 0) return r; } }
        throw new Error(`no surface at the angle ${a}`);
    };
    const at = (a, h) => { const [low, high, t] = between(rows, 2, h); return lerp(cut(low, a), cut(high, a), t); };
    return { p: at(angle, z), n: norm(cross(sub(at(angle + 0.02, z), at(angle - 0.02, z)), sub(at(angle, z + 0.08), at(angle, z - 0.08)))) };
}
/** The same on the upper side of a body of upright ribs. */
export function onRibs(ribs, x, y) {
    const rows = rowsOf(ribs);
    const top = (row, v) => { let best = null; for (let i = 0; i < row.length; i++) { const p = row[i], q = row[(i + 1) % row.length]; if ((p[1] - v) * (q[1] - v) > 0 || p[1] === q[1]) continue; const r = lerp(p, q, (v - p[1]) / (q[1] - p[1])); if (!best || r[2] > best[2]) best = r; } if (!best) throw new Error(`the body is narrower than y = ${v}`); return best; };
    const at = (u, v) => { const [rear, front, t] = between(rows, 0, u); return lerp(top(rear, v), top(front, v), t); };
    return { p: at(x, y), n: norm(cross(sub(at(x + 0.05, y), at(x - 0.05, y)), sub(at(x, y + 0.05), at(x, y - 0.05)))) };
}
