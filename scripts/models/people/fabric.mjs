// Surfaces of people and of what they wear. Folds and patterns that belong to a place on the body are painted by that place on the
// person at rest, in centimetres: p.x = forward, p.y = right hand side, p.z = height above the ground.
import * as M from '../lib/materials.mjs';
import { clamp } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';
import { CM, LENGTHS, REST } from '../lib/human.mjs';

const { set } = M, { abs, sin, atan2, PI } = Math;
const { SHOULDER, UPPER, FORE, THIGH, SHIN, HIP } = LENGTHS;
/** Heights of the joints above the ground. */
export const AT = { shoulder: REST + SHOULDER[2], elbow: REST + SHOULDER[2] - UPPER, grip: REST + SHOULDER[2] - UPPER - FORE, hip: REST, knee: REST - THIGH, ankle: REST - THIGH - SHIN, belt: REST + 13, neck: REST + LENGTHS.NECK };
export const TEAM = 'team:4.3', TEAM_DARK = 'team:2.9', TEAM_LIGHT = 'team:5.2';

// paint(o, p) by the place on the body. fit(size) = the same for a person of another size, see fitted().
export const painted = (paint, props = {}) => {
    const fit = (size) => {
        const k = 1 / (CM * size), p = { x: 0, y: 0, z: 0, seed: 0 };
        return M.make((o, s, t, w, h, X, Y, Z, seed) => { p.x = o.x * k; p.y = o.y * k; p.z = o.z * k; p.seed = seed; paint(o, p); }, { kind: 'none', edge: 0.35, ...props, fit });
    };
    return fit(1);
};
/** Lays the patterns of all surfaces of a model out for the size of its person. */
export const fitted = (m, size) => { if (size !== 1) m.materials = m.materials.map((material) => material.fit?.(size) ?? material); };

// ---- folds: strokes on the cloth, a dark valley with a light ridge above it. A stroke goes from [u, angle] to [u, angle] and is `deep`
// tones dark; u = centimetres above the joint, angles run from the front (0) over the outside (1.57) to the back (3.14) and inside.
const STEPS = 6;
function strokes(list, radius) {
    const lines = list.map(([from, to, deep, wide = 1.5, bow = 0]) => ({ deep, wide, points: Array.from({ length: STEPS + 1 }, (_, i) => { const t = i / STEPS; return [(from[1] + (to[1] - from[1]) * t) * radius, from[0] + (to[0] - from[0]) * t + bow * 4 * t * (1 - t)]; }) }));
    return (u, angle) => {
        const x = angle * radius;
        let tone = 0;
        for (const { deep, wide, points } of lines) {
            let best = 99, over = 0, thin = 0;
            for (let i = 0; i < STEPS; i++) {
                const [ax, ay] = points[i], bx = points[i + 1][0] - ax, by = points[i + 1][1] - ay, t = clamp(((x - ax) * bx + (u - ay) * by) / (bx * bx + by * by || 1)), dx = x - ax - bx * t, dy = u - ay - by * t, far = Math.hypot(dx, dy);
                // What lies above a fold that runs along, or before one that runs down, catches the light.
                if (far < best) { best = far; over = abs(bx) > abs(by) ? dy : -dx; thin = Math.sqrt(sin(((i + t) / STEPS) * PI)); }
            }
            const half = (wide / 2) * thin + 0.25;
            if (best < half) tone = Math.min(tone, -deep);
            else if (over > 0 && best < half + 1.5 && tone >= 0) tone = Math.max(tone, deep * 0.45);
        }
        return tone;
    };
}
const upright = (angles, from, to, deep) => angles.map((a, i) => [[from, a], [to + ((i * 7) % 5) * 0.6 * Math.sign(to - from), a + (i % 2 ? 0.07 : -0.05)], deep, 1.3]);
const ARM = strokes([
    [[1, -1], [1.4, 1.1], 1.2, 1.7], [[7, -0.7], [4.2, 1.5], 0.9], [[-5.4, -0.8], [-2.6, 1.4], 0.9], [[-2, 2], [3, 3], 0.7], [[6, 3.4], [9.5, 2.3], 0.6],
    [[31, -0.2], [17, 0.9], 0.8], [[25, 2.7], [11, 1.8], 0.7], [[-9, 0], [-16.5, 1.4], 0.8], [[-10, 2.9], [-19, 2.1], 0.7],
], 5.6);
const LEG = strokes([
    [[37, -0.9], [27, 0.6], 1], [[31, -1.2], [19, 0], 0.8], [[41, -0.2], [36, 1.1], 0.7], [[34, 3.6], [38, 2.2], 0.7], [[1.5, 2.1], [1.5, 4.2], 1.2, 1.8], [[7.5, 2.4], [6, 3.9], 0.8], [[-5, 2.3], [-3.6, 3.9], 0.8],
    [[-6, -0.8], [-4.6, 0.9], 0.8], [[7.6, -0.5], [9, 0.9], 0.6], [[-10, 0.2], [-16, 1.4], 0.7], [[-8, 3], [-15, 4], 0.7], ...upright([-1.1, -0.2, 0.6, 1.4, 2.3, 3.1, 4], -22, -16, 0.8),
], 7.6);
const TRUNK = strokes([
    ...upright([0.34, 0.8, 1.25, 1.85, 2.35, 2.85], 1.5, 7, 0.9), ...upright([0.55, 1.05, 1.7, 2.6], -3.5, -13, 0.7), [[29, 1.05], [16, 0.5], 0.9], [[23, 1.3], [11, 0.95], 0.7], [[30, 2.1], [17, 2.65], 0.9], [[22, 1.9], [9, 2.15], 0.7], [[36, 2.5], [28, 2.95], 0.5],
], 15);
const SKIRT = strokes(upright([0.25, 0.7, 1.15, 1.6, 2, 2.45, 2.9], -6, -52, 0.9), 17);
const turnOf = (side, x) => { const a = atan2(side, x); return a < -PI / 2 ? a + 2 * PI : a; };
const drape = {
    sleeve(p) { const a = turnOf(abs(p.y) - SHOULDER[1], p.x), side = sin(a); return ARM(p.z - AT.elbow, a) + (side < -0.45 ? -0.6 : 0); },
    legs(p) { const a = turnOf(abs(p.y) - HIP, p.x), side = sin(a); return LEG(p.z - AT.knee, a) + (side < -0.55 ? -0.7 : abs(a - PI / 2) < 0.09 ? -0.5 : 0); },
    trunk: (p) => TRUNK(p.z - AT.belt + (p.y < 0 ? 1.3 : 0), abs(atan2(p.y, p.x)) + (p.y < 0 ? 0.07 : 0)),
    skirt: (p) => SKIRT(p.z - AT.belt, abs(atan2(p.y, p.x)) + (p.y < 0 ? 0.1 : 0)),
    none: () => 0,
    loose(p) { const n = noise3(p.x * 0.2 + 7, p.y * 0.2, p.z * 0.2) - 0.5; return n > 0.2 ? 0.5 : n < -0.17 ? -0.8 : 0; },
};
// Cloth cut for a part of the body: sleeve, legs, trunk, skirt, loose. paints: what lies on it, (o, p) => …
const cloth = (how) => (c, { folds = 1, ...props } = {}, ...paints) => painted((o, p) => {
    set(o, typeof c === 'function' ? c(p) : c);
    o.tone += drape[how](p) * folds;
    for (const paint of paints) paint(o, p);
}, { surface: 'cloth', ...props });
export const sleeves = cloth('sleeve'), trousers = cloth('legs'), jacket = cloth('trunk'), skirt = cloth('skirt'), smooth = cloth('none'), rag = cloth('loose');

// ---- plain things that need no place on the body
const solid = (surface, edge, extra) => (c, props) => M.make((o, s, t, w, h, X, Y, Z) => set(o, c, 1 + (noise3(X * 0.9, Y * 0.9, Z * 0.9) - 0.5) * 0.12), { kind: 'none', surface, edge, ...extra, ...props });
export const canvas = solid('canvas', 0.6), leather = solid('leather', 0.75), rubber = solid('rubber', 0.6), wool = solid('cloth', 0.35);
export const metal = solid('plate', 0.9, { kind: 'metal' }), cast = solid('cast', 0.8, { kind: 'metal' }), wood = solid('none', 0.7, { kind: 'wood' }), plastic = solid('none', 0.7);
export const flat = (c) => M.flat(c, { kind: 'none', edge: 0, surface: 'none' });
export const fur = (c) => M.make((o, s, t, w, h, X, Y, Z, seed) => { set(o, c); const n = noise3(o.x * 6, o.y * 6, o.z * 3.4 + (seed % 5)); o.tone += n > 0.6 ? 1 : n < 0.4 ? -1 : 0; }, { kind: 'none', edge: 0.2, surface: 'fur', casts: false });
export const gun = metal('gun:2.8'), gunLight = metal('gun:4.6'), steel = metal('steel:4.4'), brass = metal('gold:4.4'), copper = metal('copper:4.4'), teamPlate = metal(TEAM), black = leather('ink:4'), web = canvas('sand:3.8');
export { M, set };
