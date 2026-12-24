// Movements of people on land in the poses of lib/human.mjs, made for a stance (stances.mjs), which says how somebody carries, aims and
// gestures. Clips have the names of the sequences of the game; rigs.mjs puts them together.
import { TAU, clamp, rotX, rotY, mulMat, add, turnBy } from '../lib/math.mjs';
import { full, keyed } from '../lib/human.mjs';
import { loop, once } from '../lib/keys.mjs';
import { RUN, stepping } from './gait.mjs';

const { sin, cos, abs, max, PI } = Math;

// ---- building stones
/** Standing with what he carries. A hand that p gives something else to do lets go of the weapon. */
export const rest = (h, p = {}) => {
    const { gun, ...q } = { ...h.carry(0, 0), ...h.stand };
    return { ...q, ...(gun && !p.hr && { gun: p.hl || p.onL ? { ...gun, one: true } : gun }), ...p };
};
/** The same while the left hand does something else. */
export const spare = (h, p) => rest(h, { grips: 0, ...h.spare, ...p });
export const nod = (yaw = 0, pitch = 0, roll = 0) => ({ yaw, pitch, roll });
/** Feet given in the frame of the hips: for bodies in the air, which turn as a whole. */
export const flying = (p) => {
    const m = mulMat(rotY(p.lean ?? 0), rotX(p.roll ?? 0)), foot = (v) => add([p.hx ?? 0, p.hy ?? 0, p.z], turnBy(m, v)), down = (v) => turnBy(m, v);
    return { ...p, share: 1, loose: 1, L: foot(p.L), R: foot(p.R), foot: p.foot ?? [0.5, 0.5], knee: { L: down([1, -0.2, 0]), R: down([1, 0.2, 0]) } };
};
/** A gesture that begins and ends with standing. */
export const act = (seconds, poses, h, keys) => once(seconds, poses, keyed([[0, rest(h)], ...keys, [1, rest(h)]]));
/** Strength of the recoil 0..1 at the time 0..1 of a clip with n shots. */
export const kicks = (t, n = 2) => { let k = 0; for (let i = 0; i < n; i++) { const d = t - 0.34 - i * 0.17; if (d >= 0) k = max(0, 1 - i * 0.12 - d * 4.2); } return k; };
const reversed = ([options, pose], seconds) => [{ ...options, seconds }, (t) => pose(1 - t)];

// ---- standing: he breathes, shifts his weight from one leg to the other and looks about
const standing = (h) => loop(5.6, 14, (t) => {
    const a = t * TAU, breath = sin(a * 2), side = clamp(sin(a) * 1.5, -1, 1), p = rest(h);
    return full({ ...p, z: (p.z ?? 96) - 0.8 * abs(side) + breath * 0.35, hy: side * 3.4, pelvis: [0, side * 0.055], roll: side * -0.02, lean: (p.lean ?? 0.03) + breath * 0.012, twist: (p.twist ?? 0) - side * 0.05, head: nod(0.42 * sin(a + 0.9) + 0.12 * sin(a * 3), 0.04 + 0.05 * sin(a * 2 + 1), side * 0.03), gear: [breath * 0.015, 0] });
});
// On the watch: knees bent, the weapon half raised, the eyes go from side to side
const guarding = (h) => loop(4, 12, (t) => {
    const a = t * TAU, breath = sin(a * 2), turn = clamp(sin(a) * 1.35, -1, 1), p = { ...rest(h), ...h.alert };
    return full({ ...p, z: 91 + breath * 0.3, hy: turn * 1.4, lean: 0.12 + breath * 0.01, twist: (p.twist ?? 0) + turn * 0.24, L: [13, -15, 0], R: [-13, 14, 0], head: nod(turn * 0.32, 0.04, 0), gear: [breath * 0.015, 0] });
});
const going = (h, gait) => { const g = { ...RUN, ...h.gait, ...gait }; return loop(g.seconds, 16, (t) => full({ ...stepping(g, t), ...h.carry(t * TAU, 1), ...g.extra?.(t * TAU) }), g.way); };

// ---- on the belly: the breast rests on the elbows, the heels lie on the ground
export const BELLY = { z: 13.5, hx: -30, lean: 1.32, level: 0.95, share: 1.06, L: [-116, -19, 0], R: [-112, 24, 0], foot: [1.75, 1.75], toe: [1, 1], knee: { L: [0.1, -1, -0.5], R: [0.1, 1, -0.5] }, el: [1, -0.7, 0.2], er: [1, 0.9, 0.2] };
export const prone = (h, p) => ({ ...BELLY, z: BELLY.z + (h.front ?? 0), ...h.prone, ...p });
// On one knee, the left hand reaches for the ground. The engine takes this pose for knees that give way, see KNEEL.
export const crouched = (h) => spare(h, { z: 54, hx: -6, lean: 0.62, L: [18, -13, 0], R: [-34, 13, 0], foot: [0, 1.15], onL: [36, -21, 33], el: [0, -1, 0.2], head: nod(0, -0.1) });
const KNEEL = 3 / 7;
const downwards = (h) => once(0.62, 8, keyed([[0, rest(h)], [KNEEL, crouched(h)], [0.72, prone(h, { grips: 0, z: 24, lean: 1.12, L: [-92, -16, 3], R: [-88, 18, 3], foot: [1.2, 1.2], onL: [44, -20, 5] }), 'in'], [1, prone(h), 'out']]));
const lying = (h) => loop(3.6, 8, (t) => { const a = t * TAU, p = prone(h); return full({ ...p, lean: p.lean + 0.012 * sin(a * 2), head: nod(0.3 * sin(a) + (p.head?.yaw ?? 0), p.head?.pitch ?? 0, p.head?.roll ?? 0) }); });
// Elbow and opposite knee in turn; the feet push from the inner edge of the boots
const crawling = (h) => loop(1.05, 12, (t) => {
    const a = t * TAU, c = cos(a), s = sin(a), leg = (q, side) => { const pull = max(0, sin(q)); return [-91 + 24 * cos(q), side * (17 + 13 * pull), 1 + 3 * pull]; }, p = prone(h);
    return full({ ...p, ...h.crawl?.(a), z: p.z + 0.5 + 0.7 * cos(2 * a), lean: 1.35, roll: 0.09 * s, turn: 0.05 * c, twist: -0.16 * c, pelvis: [0, -0.12 * s], L: leg(a, -1), R: leg(a + PI, 1), foot: [1.6, 1.6], head: nod(0.05 * s, 0, 0), gear: [0, 0.06 * s] });
}, 100);

// ---- shooting
const shots = ({ fire: { kick, shots: n = 2 } }, t) => kick?.(t) ?? kicks(t, n);
const firing = (h) => once(h.fire.seconds ?? 0.8, h.fire.poses ?? 11, (t) => full(h.fire.pose(shots(h, t), t)));
const firingProne = (h) => once(h.fire.seconds ?? 0.8, h.fire.poses ?? 11, (t) => { const k = shots(h, t), p = full(prone(h)), back = (v) => [v[0] + 0.4 * k, v[1], v[2] - 2.4 * k]; return { ...p, hx: p.hx - 1.2 * k, lean: p.lean - 0.012 * k, hr: back(p.hr), hl: back(p.hl), gear: [-0.04 * k, 0] }; });

// ---- joy, fear, parachutes
const cheering = (h) => loop(1.5, 14, (t) => {
    const a = t * TAU * 2, up = max(0, sin(a)), down = max(0, -sin(a)), side = t < 0.5 ? 1 : -1;
    return full({ ...h.stand, grips: 0, z: 95 + up * 20 - down * 14, lean: -0.06 * up + 0.12 * down, roll: side * 0.06 * up, loose: 0, L: [2 - up * 5, -14, up * 20], R: [-3 - up * 9, 14, up * 19], foot: [up * 0.8, up * 0.8], hr: [12, 25 - 5 * up, 92 + up * 12 - down * 24], hl: [12, -27 + 6 * up, 90 + up * 13 - down * 28], el: [0.3, -1, 0], er: [0.3, 1, 0], ...h.cheer, head: nod(side * 0.2, -0.32 * up), gear: [-0.12 * up + 0.1 * down, 0] });
});
const panicking = (h) => going({ ...h, carry: (a) => ({ aim: [0.4, 0.3, 0.8], hr: [22 + 8 * sin(2 * a), 30 + 5 * sin(a), 88 + 9 * cos(2 * a)], hl: [22 - 8 * sin(2 * a), -30 + 5 * sin(a), 88 - 9 * cos(2 * a)], el: [0.2, -1, -0.3], er: [0.2, 1, -0.3] }) }, { ...RUN, way: 232, lift: 24, lean: 0.2, yaw: 0.22, twist: 0.3, seconds: 0.6 });
// In the harness: he hangs from the shoulders, the hands at the risers
const hanging = (h) => loop(3, 10, (t) => { const a = t * TAU, s = sin(a); return full({ ...rest(h), loose: 1, z: 97, roll: 0.06 * s, lean: 0.06 + 0.04 * cos(a), L: [9 + 5 * s, -11, 23], R: [2 - 5 * s, 12, 25], foot: [0.55, 0.5], hl: [10, -18, 86], el: [0.6, -1, -0.4], ...(h.both ? h.spare : { hr: [10, 18, 86], er: [0.6, 1, -0.4], fist: [0, 0, 1], aim: [1, 0, 0] }), grips: 0, ...h.hang, head: nod(0.35 * sin(a + 1), 0.25), gear: [0.03 * s, 0] }); });

export const LAND_MOVES = {
    Ready: standing, Guard: guarding, Walk: (h) => going(h), FireUp: firing, Prone: lying, Down: downwards, Up: (h) => reversed(downwards(h), 0.75), Crawl: crawling, FireProne: firingProne,
    Cheer: cheering, Paradrop: hanging, Panic: panicking,
};
