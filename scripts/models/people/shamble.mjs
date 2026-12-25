// How the dead go, bite and come out of the ground. Nothing hurries them and nothing hurts them: they drag a leg, the head hangs to one side
// and the arms reach for whatever is alive. Stances like in stances.mjs; clips of their own: Rise (out of the earth), Wake (from where they died).
import { TAU, clamp } from '../lib/math.mjs';
import { full, keyed } from '../lib/human.mjs';
import { loop, once } from '../lib/keys.mjs';
import { act, nod, rest } from './clips.mjs';
import { DEATHS } from './deaths.mjs';
import { RUN, stepping } from './gait.mjs';

const { sin, cos, max, abs } = Math;

// ---- movements
const standing = (h) => loop(4.4, 14, (t) => {
    const a = t * TAU, p = rest(h), s = sin(a), jerk = max(0, sin(a * 3 + 1)) ** 6;
    return full({ ...p, z: (p.z ?? 95) - 1.2 * abs(s), hy: 5 * s, hx: 2 * cos(a), pelvis: [0, 0.07 * s], roll: (p.roll ?? 0) + 0.07 * s, lean: (p.lean ?? 0.1) + 0.05 * cos(a), twist: (p.twist ?? 0) + 0.1 * sin(a + 0.6) + 0.12 * jerk, head: tilt(h, 0.24 * sin(a + 2) - 0.3 * jerk, 0.1 * cos(a), 0.1 * s) });
});
const tilt = ({ hang = [0, 0.1, 0.3] }, yaw = 0, pitch = 0, roll = 0) => nod(hang[0] + yaw, hang[1] + pitch, hang[2] + roll);
// One leg steps, the other one is drawn after it over the tip of the shoe. limp = how much
const shambling = (h) => {
    const g = { ...RUN, ...h.gait }, { limp = 1 } = h;
    return loop(g.seconds, 18, (t) => {
        const a = t * TAU, p = stepping(g, t), drop = limp * max(0, sin(a + 0.4)), [x, y, up] = p.R, arms = h.carry(a, 1);
        return full({
            ...p, ...arms, z: p.z - 3.4 * drop, hy: p.hy + 2.6 * drop, roll: p.roll + (h.stand?.roll ?? 0) + 0.12 * drop, lean: p.lean + 0.05 * sin(2 * a), R: [x, y + 4 * limp, up * (1 - 0.86 * limp)], foot: [p.foot[0], p.foot[1] * (1 - 0.35 * limp) + 0.3 * limp * max(0, -sin(a))],
            toe: [0.12, 0.12 + 0.55 * limp], head: tilt(h, 0.12 * sin(a), 0.07 * sin(2 * a), 0.1 * sin(a + 0.8)),
        });
    }, g.way);
};
const running = (h) => { const g = { ...RUN, ...h.gait }; return loop(g.seconds, 16, (t) => { const a = t * TAU; return full({ ...stepping(g, t), ...h.carry(a, 1), head: tilt(h, 0.14 * sin(a), 0.06 * sin(2 * a), 0.12 * cos(a)) }); }, g.way); };
const biting = (h) => once(h.fire.seconds ?? 0.9, 14, (t) => full(h.fire.pose(h.fire.kick(t), t)));
// Smells something: the head goes up and turns by jerks
const smelling = (h) => act(3, 20, h, [
    [0.18, rest(h, { lean: -0.02, head: nod(0.1, -0.5, 0.05) })], [0.3, rest(h, { lean: 0, head: nod(0.62, -0.42, 0.1) }), 'in'], [0.46, rest(h, { lean: 0, head: nod(0.56, -0.5, 0.14) })], [0.54, rest(h, { lean: 0.02, twist: -0.2, head: nod(-0.6, -0.36, -0.1) }), 'in'], [0.76, rest(h, { lean: 0.02, twist: -0.24, head: nod(-0.52, -0.46, -0.16) })],
]);
// The body cramps, the arms fly about
const twitching = (h) => act(2.2, 22, h, Array.from({ length: 8 }, (_, i) => { const s = i % 2 ? 1 : -1, k = 1 - abs(i - 3.5) / 5; return [0.12 + i * 0.095, rest(h, { lean: 0.1 + 0.16 * k * s, twist: 0.4 * k * s, roll: -0.12 * k * s, z: 92, hr: [20 + 14 * s * k, 26, 14 + 24 * k], hl: [20 - 14 * s * k, -26, 14 + 20 * k], head: nod(0.5 * s * k, -0.2, 0.4 * s) }), 'line']; }));
// Arms spread, head back: calls the others
const howling = (h) => act(2.4, 20, h, [
    [0.14, rest(h, { lean: 0.3, z: 90, hr: [22, 20, 18], hl: [22, -20, 18], head: nod(0, 0.4) })], [0.34, rest(h, { lean: -0.16, z: 96, hr: [8, 52, 42], hl: [8, -52, 42], er: [-0.4, 1, -0.4], el: [-0.4, -1, -0.4], head: nod(0, -0.62) }), 'out'],
    [0.46, rest(h, { lean: -0.2, z: 96, hr: [6, 55, 46], hl: [6, -55, 46], head: nod(0.1, -0.66) })], [0.6, rest(h, { lean: -0.17, z: 96, hr: [8, 53, 43], hl: [8, -53, 43], head: nod(-0.1, -0.62) })], [0.74, rest(h, { lean: -0.18, z: 96, hr: [6, 54, 45], hl: [6, -54, 45], head: nod(0.05, -0.6) })],
]);

// ---- out of the ground. First a hand, then the other one, the head, the breast; it props itself up on both arms, draws a knee out and stands.
// `floor` lies far below as long as limbs are in the earth.
const DEEP = -400, buried = (z, p) => ({ z, floor: DEEP, share: 0.3, grips: 0, fist: [0, 0, 0], L: [-4, -9, z - 96], R: [4, 9, z - 96], foot: [0.6, 0.6], el: [0.1, -1, 0], er: [0.1, 1, 0], ...p });
const rising = (h) => once(2.4, 26, keyed([
    [0, buried(-122, { lean: 0.04, hr: [10, 12, 100], hl: [6, -14, 62], head: nod(0, 0.2) })],
    [0.12, buried(-108, { lean: 0.04, hr: [14, 13, 114], hl: [8, -14, 80], head: nod(0.1, 0) }), 'out'],
    [0.22, buried(-104, { lean: 0.06, hr: [26, 16, 102], hl: [12, -15, 110], head: nod(-0.1, 0) })],
    [0.36, buried(-78, { lean: 0.2, onR: [36, 22, 4], onL: [32, -24, 4], head: nod(0.1, -0.5, 0.2) }), 'out'],
    [0.44, buried(-72, { lean: 0.3, onR: [40, 24, 3], onL: [30, -26, 3], head: nod(-0.3, -0.4, 0.3) })],
    [0.6, buried(-22, { lean: 0.5, onR: [40, 26, 3], onL: [38, -28, 3], L: [-8, -10, -108], R: [2, 12, -96], head: nod(0.2, -0.3, 0.2) }), 'out'],
    [0.66, buried(-16, { lean: 0.56, onR: [44, 26, 3], onL: [38, -30, 3], L: [-14, -10, -98], R: [10, 14, -72], head: nod(-0.1, -0.1, 0.3) })],
    [0.8, { z: 50, floor: DEEP, lean: 0.7, share: 0.5, hx: 0, L: [-44, -13, 0], R: [22, 14, 0], foot: [1.5, 0], onL: [44, -24, 4], hr: [30, 18, 20], grips: 0, fist: [0, 0, 0], head: nod(0.2, -0.3, 0.3) }],
    [0.9, rest(h, { z: 82, floor: DEEP, lean: 0.42, L: [-10, -13, 0], R: [14, 14, 0], foot: [0.4, 0], head: nod(-0.2, 0.1, 0.4) })],
    [1, rest(h)],
]));
// From where somebody has died: the trunk comes up by a jerk, he rolls over a knee and stands.
const LAID = { z: 13, hx: -40, lean: -1.54, share: 1, level: 0, L: [44, -17, 0], R: [18, 24, 0], foot: [-1.25, -0.25], toe: [0.7, 0.5], knee: { L: [0.3, -0.5, 1], R: [0.3, 0.9, 0.7] }, onL: [-104, -64, 4], onR: [-66, 60, 4], el: [0, -1, 0.2], er: [0, 1, 0.2], grips: 0, fist: [0, 0, 0], head: nod(0.6, -0.05, 0.1) };
const waking = (h) => once(2.2, 24, keyed([
    [0, LAID], [0.12, { ...LAID, lean: -1.4, head: nod(-0.3, 0.3, 0.1) }, 'in'], [0.18, { ...LAID, lean: -1.5, head: nod(0.4, 0, 0.1) }, 'in'],
    [0.4, { z: 12, hx: -34, lean: 0.16, share: 0.2, L: [44, -17, 0], R: [16, 22, 0], foot: [-1.25, -0.25], knee: { L: [0.3, -0.5, 1], R: [0.3, 0.9, 0.7] }, onR: [-46, 30, 4], hl: [38, -16, 30], grips: 0, fist: [0, 0, 0], head: nod(-0.3, 0.3, 0.3) }, 'out'],
    [0.62, { z: 44, hx: -16, lean: 0.75, L: [-38, -15, 0], R: [18, 16, 0], foot: [1.5, 0], onL: [30, -28, 4], onR: [26, 34, 6], grips: 0, fist: [0, 0, 0], head: nod(0.2, 0.2, 0.4) }],
    [0.8, rest(h, { z: 78, lean: 0.55, L: [-14, -14, 0], R: [14, 15, 0], foot: [0.6, 0], head: nod(-0.3, 0.3, 0.45) })], [1, rest(h)],
]));

/** Clips of all the dead. */
export const GRAVE = { Ready: standing, Guard: standing, Walk: (h) => (h.limp === 0 ? running(h) : shambling(h)), FireUp: biting, Idle1: smelling, Idle2: twitching, Cheer: howling, Rise: rising, Wake: waking, ...DEATHS };

// ---- stances. The left arm hangs or reaches, the right one does something else; every one of them has a leg, a shoulder and a neck of his own.
const reach = (a, s, side, { far = 40, high = 42, out = 15, sway = 5 }) => [far + s * (6 + sway * sin(a + side)), side * out + 3 * sin(a), high + s * (4 + sway * cos(a * 2 + side))];
const lunge = { seconds: 0.95, kick: (t) => (t < 0.2 ? -t / 0.2 : t < 0.32 ? -1 + ((t - 0.2) / 0.12) * 2 : t < 0.6 ? 1 - 0.25 * abs(sin((t - 0.32) * 40)) : max(0, 1 - (t - 0.6) * 3)) };
/** Throws himself on somebody, the arms close, the teeth go in. The match counts a blow 0.2 to 0.3 seconds after it has begun, so that is when it has to land. */
const bite = (h = {}) => ({
    ...lunge, pose: (k) => {
        const back = max(0, -k), f = max(0, k);
        return { z: 92 - 5 * f, hx: 9 * f - 5 * back, lean: 0.16 - 0.14 * back + 0.44 * f, twist: 0.2 * back - 0.1 * f, L: [20, -14, 0], R: [-22, 15, 0], foot: [0, 0.55 * f], hr: [38 + 16 * f - 6 * back, 20 - 8 * f + 8 * back, 48 + 6 * back], hl: [38 + 16 * f - 6 * back, -20 + 8 * f - 8 * back, 46 + 8 * back], el: [0, -1, -0.2], er: [0, 1, -0.2], aim: [1, 0, 0], fist: [0, 0, 0], head: nod(0.1 * f, -0.42 * back + 0.1 * f, 0.34 * f), ...h };
    },
});
const both = (l, r) => (a, s) => ({ hl: reach(a, s, -1, l), hr: reach(a + 1.4, s, 1, r), aim: [1, 0, -0.2], fist: [0, 0, 0], el: [0, -1, -0.5], er: [0, 1, -0.5] });
const hanging = (side, { swing = 7 } = {}) => (a, s) => [6 + s * swing * sin(a) * side, side * 23, -10];
const SHAMBLE = { grips: 0, fire: bite(), stand: { lean: 0.16, roll: 0.08, z: 94, L: [6, -13, 0], R: [-9, 15, 0], toe: [0.1, 0.5] }, gait: { way: 92, duty: 0.66, reach: 0.44, strike: 0.08, push: 0.5, lift: 5, tuck: 0.6, z: 90, bob: 1.4, lean: 0.2, sway: 3.6, tilt: 0.07, yaw: 0.1, twist: 0.12, wide: 10, seconds: 1.5 }, limp: 1, hang: [0.05, 0.08, 0.34], cheer: {}, idle: [] };
const gaitOf = (more) => ({ ...SHAMBLE.gait, ...more });
/** Both arms ahead. */
export const REACHING = { ...SHAMBLE, carry: both({ far: 40, high: 44 }, { far: 46, high: 40 }) };
/** One arm ahead, one hangs. */
export const LOPSIDED = { ...SHAMBLE, stand: { ...SHAMBLE.stand, roll: -0.12, lean: 0.22 }, hang: [-0.1, 0.16, -0.42], gait: gaitOf({ way: 84, seconds: 1.7, lean: 0.27 }), carry: (a, s) => ({ hl: hanging(-1)(a, s), hr: reach(a, s, 1, { far: 42, high: 50, out: 12 }), aim: [1, 0, 0], fist: [0, 0, 0], er: [0, 1, -0.5], el: [-0.5, -1, 0] }) };
/** Upright and stiff, the arms at the sides, a small woman. */
export const DRIFTING = { ...SHAMBLE, size: 0.95, broad: 0.92, limp: 0.6, stand: { ...SHAMBLE.stand, lean: 0.03, roll: 0.05, z: 96 }, hang: [0, -0.12, 0.5], gait: gaitOf({ way: 96, seconds: 1.45, lean: 0.06, wide: 6, sway: 4.6 }), carry: (a, s) => ({ hl: reach(a, s, -1, { far: 26, high: 30, out: 20 }), hr: hanging(1, { swing: 12 })(a, s), aim: [1, 0, -0.4], fist: [0, 0, 0], el: [0, -1, -0.5], er: [-0.5, 1, 0] }) };
/** Broad, bent forwards, both arms swing low. */
export const LURCHING = { ...SHAMBLE, size: 1.02, broad: 1.08, limp: 0.8, front: 2, stand: { ...SHAMBLE.stand, lean: 0.3, roll: 0.02, z: 92 }, hang: [0, -0.16, 0.2], gait: gaitOf({ way: 100, seconds: 1.55, lean: 0.34, wide: 13 }), carry: (a, s) => ({ hl: [18 + s * 14 * sin(a), -27, 2 + s * 5 * cos(a)], hr: [18 - s * 14 * sin(a), 27, 2 - s * 5 * cos(a)], aim: [1, 0, -0.6], fist: [0, 0, 0], el: [-0.2, -1, 0], er: [-0.2, 1, 0] }) };
/** The quick one runs with its breast ahead of the feet, the arms trail behind and claw forwards in turn. */
export const SPRINTING = { ...SHAMBLE, size: 0.98, broad: 0.94, limp: 0, hang: [0, -0.5, 0.12], stand: { lean: 0.42, z: 84, L: [18, -14, 0], R: [-20, 15, 0], foot: [0, 0.6] }, gait: { ...RUN, way: 236, seconds: 0.52, lean: 0.5, z: 84, lift: 24, tuck: 1.5, bob: 4, yaw: 0.24, twist: 0.4, wide: 9 },
    carry: (a, s) => ({ hr: [18 + s * 30 * cos(a), 24, 26 + s * 14 * cos(a)], hl: [18 - s * 30 * cos(a), -24, 26 - s * 14 * cos(a)], aim: [1, 0, -0.2], fist: [0, 0, 0], el: [-0.3, -1, 0.3], er: [-0.3, 1, 0.3] }), fire: { ...bite(), seconds: 0.55 } };
/** Holds its belly and leans back so that nothing falls out in front. */
export const SPITTING = { ...SHAMBLE, limp: 0.5, hang: [0, -0.1, 0.1], stand: { ...SHAMBLE.stand, lean: 0.24, roll: 0 }, gait: gaitOf({ way: 104, seconds: 1.4, lean: 0.26 }), carry: both({ far: 24, high: 34, out: 22 }, { far: 24, high: 38, out: 22 }),
    // Draws its head back, the throat swells, and throws everything forwards
    fire: { seconds: 1, kick: (t) => (t < 0.4 ? -t / 0.4 : t < 0.5 ? -1 + ((t - 0.4) / 0.1) * 2 : max(0, 1 - (t - 0.62) * 2.8)), pose: (k) => { const back = max(0, -k), f = max(0, min1(k)); return { z: 92 - 4 * f, hx: 6 * f - 7 * back, lean: 0.12 - 0.42 * back + 0.34 * f, L: [16, -16, 0], R: [-18, 16, 0], foot: [0, 0.3 * f], hr: [12 + 4 * f, 36, 24 + 14 * back - 14 * f], hl: [12 + 4 * f, -36, 24 + 14 * back - 14 * f], el: [-0.6, -1, 0], er: [-0.6, 1, 0], aim: [1, 0, 0], fist: [0, 0, 0], head: nod(0, -0.7 * back - 0.1 * f, 0) }; } } };
const min1 = (v) => clamp(v, -1, 1);
/** Hardly able to carry itself: short steps with the legs apart. */
export const WADDLING = { ...SHAMBLE, size: 1.04, broad: 1.2, front: 12, limp: 0.3, hang: [0, 0, 0.12], stand: { lean: -0.06, z: 95, L: [4, -21, 0], R: [-4, 21, 0], toe: [0.35, 0.35] }, gait: gaitOf({ way: 78, seconds: 1.3, lean: -0.02, wide: 19, sway: 8, tilt: 0.12, lift: 6 }), carry: (a, s) => ({ hl: [16 + 3 * s * sin(a), -40, 4 + 3 * s * cos(a)], hr: [16 - 3 * s * sin(a), 40, 4 - 3 * s * cos(a)], aim: [1, 0, -0.8], fist: [0, 0, 0], el: [-0.4, -1, 0], er: [-0.4, 1, 0] }) };
/** Knuckles nearly on the ground; both fists come down from over the head. */
export const POUNDING = { ...SHAMBLE, size: 1.42, broad: 1.34, limp: 0.25, front: 6, elbow: 8, hang: [0, -0.26, 0.08], stand: { lean: 0.38, z: 88, L: [8, -21, 0], R: [-8, 21, 0], toe: [0.25, 0.25] }, gait: gaitOf({ way: 150, duty: 0.58, seconds: 1.36, lean: 0.42, z: 86, wide: 17, sway: 6, lift: 9, bob: 3, yaw: 0.2, twist: 0.24 }),
    carry: (a, s) => ({ hl: [26 + s * 20 * sin(a), -34, -2 + s * 8 * max(0, cos(a))], hr: [26 - s * 20 * sin(a), 34, -2 + s * 8 * max(0, -cos(a))], aim: [1, 0, -0.8], fist: [0, 0, 0], el: [-0.2, -1, 0.1], er: [-0.2, 1, 0.1] }),
    fire: { seconds: 1.15, kick: (t) => (t < 0.22 ? -t / 0.22 : t < 0.32 ? -1 + ((t - 0.22) / 0.1) * 2 : max(0, 1 - max(0, t - 0.5) * 2.2)), pose: (k) => { const b = max(0, -k), f = max(0, k); return { z: 90 + 5 * b - 14 * f, hx: 10 * f - 6 * b, lean: 0.2 - 0.36 * b + 0.62 * f, L: [24, -21, 0], R: [-24, 21, 0], foot: [0, 0.6 * f], hr: [28 - 26 * b + 26 * f, 24 - 12 * b - 12 * f, 34 + 62 * b], hl: [28 - 26 * b + 26 * f, -24 + 12 * b + 12 * f, 34 + 62 * b], el: [0.2, -1, 0.2], er: [0.2, 1, 0.2], aim: [1, 0, 0], fist: [0, 0, 0], head: nod(0, -0.3 * b + 0.1 * f) }; } } };
/** The leader walks like somebody whom nothing stops. */
export const TOWERING = { ...POUNDING, size: 2, broad: 1.3, limp: 0.1, hang: [0, -0.14, 0.04], stand: { lean: 0.16, z: 93, L: [8, -20, 0], R: [-8, 20, 0], toe: [0.25, 0.25] }, gait: gaitOf({ way: 150, duty: 0.6, seconds: 1.9, lean: 0.2, z: 90, wide: 16, sway: 5, lift: 12, bob: 3, yaw: 0.18, twist: 0.24 }) };
