// Coachwork: cabs and bodies of sheet metal with doors that open, panes one looks through and a room behind them.
//
//   sheets(m, () => housing(m, [[z, rear x, front x, half width, radius], ...], S.armour));    the closed skin
//   m.both((s) => onto(m, '+y', 0, 0, 0, () => {                       frame on its side: X forward, Y up, Z out
//       doorway(m, s > 0 ? 'doorR' : 'doorL', outline, { hinge: 28 }, () => glazed(m, window));
//   }));
//   lining(m, C.card);                                                 inner side of all that is left of the skin
//
// First the whole skin is drawn, then openings are cut out of it. So a door has the curve of its body, a pane the curve of its door, and
// the gap between them is the same everywhere. Outlines are convex and lie in the present frame; what eased() has rounded is cut with plainer
// corners where it only shows from afar.
import { bore, cut } from './bore.mjs';
import { G, M, S, lod, onto, small } from './gear.mjs';
import { IDENTITY, TAU, add, clamp, cross, dot, length, norm, normalBy, pointBy, scale, sub } from './math.mjs';
import { hash } from './noise.mjs';

const { mod } = M, FINE = 2, RING = { open: true, bottom: null };
/** Thickness of a skin with its inner side. */
export const SHEET = 0.4;
const last = (list) => list[list.length - 1];

// ---------------------------------------------------------------- surfaces
// Streaks of the sky on a pane, as shares of its width and height.
const streak = (o, s, t, w, h) => { const q = mod(s * 0.62 + t * 0.9 + w * 0.3, Math.max(5, (w + h) * 0.62)); return q < Math.min(1.5, w * 0.16) || (q > Math.min(2.1, w * 0.22) && q < Math.min(2.1, w * 0.22) + 0.3); };
const crack = (s, t, w, h, seed) => {
    // Cracks run out from where it was hit, rings join them.
    const x = s - w * (0.3 + hash(seed, 1, 2) * 0.4), y = t - h * (0.35 + hash(seed, 2, 2) * 0.3), r = Math.hypot(x, y), a = (Math.atan2(y, x) / TAU + 1) * 9;
    return { r, isLine: mod(a + Math.sin(r * 2) * 0.12, 1) * r < 0.32 || (mod(r + Math.floor(a) * 0.5, 1.7) < 0.16 && hash(Math.floor(a), Math.floor(r / 1.7), seed) > 0.4) };
};
/** Panes: `far` = from a distance, `near` = one looks through, `tinted` = with a band against the sun, `cracked` = after a hit. */
export const GLASS = {
    far: M.make((o, s, t, w, h) => M.set(o, streak(o, s, t, w, h) ? 'glass:4.8' : 'glass:2', 0.86 + (t / h) * 0.5), { edge: 0, surface: 'glass' }),
    near: M.make((o, s, t, w, h) => { if (streak(o, s, t, w, h)) M.set(o, 'glass:5', 0.8 + (t / h) * 0.5); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass' }),
    tinted: M.make((o, s, t, w, h) => { if (h - t < h * 0.16) M.set(o, 'teal:3', 0.9); else if (streak(o, s, t, w, h)) M.set(o, 'glass:5', 0.8 + (t / h) * 0.5); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass' }),
    cracked: M.make((o, s, t, w, h, X, Y, Z, seed) => { const { r, isLine } = crack(s, t, w, h, seed); if (r < Math.min(w, h) * 0.2) o.index = 0; else if (isLine) M.set(o, 'white:6'); else if (streak(o, s, t, w, h)) M.set(o, 'glass:5'); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass' }),
};
const dye = (c, surface, props) => M.paint(c, { kind: 'none', surface, edge: 0.3, grain: 0.08, ...props });
/** Things a body is trimmed with. */
export const C = {
    seal: dye('ink:4', 'rubber'), jamb: M.paint('ink:3.4', { kind: 'none', surface: 'none', edge: 0 }), card: dye('wood:2.6', 'leather'), floor: dye('ink:4.4', 'rubber'), roofing: dye('sand:5', 'cloth'),
    chrome: M.paint('steel:6.4', { surface: 'none', gloss: 0.9, edge: 0.8 }), matt: M.paint('ink:4.4', { kind: 'metal', surface: 'none' }), under: M.paint('ink:3', { kind: 'metal', surface: 'cast', edge: 0.3 }),
};

// ---------------------------------------------------------------- outlines
const turnOf = (outline) => (outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1);
// Per side of an outline the way out, and per corner the way that keeps both of its sides at the same distance.
function waysOf(outline) {
    const n = outline.length, turn = turnOf(outline);
    const out = outline.map((p, i) => { const q = outline[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [((q[1] - p[1]) / l) * turn, (-(q[0] - p[0]) / l) * turn]; });
    const corner = outline.map((_, i) => { const a = out[(i + n - 1) % n], b = out[i], k = 1 / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [(a[0] + b[0]) * k, (a[1] + b[1]) * k]; });
    return { out, corner };
}
const alike = (outline, fn) => { const out = fn(outline); if (outline.coarse) out.coarse = fn(outline.coarse); return out; };
/** The outline grown by d on all sides (d < 0 = shrunk). */
export const grown = (outline, d) => alike(outline, (list) => { const { corner } = waysOf(list); return list.map(([x, y], i) => [x + corner[i][0] * d, y + corner[i][1] * d]); });
/** The outline on the other side of the Y axis of its frame. */
export const mirrored = (outline) => alike(outline, (list) => list.map(([x, y]) => [-x, y]));
/** Corners cut off by n steps of a curve of radius r (or one per corner); from afar by a single one. */
export function eased(outline, r, n = 3) {
    const k = outline.length, draw = (steps) => outline.flatMap((p, i) => {
        const R = Array.isArray(r) ? r[i] : r;
        if (!R) return [p];
        const way = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(R, l * 0.48) / l; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }, A = way(outline[(i + k - 1) % k]), B = way(outline[(i + 1) % k]);
        return Array.from({ length: steps + 1 }, (_, j) => { const t = j / steps, u = 1 - t; return [0, 1].map((c) => u * u * A[c] + 2 * u * t * p[c] + t * t * B[c]); });
    });
    return Object.assign(draw(n), { coarse: draw(1) });
}
// Cuts an outline out of the skin. Every piece knows its `rim`, the outline it was cut with.
function carve(m, outline, low, high, parts = [m.now]) {
    const take = (rim, only) => cut(m, rim, low, high, { parts, only }).map((f) => Object.assign(f, { rim }));
    return outline.coarse ? [...take(outline.coarse, (f) => f.until < FINE), ...take(outline, (f) => f.until >= FINE)] : take(outline);
}

// ---------------------------------------------------------------- the skin
/** Marks what fn draws as skin: lining() finds it, whatever has been cut out of it. */
export function sheets(m, fn) { const first = m.faces.length; fn(); for (const f of m.faces.slice(first)) f.skin = true; return m; }
const planOf = (x0, x1, y, r, n) => {
    const [a, b] = Array.isArray(r) ? r : [r, r], corner = (cx, cy, R, q) => Array.from({ length: n + 1 }, (_, i) => { const t = ((q + i / n) * TAU) / 4; return [cx + R * Math.cos(t), cy + R * Math.sin(t)]; });
    return [...corner(x1 - b, y - b, b, 0), ...corner(x0 + a, y - a, a, 1), ...corner(x0 + a, a - y, a, 2), ...corner(x1 - b, b - y, b, 3)];
};
/** Cab, greenhouse, van: rings [z, rear x, front x, half width, radius of the corners or [rear, front]] from bottom to top, closed above and below; bands = paint per step between two rings, floor = paint of its underside or null. 8 per ring and corner step */
export function housing(m, rings, mat, { top = mat, bands = [], floor = C.under, crease = 38, steps = [1, 2, 4], open = false } = {}) {
    const draw = (n) => { const rows = rings.map(([z, x0, x1, y, r]) => planOf(x0, x1, y, r, n).map(([a, b]) => [a, b, z])); m.skin(rows, mat, { crease, mats: (r) => bands[r] ?? mat }); if (!open) m.poly(last(rows), [0, 0, 1], top); if (floor) m.poly(rows[0], [0, 0, -1], floor); };
    return lod(m, ...steps.map((n) => () => draw(n)));
}

// Draws with the coordinates of the model at given levels, on a given part.
function raw(m, { level = 1, until = FINE, part = m.now }, fn) {
    const { frame, rank, until: before, now, bare } = m;
    Object.assign(m, { frame: IDENTITY, rank: level, until, now: part, bare: true });
    fn();
    Object.assign(m, { frame, rank, until: before, now, bare });
    return m;
}
/** Things that were cut out, put into the part that is drawn now. */
const put = (m, taken) => { for (const { outlines, places, rim, ...f } of taken) m.faces.push({ ...f, part: m.now }); };

/**
 * Strip along the rim of what was cut out: profile = [[out, up], ...] from the outside over the top and down into the opening, measured from the
 * outline and along the normal of the skin. 2 per step and piece of the rim
 */
export function moulding(m, taken, profile, mat, { from = 1, density } = {}) {
    const F = m.frame, [X, Y, Z] = [0, 1, 2].map((c) => [F[c], F[c + 4], F[c + 8]]);
    // Along the skin: its height changes with its slope.
    const outwards = (N, [a, b]) => add(add(scale(X, a), scale(Y, b)), scale(Z, -(dot(N, X) * a + dot(N, Y) * b) / Math.max(0.3, dot(N, Z))));
    for (const face of taken) {
        const level = Math.max(from, face.level), edges = [], { rim } = face, { out, corner } = waysOf(rim), n = rim.length;
        if (level > face.until) continue;
        const wayAt = (L, k) => { for (const i of [k, (k + 1) % n]) if (Math.hypot(L[0] - rim[i][0], L[1] - rim[i][1]) < 2e-3) return corner[i]; return out[k]; }, isOn = (c, k) => Math.abs((c.L[0] - rim[k][0]) * out[k][0] + (c.L[1] - rim[k][1]) * out[k][1]) < 1e-3;
        for (const poly of face.outlines) poly.forEach((p, i) => {
            const q = poly[(i + 1) % poly.length], k = rim.findIndex((_, j) => isOn(p, j) && isOn(q, j));
            if (k >= 0 && length(sub(q.P, p.P)) > 1e-3) edges.push([p, q, outwards(p.N, wayAt(p.L, k)), outwards(q.N, wayAt(q.L, k))]);
        });
        if (!edges.length) continue;
        raw(m, { level, until: face.until }, () => m.texels(density ?? m.density, () => profile.slice(1).forEach((b, i) => {
            const a = profile[i], pts = [], nrm = [], uv = [], tris = [], wide = Math.max(0.1, Math.hypot(b[0] - a[0], b[1] - a[1]));
            let s = 0;
            for (const [p, q, wp, wq] of edges) {
                const at = (c, w, [d, h]) => add(c.P, add(scale(w, d), scale(c.N, h))), quad = [at(p, wp, a), at(q, wq, a), at(q, wq, b), at(p, wp, b)], l = length(sub(q.P, p.P)), first = pts.length;
                const looks = add(scale(wp, b[1] - a[1]), scale(p.N, a[0] - b[0])), N = norm(cross(sub(quad[2], quad[0]), sub(quad[3], quad[1]))), k = dot(N, looks) < 0 ? -1 : 1;
                pts.push(...quad); for (let c = 0; c < 4; c++) nrm.push(scale(N, k));
                uv.push([s, 0], [s + l, 0], [s + l, wide], [s, wide]); tris.push([first, first + 1, first + 2], [first, first + 2, first + 3]);
                s += l;
            }
            m.face({ pts, nrm, uv, tris, mat, size: [s, wide] });
        })));
    }
    return m;
}
/** Opening in the skin with the thickness t of the sheet around it. 2 per piece of the rim, with a lip 4 */
export function opening(m, outline, { low = -3, high = 3, t = SHEET, mat = C.jamb, lip = 0, parts } = {}) {
    const taken = carve(m, outline, low, high, parts);
    moulding(m, taken, lip ? [[0, 0], [0, -t], [-lip, -t]] : [[0, 0], [0, -t]], mat);
    return taken;
}
/**
 * Window in the skin: from near a pane one looks through in a seal, from afar a dark pane. seal = its colour or null, wide = its width; broken = 'cracked', 'gone' or
 * false; near, far = another pane or a sign that follows the skin, density = its texels per unit, clear = the level from which one looks through (what lies behind has to be drawn from there on). 1 per corner from afar, about 60 to 100 from near
 */
export function glazed(m, outline, { low = -3, high = 3, seal = C.seal, wide = 0.2, up = 0.07, deep = 0.16, near = GLASS.near, far = GLASS.far, density = 4, broken = m.state === 'wreck' ? 'gone' : false, clear = m.damaged ? 1 : FINE, parts } = {}) {
    const taken = carve(m, outline, low, high, parts), see = clear;
    if (seal && broken !== 'gone') moulding(m, taken, [[wide, 0.01], [0, up], [0, -SHEET]], seal, { from: see });
    else moulding(m, taken, [[0, 0], [0, -SHEET]], C.jamb, { from: see });
    if (broken === 'gone') return m;
    for (const f of taken) {
        const [x0, y0] = [0, 1].map((k) => Math.min(...f.rim.map((p) => p[k]))), size = [0, 1].map((k) => Math.max(...f.rim.map((p) => p[k])) - [x0, y0][k]), uv = f.places.map(([x, y]) => [x - x0, y - y0]);
        const pane = (level, until, mat, back) => { if (level <= until) raw(m, { level, until, part: f.part }, () => m.texels(density, () => m.face({ pts: f.pts.map((p, i) => add(p, scale(f.nrm[i], -back))), nrm: f.nrm, uv, tris: f.tris, mat, size }))); };
        pane(f.level, Math.min(f.until, see - 1), far, 0.02);
        pane(Math.max(f.level, see), f.until, broken ? GLASS.cracked : near, deep);
    }
    return m;
}
/**
 * Inner side of the skin: the same sheets one thickness further in. within(x, y, z) = where one needs it. As many triangles as the skin has there; from near
 * only, in a damaged model for everybody
 */
export function lining(m, mat, { parts = [m.now], within = () => true, from = m.damaged ? 1 : FINE } = {}) {
    for (const f of [...m.faces]) {
        if (!f.skin || !parts.includes(f.part) || f.until === 0 || Math.max(from, f.level) > f.until) continue;
        const tris = f.tris.filter((tri) => within(...scale(add(add(f.pts[tri[0]], f.pts[tri[1]]), f.pts[tri[2]]), 1 / 3)));
        if (!tris.length) continue;
        const used = [...new Set(tris.flat())], at = new Map(used.map((c, i) => [c, i]));
        raw(m, { level: Math.max(from, f.level), until: f.until, part: f.part }, () => m.texels(2, () => m.face({ pts: used.map((c) => add(f.pts[c], scale(f.nrm[c], -SHEET))), nrm: used.map((c) => scale(f.nrm[c], -1)), uv: used.map((c) => f.uv[c]), tris: tris.map((tri) => tri.map((c) => at.get(c))), mat, size: f.size })));
    }
    return m;
}
/**
 * Door cut out of the skin: outline in the present frame, hinge = the x of its hinge there (or [x0, y0], [x1, y1] for slanted and lying ones), gap = seam around it, angle = how
 * far it opens outwards, ajar = how far it stands open already, gone = torn off. dress() draws on the door in the same frame: windows, handles, what is on its inner side.
 */
export function doorway(m, name, outline, { hinge, low = -3, high = 3, gap = 0.13, angle = 1.15, ajar = 0, jamb = C.jamb, edge = S.armour, card = C.card, gone = false } = {}, dress) {
    const home = m.now, leaf = carve(m, grown(outline, -gap), low, high), rest = carve(m, outline, low, high);
    moulding(m, rest, [[0, 0], [0, -SHEET], [-0.55, -SHEET]], jamb);
    const [a, b] = Array.isArray(hinge) ? hinge : [[hinge, Math.min(...outline.map((p) => p[1]))], [hinge, Math.max(...outline.map((p) => p[1]))]], corners = leaf.flatMap((f) => f.outlines.flat());
    // Where the skin lies at the hinge, and which way the leaf reaches from there
    const along = norm([b[0] - a[0], b[1] - a[1], 0]), off = ({ L }) => (L[0] - a[0]) * -along[1] + (L[1] - a[1]) * along[0], close = [...corners].sort((p, q) => Math.abs(off(p)) - Math.abs(off(q))).slice(0, 4), depth = close.reduce((sum, c) => sum + c.L[2], 0) / close.length;
    const F = m.frame, turn = (v) => [0, 1, 2].map((r) => F[r * 4] * v[0] + F[r * 4 + 1] * v[1] + F[r * 4 + 2] * v[2]), pivot = pointBy(F, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, depth]), axis = turn(along);
    const far = corners.reduce((p, q) => (Math.abs(off(q)) > Math.abs(off(p)) ? q : p)), sign = dot(cross(axis, sub(far.P, pivot)), turn([0, 0, 1])) > 0 ? 1 : -1;
    m.push(); m.frame = IDENTITY;
    m.part(name, { parent: m.parts[home].name, pivot, open: { axis, angle: sign * Math.max(0.05, angle - ajar) } });
    m.pop();
    const part = m.now;
    if (!gone) {
        put(m, leaf);
        moulding(m, leaf, [[0, -SHEET], [0, 0]], edge);
        dress?.();
        m.now = part;
        lining(m, card, { from: 1 });
        if (ajar) turnPart(m, part, axis, sign * ajar);
    }
    m.now = home;
    return m;
}
/** Turns all that has been drawn on a part around its pivot: doors that stand open, a ramp that is raised. */
export function turnPart(m, part, axis, angle, pivot = m.parts[part].pivot) {
    const [x, y, z] = norm(axis), c = Math.cos(angle), s = Math.sin(angle), k = 1 - c, R = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, 0, y * x * k + z * s, c + y * y * k, y * z * k - x * s, 0, z * x * k - y * s, z * y * k + x * s, c + z * z * k, 0];
    for (const f of m.faces) if (f.part === part) { f.pts = f.pts.map((p) => add(pivot, pointBy(R, sub(p, pivot)))); f.nrm = f.nrm.map((n) => normalBy(R, n)); }
    for (const { at, parts } of Object.values(m.points)) parts.forEach((p, i) => { if (p === part) at[i] = add(pivot, pointBy(R, sub(at[i], pivot))); });
    return m;
}

// ---------------------------------------------------------------- small things on bodies
/** Handle of a door in the present frame: a dark hollow with a bright grip. 0 / 12 / 30 */
export function grip(m, x, y, z = 0, { w = 1.3, mat = C.chrome, upright = false } = {}) {
    return m.detail(() => m.oneSided(() => {
        m.push().move(x, y, z);
        if (upright) m.rotZ(TAU / 4);
        m.fine(() => m.box(-w * 0.36, -0.2, -0.02, w * 0.36, 0.2, 0.03, S.gloom));
        G.handle(m, [-w / 2, 0, 0], [w / 2, 0, 0], [0, 0, 0.26], mat, 0.09);
        m.pop();
    }));
}
/**
 * Lamp set into a wall that looks to `side`: ring, bulging glass over a bulb; the point `lamp` is set. shape [w, h] = one with corners. 10 / 26 / 90
 */
export function inlaid(m, side, x, y, z, { r = 0.95, ring = C.chrome, lens = S.lens, broken = false, shape, point = 'lamp', out = 0.28 } = {}) {
    onto(m, side, x, y, z, () => {
        const plan = (k, n) => (shape ? eased([[-shape[0] / 2 - k, -shape[1] / 2 - k], [shape[0] / 2 + k, -shape[1] / 2 - k], [shape[0] / 2 + k, shape[1] / 2 + k], [-shape[0] / 2 - k, shape[1] / 2 + k]], 0.24 + k * 0.5, 1) : Array.from({ length: n }, (_, i) => [(r + k) * Math.cos((i * TAU) / n), (r + k) * Math.sin((i * TAU) / n)]));
        const rows = (n, list, mat) => m.skin(list.map(([k, h]) => plan(k, n).map(([a, b]) => [a, b, h])), mat, { crease: 40 }), glass = (n, k, h) => m.texels(9, () => m.poly(plan(k, n).map(([a, b]) => [a, b, h]), [0, 0, 1], broken ? S.gloom : lens));
        m.oneSided(() => {
            m.core(() => glass(7, 0.1, out));
            m.detail(() => m.level(() => { rows(9, [[0.2, -0.05], [0.16, out], [0, out]], ring); glass(9, 0, out); }, () => {
                const n = 14;
                rows(n, [[0.26, -0.05], [0.24, out * 0.7], [0.14, out + 0.05], [0.02, out], [0, out - 0.14]], ring);
                if (broken) { rows(n, [[0, out - 0.14], [-r * 0.4, -r * 0.4]], S.bright); glass(n, -r * 0.4, -r * 0.4); } else glass(n, 0, out - 0.08);
            }));
        });
        if (point) m.point(point, 0, 0, out);
    });
    return m;
}
// Where a line across the outline begins and ends: at = its x (or y), axis = 0 for an upright line.
function acrossAt(outline, at, axis) {
    const hits = outline.flatMap((p, i) => { const q = outline[(i + 1) % outline.length], a = p[axis] - at, b = q[axis] - at; return a * b < 0 ? [p[1 - axis] + ((q[1 - axis] - p[1 - axis]) * a) / (a - b)] : []; });
    return hits.length ? [Math.min(...hits), Math.max(...hits)] : null;
}
const TUBES = M.make((o, s, t) => M.set(o, mod(t, 0.5) < 0.16 ? 'gun:4' : mod(s, 0.24) < 0.1 ? 'gun:3' : 'ink:2.4'), { edge: 0, kind: 'metal', surface: 'none' });
/**
 * Grille in the wall of the present frame: an opening with the tubes of the radiator in its dark, bars before them. up, lie = number of bars that stand and that lie, bar = their
 * width, frame = colour of the rim or null. 3 / 4 per corner / + 12 per bar
 */
export function grille(m, outline, { up = 0, lie = 0, bar = 0.18, mat = C.chrome, frame = mat, wide = 0.24, deep = 0.9, low = -1.5, high = 1 } = {}) {
    const [x0, y0, x1, y1] = [Math.min, Math.max].flatMap((f) => [0, 1].map((k) => f(...outline.map((p) => p[k])))), flat = (z, d = 0) => grown(outline, d).map(([x, y]) => [x, y, z]), colour = mat === C.chrome ? 'steel:6' : 'steel:3.6';
    const painted = M.make((o, s, t, w, h) => M.set(o, (up && mod(s / (w / up), 1) < Math.max(o.px * up / w, 0.4)) || (lie && mod(t / (h / lie), 1) < Math.max(o.px * lie / h, 0.4)) ? colour : 'ink:2.4'), { edge: 0.4, kind: 'metal', surface: 'none' });
    m.core(() => m.poly(flat(0.1), [0, 0, 1], painted));
    const taken = opening(m, outline, { low, high, t: deep, mat: S.gloom });
    if (frame) moulding(m, taken, [[wide, 0], [wide * 0.8, 0.16], [0, 0.16], [0, 0]], frame);
    return small(m, () => m.level(() => m.poly(flat(-0.24, 0.08), [0, 0, 1], painted), () => {
        m.poly(flat(0.06 - deep, 0.08), [0, 0, 1], TUBES);
        const at = (from, to, n) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n), b = bar / 2;
        for (const x of at(x0, x1, up)) { const [a, c] = acrossAt(outline, x, 0); m.box(x - b, a - 0.1, -0.34, x + b, c + 0.1, -0.02, mat); }
        for (const y of at(y0, y1, lie)) { const [a, c] = acrossAt(outline, y, 1); m.box(a - 0.1, y - b, -0.26, c + 0.1, y + b, 0.05, mat); }
    }));
}
/** Small search lamp on a foot, r = its glass; it looks to +X. The point `lamp` is set if point is true. 0 / 26 / 80 */
export function spot(m, x, y, z, r = 0.6, { point = true, mat = S.fitting, broken = false } = {}) {
    small(m, () => {
        m.push().move(x, y, z).rotY(TAU / 4);
        const bowl = (n) => { m.lathe(0, 0, [[r * 0.4, -r * 1.1], [r * 1.05, -r * 0.2], [r * 1.08, 0.1], [r * 0.9, 0.12]], mat, { n, ...RING, bottom: mat }); m.texels(9, () => m.poly(Array.from({ length: n }, (_, i) => [r * 0.94 * Math.cos((i * TAU) / n), r * 0.94 * Math.sin((i * TAU) / n), 0.06]), [0, 0, 1], broken ? S.gloom : S.lens)); };
        m.level(() => m.lathe(0, 0, [[r * 0.5, -r], [r, 0.08]], mat, { n: 6, top: broken ? S.gloom : S.lens }), () => bowl(12));
        m.pop();
        m.box(x - r * 0.8, y - r * 0.2, z - r * 1.8, x - r * 0.3, y + r * 0.2, z - r * 0.6, mat);
    });
    return point ? m.point('lamp', x + 0.12, y, z) : m;
}
/**
 * Flat wheel house above a wheel, seen from below and from outside: line = [[x, z], ...] of its arch from its front to its rear or back, from y0 (inside) to y1. inner = paint of its
 * upper side, for rooms with clear panes. 2 per piece of the line + its end
 */
export function house(m, line, y0, y1, mat = C.under, { inner } = {}) {
    if (inner) m[m.damaged ? 'detail' : 'fine'](() => m.oneSided(() => line.slice(1).forEach((q, i) => { const p = line[i], n = norm([-(q[1] - p[1]), 0, q[0] - p[0]]), k = n[2] < 0 || (n[2] === 0 && n[0] < 0) ? -1 : 1, d = scale(n, k * 0.12), at = ([x, z], y) => add([x, y, z], d); m.poly([at(p, y0), at(q, y0), at(q, y1), at(p, y1)], scale(n, k), inner); })));
    return m.detail(() => m.oneSided(() => {
        const [cx, cz] = [0, 1].map((k) => line.reduce((sum, p) => sum + p[k], 0) / line.length);
        line.slice(1).forEach((q, i) => { const p = line[i], n = [-(q[1] - p[1]), 0, q[0] - p[0]], k = n[0] * (cx - p[0]) + n[2] * (cz - 2 - p[1]) < 0 ? -1 : 1; m.poly([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], scale(n, k), mat); });
        m.poly(line.map(([x, z]) => [x, y0, z]), [0, 1, 0], mat);
    }));
}

// ---------------------------------------------------------------- wheels
const ringOf = (m, n, R, z, fn, shift = 0) => { for (let i = 0; i < n; i++) { m.push().rotZ(((i + shift) * TAU) / n).move(R, 0, z); fn(i); m.pop(); } };
const plate = (m, n, r, z, mat, up = 1) => m.poly(Array.from({ length: n }, (_, i) => [r * Math.cos((i * TAU) / n), r * Math.sin((i * TAU) / n), z]), [0, 0, up], mat);
// Faces of a rim, in the frame of a wheel: q = radius of the rim, a = half the width of the tyre, n = facets.
const RIMS = {
    // Pressed steel of lorries: a deep dish with holes, a hub within a ring of nuts
    lorry(m, q, a, n, { disc, hub, edge, nuts = 8 }) {
        const deep = a - Math.min(1, q * 0.36);
        m.lathe(0, 0, [[q + 0.08, a * 0.94], [q - 0.16, a * 0.98], [q - 0.22, deep + 0.1], [q * 0.44, deep]], disc, { n, ...RING, bands: [edge, C.matt, disc] });
        m.lathe(0, 0, [[q * 0.44, deep], [q * 0.27, a * 0.84], [q * 0.21, a * 1.04], [0, a * 1.06]], hub, { n: 9, ...RING });
        ringOf(m, nuts, q * 0.6, deep, () => m.lathe(0, 0, [[0.2, 0], [0, 0.26]], S.bright, { n: 4, ...RING }));
        ringOf(m, nuts, q * 0.76, deep, () => plate(m, 5, q * 0.1, 0.05, S.gloom), 0.5);
    },
    // Steel wheel of a car with a small cap over the nuts
    steel(m, q, a, n, { disc, hub, edge }) {
        m.lathe(0, 0, [[q + 0.05, a * 0.92], [q - 0.09, a * 0.96], [q - 0.13, a * 0.62], [q * 0.72, a * 0.5], [q * 0.46, a * 0.74]], disc, { n, ...RING, bands: [edge, C.matt, disc, disc] });
        m.lathe(0, 0, [[q * 0.46, a * 0.72], [q * 0.4, a * 0.92], [0, a * 1]], hub, { n: 10, ...RING, smooth: true });
        ringOf(m, 8, q * 0.63, a * 0.62, () => m.poly([[-0.09, -0.14, 0.07], [0.09, -0.14, 0.07], [0.09, 0.14, 0.07], [-0.09, 0.14, 0.07]], [0, 0, 1], S.gloom));
    },
    // Large cap of chrome with a painted ring and a boss
    cap(m, q, a, n, { disc, hub, edge }) { m.lathe(0, 0, [[q + 0.05, a * 0.92], [q - 0.1, a * 0.96], [q - 0.14, a * 0.78], [q * 0.8, a * 0.92], [q * 0.56, a * 0.94], [q * 0.4, a * 0.84], [q * 0.24, a * 1.04], [0, a * 1.1]], hub, { n, ...RING, smooth: true, bands: [edge, disc, hub, hub, disc, hub, hub] }); },
    // Cast wheel with five spokes over a brake disc
    alloy(m, q, a, n, { disc, edge }) {
        m.lathe(0, 0, [[q + 0.05, a * 0.92], [q - 0.1, a * 0.97], [q - 0.16, a * 0.1]], disc, { n, ...RING, bands: [edge, C.matt] });
        m.lathe(0, 0, [[q * 0.86, a * 0.1], [q * 0.3, a * 0.12]], S.brake, { n, ...RING });
        plate(m, 8, q * 0.32, a * 0.14, S.gloom);
        ringOf(m, 5, 0, a * 0.62, () => m.prism([[q * 0.12, -0.2], [q * 0.94, -0.15], [q * 0.94, 0.15], [q * 0.12, 0.2]], 0, a * 0.26, disc, { bevel: 0.05 }));
        m.lathe(0, 0, [[q * 0.26, a * 0.5], [q * 0.22, a * 0.92], [0, a * 0.95]], disc, { n: 8, ...RING });
    },
    // Wire wheel with a knock-off nut
    wire(m, q, a, n, { hub, edge }) {
        m.lathe(0, 0, [[q + 0.05, a * 0.92], [q - 0.1, a * 0.97], [q - 0.16, a * 0.3]], hub, { n, ...RING, bands: [edge, hub] });
        plate(m, n, q - 0.1, a * 0.28, S.gloom);
        ringOf(m, 14, 0, 0, (i) => m.rod([q * 0.16, 0, a * 0.8], [q * 0.94, 0, a * (i & 1 ? 0.8 : 0.42)], 0.045, C.chrome, { n: 3, ...RING }));
        m.lathe(0, 0, [[q * 0.2, a * 0.3], [q * 0.18, a * 1], [q * 0.1, a * 1.14]], hub, { n: 8, bottom: null });
    },
};
// Blocks of a cross-country tyre as they show from afar, slanted, half a step apart on both sides
const LUGS = M.make((o, s, t, w) => M.set(o, mod(s / (w / 13) + (t < 1 ? 0.5 : 0) + t * 0.1, 1) < 0.55 ? 'ink:4.8' : 'ink:2.6'), { kind: 'none', edge: 0.2, surface: 'rubber' });
/**
 * Wheel in its own frame: axis Z, outside +Z. r, w = radius and width of the tyre, lugs = blocks of a cross-country tyre around it (0 = road tyre), look = lorry steel cap
 * alloy wire; disc, hub, edge = paints of the rim; wall = colour of a ring on the tyre; twin = second tyre behind it; bare = burnt: the rim and what is left of the
 * wires in the tyre. 40 / 106 / 520
 */
export function roadWheel(m, r, w, { look = r > 3 ? 'lorry' : 'steel', lugs = r > 3 ? 13 : 0, rim = r > 3 ? 0.56 : 0.6, disc = S.hubCap, hub = r > 3 ? S.team : C.chrome, edge = disc, wall, twin = false, bare = false, nuts } = {}) {
    const a = w / 2, q = r * rim, back = twin ? -w * 1.5 : -a, isDeep = look === 'lorry', side = [S.tyreWall, wall ?? S.tyreWall];
    const plainRim = (n) => m.lathe(0, 0, [[q + 0.06, a * 0.95], [q * 0.8, a * (isDeep ? 0.45 : 0.75)], [q * 0.36, a * (isDeep ? 0.5 : 0.85)], [0, a * 1.02]], disc, { n, ...RING, bands: [edge, look === 'cap' ? hub : disc, hub] });
    m.oneSided(() => {
        m.core(() => { m.lathe(0, 0, [[r, -a * 0.8], [r, a * 0.85], [q, a], [0, a * 0.8]], S.tyreFloor, { n: 7, ...RING, bands: [S.tyreFloor, S.tyreWall, disc] }); plate(m, 7, r, -a * 0.8, S.tyreFloor, -1); });
        m.detail(() => {
            if (bare) { plainRim(12); m.lathe(0, 0, [[0, -a * 0.7], [q, -a * 0.8], [q * 0.94, a * 0.95]], C.matt, { n: 12, ...RING }); m.torus(0, 0, a * 0.5, q + 0.15, 0.13, S.cable, { n: 12, k: 3 }); return; }
            m.level(() => {
                m.lathe(0, 0, [[r, -a * 0.86], [r, a * 0.84], ...(wall ? [[r * 0.86, a]] : []), [q, a * 0.95]], S.tyreWall, { n: 12, ...RING, bands: [lugs ? LUGS : S.tread, ...(wall ? [S.tyreWall, wall] : [])] });
                plainRim(10);
            }, () => {
                // Blocks and gaps are columns of the skin: two high ones, two low ones. The wall of the tyre comes out from below them.
                if (lugs) { const cols = lugs * 4, row = (z, shift) => Array.from({ length: cols }, (_, c) => { const t = ((c + shift) * TAU) / cols, R = r * (z > 0.9 ? 0.93 : (c >> 1) & 1 ? 0.95 : 1); return [R * Math.cos(t), R * Math.sin(t), z * a]; }); m.skin([row(-0.84, 2), row(0.8, 0), row(0.97, 0)], S.tyreFloor, { crease: 30, mats: (i) => (i ? S.tyreWall : S.tyreFloor) }); }
                else m.lathe(0, 0, [[r, -a * 0.86], [r, a * 0.8], [r * 0.93, a * 0.97]], S.tread, { n: 24, ...RING, smooth: true, bands: [S.tread, S.tyreWall] });
                // As many facets as every second column has corners: no gap between the two
                m.lathe(0, 0, [[r * 0.936, a * 0.97], [r * (wall ? 0.86 : 0.8), a * 1.04], [q + 0.05, a * 0.93]], S.tyreWall, { n: lugs ? lugs * 2 : 24, ...RING, smooth: true, bands: side });
                RIMS[look](m, q, a, 16, { disc, hub, edge, nuts });
            });
            // Behind it a second tyre, or the drum of its brake
            if (twin) m.lathe(0, 0, [[r * 0.96, back], [r, back + w * 0.1], [r, back + w * 0.86], [r * 0.9, back + w], [r * 0.6, back + w]], S.tyreFloor, { n: 12, ...RING, bands: [S.tyreWall, lugs ? LUGS : S.tread, S.tyreWall, S.tyreFloor] });
            const brim = [r * (lugs ? 0.955 : 0.985), back + (twin ? 0 : a * 0.14)];
            m.level(() => m.lathe(0, 0, [[0, back * 0.7], [r * 0.985, brim[1]]], S.tyreWall, { n: 12, ...RING }), () => {
                m.lathe(0, 0, [[0, back * 0.6], [q * 0.9, back * 0.7]], S.iron, { n: 10, ...RING });
                m.lathe(0, 0, [[q * 0.86, back * 0.7], brim], S.tyreWall, { n: lugs ? lugs * 2 : 16, ...RING });
            });
        });
    });
    return m;
}
// Beam with the housing of its gears, the drums of the brakes and, if it steers, a track rod. 34 / 150
function beamAxle(m, x, z, y, r, steer) {
    m.level(() => { m.rod([x, -y, z], [x, y, z], r, S.iron, { n: 5, ...RING }); m.ball(x, 0, z, r * 2.6, S.iron, { n: 6, rows: 3 }); }, () => {
        m.push().move(x, 0, z).rotX(-TAU / 4);
        m.lathe(0, 0, [[r, -y], [r, -r * 4], [r * 2.7, -r * 1.4], [r * 2.7, r * 1.4], [r, r * 4], [r, y]], S.iron, { n: 9, ...RING, smooth: true });
        for (const list of [[[r, y - 1], [r * 4, y - 0.9], [r * 4, y]], [[r * 4, -y], [r * 4, 0.9 - y], [r, 1 - y]]]) m.lathe(0, 0, list, S.fitting, { n: 10, ...RING });
        m.pop();
        if (steer) m.rod([x - 1.6, -y + 0.6, z - 0.1], [x - 1.6, y - 0.6, z - 0.1], 0.13, S.bright, { n: 4, ...RING });
    });
}
// Leaves over an axle, l = half their length, on shackles that reach up to z + 2.6. 20 / 90
function leaves(m, x, y, z, l) {
    const arc = (u, k) => z + k * 0.26 + (u / l) ** 2 * 0.9, arch = (reach, k, t) => [-1, 0, 1].map((u) => [x + u * reach, arc(u * reach, k)]).concat([1, 0, -1].map((u) => [x + u * reach, arc(u * reach, k) + t]));
    m.level(() => m.extrude('y', [[x - l, z + 2.6], [x, z], [x + l, z + 2.6]], y - 0.35, y + 0.35, S.fitting), () => {
        for (const k of [0, 1]) m.extrude('y', arch(l * (0.6 + k * 0.4), k * 1.4, 0.26), y - 0.35, y + 0.35, k ? S.fitting : S.iron);
        for (const s of [-1, 1]) { m.box(x + s * l - 0.14, y - 0.45, z + 1.2, x + s * l + 0.14, y + 0.45, z + 2.6, S.fitting); m.box(x + s * 0.45 - 0.08, y - 0.45, z - 0.5, x + s * 0.45 + 0.08, y + 0.45, z + 0.9, S.bright); }
    });
}
/**
 * Axles with wheels on both sides, the front one first: x or { x, steer, twin }; y = middle of a tyre. Parts wheelL0…, wheelR0…, steered ones on steerL, steerR (the second steerL1 …),
 * animations wheelsL, wheelsR; what joins them is the part `axles`. beam: false = none but stubs (cars). spring = { y, l }: leaf springs that carry the body at y, their
 * shackles reach up to r + 3.1; { y, up }: coils of the height `up`. bare(id) = the tyre has burnt, sunk = how far all lies in the ground without them. The rest goes to roadWheel()
 */
export function axles(m, list, { y, r = 4.6, w = 2.56, beam = true, spring, sunk = 0, bare = () => false, ...look } = {}) {
    const home = m.now, rows = list.map((q) => (typeof q === 'number' ? { x: q } : q)), z = r - sunk;
    m.both((s) => {
        const side = s > 0 ? 'R' : 'L';
        let steered = 0;
        const names = rows.map(({ x, steer, ...own }, i) => {
            const name = `wheel${side}${i}`;
            let on = null;
            if (steer) { on = `steer${side}${steered++ || ''}`; m.part(on, { parent: null, pivot: [x, y - w / 2 - 0.4, r] }); }
            m.part(name, { parent: on, pivot: [x, y, r] });
            m.push().move(x, y, z).rotX(-TAU / 4).rotZ(hash(i, s, 4) * TAU);
            roadWheel(m, r, w, { ...look, ...own, bare: bare(`${side}${i}`) });
            m.pop();
            return name;
        });
        m.anim(`wheels${side}`, { kind: 'wheel', parts: names, radius: r });
    });
    m.part('axles', { parent: null });
    for (const { x, steer, twin } of rows) {
        const inner = y - w * (twin ? 1.4 : 0.3);
        m.detail(() => m.oneSided(() => {
            if (beam) beamAxle(m, x, z, inner, r * 0.09, steer);
            else m.rod([x, -inner, z], [x, inner, z], r * 0.07, S.iron, { n: 5, ...RING });
            if (spring?.l) m.both(() => leaves(m, x, spring.y, z + 0.5, spring.l));
            else if (spring) m.both(() => G.coilSpring(m, [x, spring.y, z - 0.1], [x, spring.y, z + spring.up], r * 0.17));
        }));
    }
    m.now = home;
    return m;
}
export { bore, clamp, cut };
