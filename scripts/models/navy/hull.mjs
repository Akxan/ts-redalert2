// Hulls of ships in the scale of life: plating over frames, decks, bulwarks, screws and rudders. 1 metre = 8 units, the bow points to +X, the right side is +Y,
// z = 0 is the water.
//
//   const hull = new Hull({
//       stem: [[-20, 128], [0, 159], [34, 181]], stern: [[-4, -180], [22, -180]],     both ends seen from the side: [[height, x], ...] from below
//       strakes: [{ y: [[0, 30], [50, 34], [100, 0.7]], z: 0 }, ...],                 lines from the keel up to the edge of the deck: half width and
//   });                                                                               height over the way from the stern (0) to the stem (100)
//   hull.draw(m, paint);  hull.deck(m, -180, 60, paint);  hull.on(m, 120, 14, fn);
//
// The numbers behind the comments are triangles core / detail / fine for both sides.
import { bore, facing, lod, small, tiny } from '../lib/gear.mjs';
import { TAU, add, clamp, cross, dot, length, lerp, norm, scale, sub } from '../lib/math.mjs';
import { hash } from '../lib/noise.mjs';
import { G, N } from './paint.mjs';

const { abs, ceil, cos, max, min, sin } = Math, mix = (a, b, t) => a + (b - a) * t;
export const RING = { open: true, bottom: null }, RIGHT = Math.PI / 2;
export const row = (n, a, b) => Array.from({ length: n }, (_, i) => (n > 1 ? mix(a, b, i / (n - 1)) : (a + b) / 2));

/** Smooth line through [[place, value], ...] that never swings beyond its points. A number is a level line. */
export function curve(points) {
    if (typeof points === 'number') return () => points;
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), last = xs.length - 1, h = xs.slice(1).map((x, i) => x - xs[i]), d = h.map((w, i) => (ys[i + 1] - ys[i]) / w);
    const k = xs.map((_, i) => (i === 0 ? d[0] : i === last ? d[last - 1] : d[i - 1] * d[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])));
    return (x) => {
        if (x <= xs[0]) return ys[0];
        if (x >= xs[last]) return ys[last];
        const i = xs.findIndex((v) => v > x) - 1, t = (x - xs[i]) / h[i], u = 1 - t;
        return ys[i] * u * u * (1 + 2 * t) + ys[i + 1] * t * t * (3 - 2 * t) + h[i] * t * u * (k[i] * u - k[i + 1] * t);
    };
}

// Welded plates over a grid of places, rows[r][c], c towards the bow and r upwards on the right side. Along the rows `hard` lies a knuckle. dent = slope of the plates beside
// the frames they are welded to: between them they give way a little. From the row `dry` on they are painted as one sees them from the side, so that letters stand upright.
function plating(m, rows, mat, { dent = 0, hard = [], dry = 0 } = {}) {
    const R = rows.length - 1, C = rows[0].length - 1, s = [0], t = [0], low = { pts: [], nrm: [], uv: [], tris: [] }, high = { pts: [], nrm: [], uv: [], tris: [] };
    for (let c = 1; c <= C; c++) s.push(s[c - 1] + max(...rows.map((q) => length(sub(q[c], q[c - 1])))));
    for (let r = 1; r <= R; r++) t.push(t[r - 1] + rows[0].reduce((sum, _, c) => sum + length(sub(rows[r][c], rows[r - 1][c])), 0) / (C + 1));
    const flat = rows.slice(1).map((up, r) => up.slice(1).map((_, c) => { const n = cross(sub(up[c + 1], rows[r][c]), sub(rows[r][c + 1], up[c])); return length(n) < 1e-6 ? null : norm(n); }));
    const dryRows = rows.slice(dry).flat(), x0 = min(...dryRows.map((p) => p[0])), z0 = min(...dryRows.map((p) => p[2]));
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (!flat[r][c]) continue;
        const { pts, nrm, uv, tris } = r < dry ? low : high, first = pts.length, own = flat[r][c], give = dent * (0.35 + hash(c, 1, 5) * 1.1);
        for (const [i, j] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
            const over = hard.includes(r + i) ? [0] : [0, i ? 1 : -1], along = [0, j ? 1 : -1], p = rows[r + i][c + j];
            let n = [0, 0, 0];
            for (const a of over) for (const b of along) { const q = flat[r + a]?.[c + b]; if (q && dot(q, own) > 0.6) n = add(n, q); }
            if (give) n = add(norm(n), scale(norm(sub(rows[r][c + 1], rows[r][c])), j ? -give : give));
            pts.push(p); nrm.push(norm(n)); uv.push(r < dry ? [s[c + j], t[r + i]] : [p[0] - x0, (p[2] - z0) * 1.2]);
        }
        for (const tri of [[0, 1, 2], [0, 2, 3]]) if (length(cross(sub(pts[first + tri[1]], pts[first + tri[0]]), sub(pts[first + tri[2]], pts[first + tri[0]]))) > 1e-5) tris.push(tri.map((k) => first + k));
    }
    if (low.tris.length) m.face({ ...low, mat, size: [s[C], t[R]], steps: { s, t } });
    return high.tris.length ? m.face({ ...high, mat, size: [0, 1].map((k) => max(...high.uv.map((q) => q[k]))) }) : m;
}

const STEM = 101, FAR = [8, 26, 50, 70, 84, 93, 98], MID = [3, 8, 16, 26, 38, 50, 60, 69, 77, 84, 90, 94, 97, 99];
export class Hull {
    /** hard = numbers of the strakes with a knuckle, coarse = those that are enough for the shadow, dry = number of the one at the water */
    constructor({ stem, stern, strakes, hard = [], coarse, dry = 3 }) {
        this.stem = curve(stem);
        this.stern = curve(stern);
        this.strakes = strakes.map(({ y, z }) => ({ y: curve(y), z: curve(z) }));
        this.top = strakes.length - 1;
        this.hard = hard;
        this.dry = dry;
        this.coarse = coarse ?? [0, Math.floor(this.top / 2), this.top];
    }
    xOf(c, z) { return mix(this.stern(z), this.stem(z), c / 100); }
    columnOf(x, z) { const a = this.stern(z), b = this.stem(z); return clamp((x - a) / (b - a)) * 100; }
    /** Place on the right side: c = way from the stern, 0 to 100, r = number of the strake, also between two of them. Beyond 100 lies the middle line of the stem. */
    at(c, r) {
        if (c > 100) { const [x, y, z] = this.at(100, r); return [x + y * 0.6, 0, z]; }
        const i = clamp(Math.floor(r), 0, this.top - 1), t = r - i, a = this.strakes[i], b = this.strakes[i + 1], z = mix(a.z(c), b.z(c), t);
        return [this.xOf(c, z), mix(a.y(c), b.y(c), t), z];
    }
    /** The edge of the deck at x: half its width y, its height z, c = its column. */
    edge(x) { const { y, z } = this.strakes[this.top]; let c = 50; for (let i = 0; i < 6; i++) c = this.columnOf(x, z(c)); return { c, y: y(c), z: z(c) }; }
    /** Place on the plating of the right side at the length x and the height z, and the normal there. */
    spot(x, z) {
        const on = (X, Z) => { const c = this.columnOf(X, Z); let i = 0; while (i < this.top - 1 && this.strakes[i + 1].z(c) < Z) i++; const a = this.strakes[i], b = this.strakes[i + 1], t = (Z - a.z(c)) / (b.z(c) - a.z(c) || 1); return [X, mix(a.y(c), b.y(c), t), Z]; };
        return { p: on(x, z), n: norm(cross(sub(on(x, z + 0.3), on(x, z - 0.3)), sub(on(x + 0.5, z), on(x - 0.5, z)))) };
    }
    /** Frame on the plating: X to the right for who looks at it, Y up, Z out of it. */
    on(m, x, z, fn) { const { p, n } = this.spot(x, z); return facing(m, p, n, fn); }
    grid(columns, strakes) { return strakes.map((r) => columns.map((c) => this.at(c, r))); }
    /** Plating of both sides with the stem and the transom. frame = distance of its frames, from, to = the part of it that is drawn. 90 / 900 / 1900 */
    draw(m, mat, { frame = 5.6, dent = 0.035, from = 0, to = 100, ends = true } = {}) {
        const all = row(this.top + 1, 0, this.top), { hard } = this;
        const sides = (level, strakes, opt) => () => m.both(() => plating(m, this.grid(this.cuts(level, from, to, frame), strakes), mat, { ...opt, hard: hard.map((r) => strakes.indexOf(r)), dry: strakes.findIndex((r) => r >= this.dry) }));
        lod(m, sides(0, this.coarse), sides(1, all), sides(2, all, { dent }));
        return ends && from === 0 ? this.wall(m, 0, mat) : m;
    }
    /** Cross section of the ship as a wall, seen from behind (way = -1) or from in front. */
    wall(m, c, mat, way = -1) {
        const side = row(this.top + 1, 0, this.top).map((r) => this.at(c, r)), rim = [...side, ...side.filter((p) => p[1] > 0.05).reverse().map(([x, y, z]) => [x, -y, z])];
        return m.poly(rim, [way, 0, 0], mat);
    }
    columns(x0, x1, step) { const a = this.edge(x0).c, b = this.edge(x1).c, n = max(1, ceil((x1 - x0) / step)); return row(n + 1, a, b); }
    /** The columns at which this hull is drawn at a level: 0 = core, 1 = detail, 2 = fine. */
    cuts(level, from = 0, to = 100, frame = 5.6) {
        const list = level === 2 ? row(ceil((this.xOf(100, 0) - this.xOf(0, 0)) / frame) + 1, 0, 100) : level ? MID : FAR;
        return [from, ...list.filter((c) => c > from + 0.2 && c < to - 0.2), to, ...(to === 100 ? [STEM] : [])];
    }
    /** Deck between two places from edge to edge, painted as seen from above; lift = above the edge. 16 / 30 / 130 */
    deck(m, x0, x1, mat, { lift = 0 } = {}) {
        const sheet = (level) => () => {
            const rim = this.cuts(level, this.edge(x0).c, this.edge(x1).c).map((c) => this.at(c, this.top)), wide = max(...rim.map((p) => p[1])), pts = rim.flatMap(([x, y, z]) => [[x, -y, z + lift], [x, y, z + lift]]);
            const slopes = rim.map((_, i) => { const a = rim[max(0, i - 1)], b = rim[min(rim.length - 1, i + 1)]; return norm([a[2] - b[2], 0, b[0] - a[0]]); });
            return m.face({ pts, nrm: pts.map((_, i) => slopes[i >> 1]), uv: pts.map(([x, y]) => [x - rim[0][0], y + wide]), tris: rim.slice(1).flatMap(([, y], i) => [...(y ? [[2 * i, 2 * i + 2, 2 * i + 3]] : []), [2 * i, 2 * i + 3, 2 * i + 1]]), mat, size: [rim.at(-1)[0] - rim[0][0], 2 * wide] });
        };
        return lod(m, sheet(0), sheet(1), sheet(2));
    }
    /** Flat bar along the edge of the deck. 0 / 100 / 280 */
    gunwale(m, x0, x1, { w = 0.6, h = 0.5, out = 0.16, up = 0.16, mat = N.bare } = {}) {
        const bar = (step) => () => m.both(() => m.skin(this.columns(x0, x1, step).map((c) => { const [x, y, z] = this.at(c, this.top); return [[x, y + out - 0.1, z - h], [x, y + out, z + up], [x, max(0, y - w), z + up], [x, max(0, y - w), z - 0.02]]; }), mat, { closed: false, crease: 1 }));
        return small(m, () => m.level(bar(24), bar(8)));
    }
    /** Half round rubbing strake along the strake r from x0 to x1, for the side that is drawn. 0 / 40 / 200 */
    belt(m, x0, x1, r, { w = 0.55, out = 0.5, mat = N.plate('gun:3.4') } = {}) {
        const line = (step, d, up) => row(ceil((x1 - x0) / step) + 1, x0, x1).map((x, i, all) => { const z = this.strakes[r].z(this.columnOf(x, 14)), { p, n } = this.spot(x, z), k = i && i < all.length - 1 ? d : -0.05; return add(p, [n[0] * k, n[1] * k, up]); });
        return small(m, () => m.level(() => m.skin([line(24, -0.05, -w), line(24, out, 0), line(24, -0.05, w)], mat, { closed: false, crease: 60, flip: true }), () => m.skin([line(9, -0.05, -w), line(9, out, -w * 0.5), line(9, out, w * 0.5), line(9, -0.05, w)], mat, { closed: false, crease: 60, flip: true })));
    }
    /**
     * Bulwark from x0 to the stem: plate that goes on upwards from the sides, bar on top, stays behind it. high = its height, [[x, height], ...] or a number.
     * 40 / 200 / 600
     */
    bulwark(m, x0, high, mat, { inner = mat, rim = N.bare, stay = 11, x1 = 1e9, lean = 1 } = {}) {
        const up = curve(high), end = min(100, this.edge(min(x1, 1e4)).c), start = this.edge(x0).c, inside = (c, [x, y, z], d) => (c > 100 ? [x - d, 0, z] : [x, max(0.02, y - d), z]);
        const foot = (c, d = 0) => { const [x, y, z] = this.at(c, this.top); return inside(c, [x, y, z - 0.1], d); };
        const of = (c, extra = 0, d = 0) => {
            const [x, y, z] = this.at(c, this.top), below = this.at(c, this.top - 0.5), h = up(x) + extra, k = (h / max(1, z - below[2])) * lean;
            return inside(c, [x + (x - below[0]) * k * (min(c, 100) / 100) ** 6, c > 100 ? 0 : max(0.1, y + (y - below[1]) * k), z + h], d);
        };
        const list = (step) => [...row(max(2, ceil((this.xOf(end, 20) - x0) / step)) + 1, start, end), ...(end === 100 ? [STEM] : [])], sheet = (rows, paint) => m.skin(rows, paint, { closed: false, crease: 60, flip: true });
        m.core(() => m.both(() => { const c = list(30); sheet([c.map((q) => foot(q)), c.map((q) => of(q))], mat); }));
        const wall = (step) => () => m.both(() => {
            const c = list(step);
            sheet([c.map((q) => foot(q)), c.map((q) => of(q))], mat);
            sheet([c.map((q) => of(q, 0, 0.24)), c.map((q) => foot(q, 0.24))], inner);
            m.skin([[0.02, 0.16], [0.24, 0.16], [0.24, -0.5], [0.02, -0.5]].map(([h, d]) => c.map((q) => of(q, h, -d))), rim, { closed: false, crease: 1, flip: true });
        });
        small(m, () => m.level(wall(16), wall(6)));
        return tiny(m, () => m.both(() => { for (const c of list(stay).filter((q) => q < end)) { const [x, y, z] = foot(c, 0.2), [, w, h] = of(c, 0, 0.3); if (y > 4 && h - z > 2) m.extrude('x', [[y, z], [w, h - 0.1], [w - 0.5, h - 0.1], [y - (h - z) * 0.22, z]], x - 0.08, x + 0.08, inner); } }));
    }
    /** Draught marks in decimetres at x, from the height z0 to z1. 0 / 0 / 4 each */
    marks(m, x, z0, z1, { keel = 26, color = 'white:6.4' } = {}) { return m.fine(() => m.both(() => { for (let z = Math.round(z0 / 1.6) * 1.6; z <= z1; z += 1.6) this.on(m, x, z + 0.4, () => G.marking(m, 'here', 0, 0, 0, 0.8, { text: String(Math.round((z + keel) / 0.8)), color })); })); }
    /** Round opening in the side with a lip and rust below it: overboard pipes. 0 / 12 / 40 */
    outlet(m, x, z, r = 0.6, mat = N.bare) { return small(m, () => this.on(m, x, z, () => { m.round(r, (n) => m.lathe(0, 0, [[r * 1.35, -0.2], [r * 1.3, 0.35], [r, 0.4]], mat, { n, ...RING })); m.poly(row(7, 0, 6).slice(0, 6).map((i) => [cos((i * TAU) / 6) * r * 1.05, sin((i * TAU) / 6) * r * 1.05, 0.24]), [0, 0, 1], N.hollow); })); }
}

// ---------------------------------------------------------------- below the water
// Blade of a screw around X: rows from the root to the tip, twisted more at the root.
function blade(m, r, pitch, mat, n) {
    const at = (q, v) => { const R = r * q, wide = r * 0.62 * sin(Math.PI * (0.2 + q * 0.72)) ** 0.8, a = (v - 0.5) * wide / R + 0.35 * q * q, twist = Math.atan(pitch / (TAU * q)); return [(v - 0.5) * wide * sin(twist), R * cos(a * cos(twist)), R * sin(a * cos(twist))]; };
    for (const s of [1, -1]) m.skin(row(n, 0.2, 1).map((q) => [0, 0.5, 1].map((v) => add(at(q, v), [s * (1 - q) * 0.12 + s * 0.03, 0, 0]))), mat, { closed: false, crease: 70, flip: s < 0 });
}
/** Screw as part and animation `name`, on the axis of X at (x, y, z). way = 1 or -1: which way it turns. 40 / 110 / 260 */
export function screw(m, name, x, y, z, r, { blades = 5, way = 1, mat = N.bronze, turnsPerSecond = 1.6 } = {}) {
    const home = m.now;
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
    m.push().move(x, y, z);
    m.push().rotY(-RIGHT).lathe(0, 0, [[r * 0.2, -r * 0.3], [r * 0.2, r * 0.12], [r * 0.12, r * 0.34], [0, r * 0.42]], mat, { n: 7, open: true }).pop();
    for (let i = 0; i < blades; i++) { m.push().rotX((i * TAU) / blades); if (way < 0) m.scale(1, 1, -1); lod(m, () => m.poly([[0, r * 0.2, -r * 0.1], [r * 0.1, r * 0.8, -r * 0.26], [0, r, 0], [-r * 0.1, r * 0.8, r * 0.26], [0, r * 0.2, r * 0.1]], [1, 0, 0.3], mat), () => blade(m, r, 1.1, mat, 3), () => blade(m, r, 1.1, mat, 6)); m.pop(); }
    m.pop();
    m.now = home;
    return m.anim(name, { kind: 'spin', part: name, axis: [1, 0, 0], turnsPerSecond: way * turnsPerSecond });
}
/** Shaft that leaves the hull at `from` = [x, y, z] and carries the screw at `to`, with a bracket up to the height `up`. 10 / 40 / 60 */
export const shaft = (m, from, to, up, { r = 0.7, mat = N.bare, bracket = N.below } = {}) => { m.rod(from, to, r, mat, { n: 6, ...RING }); return small(m, () => { const [x, y, z] = lerp(to, from, 0.08); m.push().move(x, y, z).rotY(RIGHT).lathe(0, 0, [[r * 1.7, -1.6], [r * 1.7, 1.4]], bracket, { n: 8 }).pop(); for (const s of [-1, 1]) m.beam([x, y + s * r, z], [x + 1, y + s * 5, up], 0.5, 1.6, bracket); }); };
/** Rudder blade hanging from its stock: x = its front edge, l long, from z0 up to z1. With a `name` it is a part. 12 / 24 / 24 */
export function rudder(m, x, y, z0, z1, l, { mat = N.below, name } = {}) {
    const home = m.now, plan = (k, q) => [[x, 0.1], [x - l * k * 0.25, 0.55], [x - l * k, 0.08], [x - l * k, -0.08], [x - l * k * 0.25, -0.55], [x, -0.1]].map(([a, b]) => [a, y + b, q]);
    if (name) m.part(name, { parent: m.parts[home].name, pivot: [x - l * 0.25, y, z1] });
    m.loft([plan(0.82, z0), plan(1, z1)], mat, { crease: 50 });
    m.rod([x - l * 0.25, y, z1 - 0.2], [x - l * 0.25, y, z1 + 4], 0.6, N.bare, { n: 6, ...RING });
    m.now = home;
    return m;
}
/** Keel strip along the turn of the bilge, for both sides: from x0 to x1 at the strake r, d deep. 8 / 16 / 16 */
export const bilgeKeel = (m, hull, x0, x1, r, d = 2.4, mat = N.below) => m.both(() => { const line = row(5, x0, x1).map((x) => { const z = hull.strakes[r].z(hull.columnOf(x, 0)), { p, n } = hull.spot(x, z); return [p, n]; }); for (const s of [1, -1]) m.skin([line.map(([p]) => add(p, [0, 0, s * 0.12])), line.map(([p, n], i) => add(p, scale(n, i === 0 || i === 4 ? d * 0.2 : d)))], mat, { closed: false, crease: 50, flip: s < 0 }); });
/** Real opening from near only: what was drawn for the finest level alone is cut open. */
export const pierce = (m, outline, low = -1, high = 0.3) => m.fine(() => bore(m, outline, low, high, { only: (f) => f.until === 2 && f.level === 2 }));
