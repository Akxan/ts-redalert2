// How people die on land. Everybody ends flat on the ground, near the place where he stood; Die5 melts into it.
import { TAU, clamp } from '../lib/math.mjs';
import { full, keyed, mix } from '../lib/human.mjs';
import { EASE, once } from '../lib/keys.mjs';
import { RUN, stepping } from './gait.mjs';
import { flying, nod, rest } from './clips.mjs';

const { sin, cos, abs } = Math;
/** Centimetres per second and second. */
const GRAVITY = 981;

// ---- lying, the hips at p.hx; hands, feet and weapon rest on the ground. load (0..1) = how much there is on the back: whoever falls on
// his pack lies on it with the breast up and the head hanging. front = centimetres he is thicker in front than a slim man. round = TAU for somebody who has gone over head and heels before.
const back = ({ load = 0, flat = [1.5, -1.5] }, { hx = -40, round = 0, lean = 0.3 * load - 1.54, ...p } = {}) => ({
    z: 13 + 8 * load, hx, lean: round + lean, share: (round + lean * (1 - 0.35 * load)) / (round + lean), level: 0, L: [hx + 84, -17, 0], R: [hx + 58, 24, 0], foot: [-1.25, -0.25], toe: [0.7, 0.5], knee: { L: [0.3, -0.5, 1], R: [0.3, 0.9, 0.7] },
    onL: [hx - 64, -64, 4], el: [0, -1, 0.2], er: [0, 1, 0.2], grips: 0, fist: [0, 0, 0], head: nod(0.6, -0.05 - 0.5 * load, 0.1), gun: { at: [hx - 26, 60, flat[2] ?? 4], dir: [0.5, 0.86, 0.02], roll: flat[0], one: true, ground: true }, ...p,
});
const face = ({ flat = [1.5, -1.5], front = 0 }, { hx = 22, z = 13, ...p } = {}) => ({
    z: z + front, hx, lean: 1.52, share: 1, level: 0, L: [hx - 84, -21, 0], R: [hx - 66, 26, 0], foot: [2.3, 2.2], toe: [0.9, 1.1], knee: { L: [0.2, -1, -0.3], R: [0.3, 1, -0.3] },
    onL: [hx + 82, -42, 4], el: [0.2, -1, 0], er: [0.2, 1, 0], grips: 0, fist: [0, 0, 0], head: nod(1, 0.05), gun: { at: [hx + 26, 50, flat[2] ?? 4], dir: [0.93, 0.36, 0.02], roll: flat[1], one: true, ground: true }, ...p,
});
/** What hands do that hang in the air: they are given in the frame of the chest, and so is the weapon. */
const loose = ({ flat }, hl, hr, aim) => ({ onL: undefined, gun: undefined, hl, hr, aim, turned: flat?.[0] ?? 0 });
const KNEES = { z: 51.5, hx: -4, lean: 0.16, L: [-44, -14, 0], R: [-48, 15, 0], foot: [1.75, 1.75], toe: [0.1, 0.1], knee: { L: [1, -0.1, -0.3], R: [1, 0.1, -0.3] } };
const LIMP = { grips: 0, hl: [14, -30, -8], hr: [13, 31, -9], aim: [0.5, 0.2, -0.8], fist: [0, 0, 0] };

// ---- thrown through the air: from the time t0 to t1 the hips fly like a stone from [x0, z0] to [x1, z1]. `air` are keys with the limbs
// seen from the hips, `ground` those from the landing on.
const airborne = (p) => flying({ z: 0, grips: 0, fist: [0, 0, 0], ...p });
const thrown = (seconds, poses, [t0, t1], [x0, z0], [x1, z1], air, ground) => {
    const T = (t1 - t0) * seconds, up = (z1 - z0) / T + (GRAVITY * T) / 2, limbs = keyed(air);
    const pose = (t) => {
        const s = clamp((t - t0) / (t1 - t0)) * T, p = limbs(t), hx = x0 + ((x1 - x0) * s) / T, z = z0 + up * s - (GRAVITY * s * s) / 2, foot = ([x, y, h]) => [x + hx, y, h + z];
        return { ...p, hx, z, L: foot(p.L), R: foot(p.R) };
    };
    const start = pose(t0), jump = keyed([[0, air[0][1]], [t0, start]]), lands = keyed([[t1, pose(t1)], ...ground]);
    return once(seconds, poses, (t) => (t < t0 ? jump(t) : t <= t1 ? pose(t) : lands(t)));
};

export const DEATHS = {
    // Shot in the breast: jerks, steps back and falls on his back, the arms fly up
    Die1: (h) => once(1.35, 18, keyed([
        [0, h.fire.pose(0, 0)],
        [0.08, { z: 91, hx: -7, lean: -0.14, twist: -0.4, roll: -0.05, L: [18, -14, 0], R: [-19, 15, 0], foot: [-0.12, 0.25], hl: [30, -42, 54], hr: [20, 45, 46], aim: [0.3, 0.8, 0.5], head: nod(0.15, 0.4, 0.2) }, 'out'],
        [0.18, { z: 88, hx: -15, lean: -0.2, twist: -0.1, L: [17, -14, 0], R: [-38, 16, 9], foot: [-0.2, 0.4], hl: [36, -40, 50], hr: [22, 44, 54], aim: [0.2, 0.8, 0.7], fist: [0, 0, 0], head: nod(0, 0, 0) }, 'line'],
        [0.28, { z: 86, hx: -24, lean: -0.24, twist: 0.12, roll: 0.07, L: [16, -14, 0], R: [-52, 17, 0], foot: [-0.35, 0.3], hl: [38, -36, 46], hr: [22, 40, 58], aim: [0.2, 0.7, 0.8], head: nod(-0.2, -0.3, -0.16) }],
        [0.52, back(h, { z: 38, hx: -40, lean: -1, L: [28, -16, 16], R: [-4, 21, 0], foot: [-0.9, -0.1], ...loose(h, [42, -36, 62], [36, 40, 64], [0.3, 0.8, 0.5]), el: [-0.4, -1, 0], er: [-0.4, 1, 0], head: nod(0, 0.5) }), 'in'],
        [0.6, back(h, { L: [46, -17, 32], R: [22, 24, 10], ...loose(h, [10, -58, 72], [8, 60, 50], [0.2, 0.8, 0.5]), head: nod(0.2, -0.3) }), 'in'],
        [0.7, back(h, { z: 19 + 8 * (h.load ?? 0), L: [46, -17, 11], R: [20, 24, 4], onL: [-104, -62, 14], head: nod(0.35, 0.05) }), 'out'],
        [0.8, back(h, { head: nod(0.8, -0.05 - 0.4 * (h.load ?? 0)) }), 'in'], [1, back(h)],
    ])),
    // Hit in the shoulder: spins half round, a knee gives way, he falls on his face
    Die1_2: (h) => once(1.45, 18, keyed([
        [0, rest(h)],
        [0.09, { z: 92, hx: -4, lean: -0.06, twist: 0.6, turn: 0.3, L: [10, -14, 0], R: [-16, 14, 0], foot: [0, 0.3], hl: [36, -40, 50], hr: [-8, 52, 44], aim: [-0.2, 0.9, 0.2], head: nod(-0.4, 0.1, 0.25) }, 'out'],
        [0.32, { z: 84, hx: -4, lean: 0.12, twist: 0.4, turn: 1.7, L: [18, -9, 0], R: [-22, 9, 0], foot: [0, 0.6], hl: [32, -44, 40], hr: [14, 48, 44], head: nod(-0.3, 0.35, 0.2) }],
        [0.5, { ...KNEES, turn: 2.7, lean: 0.34, ...LIMP, head: nod(0, 0.4) }, 'in'],
        [0.7, face(h, { turn: 3, z: 14, L: [-62, -20, 14], foot: [2.3, 2], onL: [118, -36, 4] }), 'in'], [0.78, face(h, { turn: 3, z: 16, lean: 1.46 }), 'out'], [0.88, face(h, { turn: 3 }), 'in'], [1, face(h, { turn: 3 })],
    ])),
    // Hit in the belly: folds up, stays on his knees for a moment, tips over
    Die1_3: (h) => once(2, 22, keyed([
        [0, rest(h)],
        [0.08, { z: 87, hx: -12, lean: 0.55, L: [14, -14, 0], R: [-16, 15, 0], foot: [0, 0.2], hl: [20, -8, 16], hr: [20, 9, 15], aim: [0.4, -0.8, 0.1], fist: [0, 0, 0], head: nod(0, 0.2) }, 'out'],
        [0.3, { ...KNEES, lean: 0.42, hl: [19, -8, 13], hr: [19, 9, 12], aim: [0.4, -0.8, -0.2], fist: [0, 0, 0], head: nod(0, 0.4) }, 'in'],
        [0.36, { ...KNEES, z: 47, lean: 0.36, hl: [19, -8, 13], hr: [19, 9, 12], aim: [0.4, -0.8, -0.2], fist: [0, 0, 0], head: nod(0, 0.5) }, 'out'],
        [0.58, { ...KNEES, z: 46, lean: 0.02, roll: 0.07, hl: [18, -10, 15], hr: [15, 28, 0], aim: [0.5, 0.2, -0.8], fist: [0, 0, 0], head: nod(0.1, -0.35, 0.15) }],
        [0.8, face(h, { roll: 0.62, z: 20, hx: 8, lean: 1.4, gun: { at: [44, 26, 6], dir: [0.8, 0.6, 0], roll: (h.flat ?? [0, -1.5])[1], one: true, ground: true }, onL: undefined, hl: [18, -10, 20], L: [-52, -8, 8], R: [-40, 18, 0], foot: [2, 2.1], head: nod(0.6, 0.1) }), 'in'],
        [0.88, face(h, { roll: 0.34, z: 17, hx: 10, onL: undefined, hl: [15, -14, 23], L: [-54, -12, 2], R: [-32, 22, 0] }), 'in'], [1, face(h, { roll: 0.2, z: 16, hx: 10, onL: undefined, hl: [13, -14, 24], L: [-54, -14, 0], R: [-31, 23, 0] })],
    ])),
    // Blown away: up in an arc, once over, down on the back, slides on a little
    Die2: (h) => thrown(1.6, 24, [0.05, 0.66], [-4, 92], [-86, 15 + 8 * (h.load ?? 0)], [
        [0, rest(h)],
        [0.05, airborne({ lean: 0.24, L: [12, -14, -76], R: [-12, 14, -76], foot: [0.1, 0.35], hl: [30, -30, 40], hr: [30, 32, 40], aim: [0.8, 0, 0.5], head: nod(0, 0.4) })],
        [0.24, airborne({ lean: -0.8, turn: 0.4, L: [44, -20, -66], R: [20, 26, -76], hl: [38, -46, 62], hr: [30, 48, 66], aim: [0.2, 0.6, 0.9], head: nod(0, 0.35) }), 'out'],
        [0.44, airborne({ lean: -1.7, turn: 0.8, L: [36, -26, -64], R: [8, 30, -80], hl: [24, -56, 66], hr: [10, 60, 64], aim: [0, 0.8, 0.7], head: nod(0, 0.1) })],
        [0.66, airborne({ lean: -1.5, turn: 1.1, L: [34, -24, -70], R: [42, 24, -62], hl: [14, -52, 78], hr: [18, 60, 58], aim: [0, 0.8, 0.7], head: nod(0, 0.4) }), 'line'],
    ], [
        [0.75, back(h, { z: 21 + 8 * (h.load ?? 0), hx: -96, turn: 1.15, L: [-16, -22, 22], R: [-34, 24, 12], ...loose(h, [10, -58, 70], [8, 62, 52], [0, 0.8, 0.7]), head: nod(0.3, -0.2) }), 'out'],
        [0.85, back(h, { hx: -102, turn: 1.2, L: [-18, -22, 0], head: nod(-0.5, -0.1) }), 'in'], [1, back(h, { hx: -106, turn: 1.2, L: [-22, -24, 0], head: nod(-0.8, -0.1) }), 'out'],
    ]),
    // In flames: runs round in a small circle beating at himself, sinks to his knees, falls on his face
    Die3: (h) => {
        const g = { ...RUN, way: 150, lift: 22, z: 88, seconds: 0.5 }, rounds = 4.6, radius = 46, turns = 4.4, fall = keyed([
            [0.6, { ...KNEES, z: 62, lean: 0.05, grips: 0, hl: [24, -32, 82], hr: [24, 32, 82], fist: [0, 0, 0], turn: turns, L: [-20, -14, 0], R: [-30, 15, 0], foot: [0.9, 1.2], head: nod(0, -0.4) }],
            [0.7, { ...KNEES, lean: 0.2, ...LIMP, hl: [32, -20, 60], hr: [32, 20, 60], turn: turns + 0.2, head: nod(0, -0.2, 0.2) }, 'in'],
            [0.82, face(h, { onL: [96, -26, 4], turn: turns + 0.3, L: [-60, -16, 8], R: [-56, 17, 4] }), 'in'],
            [1, face(h, { z: 15, lean: 1.44, L: [-30, -21, 0], R: [-24, 22, 0], onL: [78, -20, 5], turn: turns + 0.3, head: nod(0.7, 0.2) })],
        ]);
        return once(2.8, 34, (t) => {
            const u = t / 0.6, angle = turns * clamp(u), on = { x: radius * sin(angle), y: radius * (1 - cos(angle)) };
            if (t > 0.6) return { ...fall(t), ...on };
            const a = u * rounds * TAU, s = stepping(g, u * rounds), beat = (q, side) => [26 + 13 * sin(q), side * (34 - 14 * abs(sin(q * 0.5))), 46 + 34 * sin(q * 0.9)];
            return full({ ...s, ...on, lean: 0.16 + 0.14 * sin(a * 0.7), roll: 0.1 * sin(a), turn: angle, twist: 0.3 * sin(a * 0.8), hl: beat(a, -1), hr: beat(a * 1.1 + 2, 1), el: [0, -1, 0.1], er: [0, 1, 0.1], fist: [0, 0, 0], aim: [0.3, 0.4 * sin(a), 0.8], head: nod(0.4 * sin(a * 1.4), -0.3, 0.25 * sin(a)) });
        });
    },
    // Electrified: stiff, on tiptoe, every limb trembles; then nothing holds him any more
    Die4: (h) => {
        const stiff = { z: 101, lean: -0.14, grips: 0, hl: [10, -62, 58], hr: [10, 62, 58], fist: [0, 0, 0], foot: [0.55, 0.55], L: [2, -20, 0], R: [-2, 20, 0], aim: [0.8, 0, 0.4], head: nod(0, -0.45) }, fall = keyed([
            [0.6, stiff], [0.72, { ...KNEES, lean: 0.28, ...LIMP, head: nod(0, 0.6, 0.2) }, 'in'], [0.86, face(h, { z: 16, roll: 0.35, onL: [96, -34, 5], L: [-62, -18, 5] }), 'in'], [1, face(h, { roll: 0.06 })],
        ]);
        return once(2.2, 28, (t, i) => {
            if (t > 0.6) return fall(t);
            const j = (n) => sin(i * 2.4 + n * 1.9) * (i % 2 ? 1 : -1);
            return mix(full(rest(h)), full({
                ...stiff, z: 101 + 1 * j(1), lean: -0.14 + 0.04 * j(2), roll: 0.05 * j(3), twist: 0.1 * j(4), hl: [10 + 6 * j(5), -62, 58 + 9 * j(6)], hr: [10 + 6 * j(7), 62, 58 + 9 * j(8)], aim: [0.8, 0.5 * j(9), 0.4],
                foot: [0.55 + 0.08 * j(1), 0.55 + 0.08 * j(2)], head: nod(0.15 * j(6), -0.45 + 0.09 * j(7), 0.12 * j(8)), gear: [0.06 * j(2), 0.06 * j(4)],
            }), EASE.out(clamp(t / 0.1)));
        });
    },
    // Melted: the knees give way, he sinks together and down into his own puddle, the hat goes last
    Die5: (h) => once(2.4, 18, keyed([
        [0, rest(h)],
        [0.16, { z: 92, lean: 0.16, ...LIMP, hl: [32, -26, 36], hr: [32, 26, 36], head: nod(0, 0.6) }],
        [0.4, { z: 70, lean: -0.04, roll: 0.08, L: [16, -24, 0], R: [12, 24, 0], ...LIMP, head: nod(0.2, -0.25, 0.3), floor: -200 }],
        [0.7, { z: 14, lean: 0.1, roll: -0.08, L: [52, -40, -4], R: [48, 42, -6], foot: [-0.6, -0.6], ...LIMP, hl: [14, -44, 4], hr: [17, 44, 3], head: nod(-0.1, 0.3, -0.25), aim: [0.7, 0.5, 0], floor: -200 }, 'line'],
        [1, { z: -98, lean: 0.04, L: [54, -42, -70], R: [50, 44, -70], foot: [-0.6, -0.6], ...LIMP, hl: [12, -42, 50], hr: [10, 42, 50], aim: [0.8, 0.5, 0.1], head: nod(0, -0.04, 0.08), floor: -200 }, 'line'],
    ])),
    // Thrown forward by a blast behind him: somersault, lands sitting, topples over
    Die2_2: (h) => thrown(1.7, 24, [0.05, 0.6], [4, 92], [92, 26], [
        [0, rest(h)],
        [0.05, airborne({ lean: 0.34, L: [6, -14, -78], R: [-14, 14, -74], foot: [0.05, 0.35], hl: [36, -30, 50], hr: [36, 32, 50], aim: [0.8, 0, 0.5], head: nod(0, -0.2) })],
        [0.2, airborne({ lean: 1.2, L: [10, -18, -82], R: [28, 21, -72], hl: [30, -40, 84], hr: [30, 42, 84], head: nod(0, -0.2) })],
        [0.36, airborne({ lean: 3, L: [46, -18, -48], R: [54, 20, -38], hl: [44, -36, 40], hr: [44, 38, 40], head: nod(0, 0.4) })],
        [0.6, airborne({ lean: TAU - 0.9, L: [48, -20, -54], R: [40, 24, -62], hl: [18, -58, 40], hr: [18, 58, 40], head: nod(0, 0.4) }), 'line'],
    ], [
        [0.68, back(h, { round: TAU, lean: -0.55, hx: 94, z: 18, L: [170, -20, 0], R: [160, 24, 0], foot: [-1.1, -1], ...loose(h, [4, -46, -2], [4, 46, 2], [0.4, 0.6, 0.2]), head: nod(0, 0.4) }), 'out'],
        [0.88, back(h, { round: TAU, hx: 96, L: [180, -20, 5], head: nod(0.2, 0) }), 'in'], [1, back(h, { round: TAU, hx: 96 })],
    ]),
};
export { back, face, KNEES, LIMP };
