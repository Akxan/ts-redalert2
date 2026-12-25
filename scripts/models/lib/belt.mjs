// Running gear with belts, link by link. Used through G.track and G.chain of gear.mjs. Sizes in units, 1 m = 8.
//
// The way of a belt is made of lines and arcs. Links that one movement carries into the place of the next one share a part, so that
// a belt of 90 single links needs about 25 parts. Straight pieces glide, pieces around a wheel turn with it.
import * as M from './materials.mjs';
import { S } from './kit.mjs';
import { TAU, UNIT, add, clamp, lerp, norm, scale, seg } from './math.mjs';

const { mod } = M, RIGHT = Math.PI / 2;
const RING = { open: true, bottom: null };
const sideOf = (s) => (s > 0 ? 'R' : 'L');
// A link, measured from its pins: its inner side, the face of its plate, the top of its grousers, half the gap to the next one.
export const IN = 0.2, PLATE = 0.14, OUT = 0.36, GAP = 0.1;

// ---------------------------------------------------------------- surfaces
const known = new Map();
/** 'cream:4' as a plain painted casting, one and the same material for the same colour. Materials pass through. */
export const paintOf = (c, surface = 'cast') => { if (typeof c !== 'string') return c; const key = `${c}|${surface}`; if (!known.has(key)) known.set(key, M.paint(c, { surface })); return known.get(key); };
/** The same colour `by` tones lighter. */
export const lighter = (c, by) => { if (typeof c !== 'string') return c; const [ramp, tone] = c.split(':'); return `${ramp}:${(Number(tone ?? 5) + by).toFixed(2)}`; };
Object.assign(S, {
    link: M.paint('gun:3.7', { surface: 'cast', edge: 0.6 }),
    linkEnd: M.paint('gun:4.6', { surface: 'cast', edge: 0.6 }),
    linkIn: M.paint('steel:3.6', { surface: 'cast', edge: 0.4 }),
    grouser: M.paint('steel:4.7', { surface: 'cast', edge: 0.9 }),
    horn: M.paint('steel:4', { surface: 'cast', edge: 0.8 }),
    pin: M.paint('steel:5.8', { surface: 'none' }),
    hole: M.make((o, s, t, w, h) => { const q = Math.hypot(s - w / 2, t - h / 2) / (w / 2); M.set(o, q < 0.76 ? 'ink:1.8' : 'steel:5.2'); }, { edge: 0, surface: 'none' }),
    // The fingers of two links that grip into each other, seen in the gap between them.
    knuckle: M.make((o, s) => M.set(o, mod(s, 1.2) < 0.62 ? 'gun:3' : 'ink:1.6'), { edge: 0, kind: 'metal', surface: 'none' }),
    // A whole link: the dark gap at both ends, the ridge of the grouser in its middle.
    linkFace: M.make((o, s, t, w, h) => { const q = t / h; M.set(o, q < 0.09 || q > 0.91 ? 'ink:1.8' : q > 0.36 && q < 0.7 ? 'steel:4.7' : 'gun:3.6'); }, { edge: 0, kind: 'metal', surface: 'cast' }),
    // Its inner side, on which the wheels run: the gaps are dark.
    linkInner: M.make((o, s, t, w, h) => { const q = t / h; M.set(o, q < 0.08 || q > 0.92 ? 'ink:2' : 'steel:3.6'); }, { edge: 0.2, kind: 'metal', surface: 'cast' }),
    // Whole belts from afar: a link every 1.2 units.
    belt: M.make((o, s, t, w, h) => { const u = mod(s, 1.2); M.set(o, u < 0.26 ? 'ink:3' : u > 0.5 && u < 0.86 ? 'steel:3.8' : 'gun:3.4'); }, { edge: 0.4, kind: 'metal', surface: 'none' }),
    beltIn: M.make((o, s, t, w, h) => { const u = mod(s, 1.2); M.set(o, u < 0.26 ? 'ink:2' : 'steel:3.2'); }, { edge: 0, kind: 'metal', surface: 'none' }),
    tyreWall: M.make((o, s, t, w, h) => { const q = t / h; M.set(o, q > 0.12 && q < 0.3 ? 'ink:7' : q > 0.52 && q < 0.66 ? 'ink:4.4' : 'ink:5.8'); }, { edge: 0.4, surface: 'rubber', kind: 'none' }),
    tyreLug: M.paint('ink:6.4', { edge: 0.6, surface: 'rubber', kind: 'none' }),
    tyreFloor: M.paint('ink:4.4', { edge: 0.2, surface: 'rubber', kind: 'none' }),
    solidTyre: M.paint('ink:5.6', { edge: 0.5, surface: 'rubber', kind: 'none' }),
    roller: M.paint('gun:4.2', { edge: 0.6, surface: 'cast' }),
    drive: M.paint('steel:3.4', { edge: 0.8, surface: 'cast' }),
});
// Wheel painted along its cone, for weak devices: t runs from the rim to the middle.
const cones = new Map();
const cone = (disc) => {
    const c = typeof disc === 'string' ? disc : 'cream:4';
    if (!cones.has(c)) cones.set(c, M.make((o, s, t, w, h) => { const q = 1 - t / h; M.set(o, q > 0.86 ? 'ink:5' : q > 0.74 ? lighter(c, 1) : q > 0.3 ? lighter(c, -0.7) : c); }, { edge: 0.2 }));
    return cones.get(c);
};

// ---------------------------------------------------------------- the way
// Around circles { x, z, r, sag } in the order in which the belt meets them while the vehicle drives forward: back along the
// ground, up at the rear, forward on top, down in front. sag = how far it hangs down on its way to the next circle.
export function beltWay(circles) {
    const n = circles.length, legs = circles.map((A, i) => {
        const B = circles[(i + 1) % n], dx = B.x - A.x, dz = B.z - A.z, D = Math.hypot(dx, dz);
        if (!A.sag) {
            const s = (A.r - B.r) / D, c = Math.sqrt(Math.max(0, 1 - s * s)), turn = Math.atan2((dz * s + dx * c) / D, (dx * s - dz * c) / D);
            return { off: turn, on: turn };
        }
        const R = (D * D) / (8 * A.sag), a = A.r + R, b = B.r + R, u = (a * a - b * b + D * D) / (2 * D), h = Math.sqrt(Math.max(0, a * a - u * u)), x = A.x + (dx * u - dz * h) / D, z = A.z + (dz * u + dx * h) / D;
        return { off: Math.atan2(z - A.z, x - A.x), on: Math.atan2(z - B.z, x - B.x), hang: { x, z, R } };
    });
    const pieces = [], put = (l, at) => { if (l > 1e-6) { pieces.push({ from: long, l, at }); long += l; } };
    let long = 0;
    circles.forEach((A, i) => {
        const came = legs[(i + n - 1) % n].on, { off, on, hang } = legs[i], B = circles[(i + 1) % n], bend = mod(came - off, TAU);
        if (bend < 5.5) put(bend * A.r, (s) => [A.x + A.r * Math.cos(came - s / A.r), A.z + A.r * Math.sin(came - s / A.r)]);
        const p = [A.x + A.r * Math.cos(off), A.z + A.r * Math.sin(off)], q = [B.x + B.r * Math.cos(on), B.z + B.r * Math.sin(on)];
        if (hang) {
            const a0 = Math.atan2(p[1] - hang.z, p[0] - hang.x), turn = mod(Math.atan2(q[1] - hang.z, q[0] - hang.x) - a0, TAU);
            put(turn * hang.R, (s) => [hang.x + hang.R * Math.cos(a0 + s / hang.R), hang.z + hang.R * Math.sin(a0 + s / hang.R)]);
        } else { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); put(l, (s) => lerp(p, q, s / l)); }
    });
    return { long, at(s) { const v = mod(s, long); let i = pieces.length - 1; while (i > 0 && pieces[i].from > v) i--; return pieces[i].at(v - pieces[i].from); } };
}
/** A way along points [[x, z], ...] that does not close, for belts that have come off. */
export function openWay(points) {
    const run = [0];
    points.slice(1).forEach((p, i) => run.push(run[i] + Math.hypot(p[0] - points[i][0], p[1] - points[i][1])));
    return { long: run[run.length - 1], at(s) { let i = 0; while (i < points.length - 2 && run[i + 1] < s) i++; return lerp(points[i], points[i + 1], (s - run[i]) / (run[i + 1] - run[i])); } };
}
// A link lying from pin a to pin b: at(u, v) = u along it, v out of it.
export const lie = (a, b, p) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { a, d, p, out: [-d[1], d[0]], turn: Math.atan2(d[1], d[0]), at: (u, v) => [a[0] + d[0] * u - d[1] * v, a[1] + d[1] * u + d[0] * v] };
};
const wrapped = (a) => mod(a + Math.PI, TAU) - Math.PI;
// Links meet in the middle of the angle between them: miter = by how much a face that lies v further out is longer at both ends.
export const mitred = (links, closed) => links.map((c, i) => { const n = links.length, k = (q) => (closed || (q >= 0 && q < n) ? links[(q + n) % n] : c), bend = (p, q) => -Math.tan(wrapped(q.turn - p.turn) / 2); return Object.assign(c, { miter: [bend(k(i - 1), c), bend(c, k(i + 1))] }); });
// The movement that carries a link into the place of the next one: a turn (counter-clockwise in x, z) around a point, or a shift.
function movement(p, q) {
    const turn = wrapped(q.turn - p.turn), dx = q.a[0] - p.a[0], dz = q.a[1] - p.a[1];
    if (Math.abs(turn) < 1e-4) return { turn: 0, dx, dz, go: ([x, z]) => [x + dx, z + dz] };
    const k = 1 / (2 * Math.tan(turn / 2)), cx = (p.a[0] + q.a[0]) / 2 - dz * k, cz = (p.a[1] + q.a[1]) / 2 + dx * k, c = Math.cos(turn), s = Math.sin(turn);
    return { turn, cx, cz, go: ([x, z]) => [cx + (x - cx) * c - (z - cz) * s, cz + (x - cx) * s + (z - cz) * c] };
}
// Links in groups that move alike: [{ links, move }].
export function grouped(links, near = 0.06) {
    const n = links.length, next = (k) => links[(k + 1) % n], moves = links.map((l, k) => movement(l, next(k)));
    const misses = (T, k) => Math.max(...[[0, -IN], [0, OUT], [links[k].p, 0]].map(([u, v]) => { const p = T.go(links[k].at(u, v)), q = next(k).at(u, v); return Math.hypot(p[0] - q[0], p[1] - q[1]); }));
    const first = Math.max(0, links.findIndex((_, k) => misses(moves[(k + n - 1) % n], k) > near)), out = [];
    for (let i = 0; i < n; i++) {
        const k = (first + i) % n, last = out[out.length - 1];
        if (last && misses(last.move, k) < near) last.links.push(k);
        else out.push({ links: [k], move: moves[k] });
    }
    return out;
}

// ---------------------------------------------------------------- links
// Strip between two points of the outline of a link, from y = a to y = b; way = 1 looks out of the belt, -1 into it.
function strip(m, c, [u0, v0], [u1, v1], a, b, mat, way = 1) {
    const [x0, z0] = c.at(u0, v0), [x1, z1] = c.at(u1, v1), nu = (v0 - v1) * way, nv = (u1 - u0) * way, l = Math.hypot(u1 - u0, v1 - v0), w = Math.abs(b - a);
    return m.poly([[x0, a, z0], [x0, b, z0], [x1, b, z1], [x1, a, z1]], [nu * c.d[0] + nv * c.out[0], 0, nu * c.d[1] + nv * c.out[1]], mat, [[0, 0], [w, 0], [w, l], [0, l]], [w, l]);
}
const side = (m, c, outline, y, to, mat) => m.poly(outline.map(([u, v]) => { const [x, z] = c.at(u, v); return [x, y, z]; }), [0, to, 0], mat, outline.map(([u, v]) => [u, v + IN]), [c.p, IN + OUT]);
/** One link. a, b = its inner and outer end in y; seen: 'all', 'ground' (its face lies on the ground), 'under' (below a fender), 'behind' (below a deck and behind a skirt). */
export function drawLink(m, c, a, b, seen = 'all', horns = 1) {
    const p = c.p, g = GAP, mid = (a + b) / 2, ends = b > a ? 1 : -1, bar = [0.3 * p, 0.42 * p, 0.62 * p, 0.74 * p], [m0, m1] = c.miter ?? [0, 0], from = (v) => [-v * m0, v], to = (v) => [p + v * m1, v], whole = [from(-IN), to(-IN), to(PLATE), from(PLATE)];
    const face = [[g, PLATE], [bar[0], PLATE], [bar[1], OUT], [bar[2], OUT], [bar[3], PLATE], [p - g, PLATE]];
    const horn = () => {
        const u0 = 0.2 * p, u1 = 0.8 * p, top = -IN - 0.66, h = 0.3 * ends;
        for (const y of [[], [mid], [mid - 0.28 * (b - a), mid + 0.28 * (b - a)]][horns]) {
            const at = (u, v, q) => { const [x, z] = c.at(u, v); return [x, y + q, z]; }, k = 0.4;
            const foot = [at(u0, -IN, -h), at(u1, -IN, -h), at(u1, -IN, h), at(u0, -IN, h)], tip = [[u0 + 0.22 * p, -h * k], [u1 - 0.22 * p, -h * k], [u1 - 0.22 * p, h * k], [u0 + 0.22 * p, h * k]].map(([u, q]) => at(u, top, q));
            for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, out = i === 0 ? [0, -ends, 0] : i === 2 ? [0, ends, 0] : scale([c.d[0], 0, c.d[1]], i === 1 ? 1 : -1); m.poly([foot[i], foot[j], tip[j], tip[i]], add(out, scale([c.out[0], 0, c.out[1]], -0.4)), S.horn); }
            m.poly(tip, [-c.out[0], 0, -c.out[1]], S.pin);
        }
    };
    if (seen === 'behind') return m.oneSided(() => { side(m, c, whole, b, ends, S.linkEnd); strip(m, c, from(-IN), to(-IN), a, b, S.linkInner, -1); });
    m.oneSided(() => m.level(() => {
        side(m, c, seen === 'under' ? whole : [from(-IN), to(-IN), to(PLATE), [p / 2, OUT + 0.04], from(PLATE)], b, ends, S.linkEnd);
        // Below a fender the hull stands in front of the inner end
        if (seen !== 'under') side(m, c, whole, a, -ends, S.linkEnd);
        strip(m, c, from(-IN), to(-IN), a, b, S.linkInner, -1);
        if (seen === 'under') strip(m, c, from(PLATE), to(PLATE), a, b, S.linkFace);
        // A low roof whose ridge is the grouser
        else if (seen === 'all') { const A = c.at(...from(PLATE)), B = c.at(...to(PLATE)), C = c.at(p / 2, OUT + 0.04), w = Math.abs(b - a), up = [c.out[0], 0, c.out[1]]; m.poly([[A[0], a, A[1]], [A[0], b, A[1]], [C[0], b, C[1]], [C[0], a, C[1]]], add(up, [-c.d[0] * 0.4, 0, -c.d[1] * 0.4]), S.linkFace, [[0, 0], [w, 0], [w, p / 2], [0, p / 2]], [w, p]); m.poly([[C[0], a, C[1]], [C[0], b, C[1]], [B[0], b, B[1]], [B[0], a, B[1]]], add(up, [c.d[0] * 0.4, 0, c.d[1] * 0.4]), S.linkFace, [[0, p / 2], [w, p / 2], [w, p], [0, p]], [w, p]); }
    }, () => {
        const outline = [[g, -IN], [p - g, -IN], ...[...face].reverse()];
        side(m, c, outline, b, ends, S.linkEnd);
        // The head of the pin
        side(m, c, [[-0.15, -0.15], [0.15, -0.15], [0.15, 0.15], [-0.15, 0.15]], b + 0.04 * ends, ends, S.pin);
        side(m, c, [[-g, -0.13], [g, -0.13], [g, 0.1], [-g, 0.1]], b - 0.04 * ends, ends, S.knuckle);
        if (seen === 'under') { strip(m, c, from(PLATE), to(PLATE), a, b, S.link); strip(m, c, from(-IN), to(-IN), a, b, S.linkInner, -1); return; }
        strip(m, c, [g, PLATE], [bar[0], PLATE], a, b, S.link);
        strip(m, c, from(-IN), to(-IN), a, b, S.linkInner, -1);
        horn();
        side(m, c, whole, a, -ends, S.linkEnd);
        if (seen === 'ground') return;
        // The gap to the next link, a groove with the fingers in it
        strip(m, c, [-g, PLATE], [0, 0], a, b, S.knuckle); strip(m, c, [0, 0], [g, PLATE], a, b, S.knuckle);
        for (let i = 1; i < 5; i++) strip(m, c, face[i], face[i + 1], a, b, i < 4 ? S.grouser : S.link);
    }));
}
/** A belt along an open way [[x, z], ...] at y = a..b: torn off, or carried along. Outside = left of the way. */
export function drawChain(m, points, a, b, { pitch = 1.2, seen = () => 'all', horns = 1 } = {}) {
    const way = openWay(points), n = Math.max(1, Math.round(way.long / pitch)), p = way.long / n;
    mitred(Array.from({ length: n }, (_, i) => lie(way.at(i * p), way.at((i + 1) * p), p)), false).forEach((c, i) => m.detail(() => drawLink(m, c, a, b, seen(i, n), horns)));
    return m;
}

// ---------------------------------------------------------------- wheels. All in the frame of their axle: Z points outwards.
const spin = (n, first, fn) => { for (let i = 0; i < n; i++) fn(first + (i * TAU) / n, i); };
const onDisc = (a, q, z) => [q * Math.cos(a), q * Math.sin(a), z];
// Plain face of a wheel towards the hull. n - 2
const back = (m, r, n, z, mat) => m.poly(Array.from({ length: n }, (_, i) => onDisc((i * TAU) / n, r, z)), [0, 0, -1], mat);
/** Ring of n bolts of radius r around the axis. 5 each, large ones 16 */
export const boltRing = (m, R, z, n, r = 0.14, mat = S.pin, first = 0) => spin(n, first, (a) => (r < 0.18 ? m.lathe(R * Math.cos(a), R * Math.sin(a), [[r, z], [0, z + r * 0.9]], mat, { n: 5, ...RING }) : m.lathe(R * Math.cos(a), R * Math.sin(a), [[r, z], [r * 0.84, z + r * 0.8]], mat, { n: 6, bottom: null })));
/** Pair of road wheels seen as one: rubber tyre, dished disc, hub. half = half the width of the pair. 14 / 70 / 270 */
export function roadWheel(m, r, half, disc = 'cream:4', dish = 'ribs', bolts = 6) {
    const paint = paintOf(disc), dark = paintOf(lighter(disc, -0.8)), light = paintOf(lighter(disc, 0.7)), rim = r - Math.max(0.3, r * 0.12), deep = half - Math.min(0.95, half * 0.5), hub = r * 0.3;
    m.oneSided(() => {
        m.core(() => { m.lathe(0, 0, [[r, half - 0.25], [0, half - 0.7]], cone(disc), { n: 8, ...RING }); back(m, r, 8, half - 0.25, dark); });
        m.detail(() => m.level(() => {
            back(m, r, 9, -half, dark);
            m.lathe(0, 0, [[r, -half], [r, half - 0.06], [rim, half - 0.02], [r * 0.4, deep], [0, half + 0.05]], paint, { n: 9, ...RING, bands: [S.solidTyre, S.solidTyre, paint, light] });
        }, () => {
            const n = Math.min(17, seg(r)), slope = dish === 'flat' ? [[rim - 0.34, half - 0.36], [r * 0.42, half - 0.42]] : [[r * 0.66, half - (half - deep) * 0.72], [r * 0.44, deep]];
            m.lathe(0, 0, [[r, -half], [r, half - 0.04], [rim, half]], S.solidTyre, { n, ...RING });
            back(m, r, 12, -half, dark);
            m.lathe(0, 0, [[rim, half - 0.03], ...slope, [hub + 0.08, half - 0.4], [r * 0.16, half - 0.26]], paint, { n: Math.min(12, n), ...RING, bands: [paint, paint, paint, light] });
            m.lathe(0, 0, [[r * 0.17, half - 0.28], [r * 0.15, half + 0.08], [0, half + 0.14]], light, { n: 7, ...RING });
            boltRing(m, r * 0.225, half - 0.31, bolts, 0.12);
            // Ribs like the arms of a starfish, or holes that make the disc lighter
            if (dish === 'ribs') spin(5, 0.3, (a) => rib(m, a, r * 0.4, rim - 0.2, half - 0.44, half - 0.1, 0.34, 0.2, light));
            else if (dish === 'holes') spin(6, 0.3, (a) => hole(m, a, r * 0.6, half - (half - deep) * 0.56, r * 0.13));
        }));
    });
    return m;
}
// Radial rib on a disc from radius q0 to q1, its back at the heights z0 and z1. 8
function rib(m, a, q0, q1, z0, z1, w0, w1, mat) {
    m.push().rotZ(a);
    const foot = 0.55, top = (s) => [[q0, s * w0 * 0.5, z0], [q1, s * w1 * 0.5, z1]];
    m.poly([...top(1), ...top(-1).reverse()], [0, 0, 1], mat);
    for (const s of [-1, 1]) m.poly([...top(s), [q1, s * w1, z1 - foot * 0.5], [q0, s * w0, z0 - foot]], [0, s, 0.35], mat);
    m.pop();
}
// Dark opening with a light rim: seven points across, so the rim is paint. 6
function hole(m, a, q, z, r) { const R = r * 1.3, ring = Array.from({ length: 8 }, (_, i) => onDisc((i * TAU) / 8, R, z)); m.push().rotZ(a).move(q, 0, 0); m.texels(9, () => m.poly(ring, [0, 0, 1], S.hole, ring.map(([x, y]) => [x + R, y + R]), [2 * R, 2 * R])); m.pop(); }
/** Idler: steel rim with a groove for the horns, spokes with openings between them. 8 / 90 / 260 */
export function idler(m, r, half, disc = 'cream:4', spokes = 6) {
    const paint = paintOf(disc), light = paintOf(lighter(disc, 0.7)), dark = paintOf(lighter(disc, -1.2));
    m.oneSided(() => {
        m.core(() => { m.lathe(0, 0, [[r, half - 0.3], [0, half - 0.7]], cone(disc), { n: 8, ...RING }); back(m, r, 8, half - 0.3, dark); });
        m.detail(() => m.level(() => { back(m, r, 10, -half, dark); m.lathe(0, 0, [[r, -half], [r, half - 0.2], [r * 0.82, half - 0.16], [r * 0.5, half - 0.8], [0, half + 0.05]], paint, { n: 10, ...RING, bands: [S.drive, light, dark, paint] }); }, () => {
            const n = seg(r);
            back(m, r, n, -half, dark);
            m.lathe(0, 0, [[r, -half], [r, half - 0.2], [r - 0.1, half - 0.1], [r * 0.82, half - 0.1], [r * 0.8, half - 1.1]], paint, { n, ...RING, bands: [S.drive, S.drive, light, dark] });
            m.lathe(0, 0, [[r * 0.8, half - 1.1], [r * 0.3, half - 0.95]], S.black, { n: 10, ...RING });
            spin(spokes, 0.2, (a) => rib(m, a, r * 0.28, r * 0.82, half - 0.24, half - 0.14, 0.62, 0.4, paint));
            m.lathe(0, 0, [[r * 0.36, half - 1], [r * 0.34, half - 0.12], [r * 0.18, half + 0.06], [0, half + 0.12]], paint, { n: 9, ...RING });
            boltRing(m, r * 0.27, half - 0.1, 6, 0.1);
        }));
    });
}
/** Drive sprocket: two toothed rings, dish, hub with bolts. R = radius of the pins, first = angle of a tooth. 8 / 160 / 480 */
export function sprocket(m, R, half, teeth, first, disc = 'cream:4') {
    const paint = paintOf(disc), light = paintOf(lighter(disc, 0.7)), root = R - IN - 0.16, tip = R + 0.27, ring = half * 0.62, thick = 0.34, step = TAU / teeth;
    const toothed = (z, up, rich, low = root) => {
        const foot = step * 0.3, head = step * 0.1, inner = root - 0.62;
        spin(teeth, first, (a) => {
            m.poly([onDisc(a - foot, low, z), onDisc(a + foot, low, z), onDisc(a + head, tip, z), onDisc(a - head, tip, z)], [0, 0, up], S.drive);
            if (!rich) return;
            m.poly([onDisc(a - step / 2, inner, z), onDisc(a + step / 2, inner, z), onDisc(a + step / 2, root, z), onDisc(a - step / 2, root, z)], [0, 0, up], S.drive);
            for (const s of [-1, 1]) m.poly([onDisc(a + s * foot, root, z), onDisc(a + s * head, tip, z), onDisc(a + s * head, tip, z - up * thick), onDisc(a + s * foot, root, z - up * thick)], [Math.cos(a + s * 1.2), Math.sin(a + s * 1.2), 0], S.pin);
            m.poly([onDisc(a - head, tip, z), onDisc(a + head, tip, z), onDisc(a + head, tip, z - up * thick), onDisc(a - head, tip, z - up * thick)], [Math.cos(a), Math.sin(a), 0], S.pin);
        });
    };
    m.oneSided(() => {
        m.core(() => { m.lathe(0, 0, [[root, half - 0.5], [0, half - 0.8]], cone(disc), { n: 8, ...RING }); back(m, root, 8, half - 0.5, S.drive); });
        m.detail(() => m.level(() => {
            toothed(ring - 0.03, 1, false, root - 0.35); toothed(ring - 0.08, -1, false, root - 0.35);
            back(m, root, 10, -ring, S.drive);
            m.lathe(0, 0, [[root, -ring], [root, ring], [root - 0.6, ring + 0.02], [R * 0.42, ring - 0.3], [0, half]], paint, { n: 10, ...RING, bands: [S.drive, S.drive, paint, light] });
        }, () => {
            const n = seg(R);
            toothed(ring, 1, true); toothed(ring - thick, -1, false); toothed(-ring - thick, -1, false);
            back(m, root - 0.02, n, -ring - thick, S.drive);
            m.lathe(0, 0, [[root - 0.02, -ring - thick], [root - 0.02, ring]], S.drive, { n: teeth, from: first - step / 2, to: first - step / 2 + TAU, ...RING });
            m.lathe(0, 0, [[root - 0.62, ring], [root - 0.7, ring - 0.36], [R * 0.52, ring - 0.5], [R * 0.44, ring - 0.1]], paint, { n: Math.min(14, n), ...RING });
            m.lathe(0, 0, [[R * 0.44, ring - 0.1], [R * 0.42, half - 0.34], [R * 0.28, half - 0.3], [R * 0.25, half - 0.02], [0, half + 0.04]], light, { n: 10, ...RING, bands: [paint, paint, light, light] });
            boltRing(m, root - 0.36, ring, Math.ceil(teeth / 2), 0.13, S.pin, first + step / 2);
            boltRing(m, R * 0.35, half - 0.32, 7, 0.1);
        }));
    });
}
/** Roller of a crawler, plain steel, half hidden by its girder; hidden = altogether, behind a skirt. 0 / 15 / 63 */
export function crawlerRoller(m, r, half, disc = 'gun:4', hidden = false) {
    const paint = paintOf(disc), light = paintOf(lighter(disc, 1)), face = half - 0.1, plain = (n) => m.lathe(0, 0, [[r, -half], [r, face], [0, face + 0.1]], paint, { n, ...RING, bands: [S.roller, light] });
    return m.oneSided(() => {
        m.detail(() => m.level(() => plain(5), () => {
            if (hidden) return plain(8);
            m.lathe(0, 0, [[r, -half], [r, face], [r * 0.5, face - 0.06], [r * 0.46, half + 0.16], [0, half + 0.2]], paint, { n: 9, ...RING, bands: [S.roller, light, paint, light] });
        }));
    });
}
/** Return roller. 0 / 60 / 150 */
export function returnRoller(m, r, half, disc = 'cream:4') {
    const paint = paintOf(disc), dark = paintOf(lighter(disc, -0.8));
    m.oneSided(() => m.detail(() => m.level(() => { back(m, r, 7, -half, dark); m.lathe(0, 0, [[r, -half], [r, half - 0.15], [r * 0.72, half], [0, half - 0.1]], S.solidTyre, { n: 7, ...RING, bands: [S.solidTyre, S.solidTyre, paint] }); }, () => {
        back(m, r, 12, -half, dark);
        m.lathe(0, 0, [[r, -half], [r, half - 0.15], [r - 0.08, half - 0.06], [r * 0.76, half - 0.06], [r * 0.72, half - 0.26], [r * 0.4, half - 0.3], [r * 0.36, half], [0, half + 0.04]], paint, { n: 12, ...RING, bands: [S.solidTyre, S.solidTyre, S.solidTyre, dark, dark, paint, paint] });
        boltRing(m, r * 0.56, half - 0.28, 5, 0.07);
    })));
}

// ---------------------------------------------------------------- the whole running gear, both sides
/** Wheels smaller than this are the steel rollers of a crawler. */
const CRAWLER = 1.8;
export function track(m, { x0, x1, y, w = 4.6, h = 9, wheels = 5, r, sprocket: end = 'rear', teeth, idle, returns = 0, carry = 1, pitch = 1.2, lift = [0, 0], sag = 0.3, disc = 'cream:4', dish = 'ribs', covered = true, skirted = null, horns = 1, arms = true, armTo = 1, lost = [], fallen = [], shed = [] } = {}) {
    const home = m.now, own = m.real ? null : m.parts[home].name, listed = Array.isArray(wheels) ? wheels : null, count = listed?.length ?? wheels;
    const n = teeth ?? Math.max(7, Math.round((TAU * (h * 0.29)) / pitch)), size = r ?? Math.min((h - 2 * OUT - 2 * IN - (returns ? 2 * carry + 0.5 : 0.5)) / 2, ((x1 - x0) / (count + 1.6)) * 0.48);
    // The sprocket has room for whole links and the belt has whole links too: both settle after a few rounds.
    let p = pitch, way, drive, other, road, up, links;
    for (let round = 0; round < 6; round++) {
        const R = (n * p) / TAU, I = (idle ?? R - IN - 0.05) + IN, back = end === 'rear' ? R : I, front = end === 'rear' ? I : R, [liftDrive, liftIdle] = lift;
        const rear = { x: x0 + OUT + back, z: h - OUT - back - (end === 'rear' ? liftDrive : liftIdle), r: back, sag: returns ? sag : sag * 1.6 }, nose = { x: x1 - OUT - front, z: h - OUT - front - (end === 'rear' ? liftIdle : liftDrive), r: front };
        const zRoad = OUT + IN + size, reach = (big) => Math.sqrt(Math.max(0.5, (big.r + size + 0.35) ** 2 - (big.z - zRoad) ** 2)), last = rear.x + reach(rear), first = nose.x - reach(nose);
        road = Array.from({ length: count }, (_, i) => ({ x: listed ? listed[i] : first + ((last - first) * i) / (count - 1), z: zRoad, r: size + IN }));
        up = Array.from({ length: returns }, (_, i) => ({ x: rear.x + ((nose.x - rear.x) * (i + 1)) / (returns + 1), z: h - OUT - IN - carry - 0.1, r: carry + IN, sag }));
        // Without rollers the upper run lies on the road wheels.
        const upper = returns ? up : count > 3 ? [{ ...road[count - 2] }, { ...road[1], sag: sag * 1.6 }] : [{ ...road[Math.floor(count / 2)], sag }];
        [drive, other] = end === 'rear' ? [rear, nose] : [nose, rear];
        way = beltWay([road[0], road[count - 1], rear, ...upper, nose]);
        links = Math.round(way.long / pitch);
        p = way.long / links;
    }
    const pins = Array.from({ length: links }, (_, i) => way.at(i * p)), chain = mitred(pins.map((q, i) => lie(q, pins[(i + 1) % links], p)), true), groups = grouped(chain);
    const a = y - w / 2, b = y + w / 2, half = w / 2 - 0.3, seen = (c) => (c.out[1] < -0.985 ? 'ground' : covered && c.out[1] > 0.8 ? (skirted && c.a[0] < skirted[1] && c.a[0] - p > skirted[0] ? 'behind' : 'under') : 'all');
    const start = (name, x, z, open) => { m.now = home; m.part(name, { parent: own, pivot: [x, y, z], ...open }); return name; };
    const onAxle = (name, x, z, draw) => { start(name, x, z); m.push().move(x, y, z).rotX(-RIGHT); draw(); m.pop(); return name; };
    m.both((s) => {
        const L = sideOf(s), off = lost.includes(L);
        {
            // From afar the belt is one band. A belt that is lost keeps its parts, or the states of the model would not fit each other.
            m.now = home;
            m.part(`belt${L}`, { parent: own });
            if (!off) m.core(() => m.oneSided(() => {
                const cuts = [];
                for (let i = 0; i < links;) { let k = 1; while (k < 12 && i + k < links && Math.abs(wrapped(chain[i + k].turn - chain[i].turn)) < 0.42 && Math.abs(wrapped(chain[i + k].turn - chain[i + k - 1].turn)) < 0.25) k++; cuts.push([i, k]); i += k; }
                // Corners in the middle between two pieces, so that the band is closed
                const at = cuts.map(([i], q) => { const [j, n] = cuts.at(q - 1), w = lie(pins[j], pins[(j + n) % links], p).out, v = lie(pins[i], pins[(i + cuts[q][1]) % links], p).out, h = norm([w[0] + v[0], w[1] + v[1], 0]), k = 1 / Math.max(0.5, h[0] * v[0] + h[1] * v[1]); return (r) => [pins[i][0] + h[0] * r * k, pins[i][1] + h[1] * r * k]; });
                cuts.forEach(([i, k], q) => {
                    const c = lie(pins[i], pins[(i + k) % links], p), p0 = at[q], p1 = at[(q + 1) % cuts.length], l = Math.hypot(pins[(i + k) % links][0] - pins[i][0], pins[(i + k) % links][1] - pins[i][1]), uv = (h) => [[0, 0], [l, 0], [l, h], [0, h]];
                    const wall = (y, to) => m.poly([p0(-IN), p1(-IN), p1(OUT - 0.08), p0(OUT - 0.08)].map(([x, z]) => [x, y, z]), [0, to, 0], S.belt, uv(0.5), [l, 0.5]);
                    const face = (r, to, mat) => { const [[x0, z0], [x1, z1]] = [p0(r), p1(r)]; m.poly([[x0, a, z0], [x1, a, z1], [x1, b, z1], [x0, b, z0]], [c.out[0] * to, 0, c.out[1] * to], mat, uv(w), [l, w]); };
                    wall(b, 1); wall(a, -1); face(-IN, -1, S.beltIn); face(OUT - 0.08, 1, S.belt);
                });
            }));
            const parts = [], moves = [];
            groups.forEach(({ links: own, move }, i) => {
                const first = chain[own[0]], around = move.turn && Math.hypot(move.cx - first.a[0], move.cz - first.a[1]) < 90 ? [move.cx, move.cz] : first.a, P = around.map((v) => Math.round(v * 16) / 16), to = move.go(P);
                parts.push(start(`track${L}${i}`, P[0], P[1]));
                // A turn around the pivot as it is stored, and what is missing then as a shift
                moves.push([(to[0] - P[0]) * UNIT, (to[1] - P[1]) * UNIT, 0, -move.turn]);
                if (!off) m.detail(() => { for (const k of own) drawLink(m, chain[k], a, b, seen(chain[k]), horns); });
            });
            m.anim(`track${L}`, { kind: 'belt', parts, way: p * UNIT, moves });
        }
        // Wheels without rubber or without a belt below them stand lower; those that have come off lie on their side
        const lies = Array.isArray(fallen) ? Object.fromEntries(fallen.map((v) => [v, null])) : fallen, gone = (i) => `${L}${i}` in lies, bare = (i) => shed.includes(L) || shed.includes(`${L}${i}`);
        const axles = road.map(({ x, z }, i) => onAxle(`wheel${L}${i}`, x, z, () => {
            const draw = () => (size < CRAWLER ? crawlerRoller(m, size, half) : roadWheel(m, bare(i) ? size - 0.36 : size, half, disc, dish)), at = lies[`${L}${i}`];
            if (!gone(i)) m.push().move(0, (bare(i) ? 0.36 : 0) + (off ? IN + OUT : 0), 0) && draw().pop();
            else if (at) m.push().rotX(RIGHT).move(at[0] - x, at[1] - y, half - z) && draw().pop();
        }));
        m.anim(`wheels${L}`, { kind: 'wheel', parts: axles, radius: size });
        onAxle(`idler${L}`, other.x, other.z, () => idler(m, other.r - IN, half, disc));
        // A tooth stands where a pin lies.
        const pin = pins.find((q) => Math.abs(Math.hypot(q[0] - drive.x, q[1] - drive.z) - drive.r) < 0.02 && Math.abs(q[1] - drive.z) < drive.r * 0.9) ?? [drive.x + drive.r, drive.z];
        onAxle(`sprocket${L}`, drive.x, drive.z, () => sprocket(m, drive.r, half, n, Math.atan2(drive.z - pin[1], pin[0] - drive.x), disc));
        m.anim(`drives${L}`, { kind: 'wheel', parts: [`idler${L}`, `sprocket${L}`], radius: drive.r });
        if (returns) m.anim(`rollers${L}`, { kind: 'wheel', parts: up.map(({ x, z }, i) => onAxle(`roller${L}${i}`, x, z, () => (size < CRAWLER || skirted ? crawlerRoller(m, carry, half, disc, Boolean(skirted)) : returnRoller(m, carry, half, disc)))), radius: carry });
        if (arms) road.forEach(({ x, z }, i) => {
            // Swing arm from the torsion bar in the hull to the axle, trailing
            const to = [x + 2.3 * armTo, z + 1.1];
            start(`arm${L}${i}`, to[0], to[1]);
            m[skirted ? 'fine' : 'detail'](() => m.oneSided(() => swingArm(m, [x, z], to, a - 0.55, a + 0.35, paintOf(lighter(disc, -0.6)))));
        });
    });
    m.now = home;
    return { p, way, drive, other, road, up, size, top: h, links, half };
}
// Arm from the axle to its bearing in the hull. 12 / 33
function swingArm(m, axle, bearing, y0, y1, mat) {
    const l = Math.hypot(bearing[0] - axle[0], bearing[1] - axle[1]);
    m.push().move(axle[0], y0, axle[1]).rotY(-Math.atan2(bearing[1] - axle[1], bearing[0] - axle[0]));
    m.level(() => m.box(-0.3, 0, -0.4, l + 0.3, y1 - y0, 0.4, mat), () => {
        m.box(-0.3, 0, -0.42, l + 0.2, y1 - y0, 0.42, mat);
        m.push().move(l, y1 - y0, 0).rotX(-RIGHT).cyl(0, 0, -0.3, 0.12, 0.72, 0.62, mat, { n: 7, bottom: null }).pop();
    });
    m.pop();
}
