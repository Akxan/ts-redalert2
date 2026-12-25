// Forms that bodies of people and animals, clothes and equipment are made of. Lengths are those of the frame they are drawn in, for
// people centimetres in the frame of a part of lib/human.mjs: x = forward, y = right hand side, z = up.
import { TAU, add, cross, dot, lerp, norm, scale, sub } from './math.mjs';

const { cos, sin, abs, sign } = Math;

// Three versions of a form: fn(0) for weak devices and shadows, fn(1) for everybody, fn(2) from near.
export const tiers = (q, fn) => { const draw = (near) => () => fn(Math.max(0, near - (q.plainness ?? 0))); return q.core(draw(0)).detail(() => q.level(draw(1), draw(2))); };
/** What fn draws is one step simpler than the distance asks for. */
export const plainer = (q, fn) => q.with('plainness', 1, fn);
// The same picks one of three numbers: pick(near, 5, 8, 11).
export const pick = (near, ...list) => list[near];
/** Several drawings as one. */
export const all = (...list) => (q, look) => list.forEach((fn) => fn(q, look));

// Closed outline around a bone. A station is [z, half depth, half width, x, y, square]: square = 1 is an ellipse, less has corners.
// Angle 0 is the front, a quarter turn the right hand side.
export function ring(n, [z, d, w = d, x = 0, y = 0, square = 1], start = 0.5) {
    return Array.from({ length: n }, (_, i) => onRing([z, d, w, x, y, square], ((i + start) / n) * TAU));
}
const onRing = ([z, d, w, x, y, square], a) => { const bow = (v) => sign(v) * abs(v) ** square; return [x + bow(cos(a)) * d, y + bow(sin(a)) * w, z]; };
// Smooth skin over stations, only its outside is drawn. A seventh number of a station is the nearness from which it counts, an eighth entry
// the material of the strip that ends at it. bend([x, y, z]) moves single points.
export const sleeve = (q, n, near, stations, mat, { start, bend = (p) => p, ...opt } = {}) => {
    const rows = stations.filter((s) => (s[6] ?? 0) <= near);
    return q.oneSided(() => q.loft(rows.map((s) => ring(n, s, start).map(bend)), mat, { caps: false, crease: 80, mats: (r) => rows[r + 1][7], ...opt }));
};
// The same around a part of the bone. The eighth number of a station is the angle at which its row begins: 1 = everything behind that, as
// far as -1 on the other side; -1 = what lies before it. lined = its inner side is seen too.
export const wrap = (q, n, near, stations, mat, { bend = (p) => p, lined = false, ...opt } = {}) => q.with('bare', !lined || q.bare, () => q.skin(stations.filter((s) => (s[6] ?? 0) <= near).map(([z, d, w = d, x = 0, y = 0, square = 1, , from]) => {
    const to = from < 0 ? -from : TAU - from;
    return Array.from({ length: n + 1 }, (_, i) => bend(onRing([z, d, w, x, y, square], from + ((to - from) * i) / n)));
}), mat, { closed: false, crease: 80, ...opt }));
// Half a ball around a joint, on the end of the bone that comes first: z = its height, way = 1 up, -1 down, near = from which nearness it is
// round and not a cone. The next bone begins in it with into(), so that no turn opens the skin.
export const dome = (z, d, way, { w = d, high = d, x = 0, y = 0, near = 1 } = {}) => [[0.74, 0.68, near], [1, 0, 0]].map(([up, r, from]) => [z + way * high * up, d * r, w * r, x, y, 1, from]);
export const into = (z, d, way, { w = d, x = 0, y = 0 } = {}) => [z + way * d * 0.4, d * 0.86, w * 0.86, x, y, 1, 0];

/** Ball with as many facets as one can see. */
export const orb = (q, [x, y, z], r, mat) => tiers(q, (near) => q.ball(x, y, z, r, mat, r < 4.5 ? { n: pick(near, 4, 5, 7), rows: pick(near, 2, 3, 4) } : { n: pick(near, 4, 6, 9), rows: pick(near, 2, 4, 6) }));
/** Surface around the axis z of which only the outside is drawn: places [radius, z, nearness]. */
export const turned = (q, profile, mat, facets, opt) => tiers(q, (near) => q.oneSided(() => q.lathe(0, 0, profile.filter((p) => (p[2] ?? 0) <= near), mat, { n: pick(near, ...facets), open: true, bottom: null, ...opt })));
// Flat band that lies on a body: places [[x, y, z], direction in which its face looks]. Its edges reach into what is below it.
export function strap(q, way, wide, thick, mat, { deep = 1.4 } = {}) {
    const last = way.length - 1, rows = (flat) => way.map(([p, out], i) => {
        const along = norm(sub(way[Math.min(last, i + 1)][0], way[Math.max(0, i - 1)][0])), n = norm(sub(out, scale(along, dot(along, out)))), side = scale(cross(along, n), wide / 2), top = add(p, scale(n, thick)), foot = add(p, scale(n, -deep));
        return [add(foot, side), ...(flat ? [add(top, scale(side, 0.94)), sub(top, scale(side, 0.94))] : [add(top, scale(n, thick))]), sub(foot, side)];
    });
    return q.oneSided(() => q.level(() => q.skin(rows(false), mat, { closed: false, crease: 80, flip: true }), () => q.skin(rows(true), mat, { closed: false, crease: 50, flip: true })));
}
// Band that hangs free in the air and shows both sides. places as above, its width lies across the way and `out`.
export function ribbon(q, way, wide, mat) {
    const last = way.length - 1, rows = way.map(([p, out], i) => {
        const along = norm(sub(way[Math.min(last, i + 1)][0], way[Math.max(0, i - 1)][0])), side = scale(norm(cross(along, out)), wide / 2);
        return [add(p, side), sub(p, side)];
    });
    return q.skin(rows, mat, { closed: false, crease: 50, flip: true });
}
/** Places of a line that sags between two points, for ribbon(); out = where its face looks. */
export const sagging = (a, b, sag, out, steps = 5) => Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return [add(lerp(a, b, t), [0, 0, -sag * 4 * t * (1 - t)]), out]; });
// Bag on a body, x = outwards: from x0 to x1, wide (y) and high (z) around the middle z; flap = material of its lid.
export const pouch = (q, [x0, x1], wide, high, mat, { bevel = 1.2, flap, z = 0 } = {}) => {
    const lo = z - high / 2, hi = z + high / 2, w = wide / 2;
    q.level(() => q.box(x0, -w, lo, x1, w, hi, mat), () => q.box(x0, -w, lo, x1, w, hi, mat, { bevel }));
    if (flap) q.fine(() => q.box(x1 - 1, -w - 0.4, hi - high * 0.42, x1 + 0.7, w + 0.4, hi - bevel * 0.8, flap));
    return q;
};
// Frame on the outside of an upright oval body: angle from the front to the right, x = outwards. half = [depth, width, x of its middle].
export const around = (q, angle, [d, w, x = 0], z, fn) => {
    q.push().move(x + cos(angle) * d, sin(angle) * w, z).rotZ(Math.atan2(sin(angle) * d, cos(angle) * w));
    fn(q);
    return q.pop();
};
