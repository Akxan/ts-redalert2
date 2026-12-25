// Pieces that several vehicles of the blue side share and the kit does not have: louvred walls, plain skirts, launchers in a housing, racks of tube and what
// crews carry in them. Sizes in units, 1 m = 8. The numbers behind the comments are triangles core / detail / fine.
import { S, bore, facing, lod, onto, shell, small, tiny, upon } from '../lib/gear.mjs';
import { A, U } from '../lib/allied.mjs';
import { add, lerp, norm, scale } from '../lib/math.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const rect = (w, h) => (k) => [[-w / 2 - k, -h / 2 - k], [w / 2 + k, -h / 2 - k], [w / 2 + k, h / 2 + k], [-w / 2 - k, h / 2 + k]];

// ---------------------------------------------------------------- hull
/** Opening with slats that lead air or exhaust out of a wall drawn before: middle, width, height; slats hang down like eaves. 0 / 50 / 80 for five */
export function louvres(m, side, x, y, z, w, h, { slats = Math.round(h / 0.7), deep = 1.4, mat = A.armour, frame = mat, exhaust = false } = {}) {
    return onto(m, side, x, y, z, () => {
        const plan = rect(w, h), step = h / slats;
        m.detail(() => bore(m, plan(-0.02), -0.6, 0.6));
        small(m, () => {
            shell(m, plan, [[0.34, -0.05], [0.26, 0.2], [0, 0.2], [0, -deep]], frame, { crease: 5, mats: (r) => (r === 2 ? S.gloom : frame) });
            m.poly(plan(0).map(([a, b]) => [a, b, -deep]), [0, 0, 1], S.gloom);
            for (let i = 0; i < slats; i++) {
                const v = -h / 2 + step * (i + 0.12), line = (q, d) => [[-w / 2, v + q, d], [w / 2, v + q, d]], [a, b] = line(0, 0.14), [d, c] = line(step * 0.83, -0.5), [e, f] = line(-0.09, 0.1);
                m.poly([a, b, c, d], [0, 0.8, 1], mat).poly([a, b, c, d], [0, -0.8, -1], S.gloom);
                m.fine(() => m.poly([e, f, b, a], [0, 0, 1], S.bright));
            }
        });
        if (exhaust) m.point('exhaust', 0, 0, 0.4);
    });
}
/**
 * Skirt of plain plates along X, outside of a fender: one calm field per plate, the first and the last cut away at the belt. lost(i) = gone, bent(i) = angle by which it hangs
 * askew. 8 / 16 / 40 per plate
 */
export function plates(m, { x0, x1, y, z0, z1, n = 6, t = 0.18, cut = 1.6, mat = S.team, lost = () => false, bent = () => 0 }) {
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
        if (lost(i)) continue;
        const a = x0 + i * w + 0.07, b = a + w - 0.14, p = i ? 0.3 : cut, q = i < n - 1 ? 0.3 : cut, edge = [[a, z1], [a, z0 + p], [a + p, z0], [b - q, z0], [b, z0 + q], [b, z1]], k = bent(i), mid = (a + b) / 2;
        const ring = (list, d) => list.map(([x, z]) => [x, d, z]), inner = edge.map(([x, z]) => [x + (x < mid ? 0.07 : -0.07), z + (z < z1 ? 0.07 : 0)]);
        m.push();
        if (k) m.move(mid, y, z1).rotX(k).rotY(k * 0.4).move(-mid, -y, -z1);
        m.core(() => m.poly(ring(edge, y + t), [0, 1, 0], mat));
        m.detail(() => m.level(() => m.extrude('y', edge, y, y + t, mat), () => { m.skin([ring(edge, y), ring(edge, y + t - 0.05), ring(inner, y + t)], mat, { crease: 5 }); m.poly(ring(inner, y + t), [0, 1, 0], mat).poly(ring(edge, y), [0, -1, 0], mat); }));
        U.studs(m, [a + 0.6, y + t, z1 - 0.45], [b - 0.6, y + t, z1 - 0.45], 2, [0, 1, 0], 0.14);
        m.pop();
    }
    return m;
}
/** Housing of a drive or of an idler that carries the wheel at c = { x, z } (as G.track returns them), from the wall of the hull at y0 out to y1. 0 / 14 / 60 */
export const hub = (m, { x, z }, r, y0, y1, mat = A.castDark) => small(m, () => m.push().move(x, y0, z).rotX(-RIGHT) && m.level(() => m.lathe(0, 0, [[r, 0], [r * 0.8, y1 - y0]], mat, { n: 7 }), () => m.lathe(0, 0, [[r, 0], [r * 0.96, (y1 - y0) * 0.6], [r * 0.6, y1 - y0]], mat, { n: 12 })) && m.pop());
/** Lamp for driving in the dark: hooded, with a slit; stands on a plate 0.75 below its middle. 0 / 0 / 52 */
export function nightLamp(m, x, y, z) {
    return tiny(m, () => { m.push().move(x, y, z).rotY(RIGHT); m.round(0.45, (n) => m.lathe(0, 0, [[0.2, -0.55], [0.46, -0.2], [0.5, 0.1], [0.34, 0.34]], S.fitting, { n: n + 1, bottom: null, smooth: true })); m.box(-0.08, -0.34, 0.2, 0.08, 0.34, 0.36, S.optic); m.pop(); m.box(x - 0.2, y - 0.12, z - 0.76, x + 0.1, y + 0.12, z - 0.3, S.fitting); });
}
/** Two lugs with a shackle on their pin, on a wall that looks to `side`: here a tow rope takes hold. 0 / 0 / 66 */
export function shackle(m, side, x, y, z, { mat = S.fitting, up = false } = {}) {
    return tiny(m, () => onto(m, side, x, y, z, () => {
        for (const s of [-1, 1]) m.extrude('x', [[-0.55, -0.05], [0.55, -0.05], [0.36, 0.9], [-0.36, 0.9]], s * 0.34 - 0.13, s * 0.34 + 0.13, mat);
        const d = up ? 1 : -1, bow = (list) => list.map(([a, b, c]) => [a, b * d, c]);
        m.pipe(bow([[-0.56, 0, 0.55], [-0.62, 0.6, 0.75], [0, 1.25, 0.95], [0.62, 0.6, 0.75], [0.56, 0, 0.55]]), 0.16, mat, { n: 4 }).rod([-0.76, 0, 0.55], [0.76, 0, 0.55], 0.13, S.bright, { n: 5 });
    }));
}

// ---------------------------------------------------------------- turret
/** Six smoke launchers in one housing; yaw = where it points. 10 / 42 / 150 */
export function launcher(m, x, y, z, { yaw = 0.7, up = 0.5, mat = A.sheet } = {}) {
    m.push().move(x, y, z).rotZ(yaw).rotY(-up);
    m.core(() => m.box(-0.9, -1.5, -0.8, 0.9, 1.5, 0.9, mat));
    small(m, () => {
        m.extrude('y', [[-0.9, -0.8], [0.7, -0.8], [0.7, 0.9], [-0.9, 0.9]], -1.5, 1.5, mat, { bevel: 0.14 });
        for (const u of [-0.95, 0, 0.95]) for (const v of [-0.36, 0.46]) m.level(() => m.poly([[0.72, u - 0.32, v - 0.32], [0.72, u + 0.32, v - 0.32], [0.72, u + 0.32, v + 0.32], [0.72, u - 0.32, v + 0.32]], [1, 0, 0], A.rubber), () => m.push().move(0.7, u, v).rotY(RIGHT).lathe(0, 0, [[0.36, 0], [0.36, 0.5], [0.24, 0.62]], A.rubber, { n: 7, bottom: null }).pop());
        m.pop().push().move(x, y, z).rotZ(yaw).box(-1.7, -0.4, -1, -0.5, 0.4, -0.2, S.fitting);
    });
    return m.pop();
}
/** Basket of steel tube along a way [[x, y], …]: a rail at each height of `rails`, posts at the points, a floor of mesh between the way and `inner`. 0 / 130 / 190 */
export function basket(m, way, rails, { r = 0.13, inner, mat = S.fitting, posts = way.map((_, i) => i) } = {}) {
    return small(m, () => {
        const rail = (z) => m.pipe(way.map(([x, y]) => [x, y, z]), r, mat, { n: 3, open: true });
        rail(rails[0]); rail(rails.at(-1));
        m.fine(() => rails.slice(1, -1).forEach(rail));
        for (const i of posts) m.rod([...way[i], rails[0] - 0.05], [...way[i], rails.at(-1) + 0.05], r, mat, { n: 3, ...RING });
        if (inner) m.poly([...way, ...[...inner].reverse()].map(([x, y]) => [x, y, rails[0]]), [0, 0, 1], S.mesh);
    });
}

// ---------------------------------------------------------------- what a crew carries along
/** Kit bag that lies from a to b, its mouth drawn together. 20 / 36 / 130 */
export function duffel(m, a, b, r = 1, mat = A.duffel) {
    const bag = (n, rows) => m.along(a, b, (l) => m.lathe(0, 0, rows.map(([q, t]) => [r * q, l * t]), mat, { n, smooth: true }));
    return lod(m, () => bag(6, [[0.8, 0], [0.8, 1]]), () => bag(7, [[0.8, 0], [1, 0.16], [0.96, 0.8], [0.4, 1]]), () => { bag(9, [[0.72, 0], [0.98, 0.07], [1.02, 0.4], [0.97, 0.78], [0.34, 0.95], [0.5, 1]]); m.oneSided(() => m.along(lerp(a, b, 0.4), lerp(a, b, 0.46), (l) => m.lathe(0, 0, [[r * 1.05, 0], [r * 1.05, l]], S.strap, { n: 9, ...RING }))); });
}
/** Cloth thrown over a rail from a to b; long = how far it hangs down in front and behind. 0 / 36 / 100 */
export function drape(m, a, b, [front, back], mat = A.blanket, { r = 0.3, seed = 1 } = {}) {
    const out = norm([b[1] - a[1], a[0] - b[0], 0]);
    const at = (t, q) => {
        const p = lerp(a, b, t), s = Math.sign(q), down = Math.max(0, Math.abs(q) - 1) * (q > 0 ? front : back), wave = Math.sin(t * 9 + seed * 2) * 0.16 * Math.min(1, down), turn = Math.min(1, Math.abs(q)) * s * RIGHT;
        return add(p, add(scale(out, r * Math.sin(turn) + wave), [0, 0, down ? -down * (1 + 0.06 * Math.sin(t * 5 + seed)) : r * Math.cos(turn)]));
    };
    const draw = (n, list) => m.skin(list.map((q) => Array.from({ length: n + 1 }, (_, i) => at(i / n, q))), mat, { closed: false, crease: 70 });
    return m.detail(() => m.level(() => draw(3, [-2, -0.8, 0.8, 2]), () => draw(5, [-2, -1.4, -0.8, 0.8, 1.4, 2])));
}
/** Bucket that hangs from its handle at p. 0 / 0 / 60 */
export function bucket(m, [x, y, z], { r = 0.9, h = 1.8, mat = S.fitting } = {}) {
    return tiny(m, () => { m.lathe(x, y, [[r * 0.76, z - h - 0.7], [r, z - 0.7], [r - 0.08, z - 0.7], [r * 0.8, z - 1.3]], mat, { n: 9, ...RING, bottom: mat, top: S.gloom, bands: [mat, S.bright, S.gloom] }); m.pipe([[x, y - r, z - 0.8], [x, y - r * 0.6, z - 0.1], [x, y + r * 0.6, z - 0.1], [x, y + r, z - 0.8]], 0.05, S.bright, { n: 3, open: true }); });
}
/** Crate for ammunition: boards with battens, a lid with two latches, grips of rope. 12 / 36 / 70 */
export function crate(m, x0, y0, z0, x1, y1, z1, { mat = S.handle } = {}) {
    const lid = z1 - (z1 - z0) * 0.24, mid = (y0 + y1) / 2;
    m.core(() => m.box(x0, y0, z0, x1, y1, z1, mat));
    small(m, () => { m.box(x0, y0, z0, x1, y1, lid - 0.05, mat); m.box(x0 - 0.08, y0 - 0.08, lid, x1 + 0.08, y1 + 0.08, z1, mat, { bevel: 0.07 }); m.box(x0 + 0.1, y0 + 0.1, lid - 0.1, x1 - 0.1, y1 - 0.1, lid + 0.1, S.gloom); });
    return tiny(m, () => { for (const y of [y0 + 0.8, y1 - 0.8]) { m.box(x0 - 0.12, y - 0.22, z0 + 0.1, x1 + 0.12, y + 0.22, lid - 0.16, mat); m.box(x0 - 0.2, y - 0.14, lid - 0.4, x0 - 0.05, y + 0.14, lid + 0.2, S.bright); } m.pipe([[x0 - 0.1, mid - 0.7, lid - 0.5], [x0 - 0.3, mid, lid - 0.9], [x0 - 0.1, mid + 0.7, lid - 0.5]], 0.08, S.strap, { n: 3, open: true }); });
}
/** Steel helmet hung up by its strap, looking along n. 0 / 28 / 100 */
export const helmet = (m, p, n, mat = S.can) => small(m, () => upon(m, p, n, () => m.level(() => m.dome(0, 0, 0, 1, 0.85, mat, { n: 7, rows: 2 }), () => { m.dome(0, 0, 0.1, 0.96, 0.8, mat, { n: 11, rows: 3 }); m.lathe(0, 0, [[0.96, 0.16], [1.16, 0], [0.9, 0.02]], mat, { n: 11, ...RING }); })));
/** Folded chair of canvas and tube, leaning: foot at p, `up` = the way to its upper end, `across` = to its other side. 0 / 8 / 56 */
export function foldedChair(m, p, up, across, { w = 2.6, cloth = S.canvas } = {}) {
    const l = Math.hypot(...up), n = norm(up), out = norm([n[1] * across[2] - n[2] * across[1], n[2] * across[0] - n[0] * across[2], n[0] * across[1] - n[1] * across[0]]), at = (u, v, d = 0) => add(p, add(add(scale(n, v), scale(across, u)), scale(out, d)));
    small(m, () => { for (const [a, b] of [[0.14, 0.46], [0.6, 0.96]]) for (const s of [1, -1]) m.poly([at(0, a * l, 0.17 + s * 0.05), at(w, a * l, 0.17 + s * 0.05), at(w, b * l, 0.17 + s * 0.05), at(0, b * l, 0.17 + s * 0.05)], scale(out, s), cloth); });
    return tiny(m, () => { for (const [k, d] of [[0, 0], [0.24, 0.34]]) for (const u of [k, w - k]) m.rod(at(u, 0, d), at(u, l - d, d), 0.11, S.bright, { n: 4 }); });
}
/** Somebody of the crew at his place, hands before him; x, y, z = middle of the seat's cushion. reach = how far his hands lie before him and how high;
 * seen = he is in the open, so that a simple figure stands for him from afar. 0 / 0 / 230 */
export function sitter(m, x, y, z, { yaw = 0, reach = [3.2, 3], hat = A.sheet, coat = A.overall, vest = S.team, seen = false } = {}) {
    const ring = (h, dx, d, w) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4; return [dx + d * Math.cos(a), w * Math.sin(a), h]; });
    if (seen) m.detail(() => m.level(() => m.push().move(x, y, z).rotZ(yaw).box(-0.9, -1.6, 1.8, 1, 1.6, 4.9, vest).box(-0.7, -0.75, 5.1, 1, 0.75, 7.6, hat).pop(), () => {}));
    return m.fine(() => {
        m.push().move(x, y, z).rotZ(yaw);
        m.loft([ring(0, 0, 1.1, 1.5), ring(1.8, 0, 1, 1.35)], coat).loft([ring(1.8, 0, 1.08, 1.45), ring(4.1, 0.1, 1.15, 1.8), ring(5, 0.1, 0.6, 1)], vest, { crease: 60 });
        for (const s of [-1, 1]) {
            m.pipe([[0.2, s * 0.75, 0.65], [3.3, s * 0.95, 0.8], [3.8, s * 0.95, -2.2]], 0.62, coat, { n: 5 }).box(3.3, s * 0.95 - 0.45, -2.9, 5, s * 0.95 + 0.45, -2.1, S.black);
            m.pipe([[0.1, s * 1.75, 4.5], [1.1, s * 2.05, 2.7], [reach[0] - 0.3, s * 1.1, reach[1]]], 0.45, coat, { n: 5 }).ball(reach[0], s * 1.05, reach[1] + 0.05, 0.42, A.skin, { n: 5, rows: 3 });
        }
        m.cyl(0.1, 0, 4.8, 5.6, 0.5, 0.5, A.skin, { n: 6, open: true, bottom: null }).ball(0.3, 0, 6.4, 0.95, A.skin, { n: 8, rows: 5 });
        m.lathe(0.15, 0, [[1.16, 6.5], [1.12, 7], [0.75, 7.6], [0, 7.85]], hat, { n: 9, bottom: null, smooth: true }).box(0.9, -0.62, 6.35, 1.3, 0.62, 6.75, S.black);
        m.pop();
    });
}
/** Numbers, letters or a star, painted on any surface: p = its middle, n = its normal. On a deck its upper end points to the front, with `back` to the rear. 0 / 2 / 2 */
export const sign = (m, p, n, size, { back = false, ...look } = {}) => (Math.abs(n[2]) > 0.99 ? (...to) => upon(...to, [0, back ? 1 : -1, 0]) : facing)(m, add(p, scale(n, 0.05)), n, () => U.marking(m, 'here', 0, 0, 0, size, look));
