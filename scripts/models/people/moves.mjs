// Movements of people in the poses of lib/rig.mjs. A `hold` (holds.mjs) says how somebody carries, aims and gestures;
// movements(hold, names, size) makes the clips of a rig from it. Clips have the names of the sequences of the game.
import { TAU, add, clamp, mulMat, norm, rotX, rotY, rotZ, scale, transposed, turnBy } from '../lib/math.mjs';
import { EASE, keyedBy, loop, mix, once } from '../lib/keys.mjs';
import { PERSON } from '../lib/rig.mjs';

const { sin, cos, abs, max, PI } = Math;

// ---- poses with all their fields, so that they can be mixed
const STAND = {
    x: 0, y: 0, z: 11.5, hx: 0, hy: 0, lean: 0.03, roll: 0, turn: 0, twist: 0, pelvis: [0, 0], toe: 0.2, level: 0.75, gear: [0, 0],
    L: [0.9, -2.3, 0.9], R: [-0.8, 2.3, 0.9], foot: [0, 0], knee: { L: [1, -0.12, 0.1], R: [1, 0.12, 0.1] },
    hl: [1, -5, -0.8], hr: [1, 5, -0.8], el: [-0.5, -1, -0.5], er: [-0.5, 1, -0.5], aim: [1, 0, -0.2], head: { yaw: 0, pitch: 0, roll: 0 },
};
function full(p) {
    const q = { ...STAND, ...p, head: { ...STAND.head, ...p.head }, knee: { ...STAND.knee, ...p.knee } }, g = p.gun;
    for (const side of ['L', 'R']) q[side] = STAND[side].map((v, i) => q[side][i] ?? v);
    if (g) {
        const twist = transposed(rotZ(g.still ? q.twist : 0)), dir = norm(turnBy(twist, g.dir));
        q.hr = turnBy(twist, g.at);
        q.aim = dir;
        if (!g.one) q.hl = add(add(q.hr, scale(dir, g.hold ?? 6)), [0, 0, -0.3]);
        delete q.gun;
    }
    q.share ??= 0.35 + 0.65 * clamp(abs(q.lean) / 1.1);
    return q;
}
export const keyed = keyedBy(full);
const reversed = ([options, pose], seconds) => [{ ...options, seconds }, (t) => pose(1 - t)];
// Feet given in the frame of the hips: for bodies in the air, which turn as a whole.
const flying = (p) => { const m = mulMat(rotY(p.lean ?? 0), rotX(p.roll ?? 0)), foot = (v) => add([p.hx ?? 0, p.hy ?? 0, p.z], turnBy(m, v)), down = (v) => turnBy(m, v); return { ...p, share: 1, L: foot(p.L), R: foot(p.R), foot: (p.foot ?? [0.5, 0.5]).map((v) => v + (p.lean ?? 0)), knee: { L: down([1, -0.2, 0]), R: down([1, 0.2, 0]) } }; };

// ---- standing and walking
export const rest = (h, p) => ({ ...h.arms(0, 0), ...h.stance, ...p });
const free = (h, p) => rest(h, { ...h.free, ...p });
const swayOf = (a) => sin(a) * 0.8 + sin(a * 2) * 0.2;
const standing = (h, { alert = 0 } = {}) => (t) => {
    const a = t * TAU, s = swayOf(a), breath = sin(a * 2);
    return full({ ...rest(h), z: 11.5 - alert * 0.6 + breath * 0.09, hy: s * (0.55 - alert * 0.3), pelvis: [0, s * 0.05], roll: -s * 0.025, lean: 0.03 + alert * 0.08 + breath * 0.012, twist: -s * 0.06, head: { yaw: sin(a + 0.6) * (alert ? 0.55 : 0.4), pitch: 0.02 + breath * 0.02, roll: s * 0.04 }, gear: [breath * 0.02, 0] });
};

// Way of one foot: on the ground during the first half of the round, then through the air to the front.
export const step = ({ A, lift }) => (a) => {
    const u = (((a / TAU) % 1) + 1) % 1, v = (u - 0.5) * 2;
    if (u < 0.5) { const tip = u < 0.1 ? -0.35 * (1 - u / 0.1) : u > 0.34 ? ((u - 0.34) / 0.16) * 0.6 : 0; return { x: A * (1 - 4 * u), z: 0.9 + (tip > 0 ? sin(tip) * 2.3 : -sin(tip) * 1.5), tip }; }
    const tip = v < 0.2 ? 0.6 + v : 0.8 - 1.15 * ((v - 0.2) / 0.8);
    return { x: -A + 2 * A * EASE.soft(v), z: 0.9 + sin(PI * v) * lift + (tip > 0 ? sin(tip) * 2.3 : -sin(tip) * 1.5), tip };
};
const GAIT = { A: 5.7, lift: 1.5, seconds: 0.64, z: 11.05, lean: 0.17, bob: 0.4, sway: 0.5, yaw: 0.3, tilt: 0.1, wide: 1.9 };
const walking = (h, gait) => {
    const g = { ...GAIT, ...h.gait, ...gait }, foot = step(g);
    return loop(g.seconds, 8, (t) => {
        const a = t * TAU, c = cos(a), s = sin(a), l = foot(a), r = foot(a + PI);
        return full({ ...h.arms(a, 1), z: g.z - g.bob * cos(2 * a - 0.5), hy: -g.sway * s, lean: g.lean + 0.035 * cos(2 * a), roll: g.tilt * 0.4 * s, pelvis: [g.yaw * c, -g.tilt * s], twist: -g.yaw * 0.85 * c, L: [l.x, -g.wide, l.z], R: [r.x, g.wide, r.z], foot: [l.tip, r.tip], head: { yaw: g.yaw * 0.75 * c, pitch: 0.03 * cos(2 * a), roll: -0.04 * s }, gear: [0.07 * cos(2 * a - 1.2), 0.06 * s], ...g.arms?.(a) });
    }, 4 * g.A);
};

// ---- on the ground
const PRONE = { z: 2.5, hx: -2.5, lean: 1.43, level: 0.92, share: 1, L: [-13.4, -3.4, 1.5], R: [-13.2, 3.8, 1.5], foot: [2.5, 2.5], knee: { L: [0, -1, -0.3], R: [0, 1, -0.3] }, el: [1, -0.6, -0.4], er: [1, 0.6, -0.4] };
export const prone = (h, p) => ({ ...PRONE, ...h.prone, ...p });
const crouched = (h) => free(h, { z: 6.4, lean: 0.75, L: [3.6, -2.6], R: [-4.4, 2.6, 1.7], foot: [0, 0.9], hl: [6.6, -4, -1] });
const downwards = (h) => once(0.5, 6, keyed([[0, rest(h)], [0.45, crouched(h)], [1, prone(h), 'in']]));
const crawling = (h) => loop(1, 8, (t) => {
    const a = t * TAU, c = cos(a), s = sin(a), foot = (q, side) => [-13 + 3.2 * cos(q), side * (3.4 + 1.6 * max(0, cos(q))), 1.5 + max(0, sin(-q)) * 0.7], p = prone(h);
    const arms = p.gun ? { gun: { ...p.gun, at: [p.gun.at[0], p.gun.at[1], p.gun.at[2] + c * 0.7], dir: [p.gun.dir[0], p.gun.dir[1] + s * 0.16, p.gun.dir[2]] } } : { hl: [2.2, -4.2, 10.4 - 3 * c], hr: [2.2, 4.2, 10.4 + 3 * c] };
    return full({ ...p, ...arms, z: 2.6 + 0.2 * cos(2 * a), roll: 0.13 * s, turn: 0.09 * c, pelvis: [0, -0.2 * s], twist: -0.12 * c, L: foot(a, -1), R: foot(a + PI, 1), gear: [0, 0.12 * s] });
}, 24);
const kicks = (t, n = 2) => { let k = 0; for (let i = 0; i < n; i++) { const d = t - 0.34 - i * 0.17; if (d >= 0) k = max(0, 1 - i * 0.12 - d * 4.2); } return k; };
const firing = (h) => once(h.fire.seconds ?? 0.8, h.fire.poses ?? 9, (t) => full(h.fire.pose(h.fire.kick?.(t) ?? kicks(t, h.fire.shots ?? 2), t)));
const firingProne = (h) => once(h.fire.seconds ?? 0.8, h.fire.poses ?? 9, (t) => { const k = h.fire.kick?.(t) ?? kicks(t, h.fire.shots ?? 2), p = prone(h), back = (v) => [v[0] - 0.25 * k, v[1], v[2] - 0.8 * k]; return full({ ...p, hx: p.hx - 0.5 * k, lean: p.lean - 0.04 * k, gear: [-0.06 * k, 0], ...(p.gun ? { gun: { ...p.gun, at: back(p.gun.at) } } : { hr: back(p.hr), hl: back(p.hl) }) }); });

// ---- dying. Everybody ends flat on the ground, near the place where he stood.
const BACK = { z: 2.3, hx: -4, lean: -1.54, share: 1, level: 0, L: [6.6, -2.6, 1.3], R: [6, 4, 1.3], foot: [-1.25, -1.2], knee: { L: [0.3, -0.3, 1], R: [0.3, 0.7, 1] }, hl: [-1.2, -9.4, 9.6], hr: [-1.3, 10.4, 5.4], el: [0, -1, 0.3], er: [0, 1, 0.3], aim: [0.02, 0.75, 0.65], head: { yaw: 0.55, pitch: -0.05, roll: 0.1 } };
const FACE = { z: 2.4, hx: 3, lean: 1.55, share: 1, level: 0, L: [-8, -3.2, 1.4], R: [-7.4, 2.6, 1.4], foot: [2.7, 2.7], knee: { L: [0.2, -1, -0.3], R: [0.2, 1, -0.3] }, hl: [2, -6.4, 13], hr: [2, 8.6, 3.6], el: [0.2, -1, 0], er: [0.2, 1, 0], aim: [0.02, 0.4, -1], head: { yaw: 0.9, pitch: 0.1, roll: 0 } };
const KNEELING = { z: 6.9, hx: -1, lean: 0.2, L: [-6.6, -2.4, 1.4], R: [-6.8, 2.4, 1.4], foot: [1.6, 1.6], knee: { L: [1, -0.1, -0.3], R: [1, 0.1, -0.3] } };
const LIMP = { hl: [2.4, -4.6, -0.6], hr: [2.2, 4.8, -0.8], aim: [0.5, 0.2, -0.8] };

const DEATHS = {
    // Shot: jerks, steps back and falls on his back
    Die1: (h) => once(1.15, 14, keyed([
        [0, h.fire.pose(0, 0)],
        [0.1, { z: 11, hx: -0.8, lean: -0.3, twist: -0.55, L: [2.4, -2], R: [-2.4, 2.6], foot: [-0.3, 0], hl: [3.4, -8.2, 9.4], hr: [2.4, 8.6, 8], aim: [0.3, 0.8, 0.5], head: { yaw: 0.2, pitch: 0.4, roll: 0.2 } }, 'out'],
        [0.32, { z: 10, hx: -2.8, lean: -0.42, twist: 0.2, roll: 0.12, L: [2.2, -2, 1.6], R: [-6, 2.8], foot: [-0.6, 0.2], hl: [4.6, -7, 7], hr: [2, 7.8, 10], aim: [0.2, 0.7, 0.8], head: { yaw: -0.2, pitch: -0.4, roll: -0.2 } }],
        [0.62, { ...BACK, z: 5, lean: -1.2, L: [4.6, -2.2, 4.4], R: [3, 3, 2.2], foot: [-1.1, -0.9], hl: [5.4, -6.4, 9.4], hr: [4.4, 6.8, 9], head: { yaw: 0, pitch: 0.55, roll: 0 } }, 'in'],
        [0.7, { ...BACK, lean: -1.6, L: [7, -2.6, 5], R: [6, 3.6, 3], hl: [-1, -8, 11.6], head: { yaw: 0.2, pitch: -0.25, roll: 0 } }, 'in'],
        [0.8, { ...BACK, z: 3.1, lean: -1.46, L: [6.8, -2.6, 1.8], hl: [0.6, -8.6, 10.6], head: { yaw: 0.35, pitch: 0.15, roll: 0 } }, 'out'],
        [0.9, { ...BACK, head: { yaw: 0.8, pitch: 0, roll: 0.1 } }, 'in'], [1, BACK],
    ])),
    // Blown away: up in an arc, once round, down on the back
    Die2: (h) => once(1.3, 16, keyed([
        [0, rest(h)],
        [0.08, { z: 10.2, hx: -0.5, lean: 0.5, L: [2.4, -2.4], R: [-2, 2.6], hl: [6, -5, 5], hr: [6, 5.4, 5], head: { yaw: 0, pitch: 0.4, roll: 0 } }, 'out'],
        [0.3, flying({ z: 19, hx: -5, lean: -0.9, turn: 0.5, L: [6, -3, -9], R: [3.4, 4, -9.6], hl: [5.4, -8, 9.4], hr: [4.4, 8.4, 9.6], aim: [0.2, 0.6, 0.9], head: { yaw: 0, pitch: 0.4, roll: 0 } }), 'out'],
        [0.46, flying({ z: 19.5, hx: -8, lean: -2.1, turn: 1, L: [5, -4, -8], R: [1.6, 4.6, -10], hl: [3, -9, 9.6], hr: [1.6, 9.6, 9.6], aim: [0, 0.8, 0.7], head: { yaw: 0, pitch: 0.2, roll: 0 } })],
        [0.66, flying({ z: 3.4, hx: -9.5, lean: -1.75, turn: 1.3, L: [4.4, -4, -9.6], R: [6, 3.6, -8.4], hl: [2.4, -8, 11], hr: [3, 9, 9], head: { yaw: 0, pitch: 0.5, roll: 0 } }), 'in'],
        [0.76, flying({ z: 4.6, hx: -10.5, lean: -1.42, turn: 1.4, L: [2, -3.6, -11], R: [3.4, 3.4, -10.4], hl: [1, -9.4, 9], hr: [0.6, 9.8, 7], head: { yaw: 0.3, pitch: -0.1, roll: 0 } }), 'out'],
        [0.88, { ...BACK, hx: -11.5, turn: 1.5, L: [-1, -3.8, 1.3], R: [-1.8, 3.4, 1.3], hl: [-1.2, -8.4, 11.4], hr: [-1.3, 9.4, 1.6] }, 'in'],
        [1, { ...BACK, hx: -12, turn: 1.5, L: [-1.6, -4, 1.3], R: [-2.6, 4.6, 1.3], hl: [-1.2, -8, 11.8], hr: [-1.3, 9.6, 1.4], head: { yaw: -0.8, pitch: 0, roll: 0 } }],
    ])),
    // In flames: runs round in a small circle beating at himself, sinks to his knees, falls on his face
    Die3: () => { const foot = step({ A: 3.4, lift: 2 }), fall = keyed([
        [0.6, { ...KNEELING, z: 8.4, lean: 0.1, hl: [3, -6, 12.6], hr: [3, 6, 12.6], turn: 4.4, head: { yaw: 0, pitch: -0.5, roll: 0 } }],
        [0.7, { ...KNEELING, lean: 0.25, ...LIMP, hl: [4.6, -3, 9], hr: [4.6, 3, 9], turn: 4.6, head: { yaw: 0, pitch: -0.3, roll: 0.2 } }],
        [0.84, { ...FACE, hl: [2, -3.4, 12], hr: [2, 3.6, 11.6], turn: 4.7, L: [-8, -2.4, 2.6], R: [-7.6, 2.4, 2] }, 'in'],
        [1, { ...FACE, z: 2.6, lean: 1.5, L: [-4.6, -3, 1.4], R: [-3.4, 3, 1.4], hl: [2, -2.4, 9.4], hr: [2, 2.8, 8.8], turn: 4.7 }]]);
        return once(2.6, 26, (t) => {
            if (t > 0.6) return fall(t);
            const a = t * TAU * 5.4, l = foot(a), r = foot(a + PI), arms = { hl: [3.4 + 2 * sin(a), -5.6 + 1.6 * cos(a * 1.3), 11 + 2 * sin(a * 0.9)], hr: [3.4 - 2 * sin(a), 5.6 + 1.6 * sin(a * 1.1), 11 - 2 * cos(a)] };
            return full({ ...arms, z: 10.8 + 0.4 * cos(2 * a), lean: 0.2 + 0.2 * sin(a * 0.7), roll: 0.14 * sin(a), turn: (t / 0.6) * 4.4, x: 3 * sin(t * 7), y: 3 - 3 * cos(t * 7), twist: 0.4 * sin(a), L: [l.x, -2, l.z], R: [r.x, 2, r.z], foot: [l.tip, r.tip], aim: [0.3, 0.4 * sin(a), 0.8], head: { yaw: 0.5 * sin(a * 1.4), pitch: -0.4, roll: 0.3 * sin(a) } });
        });
    },
    // Electrified: stiff, on tiptoe, every limb trembles; then nothing holds him any more
    Die4: () => { const fall = keyed([
        [0.6, { z: 12, lean: -0.22, hl: [1.4, -9.6, 9.4], hr: [1.4, 9.6, 9.4], foot: [0.6, 0.6], L: [0.6, -3.4, 2.2], R: [0.4, 3.4, 2.2], head: { yaw: 0, pitch: -0.5, roll: 0 } }],
        [0.74, { ...KNEELING, lean: 0.35, ...LIMP, head: { yaw: 0, pitch: 0.7, roll: 0.2 } }, 'in'],
        [0.88, { ...FACE, z: 3, roll: 0.5, hl: [3, -4.6, 10.6], hr: [1.4, 7.6, 2.4] }, 'in'], [1, { ...FACE, roll: 0.12 }]]);
        return once(2, 24, (t, i) => {
            if (t > 0.6) return fall(t);
            const j = (n) => sin(i * 2.4 + n * 1.9) * (i % 2 ? 1 : -1), up = EASE.out(clamp(t / 0.12));
            return mix(full({}), full({ z: 12 + 0.25 * j(1), lean: -0.2 + 0.07 * j(2), roll: 0.09 * j(3), twist: 0.16 * j(4), hl: [1.4 + j(5), -9.6, 9.4 + 1.5 * j(6)], hr: [1.4 + j(7), 9.6, 9.4 + 1.5 * j(8)], aim: [0.8, 0.5 * j(9), 0.4], foot: [0.6 + 0.2 * j(1), 0.6 + 0.2 * j(2)], L: [0.6 + 0.6 * j(3), -3.4, 2.2], R: [0.4 + 0.6 * j(5), 3.4, 2.2], head: { yaw: 0.2 * j(6), pitch: -0.5 + 0.12 * j(7), roll: 0.15 * j(8) }, gear: [0.1 * j(2), 0.1 * j(4)] }), up);
        });
    },
    // Melted: knees give way, he sinks together and down into his own puddle, the hat goes last
    Die5: () => once(2.2, 14, keyed([
        [0, {}],
        [0.16, { z: 11, lean: 0.2, hl: [4.4, -4, 5.4], hr: [4.4, 4, 5.4], head: { yaw: 0, pitch: 0.7, roll: 0 } }],
        [0.4, { z: 8.6, lean: -0.05, roll: 0.12, L: [2.4, -4], R: [2, 4], hl: [1, -7, -1], hr: [1.6, 7, -1.6], head: { yaw: 0.2, pitch: -0.3, roll: 0.35 }, aim: [0.4, 0.3, -0.8] }],
        [0.7, { z: 1.6, lean: 0.12, roll: -0.12, L: [7.6, -6.4, 0.2], R: [7, 6.8, 0], hl: [2, -8, 0.6], hr: [2.6, 8, 0.4], head: { yaw: -0.1, pitch: 0.35, roll: -0.3 }, aim: [0.7, 0.5, 0] }, 'line'],
        [1, { z: -13, lean: 0.05, L: [8, -6.6, -8], R: [7.6, 7, -8], hl: [1.6, -7, 7], hr: [1.4, 7, 7], aim: [0.8, 0.5, 0.1], head: { yaw: 0, pitch: -0.05, roll: 0.1 } }, 'line'],
    ])),
    // Hit in the shoulder: spins half round and falls on his face
    Die1_2: (h) => once(1.2, 14, keyed([
        [0, rest(h)],
        [0.12, { z: 11, hx: -0.4, lean: -0.05, twist: 0.8, turn: 0.4, hl: [5, -7, 8], hr: [-1, 9.4, 7], aim: [-0.2, 0.9, 0.2], head: { yaw: -0.5, pitch: 0.1, roll: 0.3 } }, 'out'],
        [0.36, { z: 10.2, hx: -1, lean: 0.12, twist: 0.5, turn: 2, L: [3, -1.6], R: [-2.6, 1.4, 2], foot: [0, 0.8], hl: [4, -7.6, 6], hr: [2.4, 8.4, 6], head: { yaw: -0.3, pitch: 0.4, roll: 0.2 } }],
        [0.56, { ...KNEELING, turn: 2.9, lean: 0.4, ...LIMP, head: { yaw: 0, pitch: 0.4, roll: 0 } }, 'in'],
        [0.76, { ...FACE, turn: 3.1, L: [-8, -3, 3.6], hl: [2, -5, 13.4] }, 'in'], [0.85, { ...FACE, turn: 3.1, z: 3, lean: 1.48 }, 'out'], [1, { ...FACE, turn: 3.1 }, 'in'],
    ])),
    // Hit in the belly: folds up, stays on his knees for a moment, tips over
    Die1_3: (h) => once(1.7, 16, keyed([
        [0, rest(h)],
        [0.1, { z: 10.4, hx: -1.4, lean: 0.75, L: [2.6, -2.2], R: [-2.6, 2.4], hl: [2.6, -1.6, 2], hr: [2.6, 1.8, 2], aim: [0.4, -0.8, 0.1], head: { yaw: 0, pitch: 0.3, roll: 0 } }, 'out'],
        [0.34, { ...KNEELING, lean: 0.5, hl: [2.6, -1.4, 1.8], hr: [2.6, 1.6, 1.6], aim: [0.4, -0.8, -0.2], head: { yaw: 0, pitch: 0.4, roll: 0 } }, 'in'],
        [0.6, { ...KNEELING, lean: 0.05, roll: 0.1, hl: [2.4, -1.8, 2.4], hr: [2, 4, 0.4], aim: [0.5, 0.2, -0.8], head: { yaw: 0.1, pitch: -0.45, roll: 0.2 } }],
        [0.82, { ...FACE, roll: 0.7, z: 3.4, hx: 2, hl: [2.6, -2, 4], hr: [1, 7, 8], L: [-6, -1.6, 2.4], R: [-5.4, 3, 1.6] }, 'in'],
        [1, { ...FACE, roll: 0.3, z: 2.8, hl: [2.8, -2.4, 3.6], hr: [1.6, 7.6, 8], L: [-6.4, -2, 1.4], R: [-4.6, 3.6, 1.4] }],
    ])),
    // Thrown forward by a blast behind him: somersault, lands sitting, topples over
    Die2_2: (h) => once(1.4, 16, keyed([
        [0, rest(h)],
        [0.22, flying({ z: 17, hx: 4, lean: 1.3, L: [2, -2.6, -10.6], R: [4, 3, -9], hl: [4, -6, 12], hr: [4, 6.4, 12], head: { yaw: 0, pitch: -0.2, roll: 0 } }), 'out'],
        [0.4, flying({ z: 17.5, hx: 8, lean: 3.3, L: [6, -2.6, -6.6], R: [7, 2.8, -5], hl: [6, -5, 6], hr: [6, 5.4, 6], head: { yaw: 0, pitch: 0.5, roll: 0 } })],
        [0.6, flying({ z: 4, hx: 11, lean: 5.3, L: [6, -3, -8], R: [4, 3.4, -9.6], hl: [2, -8.4, 6], hr: [2, 8.4, 6], head: { yaw: 0, pitch: 0.5, roll: 0 } }), 'in'],
        [0.72, { ...BACK, hx: 11.5, z: 3, lean: TAU - 0.5, L: [21.6, -3, 1.3], R: [20.6, 3.4, 1.3], hl: [1, -7, -0.4], hr: [1, 7, 0], head: { yaw: 0, pitch: 0.4, roll: 0 } }],
        [0.9, { ...BACK, hx: 11.5, lean: TAU - 1.6, L: [22, -3, 1.6], R: [21, 3.6, 1.3], head: { yaw: 0.2, pitch: 0, roll: 0 } }, 'in'], [1, { ...BACK, hx: 11.5, lean: TAU - 1.54, L: [22, -3, 1.3], R: [21, 3.6, 1.3] }],
    ])),
};

// ---- joy, fear, parachutes
const cheering = (h) => loop(1.5, 12, (t) => {
    const a = t * TAU * 2, up = max(0, sin(a)), down = max(0, -sin(a)), side = t < 0.5 ? 1 : -1;
    return full({ ...h.cheer, z: 11.2 + up * 4.2 - down * 1.8, lean: -0.08 * up + 0.1 * down, roll: side * 0.08 * up, L: [0.6 - up * 1.6, -2.6, 0.9 + up * 4.2], R: [-0.4 - up * 1.2, 2.6, 0.9 + up * 4], foot: [up * 0.7, up * 0.7], hr: [1.4, 5.4 - up, 13 + up * 2 - down * 1.6], hl: [1.4, -5.4 + up, 12.6 + up * 2 - down * 2], head: { yaw: side * 0.2, pitch: -0.3 * up, roll: 0 }, gear: [-0.15 * up + 0.12 * down, 0] });
});
const panicking = (h) => walking({ ...h, arms: (a) => ({ aim: [0.4, 0.3, 0.8], hr: [2.4 + 1.2 * sin(2 * a), 5.4 + 0.9 * sin(a), 13.4 + 1.3 * cos(2 * a)], hl: [2.4 - 1.2 * sin(2 * a), -5.4 + 0.9 * sin(a), 13.4 - 1.3 * cos(2 * a)] }) }, { A: 6, lift: 2.6, seconds: 0.44, lean: 0.24, yaw: 0.42, tilt: 0.14 });
const hanging = (h) => loop(2.4, 8, (t) => { const a = t * TAU, s = sin(a); return full({ ...h.arms(0, 0), z: 11.8, roll: 0.07 * s, lean: 0.05 * cos(a), L: [-0.8 + 0.6 * s, -1.7, 1.4], R: [0.8 - 0.6 * s, 1.7, 1.6], foot: [0.55, 0.5], hl: [1.2, -3.9, 14.8], ...(!h.twoHands && { hr: [1.2, 3.9, 14.8], aim: [0.2, 0, 1] }), ...h.hang, head: { yaw: 0.35 * sin(a + 1), pitch: 0.25, roll: 0 } }); });

// ---- in the water: its surface is the ground
const TREAD = { z: -4.4, lean: 0.1, toe: 0.2, foot: [0.9, 0.9] };
const paddle = (a) => ({ L: [2.4 * cos(a), -2.6, -14.4 + 1.2 * sin(a)], R: [-2.4 * cos(a), 2.6, -14.4 - 1.2 * sin(a)] });
const scull = (a) => [4.4 + 1.4 * cos(2 * a), -7 - 1.2 * sin(2 * a), 5.2 + 0.3 * sin(4 * a)];
const treading = (h) => loop(1.8, 8, (t) => { const a = t * TAU; return full({ ...TREAD, ...paddle(a), z: TREAD.z + 0.45 * sin(2 * a), roll: 0.05 * sin(a), hl: scull(a), ...h.wet(0), head: { yaw: 0.35 * sin(a), pitch: -0.05, roll: 0 } }); });
const swimming = (h) => loop(1.1, 8, (t) => {
    const a = t * TAU, k = a * 3, reach = cos(a);
    return full({ z: -0.4 + 0.3 * sin(a), hx: -3, lean: 1.3, share: 1, level: 0.8, roll: 0.22 * sin(a + 0.8), L: [-13.6, -1.8, -0.9 + 1.2 * sin(k)], R: [-13.6, 1.8, -0.9 - 1.2 * sin(k)], foot: [2.7, 2.7], knee: { L: [0.2, 0, -1], R: [0.2, 0, -1] }, hl: [1.4 - 2.8 * sin(a), -4.6, 8 + 7 * reach], hr: [-0.6, 3.6, 13.6], aim: [-0.2, -0.06, 1], el: [-1, -0.8, 0], er: [-0.6, 1, 0], head: { yaw: 0.25 * sin(a), pitch: 0.05, roll: 0 } });
}, 26);
const wetFiring = (h) => once(0.8, 9, (t) => { const k = kicks(t, h.fire.shots ?? 2), a = t * TAU; return full({ ...TREAD, ...paddle(a), z: TREAD.z + 0.6 - 0.5 * k, lean: 0.08 - 0.12 * k, hl: scull(a), ...h.wet(1, k), head: { yaw: 0, pitch: 0.04, roll: 0.05 } }); });
// Lies on the back, hands behind the head, and lets the waves carry him
const floating = () => loop(3.6, 8, (t) => { const a = t * TAU, s = sin(a); return full({ z: -0.7 + 0.3 * s, hx: -1, lean: -1.42, share: 1, level: 0.2, roll: 0.06 * cos(a), L: [9.4, -1.7, 0.4 + 0.5 * s], R: [9, 2, 0.3 - 0.5 * s], foot: [-1.1, -1.1], knee: { L: [0, 0, 1], R: [0, 0, 1] }, hl: [-1, -2.6, 13], hr: [-1, 2.8, 13], el: [0, -1, 0.2], er: [0, 1, 0.2], aim: [0.1, 0.9, 0.3], head: { yaw: 0.2 * s, pitch: 0.1, roll: 0 } }); });
// Dives like a duck: the feet stick out for a moment
const diving = (h) => once(2.6, 16, keyed([
    [0, { ...TREAD, ...paddle(0), hl: scull(0), ...h.wet(0) }],
    [0.2, { ...TREAD, ...paddle(0), z: -2.8, lean: 0.4, hl: [6, -2, 9], hr: [6, 2, 9], aim: [0.8, 0, 0.5] }],
    [0.42, flying({ z: -5, hx: 3, lean: 2.7, L: [0, -1.6, -11.6], R: [0.6, 1.6, -11.4], hl: [1, -2, 14], hr: [1, 2, 14], aim: [0, 0, 1], foot: [1.5, 1.5] })],
    [0.56, flying({ z: -9, hx: 3, lean: 3.1, L: [2, -1.8, -11], R: [-2, 1.8, -11], hl: [1, -3, 14], hr: [1, 3, 14], aim: [0, 0, 1], foot: [1.5, 1.5] })],
    [0.7, flying({ z: -18, hx: 0, lean: 3.1, L: [0, -1.8, -11.6], R: [0, 1.8, -11.6], hl: [1, -3, 14], hr: [1, 3, 14], aim: [0, 0, 1] })],
    [0.72, { ...TREAD, ...paddle(0), z: -20, hl: [3, -3, 13], hr: [3, 3, 13] }],
    [0.86, { ...TREAD, ...paddle(0), z: -2.4, lean: -0.1, hl: [3, -5, 12], hr: [3, 5, 12], head: { yaw: 0, pitch: -0.4, roll: 0 } }, 'out'], [1, { ...TREAD, ...paddle(0), hl: scull(0), ...h.wet(0) }],
]));
const DROWNED = {
    // Throws up the arms, turns once and goes under; a hand waves last
    WetDie1: (h) => once(2.2, 16, keyed([
        [0, { ...TREAD, ...paddle(0), hl: scull(0), ...h.wet(0) }],
        [0.12, { ...TREAD, ...paddle(0), z: -2.8, lean: -0.45, hl: [1, -7.6, 13], hr: [1, 7.6, 13], aim: [0.2, 0.6, 0.8], head: { yaw: 0, pitch: -0.4, roll: 0.2 } }, 'out'],
        [0.36, { ...TREAD, ...paddle(1), z: -6.4, turn: 1.4, lean: -0.2, roll: 0.3, hl: [2.4, -4.4, 15], hr: [2, 8.4, 9], aim: [0.2, 0.8, 0.2], head: { yaw: 0.2, pitch: -0.5, roll: -0.2 } }],
        [0.62, { ...TREAD, ...paddle(2), z: -13.4, turn: 2.6, hl: [1.6, -2.6, 15.6], hr: [1.4, 7, 9] }], [0.74, { ...TREAD, ...paddle(2), z: -13, turn: 2.8, hl: [1, -5.4, 15], hr: [1.4, 7, 9] }],
        [0.84, { ...TREAD, ...paddle(2), z: -14.4, turn: 3, hl: [1, -1.6, 15.6], hr: [1.4, 7, 9] }], [1, { ...TREAD, ...paddle(2), z: -24, turn: 3.2, hl: [1, -3.4, 15.6], hr: [1.4, 7, 9] }, 'in'],
    ])),
    // Tips over on his face, drifts for a while, sinks
    WetDie2: (h) => once(2.8, 14, keyed([
        [0, { ...TREAD, ...paddle(0), hl: scull(0), ...h.wet(0) }],
        [0.14, { ...TREAD, ...paddle(0), z: -3.6, lean: -0.3, twist: 0.6, hl: [3, -8, 9], hr: [1, 9, 9], head: { yaw: 0, pitch: 0.3, roll: 0.3 } }, 'out'],
        [0.34, { ...FACE, z: -1.4, hx: 0, L: [-11, -3, -2.6], R: [-10.6, 3, -3], hl: [2.6, -7.4, 11], hr: [2.6, 8, 9] }],
        [0.7, { ...FACE, z: -1.2, hx: 0, roll: 0.14, turn: 0.4, L: [-11, -3.4, -2.2], R: [-10.6, 3.4, -2.6], hl: [2.6, -7.8, 10.6], hr: [2.6, 8.4, 8] }], [1, { ...FACE, z: -8, hx: 0, turn: 0.7, L: [-11, -3.4, -11], R: [-10.6, 3.4, -12], hl: [-2, -7, 10], hr: [-2, 7.6, 8] }, 'in'],
    ])),
};

// ---- with a jet pack; the height above the ground comes from the game
const hovering = (h) => loop(1.6, 8, (t) => { const a = t * TAU, s = sin(a); return full({ ...h.arms(0, 0), z: 13 + 0.7 * s, lean: 0.14 + 0.03 * s, roll: 0.06 * cos(a), L: [-1.6 + 1.1 * cos(a), -2.1, 3.4 + 0.7 * s], R: [-0.4 - 1.1 * cos(a), 2.3, 2.6 + 0.7 * s], foot: [0.7, 0.8], head: { yaw: 0.3 * sin(a), pitch: 0.1, roll: 0 } }); });
const FLY = { z: 12, hx: -1, lean: 0.95, share: 0.9, level: 0.85, L: [-10.6, -1.8, 6.8], R: [-11, 1.9, 6], foot: [1.7, 1.8], knee: { L: [0.6, -0.1, -1], R: [0.6, 0.1, -1] } };
const flyingOn = (h) => loop(0.9, 6, (t) => { const a = t * TAU, s = sin(a); return full({ ...h.arms(0, 0), ...FLY, z: 12 + 0.35 * s, roll: 0.07 * sin(a + 1), L: [-10.6, -1.8, 6.8 + 0.5 * s], R: [-11, 1.9, 6 - 0.5 * s], gear: [0.03 * s, 0] }); });
const hoverFiring = (h) => once(0.8, 9, (t) => { const k = kicks(t, 3), p = h.fire.pose(k, t); return full({ ...p, z: 13 + 0.5 * sin(t * PI), hx: -0.9 * k, lean: 0.1 - 0.1 * k, L: [-0.6 + 1.6 * k, -2.2, 3.4], R: [-2 + 1.4 * k, 2.3, 2.6], foot: [0.6, 0.7] }); });
const spinning = (turns, p) => (t) => full(flying({ z: 11, lean: t * TAU, turn: turns * t * TAU, L: [2.6, -3.4, -10.2], R: [4.6, 3.6, -8.8], hl: [4, -8.6, 8.6], hr: [3, 9, 8], aim: [0.4, 0.7, 0.5], head: { yaw: 0.2 * sin(t * TAU), pitch: 0.3, roll: 0 }, ...p }));
const AIR = {
    Hover: hovering, Fly: flyingOn, FireFly: hoverFiring,
    Tumble: () => loop(0.8, 8, spinning(0)),
    AirDeathStart: (h) => once(0.55, 7, keyed([[0, { ...h.arms(0, 0), z: 13, L: [-1.6, -2.1, 3.4], R: [-0.4, 2.3, 2.6] }], [0.3, flying({ z: 13.4, lean: -0.6, L: [4, -3, -10], R: [2, 3.4, -10.8], hl: [4, -8.4, 9], hr: [3, 8.8, 9], head: { yaw: 0, pitch: 0.5, roll: 0.2 } }), 'out'], [1, spinning(0)(0)]])),
    AirDeathFalling: () => loop(0.7, 8, spinning(1, { roll: 0.3 })),
    AirDeathFinish: () => once(0.8, 9, keyed([[0, flying({ z: 7, lean: 1.2, L: [1, -3.4, -11], R: [3, 3.6, -10], hl: [4, -7, 10], hr: [4, 7, 10] })], [0.2, { ...FACE, lean: 1.7, L: [-7, -3, 7], R: [-7, 3, 6] }, 'in'], [0.45, { ...FACE, z: 5, lean: 1.4, L: [-8, -3.4, 2.4], R: [-8, 3.4, 2.4] }, 'out'], [0.7, FACE, 'in'], [1, { ...FACE, L: [-8.6, -4, 1.4], R: [-7, 4, 1.4] }]])),
};

// ---- deployed: the hips stay upright and at one height, what stands around them (sandbags) hangs on them
export const POST = 6.6;
const KNEELS = { z: POST, share: 0, L: [4, -2.8], R: [-4.4, 2.4, 1.7], foot: [0, 1.1], toe: 0.1 };
const deployed = (h, p) => ({ ...KNEELS, ...h.deployed, ...p });
const DEPLOYED = {
    Deploy: (h) => once(1, 10, keyed([[0, rest(h, { share: 0 })], [0.25, { ...rest(h), share: 0, z: 12, lean: -0.05 }], [0.6, deployed(h, { lean: 0.5, head: { yaw: 0, pitch: 0.3, roll: 0 } }), 'in'], [0.8, deployed(h, { lean: 0.3, twist: 0.3 })], [1, deployed(h)]])),
    Deployed: (h) => loop(3, 6, (t) => { const a = t * TAU, p = full(deployed(h)); return { ...p, lean: p.lean + 0.02 * sin(a), head: { ...p.head, yaw: p.head.yaw + 0.25 * sin(a), pitch: p.head.pitch } }; }),
    DeployedFire: (h) => once(0.8, 11, (t) => { const k = kicks(t, 3), p = deployed(h), g = p.gun; return full({ ...p, lean: p.lean - 0.06 * k, gun: { ...g, at: [g.at[0] - 0.8 * k, g.at[1], g.at[2] + 0.1 * k], dir: [g.dir[0], g.dir[1], g.dir[2] + 0.05 * k] }, head: { ...p.head, pitch: (p.head?.pitch ?? 0) - 0.06 * k } }); }),
    // Looks over the edge, ducks quickly, pushes the helmet back
    DeployedIdle: (h) => once(3, 14, keyed([[0, deployed(h)], [0.2, deployed(h, { lean: 0.05, head: { yaw: 0.7, pitch: -0.1, roll: 0 } })], [0.4, deployed(h, { lean: 0.05, head: { yaw: -0.8, pitch: -0.1, roll: 0 } })], [0.5, deployed(h, { lean: 0.8, head: { yaw: 0, pitch: 0.4, roll: 0 } }), 'in'], [0.66, deployed(h, { lean: 0.75, head: { yaw: 0.2, pitch: 0.4, roll: 0 } })], [0.82, deployed(h, { lean: 0.2, head: { yaw: 0.3, pitch: -0.3, roll: 0.2 } })], [1, deployed(h)]])),
    Undeploy: (h) => once(0.8, 8, keyed([[0, deployed(h)], [0.3, deployed(h, { lean: 0.5 })], [0.8, rest(h, { share: 0, z: 12, lean: -0.04 }), 'out'], [1, rest(h, { share: 0 })]])),
};

// ---- gestures of people who wait: (hold) => clip
const nod = (yaw, pitch, roll = 0) => ({ yaw, pitch, roll });
const act = (seconds, poses, h, keys) => once(seconds, poses, keyed([[0, rest(h)], ...keys, [1, rest(h)]]));
const GESTURES = {
    // Pushes the helmet up and scratches the back of the head
    scratch: (h) => act(2.6, 16, h, [
        [0.16, free(h, { hl: [-0.6, -3.6, 13.4], el: [0, -1, 0.4], head: nod(-0.1, 0.25, 0.1) })],
        ...[0, 1, 2, 3].map((i) => [0.26 + i * 0.1, free(h, { hl: [-1.6 + (i % 2) * 1.2, -2.8, 13.6 + (i % 2) * 0.7], el: [0, -1, 0.4], hy: 0.4, head: nod(-0.15, 0.32 - (i % 2) * 0.1, 0.16) }), 'line']),
        [0.76, free(h, { hl: [3.4, -2.6, 12.6], head: nod(0.35, -0.12) })],
    ]),
    // Lifts what he holds over the head and bends to both sides
    stretch: (h) => { const up = (roll, twist = 0) => ({ gun: { at: [0.8, 4, 15], dir: [0.05, -1, 0], hold: 8 }, z: 11.7, lean: -0.12, roll, twist, L: [0, -3.4], R: [0, 3.4], el: [0, -1, 0.3], er: [0, 1, 0.3], head: nod(0, -0.35, roll * 0.5) }); return act(3, 16, h, [[0.18, up(0)], [0.36, up(0.36, 0.2)], [0.44, up(0.4, 0.2)], [0.62, up(-0.36, -0.2)], [0.7, up(-0.4, -0.2)], [0.84, up(0)]]); },
    // Looks at the watch, taps with the foot, shakes the head
    watch: (h) => { const see = (p) => free(h, { hl: [4.6, 0.4, 6.8], el: [0.2, -1, -0.4], head: nod(-0.05, 0.42), ...p }); return act(2.8, 18, h, [[0.16, see()], [0.28, see({ foot: [-0.35, 0] })], [0.34, see(), 'in'], [0.42, see({ foot: [-0.35, 0] })], [0.48, see(), 'in'], [0.56, see({ foot: [-0.35, 0] })], [0.62, see(), 'in'], [0.72, free(h, { head: nod(0.5, 0.05) })], [0.8, free(h, { head: nod(-0.5, 0.05) })], [0.88, free(h, { head: nod(0.3, 0.05) })]]); },
    // Calls somebody and waves with the whole arm
    wave: (h) => { const w = (s) => free(h, { z: 11.7, hl: [1.4, -5 - 2.6 * s, 14.6 - abs(s) * 0.6], el: [0, -1, 0], roll: -0.08, head: nod(-0.3, -0.15, 0.06) }); return act(2, 14, h, [[0.16, w(0)], [0.28, w(1)], [0.4, w(-0.6)], [0.52, w(1)], [0.64, w(-0.6)], [0.78, w(0.6)]]); },
    // Wipes the brow, flicks off the sweat
    wipe: (h) => act(2.4, 14, h, [[0.18, free(h, { hl: [2.8, 0.8, 12.6], el: [0.4, -1, 0.5], head: nod(0, 0.15) })], [0.4, free(h, { hl: [2.6, -3.4, 12.8], el: [0, -1, 0.5], head: nod(0.35, 0) })], [0.5, free(h, { hl: [1.6, -8.4, 5], head: nod(-0.5, 0.1), twist: -0.2 }), 'in'], [0.7, free(h, { hl: [1, -6, 0.4], z: 11, lean: 0.12, head: nod(0, 0.4) })]]),
    // Shows the muscles of both arms, once to each side
    flex: (h) => { const f = (twist, up) => rest(h, { twist, z: 11.6 - up * 0.4, lean: -0.1, L: [0, -3.4], R: [0, 3.4], hl: [1.2, -6.6, 11.4 + up], hr: [1.2, 6.6, 11.4 + up], el: [0, -1, -0.3], er: [0, 1, -0.3], head: nod(twist * 0.6, -0.1) }); return act(2.6, 14, h, [[0.18, f(0, 0)], [0.32, f(0.5, 1)], [0.46, f(0.45, 0.4)], [0.62, f(-0.5, 1)], [0.76, f(-0.45, 0.4)]]); },
    // Bangs the fists together
    clang: (h) => { const apart = rest(h, { hl: [4.6, -7, 7.6], hr: [4.6, 7, 7.6], lean: -0.1, head: nod(0, 0.05) }), hit = rest(h, { hl: [5.6, -1.7, 6.4], hr: [5.6, 1.7, 6.4], z: 11.1, lean: 0.14, head: nod(0, 0.25) }); return act(1.9, 14, h, [[0.18, apart], [0.28, hit, 'in'], [0.44, apart], [0.54, hit, 'in'], [0.72, rest(h, { hl: [3, -5.6, 1], hr: [3, 5.6, 1], head: nod(0, -0.2) })]]); },
    // Lets the pistol turn round the finger and blows over the muzzle
    twirl: (h) => { const show = { hr: [4.6, 4.4, 5.4], z: 11.5, hy: 0.5, pelvis: [0, 0.08], head: nod(0.25, 0.2) }, blow = rest(h, { ...show, hr: [4.4, 1, 9.2], aim: [0.1, 0, 1], head: nod(0.1, 0.12) }), begin = keyed([[0, rest(h)], [0.2, rest(h, { ...show, aim: [1, 0, 0] })]]), end = keyed([[0.62, rest(h, { ...show, aim: [1, 0, 0] })], [0.76, blow], [0.9, blow], [1, rest(h)]]); return once(2.4, 20, (t) => { if (t < 0.2) return begin(t); if (t > 0.62) return end(t); const a = ((t - 0.2) / 0.42) * TAU * 2; return full(rest(h, { ...show, aim: [cos(a), 0, sin(a)] })); }); },
    // Touches the brim of the hat, bows a little
    hat: (h) => act(2, 12, h, [[0.2, free(h, { hl: [3.2, -2.2, 13], el: [0, -1, 0.1], head: nod(-0.1, 0.1) })], [0.45, free(h, { hl: [3.6, -1.8, 12.4], lean: 0.22, el: [0, -1, 0.1], head: nod(-0.1, 0.45) })], [0.62, free(h, { hl: [3.2, -2.2, 13], head: nod(0.2, -0.05) })]]),
    // Laughs until the belly shakes
    laugh: (h) => { const l = (s) => rest(h, { hl: [2.9, -1.8, 1.6], lean: -0.22 + 0.1 * s, z: 11.4 - 0.35 * s, L: [0.6, -3], R: [0, 3], head: nod(0.1 * s, -0.4 + 0.2 * s) }); return act(2.2, 18, h, [[0.12, l(0)], ...Array.from({ length: 9 }, (_, i) => [0.2 + i * 0.07, l((i + 1) % 2), 'line'])]); },
    // Holds it to the ear, shakes it, listens again
    listen: (h) => { const ear = (p) => rest(h, { hr: [1.2, 4.8, 11.4], er: [0.2, 1, -0.4], head: nod(0.2, 0.1, 0.32), ...p }); return act(3, 20, h, [[0.16, ear()], [0.36, ear({ hl: [2.4, -2, 10.6] })], ...[0, 1, 2, 3].map((i) => [0.46 + i * 0.05, rest(h, { hr: [5, 3.4, 8 + (i % 2) * 2.4], head: nod(0.3, 0.1) }), 'line']), [0.74, ear()], [0.86, rest(h, { hr: [5.4, 3.6, 5], lean: -0.12, hl: [2, -7, 4], head: nod(0.3, 0.1) }), 'out']]); },
    // Fingers at the temples, rises a hand's breadth above the ground
    float: (h) => { const f = (z) => rest(h, { z: 12.4 + z, hl: [2, -2.9, 11.6], hr: [2, 2.9, 11.6], el: [0.4, -1, 0.2], er: [0.4, 1, 0.2], L: [0.6, -1.6, 1.8 + z], R: [0, 1.6, 1.6 + z], foot: [0.7, 0.7], head: nod(0, -0.1) }); return act(3, 14, h, [[0.18, rest(h, { hl: [2, -2.9, 11.6], hr: [2, 2.9, 11.6], el: [0.4, -1, 0.2], er: [0.4, 1, 0.2], head: nod(0, 0.25) })], [0.42, f(3.4)], [0.58, f(3)], [0.74, f(3.4)], [0.88, rest(h, { z: 11 }), 'in']]); },
    // Strokes the beard and thinks of something bad
    ponder: (h) => { const p = (z, yaw) => free(h, { hl: [3.6, -0.6, 9.6 + z], el: [0.3, -1, -0.6], hy: 0.5, head: nod(yaw, 0.12, 0.08) }); return act(3, 14, h, [[0.16, p(0, 0.1)], [0.3, p(-1, 0.15)], [0.4, p(0, 0.2)], [0.54, p(-1, 0.3)], [0.66, p(0, -0.3)], [0.8, p(-0.8, -0.4)]]); },
    // Squats, folds the arms and throws the legs forward in turn
    dance: () => once(3, 25, (t) => { const n = t * 8, i = Math.floor(n), u = n - i, kick = sin(PI * clamp(u * 1.15)), left = i % 2 === 0, start = full({}), foot = (on, side) => (on ? [6.4 * kick, side * 2.6, 0.9 + 1.2 * kick] : [-1.6, side * 2.2, 2.2]); const p = full({ z: 6.6 + 1.1 * abs(sin(PI * n)), lean: 0.02, hl: [3.2, 1.8, 5], hr: [3.4, -1.6, 6], el: [0.4, -1, 0], er: [0.4, 1, 0], aim: [0.1, -1, 0.12], L: foot(left, -1), R: foot(!left, 1), foot: left ? [-0.5 * kick, 0.7] : [0.7, -0.5 * kick], knee: { L: [1, -0.5, 0.2], R: [1, 0.5, 0.2] }, head: nod(left ? -0.2 : 0.2, -0.08, left ? 0.08 : -0.08) }); return mix(start, p, clamp(Math.min(t, 1 - t) * 9)); }),
    // Down for a few push-ups
    pushUps: (h) => { const at = (up) => ({ ...FACE, z: 3.6 + 2.6 * up, hx: 1, lean: 1.4 - 0.16 * up, level: 0.5, L: [-10.4, -1.8, 2.6], R: [-10.4, 1.8, 2.6], foot: [1.6, 1.6], knee: { L: [0, 0, -1], R: [0, 0, -1] }, hl: [3.2 + 4 * up, -5.4, 7.6], hr: [3.2 + 4 * up, 5.4, 7.6], el: [-0.6, -1, -0.6], er: [-0.6, 1, -0.6], aim: [0, -0.2, 1], head: nod(0, 0) }); return act(4, 26, h, [[0.1, crouched(h)], [0.2, at(1)], ...[0, 1, 2, 3].flatMap((i) => [[0.27 + i * 0.15, at(0)], [0.34 + i * 0.15, at(1)]]), [0.9, crouched(h)]]); },
    // Turns round to look what is going on behind
    lookAround: (h) => act(2.8, 14, h, [[0.2, rest(h, { twist: 0.7, turn: 0.1, head: nod(0.6, -0.05) })], [0.36, rest(h, { twist: 0.75, turn: 0.1, head: nod(0.75, 0.05) })], [0.56, rest(h, { twist: -0.65, turn: -0.1, head: nod(-0.6, -0.05) })], [0.74, rest(h, { twist: -0.7, turn: -0.1, head: nod(-0.75, 0.05) })]]),
    // Kicks a stone away
    kickStone: (h) => act(1.7, 12, h, [[0.3, rest(h, { R: [-6, 2, 3], foot: [0, 0.9], lean: 0.1, head: nod(0, 0.4) })], [0.45, rest(h, { R: [8.4, 1.4, 3.4], foot: [0, -0.4], lean: -0.14, hl: [3, -6, 2], head: nod(0, 0.2) }), 'in'], [0.7, rest(h, { head: nod(0, -0.1) })]]),
};

const MOVES = {
    Ready: (h) => loop(3.4, 8, standing(h)), Guard: (h) => loop(2.4, 8, standing(h, { alert: 1 })), Walk: (h) => walking(h),
    FireUp: firing, Prone: (h) => loop(2.4, 4, (t) => full({ ...prone(h), head: { ...h.prone.head, yaw: 0.25 * sin(t * TAU) } })), Down: downwards, Up: (h) => reversed(downwards(h), 0.6), Crawl: crawling, FireProne: firingProne,
    Idle1: (h) => GESTURES[h.idle[0]](h), Idle2: (h) => GESTURES[h.idle[1]](h),
    ...DEATHS, Cheer: cheering, Paradrop: hanging, Panic: panicking,
    Swim: swimming, Tread: treading, WetAttack: wetFiring, WetIdle1: floating, WetIdle2: diving, ...DROWNED,
    ...AIR, ...DEPLOYED,
};
export const LAND = ['Ready', 'Guard', 'Walk', 'FireUp', 'Prone', 'Down', 'Up', 'Crawl', 'FireProne', 'Idle1', 'Idle2', ...Object.keys(DEATHS), 'Cheer', 'Paradrop', 'Panic'];
export const WATER = ['Swim', 'Tread', 'WetAttack', 'WetIdle1', 'WetIdle2', 'WetDie1', 'WetDie2'], SKY = Object.keys(AIR), DUG_IN = Object.keys(DEPLOYED);

const clipFrom = ([options, pose], size) => PERSON.clip({ ...options, ...size }, pose);
export const movements = (hold, names, size) => Object.fromEntries(names.map((name) => [name, clipFrom((hold.moves?.[name] ?? MOVES[name])(hold), size)]));
export { free };
