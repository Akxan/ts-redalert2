// Rotors of helicopters in the scale of life. A rotor is the part `rotor` (what turns of its head) and on it the part `rotorBlades`. At full speed the game
// hides the blades and draws what the eye sees of them: `blades` of the animation tells where they are.
import { TAU, axesMat, lerp } from '../lib/math.mjs';
import { M, RIGHT, RING, S, Wing, onPart } from './kit.mjs';
import { G, lod, small, tiny } from '../lib/gear.mjs';

const { cos, hypot, sin } = Math;
const around = (m, count, first, fn) => { for (let i = 0; i < count; i++) { m.push().rotZ(first + (TAU * i) / count); fn(i); m.pop(); } };
// Frame of a wing whose span runs along X and whose front edge looks to the side the blade moves to.
export const asBlade = (dir) => axesMat([0, dir, 0], [1, 0, 0], [0, 0, 1]);
/** Dark blade with rings of paint near its tip: bands = [[from, to, colour], …] as shares of the radius, seen from (x, y, z). */
export const bladePaint = (x, y, z, r, bands, ground = 'gun:2.8') => M.make((o) => { const q = hypot(o.x - x, o.y - y, o.z - z) / r; M.set(o, bands.find(([a, b]) => q >= a && q < b)?.[2] ?? ground); }, { edge: 0.8, kind: 'metal', surface: 'none', place: true });

// What the engine needs to know about the blades: the direction of the first one is that of the frame turned by `first`.
export const spin = (m, name, first, turnsPerSecond, dir, blades) => { const f = m.frame, c = cos(first), s = sin(first), at = (k) => [f[k], f[k + 4], f[k + 8]]; return m.anim(name, { kind: 'spin', part: name, axis: at(2).map((v) => v * dir), turnsPerSecond, blades: { part: `${name}Blades`, ...blades, from: [0, 1, 2].map((k) => at(0)[k] * c + at(1)[k] * s) } }); };

/**
 * Main rotor whose hub has its middle at (x, 0, z). dir = 1: clockwise seen from above, -1 the other way. deck = height of the deck below, on which the actuators
 * of the swash plate stand. sweep = angle of the tips, droop = how far they hang down at rest, cap = 'pendulums', 'dome' or 'plate'. lost = blades that are broken
 * off at this share of their length: { 0: 0.4 }. For four blades 90 / 700 / 1700
 */
export function mainRotor(m, { x, z, r, blades = 4, chord, dir = 1, deck, first = 0.3, turns = 4.3, droop = 2, sweep = 0, cap = 'dome', paint, mat = S.fitting, arm = 6.4, k = 1, lost = {} }) {
    const name = 'rotor', root = arm + 3.4 * k;
    m.push().move(x, 0, z);
    // Standing ring with three actuators
    const low = -4.7 * k;
    small(m, () => {
        m.round(2.4 * k, (n) => m.lathe(0, 0, [[1.3 * k, low], [2.5 * k, low], [2.5 * k, low + 0.55 * k], [1.3 * k, low + 0.55 * k]], S.alloy, { n, ...RING }));
        for (const a of [0.5, 2.7, 4.7]) { const p = [2.2 * k * cos(a), 2.2 * k * sin(a), low + 0.2], q = [2.9 * k * cos(a), 2.9 * k * sin(a), deck - z - 0.1]; const half = p.map((v, i) => (v + q[i]) / 2); m.rod(q, half, 0.42 * k, mat, { n: 7 }); m.rod(half, p, 0.2 * k, S.chrome, { n: 5, ...RING }); }
    });
    onPart(m, name, { pivot: [0, 0, 0] }, () => {
        lod(m, () => m.lathe(0, 0, [[k, deck - z], [k, -0.9 * k], [2.4 * k, -0.9 * k], [2.2 * k, k]], mat, { n: 6 }), () => m.lathe(0, 0, [[k, deck - z], [k, -1.4 * k], [2.3 * k, -0.95 * k], [2.4 * k, 0.8 * k], [1.7 * k, 1.1 * k]], mat, { n: 10 }), () => m.lathe(0, 0, [[1.05 * k, deck - z], [1.05 * k, -1.6 * k], [1.7 * k, -1.4 * k], [2.3 * k, -k], [2.4 * k, 0.75 * k], [2.2 * k, k], [1.5 * k, 1.1 * k]], mat, { n: 18 }));
        small(m, () => m.round(2.3 * k, (n) => m.lathe(0, 0, [[1.1 * k, low + 0.7 * k], [2.4 * k, low + 0.7 * k], [2.4 * k, low + 1.15 * k], [1.1 * k, low + 1.3 * k]], S.chrome, { n, ...RING })));
        // Two-legged link that takes the ring along
        small(m, () => { m.beam([1 * k, 0.4, -1.7 * k], [2.9 * k, 0.4, -2.7 * k], 0.5 * k, 0.26 * k, mat); m.beam([2.9 * k, 0.4, -2.7 * k], [2.3 * k, 0.4, low + 0.9 * k], 0.5 * k, 0.26 * k, mat); });
        around(m, blades, first, () => head(m, { dir, arm, low, k, mat }));
        capOf(m, cap, { blades, first, k, mat, arm });
    });
    const blade = bladeOf({ r, root, chord, droop, sweep });
    onPart(m, `${name}Blades`, { parent: name, pivot: [0, 0, 0] }, () => around(m, blades, first, (i) => { m.mul(asBlade(dir)); blade.draw(m, paint, { nose: S.alloy, to: (lost[i] ?? 1) * r, tip: !lost[i], plain: true }); }));
    spin(m, name, first, turns, dir, { count: blades, radius: r, width: chord, root: root / r, tip: 0.93 });
    return m.pop();
}
// Blade with a waist at its root, twisted, its tip swept back
const bladeOf = ({ r, root, chord, droop, sweep }) => {
    const at = (q, l, back = 0) => [q, l / 2 - back, l, -droop * (q / r) ** 2, chord * 0.11, -0.13 * (1 - q / r)];
    return new Wing([at(root, chord * 0.55), at(root + chord * 1.1, chord), at(r * 0.5, chord), at(r * 0.75, chord), at(r * 0.92, chord), at(r, chord * (sweep ? 0.78 : 1), r * 0.08 * Math.tan(sweep) - (sweep ? chord * 0.11 : 0))], { bend: 0.01, rough: [[], [root + chord * 1.1, r * 0.75]] });
};
// What holds one blade: arm of the hub, rubber bearing, spindle, fork with bolts, horn and link that set its pitch, damper
function head(m, { dir, arm, low, k, mat }) {
    const fork = arm + 0.8 * k, horn = [fork + 0.1 * k, dir * 2.5 * k, -0.1 * k], foot = [2.35 * k, dir * 1.5 * k, low + 0.95 * k], eye = [1.9 * k, -dir * 2.1 * k, 0.1 * k], end = [fork + 0.6 * k, -dir * 1.5 * k, 0.1 * k];
    const damper = lerp(eye, end, 0.6);
    lod(m, () => m.box(1.4 * k, -0.8 * k, -0.6 * k, arm + 4 * k, 0.8 * k, 0.6 * k, mat), () => m.box(1.6 * k, -0.85 * k, -0.75 * k, arm, 0.85 * k, 0.75 * k, mat), () => m.loft([[1.5, 1.25, 0.95], [3, 0.95, 0.85], [arm / k, 0.8, 0.68]].map(([q, a, b]) => [[-a, -b * 0.6], [-a * 0.7, -b], [a * 0.7, -b], [a, -b * 0.6], [a, b * 0.6], [a * 0.7, b], [-a * 0.7, b], [-a, b * 0.6]].map(([u, v]) => [q * k, u * k, v * k])), mat, { crease: 30 }));
    small(m, () => {
        // Horn on the front side of the blade, link down to the turning ring
        m.beam([fork + 0.1 * k, dir * 0.7 * k, 0], horn, 0.42 * k, 0.6 * k, mat);
        m.rod(horn, foot, 0.17 * k, S.chrome, { n: 4, ...RING });
        m.beam([0.9 * k, -dir * 1.1 * k, 0.1 * k], eye, 0.5 * k, 0.4 * k, mat);
        m.level(() => { m.box(arm - 0.2 * k, -0.8 * k, -0.47 * k, fork + 3.4 * k, 0.8 * k, 0.47 * k, mat); m.rod(eye, end, 0.34 * k, S.iron, { n: 4, ...RING }); }, () => {
            m.push().rotY(RIGHT);
            m.lathe(0, 0, [[k, arm - 0.9 * k], [k, arm - 0.3 * k]], S.seal, { n: 8, ...RING });
            m.lathe(0, 0, [[0.62 * k, arm - 0.4 * k], [0.62 * k, arm + 1.4 * k]], S.chrome, { n: 8, ...RING });
            m.pop();
            // Fork: two cheeks that hold the root of the blade between them
            for (const v of [-1, 1]) m.box(fork, -0.95 * k, v * 0.34 * k - 0.13 * k, fork + 3.4 * k, 0.95 * k, v * 0.34 * k + 0.13 * k, mat);
            m.box(fork - 0.3 * k, -0.95 * k, -0.43 * k, fork + 0.5 * k, 0.95 * k, 0.43 * k, mat);
            // Damper on its rear side
            m.rod(eye, damper, 0.4 * k, S.iron, { n: 7 });
            m.rod(damper, end, 0.19 * k, S.chrome, { n: 4, ...RING });
            m.lathe(horn[0], horn[1], [[0.28 * k, horn[2] - 0.45 * k], [0.28 * k, horn[2] + 0.45 * k]], S.alloy, { n: 5 });
            for (const p of [eye, end]) m.lathe(p[0], p[1], [[0.3 * k, p[2] - 0.45 * k], [0.26 * k, p[2] + 0.5 * k]], S.alloy, { n: 5 });
            for (const u of [1.5, 2.8]) for (const v of [-0.45, 0.45]) m.lathe(fork + u * k, v * k, [[0.24 * k, 0.46 * k], [0.2 * k, 0.72 * k]], S.alloy, { n: 4, bottom: null });
        });
    });
}
// What sits on the hub: weights that swing against the shaking, a dome, or a plate with an oil glass
function capOf(m, cap, { blades, first, k, mat }) {
    if (cap === 'pendulums') return small(m, () => {
        around(m, blades, first + TAU / blades / 2, () => {
            m.prism([[1.2 * k, -0.85 * k], [4.6 * k, -0.5 * k], [5.3 * k, 0], [4.6 * k, 0.5 * k], [1.2 * k, 0.85 * k]], 1.35 * k, 1.75 * k, mat);
            m.round(0.5 * k, (n) => m.lathe(4.6 * k, 0, [[0.72 * k, 0.8 * k], [0.95 * k, k], [0.95 * k, 2.1 * k], [0.72 * k, 2.3 * k]], S.iron, { n }));
        });
        m.round(1.3 * k, (n) => m.lathe(0, 0, [[1.4 * k, k], [1.4 * k, 2 * k], [0.9 * k, 2.3 * k]], S.alloy, { n, bottom: null }));
        G.boltRing(m, 0, 0, 2 * k, 1.15 * k, 8, 0.12);
    });
    return small(m, () => { m.round(1.7 * k, (n) => (cap === 'dome' ? m.lathe(0, 0, [[1.9 * k, 0.9 * k], [1.85 * k, 1.5 * k], [1.3 * k, 2.1 * k], [0.5 * k, 2.35 * k]], S.alloy, { n, bottom: null, smooth: true }) : m.lathe(0, 0, [[1.9 * k, k], [1.9 * k, 1.4 * k], [0.9 * k, 1.45 * k], [0.8 * k, 2.2 * k]], S.alloy, { n, bottom: null }))); G.boltRing(m, 0, 0, 1.42 * k, 1.5 * k, 8, 0.12); });
}

/**
 * Tail rotor on a gear box at (x, y, z), blowing sideways: its axis looks to the right and leans up by `lean`. arm = how far the hub stands out from there.
 * For four blades 60 / 330 / 600
 */
export function tailRotor(m, { x, y, z, r, blades = 4, chord, lean = 0, dir = 1, arm = 2.4, first = 0.6, turns = 18, paint, mat = S.fitting, k = 1, lost = {} }) {
    const name = 'tailrotor', root = r * 0.2;
    m.push().move(x, y, z).rotX(-RIGHT + lean);
    small(m, () => m.round(1.5 * k, (n) => m.lathe(0, 0, [[1.9 * k, -1.2 * k], [1.7 * k, 0.2], [0.9 * k, arm * 0.45], [0.9 * k, arm * 0.6]], mat, { n, bottom: null })));
    m.move(0, 0, arm);
    onPart(m, name, { pivot: [0, 0, 0] }, () => {
        lod(m, () => m.lathe(0, 0, [[0.6 * k, -arm * 0.6], [0.9 * k, 0.8 * k]], mat, { n: 5 }), () => m.lathe(0, 0, [[0.55 * k, -arm * 0.6], [0.55 * k, -0.4 * k], [1.15 * k, -0.4 * k], [1.15 * k, 0.5 * k], [0.5 * k, 0.7 * k], [0.4 * k, 1.8 * k]], mat, { n: 9, bottom: null }));
        around(m, blades, first, () => small(m, () => {
            m.box(0.7 * k, -0.5 * k, -0.34 * k, root + 0.6 * k, 0.5 * k, 0.34 * k, mat, { bevel: 0.1 * k });
            // Spider that sets the pitch: arm above the hub and link to the horn
            m.beam([0, 0, 1.55 * k], [1.7 * k, 0.5 * k, 1.55 * k], 0.34 * k, 0.26 * k, S.alloy);
            m.rod([1.65 * k, 0.5 * k, 1.6 * k], [root * 0.8, 0.95 * k, 0.1], 0.12 * k, S.chrome, { n: 4, ...RING });
            tiny(m, () => { for (const u of [0.45, 0.85]) m.lathe(root * u, 0, [[0.2 * k, 0.3 * k], [0.12 * k, 0.55 * k]], S.alloy, { n: 6, bottom: null }); });
        }));
    });
    const at = (q, l) => [q, l * 0.45, l, 0, chord * 0.12, -0.16 * (1 - q / r)], blade = new Wing([at(root, chord * 0.6), at(r * 0.34, chord), at(r, chord * 0.92)], { bend: 0, rough: [[], [r * 0.34]] });
    onPart(m, `${name}Blades`, { parent: name, pivot: [0, 0, 0] }, () => around(m, blades, first, (i) => { m.mul(asBlade(dir)); blade.draw(m, paint, { nose: S.alloy, to: (lost[i] ?? 1) * r, tip: !lost[i], plain: true }); }));
    spin(m, name, first, turns, dir, { count: blades, radius: r, width: chord, root: root / r, tip: 0.86 });
    return m.pop();
}
