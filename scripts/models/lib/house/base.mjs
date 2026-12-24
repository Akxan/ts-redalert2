// Foundations of the kit for structures to the scale of life: measures, materials, frames on walls, bars and rings, breaches.
// 1 metre = 8 units, 1 unit = 12.5 cm.
import { M, facing } from '../kit.mjs';
import { TAU, add, clamp, cross, det, dot, length, lerp, norm, scale, seg, segCoarse, sub } from '../math.mjs';
import { hash, noise3 } from '../noise.mjs';

export const cm = (v) => v * 0.08, metre = (v) => v * 8;
// The sizes of REAL.md section 2 in units.
export const SIZE = {
    man: 15, eye: 13.6, muzzle: 11.6, kneeling: 7.6, storey: 24, hall: 28.8, slab: 2, wall: 2.4, thin: 1, door: [7.6, 16.8], double: [14.4, 16.8], gate: [36.8, 41.6], window: [9.6, 11.2], sill: 7.2, glass: 0.96,
    frame: 0.48, bar: 0.24, rail: 8.4, parapet: 8, rise: 1.36, run: 2.24, rung: 2.4, tile: 2.4, gutter: 1.2, downpipe: 0.8, clip: 12, bag: [4.8, 2.4, 1.2], drum: [2.32, 7.04], crate: [9.6, 6.4, 6.4], bolt: 0.24,
};

// ---------------------------------------------------------------- small helpers
const kept = new Map();
export const once = (key, make) => { let v = kept.get(key); if (!v) kept.set(key, (v = make())); return v; };
// The same for something that is made out of a material.
const derived = new WeakMap();
export const onceOf = (mat, key, make) => { let own = derived.get(mat); if (!own) derived.set(mat, (own = new Map())); if (!own.has(key)) own.set(key, make()); return own.get(key); };
// Repeatable dice for a model: const d = dice(m, 'yard'); d() = 0..1, d(3, 8) = from 3 to 8, d.pick(list), d.chance(0.3)
export function dice(m, name = '') {
    const seed = (m.seed ^ [...String(name)].reduce((h, c) => (Math.imul(h, 33) + c.charCodeAt(0)) | 0, 5381)) | 0;
    let i = 0;
    const d = (a = 0, b = 1) => a + (b - a) * hash(++i, 77, seed);
    d.pick = (list) => list[Math.floor(d() * list.length) % list.length];
    d.chance = (p) => d() < p;
    return d;
}
// Counters and lists that belong to one model.
const books = new WeakMap();
export const bookOf = (m) => { if (!books.has(m)) books.set(m, { doors: 0, gates: 0, ports: {}, entries: [], breaches: [], scorched: [], garrisoned: false, halls: [], yards: [], attics: [] }); return books.get(m); };

// What is inside of a structure: seen from near only, and by everybody where a damaged one is torn open.
export const inner = (m, fn) => (m.damaged ? m.detail(fn) : m.fine(fn));
// What stands for it as long as the inside is not drawn.
export const plain = (m, fn) => m.with('until', Math.min(m.until, m.damaged ? 0 : 1), fn);

// ---------------------------------------------------------------- materials: name(colour) = 'ramp:tone'
const kind = (name, of, surface, extra) => (c, more) => once(`${name} ${c} ${more ? JSON.stringify(more) : ''}`, () => M.paint(c, { kind: of, surface, grain: 0.07, ...extra, ...more }));
export const plaster = kind('plaster', 'masonry', 'plaster', { edge: 0.6 }), concrete = kind('concrete', 'masonry', 'concrete', { edge: 0.8 }), brick = kind('brick', 'masonry', 'brick', { edge: 0.6 }), stone = kind('stone', 'masonry', 'stone', { edge: 0.8 });
export const tile = kind('tile', 'masonry', 'tile', { edge: 0.6 }), felt = kind('felt', 'masonry', 'felt', { edge: 0.6 }), gravel = kind('gravel', 'masonry', 'gravel', { edge: 0.4 }), earth = kind('earth', 'none', 'gravel', { edge: 0.2 });
export const wood = kind('wood', 'wood', 'none', { edge: 0.8 }), planks = kind('planks', 'wood', 'planks', { edge: 0.8 }), plate = kind('plate', 'metal', 'plate'), cast = kind('cast', 'metal', 'cast'), tread = kind('tread', 'metal', 'tread');
export const cloth = kind('cloth', 'none', 'cloth', { edge: 0.3 }), canvas = kind('canvas', 'none', 'canvas', { edge: 0.4 }), rubber = kind('rubber', 'none', 'rubber', { edge: 0.4 }), ceramic = kind('ceramic', 'masonry', 'none', { edge: 0.7 });
// The same material a little lighter or darker.
export const toned = (mat, d) => onceOf(mat, `tone ${d}`, () => ({ ...mat, shade: (o, ...at) => { mat.shade(o, ...at); if (o.index < 0) o.tone += d; } }));
// Corrugated sheet, ribs up the wall or down the roof; dir 1 = ribs along the face.
export const sheet = (c = 'steel:4.8', dir = 0, pitch = 1.6) => once(`sheet ${c} ${dir} ${pitch}`, () => M.ribbed(c, { dir, pitch, depth: 0.26, sheet: 24 }));
export const louvre = (c = 'steel:4', pitch = 0.8) => once(`louvre ${c} ${pitch}`, () => M.louvre(c, { pitch, kind: 'metal' }));
export const slats = (c = 'teal:3.4', pitch = 0.8) => once(`slats ${c} ${pitch}`, () => M.louvre(c, { pitch, frame: 0.6, kind: 'wood' }));
// Bars with real gaps, both sides are drawn: gratings, guards, fences.
export const mesh = (c = 'steel:4.6', pitch = 1, py = pitch) => once(`mesh ${c} ${pitch} ${py}`, () => M.mesh(c, { pitch, py, kind: 'metal' }));
// Wire of a fence: diamonds one looks through.
export const chain = (c = 'steel:4.8', pitch = 1.8) => once(`chain ${c} ${pitch}`, () => M.make((o, s, t) => { if (M.mod(s + t, pitch) < o.px || M.mod(s - t, pitch) < o.px) M.set(o, c); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', casts: false }));
// Bars drawn on a sheet with holes, for things that are thinner than a pixel below the fine level: across every `up` units, upright every `side` units (0 = none).
export const barred = (c = 'steel:5.4', up = 2.4, side = 0) => once(`barred ${c} ${up} ${side}`, () => M.make((o, s, t) => { if ((up && M.mod(t, up) < o.px) || (side && M.mod(s + side / 2, side) < o.px)) M.set(o, c); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', casts: false }));
// A whole railing on one sheet in the colour of `mat`: handrail, middle rail, foot board, a post every `every` units, or bars.
export const rails = (mat, every = 12, bars = 0, foot = true) => onceOf(mat, `rails ${every} ${bars} ${foot}`, () => M.make((o, s, t, w, h, ...at) => {
    const n = Math.max(1, Math.ceil(w / every - 0.01)), p = w / n, q = Math.abs(s - Math.round(s / p) * p), b = bars && w / Math.max(2, Math.round(w / bars)), i = Math.floor(t / o.px), top = Math.round(h / o.px);
    if (i >= top - 2 || q < 0.26 || (bars ? i === Math.round(0.8 / o.px) || (i > 3 && Math.abs(s - Math.round(s / b) * b) < o.px * 0.5) : i === Math.round((h * 0.52) / o.px) || (foot && t < 1.1))) mat.shade(o, s, t, w, h, ...at); else o.index = 0;
}, { cut: true, edge: 0, casts: false, kind: mat.kind, surface: 'none' }));
// The same material with a row of bolts, for the rim of a flange: `pitch` apart.
export const bolted = (mat, pitch = 1.5) => onceOf(mat, `bolted ${pitch}`, () => ({ ...mat, shade: (o, s, t, w, ...at) => { mat.shade(o, s, t, w, ...at); const n = Math.max(3, Math.round(w / pitch)), q = Math.abs((s / w) * n - Math.floor((s / w) * n) - 0.5) * (w / n); if (q < 0.24 && t > 0.18 && t < 0.72) o.tone += t > 0.48 ? 1.1 : 0.5; else if (q < 0.5 && t < 0.72) o.tone -= 0.9; } }));
export const lamp = (name = 'warm') => once(`lamp ${name}`, () => M.light(name));
export const TEAM = plate('team:4.4'), TEAMDARK = plate('team:3'), TEAMCLOTH = canvas('team:4.2');
export const MAT = {
    white: plaster('white:5.6'), cream: plaster('cream:5.2'), trim: wood('white:6'), oak: planks('wood:3.8'), pine: planks('timber:4.4'), darkwood: planks('wood:2.4'),
    foot: concrete('stone:3.8'), slab: concrete('stone:4.6'), light: concrete('stone:5.6'), deep: concrete('stone:3'), kerb: stone('stone:5.2'),
    felt: felt('asphalt:4.4'), gravel: gravel('stone:4.4'), tiles: tile('terracotta:4.2'), slate: tile('cloth:3'),
    steel: plate('steel:4.6'), steelDark: plate('gun:4'), zinc: plate('steel:5.4', { gloss: 0.35 }), iron: cast('gun:2.8'), black: plate('ink:4', { kind: 'metal' }), galvanised: plate('steel:5.8'), rust: cast('brick:3'),
    grating: mesh('steel:3.8', 0.8, 1.6), wire: chain('steel:5'), rubber: rubber('ink:4'), copper: plate('copper:4.4'), brass: plate('gold:4.4'), chrome: plate('steel:6.2', { gloss: 0.6 }),
    dark: M.dark('ink:3'), void: M.dark('ink:1'), board: planks('wood:4.6'), parquet: planks('timber:3.4'), lino: ceramic('stone:3.6'), plasterIn: plaster('cream:4.6'), ceramic: ceramic('white:6.4'), earth: earth('soot:4.4'),
};

// ---------------------------------------------------------------- glass
// Below the fine level: the sky in the pane with a slanted streak, dark with rests of glass where it is broken.
export const PANE = M.make((o, s, t, w, h, X, Y, Z, seed) => M.pane(o, 'glass:2.7', s, t, w, h, M.H(seed, 3, 1)), { edge: 0, surface: 'glass' });
export const LIT = lamp('window'), WARM = lamp('warm');
// From near one looks through it. A window mirrors a piece of the sky: kind 0 = a breath of it in a corner, 1 and 2 = one soft strip, 3 = a whole corner.
// Soft means fewer and fewer texels towards the rim, share = how many there are at most.
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const clear = (kind = 1, share = 0.5) => once(`clear ${kind} ${share}`, () => M.make((o, s, t, w, h) => {
    const strip = (at, half) => 1 - Math.abs(t - h * at - (s - w / 2) * 1.15) / half, corner = (from) => (s / w + t / h - from) * 1.3;
    const v = Math.min(1, [corner(1.62), strip(0.64, 1.5) * 1.5, strip(0.3, 1.1) * 1.5, corner(1.2)][kind]) * share, i = Math.floor(s / o.px) & 3, j = Math.floor(t / o.px) & 3;
    if (v > (ORDER[j * 4 + i] + 0.5) / 16) M.set(o, 'glass:6', 0.95); else o.index = 0;
}, { cut: true, edge: 0, surface: 'glass' }));
export const CLEAR = clear();
// Glass one never sees through: factory windows, stairs, bathrooms.
export const FROST = M.make((o, s, t, w, h) => M.set(o, 'glass:4.4', 0.86 + (t / h) * 0.3), { edge: 0, surface: 'glass' });

// ---------------------------------------------------------------- frames of reference
export const LETTER = { '+x': 'E', '-x': 'W', '+y': 'S', '-y': 'N' }, SIDE = { E: '+x', W: '-x', S: '+y', N: '-y', '+x': '+x', '-x': '-x', '+y': '+y', '-y': '-y' };
export const SIDES = ['+y', '+x', '-y', '-x'];
export const sideOf = (side) => { if (!SIDE[side]) throw new Error(`a wall faces S (+y), E (+x), N (-y) or W (-x), not "${side}"`); return SIDE[side]; };
export const edgeOf = (side, [x0, y0, x1, y1]) => ({ '+x': x1, '-x': x0, '+y': y1, '-y': y0 })[sideOf(side)];
export const spanOf = (side, [x0, y0, x1, y1]) => (sideOf(side)[1] === 'x' ? [y0, y1] : [x0, x1]);
// Frame on a wall that faces `side` and lies at the coordinate `at`: x runs along it from `a` towards larger coordinates, y points out, z up from `z`.
// In the frames of E and N walls a viewer sees x running to the left (sign() takes care of that).
export const on = (m, side, at, a, z, fn) => { const s = sideOf(side); return facing(m, s, ...(s[1] === 'y' ? [a, at] : [at, a]), z, fn); };
// Frame on the wall of a rectangle.
export const onWall = (m, side, rect, a, z, fn) => on(m, side, edgeOf(side, rect), a, z, fn);
// Something that stands at (x, y, z), turned by quarter turns (1 = 90 degrees) or parts of them.
export const stand = (m, x, y, z, turn, fn) => { m.push().move(x, y, z); if (turn) m.rotZ(turn * TAU / 4); fn(m); return m.pop(); };
export const mirrored = (m) => det(m.frame) < 0;
// How high a place of the frame that is set now lies above the ground there: 0 of the model, or the yard that was drawn before.
export const above = (m, p) => { const [x, y, z] = m.at3(p); return z - bookOf(m).yards.reduce((h, [x0, y0, x1, y1, q]) => (x > x0 && x < x1 && y > y0 && y < y1 ? Math.max(h, q) : h), 0); };
// Place in the frame that is set now for a place in the model.
export const localOf = (m, p) => { const f = m.frame, d = [p[0] - f[3], p[1] - f[7], p[2] - f[11]]; return [0, 1, 2].map((c) => f[c] * d[0] + f[c + 4] * d[1] + f[c + 8] * d[2]); };

// ---------------------------------------------------------------- bars, rings, plates
// Round bar, 4 facets from afar and 5 from near: handrails, stays, rods.
export const bar = (m, a, b, r, mat, opt) => m.level(() => m.rod(a, b, r, mat, { n: 4, ...opt }), () => m.rod(a, b, r, mat, { n: 5, ...opt }));
// Bent round bar or pipe with few facets.
export const tube = (m, points, r, mat, opt) => m.level(() => m.pipe(points, r, mat, { n: r > 0.5 ? 6 : 4, ...opt }), () => m.pipe(points, r, mat, { n: Math.max(6, seg(r)), ...opt }));
// Upright cylinder with the facets that suit its radius.
export const post = (m, x, y, z0, z1, r, mat, opt) => m.round(r, (n) => m.cyl(x, y, z0, z1, r, opt?.r1 ?? r, mat, { ...opt, n }));
// Frame of four mitred bars in the plane of a wall: opening x0 z0 x1 z1, `wide` inwards, from y0 (back) to y1 (front). sides: 'lrtb'
export function frame(m, x0, z0, x1, z1, wide, y0, y1, mat, sides = 'lrtb', back = false) {
    const l = sides.includes('l') ? wide : 0, r = sides.includes('r') ? wide : 0, t = sides.includes('t') ? wide : 0, b = sides.includes('b') ? wide : 0;
    const A = [x0, z0], B = [x1, z0], C = [x1, z1], D = [x0, z1], a = [x0 + l, z0 + b], q = [x1 - r, z0 + b], c = [x1 - r, z1 - t], d = [x0 + l, z1 - t];
    const face = (P, Q, R, U) => { m.poly([P, Q, R, U].map(([x, z]) => [x, y1, z]), [0, 1, 0], mat); if (back) m.fine(() => m.poly([P, Q, R, U].map(([x, z]) => [x, y0, z]), [0, -1, 0], mat)); };
    const rim = (P, Q, n) => m.poly([[P[0], y0, P[1]], [Q[0], y0, Q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]]], n, mat);
    if (b) { face(A, B, q, a); rim(a, q, [0, 0, 1]); }
    if (t) { face(D, C, c, d); rim(d, c, [0, 0, -1]); }
    if (l) { face(A, a, d, D); rim(a, d, [1, 0, 0]); }
    if (r) { face(B, q, c, C); rim(q, c, [-1, 0, 0]); }
    return m;
}
// Slab with a ring profile around a rectangle: copings, ledges, kerbs, plinths. out = how far it sticks out of the rectangle, back = how far it
// reaches inwards; drop = slope of its top towards the outside.
export function ring(m, [x0, y0, x1, y1], z, h, out, back, mat, { drop = 0, top = mat, inside = true, gaps = [] } = {}) {
    const at = (o, q) => [[x0 - o, y0 - o, q], [x1 + o, y0 - o, q], [x1 + o, y1 + o, q], [x0 - o, y1 + o, q]], N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const rows = [at(-back, z), at(out, z), at(out, z + h - drop), at(-back, z + h)], lean = [[0, -1], [1, 0], [drop / (out + back || 1), 1], [-1, 0]], skip = new Set(gaps.map((s) => ['-y', '+x', '+y', '-x'].indexOf(sideOf(s))));
    for (let i = 0; i < 4; i++) for (let k = 0; k < (inside ? 4 : 3); k++) {
        if (skip.has(i)) continue;
        const a = rows[k], b = rows[(k + 1) % 4];
        m.poly([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], [N[i][0] * lean[k][0], N[i][1] * lean[k][0], lean[k][1]], k === 2 ? top : mat);
    }
    return m;
}
// Convex pieces [[s, t], ...] of one plane as a single face. Corners that lie on the side of a neighbour are put into it too, so that no gap opens
// between the pieces. P(s, t) = place, n = normal, s0 t0 W H = the whole rectangle, for patterns that run on.
export function patch(m, pieces, P, n, mat, [s0, t0, W, H]) {
    const key = ([s, t]) => `${Math.round(s * 256)} ${Math.round(t * 256)}`, corners = new Map(), pts = [], uv = [], tris = [];
    for (const piece of pieces) for (const p of piece) corners.set(key(p), p);
    const all = [...corners.values()], put = (p) => { pts.push(P(...p)); uv.push([p[0] - s0, p[1] - t0]); return pts.length - 1; }, index = new Map(), of = (p) => { const k = key(p); if (!index.has(k)) index.set(k, put(p)); return index.get(k); };
    for (const piece of pieces) {
        const loop = [], starts = [];
        piece.forEach((a, i) => {
            const b = piece[(i + 1) % piece.length], d = [b[0] - a[0], b[1] - a[1]], l2 = d[0] * d[0] + d[1] * d[1];
            if (l2 < 1e-8) return;
            starts.push(loop.length); loop.push(a);
            loop.push(...all.map((p) => [((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2, p]).filter(([k, p]) => k > 1e-4 && k < 1 - 1e-4 && Math.abs((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) < 1e-3 * Math.sqrt(l2)).sort((x, y) => x[0] - y[0]).map(([, p]) => p));
        });
        if (loop.length < 3) continue;
        // A fan from a corner whose two sides are whole; where there is none, from the middle.
        const c = loop.map(of), n = c.length, whole = (k) => ((starts[(k + 1) % starts.length] - starts[k] + n) % n || n) === 1, k = starts.findIndex((_, i) => whole(i) && whole((i + starts.length - 1) % starts.length));
        if (k >= 0) for (let i = 1; i + 1 < n; i++) tris.push([c[starts[k]], c[(starts[k] + i) % n], c[(starts[k] + i + 1) % n]]);
        else { const mid = put([piece.reduce((q, p) => q + p[0], 0) / piece.length, piece.reduce((q, p) => q + p[1], 0) / piece.length]); c.forEach((v, i) => tris.push([mid, v, c[(i + 1) % c.length]])); }
    }
    return tris.length ? m.face({ pts, nrm: pts.map(() => norm(n)), uv, tris, mat, size: [W, H] }) : m;
}
// The rectangle s0 t0 s1 t1 of a plane without its openings [{ s0, t0, s1, t1, rag }]. P(s, t) = place, n = normal.
// rag = torn outline of a breach, see breachIn(): [[s, t, S, T], ...] with the point S T on the edge of its rectangle. within = convex outline
// [[s, t], ...] that the sheet has inside of the rectangle.
export function sheetOf(m, [s0, t0, s1, t1], openings, P, n, mat, within) {
    const list = openings.map((o) => ({ ...o, s0: Math.max(s0, o.s0), t0: Math.max(t0, o.t0), s1: Math.min(s1, o.s1), t1: Math.min(t1, o.t1) })).filter((o) => o.s1 - o.s0 > 1e-6 && o.t1 - o.t0 > 1e-6), pieces = [];
    const lines = [...new Set([t0, t1, ...list.flatMap((o) => [o.t0, o.t1])])].sort((a, b) => a - b);
    let runs = new Map();
    const close = (next, t) => { for (const [key, [a, b, from]] of runs) if (!next.has(key)) pieces.push([[a, from], [b, from], [b, t], [a, t]]); };
    for (let i = 0; i + 1 < lines.length; i++) {
        const mid = (lines[i] + lines[i + 1]) / 2, next = new Map();
        let at = s0;
        for (const o of list.filter((q) => q.t0 < mid && q.t1 > mid).sort((a, b) => a.s0 - b.s0)) { if (o.s0 > at + 1e-6) next.set(`${at} ${o.s0}`, [at, o.s0, lines[i]]); at = Math.max(at, o.s1); }
        if (at < s1 - 1e-6) next.set(`${at} ${s1}`, [at, s1, lines[i]]);
        close(next, lines[i]);
        for (const [key] of next) if (runs.has(key)) next.set(key, runs.get(key));
        runs = next;
    }
    close(new Map(), t1);
    for (const { rag } of list) rag?.forEach(([s, t, S, T], i) => {
        const [u, v, U, V] = rag[(i + 1) % rag.length], c = [[S, T], [U, V], [u, v], [s, t]].filter((p, k, all) => { const q = all[(k + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
        if (c.length > 2 && Math.abs(c.reduce((sum, p, k) => { const q = c[(k + 1) % c.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) > 0.02) pieces.push(c);
    });
    return patch(m, within ? pieces.map((p) => cutTo(p, within)).filter((p) => p.length > 2) : pieces, P, n, mat, [s0, t0, s1 - s0, t1 - t0]);
}
// Signed distance (times the length of the side) of a point from every side of a convex outline, positive inside.
const insides = (outline) => { const turn = Math.sign(outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)); return outline.map((a, i) => { const b = outline[(i + 1) % outline.length]; return ([s, t]) => turn * ((b[0] - a[0]) * (t - a[1]) - (b[1] - a[1]) * (s - a[0])); }); };
const between = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
// What of a convex piece lies inside of a convex outline.
const cutTo = (piece, outline) => insides(outline).reduce((all, side) => all.flatMap((p, i) => { const q = all[(i + 1) % all.length], a = side(p), b = side(q); return [...(a >= -1e-9 ? [p] : []), ...(Math.min(a, b) < -1e-9 && Math.max(a, b) > 1e-9 ? [between(p, q, a / (a - b))] : [])]; }), piece);
// Torn outline that ends where a convex outline ends.
export const ragWithin = (r, outline) => ({ ...r, rag: r.rag.flatMap((p, i) => {
    const q = r.rag[(i + 1) % r.rag.length]; let from = 0, to = 1;
    for (const side of insides(outline)) { const a = side(p), b = side(q); if (a < 0 && b < 0) return []; if (a < 0) from = Math.max(from, a / (a - b)); else if (b < 0) to = Math.min(to, a / (a - b)); }
    if (from >= to) return [];
    return [from ? [...between(p, q, from), 0, 0, true] : p, ...(to < 1 ? [[...between(p, q, to), 0, 0, true]] : [])];
}) });

// ---------------------------------------------------------------- breaches
// The damaged state is torn open around (x, y, z): every wall, floor and roof of the kit that is drawn AFTER this call has a ragged hole there,
// with the thickness of the wall, loose bricks and reinforcement at its rim. Call it first in the source of a structure, in every state (what is
// whole only gets the point `fire`, whose flames the game lights in the damaged state): H.breach(m, 112, 40, 38, 15);
export function breach(m, x, y, z, r, { soot = 1.5, fire = true } = {}) {
    if (fire && (m.points.fire?.at.length ?? 0) < 3) m.point('fire', x, y, z - r * 0.4);
    if (!m.damaged) return m;
    const [X, Y, Z] = m.at3([x, y, z]); bookOf(m).breaches.push([X, Y, Z, r]); if (soot) bookOf(m).scorched.push([X, Y, Z, r, soot]); return m;
}
// Soot around a place without a hole.
export function scorch(m, x, y, z, r, reach = 1) { bookOf(m).scorched.push([...m.at3([x, y, z]), r, reach]); return m; }
// Torn openings in the plane P(s, t) inside its rectangle, as openings for sheetOf(). keep = rectangles that must stay whole (doors).
export function breachIn(m, [s0, t0, s1, t1], P, { keep = [], n = 14 } = {}) {
    if (!m.damaged) return [];
    const O = m.at3(P(0, 0)), S = sub(m.at3(P(1, 0)), O), T = sub(m.at3(P(0, 1)), O), N = norm(cross(S, T)), out = [];
    for (const [x, y, z, r] of bookOf(m).breaches) {
        const d = sub([x, y, z], O), off = dot(d, N), q = r * r - off * off;
        if (q < 4) continue;
        const cs = dot(d, S) / dot(S, S), ct = dot(d, T) / dot(T, T), R = Math.sqrt(q), box = { s0: Math.max(s0, cs - R), t0: Math.max(t0, ct - R), s1: Math.min(s1, cs + R), t1: Math.min(t1, ct + R) };
        for (const k of keep) {
            if (k.s1 <= box.s0 || k.s0 >= box.s1 || k.t1 <= box.t0 || k.t0 >= box.t1) continue;
            const cuts = [['s0', k.s1], ['s1', k.s0], ['t0', k.t1], ['t1', k.t0]].map(([key, v]) => { const b = { ...box, [key]: v }; return [b, Math.max(0, b.s1 - b.s0) * Math.max(0, b.t1 - b.t0)]; });
            Object.assign(box, cuts.reduce((a, b) => (b[1] > a[1] ? b : a))[0]);
        }
        if (box.s1 - box.s0 < 1.5 || box.t1 - box.t0 < 1.5) continue;
        // Seen from its middle the hole is a star; what lies on the edge of the wall stays open there.
        const ms = clamp(cs, box.s0, box.s1), mt = clamp(ct, box.t0, box.t1), seed = Math.round(x * 3 + y * 5 + z * 7), corners = [[box.s0, box.t0], [box.s1, box.t0], [box.s1, box.t1], [box.s0, box.t1]].map(([s, t]) => Math.atan2(t - mt, s - ms));
        const angles = [...Array.from({ length: n }, (_, i) => ((i + 0.2 + 0.6 * hash(i, seed, 1)) / n) * TAU - Math.PI), ...corners].sort((a, b) => a - b), rag = [];
        angles.forEach((a, i) => {
            const c = Math.cos(a), k = Math.sin(a), ks = c > 1e-9 ? (box.s1 - ms) / c : c < -1e-9 ? (box.s0 - ms) / c : 1e9, kt = k > 1e-9 ? (box.t1 - mt) / k : k < -1e-9 ? (box.t0 - mt) / k : 1e9, far = Math.max(0, Math.min(ks, kt)), Q = [ms + c * far, mt + k * far];
            const edge = (Math.abs(Q[0] - s0) < 1e-6 && cs - R < s0 + 1e-6) || (Math.abs(Q[0] - s1) < 1e-6 && cs + R > s1 - 1e-6) || (Math.abs(Q[1] - t0) < 1e-6 && ct - R < t0 + 1e-6) || (Math.abs(Q[1] - t1) < 1e-6 && ct + R > t1 - 1e-6);
            const kept = keep.some((b) => Q[0] > b.s0 - 1e-6 && Q[0] < b.s1 + 1e-6 && Q[1] > b.t0 - 1e-6 && Q[1] < b.t1 + 1e-6);
            const free = Math.min(far, R * (0.74 + 0.26 * hash(i, seed, 2))), f = edge && !kept ? far : Math.min(free, far - 0.4);
            rag.push([ms + c * Math.max(0, f), mt + k * Math.max(0, f), ...Q, edge && !kept]);
        });
        out.push({ ...box, rag, seed, R });
    }
    return out;
}
// Is this place of the model torn away?
export const isTorn = (m, x, y, z, more = 0) => { if (!m.damaged) return false; const p = m.at3([x, y, z]); return bookOf(m).breaches.some(([X, Y, Z, r]) => Math.hypot(p[0] - X, p[1] - Y, p[2] - Z) < r + more); };
// Does a breach reach into the box between the corners of rect and the heights z0 and z1 of the frame that is set now? What is farther away stays unseen in the damaged state.
export const nearBreach = (m, [x0, y0, x1, y1], z0, z1) => m.damaged && bookOf(m).breaches.some(([x, y, z, r]) => { const [X, Y, Z] = localOf(m, [x, y, z]); return Math.hypot(X - clamp(X, x0, x1), Y - clamp(Y, y0, y1), Z - clamp(Z, z0, z1)) < r; });
// The broken edge between the two faces of a torn wall or floor: P(s, t, k), k = 0 front, 1 back. core = what the wall is made of inside.
export function tornEdge(m, { rag, seed }, P, core, { loose = core, size = [1.92, 0.9, 0.56], rebar = 0, share = 0.6 } = {}) {
    const c = rag.reduce((sum, p) => [sum[0] + p[0] / rag.length, sum[1] + p[1] / rag.length], [0, 0]);
    rag.forEach(([s, t, , , e], i) => {
        const [u, v, , , f] = rag[(i + 1) % rag.length], l = Math.hypot(u - s, v - t);
        if ((e && f) || l < 0.1) return;
        const a = P(s, t, 0), b = P(u, v, 0), n = sub(P(...c, 0), lerp(a, b, 0.5));
        m.poly([a, b, P(u, v, 1), P(s, t, 1)], n, core);
        // Bricks that still hang on, half of them out of the edge.
        const many = Math.floor(l / size[0]);
        for (let k = 0; k < many; k++) {
            if (hash(k + i * 9, seed, 5) > share) continue;
            const q = (k + 0.5) / many, w = hash(k, i, seed), S = s + (u - s) * q, T = t + (v - t) * q, out = 0.1 + w * 0.45, d = Math.hypot(c[0] - S, c[1] - T) || 1, x = S + ((c[0] - S) / d) * out, y = T + ((c[1] - T) / d) * out;
            const lo = P(x - size[0] / 2, y - size[2] / 2, w * 0.4), hi = P(x + size[0] / 2, y + size[2] / 2, w * 0.4 + 0.5);
            m.box(...lo, ...hi, loose);
        }
        for (let k = 0; k < Math.floor((l * rebar) / 2); k++) {
            const q = (k + 0.5) / Math.max(1, Math.floor((l * rebar) / 2)), S = s + (u - s) * q, T = t + (v - t) * q, d = Math.hypot(c[0] - S, c[1] - T) || 1, L = 1.6 + hash(k, i, seed + 3) * 2.6, z = 0.35 + 0.3 * (k & 1), A = P(S, T, z), B = P(S + ((c[0] - S) / d) * L * 0.6, T + ((c[1] - T) / d) * L * 0.6, z), C = P(S + ((c[0] - S) / d) * L, T + ((c[1] - T) / d) * L, z + 0.15);
            m.pipe([A, B, [C[0], C[1], C[2] - L * 0.35]], 0.1, MAT.rust, { n: 3 });
        }
    });
    return m;
}
export { M, TAU, add, clamp, cross, dot, hash, length, lerp, noise3, norm, scale, seg, segCoarse, sub };
