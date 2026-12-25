// Ways to carry and use things. arms(a, s): the arms while standing (s = 0) and walking (s = 1, a = phase of the step, the left
// foot is in front at 0). free: how the right hand holds the thing while the left one is busy. fire.pose(k): aiming, k = recoil 0..1.
// Positions are in the frame of the body: hips at 0, shoulders at z = 7.1, y = 3.6; an arm is 8.9 long.
import { TAU, norm } from '../lib/math.mjs';
import { loop, once } from '../lib/keys.mjs';
import { free, keyed, rest } from './moves.mjs';

const { sin, cos, max } = Math;
const swing = (a, s, side, reach = 3.6) => { const c = cos(a) * s * side; return [0.8 + reach * c, side * (4.9 - 0.5 * s * max(0, c)), -1 + 1.7 * max(0, c) + 0.5 * max(0, -c)]; };
const upright = { gun: { at: [2.6, 4.6, 0.6], dir: [0.16, 0.1, 1], one: true } };

// Long gun in both hands, across the body
export const RIFLE = {
    twoHands: true,
    arms: (a, s) => ({ gun: { at: [2.9 + 0.5 * s * cos(a), 3, 3.1 + 0.3 * s * cos(2 * a)], dir: [0.86, -0.48 + 0.1 * s * cos(a), 0.2 + 0.05 * s * cos(2 * a)], hold: 6.2 } }),
    free: upright,
    fire: {
        pose: (k) => ({ z: 10.8 - 0.2 * k, hx: -0.45 * k, lean: 0.15 - 0.08 * k, twist: 0.5, L: [3.4, -1.4], R: [-3, 2.9], foot: [0, 0.12], gun: { at: [2.5 - 0.9 * k, 1.8, 6.4 + 0.15 * k], dir: [1, -0.03, 0.01 + 0.08 * k], hold: 6.4, still: true }, el: [0.2, -0.5, -1], er: [-0.3, 1, -0.1], head: { yaw: -0.42, pitch: 0.12 - 0.07 * k, roll: 0.14 }, gear: [-0.08 * k, 0] }),
    },
    prone: { gun: { at: [-1.6, 2, 9.6], dir: [-0.14, -0.05, 1], hold: 4.4 } },
    deployed: { lean: 0.32, twist: 0.35, gun: { at: [3.2, 1.9, 4.6], dir: [0.96, -0.03, 0.22], hold: 6, still: true }, el: [0.2, -1, -0.7], er: [-0.3, 1, -0.3], head: { yaw: -0.3, pitch: 0.12, roll: 0.1 } },
    cheer: { aim: [0.1, 0.2, 1] },
    hang: { gun: { at: [2.6, 2.6, 4.2], dir: [0.5, -0.5, 0.6], one: true } },
    wet: (aiming, k = 0) => (aiming ? { hr: [6.4 - 0.9 * k, 2, 8], aim: [1, -0.06, 0.02 + 0.1 * k] } : { hr: [4.2, 3.4, 8.6], aim: [0.9, -0.3, 0.32] }),
    idle: ['scratch', 'stretch'],
};
export const SMG = { ...RIFLE, idle: ['scratch', 'dance'] };

// Pistol in the right hand, supported by the left one when it shoots
export const PISTOL = {
    arms: (a, s) => ({ hr: [2.4 + 1.5 * s * cos(a), 4.7, 0.9 + 0.7 * s * max(0, cos(a))], aim: [0.9, 0, -0.42], hl: swing(a, s, -1) }),
    fire: {
        shots: 2,
        pose: (k) => ({ z: 10.9 - 0.15 * k, hx: -0.25 * k, lean: 0.14 - 0.06 * k, L: [2.4, -2.6], R: [-2.6, 2.6], hr: [7.4 - 1.1 * k, 0.5, 7.5 + 0.8 * k], aim: [1, 0, 0.03 + 0.4 * k], hl: [6.9 - 1.1 * k, -0.7, 6.9 + 0.8 * k], el: [-0.2, -1, -0.8], er: [-0.2, 1, -0.6], head: { yaw: 0, pitch: 0.05, roll: 0 } }),
    },
    prone: { hr: [0.4, 1.2, 14], hl: [0.8, -0.8, 13.4], aim: [-0.14, 0, 1] },
    cheer: { aim: [0.1, 0, 1] },
    wet: (aiming, k = 0) => (aiming ? { hr: [7.2 - k, 1.6, 8 + 0.8 * k], aim: [1, 0, 0.4 * k] } : { hr: [4.4, 4, 8.2], aim: [0.85, -0.2, 0.45] }),
    idle: ['hat', 'watch'],
};
// Fires standing with the arm stretched out, the other hand on the hip: officers, cowboys
export const DUELLIST = {
    ...PISTOL,
    fire: { shots: 2, pose: (k) => ({ z: 11.2, lean: 0.02 - 0.06 * k, twist: -0.6, L: [-1.6, -2.4], R: [1.8, 2.2], hr: [5.2 - 0.8 * k, 7.2 - 0.6 * k, 7.4 + 1.2 * k], aim: [0.82, 0.56, 0.5 * k], hl: [0.4, -4.6, 1.2], el: [-0.6, -1, 0], er: [-0.4, 1, -0.4], head: { yaw: 0.5, pitch: 0.03, roll: 0 } }) },
    idle: ['twirl', 'laugh'],
};

// A pistol in each hand; the left one is part of the lower arm and points where that points to
export const TWIN = {
    arms: (a, s) => ({ hr: [3 + 1.6 * s * cos(a), 4.6, 2 + 0.6 * s * max(0, cos(a))], aim: [1, 0, -0.25], hl: [3 - 1.6 * s * cos(a), -4.6, 2 + 0.6 * s * max(0, -cos(a))], el: [-1, -0.6, -0.4], er: [-1, 0.6, -0.4] }),
    gait: { seconds: 0.56, A: 5.8, yaw: 0.38, tilt: 0.15, sway: 0.6, lean: 0.2 },
    stance: { L: [1.4, -2.8], R: [-0.8, 2.6] },
    fire: {
        kick: (t) => t, // both pistols in turn
        pose: (t) => { const at = (t0) => { const d = t - t0; return d < 0 ? 0 : max(0, 1 - d * 5); }, r = Math.max(at(0.34), at(0.68)), l = Math.max(at(0.5), at(0.84)); return { z: 10.8, lean: 0.1, twist: 0.16 * (r - l), L: [2, -3.2], R: [-2, 3.2], hr: [7.6 - 1.4 * r, 2.6, 7.2 + 0.9 * r], aim: [1, 0, 0.45 * r], hl: [7.6 - 1.4 * l, -2.6, 7.2 + 0.9 * l], el: [-0.4, -1, -0.5], er: [-0.4, 1, -0.5], head: { yaw: 0, pitch: 0.04, roll: 0 } }; },
    },
    prone: { hr: [0.2, 2.6, 14.4], hl: [0.2, -2.6, 14.4], aim: [-0.14, 0, 1] },
    cheer: { aim: [0.1, 0, 1] },
    wet: (aiming, k = 0) => ({ hr: [6.6 - (aiming ? k : 1), 2.8, 7.8 + 0.8 * k], aim: [1, 0, aiming ? 0.4 * k : 0.3], hl: [6.6 - (aiming ? 0 : 1), -2.8, 7.6] }),
    idle: ['twirl', 'flex'],
};

// Tube on the right shoulder
export const LAUNCHER = {
    twoHands: true,
    arms: (a, s) => ({ gun: { at: [2.6 + 0.3 * s * cos(a), 4, 5.4], dir: [0.88, -0.08, 0.42 + 0.05 * s * cos(2 * a)], hold: 4 } }),
    free: { gun: { at: [2.6, 4, 5.4], dir: [0.88, -0.08, 0.42], one: true } },
    gait: { seconds: 0.68, lean: 0.2, A: 5.4 },
    fire: {
        shots: 1,
        pose: (k) => ({ z: 10.4 - 0.4 * k, hx: -1 * k, lean: 0.1 - 0.24 * k, twist: 0.1 + 0.2 * k, L: [3.6, -2.4], R: [-3.4, 3], foot: [-0.12 * k, 0.1], gun: { at: [2.9 - 1.3 * k, 3.9, 5.4], dir: [1, -0.03, 0.1 + 0.16 * k], hold: 4 }, el: [0.2, -1, -0.8], er: [0, 1, -0.7], head: { yaw: 0.12, pitch: 0.02, roll: 0.12 }, gear: [-0.1 * k, 0] }),
    },
    prone: { gun: { at: [-0.8, 3.4, 8.6], dir: [-0.14, -0.03, 1], hold: 4 } },
    deployed: { lean: 0.12, twist: 0.1, gun: { at: [2.8, 3.9, 5.2], dir: [1, -0.02, 0.08], hold: 4 }, el: [0.2, -1, -0.8], er: [0, 1, -0.7], head: { yaw: 0.1, pitch: 0.05, roll: 0.1 } },
    cheer: { aim: [0.4, 0, 1] },
    hang: { gun: { at: [2.6, 4, 4.4], dir: [0.6, -0.1, 0.8], one: true } },
    idle: ['wipe', 'lookAround'],
};

// Heavy man in armour whose weapons are his arms
export const FISTS = {
    arms: (a, s) => ({ hr: [2.2 + 2.4 * s * cos(a), 5.4, 0 + 0.8 * s * max(0, cos(a))], hl: [2.2 - 2.4 * s * cos(a), -5.4, 0 + 0.8 * s * max(0, -cos(a))], aim: [0.5, 0, -0.9], el: [-0.5, -1, 0], er: [-0.5, 1, 0] }),
    stance: { L: [0.8, -3], R: [-0.4, 3] },
    gait: { A: 4.7, seconds: 0.92, lean: 0.14, bob: 0.6, sway: 1, yaw: 0.34, tilt: 0.16, wide: 2.6, lift: 2 },
    fire: {
        seconds: 0.9, poses: 10,
        // Draws both arms back, throws them forward and holds against the lightning
        kick: (t) => (t < 0.2 ? -t * 5 : t < 0.34 ? -1 + ((t - 0.2) / 0.14) * 2 : max(0, 1 - max(0, t - 0.7) * 3.4)),
        pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 10.6 - 0.4 * f, hx: 0.6 * f - 0.8 * b, lean: 0.1 - 0.2 * b + 0.1 * f, L: [3.4, -3], R: [-3, 3.2], foot: [0, 0.15 * f], hr: [3.4 + 4.6 * f - 1.8 * b, 5.2 - 3 * f, 5 + 1.9 * f], hl: [3.4 + 4.6 * f - 1.8 * b, -5.2 + 3 * f, 5 + 1.9 * f], el: [-0.4, -1, 0], er: [-0.4, 1, 0], aim: [1, 0, 0], head: { yaw: 0, pitch: 0.1 - 0.12 * f, roll: 0 }, gear: [-0.06 * f, 0] }; },
    },
    prone: { hr: [0.6, 3, 13.6], hl: [0.6, -3, 13.6], aim: [0, 0, 1] },
    cheer: {},
    idle: ['clang', 'flex'],
};

// Something with a handle hangs from the right hand
export const CASE = {
    arms: (a, s) => ({ hr: [0.9 + 1.3 * s * cos(a), 5.4, -1.1], aim: [1, 0, 0.12 * s * cos(a - 0.6)], hl: swing(a, s, -1) }),
    gait: { seconds: 0.66, tilt: 0.12 },
    fire: {
        // Kneels down and works with both hands
        seconds: 1.2, poses: 12, kick: (t) => max(0, sin(t * TAU * 3)),
        pose: (k) => ({ z: 7, lean: 0.6 + 0.08 * k, L: [3.4, -2.8], R: [-4.2, 2.6, 1.7], foot: [0, 1.1], hr: [3, 5, -0.6], aim: [1, 0, -0.5], hl: [6 + k, -1.4 + k, 1.4 + 2.4 * k], head: { yaw: 0, pitch: 0.3, roll: 0 } }),
    },
    prone: { hr: [1.4, 3.8, 12], hl: [1.6, -3, 12.6], aim: [0.06, 0.1, 1] },
    cheer: { aim: [1, 0, 0.2] },
    idle: ['wipe', 'watch'],
};

// Empty hands
export const BARE = {
    arms: (a, s) => ({ hr: swing(a, s, 1), hl: swing(a, s, -1), aim: [0.6, 0, -0.8] }),
    gait: { seconds: 0.7, lean: 0.12 },
    // Fists up, a clumsy punch
    fire: { shots: 1, pose: (k) => ({ z: 10.8, lean: 0.1 + 0.12 * k, twist: -0.5 * k + 0.2, L: [2.4, -2.6], R: [-2.4, 2.6], hr: [4 + 4.4 * k, 2.4 - 1.6 * k, 7.6 + 0.6 * k], hl: [4.6 - 1.2 * k, -2, 7.4], aim: [1, 0, 0], head: { yaw: 0.2 * k, pitch: 0.1, roll: 0 } }) },
    prone: { hr: [0.8, 3, 13], hl: [0.8, -3, 13], aim: [0, 0, 1] },
    cheer: { aim: [0.2, 0, 1] },
    idle: ['wave', 'watch'],
};
export const LADY = { ...BARE, gait: { seconds: 0.62, A: 5, wide: 0.9, yaw: 0.36, tilt: 0.17, sway: 0.7, lean: 0.08 }, idle: ['wave', 'lookAround'] };
export const BIG = { ...BARE, gait: { seconds: 0.8, A: 4.6, wide: 2.4, sway: 1, tilt: 0.05, bob: 0.5, lean: 0.02 }, stance: { L: [0.8, -3], R: [-0.6, 3], lean: -0.05 }, idle: ['laugh', 'wipe'] };
// Bat over the shoulder
export const BATTER = {
    ...BARE,
    arms: (a, s) => ({ hr: [3, 4.4, 5 + 0.3 * s * cos(2 * a)], aim: [-0.62, 0.05, 0.78], hl: swing(a, s, -1) }),
    fire: { seconds: 0.9, poses: 11, kick: (t) => (t < 0.3 ? -t / 0.3 : t < 0.46 ? -1 + ((t - 0.3) / 0.16) * 2 : 1 - (t - 0.46) * 1.2), pose: (k) => ({ z: 10.6, lean: 0.12, twist: 0.2 - 1.1 * k, L: [3, -2.8], R: [-2.8, 3], foot: [0, max(0, k) * 0.5], hr: [4.6, 0.8 + 1.6 * -k, 6.6], hl: [4.4, -0.4 + 1.6 * -k, 6], aim: norm([k > -0.2 ? 1 : 0.1, 0.7 - 0.9 * k, 0.5 - 0.5 * k]), head: { yaw: -0.2 + 1 * k, pitch: 0.05, roll: 0 } }) },
    idle: ['stretch', 'lookAround'], free: { hr: [3, 4.4, 5], aim: [-0.62, 0.05, 0.78] },
};

// Hands behind the back; the power comes from the head
const temples = (x = 2) => ({ hl: [x, -2.9, 11.6], hr: [x, 2.9, 11.6], el: [0.4, -1, 0.2], er: [0.4, 1, 0.2] });
const lifted = { z: 13.4, share: 0.9, lean: -0.12, L: [-0.8, -1.7, 3.2], R: [-1.8, 1.7, 2.7], foot: [0.8, 0.9], hl: [1.8, -8.2, 9.6], hr: [1.8, 8.2, 9.6], el: [-0.2, -1, -0.6], er: [-0.2, 1, -0.6], head: { yaw: 0, pitch: -0.3, roll: 0 } };
export const MIND = {
    arms: (a, s) => ({ hr: [-3.3, 1.2, 0.8 + 0.2 * s * cos(2 * a)], hl: [-3.3, -1.2, 0.6 + 0.2 * s * cos(2 * a)], el: [-0.3, -1, 0], er: [-0.3, 1, 0], aim: [0.4, 0, -0.9] }),
    stance: { L: [0.7, -2], R: [-0.5, 2] },
    gait: { seconds: 0.74, A: 5, lean: 0.1, bob: 0.25, sway: 0.4 },
    fire: {
        // Fingers to the temples, the head strikes forward, then one hand commands
        seconds: 1, poses: 11, kick: (t) => (t < 0.3 ? -t / 0.3 : t < 0.42 ? -1 + ((t - 0.3) / 0.12) * 2 : 1 - max(0, t - 0.7) * 2),
        pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 11 - 0.3 * f, lean: 0.04 - 0.16 * b + 0.2 * f, L: [2.2, -2.2], R: [-2, 2.2], hr: [2 + 5.4 * f, 2.9 - 1.6 * f, 11.4 - 2.6 * f], hl: [2 + 0.6 * f, -2.9, 11.5], el: [0.4, -1, 0.2], er: [0.4, 1, 0.2 - f], aim: [1, 0, 0], head: { yaw: 0, pitch: -0.12 * b + 0.22 * f, roll: 0 } }; },
    },
    prone: { hr: [1.2, 3, 12.4], hl: [1.2, -3, 12.4], aim: [0, 0, 1] },
    cheer: {},
    idle: ['ponder', 'float'],
    moves: {
        Deploy: (h) => once(1, 10, keyed([[0, rest(h)], [0.35, rest(h, { z: 10.4, lean: 0.4, ...temples(2.6), head: { yaw: 0, pitch: 0.4, roll: 0 } })], [0.75, { ...lifted, z: 14 }, 'out'], [1, lifted]])),
        Deployed: () => loop(2, 8, (t) => keyed([[0, lifted], [0.5, { ...lifted, z: 14.2, lean: -0.16, hl: [1.8, -8.4, 10.4], hr: [1.8, 8.4, 10.4] }], [1, lifted]])(t)),
        DeployedFire: () => once(1, 11, keyed([[0, lifted], [0.22, { ...lifted, z: 12.4, lean: 0.3, ...temples(2.4), head: { yaw: 0, pitch: 0.3, roll: 0 } }], [0.42, { ...lifted, z: 14.8, lean: -0.24, hl: [2, -8.4, 11.6], hr: [2, 8.4, 11.6], head: { yaw: 0, pitch: -0.5, roll: 0 } }, 'in'], [0.75, { ...lifted, z: 14.4, lean: -0.2, hl: [2, -8.4, 11], hr: [2, 8.4, 11] }], [1, lifted]])),
        DeployedIdle: () => loop(2.4, 8, (t) => keyed([[0, lifted], [0.5, { ...lifted, z: 13.8, head: { yaw: 0.4, pitch: -0.1, roll: 0 } }], [1, lifted]])(t)),
        Undeploy: (h) => once(0.8, 8, keyed([[0, lifted], [0.7, rest(h, { z: 10.4, lean: 0.12, hl: [1, -7, 1], hr: [1, 7, 1] }), 'in'], [1, rest(h)]])),
    },
};

// A bomb held in front of the chest, thrown with a swing over the shoulder
const revealed = { z: 11.2, lean: -0.12, L: [0.8, -3], R: [-0.4, 3], hl: [1.8, -7.6, 8.6], hr: [3, 6, 12.6], aim: [1, 0, 0], head: { yaw: 0, pitch: -0.25, roll: 0 } };
export const BOMB = {
    arms: (a, s) => ({ hr: [4 + 0.4 * s * cos(a), 3.4, 3.8 + 0.4 * s * cos(2 * a)], aim: [1, 0, 0], hl: swing(a, s, -1) }),
    gait: { seconds: 0.64, sway: 0.7, tilt: 0.08 },
    fire: {
        seconds: 0.9, poses: 11, kick: (t) => (t < 0.3 ? -t / 0.3 : t < 0.46 ? -1 + ((t - 0.3) / 0.16) * 2 : 1 - (t - 0.46) * 1.4),
        pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 11 - 0.5 * f, lean: 0.06 - 0.24 * b + 0.34 * f, twist: 0.5 * b - 0.35 * f, L: [2.8 + f, -2.2], R: [-2.6, 2.6], foot: [-0.3 * b, 0.4 * f], hr: [3.8 - 6.4 * b + 3.8 * f, 4 + 2 * b - 2.4 * f, 4.4 + 7 * b + 1.8 * f], hl: [2 + 4 * b - f, -5, 1 + 6 * b], aim: [1 - 0.6 * b, 0, 0.8 * b - 0.4 * f], er: [-0.4, 1, 0.2 * b], head: { yaw: 0, pitch: 0.12 * f, roll: 0 } }; },
    },
    prone: { hr: [0.4, 2.8, 13], hl: [0.8, -3, 12.8], aim: [0, 0.2, 1] },
    cheer: { aim: [1, 0, 0] },
    idle: ['listen', 'laugh'],
    moves: {
        Deploy: (h) => once(0.8, 8, keyed([[0, rest(h)], [0.4, rest(h, { hl: [3, -0.6, 4.6], lean: 0.2, head: { yaw: 0, pitch: 0.4, roll: 0 } })], [0.8, revealed, 'out'], [1, revealed]])),
        Deployed: () => loop(1.2, 6, (t) => keyed([[0, revealed], [0.5, { ...revealed, z: 10.8, hr: [3, 6, 12] }], [1, revealed]])(t)),
        DeployedFire: () => once(0.6, 7, keyed([[0, revealed], [0.4, { ...revealed, z: 9.6, lean: 0.3, hr: [4, 3, 6], hl: [4, -3, 6], head: { yaw: 0, pitch: 0.5, roll: 0 } }], [1, { ...revealed, z: 12, lean: -0.3, hr: [2, 7.6, 11], hl: [2, -7.6, 11] }, 'out']])),
        DeployedIdle: () => once(1.6, 10, keyed([[0, revealed], ...Array.from({ length: 6 }, (_, i) => [0.14 + i * 0.13, { ...revealed, lean: i % 2 ? -0.12 : -0.24, z: i % 2 ? 11.2 : 10.9, head: { yaw: 0, pitch: i % 2 ? -0.2 : -0.45, roll: 0 } }]), [1, revealed]])),
        Undeploy: (h) => once(0.6, 6, keyed([[0, revealed], [1, rest(h)]])),
    },
};
export const FANATIC = { ...BOMB, arms: (a, s) => ({ hr: [3.6 + 0.8 * s * cos(a), 4.4, 3.4], aim: [1, 0, 0.3], hl: swing(a, s, -1) }), gait: { seconds: 0.5, A: 6, lean: 0.24, yaw: 0.36, bob: 0.5 }, idle: ['lookAround', 'laugh'] };

// Heavy thing held at the hip with both hands
const drilled = { z: 7.6, lean: 0.35, L: [3.8, -3.4], R: [-3.6, 3, 1.5], foot: [0, 0.9], hr: [5.2, 1.4, 5.6], hl: [5.4, -1.4, 5.2], aim: [0.02, 0, -1], el: [0, -1, 0], er: [0, 1, 0], head: { yaw: 0, pitch: 0.3, roll: 0 } };
export const HIP = {
    twoHands: true,
    arms: (a, s) => ({ gun: { at: [1.9 + 0.4 * s * cos(a), 4.2, 1.4 + 0.25 * s * cos(2 * a)], dir: [0.95, -0.28, -0.08 + 0.04 * s * cos(2 * a)], hold: 5.4 } }),
    free: { gun: { at: [1.9, 4.4, 1.2], dir: [0.95, -0.1, -0.3], one: true } },
    gait: { seconds: 0.72, A: 5.2, lean: 0.14, sway: 0.7, bob: 0.45, wide: 2.1 },
    fire: {
        seconds: 1, poses: 11, kick: (t) => (t < 0.3 ? 0 : max(0, 1 - max(0, t - 0.75) * 4) * (0.75 + 0.25 * cos(t * 60))),
        pose: (k) => ({ z: 10.4, hx: -0.5 * k, lean: 0.06 - 0.12 * k, twist: 0.3, L: [3.4, -2.6], R: [-3, 3.2], gun: { at: [2 - 0.6 * k, 4, 2.2], dir: [1, -0.05, 0.02 + 0.04 * k], hold: 5.4, still: true }, head: { yaw: -0.28, pitch: 0.1, roll: 0 }, gear: [-0.05 * k, 0.04 * k] }),
    },
    prone: { gun: { at: [-0.4, 2.8, 8], dir: [-0.1, -0.05, 1], hold: 5 } },
    cheer: { aim: [0.2, 0, 1] },
    hang: { gun: { at: [2.4, 4, 2], dir: [0.7, -0.3, 0.4], one: true } },
    idle: ['lookAround', 'wipe'],
    moves: {
        // Rams the barrel into the ground and kneels over it
        Deploy: (h) => once(1, 10, keyed([[0, rest(h)], [0.35, { z: 12, lean: -0.15, L: [1, -3], R: [-1, 3], hr: [4, 2, 12.6], hl: [4, -2, 12.2], aim: [0.1, 0, -1], el: [0, -1, 0], er: [0, 1, 0] }, 'out'], [0.6, { ...drilled, z: 7 }, 'in'], [0.75, { ...drilled, z: 8 }], [1, drilled]])),
        Deployed: () => loop(0.8, 8, (t) => { const s = sin(t * TAU), q = cos(t * TAU * 3); return keyed([[0, { ...drilled, z: 7.6 + 0.2 * s, roll: 0.04 * q, head: { yaw: 0.1 * s, pitch: 0.3, roll: 0.06 * q }, gear: [0.04 * q, 0.05 * s] }], [1, drilled]])(0); }),
        DeployedFire: () => once(0.8, 9, (t) => { const q = sin(t * 50) * sin(t * Math.PI); return keyed([[0, { ...drilled, z: 7.6 + 0.3 * q, lean: 0.35 + 0.05 * q, roll: 0.05 * q, head: { yaw: 0, pitch: 0.3 + 0.1 * q, roll: 0 } }], [1, drilled]])(0); }),
        DeployedIdle: () => once(2, 12, keyed([[0, drilled], [0.3, { ...drilled, z: 8.4, lean: 0.1, hl: [2.6, -0.8, 12.4], head: { yaw: 0, pitch: -0.1, roll: 0 } }], [0.6, { ...drilled, z: 8.4, lean: 0.1, hl: [2.4, -4.2, 12], head: { yaw: 0.4, pitch: -0.1, roll: 0 } }], [1, drilled]])),
        Undeploy: (h) => once(0.8, 8, keyed([[0, drilled], [0.45, { ...drilled, z: 10.4, lean: 0.05, hr: [4.4, 1.6, 9], hl: [4.4, -1.6, 8.6] }], [1, rest(h)]])),
    },
};

// In the air: the gun points forward and down
export const FLYER = {
    ...RIFLE,
    arms: (a, s) => ({ gun: { at: [2.8 + 0.4 * s * cos(a), 2.8, 3.2], dir: [0.95, -0.3, -0.1], hold: 5.4 } }),
    free: { gun: { at: [2.4, 4.4, 1.6], dir: [0.9, 0.1, -0.5], one: true } },
    fire: { ...RIFLE.fire, shots: 3 },
    idle: ['wave', 'lookAround'],
};
// Lies down behind the bipod
const lying = { z: 2.5, hx: -2.5, lean: 1.43, level: 0.92, share: 1, L: [-12.6, -5.6, 1.5], R: [-12.6, 5.6, 1.5], foot: [2.6, 2.6], toe: 0.5, knee: { L: [0, -1, -0.3], R: [0, 1, -0.3] }, el: [1, -0.6, -0.4], er: [1, 0.6, -0.4], gun: { at: [-2, 1.6, 9.8], dir: [-0.14, -0.03, 1], hold: 5 }, head: { yaw: -0.1, pitch: 0.05, roll: 0.12 } };
export const SNIPER = {
    ...RIFLE,
    arms: (a, s) => ({ gun: { at: [2.8 + 0.4 * s * cos(a), 3.4, 3], dir: [0.78, -0.4 + 0.08 * s * cos(a), 0.52], hold: 6 } }),
    fire: { ...RIFLE.fire, shots: 1 },
    idle: ['wipe', 'lookAround'],
    moves: {
        Deploy: (h) => once(0.9, 9, keyed([[0, rest(h)], [0.45, { ...free(h), z: 6.4, lean: 0.75, L: [3.6, -2.6], R: [-4.4, 2.6, 1.7], foot: [0, 0.9], hl: [6.6, -4, -1] }], [0.8, lying, 'in'], [1, lying]])),
        Deployed: () => loop(2.6, 6, (t) => keyed([[0, lying], [0.5, { ...lying, lean: 1.41 }], [1, lying]])(t)),
        DeployedFire: () => once(0.8, 9, (t) => { const k = t < 0.34 ? 0 : max(0, 1 - (t - 0.34) * 3); return keyed([[0, { ...lying, hx: -2.5 - 0.8 * k, gun: { ...lying.gun, at: [-2 - 0.3 * k, 1.6, 9.8 - 1.2 * k], dir: [-0.14 - 0.08 * k, -0.03, 1] } }], [1, lying]])(0); }),
        DeployedIdle: () => once(2.4, 10, keyed([[0, lying], [0.3, { ...lying, hl: [-3, -1.6, 13.4], gun: { ...lying.gun, one: true }, lean: 1.36 }], [0.6, { ...lying, hl: [-3, 0.4, 14], gun: { ...lying.gun, one: true }, lean: 1.36, head: { yaw: 0.3, pitch: 0, roll: 0 } }], [1, lying]])),
        Undeploy: (h) => once(0.8, 8, keyed([[0, lying], [0.5, { ...free(h), z: 6.4, lean: 0.75, L: [3.6, -2.6], R: [-4.4, 2.6, 1.7], foot: [0, 0.9], hl: [6.6, -4, -1] }], [1, rest(h)]])),
    },
};
