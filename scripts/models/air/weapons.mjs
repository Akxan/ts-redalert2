// What hangs below wings and bodies. Everything is drawn along X with its front ahead, its middle at x = 0 on the axis: move there first.
import { TAU, lerp } from '../lib/math.mjs';
import { lod, small, tiny } from '../lib/gear.mjs';
import { M, RIGHT, RING, S } from './kit.mjs';

const { cos, max, min, sin, PI } = Math;
Object.assign(S, {
    warhead: M.paint('olive:3.6', { surface: 'none' }), missileWhite: M.paint('white:5.4', { surface: 'none' }), missileGrey: M.paint('steel:5', { surface: 'none' }), bandYellow: M.paint('gold:4.6', { surface: 'none' }), bandRed: M.paint('red:4', { surface: 'none' }),
    // Glass eye of a missile: dark with a spot of sky
    eye: M.make((o, s, t, w, h) => M.set(o, t > h * 0.55 && s < w * 0.3 ? 'glass:6' : 'ink:3'), { edge: 0, kind: 'none', surface: 'glass' }),
});

/**
 * Round body along X: profile = [[x, radius], …] from the rear to the front; two equal places in a row make an edge. mid, far = what is enough for the level detail and
 * for the core, n = facets per level, bands = material per piece of the profile. 2 per facet and piece
 */
export function spindle(m, profile, mat, { n = [6, 10, 16], mid = profile, far = mid, bands, smooth = true, ...opt } = {}) {
    const skin = (list, k, own) => () => m.lathe(0, 0, list.map(([x, r]) => [r, x]), mat, { n: k, smooth, bands: own, ...opt });
    m.push().rotY(RIGHT);
    lod(m, skin(far, n[0]), skin(mid, n[1], mid === profile ? bands : undefined), skin(profile, n[2], bands));
    return m.pop();
}
/** Flat fins around the axis, count of them from the angle `first` on: outline [[x, r], …], t thick. 0 / 12 / 12 each */
export const vanes = (m, count, outline, t, mat, { first = PI / 4, core = false } = {}) => { for (let i = 0; i < count; i++) { const draw = () => m.push().rotX(first + (TAU * i) / count).extrude('y', outline, -t / 2, t / 2, mat).pop(); core ? draw() : small(m, draw); } return m; };
const ogive = (x0, x1, r, steps = 4, blunt = 0) => Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return [x0 + (x1 - x0) * t, max(blunt * r, r * (1 - t ** 2) ** 0.8 * (1 - blunt) + blunt * r)]; });

/** Pylon between a wing and what hangs on it, from x0 to x1, z0 (below) to z1 = height at its top, or [rear, front]: thin, round in front. Drawn at y = 0. 8 / 20 / 32 */
export function pylon(m, x0, x1, z0, z1, mat, { t = 0.5, sweep = 0, bolts = true } = {}) {
    const [r1, f1] = [z1].flat().length > 1 ? z1 : [z1, z1], top = (r1 + f1) / 2, slope = (f1 - r1) / (x1 - x0), ring = (z, k, back, lean = 0) => { const a = x0 - back, b = x1 - back, l = b - a; return [[a, 0.12], [a + l * 0.4, t * k], [b - l * 0.2, t * k], [b, 0.14 * k], [b, -0.14 * k], [b - l * 0.2, -t * k], [a + l * 0.4, -t * k], [a, -0.12]].map(([x, y]) => [x, y, z + (x + back - (x0 + x1) / 2) * lean]); };
    lod(m, () => m.box(x0, -t * 0.6, z0, x1, t * 0.6, Math.min(r1, f1), mat), ...[0, 1].map(() => () => m.loft([ring(z0, 0.85, 0), ring(top, 1, sweep, slope)], mat, { crease: 40 })));
    return bolts ? tiny(m, () => { for (const q of [0.35, 0.62]) m.push().move(lerp([x0], [x1], q)[0], t * 0.9, z0 + (top - z0) * 0.4).rotX(-RIGHT).lathe(0, 0, [[0.16, 0], [0.12, 0.14]], S.alloy, { n: 6, bottom: null }).pop(); }) : m;
}
/** Pod of unguided rockets, l long, r thick, with `tubes` holes in its front, a tip in each of them. Sets the point `missile` at its mouth. 30 / 90 / 380 */
export function rocketPod(m, { l = 13.6, r = 1.9, tubes = [6, 12], mat, nose = mat, empty = false } = {}) {
    const a = -l / 2, b = l / 2, holes = [[0, 0], ...tubes.flatMap((k, i) => Array.from({ length: k }, (_, j) => { const w = (TAU * (j + i / 2)) / k, q = (r * 0.8 * (i + 1)) / tubes.length; return [q * cos(w), q * sin(w)]; }))], hole = (r * 0.8) / tubes.length / 2.7;
    spindle(m, [[a, r * 0.55], [a + l * 0.16, r * 0.92], [a + l * 0.24, r], [b - l * 0.08, r], [b, r * 0.94]], mat, { mid: [[a, r * 0.55], [a + l * 0.2, r], [b, r * 0.97]], bands: [null, null, null, nose].map((v) => v ?? mat), n: [4, 10, 14], top: S.podFront });
    m.push().move(b, 0, 0).rotY(RIGHT);
    // Holes from near: dark rounds with the tips of the rockets in them
    tiny(m, () => { for (const [i, [x, y]] of holes.entries()) { m.lathe(x, y, [[hole * 1.3, 0.03]], S.cavity, { n: 5, bottom: null }); if (!empty && i % 7 !== 3) m.lathe(x, y, [[hole * 0.85, 0.04], [0, 0.44]], S.rocketTip, { n: 4, ...RING }); } });
    m.pop();
    tiny(m, () => m.push().rotY(RIGHT).lathe(0, 0, [[r + 0.02, -0.4], [r + 0.1, 0], [r + 0.02, 0.4]], mat, { n: 14, ...RING }).pop());
    return m.point('missile', b + 0.2, 0, 0);
}
S.podFront = M.make((o, s, t) => { const u = M.mod(s, 0.9) / 0.9 - 0.5, v = M.mod(t, 0.9) / 0.9 - 0.5; M.set(o, u * u + v * v < 0.1 ? 'ink:2' : 'steel:3.4'); }, { edge: 0.5, kind: 'metal', surface: 'none', density: 8 });
S.rocketTip = M.paint('copper:4', { surface: 'none' });

/**
 * Guided missile l long and r thick. nose: 'eye' = glass dome, 'sharp', 'cone'; tail, wing = outlines [[x from its rear end, r], …] of the fins; bands = [[from, to, material]]
 * as shares of its length. 40 / 130 / 260
 */
export function missile(m, { l, r, mat = S.missileWhite, nose = 'eye', head = mat, count = 4, tail = [[0, 1], [0.5, 2.6], [1.6, 2.6], [2.8, 1]], wing, t = 0.12, bands = [], first = PI / 4, point = false } = {}) {
    const a = -l / 2, b = l / 2, tip = { eye: ogive(b - r * 1.2, b, r, 3), sharp: ogive(b - r * 7, b, r, 4), cone: [[b - r * 4, r], [b - r * 4, r], [b, r * 0.1]] }[nose], marks = bands.flatMap(([u, v]) => [u, v]).sort((p, q) => p - q).map((u) => [a + l * u, r]);
    const profile = [[a, r * 0.8], [a + r * 0.4, r], ...marks, ...tip], owner = (x) => bands.find(([u, v]) => x > a + l * u - 1e-6 && x < a + l * v - 1e-6)?.[2];
    spindle(m, profile, mat, { far: [[a, r], [tip[0][0], r], [b, r * 0.12]], bands: profile.slice(1).map((p, i) => (p[0] > tip[0][0] + 1e-6 ? (nose === 'eye' ? S.eye : head) : owner((p[0] + profile[i][0]) / 2) ?? mat)), n: [5, 9, 14], bottom: S.cavity });
    for (const outline of [tail, wing]) if (outline) vanes(m, count, outline.map(([x, q]) => [a + x, q * r]), t, mat, { first });
    tiny(m, () => m.push().rotY(RIGHT).lathe(0, 0, [[r * 0.72, a - 0.02], [r * 0.5, a + r * 0.7]], S.soot, { n: 10, ...RING }).pop());
    return point ? m.point('missile', b, 0, 0) : m;
}
/** Bomb with a pointed nose and a ring or cross of fins. 40 / 120 / 240 */
export function bomb(m, { l, r, mat = S.warhead, band = S.bandYellow, fuse = S.alloy, count = 4 } = {}) {
    const a = -l / 2, b = l / 2;
    spindle(m, [[a, r * 0.3], [a + l * 0.3, r * 0.86], [a + l * 0.45, r], [b - l * 0.34, r], [b - l * 0.3, r * 0.985], [b - l * 0.12, r * 0.66], [b, r * 0.12]], mat, { far: [[a, r * 0.3], [a + l * 0.4, r], [b - l * 0.3, r], [b, r * 0.12]], bands: [mat, mat, mat, band, mat, mat], n: [6, 10, 16] });
    vanes(m, count, [[a - l * 0.02, r * 0.2], [a - l * 0.02, r * 1.05], [a + l * 0.1, r * 1.05], [a + l * 0.26, r * 0.7]], r * 0.07, mat);
    return tiny(m, () => { m.rod([b - 0.1, 0, 0], [b + l * 0.035, 0, 0], r * 0.13, fuse, { n: 7 }); for (const x of [-l * 0.07, l * 0.07]) m.torus(x, 0, r * 1.02, r * 0.13, r * 0.035, S.alloy, { n: 8, k: 3 }); });
}
/** Tank for fuel, pointed at both ends, with a ring where its halves are screwed together. 50 / 110 / 260 */
export function tank(m, { l, r, mat, fins = true } = {}) {
    const a = -l / 2, b = l / 2, half = [[a, r * 0.06], [a + l * 0.14, r * 0.55], [a + l * 0.3, r * 0.93], [a + l * 0.42, r], [b - l * 0.42, r], [b - l * 0.26, r * 0.9], [b - l * 0.1, r * 0.5], [b, r * 0.06]];
    spindle(m, half, mat, { far: [[a, r * 0.1], [a + l * 0.32, r], [b - l * 0.32, r], [b, r * 0.1]], n: [7, 11, 18] });
    if (fins) for (const s of [-1, 1]) small(m, () => m.push().rotX(s * 2).extrude('y', [[a + l * 0.01, r * 0.1], [a - l * 0.02, r * 1.2], [a + l * 0.06, r * 1.2], [a + l * 0.17, r * 0.55]], -r * 0.04, r * 0.04, mat).pop());
    return tiny(m, () => { for (const x of [a + l * 0.34, b - l * 0.34]) m.push().rotY(RIGHT).lathe(0, 0, [[r * 0.97, x - 0.12], [r * 1.02, x - 0.08], [r * 1.02, x + 0.08], [r * 0.97, x + 0.12]], S.alloy, { n: 18, ...RING }).pop(); });
}
