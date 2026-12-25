// What the machines of the violet side share: pearl white shells that look grown over dark works, brass, veins of copper, violet light. Units of 12.5 cm.
import { G, M, S, small } from '../lib/gear.mjs';
import { add, clamp, cross, norm, scale, sub } from '../lib/math.mjs';
import { BRASS, COPPER, RING } from './currents.mjs';

export const PEARL = M.paint('white:4.3'), NIGHT = M.paint('gun:3.8'), NIGHT_CAST = M.paint('gun:3.8', { surface: 'cast' }), LINING = M.paint('ink:3', { edge: 0.3, surface: 'none' });
export const GLOW = M.light('plasma'), VELVET = M.cloth('violet:2.6', { fold: 0.06, pitch: 1.4, surface: 'canvas' }), FOLDS = M.make((o, s, t) => M.set(o, M.mod(t, 0.7) < 0.3 ? 'ink:3' : 'violet:1.6'), { edge: 0, kind: 'none', surface: 'canvas' });
/** Slats over a dark room, across the way of a vault. */
export const LOUVRE = M.make((o, s, t) => { const v = M.mod(t, 0.8); M.set(o, v < 0.34 ? 'ink:2' : v < 0.5 ? 'gun:6' : 'gun:4'); }, { edge: 0, kind: 'metal', surface: 'none' });
/** Carpet: border, lozenges, a thread of gold. */
export const CARPET = M.make((o, s, t) => { const u = M.mod(s, 1.6) - 0.8, v = M.mod(t, 1.6) - 0.8, q = Math.abs(u) + Math.abs(v); M.set(o, q < 0.24 ? 'gold:4.6' : q < 0.62 ? 'violet:2.2' : q < 0.76 ? 'gold:3.6' : 'red:2.6'); }, { edge: 0.3, kind: 'none', surface: 'canvas' });

// Row of numbers at x between rows [x, ...], without a kink.
function rowAt(rows, x) {
    const last = rows.length - 1, at = (k) => rows[clamp(k, 0, last)], lean = (k, c) => (at(k + 1)[c] - at(k - 1)[c]) / (at(k + 1)[0] - at(k - 1)[0]);
    let i = 0;
    while (i < last - 1 && rows[i + 1][0] < x) i++;
    const a = rows[i], b = rows[i + 1], l = b[0] - a[0], t = clamp((x - a[0]) / l, 0, 1), p = t * t, q = p * t;
    return a.slice(1).map((v, j) => (2 * q - 3 * p + 1) * v + (q - 2 * p + t) * l * lean(i, j + 1) + (3 * p - 2 * q) * b[j + 1] + (q - p) * l * lean(i + 1, j + 1));
}
/**
 * Curved roof along X, given by stations [x, y inside, y outside, lower edge inside, lower edge outside, crest]. Gives at(x, t, up): the place at the share t of the way
 * from the outer edge (0) over the crest (0.5) to the inner one (1), `up` above it. e = how square the section is (2 = an ellipse).
 */
export function vault(stations, e = 2.5) {
    const on = (x, t) => {
        const [y0, y1, z0, z1, top] = rowAt(stations, x), c = Math.cos(Math.PI * t), s = Math.sin(Math.PI * t), y = (y0 + y1) / 2 + (Math.sign(c) * Math.abs(c) ** (2 / e) * (y1 - y0)) / 2, base = z0 + ((z1 - z0) * (y - y0)) / (y1 - y0);
        return [x, y, base + (top - base) * Math.max(0, s) ** (2 / e)];
    };
    const from = stations[0][0], to = stations.at(-1)[0], d = 0.002;
    return (x, t, up = 0) => {
        const p = on(x, t);
        if (!up) return p;
        const across = sub(on(x, Math.min(1, t + d)), on(x, Math.max(0, t - d))), along = sub(on(Math.min(to, x + 0.05), t), on(Math.max(from, x - 0.05), t));
        return add(p, scale(norm(cross(across, along)), up));
    };
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** Thin shell in the form of a vault, cut at the places xs; n = pieces of its section. */
export function shellOf(m, at, xs, mat, { n = 8, wall = 0.32, lining = LINING, crease = 40 } = {}) {
    const ts = steps(0, 1, n), rows = xs.map((x) => [...ts.map((t) => at(x, t)), ...[...ts].reverse().map((t) => at(x, t, -wall))]);
    m.skin(rows, mat, { crease, mats: (r, c) => (c > n && c < 2 * n + 1 ? lining : mat) });
    for (const [row, way] of [[rows[0], -1], [rows.at(-1), 1]]) for (let i = 0; i < n; i++) m.poly([row[i], row[i + 1], row[2 * n - i], row[2 * n + 1 - i]], [way, 0, 0], mat);
    return m;
}
/** A vault as a body of its own at every level: a solid one from afar, a thin shell from near. cuts = places along X for core, detail and fine. 48 / 140 / 450 */
export function carapace(m, at, [far, near, fine], mat = PEARL) {
    m.core(() => m.loft(far.map((x) => [0, 0.3, 0.7, 1].map((t) => at(x, t))), mat));
    return small(m, () => m.level(() => shellOf(m, at, near, mat, { n: 5 }), () => shellOf(m, at, fine, mat, { n: 9 })));
}
/** Lid, strip or lamp that follows a vault: from x0 to x1 and from t0 to t1 of its section, `up` above it. */
export function patch(m, at, [x0, x1], [t0, t1], up, mat, { nx = 2, nt = 3, foot = -0.06 } = {}) {
    const xs = [x0, ...steps(x0, x1, nx), x1], ts = [t0, ...steps(t0, t1, nt), t1], rim = (i, list) => i === 0 || i === list.length - 1;
    return m.skin(xs.map((x, i) => ts.map((t, j) => at(x, t, rim(i, xs) || rim(j, ts) ? foot : up))), mat, { closed: false, crease: 30 });
}
/** Slit from which violet light falls, below a brow, in the present frame: X along it, Z out of the wall. dead = dark. 0 / 24 / 44 */
export function eyeSlit(m, w = 2.8, h = 0.5, { dead = false, mat = NIGHT } = {}) {
    return small(m, () => {
        m.box(-w / 2 - 0.3, -h / 2 - 0.24, -0.5, w / 2 + 0.3, h / 2 + 0.2, 0.2, mat, { bevel: 0.08 });
        m.poly([[-w / 2, -h / 2, 0.26], [w / 2, -h / 2, 0.26], [w / 2, h / 2, 0.26], [-w / 2, h / 2, 0.26]], [0, 0, 1], dead ? S.gloom : GLOW);
        m.extrude('x', [[h / 2 + 0.14, -0.5], [h / 2 + 0.14, 0.75], [h / 2 + 0.3, 0.75], [h / 2 + 0.7, -0.5]], -w / 2 - 0.5, w / 2 + 0.5, PEARL);
    });
}
/** Pipe of copper along points, held by clamps of brass. */
export function vein(m, points, r = 0.2, { clamps = 3 } = {}) {
    G.hose(m, points, r, COPPER);
    return m.fine(() => { for (let i = 1; i <= clamps; i++) { const k = Math.min(points.length - 2, Math.floor((i / (clamps + 1)) * (points.length - 1))), a = points[k], b = points[k + 1], d = scale(norm(sub(b, a)), 0.22); m.oneSided(() => m.rod(sub(a, d), add(a, d), r * 1.5, BRASS, { n: 6 })); } });
}
/** Bulb with a violet glow in a cage of brass, the foot of an aerial or of a lamp. dead = dark and broken. 0 / 60 / 190 */
export function relay(m, x, y, z, r = 0.9, { dead = false } = {}) {
    return small(m, () => m.round(r, (n) => {
        m.lathe(x, y, [[r * 1.3, z - 0.1], [r * 1.3, z + 0.3], [r * 0.9, z + 0.5]], BRASS, { n: n + 1, ...RING });
        m.lathe(x, y, dead ? [[r * 0.8, z + 0.45], [r * 0.95, z + 0.9], [r * 0.6, z + 0.7], [0, z + 0.6]] : [[r * 0.8, z + 0.45], [r, z + r], [r * 0.8, z + r * 1.7], [0, z + r * 2.05]], dead ? S.optic : GLOW, { n: n + 1, ...RING, smooth: true });
        for (let i = 0; i < 4; i++) { const a = 0.4 + (i * Math.PI) / 2, c = Math.cos(a) * r, s = Math.sin(a) * r; m.pipe([[x + c * 1.15, y + s * 1.15, z + 0.3], [x + c * 1.2, y + s * 1.2, z + r * 1.2], [x + c * 0.3, y + s * 0.3, z + r * 2.3]], 0.11, BRASS, { n: 3, open: true }); }
        m.lathe(x, y, [[r * 0.45, z + r * 2.15], [r * 0.3, z + r * 2.5]], BRASS, { n: 6, bottom: BRASS });
    }));
}
