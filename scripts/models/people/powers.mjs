// Stances of people with powers of their own: minds, bombs, rays, the long shot. Their moves replace the common clips of the dug-in.
// See stances.mjs for the fields.
import { TAU } from '../lib/math.mjs';
import { full, keyed } from '../lib/human.mjs';
import { loop, once } from '../lib/keys.mjs';
import { kicks, nod, prone, rest, spare } from './clips.mjs';
import { RIFLE, swing } from './stances.mjs';

const { sin, cos, max, PI } = Math;
const pulse = (seconds, poses, a, b) => loop(seconds, poses, (t) => keyed([[0, a], [0.5, b], [1, a]])(t));

// ---- minds: hands folded on the back, the power comes from the head
const temples = (x = 7) => ({ hl: [x, -14, 73], hr: [x, 14, 73], el: [0.5, -1, -0.1], er: [0.5, 1, -0.1] });
const FLOATS = { z: 118, share: 0.9, lean: -0.1, loose: 1, L: [-4, -11, 42], R: [-14, 12, 35], foot: [0.8, 0.85], fist: [0, 0, 0], aim: [1, 0, 0], hl: [14, -52, 62], hr: [14, 52, 62], el: [-0.2, -1, -0.6], er: [-0.2, 1, -0.6], head: nod(0, -0.25) };
export const MIND = {
    load: 0.1,
    carry: (a, s) => ({ hr: [-17, 6, 8 + 1.5 * s * cos(2 * a)], hl: [-17, -6, 5 + 1.5 * s * cos(2 * a)], el: [-0.5, -1, 0], er: [-0.5, 1, 0], aim: [0.4, 0, -0.9], fist: [0, 0, 0] }),
    stand: { L: [4, -11, 0], R: [-3, 11, 0] }, gait: { way: 176, duty: 0.46, lift: 8, tuck: 0.9, z: 91, bob: 1.6, lean: 0.07, sway: 1, tilt: 0.03, yaw: 0.1, twist: 0.06, seconds: 0.78 }, alert: { hl: [7, -14, 73], hr: [22, 20, 26], el: [0.5, -1, -0.1] },
    fire: {
        // Fingers to the temples, the head strikes forward, then one hand commands
        seconds: 1, poses: 15, kick: (t) => (t < 0.3 ? -t / 0.3 : t < 0.42 ? -1 + ((t - 0.3) / 0.12) * 2 : 1 - max(0, t - 0.7) * 2),
        pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 94 - 2 * f, lean: 0.04 - 0.12 * b + 0.16 * f, L: [15, -13, 0], R: [-14, 13, 0], hr: [8 + 48 * f, 14 - 6 * f, 73 - 11 * f], hl: [8 + 2 * f, -14, 73], el: [0.5, -1, -0.1], er: [0.5 - 0.4 * f, 1, -0.1 - 0.7 * f], aim: [1, 0, 0], fist: [0, 0, 0], head: nod(0, -0.1 * b + 0.18 * f) }; },
    },
    prone: { onR: [46, 14, 7], onL: [44, -14, 7], aim: [0, 0, 1] }, cheer: {}, idle: ['ponder', 'float'],
    moves: {
        // Rises from the ground, arms spread; the blow goes out when he throws them up
        Deploy: (h) => once(1, 14, keyed([[0, rest(h)], [0.35, rest(h, { z: 86, lean: 0.32, ...temples(9), head: nod(0, 0.35) })], [0.75, { ...FLOATS, z: 124, L: [-4, -11, 48], R: [-14, 12, 41] }, 'out'], [1, FLOATS]])),
        Deployed: () => pulse(2, 12, FLOATS, { ...FLOATS, z: 123, L: [-6, -11, 47], R: [-12, 12, 40], lean: -0.13, hl: [14, -53, 68], hr: [14, 53, 68] }),
        DeployedFire: () => once(1, 15, keyed([[0, FLOATS], [0.22, { ...FLOATS, z: 110, L: [-2, -11, 33], R: [-12, 12, 27], lean: 0.24, ...temples(9), head: nod(0, 0.28) }], [0.42, { ...FLOATS, z: 129, L: [-6, -12, 52], R: [-16, 13, 45], lean: -0.2, hl: [15, -50, 78], hr: [15, 50, 78], head: nod(0, -0.4) }, 'in'], [0.75, { ...FLOATS, z: 125, L: [-6, -12, 49], R: [-16, 13, 42], lean: -0.16, hl: [15, -52, 72], hr: [15, 52, 72] }], [1, FLOATS]])),
        DeployedIdle: () => pulse(2.4, 12, FLOATS, { ...FLOATS, z: 121, L: [-4, -11, 45], R: [-14, 12, 38], head: nod(0.4, -0.08) }),
        Undeploy: (h) => once(0.8, 11, keyed([[0, FLOATS], [0.7, rest(h, { z: 84, lean: 0.12, hl: [10, -46, 12], hr: [10, 46, 12] }), 'in'], [1, rest(h)]])),
    },
};

// ---- men with bombs: held before the breast, thrown with a swing over the shoulder
const SHOWN = { z: 95, lean: -0.08, L: [5, -17, 0], R: [-3, 17, 0], hl: [14, -48, 58], hr: [22, 32, 88], aim: [1, 0, 0], head: nod(0, -0.2) };
export const BOMB = {
    ends: [-8, 8], load: 1, front: 3,
    carry: (a, s) => ({ hr: [25 + 3 * s * cos(a), 13, 30 + 3 * s * cos(2 * a)], aim: [1, 0, 0], er: [-0.6, 1, -0.3], hl: swing(a, s, -1) }), alert: { hl: [27, -5, 30] },
    gait: { way: 204, seconds: 0.72, sway: 2.6, tilt: 0.06, wide: 10 },
    fire: {
        seconds: 0.9, poses: 14, kick: (t) => (t < 0.3 ? -t / 0.3 : t < 0.44 ? -1 + ((t - 0.3) / 0.14) * 2 : 1 - (t - 0.44) * 1.5),
        pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 94 - 3 * f, hx: 5 * f - 5 * b, lean: 0.05 - 0.2 * b + 0.3 * f, twist: 0.5 * b - 0.4 * f, L: [18 + 6 * f, -14, 0], R: [-18, 15, 0], foot: [-0.2 * b, 0.55 * f], hr: [25 - 36 * b + 32 * f, 15 + 14 * b - 10 * f, 32 + 40 * b + 18 * f], hl: [14 + 28 * b - 4 * f, -28, 10 + 42 * b], aim: [1 - 0.6 * b, 0, 0.8 * b - 0.4 * f], er: [-0.4, 1, 0.3 * b], head: nod(0, 0.1 * f) }; },
    },
    prone: { onR: [46, 16, 14], onL: [44, -16, 7], aim: [0, 0.2, 1] }, crawl: (a) => ({ onL: [41 - 9 * cos(a), -20, 6], onR: [41 + 9 * cos(a), 18, 14], aim: [0, 0.2, 1] }), cheer: { aim: [1, 0, 0] }, idle: ['listen', 'laugh'],
    moves: {
        // Tears the coat open, holds the bomb up, laughs, throws himself forward
        Deploy: (h) => once(0.8, 11, keyed([[0, rest(h)], [0.4, rest(h, { hl: [20, -5, 36], lean: 0.16, head: nod(0, 0.35) })], [0.8, SHOWN, 'out'], [1, SHOWN]])),
        Deployed: () => pulse(1.2, 8, SHOWN, { ...SHOWN, z: 92.5, hr: [22, 32, 84] }),
        DeployedFire: () => once(0.6, 9, keyed([[0, SHOWN], [0.4, { ...SHOWN, z: 82, lean: 0.24, hr: [30, 16, 48], hl: [30, -16, 48], head: nod(0, 0.4) }], [1, { ...SHOWN, z: 100, foot: [0.4, 0.4], lean: -0.22, hr: [14, 46, 78], hl: [14, -46, 78] }, 'out']])),
        DeployedIdle: () => once(1.6, 14, keyed([[0, SHOWN], ...Array.from({ length: 6 }, (_, i) => [0.14 + i * 0.13, { ...SHOWN, lean: i % 2 ? -0.08 : -0.16, z: i % 2 ? 95 : 93, head: nod(0, i % 2 ? -0.16 : -0.34) }]), [1, SHOWN]])),
        Undeploy: (h) => once(0.6, 8, keyed([[0, SHOWN], [1, rest(h)]])),
    },
};
export const FANATIC = { ...BOMB, ends: [-6, 6], load: 0.6, carry: (a, s) => ({ hr: [24 + 6 * s * cos(a), 18, 26 + 4 * s * cos(a)], aim: [1, 0, 0.3], hl: swing(a, s, -1) }), gait: { way: 236, lift: 21, seconds: 0.66, lean: 0.24, yaw: 0.2, wide: 8 }, idle: ['lookAround', 'laugh'] };

// ---- a heavy thing at the hip with both hands: a grip behind, a handle on top of it in front
const FRONT_HANDLE = [30, -3, 12], DRILLED = { z: 54, lean: 0.34, L: [26, -20, 0], R: [-30, 18, 0], foot: [0, 1.15], onR: [42, 4, 84], onL: [44, -9, 72], aim: [0.34, 0, -0.95], fist: [0, 0, 0], el: [0, -1, 0], er: [0, 1, 0], head: nod(0, 0.25) };
export const HIP = {
    both: true, ends: [-34, 78], flat: [1.5, -1.5, 9], load: 1, front: 1, broad: 1.06,
    carry: (a, s) => ({ gun: { at: [6 + 2 * s * cos(a), 25, 6 + 1.5 * s * cos(2 * a)], dir: [0.94, -0.3, -0.08 + 0.04 * s * cos(2 * a)], left: FRONT_HANDLE }, el: [-0.2, -1, 0], er: [-1, 0.5, 0] }), spare: { gun: { at: [10, 28, 4], dir: [0.9, -0.1, -0.36], one: true } }, alert: { gun: { at: [8, 25, 9], dir: [0.96, -0.24, 0], left: FRONT_HANDLE } },
    gait: { way: 180, duty: 0.44, lift: 11, lean: 0.12, sway: 2.8, bob: 2.6, wide: 11, seconds: 0.78 },
    fire: {
        seconds: 1, poses: 16, kick: (t) => (t < 0.3 ? 0 : max(0, 1 - max(0, t - 0.75) * 4) * (0.75 + 0.25 * cos(t * 60))),
        pose: (k) => ({ z: 89, hx: -4 * k, lean: 0.06 - 0.08 * k, twist: 0.25, L: [24, -16, 0], R: [-22, 18, 0], toe: [0.1, 0.6], gun: { at: [12 - 4 * k, 26, 11], dir: [1, -0.03, 0.03 + 0.03 * k], left: FRONT_HANDLE, still: true }, el: [-0.2, -1, 0], er: [-1, 0.5, 0], head: nod(0, 0.08), gear: [-0.04 * k, 0.03 * k] }),
    },
    prone: { gun: { at: [36, 22, 20], dir: [1, -0.04, 0.02], left: FRONT_HANDLE, ground: true } }, crawl: (a) => ({ gun: { at: [36 + 4 * cos(a), 22, 20], dir: [0.9, -0.4, 0.1], left: FRONT_HANDLE, ground: true } }), cheer: { aim: [0.2, 0, 1] }, hang: { gun: { at: [14, 27, 8], dir: [0.7, -0.3, -0.4], one: true } },
    idle: ['lookAround', 'wipe'],
    moves: {
        // Rams the muzzle into the ground, kneels over it and lets it work
        Deploy: (h) => once(1, 14, keyed([[0, rest(h)], [0.35, { z: 97, lean: -0.1, L: [8, -18, 0], R: [-6, 18, 0], hr: [28, 8, 70], hl: [30, -8, 62], aim: [0.3, 0, -1], fist: [0, 0, 0], el: [0, -1, 0], er: [0, 1, 0] }, 'out'], [0.6, { ...DRILLED, z: 50 }, 'in'], [0.75, { ...DRILLED, z: 57 }], [1, DRILLED]])),
        Deployed: () => loop(0.8, 10, (t) => { const s = sin(t * TAU), q = cos(t * TAU * 3); return full({ ...DRILLED, z: 54 + 1.2 * s, roll: 0.025 * q, head: nod(0.08 * s, 0.25, 0.04 * q), gear: [0.03 * q, 0.03 * s] }); }),
        DeployedFire: () => once(0.8, 12, (t) => { const q = sin(t * 50) * sin(t * PI); return full({ ...DRILLED, z: 54 + 2 * q, lean: 0.34 + 0.04 * q, roll: 0.035 * q, head: nod(0, 0.25 + 0.08 * q) }); }),
        DeployedIdle: () => once(2, 14, keyed([[0, DRILLED], [0.3, { ...DRILLED, z: 58, lean: 0.12, onL: undefined, hl: [15, -5, 76], head: nod(0, -0.08) }], [0.6, { ...DRILLED, z: 58, lean: 0.12, onL: undefined, hl: [14, -24, 74], head: nod(0.4, -0.08) }], [1, DRILLED]])),
        Undeploy: (h) => once(0.8, 11, keyed([[0, DRILLED], [0.45, { ...DRILLED, z: 78, lean: 0.05, onR: undefined, onL: undefined, hr: [28, 10, 56], hl: [30, -8, 50] }], [1, rest(h)]])),
    },
};

// ---- the long shot: he lies down behind the bipod, the left hand under the stock
const LIES = { ...RIFLE.prone, L: [-111, -36, 0], R: [-110, 38, 0], gun: { at: [44, 9, 24], dir: [1, -0.02, 0.005], left: [-18, -1, -5], ground: true } };
const lies = (h, p) => prone(h, { ...LIES, ...p }), down = (h) => spare(h, { z: 42, lean: 1, L: [16, -14, 0], R: [-26, 13, 0], foot: [0.3, 1.2], onL: [42, -22, 7] });
export const SNIPER = {
    ...RIFLE, ends: [-29, 92], load: 0.5,
    carry: (a, s) => ({ gun: { at: [20 + 1.5 * s * cos(a), 15, 12 + 5 * s + 1.2 * s * cos(2 * a)], dir: [0.62, -0.5 + 0.05 * s * cos(a), 0.56], left: [30, 0, 5] } }),
    fire: { ...RIFLE.fire, shots: 1 }, idle: ['wipe', 'lookAround'],
    moves: {
        Deploy: (h) => once(0.9, 13, keyed([[0, rest(h)], [0.45, down(h)], [0.8, lies(h), 'in'], [1, lies(h)]])),
        Deployed: (h) => pulse(3, 8, lies(h), lies(h, { lean: 1.31 })),
        DeployedFire: (h) => once(0.8, 12, (t) => { const k = kicks(t, 1), p = LIES.gun; return full(lies(h, { hx: -30 - 4 * k, gun: { ...p, at: [44 - 4.5 * k, 9, 24 + 1.5 * k], dir: [1, -0.02, 0.005 + 0.05 * k] }, gear: [-0.04 * k, 0] })); }),
        // Takes the hand off, wets a finger and holds it into the wind
        DeployedIdle: (h) => { const one = { ...LIES.gun, one: true }; return once(2.8, 18, keyed([[0, lies(h)], [0.25, lies(h, { gun: one, onL: [54, -8, 42], el: [0.3, -1, 0], lean: 1.26 })], [0.45, lies(h, { gun: one, onL: [62, -24, 58], el: [0.3, -1, 0], lean: 1.26, head: nod(-0.35, -0.1) })], [0.7, lies(h, { gun: one, onL: [62, -24, 58], el: [0.3, -1, 0], lean: 1.26, head: nod(0.2, 0) })], [1, lies(h)]])); },
        Undeploy: (h) => once(0.8, 11, keyed([[0, lies(h)], [0.5, down(h)], [1, rest(h)]])),
    },
};
