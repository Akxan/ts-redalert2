// Larger building blocks: roofs, masts and cranes, hulls and wings, trees and rocks. Units as in kit.mjs.
import { K, M, S } from './kit.mjs';
import { circle } from './Model.mjs';
import { TAU, add, clamp, cross, length, norm, scale, sub } from './math.mjs';
import { hash, noise3 } from './noise.mjs';

export const oct = (x, y, r, n = 8, turn = 0.5) => circle(x, y, r, n, turn);

// ---------------------------------------------------------------- roofs and signs
// Arched roof of a hall between a0..a1 across and b0..b1 along the axis ('x' or 'y'). 60
export function vault(m, axis, a0, a1, b0, b1, z, h, mat, { n = 8, ...opt } = {}) {
    const arch = Array.from({ length: n + 1 }, (_, i) => { const q = (Math.PI * i) / n; return [(a0 + a1) / 2 - (Math.cos(q) * (a1 - a0)) / 2, z + Math.sin(q) * h]; });
    return m.extrude(axis, arch, b0, b1, mat, { crease: 40, ...opt });
}
// Onion dome with ball and spike. 320
export function onion(m, x, y, z, r, h, mat, { n = 16, tip = S.yellow } = {}) {
    const shape = [[0.72, 0], [0.92, 0.08], [1, 0.2], [0.95, 0.35], [0.76, 0.5], [0.45, 0.64], [0.2, 0.78], [0.06, 1]];
    m.lathe(x, y, shape.map(([a, b]) => [a * r, z + b * h]), mat, { smooth: true, n, open: true });
    m.ball(x, y, z + h, r * 0.07 + 0.6, tip, { n: 6, rows: 4 });
    return m.rod([x, y, z + h], [x, y, z + h + r * 0.4], 0.35 + r * 0.012, tip, { n: 5 });
}
// Star standing upright, raised in the middle, to be seen from `yaw` and from behind. 40
export function star(m, x, y, z, r, mat = S.house, yaw = Math.PI / 4) {
    const p = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i & 1 ? r * 0.42 : r; return [0, q * Math.sin(a), q * Math.cos(a)]; });
    m.push().move(x, y, z).rotZ(yaw);
    for (const s of [1, -1]) for (let i = 0; i < 10; i++) { const [a, b] = [p[i], p[(i + 1) % 10]], n = cross(sub(a, [s * r * 0.16, 0, 0]), sub(b, a)); m.poly([[s * r * 0.16, 0, 0], a, b], n[0] * s > 0 ? n : scale(n, -1), mat); }
    return m.pop();
}

// ---------------------------------------------------------------- lattices and cranes
// Four bars with diagonals between them as see-through cards; `at(i, t)` = corner i (0..3) at the share t of the length.
function cage(m, at, mat, card, r) {
    for (let i = 0; i < 4; i++) m.beam(at(i, 0), at(i, 1), r * 2, r * 2, mat);
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4, pts = [at(i, 0), at(j, 0), at(j, 1), at(i, 1)], l = length(sub(pts[3], pts[0])), w = Math.max(length(sub(pts[1], pts[0])), length(sub(pts[2], pts[3])));
        m.poly(pts, cross(sub(pts[1], pts[0]), sub(pts[3], pts[0])), card, [[0, 0], [0, w], [l, w], [l, 0]], [l, w]);
    }
    return m;
}
// Lattice beam from a to b, w wide. 56, however long
export function lattice(m, a, b, w, mat = S.steel, { card = M.truss('steel:4.4'), r = 0.4 } = {}) {
    const d = norm(sub(b, a)), side = norm(Math.abs(d[2]) < 0.95 ? cross([0, 0, 1], d) : [1, 0, 0]), up = cross(d, side);
    return cage(m, (i, t) => add(add(a, scale(sub(b, a), t)), add(scale(side, (i === 0 || i === 3 ? -w : w) / 2), scale(up, (i < 2 ? -w : w) / 2))), mat, card, r);
}
// Upright lattice mast from (x, y, z0) to z1 whose legs stand s0 apart at the foot and s1 at the top. 56 and 24 per frame
export function pylon(m, x, y, z0, z1, s0, s1, mat = S.steel, { card = M.truss('steel:4.4'), r = 0.5, frames = 2 } = {}) {
    const at = (i, t) => { const s = (s0 + (s1 - s0) * t) / 2; return [x + (i === 0 || i === 3 ? -s : s), y + (i < 2 ? -s : s), z0 + (z1 - z0) * t]; };
    cage(m, at, mat, card, r);
    return m.detail(() => { for (let k = 1; k <= frames; k++) for (let i = 0; i < 4; i++) m.beam(at(i, k / (frames + 1)), at((i + 1) % 4, k / (frames + 1)), r * 1.6, r * 1.6, mat); });
}
// Slewing crane. With a name its upper part becomes a part of its own that anim() can swing around z. 400
export function crane(m, x, y, z, yaw, { name, h = 26, len = 46, drop = 20, trolley = 0.85, post = 6, mat = S.yellow, card = M.truss('gold:4'), load } = {}) {
    const top = z + h, now = m.now;
    pylon(m, x, y, z, top, post * 1.3, post, mat, { card });
    if (name) m.part(name, { parent: m.parts[now].name, pivot: [x, y, top] });
    m.push().move(x, y, top).rotZ(yaw);
    m.cyl(0, 0, 0, 1.6, post * 0.9, post * 0.9, S.steelDark, { n: 10 });
    m.box(-4, -3.6, 1.6, 4, 3.6, 8.6, mat, { bevel: 0.8, side: S.glass, front: S.glass });
    lattice(m, [4, 0, 4], [len, 0, 4], 3.4, mat, { card });
    m.box(-17, -2.4, 2.4, -4, 2.4, 4, mat);
    m.box(-19, -3.4, -1.4, -12, 3.4, 4.4, S.concreteDark, { bevel: 0.8 });
    m.beam([0, 0, 8.6], [0, 0, 16], 1.2, 1.2, mat);
    const q = len * trolley;
    m.detail(() => { m.beam([0, 0, 16], [len * 0.8, 0, 6], 0.4, 0.4, S.pipeDark); m.beam([0, 0, 16], [-15, 0, 4.4], 0.4, 0.4, S.pipeDark); m.box(q - 1.6, -2, 1.2, q + 1.6, 2, 2.2, S.steelDark); });
    m.rod([q, 0, 2], [q, 0, 2 - drop], 0.3, S.black, { n: 4 });
    m.box(q - 1.2, -1.2, -drop, q + 1.2, 1.2, 2.6 - drop, S.hazard);
    load?.(m.move(q, 0, -drop));
    m.pop();
    m.now = now;
    return m;
}
// Electric arcs between a and b: `count` pictures that take turns. Creates the animation `name`. 60 per picture
export function arcs(m, name, a, b, { count = 4, seconds = 0.4, amp = 5, steps = 6, r = 0.5, mat = M.light('tesla') } = {}) {
    const now = m.now, parts = [];
    for (let k = 0; k < count; k++) {
        parts.push(`${name}${k}`);
        m.now = now;
        m.part(`${name}${k}`, { parent: m.parts[now].name, casts: false });
        const at = (i) => { const t = i / steps, wide = Math.sin(Math.PI * t) * amp * 2; return a.map((v, j) => v + (b[j] - v) * t + (hash(k * 31 + j, i, m.seed & 255) - 0.5) * wide); };
        m.pipe(Array.from({ length: steps + 1 }, (_, i) => at(i)), r, mat, { n: 4 });
    }
    m.now = now;
    return m.anim(name, { kind: 'frames', parts, seconds });
}

// ---------------------------------------------------------------- ships and aircraft (front = +X)
// Hull of a ship from its plan [[x, half width], ...], stern first; the bow may end in a width of 0.
// z0 = keel, z1 = deck amidships, sheer = how much the deck rises towards the bow. Returns the height of the deck at x. 60 and more
export function hull(m, plan, z0, z1, mat, deck, { water = M.paint('brick:2'), line = 0.32, taper = 0.72, sheer = 0.05, wall = 1.2 } = {}) {
    const top = (x) => z1 + Math.max(0, x) * sheer, bow = plan[plan.length - 1][0];
    const ring = (f) => { const at = ([x, w], s) => { const lean = f < 1 ? (1 - f) * Math.max(0, x / bow) * (z1 - z0) * 0.5 : 0; return [x - lean, s * w * (taper + (1 - taper) * f), z0 + (top(x) - z0) * f]; }; return [...plan.map((p) => at(p, 1)), ...[...plan].reverse().filter((p) => p[1] > 0.01).map((p) => at(p, -1))]; };
    const rows = [ring(0), ring(line), ring(1)];
    m.skin(rows, mat, { crease: 36, mats: (r) => (r ? mat : water), flip: true });
    m.poly(rows[0], [0, 0, -1], water);
    for (let i = 1; i < plan.length; i++) {
        const [[a, u], [b, v]] = [plan[i - 1], plan[i]], pts = [[a, -u, top(a)], [b, -v, top(b)], [b, v, top(b)], [a, u, top(a)]];
        m.poly(v > 0.01 ? pts : [pts[0], pts[1], pts[3]], undefined, deck);
        if (wall) m.both(() => m.beam([a, u - 0.35, top(a) + wall / 2], [b, Math.max(0.2, v - 0.35), top(b) + wall / 2], 0.7, wall, mat));
    }
    return top;
}
// Round body along x from its profile [[x, radius], ...], tail first; wide, high = how much it is squeezed. 40 per step
export function fuselage(m, profile, mat, { y = 0, z = 0, wide = 1, high = 1, n = 10, ...opt } = {}) {
    m.push().move(0, y, z).scale(1, wide, high).rotY(TAU / 4);
    m.lathe(0, 0, profile.map(([x, r]) => [r, x]), mat, { smooth: true, n, ...opt });
    return m.pop();
}
// Flat body with sharp edges between a root and a tip section: wings, tail planes, rotor blades. root, tip = [x behind, x front, y, z]. 12
export function wing(m, root, tip, thick, mat, opt = {}) {
    const [a, b, y0, z0] = root, [c, d, y1, z1] = tip, at = (up) => [[a, y0, z0 + up], [b, y0, z0 + up], [d, y1, z1 + up], [c, y1, z1 + up]], t = thick / 2;
    return m.loft([at(-t), at(t)], mat, { crease: 1, ...opt });
}
// Upright plate: fins and rudders. Foot from x0 to x1 at z0, top at z1, swept back by `sweep`. 12
export function fin(m, x0, x1, y, z0, z1, thick, mat, { sweep = 0, top = 0.7, lean = 0 } = {}) {
    const w = (x1 - x0) * top, at = (s) => [[x0, y + s, z0], [x1, y + s, z0], [x0 - sweep + w, y + s + lean, z1], [x0 - sweep, y + s + lean, z1]];
    return m.loft([at(-thick / 2), at(thick / 2)], mat, { crease: 1 });
}

// ---------------------------------------------------------------- nature
// Smooth limb through points [x, y, z, radius]: bodies, necks, tails and tentacles of animals. 2 n per piece
export function tube(m, points, mat, { n = 7, end = 0.6 } = {}) {
    const way = points.slice(1).map((p, i) => norm(sub(p.slice(0, 3), points[i].slice(0, 3)))), last = points.length - 1, tip = (p, d, k) => [...add(p.slice(0, 3), scale(d, p[3] * end * k)), p[3] * 0.45];
    const list = [tip(points[0], way[0], -1), ...points, tip(points[last], way[last - 1], 1)], dirs = [way[0], way[0], ...way.slice(1).map((d, i) => norm(add(d, way[i]))), way[last - 1], way[last - 1]];
    let side = norm(Math.abs(dirs[0][2]) < 0.9 ? cross([0, 0, 1], dirs[0]) : [0, 1, 0]);
    return m.loft(list.map((p, i) => {
        side = norm(sub(side, scale(dirs[i], side[0] * dirs[i][0] + side[1] * dirs[i][1] + side[2] * dirs[i][2])));
        const up = cross(dirs[i], side);
        return Array.from({ length: n }, (_, k) => { const a = (TAU * (k + 0.5)) / n; return add(p.slice(0, 3), add(scale(side, Math.cos(a) * p[3]), scale(up, Math.sin(a) * p[3]))); });
    }), mat, { crease: 80 });
}
// Branches that fork `depth` times, the last ones are detail. 10 per branch
export function limbs(m, from, way, len, r, depth, mat, { seed = m.seed & 255, spread = 0.75, lift = 0.18 } = {}) {
    const d = norm(way), end = add(from, scale(d, len));
    const branch = () => m.oneSided(() => m.rod(from, end, r, mat, { r1: r * 0.62, n: depth > 1 ? 6 : 4, open: depth > 0, bottom: null }));
    if (!depth) return m.detail(branch);
    branch();
    for (let i = 0; i < (depth > 1 ? 3 : 2); i++) {
        const R = (k) => hash(seed + depth * 17, i * 5 + k, seed) - 0.5;
        limbs(m, end, [d[0] + R(1) * 2 * spread, d[1] + R(2) * 2 * spread, d[2] + R(3) * spread + lift], len * (0.72 + R(4) * 0.2), r * 0.6, depth - 1, mat, { seed: seed * 3 + i + 1, spread, lift });
    }
    return m;
}
// Everything drawn by fn sways, the more the higher it lies between two heights, and is lit as one round body.
function foliage(m, c, R, z0, z1, wind, fn) {
    const before = m.wind, foot = m.at3([c[0], c[1], z0])[2], high = m.at3([c[0], c[1], z1])[2] - foot;
    m.sway((x, y, z) => clamp((z - foot) / high) * wind + 0.08);
    m.lump(c, R, fn, 0.82);
    return m.sway(before);
}
// Crown of a broad-leaved tree around c with the radii R: lumps of leaves inside shells with holes, which make the
// outline ragged from every side. 50 + 24 per lump, the shells as much again (detail)
export function crown(m, c, R, { leaf = M.leaves('leaf:4'), shell = M.leaves('leaf:4.6', { gaps: 0.5 }), lumps = 7, size = 0.5, thick = 1.6, seed = m.seed & 255, wind = 0.5 } = {}) {
    const r = (i, k) => hash(i, k, seed), balls = [[c, R.map((v) => v * 0.72), 0, 8, 4]];
    // Spread over a ball like the seeds of a sunflower, the lowest part left out.
    for (let i = 0; i < lumps; i++) {
        const z = 1 - (1.6 * (i + 0.5)) / lumps, a = i * 2.39996 + seed, q = Math.sqrt(1 - z * z), k = size * (0.84 + r(i, 1) * 0.34), far = 1 - k * 0.86;
        balls.push([[c[0] + Math.cos(a) * q * R[0] * far, c[1] + Math.sin(a) * q * R[1] * far, c[2] + z * R[2] * far], R.map((v) => v * k), r(i, 2) * 6, 6, 3]);
    }
    const put = (grow, mat) => { for (const [at, size3, turn, n, rows] of balls) m.push().move(...at).rotZ(turn).scale(...size3.map((v) => v + grow)).ball(0, 0, 0, 1, mat, { n, rows }).pop(); };
    return foliage(m, c, R, c[2] - R[2], c[2] + R[2], wind, () => { put(0, leaf); m.detail(() => m.oneSided(() => put(thick, shell))); });
}
// Conifer: tiers of branches with a ragged rim around a trunk. h = height, w = radius of the lowest tier. 20 per tier, 20 more as detail
export function conifer(m, h, w, { x = 0, y = 0, tiers = 6, from = 0.14, leaf = M.leaves('conifer:3.6', { fringe: 3 }), shell = M.leaves('conifer:4.8', { gaps: 0.42, fringe: 4 }), bark = M.paint('wood:2.8', { grain: 0.4, spread: 3 }), n = 9, seed = m.seed & 255, wind = 0.4 } = {}) {
    m.cyl(x, y, 0, h * (from + 0.12), h * 0.034, h * 0.026, bark, { n: 6 });
    return foliage(m, [x, y, h * 0.5], [w, w, h * 0.6], 0, h, wind, () => {
        const tall = (h * (1 - from)) / tiers;
        for (let i = 0; i < tiers; i++) {
            const t = i / tiers, z = h * from + i * tall, R = w * (1 - t) ** 0.85 + 1, top = i === tiers - 1 ? tall * 1.15 : tall * 1.75, turn = hash(i, 1, seed) * 6, lean = (k) => (hash(i, k, seed) - 0.5) * w * 0.1;
            const tier = (grow, mat, drop) => m.lathe(x + lean(2), y + lean(3), [[R + grow, z - drop], [R * 0.52 + grow * 0.7, z + top * 0.42], [i === tiers - 1 ? 0 : R * 0.16, z + top]], mat, { n, from: turn, to: turn + TAU, open: true, bottom: null, smooth: true });
            m.oneSided(() => tier(0, leaf, 0));
            m.detail(() => m.oneSided(() => tier(1.3, shell, 1)));
        }
    });
}
// Boulder with flat facets, half sunk into the ground. 50
export function boulder(m, x, y, z, r, { seed = 1, mat = M.paint('stone:4.4', { grain: 0.3, spread: 2 }), n = 7, high = 0.8 } = {}) {
    const ring = (up, wide) => Array.from({ length: n }, (_, k) => { const a = (TAU * (k + hash(k, up * 9, seed) * 0.5)) / n, q = r * wide * (0.78 + noise3(Math.cos(a) * 2 + seed * 7, Math.sin(a) * 2, up * 3) * 0.5); return [x + Math.cos(a) * q, y + Math.sin(a) * q, z + r * high * up]; });
    return m.loft([ring(-0.3, 0.9), ring(0.28, 1), ring(0.72, 0.74), ring(0.98, 0.3)], mat, { crease: 12 });
}
export { K, M, S };
