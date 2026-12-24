// Kit for aircraft in the scale of life: 1 m = 8 units, front = +X, right hand side = +Y, Z up, wheels on z = 0.
//
//   const hull = new Hull([[-60, 2, 11, 17], …, [40, 1, 8, 9]]);                       body out of stations, tail first, smooth between them
//   hull.draw(m, livery((X, Y, Z) => 'steel:4', [{ on: 'y', x: -40, at: 14, size: 3, text: '27', color: 'white:6' }]));
//   hull.pane(m, [[20, 9], [28, 9], [27, 15], [20, 15]]);                              window in its flank, clear from near
//   const wing = new Wing([[3, 6, 14, 9, 1.2], [37, -4, 6, 7, 0.6]]);                  wing, fin or blade out of stations, root first
//   wing.draw(m, paint, { surfaces: [{ name: 'flapR', from: 4, to: 18, hinge: 0.74 }] });
//
// Everything chooses its levels by itself, as in lib/gear.mjs. The numbers behind the comments are triangles core / detail / fine.
// Where a surface curves, places on it are given as one sees them: from the side [x, z], from above or below [x, y].
import { M, S, bore, letter, lod, small, tiny, upon } from '../lib/gear.mjs';
import '../lib/cab.mjs';
import { clear } from '../lib/house/base.mjs';
import { TAU, add, axesMat, clamp, cross, dot, lerp, mulMat, norm, pointBy, rotX, rotY, rotZ, scale, sub, transposed } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { vehicle } from '../lib/wreck.mjs';

const { abs, ceil, cos, hypot, max, min, sign, sin, sqrt } = Math;
export const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
export const isWreck = (m) => m.state === 'wreck';
/** L or R of the side that m.both() draws. */
export const letterOf = (s) => (s > 0 ? 'R' : 'L');
export const row = (n, a, b) => Array.from({ length: n }, (_, i) => (n > 1 ? a + ((b - a) * i) / (n - 1) : (a + b) / 2));
/** An aircraft in its three states, see lib/wreck.mjs. */
export const aircraft = (build, def) => vehicle(build, { kind: 'aircraft', ...def });
/** How a part lies in the wreck that broke off at `place`: turned by `turn` around it, then moved by `at`. For parts without a pivot of their own. */
export const brokenOff = (place, turn, at = [0, 0, 0]) => ({ turn, at: add(at, sub(place, pointBy([rotZ(turn[2]), rotX(turn[0]), rotY(turn[1])].reduce(mulMat), place))) });
/** Runs fn on the part `name` and goes back to the present one. */
export function onPart(m, name, options, fn) {
    const home = m.now;
    m.part(name, options ? { parent: m.parts[home].name, ...options } : {});
    fn();
    m.now = home;
    return m;
}

Object.assign(S, {
    // Gap between two plates, rubber around panes, light metal that nobody paints
    gap: M.paint('ink:4', { edge: 0, kind: 'none', surface: 'none', casts: false }), seal: M.paint('ink:5', { edge: 0.5, kind: 'none', surface: 'rubber' }), alloy: M.paint('steel:5', { surface: 'none' }), chrome: M.paint('steel:6.4', { edge: 0.6, surface: 'none' }),
    soot: M.paint('soot:3', { edge: 0.5, kind: 'metal', surface: 'cast' }), hot: M.paint('copper:2.6', { edge: 0.6, kind: 'metal', surface: 'none' }), cavity: M.dark('ink:1.6'), grip: M.paint('ink:5.4', { edge: 0.3, kind: 'none', surface: 'tread' }), panelBlack: M.paint('ink:4', { edge: 0.6, surface: 'none' }),
});

// ---------------------------------------------------------------- paint
const inStar = (x, y) => [0, 1, 2, 3, 4].filter((k) => x * sin((k * TAU) / 5 + Math.PI) + y * cos((k * TAU) / 5 + Math.PI) < 0.32).length >= 4;
// Does a sign cover this place? u runs to the right and v up for who looks at it.
function covers({ on = 'y', x, at, y = 0, size, text, star, ring, bar, side, from = -1e9, to = 1e9 }, X, Y, Z, s) {
    if (side && side !== s) return false;
    if (on === 'y' ? Y < from || Y > to : Z < from || Z > to) return false;
    const [u, v] = on === 'y' ? [s * (X - x), Z - at] : [s * Y - (y < 0 ? y : s * y), X - x];
    if (bar) return abs(u) < bar[0] / 2 && abs(v) < bar[1] / 2;
    if (star) return inStar((u * 2) / size, (v * 2) / size);
    if (ring) return hypot(u, v) < size / 2 && hypot(u, v) > size / 2 - ring;
    const k = size / 5, wide = (text.length * 4 - 1) * k, a = u + wide / 2, b = v + size / 2;
    return a >= 0 && a < wide && b >= 0 && b < size && letter(text, a / k, 5 - b / k);
}
/**
 * Paint of a body or a wing by its place. ground(X, Y, Z) = colour there, Y without its sign. Signs on top of it, the last one wins:
 *   on     'y' on the flanks: x, at = height of its middle, upright on both sides; 'z' on what looks up: x, y = its middle, its upper edge to the front
 *   what   text (3.4 high at least, or nobody can read it), star: true, ring: width of its line, bar: [width, height]; size = its height; color; side: 1 right, -1 left only
 *   from, to   how far out (on 'y') or how high (on 'z') it may lie
 */
export const livery = (ground, signs = [], { grain = 0.07, ...props } = {}) => M.make((o, s, t, w, h, X, Y, Z) => {
    const side = o.y < 0 ? -1 : 1;
    M.set(o, signs.findLast((k) => covers(k, X, Y, Z, side))?.color ?? ground(X, Y, Z, side), 1 + (noise3(X * 0.12, Y * 0.12, Z * 0.12) - 0.5) * grain);
}, { edge: 0.8, kind: 'metal', surface: 'plate', place: true, ...props });

// ---------------------------------------------------------------- lines
// Smooth values between given places that never swing beyond their neighbours.
function curve(xs, ys) {
    const h = xs.slice(1).map((x, i) => x - xs[i]), d = h.map((w, i) => (ys[i + 1] - ys[i]) / w);
    const k = xs.map((_, i) => (i === 0 ? d[0] : i === h.length ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])));
    return (x) => {
        let i = 0;
        while (i < h.length - 1 && x > xs[i + 1]) i++;
        const t = clamp((x - xs[i]) / h[i]), u = 1 - t;
        return ys[i] * u * u * (1 + 2 * t) + ys[i + 1] * t * t * (3 - 2 * t) + h[i] * t * u * (k[i] * u - k[i + 1] * t);
    };
}
// The fewest of these places between which straight lines stay within `off` of the true values; those in `keep` stay.
function thinned(places, valuesAt, off, keep) {
    const all = places.map(valuesAt), out = [places[0]];
    for (let i = 0; i < places.length - 1;) {
        const fits = (to) => { for (let q = i + 1; q < to; q++) { const t = (places[q] - places[i]) / (places[to] - places[i]); if (keep.includes(places[q]) || all[q].some((v, c) => abs(v - all[i][c] - (all[to][c] - all[i][c]) * t) > off)) return false; } return true; };
        let j = i + 1;
        while (j + 1 < places.length && fits(j + 1)) j++;
        out.push(places[j]);
        i = j;
    }
    return out;
}
const areaOf = (P) => P.reduce((sum, p, i) => { const q = P[(i + 1) % P.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
const leftTurning = (P) => (areaOf(P) < 0 ? [...P].reverse() : P);
/** Corners of an outline rounded by r with n steps each. */
export const roundOff = (P, r, n = 2) => (r <= 0 ? P : P.flatMap((p, i) => {
    const to = (q) => { const d = [q[0] - p[0], q[1] - p[1]], l = hypot(...d), k = min(r, l * 0.46) / l; return [p[0] + d[0] * k, p[1] + d[1] * k]; }, a = to(P.at(i - 1)), b = to(P[(i + 1) % P.length]);
    return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, u = 1 - t; return [0, 1].map((k) => a[k] * u * u + 2 * p[k] * t * u + b[k] * t * t); });
}));
// The same outline (it turns left) with all edges moved outwards by d.
const grow = (P, d) => (d === 0 ? P : P.map((p, i) => {
    const out = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, u = out(P.at(i - 1), p), v = out(p, P[(i + 1) % P.length]), k = d / max(0.35, 1 + u[0] * v[0] + u[1] * v[1]);
    return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k];
}));
/** Places [point, normal] every `pitch` along a line of such places. */
export function spread(line, pitch) {
    const at = [0];
    line.slice(1).forEach(([p], i) => at.push(at[i] + Math.hypot(...sub(p, line[i][0]))));
    const count = max(1, Math.round(at.at(-1) / pitch));
    return Array.from({ length: count + 1 }, (_, k) => { const s = (at.at(-1) * k) / count, i = clamp(at.findIndex((v) => v >= s - 1e-9) - 1, 0, line.length - 2), t = (s - at[i]) / (at[i + 1] - at[i] || 1); return [lerp(line[i][0], line[i + 1][0], t), norm(lerp(line[i][1], line[i + 1][1], t))]; });
}
/** Gap between two plates along places [point, normal]. 0 / 0 / 2 per piece */
export const strip = (m, line, w = 0.12, mat = S.gap, lift = 0.03) => tiny(m, () => m.texels(2, () => m.skin(line.map(([p, n], i) => {
    const way = sub(line[min(line.length - 1, i + 1)][0], line[max(0, i - 1)][0]), side = scale(norm(cross(n, way)), w / 2), q = add(p, scale(n, lift));
    return [add(q, side), sub(q, side)];
}), mat, { closed: false, crease: 80 })));
/** Heads of rivets or screws at places [point, normal]. 0 / 0 / 4 each */
export const rivets = (m, places, r = 0.11, mat = S.alloy) => tiny(m, () => { for (const [p, n] of places) m.along(sub(p, scale(n, 0.02)), add(p, scale(n, r * 0.7)), (l) => m.lathe(0, 0, [[r, 0], [0, l]], mat, { n: 4, ...RING })); });

// ---------------------------------------------------------------- pieces of a surface
// In the frame of a piece: sheet over its outline, and rings around it, each given as [how far outside of the outline, how high above the surface].
const inFrame = (m, { F }, fn) => { m.push().mul(F); fn(); return m.pop(); };
const cover = (m, piece, lift, mat) => inFrame(m, piece, () => {
    const { P, high } = piece, c = scale(P.reduce((a, b) => [a[0] + b[0], a[1] + b[1], 0], [0, 0, 0]), 1 / P.length), list = [c, ...P], d = 0.1, x0 = min(...P.map((p) => p[0])), y0 = min(...P.map((p) => p[1]));
    const tilt = ([u, v]) => norm([high([u - d, v]) - high([u + d, v]), high([u, v - d]) - high([u, v + d]), 2 * d]);
    m.face({ pts: list.map((q) => [q[0], q[1], high(q) + lift]), nrm: list.map(tilt), uv: list.map((q) => [q[0] - x0, q[1] - y0]), tris: P.map((_, i) => [0, i + 1, ((i + 1) % P.length) + 1]), mat, size: [max(...P.map((p) => p[0])) - x0, max(...P.map((p) => p[1])) - y0] });
});
const rings = (m, piece, rows, mat, opt) => inFrame(m, piece, () => m.skin(rows.map(([d, z]) => grow(piece.P, d).map((q) => [q[0], q[1], piece.high(q) + z])), mat, { crease: 40, ...opt }));
/** Opening in what this part has drawn: at the level fine (which only the whole aircraft has), or at both with `all`. Goes `deep` below the surface. */
export const opening = (m, piece, { deep = 1, all = false } = {}) => {
    if (!all && m.state !== 'normal') return m;
    const z = piece.P.map(piece.high);
    return inFrame(m, piece, () => bore(m, piece.P, min(...z) - deep, max(...z) + 0.5, { only: (f) => all || f.until === 2 }));
};

/**
 * Smooth body along X out of stations [x, half width, low, high, height of its greatest width, roundness above, below], tail first. Roundness: 2 = ellipse,
 * 4 and more = box with round corners.
 */
export class Hull {
    constructor(stations) {
        const list = stations.map(([x, w, z0, z1, zm = (z0 + z1) / 2, up = 2.2, low = up]) => [x, w, z0, z1, zm, up, low]);
        this.xs = list.map((p) => p[0]);
        this.curves = [1, 2, 3, 4, 5, 6].map((k) => curve(this.xs, list.map((p) => p[k])));
    }
    /** [half width, low, high, height of the greatest width, roundness above, below] at x */
    at(x) { return this.curves.map((f) => f(x)); }
    /** The same body with a skin that lies d further out. */
    grown(d) { return Object.assign(Object.create(this), { at: (x) => { const [w, z0, z1, ...rest] = this.at(x); return [w + d, z0 - d, z1 + d, ...rest]; } }); }
    /** Place at x and an angle: 0 = right, PI / 2 = above. */
    point(x, a) { const [w, z0, z1, zm, up, low] = this.at(x), c = cos(a), s = sin(a), e = 2 / (s < 0 ? low : up); return [x, sign(c) * abs(c) ** e * w, s < 0 ? zm - abs(s) ** e * (zm - z0) : zm + s ** e * (z1 - zm)]; }
    // Below 0 inside, above 0 outside
    far([x, y, z]) { const [w, z0, z1, zm, up, low] = this.at(x), e = z < zm ? low : up; return abs(y / w) ** e + abs((z - zm) / (z < zm ? zm - z0 : z1 - zm)) ** e - 1; }
    normal(p) { return norm([0, 1, 2].map((k) => { const [a, b] = [-0.02, 0.02].map((d) => { const q = [...p]; q[k] += d; return this.far(q); }); return b - a; })); }
    /** Place on the surface at x: 'y' = on the right flank at the height v, 'z' = on the back at y = v, 'low' = on the belly at y = v. */
    spot(x, v, side = 'y') {
        const [w, z0, z1, zm, up, low] = this.at(x), rest = (q, e) => max(0, 1 - min(1, abs(q)) ** e) ** (1 / e);
        if (side === 'y') return [x, w * (v < zm ? rest((zm - v) / (zm - z0), low) : rest((v - zm) / (z1 - zm), up)), v];
        return [x, v, side === 'z' ? zm + (z1 - zm) * rest(v / w, up) : zm - (zm - z0) * rest(v / w, low)];
    }
    /** Frame on the surface at [x, v]: Z stands on it, X points forward. */
    on(m, x, v, side, fn) { const p = this.spot(x, v, side); return upon(m, p, this.normal(p), fn); }
    /** Places [point, normal] along a line through [x, v] on one side, at least every `step`. */
    line(points, side = 'y', step = 2.4) {
        const list = points.slice(1).flatMap((q, i) => { const p = points[i], n = max(1, ceil(hypot(q[0] - p[0], q[1] - p[1]) / step)); return Array.from({ length: n }, (_, k) => lerp(p, q, k / n)); });
        return [...list, points.at(-1)].map(([x, v]) => { const p = this.spot(x, v, side); return [p, this.normal(p)]; });
    }
    /** The same around the body at x between two angles. */
    around(x, a0 = 0, a1 = TAU, n = 28) { const k = max(1, Math.round((n * abs(a1 - a0)) / TAU)); return Array.from({ length: k + 1 }, (_, i) => { const p = this.point(x, a0 + ((a1 - a0) * i) / k); return [p, this.normal(p)]; }); }
    places(from, to, off, keep = []) {
        const all = [...new Set([from, to, ...keep, ...this.xs])].filter((x) => x >= from && x <= to).sort((a, b) => a - b);
        return thinned([...all.slice(1).flatMap((x, i) => { const n = max(1, ceil((x - all[i]) / 1.5)); return Array.from({ length: n }, (_, k) => all[i] + ((x - all[i]) * k) / n); }), to], (x) => this.at(x).slice(0, 4), off, keep);
    }
    ring(x, n) { return Array.from({ length: n }, (_, i) => this.point(x, (TAU * i) / n)); }
    /** Skin between two places. n = facets, off = how far it may be off, per level; keep = places that get a ring; arc = [from, to] angles, if not all around. */
    draw(m, mat, { from = this.xs[0], to = this.xs.at(-1), n = [8, 16, 24], off = [0.5, 0.18, 0.1], keep = [], torn = 0, arc, ...opt } = {}) {
        // Torn off at one end (torn = its x): a ragged edge
        const edge = (x, k) => x + (x === torn && torn ? (hash(k, 3, 7) - 0.5) * 3.4 : 0);
        const ring = (x, k) => (arc ? row(Math.round((k * (arc[1] - arc[0])) / TAU) + 1, ...arc).map((a) => this.point(x, a)) : this.ring(x, k));
        const skin = (i) => () => { const rows = this.places(from, to, off[i], i ? keep : []).map((x) => ring(x, n[i]).map((p, k) => [edge(x, k), p[1], p[2]])); return arc ? m.skin(rows, mat, { crease: 50, closed: false, ...opt }) : m.loft(rows, mat, { crease: 50, ...opt }); };
        return lod(m, skin(0), skin(1), skin(2));
    }
    /** Inner side of its skin with bulkheads, for who looks through a window or a door. all = below the level fine too. */
    liner(m, from, to, mat, { t = 0.4, all = false, n = all ? 10 : 16 } = {}) {
        const inner = this.grown(-t), list = inner.places(from, to, all ? 0.4 : 0.2).map((x) => inner.ring(x, n));
        return (all ? small : tiny)(m, () => { m.skin(list, mat, { crease: 50, flip: true }); m.poly(list[0], [1, 0, 0], mat); m.poly(list.at(-1), [-1, 0, 0], mat); });
    }
    /** Piece of the surface over some corners [x, v], rounded by r: the frame that stands on it, its outline there, how high the surface lies at a place of that frame. */
    piece(corners, { side = 'y', r = 0.7, n = 2 } = {}) {
        const P = corners.map(([x, v]) => this.spot(x, v, side)), p = scale(P.reduce(add), 1 / P.length), z = norm(P.map((q) => this.normal(q)).reduce(add)), x = norm(abs(z[2]) < 0.985 ? cross(z, [0, 0, 1]) : cross(z, [-1, 0, 0])), y = cross(x, z), F = axesMat(x, y, z, p);
        const high = ([u, v]) => { let lo = -2, hi = 2; while (this.far(pointBy(F, [u, v, lo])) > 0 && lo < -0.2) lo *= 0.6; for (let i = 0; i < 22; i++) { const w = (lo + hi) / 2; if (this.far(pointBy(F, [u, v, w])) > 0) hi = w; else lo = w; } return (lo + hi) / 2; };
        return { F, P: roundOff(leftTurning(P.map((q) => [dot(sub(q, p), x), dot(sub(q, p), y)])), r, n), high };
    }
    /**
     * Window over corners [x, v]: from afar a painted pane, from near a real opening with a clear one. rim = width of its frame, mirror = piece of the sky in it, 0-3.
     * broken = only shards are left, glass: false = it stands open. 6 / 50 / 130
     */
    pane(m, corners, { side = 'y', r = 0.7, rim = 0.4, high = 0.12, deep = 0.85, mirror = 1, seal = S.seal, broken = false, glass = true } = {}) {
        const [rough, plain, near] = [0, 1, 2].map((n) => this.piece(corners, { side, r: n ? r : 0, n })), afar = glass ? S.cabGlass : S.cavity;
        return lod(m, () => cover(m, rough, 0.07, afar), () => m.oneSided(() => { cover(m, plain, 0.07, broken ? S.shards : afar); rings(m, plain, [[rim, -0.02], [rim * 0.8, high], [-0.05, 0]], seal); }), () => m.oneSided(() => {
            opening(m, near, { deep: deep + 0.6 });
            rings(m, near, [[rim, -0.02], [rim * 0.85, high], [0.02, high], [0, -deep]], seal);
            if (glass) cover(m, near, -0.1, clear(mirror));
        }));
    }
    /**
     * Door over the corners [x, z]: lower rear, lower front, upper front, upper rear. Its opening from near (with `all` from afar too), its leaf as the part `name` with the
     * windows `panes`. It slides along `way` or turns by `angle` around its edge `hinge`: 'front', 'rear', 'top', 'low'. lift = how far it stands out of the skin. 0 / 24 / 60
     */
    door(m, name, corners, { way, hinge = 'front', angle = 1.2, lift = 0.05, t = 0.36, mat, inner: back = S.inside, panes = [], pane = {}, gone = false, all = gone, ajar = [0, 0, 0] } = {}) {
        const [a, b, c, d] = corners, shut = this.grown(lift), inner = this.grown(lift - t), at = (body, u, q) => body.spot(...lerp(lerp(a, d, q), lerp(b, c, q), u)), [p, q] = { front: [at(shut, 1, 1), at(shut, 1, 0)], rear: [at(shut, 0, 0), at(shut, 0, 1)], top: [at(shut, 0, 1), at(shut, 1, 1)], low: [at(shut, 1, 0), at(shut, 0, 0)] }[hinge];
        const frame = this.piece(corners, { r: 0.5 });
        opening(m, frame, { deep: 1.4, all });
        (all ? small : tiny)(m, () => rings(m, frame, [[0.03, 0.02], [0, 0], [0, -0.7]], S.fitting));
        const leaf = (n) => () => m.loft(row(n, 0.012, 0.988).map((v) => [at(shut, 0.01, v), at(shut, 0.99, v), at(inner, 0.99, v), at(inner, 0.01, v)]), mat, { crease: 20, mats: (_, k) => (k === 2 ? back : mat) });
        return onPart(m, name, { pivot: way ? at(shut, 0.5, 0.5) : scale(add(p, q), 0.5), open: way ? { way } : { axis: sub(q, p), angle } }, () => {
            if (gone) return;
            m.push().move(...ajar);
            m.detail(() => m.level(leaf(3), leaf(5)));
            for (const corner of panes) shut.pane(m, corner, { deep: t, ...pane });
            m.pop();
        });
    }
    /** Plate that lies on the surface, `high` thick: doublers, covers, walkways. n = pieces along and across. 0 / 12 / 40 for one of 2 x 2 */
    plate(m, corners, high, mat, { side = 'y', r = 0.3, bevel = 0.05 } = {}) {
        const near = this.piece(corners, { side, r, n: 2 }), plain = this.piece(corners, { side, r: 0 }), draw = (piece) => () => { rings(m, piece, [[0, -0.04], [0, high - bevel], [-bevel, high]], mat); cover(m, { ...piece, P: grow(piece.P, -bevel) }, high, mat); };
        return small(m, () => m.level(draw(plain), draw(near)));
    }
    /** Shell around a part of the body, from one angle to another (0 = right, PI / 2 = above): cowlings, belts, bands. 4 per piece */
    cowl(m, from, to, a0, a1, high, mat, { n = [8, 16, 28], off = [0.5, 0.16, 0.05], low = -0.05 } = {}) {
        const skin = (i) => () => { const k = max(1, Math.round((n[i] * abs(a1 - a0)) / TAU)), angles = row(k + 1, a0, a1), outer = this.grown(high), inner = this.grown(low); m.loft(this.places(from, to, off[i]).map((x) => [...angles.map((a) => outer.point(x, a)), ...[...angles].reverse().map((a) => inner.point(x, a))]), mat, { crease: 50 }); };
        return lod(m, high > 0.3 ? skin(0) : null, skin(1), skin(2));
    }
    /** Gap around a door or a cover that is shut, with its screws every `pitch`. 0 / 0 / 2 per piece and 4 per screw */
    outline(m, corners, { side = 'y', r = 0.4, w = 0.11, pitch = 0, inset = 0.35 } = {}) {
        const piece = this.piece(corners, { side, r, n: 2 }), at = (P) => [...P, P[0]].map((q) => { const p = pointBy(piece.F, [q[0], q[1], piece.high(q)]); return [p, this.normal(p)]; });
        strip(m, at(piece.P), w);
        return pitch ? rivets(m, spread(at(grow(piece.P, -inset)), pitch).slice(1), 0.09) : m;
    }
}

// End of a wing over the points of its profile, as steps from the rear edge to the front one: no long splinters
const lid = (m, P, side, mat) => { const n = P.length, tris = []; for (let i = 0, j = n - 1; i + 1 < j; i++, j--) { tris.push([i, i + 1, j]); if (i + 2 < j) tris.push([i + 1, j - 1, j]); } return m.face({ pts: P, nrm: P.map(() => [0, side, 0]), uv: P.map((p) => [p[0] - P[0][0], p[2] - P[0][2] + 1]), tris, mat, size: [max(...P.map((p) => p[0])) - P[0][0], 2] }); };
/**
 * Wing, fin or blade along +Y out of stations [y, front edge x, chord, z, thickness, twist], root first, straight between them. bend = camber as a share of the
 * chord. The profile is a real one: thickest at 30 % of the chord, round in front, sharp behind.
 */
const CHORD = [[0.3], [0.06, 0.28, 0.62], [0.012, 0.05, 0.13, 0.27, 0.45, 0.7, 0.88]];
export class Wing {
    /** rough = [places y that are enough for the core, for the level detail] */
    constructor(stations, { bend = 0.012, rough } = {}) { this.list = stations.map(([y, f, l, z = 0, t = l * 0.11, twist = 0]) => [y, f, l, z, t, twist]); this.bend = bend; this.rough = rough; }
    at(y) {
        const { list } = this, i = clamp(list.findIndex((p) => p[0] >= y), 1, list.length - 1), [a, b] = [list[i - 1], list[i]];
        return lerp(a, b, clamp((y - a[0]) / (b[0] - a[0]))).slice(1);
    }
    /** Place at y and at a share of the chord from the front; up = 1 on the upper side, -1 on the lower one, 0 = inside. tip = [share of the chord, of the thickness] left there. */
    point(y, c, up = 1, tip = [1, 1]) {
        const [f, l, z, t, twist] = this.at(y), q = 0.5 + (c - 0.5) * tip[0], half = max(0.05, 5 * t * tip[1] * (0.2969 * sqrt(c) - 0.126 * c - 0.3516 * c ** 2 + 0.2843 * c ** 3 - 0.1036 * c ** 4)), x = (0.25 - q) * l, h = this.bend * l * 4 * q * (1 - q) + up * half;
        return [f - 0.25 * l + x * cos(twist) + h * sin(twist), y, z + h * cos(twist) - x * sin(twist)];
    }
    normal(y, c, up = 1) { const d = 0.01, a = sub(this.point(y, min(1, c + d), up), this.point(y, max(0, c - d), up)), b = sub(this.point(y + 0.05, c, up), this.point(y - 0.05, c, up)), n = norm(cross(a, b)); return n[2] * up < 0 ? scale(n, -1) : n; }
    /** Places [point, normal] along a line through [y, share of the chord]. */
    line(points, up = 1, step = 6) {
        const list = points.slice(1).flatMap((q, i) => { const p = points[i], n = max(1, ceil(abs(q[0] - p[0]) / step), ceil(abs(q[1] - p[1]) / 0.16)); return Array.from({ length: n }, (_, k) => lerp(p, q, k / n)); });
        return [...list, points.at(-1)].map(([y, c]) => [this.point(y, c, up), this.normal(y, c, up)]);
    }
    /**
     * low = paint of the lower side, nose = of the front edge; tip: false = cut off straight. surfaces = [{ name, from, to, hinge, drop, mat }]: flaps and rudders behind
     * the hinge (share of the chord), each a part of its own that turns around it; drop = how far it hangs down. plain = blades of rotors: no finer from near.
     * 8 per station / 16 / 32, twice that for a surface
     */
    draw(m, mat, { low = mat, nose = mat, tip = true, plain = false, surfaces = [], from = this.list[0][0], to = this.list.at(-1)[0] } = {}) {
        const inside = (a, b, level = 1) => [a, ...(this.rough?.[level] ?? this.list.map((p) => p[0])).filter((y) => y > a + 0.05 && y < b - 0.05), b], sorted = [...surfaces].sort((a, b) => a.from - b.from), spans = [];
        let last = from;
        for (const s of sorted) { if (s.from > last + 0.05) spans.push({ from: last, to: s.from }); spans.push({ from: s.from, to: s.to, hinge: s.hinge }); last = s.to; }
        if (last < to - 0.05) spans.push({ from: last, to });
        // The profile runs from the rear edge over the upper side to the front and back below; the last facet closes it behind.
        const profile = (level, rear) => { const cs = CHORD[level].filter((c) => c < rear - 0.04); return [[rear, 1], ...[...cs].reverse().map((c) => [c, 1]), [0, 1], ...cs.map((c) => [c, -1]), ...(level ? [[rear, -1]] : [])]; };
        const ends = tip ? [[], [[0.5, [0.94, 0.4]]], [[0.32, [0.98, 0.84]], [0.58, [0.9, 0.3]]]] : [[], [], []];
        const main = (level, rear, a, b, stations = level) => {
            const list = profile(level, rear), lots = inside(a, b, stations).map((y) => list.map(([c, up]) => this.point(y, c, up)));
            if (b > to - 0.05) for (const [dy, cut] of ends[level]) lots.push(list.map(([c, up]) => { const p = this.point(to, c, up, cut); return [p[0], p[1] + dy * this.at(to)[3], p[2]]; }));
            const mats = (r, c) => { const [p, q] = [list[c], list[(c + 1) % list.length]]; return level && c === list.length - 1 ? (rear < 1 ? S.gap : mat) : max(p[0], q[0]) < 0.08 ? nose : p[1] > 0 && q[0] <= p[0] ? mat : low; };
            m.loft(lots, mat, { crease: 45, mats, caps: false });
            lid(m, lots[0], -1, mat);
            lid(m, lots.at(-1), 1, mat);
        };
        m.core(() => main(0, 1, from, to));
        m.detail(() => { for (const s of spans) { const near = (level, stations = level) => () => main(level, s.hinge ?? 1, s.from, s.to, stations); plain ? (this.rough ? m.level(near(1), near(1, 2)) : near(1)()) : m.level(near(1), near(2)); } });
        for (const s of sorted) this.surface(m, s, mat, low, inside);
        return m;
    }
    surface(m, { name, from, to, hinge, drop = 0, mat: own, gap = 0.16 }, mat, low, inside) {
        const middle = (from + to) / 2, axis = sub(this.point(to, hinge, 0), this.point(from, hinge, 0));
        onPart(m, name, { pivot: this.point(middle, hinge, 0) }, () => m.detail(() => {
            const draw = (level) => () => {
                const cs = CHORD[level].filter((c) => c > hinge + 0.06), at = (y) => { const l = this.at(y)[1], h = hinge + (gap + 0.1) / l; return [[1, 1], ...[...cs].reverse().map((c) => [c, 1]), [h + 0.03, 1], [h, 0.5], [h, -0.5], [h + 0.03, -1], ...cs.map((c) => [c, -1]), [1, -1]]; };
                const lots = inside(from + gap / 2, to - gap / 2).map((y) => at(y).map(([c, up]) => this.point(y, c, up))), half = cs.length + 1;
                m.loft(lots, mat, { crease: 45, mats: (r, c) => (c <= half ? own ?? mat : own ?? low) });
            };
            const p = this.point(middle, hinge, 0), z = norm(axis), y = norm(cross(z, [1, 0, 0])), turned = axesMat(cross(y, z), y, z);
            m.push().move(...p).mul(turned).rotZ(-drop).mul(transposed(turned)).move(...scale(p, -1));
            m.level(draw(1), draw(2)).pop();
        }));
    }
}
export { M, S, cover, rings };
