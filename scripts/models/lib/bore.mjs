// Real openings in what is drawn already: hatches, engine rooms, bores and doors.
//
//   bore(m, circle(0, 0, 2.2, 14, 0), -0.6, 0.4)
//
// Everything of the current part that lies inside the convex outline [[x, y], ...] of the present frame and between the heights
// low and high is cut out. For the level core nothing changes: weak devices and shadows do not need the hole.
import { add, cross, det, dot, length, norm, scale, sub } from './math.mjs';

const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
const between = (a, b, t) => ({ P: mix(a.P, b.P, t), L: mix(a.L, b.L, t), N: norm(mix(a.N, b.N, t)), T: mix(a.T, b.T, t), w: a.w + (b.w - a.w) * t });
// Splits a convex polygon by a line: [what lies outside, what lies inside].
function split(poly, d) {
    const out = [], inside = [], far = poly.map(d);
    poly.forEach((p, i) => {
        const j = (i + 1) % poly.length, a = far[i], b = far[j];
        if (a >= -1e-7) inside.push(p);
        if (a <= 1e-7) out.push(p);
        if ((a > 1e-7 && b < -1e-7) || (a < -1e-7 && b > 1e-7)) { const q = between(p, poly[j], a / (a - b)); inside.push(q); out.push(q); }
    });
    return [out, inside];
}
const area = (poly) => { let n = [0, 0, 0]; for (let i = 1; i + 1 < poly.length; i++) n = add(n, cross(sub(poly[i].P, poly[0].P), sub(poly[i + 1].P, poly[0].P))); return n; };
const large = (poly) => poly.length > 2 && length(area(poly)) > 2e-4;

// ---------------------------------------------------------------- pieces of one plane taken together
// Corners at the same place have the same name.
const nameOf = (P) => P.map((v) => Math.round(v * 1e3 + 0.371)).join(' ');
// Neighbouring triangles of a face that lie in one plane and share material, normals and pattern along their edge: lists of their numbers.
function planesOf(f) {
    const names = f.pts.map(nameOf), across = new Map(), group = f.tris.map(() => -1), out = [];
    f.tris.forEach((tri, t) => tri.forEach((a, i) => { const b = tri[(i + 1) % 3], key = names[a] < names[b] ? `${names[a]}|${names[b]}` : `${names[b]}|${names[a]}`; if (!across.has(key)) across.set(key, []); across.get(key).push([t, a, b]); }));
    const next = f.tris.map(() => []), same = (a, b) => dot(f.nrm[a], f.nrm[b]) > 0.9998 && Math.hypot(f.uv[a][0] - f.uv[b][0], f.uv[a][1] - f.uv[b][1]) < 0.02;
    for (const list of across.values()) if (list.length === 2) {
        const [[t, a, b], [q, c, d]] = list, [e, g] = names[a] === names[c] ? [c, d] : [d, c];
        if (f.mats[t] === f.mats[q] && same(a, e) && same(b, g)) { next[t].push(q); next[q].push(t); }
    }
    f.tris.forEach((tri, first) => {
        if (group[first] >= 0) return;
        const p = f.pts[tri[0]], n = norm(cross(sub(f.pts[tri[1]], p), sub(f.pts[tri[2]], p))), list = [first];
        group[first] = out.length;
        for (let i = 0; i < list.length; i++) for (const q of next[list[i]]) if (group[q] < 0 && f.tris[q].every((c) => Math.abs(dot(sub(f.pts[c], p), n)) < 0.003)) { group[q] = out.length; list.push(q); }
        out.push(list);
    });
    return out;
}
// Rings of names around polygons that lie side by side in one plane, holes turn the other way round; null if they do not close.
function ringsOf(polys, at, xy) {
    const edges = new Map(), from = new Map();
    for (const poly of polys) {
        const list = poly.map(({ P }) => nameOf(P)).filter((k, i, all) => k !== all[(i + 1) % all.length]);
        list.forEach((p, i) => {
            const q = list[(i + 1) % list.length], [x0, y0] = xy.get(p), [x1, y1] = xy.get(q), dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, on = [];
            for (const [k, [x, y]] of xy) { const t = (x - x0) * dx + (y - y0) * dy; if (k !== p && k !== q && t > 0 && t < l2 && Math.abs((x - x0) * dy - (y - y0) * dx) < 1e-3 * Math.sqrt(l2)) on.push([t, k]); }
            [p, ...on.sort((a, b) => a[0] - b[0]).map((e) => e[1]), q].forEach((b, j, line) => { if (j && !edges.delete(`${b}|${line[j - 1]}`)) edges.set(`${line[j - 1]}|${b}`, [line[j - 1], b]); });
        });
    }
    for (const [p, q] of edges.values()) from.set(p, [...(from.get(p) ?? []), q]);
    const rings = [], turn = (p, c, q) => { const [a, b, d] = [p, c, q].map((k) => xy.get(k)), u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - b[0], d[1] - b[1]]; return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); };
    while (from.size) {
        const ring = [[...from.keys()].find((k) => from.get(k).length === 1) ?? from.keys().next().value];
        for (let c = ring[0], before = null; ;) {
            const ways = from.get(c);
            if (!ways) return null;
            // Where rings touch each other each goes on around what lies to its left.
            const next = before === null || ways.length === 1 ? ways[0] : ways.reduce((a, b) => (turn(before, c, b) > turn(before, c, a) ? b : a));
            if (ways.length === 1) from.delete(c); else ways.splice(ways.indexOf(next), 1);
            [before, c] = [c, next];
            if (c === ring[0]) break;
            ring.push(c);
        }
        rings.push(ring);
    }
    return rings;
}
const turned = ([ax, ay], [bx, by], [cx, cy]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const around = (ring) => ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
// Joins the holes to the ring around them by the shortest cuts that cross nothing.
function joined(outer, holes) {
    let ring = outer;
    const crosses = (a, b, c, d) => { const s = (p, q, r) => { const v = turned(p, q, r); return Math.abs(v) < 1e-9 ? 0 : Math.sign(v); }; return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
    for (const hole of holes) {
        const walls = [ring, ...holes].flatMap((list) => list.map((p, i) => [p, list[(i + 1) % list.length]])), ways = ring.flatMap((p, i) => hole.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1]), i, j])).sort((a, b) => a[0] - b[0]);
        const best = ways.find(([, i, j]) => !walls.some(([a, b]) => crosses(ring[i], hole[j], a, b)));
        if (!best) return null;
        const [, i, j] = best;
        ring = [...ring.slice(0, i + 1), ...hole.slice(j), ...hole.slice(0, j + 1), ...ring.slice(i)];
    }
    return ring;
}
const isSame = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1e-6;
// Height of a triangle over its longest side as a share of that side; below 0 = it lies the wrong way round.
const width = (a, b, c) => turned(a, b, c) / Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2));
// Swaps the diagonals of neighbouring triangles as long as that makes the thinner of the two wider.
function widened(ring, triangles) {
    const first = ring.map((p) => ring.findIndex((q) => isSame(p, q))), out = triangles.map((tri) => tri.map((c) => first[c])), at = (...list) => width(...list.map((c) => ring[c]));
    for (let round = 0, isDone = false; !isDone && round < 12; round++) {
        const across = new Map(), changed = new Set();
        out.forEach((tri, t) => tri.forEach((a, i) => { const b = tri[(i + 1) % 3], key = a < b ? `${a} ${b}` : `${b} ${a}`; if (!across.has(key)) across.set(key, []); across.get(key).push([t, a, b, tri[(i + 2) % 3]]); }));
        for (const list of across.values()) {
            if (list.length !== 2 || list.some(([t]) => changed.has(t))) continue;
            const [[t, a, b, c], [q, , , d]] = list;
            if (Math.min(at(a, d, c), at(d, b, c)) <= Math.min(at(a, b, c), at(b, a, d)) * 1.02 + 1e-9) continue;
            out[t] = [a, d, c]; out[q] = [d, b, c];
            changed.add(t).add(q);
        }
        isDone = !changed.size;
    }
    return out;
}
// Triangles of a ring that turns left and may touch itself: always the widest ear, or null.
function clipped(ring) {
    const at = ring.map((_, i) => i), out = [];
    while (at.length > 2) {
        let best = -1, most = 0;
        at.forEach((_, i) => {
            const [a, b, c] = [at[(i + at.length - 1) % at.length], at[i], at[(i + 1) % at.length]].map((k) => ring[k]), quality = turned(a, b, c) < 1e-5 ? 0 : width(a, b, c);
            if (quality <= most || at.some((k) => { const p = ring[k]; return ![a, b, c].some((q) => isSame(p, q)) && turned(a, b, p) > -1e-6 && turned(b, c, p) > -1e-6 && turned(c, a, p) > -1e-6; })) return;
            best = i; most = quality;
        });
        if (best < 0) return null;
        out.push([at[(best + at.length - 1) % at.length], at[best], at[(best + 1) % at.length]]);
        at.splice(best, 1);
    }
    return widened(ring, out);
}

// The faces of `f` that consist of these groups { polys, mat } of polygons in one plane each, with as few triangles as they need.
function rebuilt(f, groups) {
    const plans = groups.map(({ polys }) => {
        const n = norm(area(polys.reduce((a, b) => (length(area(a)) > length(area(b)) ? a : b)))), a = norm(Math.abs(n[2]) < 0.9 ? cross([0, 0, 1], n) : cross([1, 0, 0], n)), b = cross(n, a), at = new Map(), flat = (P) => [dot(P, a), dot(P, b)];
        const list = polys.map((poly) => (dot(area(poly), n) < 0 ? [...poly].reverse() : poly));
        for (const poly of list) for (const c of poly) if (!at.has(nameOf(c.P))) at.set(nameOf(c.P), c);
        const xy = new Map([...at].map(([k, c]) => [k, flat(c.P)])), rings = ringsOf(list, at, xy);
        // A corner halfway along a straight line, where pattern and normals change evenly, is none.
        const isNeeded = (p, c, q) => { const [A, C, B] = [p, c, q].map((k) => at.get(k)), way = sub(B.P, A.P), l = length(way), t = l > 1e-6 ? dot(sub(C.P, A.P), way) / (l * l) : 0; if (t <= 0 || t >= 1) return true; const M = between(A, B, t); return length(sub(M.P, C.P)) > 5e-4 || dot(M.N, C.N) < 0.9996 || Math.hypot(M.T[0] - C.T[0], M.T[1] - C.T[1]) > 0.02; };
        const bare = rings?.map((ring) => { const out = [...ring]; for (let i = 0; i < out.length && out.length > 3;) { if (isNeeded(out[(i + out.length - 1) % out.length], out[i], out[(i + 1) % out.length])) i++; else { out.splice(i, 1); i = Math.max(0, i - 1); } } return out; });
        return { at, flat, list, rings, bare };
    });
    // A corner on the edge of a neighbour becomes a corner of the neighbour too, or light would shine through the crack.
    const corners = new Map(plans.flatMap(({ at, list, bare }) => (bare ? bare.flat() : list.flat().map((c) => nameOf(c.P))).map((k) => [k, at.get(k)])));
    const grid = [...corners];
    const full = (ring) => ring.flatMap((p, i) => {
        const q = ring[(i + 1) % ring.length], way = sub(q.P, p.P), l2 = dot(way, way);
        if (l2 < 1e-10) return [];
        const on = [];
        for (const [, { P }] of grid) { const v = sub(P, p.P), t = dot(v, way) / l2; if (t > 1e-4 && t < 1 - 1e-4 && dot(v, v) - t * t * l2 < 1e-6) on.push(t); }
        return [p, ...on.sort((a, b) => a - b).filter((t, k, all) => !k || t - all[k - 1] > 1e-4).map((t) => between(p, q, t))];
    });
    const shape = { pts: [], nrm: [], uv: [], sway: [], tris: [], mats: [], steps: undefined, level: Math.max(1, f.level), small: true }, outlines = [], places = [];
    const put = (list, triangles, mat) => {
        const first = shape.pts.length;
        for (const c of list) { shape.pts.push(c.P); shape.nrm.push(c.N); shape.uv.push(c.T); shape.sway.push(c.w); places.push(c.L); }
        for (const [i, j, k] of triangles) if (length(cross(sub(list[j].P, list[i].P), sub(list[k].P, list[i].P))) > 1e-5) { shape.tris.push([first + i, first + j, first + k]); shape.mats.push(mat); }
    };
    // The rings filled in, or null where that does not work out
    const filled = ({ at, flat, bare }) => {
        if (!bare) return null;
        const rings = bare.map((ring) => full(ring.map((k) => at.get(k)))).map((list) => list.map((c) => Object.assign(flat(c.P), { c }))), outer = rings.filter((r) => around(r) > 0), holes = rings.filter((r) => around(r) <= 0), out = [];
        const holds = (ring, [x, y]) => ring.reduce((odd, [x0, y0], i) => { const [x1, y1] = ring[(i + 1) % ring.length]; return (y0 > y) !== (y1 > y) && x < x0 + ((y - y0) / (y1 - y0)) * (x1 - x0) ? !odd : odd; }, false);
        for (const ring of outer) {
            const all = joined(ring, outer.length === 1 ? holes : holes.filter((h) => holds(ring, h[0]))), triangles = all && clipped(all);
            if (!triangles) return null;
            out.push([all.map((p) => p.c), triangles]);
        }
        return out;
    };
    plans.forEach((plan, g) => {
        const size = plan.list.reduce((sum, poly) => sum + length(area(poly)), 0), found = filled(plan), got = found?.reduce((sum, [list, triangles]) => sum + triangles.reduce((s, [i, j, k]) => s + length(cross(sub(list[j].P, list[i].P), sub(list[k].P, list[i].P))), 0), 0);
        if (found && Math.abs(got - size) < 1e-3 + size * 1e-3) for (const [list, triangles] of found) { outlines.push(list); put(list, triangles, groups[g].mat); }
        // Otherwise every polygon by itself: a fan around its middle meets every corner on its edges. A triangle without such corners stays one, or every further cut would make three of it.
        else for (const poly of plan.list) { const list = full(poly); if (list.length === 3) { outlines.push(list); put(list, [[0, 1, 2]], groups[g].mat); continue; } const q = 1 / list.length, sum = (key) => list.reduce((s, c) => s.map((v, i) => v + c[key][i] * q), list[0][key].map(() => 0)); outlines.push(list); put([...list, { P: sum('P'), L: sum('L'), N: norm(sum('N')), T: sum('T'), w: list.reduce((s, c) => s + c.w * q, 0) }], list.map((_, i) => [list.length, i, (i + 1) % list.length]), groups[g].mat); }
    });
    return { shape, outlines, places };
}

/**
 * The same cut for those who need what is cut out, such as a door or a pane. Returns faces that are not in the model any more, each with the place
 * of its corners in the present frame `places` and with its outlines: corners with P = place in the model, L = place in the present frame, N = normal.
 * only(face) = what is cut at all.
 */
export function cut(m, outline, low = -0.5, high = 0.5, { parts = [m.now], from = 0, only = () => true } = {}) {
    const F = m.frame, D = det(F), I = [[0, 1, 2], [4, 5, 6], [8, 9, 10]].map((r) => r.map((k) => F[k]));
    const [r0, r1, r2] = I, inv = [cross(r1, r2), cross(r2, r0), cross(r0, r1)].map((c) => scale(c, 1 / D));
    const local = (p) => { const q = [p[0] - F[3], p[1] - F[7], p[2] - F[11]]; return [0, 1, 2].map((k) => inv[0][k] * q[0] + inv[1][k] * q[1] + inv[2][k] * q[2]); };
    const turn = outline.reduce((s, p, i) => { const q = outline[(i + 1) % outline.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    const sides = outline.map((p, i) => { const q = outline[(i + 1) % outline.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (-(q[1] - p[1]) / l) * turn, ny = ((q[0] - p[0]) / l) * turn; return ({ L }) => (L[0] - p[0]) * nx + (L[1] - p[1]) * ny; });
    const box = [0, 1].map((k) => [Math.min(...outline.map((p) => p[k])), Math.max(...outline.map((p) => p[k]))]), taken = [];
    for (const f of m.faces.slice(from)) {
        if (!parts.includes(f.part) || f.until === 0 || !only(f)) continue;
        const L = f.pts.map(local), misses = (tri) => [0, 1].some((k) => tri.every((c) => L[c][k] <= box[k][0]) || tri.every((c) => L[c][k] >= box[k][1])) || tri.every((c) => L[c][2] < low) || tri.every((c) => L[c][2] > high);
        if (f.tris.every(misses)) continue;
        const outside = [], inside = [];
        for (const group of planesOf(f)) {
            const out = [], within = [], mat = f.mats[group[0]];
            for (const t of group) {
                const tri = f.tris[t], whole = tri.map((c) => ({ P: f.pts[c], L: L[c], N: f.nrm[c], T: f.uv[c], w: f.sway[c] })), pieces = [];
                let rest = whole;
                if (!misses(tri)) for (const d of sides) { const [beyond, left] = split(rest, d); if (large(beyond)) pieces.push(beyond); rest = left; if (!large(rest)) break; }
                if (misses(tri) || !large(rest)) { out.push(whole); continue; }
                within.push(rest);
                out.push(...pieces);
            }
            if (out.length) outside.push({ polys: out, mat });
            if (within.length) inside.push({ polys: within, mat });
        }
        if (!inside.length) continue;
        const left = rebuilt(f, outside).shape, { shape, ...found } = rebuilt(f, inside);
        taken.push({ ...f, ...shape, ...found });
        if (f.level === 0) { m.faces.push({ ...f, ...left }); f.until = 0; }
        else Object.assign(f, left);
    }
    return taken;
}
/** Returns the number of faces that were cut. */
export const bore = (...cutting) => cut(...cutting).length;
