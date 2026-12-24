// Ways to carry and use things; what somebody does with powers of his own is in powers.mjs. A stance has
//   carry(a, s)   the arms while standing (s = 0) and going (s = 1); a = phase of the steps, the left foot is in front at 0
//   alert, spare  on the watch; how the right hand holds the thing while the left one is busy
//   fire          { seconds, poses, shots, kick(t), pose(k) }: aiming, k = recoil 0..1; kick(t) instead of `shots` when it is no gun
//   prone, crawl(a), cheer, hang, swim, wet(aiming, k), post(k)     on the belly, joy, parachute, in the water, kneeling behind sandbags
//   gait, stand   how he goes (gait.mjs) and stands         idle [2]   gestures.mjs          moves   clips of his own instead of the common ones
//   both          both hands belong to the weapon           ends       how far it reaches behind and before the hand
//   flat          roll of the thing when it lies beside somebody on his back and on his face, and how high the hand is then: [1.5, -1.5, 4]
//   load          how thick (0..1) what is on the back is, for those who fall on it          size, broad, elbow   see HUMAN.clip
//   front         centimetres by which he is thicker in front than a slim man, for those who lie on their belly
// Lengths are centimetres in the frame of the body, see lib/human.mjs: hips at 0, shoulders at z = 50, y = 18, eyes at 73; an arm is 65 long.

const { sin, cos, max } = Math;

/** An empty hand: hangs down (s = 0) or goes against the legs (s = 1); side = 1 for the right one. */
export const swing = (a, s, side, { out = 0, reach = 1 } = {}) => { const c = cos(a) * side; return [6 + s * (6 + 19 * c * reach), side * (24 + out - s * (3 + 4 * max(0, c))), -9 + s * (17 + 11 * c * reach)]; };
/** Elbow after elbow: hands on the ground for the crawl. */
const pulling = (a, aim, high = 0) => ({ onL: [41 - 9 * cos(a), -20, 6 + high], onR: [41 + 9 * cos(a), 18, 8 + high], aim });

// ---- long guns in both hands. They lie across the body, muzzle to the left; to shoot, the butt goes into the shoulder and the eye behind the sight.
// All of them have the grip at 0, the butt 29 behind it and the fore-end 30 before it; sight = height of the line of sight above the grip.
const FORE_END = [30, 0, 6], sighted = (sight) => 65.5 - sight;
const rifle = ({ sight = 16.5, muzzle = 69, shots = 3 } = {}) => ({
    both: true, ends: [-29, muzzle],
    carry: (a, s) => ({ gun: { at: [20 + 1.5 * s * cos(a), 14 - s, 14 + 5 * s + 1.2 * s * cos(2 * a)], dir: [0.8 - 0.16 * s, -0.62 + 0.08 * s * cos(a), 0.16 + 0.3 * s + 0.04 * s * cos(2 * a)], left: FORE_END } }),
    alert: { gun: { at: [26, 11, sighted(sight) - 9], dir: [0.9, -0.12, -0.4], left: FORE_END, still: true }, twist: 0.3, el: [0.1, -0.7, -1], er: [-0.3, 1, -0.6] },
    spare: { gun: { at: [20, 25, 10], dir: [0.34, 0.1, 0.94], one: true } },
    fire: {
        shots,
        pose: (k) => ({
            z: 91.5 - 0.7 * k, hx: -1.6 * k, lean: 0.15 - 0.035 * k, twist: 0.55 + 0.03 * k, L: [21, -14, 0], R: [-22, 14, 0], toe: [0.1, 0.7], foot: [0, 0.05], gear: [-0.05 * k, 0],
            gun: { at: [27 - 2.4 * k, 8.5, sighted(sight) + 0.5 * k], dir: [1, -0.03, 0.01 + 0.035 * k], left: FORE_END, still: true }, el: [0.2, -0.5, -1], er: [-0.3, 1, -0.4], head: { yaw: 0, pitch: 0.2 - 0.03 * k, roll: 0.25 },
        }),
    },
    prone: { twist: 0.12, gun: { at: [44, 9, 40.5 - sight], dir: [1, -0.02, 0.01], left: [22, 0, 3], ground: true }, head: { yaw: 0, pitch: 0.1, roll: 0.2 } },
    crawl: (a) => ({ gun: { at: [42 + 5 * cos(a), 12, 19 + 2 * sin(a)], dir: [0.72, -0.68, 0.14], left: FORE_END, ground: true } }),
    cheer: { aim: [0.15, 0.1, 1] },
    hang: { gun: { at: [18, 15, 12], dir: [0.5, -0.55, 0.65], one: true } },
    // In the water the weapon stays above the surface, 36 cm over the hips
    wet: (aiming, k = 0) => ({ gun: aiming ? { at: [30 - 3 * k, 9, 53], dir: [1, -0.04, 0.02 + 0.05 * k], one: true } : { at: [30, 18, 58], dir: [0.8, -0.45, 0.4], one: true } }),
    swim: { hr: [-6, 28, 104], aim: [-0.2, -0.06, 1], er: [-0.6, 1, 0] },
    // Behind the sandbags he lies in the stock of a machine gun, whose bipod stands on them; the left hand presses the butt into the shoulder.
    post: (k) => ({ lean: 0.5 - 0.02 * k, twist: 0.42, gun: { at: [34 - 1.4 * k, 9, 78 + 0.4 * k], dir: [1, -0.02, 0.012 * k], left: [-20, 1, -4], ground: true }, el: [-0.2, -1, -0.6], er: [-0.3, 1, -0.5], gear: [-0.03 * k, 0], head: { yaw: 0, pitch: 0.16, roll: 0.2 } }),
    idle: ['wipe', 'inspect'],
});
export const RIFLE = { ...rifle(), load: 0.8 };
// Machine pistols have a low sight and are held a little higher
export const SMG = { ...rifle({ sight: 12.5, muzzle: 51 }), load: 0.3, idle: ['stamp', 'dance'] };
export const SWIMMER = { ...rifle({ sight: 12.5, muzzle: 56 }), load: 0.7, idle: ['listen', 'pushUps'] };
// In the air the gun points forward and down
export const FLYER = {
    ...rifle({ sight: 14, muzzle: 62 }), load: 1,
    carry: (a, s) => ({ gun: { at: [18 + 2 * s * cos(a), 14, 17], dir: [0.9, -0.38, -0.12], left: [28, 0, 1] } }),
    spare: { gun: { at: [18, 26, 8], dir: [0.86, 0.1, -0.5], one: true } }, idle: ['wave', 'lookAround'],
};

// ---- pistols
const TURNED_UP = { aim: [0.1, 0, 1] };
// In the right hand, supported by the left one when it shoots
export const PISTOL = {
    ends: [-5, 20],
    carry: (a, s) => ({ hr: [16 + s * (3 + 8 * cos(a)), 23, 5 + s * (8 + 5 * cos(a))], aim: [0.88, -0.05, -0.46 + 0.3 * s], er: [-1, 0.5, 0], hl: swing(a, s, -1) }),
    alert: { gun: { at: [31, 5, 32], dir: [0.86, -0.06, -0.5], left: [-1, -3, -3] }, el: [-0.3, -1, -0.6], er: [-0.3, 1, -0.6] },
    fire: { shots: 2, pose: (k) => ({ z: 93 - 0.6 * k, hx: -k, lean: 0.12 - 0.04 * k, L: [15, -15, 0], R: [-15, 15, 0], toe: [0.1, 0.5], gun: { at: [51 - 5 * k, 3, 62 + 5 * k], dir: [1, 0, 0.02 + 0.32 * k], left: [-2, -3, -3] }, el: [-0.2, -1, -0.8], er: [-0.2, 1, -0.6], head: { yaw: 0, pitch: 0.12, roll: 0.04 } }) },
    prone: { gun: { at: [50, 3, 23], dir: [1, 0, 0.02], left: [-2, -3, -3], ground: true } },
    crawl: (a) => pulling(a, [-0.1, -0.2, 1]),
    cheer: TURNED_UP, wet: (aiming, k = 0) => (aiming ? { hr: [50 - 5 * k, 10, 61 + 5 * k], aim: [1, 0, 0.3 * k] } : { hr: [30, 27, 60], aim: [0.85, -0.2, 0.45] }), swim: { hr: [-6, 28, 104], aim: [-0.1, 0, 1], er: [-0.6, 1, 0] },
    idle: ['hat', 'watch'],
};
// Fires standing sideways with the arm stretched out, the other hand on the back: officers, cowboys
export const DUEL = {
    ...PISTOL,
    fire: { shots: 2, pose: (k) => ({ z: 95, lean: 0.02 - 0.04 * k, twist: -0.95, L: [-14, -13, 0], R: [16, 11, 0], toe: [1.1, -0.1], gun: { at: [72 - 6 * k, 9, 61 + 7 * k], dir: [1, 0, 0.42 * k], one: true, still: true }, hl: [-14, -13, 8], el: [-0.4, -1, 0], er: [0, 0.4, -1], head: { yaw: 0, pitch: 0.05, roll: 0 } }) },
    idle: ['twirl', 'laugh'],
};
// One in each hand; the left one is part of the lower arm and points where that points to. Both fire in turn.
const beat = (t, ...times) => Math.max(...times.map((at) => (t < at ? 0 : max(0, 1 - (t - at) * 5))));
export const TWIN = {
    ends: [-5, 20], size: 0.96, broad: 0.92,
    carry: (a, s) => { const c = cos(a) * s; return { hr: [21 + 10 * c, 21, 11 + 5 * c], hl: [21 - 10 * c, -21, 11 - 5 * c], aim: [1, 0, -0.2 + 0.2 * c], el: [-1, -0.5, -0.2], er: [-1, 0.5, -0.2] }; },
    gait: { way: 218, seconds: 0.68, yaw: 0.2, tilt: 0.09, sway: 2.4, wide: 6, lean: 0.17 }, stand: { L: [8, -15, 0], R: [-5, 13, 0], hy: 2, pelvis: [0, 0.05] }, alert: { hr: [30, 17, 26], hl: [30, -17, 26], aim: [1, 0, -0.12] },
    fire: { kick: (t) => t, pose: (t) => { const r = beat(t, 0.34, 0.68), l = beat(t, 0.5, 0.84); return { z: 92, lean: 0.1, twist: 0.1 * (r - l), L: [16, -18, 0], R: [-14, 18, 0], hr: [55 - 7 * r, 13, 58 + 4 * r], aim: [1, 0, 0.32 * r], hl: [55 - 7 * l, -13, 58 + 4 * l], el: [-0.3, -1, -0.8], er: [-0.3, 1, -0.8], head: { yaw: 0.06 * (r - l), pitch: 0.05, roll: 0 } }; } },
    prone: { onR: [54, 17, 22], onL: [54, -17, 22], aim: [-0.18, 0, 1] }, crawl: (a) => pulling(a, [-0.1, -0.2, 1]), cheer: TURNED_UP,
    wet: (aiming, k = 0) => ({ hr: [aiming ? 52 : 40, 15, 57], aim: [1, 0, aiming ? 0.3 * k : 0.3], hl: [aiming ? 52 : 40, -15, 57], el: [-0.3, -1, -0.8], er: [-0.3, 1, -0.8] }), swim: { hr: [-6, 28, 104], aim: [-0.1, 0, 1], er: [-0.6, 1, 0] },
    idle: ['twirl', 'comb'],
};

// ---- tubes on the right shoulder: the axis is 14 above the grip, a second grip is 20 before the first one
const SECOND_GRIP = [20, -3, 2];
export const LAUNCHER = {
    both: true, ends: [-52, 64], flat: [-1.5, -1.5, 8], load: 0.4, front: 1,
    carry: (a, s) => ({ gun: { at: [23, 20, 54 + s * cos(2 * a)], dir: [0.92, -0.05, 0.34 + 0.03 * s * cos(2 * a)], left: SECOND_GRIP }, el: [0.2, -1, -0.8], er: [0, 1, -0.7] }),
    alert: { gun: { at: [23, 20, 50], dir: [1, -0.04, 0.1], left: SECOND_GRIP } }, spare: { gun: { at: [23, 20, 54], dir: [0.92, -0.05, 0.34], one: true } },
    gait: { way: 196, lift: 14, seconds: 0.74, lean: 0.17, wide: 9 },
    fire: { shots: 1, pose: (k) => ({ z: 90 - 3 * k, hx: -5 * k, lean: 0.12 - 0.14 * k, twist: 0.12 + 0.12 * k, L: [22, -16, 0], R: [-22, 17, 0], toe: [0.1, 0.6], foot: [-0.08 * k, 0.05], gun: { at: [24 - 7 * k, 20, 47.5], dir: [1, -0.03, 0.03 + 0.12 * k], left: SECOND_GRIP }, el: [0.2, -1, -0.8], er: [0, 1, -0.7], head: { yaw: 0.04, pitch: 0.06, roll: 0.06 }, gear: [-0.08 * k, 0] }) },
    prone: { lean: 1.2, gun: { at: [38, 19, 29], dir: [1, -0.02, 0.04], left: SECOND_GRIP, ground: true } }, crawl: (a) => ({ gun: { at: [38 + 4 * cos(a), 19, 30], dir: [0.98, -0.05, 0.14], left: SECOND_GRIP, ground: true } }),
    cheer: { aim: [0.3, 0, 1] }, hang: { gun: { at: [22, 21, 40], dir: [0.7, -0.1, 0.7], one: true } },
    post: (k) => ({ lean: 0.16 - 0.1 * k, twist: 0.1, R: [-10.6, 12, 0], gun: { at: [24 - 5 * k, 20, 48], dir: [1, -0.02, 0.05 + 0.08 * k], left: SECOND_GRIP }, el: [0.2, -1, -0.8], er: [0, 1, -0.7], head: { yaw: 0.04, pitch: 0.06, roll: 0.06 }, gear: [-0.05 * k, 0] }),
    idle: ['heave', 'lookAround'],
};

// ---- things with a handle, tools, sticks
// A case hangs from the right hand. At work he kneels before the thing and uses both hands.
export const CASE = {
    ends: [-20, 22], flat: [1.57, 1.57, 8],
    carry: (a, s) => ({ hr: [5 + 7 * s * cos(a), 27, -12], fist: [1, 0, 0], aim: [1, 0, 0.1 * s * cos(a - 0.6)], hl: swing(a, s, -1), roll: -0.03 }),
    gait: { way: 200, lift: 15, seconds: 0.72, tilt: 0.07 },
    fire: { seconds: 1.2, poses: 14, kick: (t) => max(0, sin(t * Math.PI * 6)), pose: (k) => ({ z: 52, lean: 0.52 + 0.05 * k, L: [24, -14, 0], R: [-34, 13, 0], foot: [0, 1.2], onR: [30, 27, 36], fist: [1, 0, 0], aim: [0.84, 0, 0.54], onL: [52 + 6 * k, -8 + 5 * k, 40 + 10 * k], head: { yaw: -0.1, pitch: 0.25, roll: 0 } }) },
    prone: { onR: [34, 28, 10], onL: [40, -18, 7], fist: [1, 0, 0], aim: [0, 0.1, 1], turned: 1.5 }, crawl: (a) => ({ ...pulling(a, [0, 0.1, 1]), fist: [1, 0, 0], turned: 1.5 }), cheer: { fist: [1, 0, 0], aim: [1, 0, 0.1] },
    idle: ['drink', 'watch'],
};
// A long handle in both hands: over the shoulder on the way; at work the blade goes into the ground and throws what it lifts over the shoulder
const HANDLE = [35, 0, 0], digging = (t) => (t < 0.34 ? -sin((t / 0.34) * Math.PI * 0.5) : t < 0.5 ? -1 + (t - 0.34) * 12.5 : max(0, 1 - (t - 0.5) * 2));
export const DIGGER = {
    both: true, ends: [-8, 112],
    carry: (a, s) => ({ gun: { at: [22, 22, 26 + s * cos(2 * a)], dir: [-0.5, 0.05, 0.86], one: true }, hl: swing(a, s, -1) }), stand: { lean: 0.12, z: 94 }, spare: {},
    gait: { way: 180, lean: 0.24, lift: 12, seconds: 0.76, z: 87 },
    fire: { seconds: 1.4, poses: 18, kick: digging, pose: (k) => { const up = max(0, k), down = max(0, -k); return { z: 90 - 10 * down, lean: 0.24 + 0.42 * down - 0.1 * up, twist: 0.2 - 0.6 * up, L: [24, -14, 0], R: [-18, 14, 0], gun: { at: [12 - 6 * up, 18 - 6 * up, 28 + 10 * up], dir: [0.9 - 0.4 * up, -0.1 - 0.5 * up, -0.2 - 0.15 * down + 0.8 * up], left: HANDLE }, el: [0, -1, -0.4], er: [-0.5, 1, 0], head: { yaw: 0, pitch: 0.3 - 0.4 * up, roll: 0 } }; } },
    prone: { onR: [40, 26, 6], onL: [44, -18, 6], aim: [0, 0.4, 1] }, crawl: (a) => pulling(a, [0, 0.3, 1]), cheer: { aim: [0.1, 0.1, 1] },
    idle: ['wipe', 'lean'],
};
// Empty hands. Fists up, a clumsy punch.
export const BARE = {
    carry: (a, s) => ({ hr: swing(a, s, 1), hl: swing(a, s, -1), aim: [0.6, 0, -0.8], fist: [0, 0, 0] }),
    alert: { hr: [22, 16, 22], hl: [24, -16, 24] },
    fire: { shots: 1, pose: (k) => ({ z: 92, lean: 0.1 + 0.1 * k, twist: 0.25 - 0.75 * k, L: [16, -15, 0], R: [-16, 14, 0], foot: [0, 0.5 * k], hr: [26 + 35 * k, 12 - 9 * k, 50 + 8 * k], hl: [28 - 8 * k, -13, 56], aim: [1, 0, 0], fist: [0, 0, 0], head: { yaw: 0.1 * k, pitch: 0.08, roll: 0 } }) },
    prone: { onR: [46, 14, 6], onL: [44, -14, 6], aim: [0, 0, 1] }, crawl: (a) => pulling(a, [0, 0, 1]), cheer: { aim: [0.2, 0, 1], fist: [0, 0, 0] },
    idle: ['wave', 'watch'],
};
export const LADY = { ...BARE, size: 0.95, broad: 0.9, stand: { L: [3, -9, 0], R: [-3, 9, 0], hy: 2, pelvis: [0, 0.05] }, gait: { way: 182, lift: 14, wide: 4, yaw: 0.22, tilt: 0.1, sway: 2.6, lean: 0.1, seconds: 0.68 }, idle: ['wave', 'lookAround'] };
export const BIG = { ...BARE, gait: { way: 170, duty: 0.43, lift: 11, wide: 13, sway: 3.6, tilt: 0.04, bob: 3, lean: 0.03, seconds: 0.76 }, stand: { L: [5, -17, 0], R: [-3, 17, 0], lean: -0.03 }, carry: (a, s) => ({ hr: swing(a, s, 1, { out: 6 }), hl: swing(a, s, -1, { out: 6 }), aim: [0.9, 0, 0.1], fist: [0, 0, 1], er: [-1, 0.8, 0], el: [-1, -0.8, 0] }), idle: ['laugh', 'wipe'] };
// Bat over the shoulder; he winds up and swings it round
export const BATTER = {
    ...BARE, ends: [-6, 78],
    carry: (a, s) => ({ hr: [19, 21, 36 + 2 * s * cos(2 * a)], aim: [-0.66, 0.1, 0.74], hl: swing(a, s, -1) }), alert: { hr: [22, 18, 44], hl: [22, 10, 40], aim: [-0.3, 0.3, 0.9] },
    fire: { seconds: 0.9, poses: 14, kick: (t) => (t < 0.3 ? -t / 0.3 : t < 0.44 ? -1 + ((t - 0.3) / 0.14) * 2 : 1 - (t - 0.44) * 1.3), pose: (k) => ({ z: 90, lean: 0.14, twist: 0.25 - 1.15 * k, pelvis: [-0.35 * k, 0], L: [20, -18, 0], R: [-18, 18, 0], foot: [0, max(0, k) * 0.7], gun: { at: [34, 5 - 11 * k, 42], dir: [k > -0.2 ? 0.9 : 0.1, 0.6 - 0.9 * k, 0.4 - 0.4 * k], left: [9, 0, 0] }, head: { yaw: 0, pitch: 0.06, roll: 0 } }) },
    prone: { onR: [40, 26, 6], onL: [44, -18, 6], aim: [0, 0.3, 1] }, idle: ['stretch', 'lookAround'],
};

// ---- men in armour whose weapons are their arms
const spread = (c, s) => ({ hr: [10 + 15 * s * c, 32, -5 + 9 * s * max(0, c)], hl: [10 - 15 * s * c, -32, -5 + 9 * s * max(0, -c)], el: [-0.6, -1, 0], er: [-0.6, 1, 0], aim: [0.5, 0, -0.9], fist: [0, 0, 0] });
const HEAVY = { way: 170, duty: 0.5, reach: 0.42, strike: 0.2, push: 0.7, lift: 9, tuck: 0.95, z: 87.5, bob: 2.4, lean: 0.12, sway: 3.8, tilt: 0.06, yaw: 0.14, twist: 0.18, wide: 13, seconds: 0.8 };
// Draws both arms back, throws them forward and holds against the lightning
export const FISTS = {
    size: 1.03, broad: 1.14, load: 0.9, front: 3, elbow: 11, carry: (a, s) => spread(cos(a), s), stand: { L: [5, -17, 0], R: [-4, 17, 0] }, gait: HEAVY, alert: { hr: [30, 26, 18], hl: [30, -26, 18] },
    fire: {
        seconds: 0.9, poses: 14, kick: (t) => (t < 0.2 ? -t * 5 : t < 0.34 ? -1 + ((t - 0.2) / 0.14) * 2 : max(0, 1 - max(0, t - 0.7) * 3.4)),
        pose: (k) => { const b = max(0, -k), f = max(0, k), shake = f * 0.8 * sin(k * 90); return { z: 90 - 3 * f, hx: 5 * f - 6 * b, lean: 0.1 - 0.16 * b + 0.12 * f, L: [22, -18, 0], R: [-22, 19, 0], toe: [0.1, 0.5], foot: [0, 0.12 * f], hr: [22 + 32 * f - 14 * b, 30 - 15 * f, 30 + 18 * f + shake], hl: [22 + 32 * f - 14 * b, -30 + 15 * f, 30 + 18 * f - shake], el: [-0.4, -1, -0.2], er: [-0.4, 1, -0.2], aim: [1, 0, 0], fist: [0, 0, 0], head: { yaw: 0, pitch: 0.08, roll: 0 }, gear: [-0.05 * f, 0] }; },
    },
    prone: { onR: [48, 24, 12], onL: [48, -24, 12], aim: [0, 0, 1] }, crawl: (a) => pulling(a, [0, 0, 1], 6), cheer: {},
    idle: ['clang', 'flex'],
};
// Arms like an ape; both fists go up over the head and down on the enemy
export const BRUTE = {
    ...FISTS, size: 1.12, broad: 1.26, load: 0.5, elbow: 8, gait: { ...HEAVY, way: 184, lean: 0.26, yaw: 0.2, twist: 0.26, seconds: 0.82 }, stand: { L: [6, -20, 0], R: [-5, 20, 0], z: 93, lean: 0.12 },
    carry: (a, s) => { const c = cos(a) * s; return { hr: [15 + 17 * c, 38, -4 + 8 * max(0, c)], hl: [15 - 17 * c, -38, -4 + 8 * max(0, -c)], el: [-0.4, -1, 0.1], er: [-0.4, 1, 0.1], aim: [0.5, 0, -0.9], fist: [0, 0, 0] }; },
    fire: {
        seconds: 0.9, poses: 14, kick: (t) => (t < 0.24 ? -t / 0.24 : t < 0.34 ? -1 + ((t - 0.24) / 0.1) * 2 : max(0, 1 - max(0, t - 0.5) * 2.4)),
        pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 90 + 5 * b - 10 * f, hx: 8 * f - 4 * b, lean: 0.12 - 0.26 * b + 0.5 * f, L: [23, -20, 0], R: [-22, 20, 0], foot: [0, 0.5 * f], hr: [26 - 22 * b + 28 * f, 24 - 14 * b - 14 * f, 34 + 60 * b + 2 * f], hl: [26 - 22 * b + 28 * f, -24 + 14 * b + 14 * f, 34 + 60 * b + 2 * f], el: [0.2, -1, 0.2], er: [0.2, 1, 0.2], aim: [1, 0, 0], fist: [0, 0, 0], head: { yaw: 0, pitch: -0.2 * b + 0.1 * f, roll: 0 } }; },
    },
    idle: ['flex', 'drum'],
};
