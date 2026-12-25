// What people do while they wait: small things that everybody knows. (stance) => clip, in the poses of lib/human.mjs.
// In the frame of the chest the brow is at [13, 0, 77], the mouth at [12, 0, 66], the ears at [-1, ±9, 72], the belt at z = 12.
import { TAU, clamp } from '../lib/math.mjs';
import { full, keyed, mix } from '../lib/human.mjs';
import { once } from '../lib/keys.mjs';
import { BELLY, act, nod, rest, spare } from './clips.mjs';

const { sin, cos, abs, max, PI } = Math;
const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

export const GESTURES = {
    // Wipes the sweat off his brow with the back of the hand, flicks it off, takes a deep breath
    wipe: (h) => act(3, 20, h, [
        [0.15, spare(h, { hl: [14, 7, 77], el: [0.5, -1, 0], head: nod(0.05, 0.18, 0.06) })],
        [0.34, spare(h, { hl: [14, -12, 78], el: [0.1, -1, 0.1], head: nod(-0.12, 0.08, -0.08) })],
        [0.42, spare(h, { hl: [16, -46, 26], twist: -0.1, head: nod(-0.4, 0.14) }), 'in'],
        [0.58, spare(h, { hl: [7, -27, -7], z: 94.5, lean: 0.07, head: nod(-0.1, 0.24) })],
        [0.78, spare(h, { hl: [2, -26, -9], z: 97, lean: -0.03, head: nod(0.3, -0.1) })],
    ]),
    // Turns the rifle on its side, slaps the magazine home, looks along the barrel
    inspect: (h) => {
        const look = (left, p) => rest(h, { gun: { at: [21, 11, 28], dir: [0.62, -0.72, 0.3], roll: 0.75, left }, head: nod(-0.42, 0.42, -0.06), ...p });
        return act(4.2, 28, h, [
            [0.12, look([28, 0, 6])], [0.22, look([13, -2, -20])], [0.28, look([13, -1, -13], { z: 95.6 }), 'in'], [0.36, look([13, -2, -20])], [0.41, look([13, -1, -13], { z: 95.6 }), 'in'],
            [0.52, look([8, -4, 11])], [0.6, look([-2, -4, 11])], [0.64, look([8, -4, 11]), 'in'],
            [0.76, { ...h.fire.pose(0), z: 94, L: [6, -13, 0], R: [-8, 13, 0], lean: 0.05 }], [0.88, { ...h.fire.pose(0), z: 94, L: [6, -13, 0], R: [-8, 13, 0], lean: 0.05, twist: 0.2 }],
        ]);
    },
    // Stamps the feet against the cold and blows into his hand
    stamp: (h) => once(2.8, 28, (t) => {
        const on = clamp(Math.min(t, 1 - t) * 8), a = t * TAU * 4, l = max(0, sin(a)), r = max(0, -sin(a)), warm = sin(PI * clamp((t - 0.28) / 0.5));
        return mix(full(rest(h)), full(spare(h, { z: 94 + 1.2 * (l + r), hy: 3 * (r - l), roll: 0.03 * (l - r), lean: 0.09, L: [2 + 4 * l, -11, 13 * l], R: [-2 + 4 * r, 11, 13 * r], foot: [0.3 * l, 0.3 * r], hl: [9 + 8 * warm, -24 + 21 * warm, 14 + 51 * warm], el: [0.2, -1, -0.8], head: nod(-0.05, 0.12 + 0.12 * warm + 0.04 * (l + r)) })), on);
    }),
    // Squats, holds the gun across the breast and throws the legs forward in turn
    dance: (h) => once(3.2, 33, (t) => {
        const n = t * 8, i = Math.floor(Math.min(n, 7.99)), u = n - i, kick = sin(PI * clamp(u * 1.15)), left = i % 2 === 0, foot = (on, side) => (on ? [52 * kick, side * 17, 6 * kick] : [-8, side * 13, 0]);
        return mix(full(rest(h)), full({ z: 58 + 9 * abs(sin(PI * n)), hx: -6, lean: 0.04, gun: { at: [24, 22, 42], dir: [0.06, -1, 0.05], left: [36, 0, 5], roll: 0.2 }, el: [0.5, -1, -0.2], er: [0.5, 1, -0.2], L: foot(left, -1), R: foot(!left, 1), foot: left ? [-0.55 * kick, 0.75] : [0.75, -0.55 * kick], knee: { L: [1, -0.5, 0.2], R: [1, 0.5, 0.2] }, head: nod(left ? -0.2 : 0.2, -0.08, left ? 0.08 : -0.08) }), clamp(Math.min(t, 1 - t) * 9));
    }),
    // Pushes the hat back and scratches the head behind the ear
    scratch: (h) => act(2.8, 18, h, [
        [0.16, spare(h, { hl: [-4, -17, 76], el: [0.1, -1, 0.3], head: nod(-0.1, 0.22, 0.12) })],
        ...times(5, (i) => [0.24 + i * 0.09, spare(h, { hl: [-7 + (i % 2) * 5, -14, 77 + (i % 2) * 4], el: [0.1, -1, 0.35], hy: 3, head: nod(-0.15, 0.3 - (i % 2) * 0.06, 0.16) }), 'line']),
        [0.76, spare(h, { hl: [14, -19, 60], head: nod(0.35, -0.08) })],
    ]),
    // Lifts what he holds over the head and bends to both sides
    stretch: (h) => {
        const up = (roll, twist = 0) => ({ gun: { at: [4, 28, 96], dir: [0.03, -1, 0], left: [52, 0, 2] }, z: 95, lean: -0.08, roll, twist, L: [0, -20, 0], R: [0, 20, 0], el: [0, -1, 0.3], er: [0, 1, 0.3], head: nod(0, -0.25, roll * 0.5) });
        return act(3.4, 20, h, [[0.18, up(0)], [0.36, up(0.3, 0.15)], [0.44, up(0.34, 0.15)], [0.62, up(-0.3, -0.15)], [0.7, up(-0.34, -0.15)], [0.84, up(0)]]);
    },
    // Looks at the watch, taps with the foot, shakes the head
    watch: (h) => {
        const see = (p) => spare(h, { hl: [27, 2, 40], el: [0.2, -1, -0.5], palms: [-0.9, 0], head: nod(-0.1, 0.5), ...p }), tap = see({ foot: [-0.3, 0] });
        return act(3.2, 24, h, [[0.16, see()], [0.27, tap], [0.32, see(), 'in'], [0.4, tap], [0.45, see(), 'in'], [0.53, tap], [0.58, see(), 'in'], [0.7, spare(h, { head: nod(0.45, 0.05) })], [0.79, spare(h, { head: nod(-0.45, 0.05) })], [0.88, spare(h, { head: nod(0.25, 0.05) })]]);
    },
    // Calls somebody and waves with the whole arm
    wave: (h) => {
        const w = (s) => spare(h, { z: 97, hl: [10, -30 - 19 * s, 103 - abs(s) * 5], el: [0, -1, 0], roll: -0.06, head: nod(-0.3, -0.12, 0.06) });
        return act(2.2, 16, h, [[0.16, w(0)], [0.28, w(1)], [0.4, w(-0.5)], [0.52, w(1)], [0.64, w(-0.5)], [0.78, w(0.6)]]);
    },
    // Shows the muscles of both arms, once to each side
    flex: (h) => {
        const f = (twist, up) => rest(h, { grips: 0, fist: [0, 0, 0], twist, z: 96.5 - up * 2.5, lean: -0.07, L: [0, -22, 0], R: [0, 22, 0], hl: [9, -42, 78 + up * 5], hr: [9, 42, 78 + up * 5], el: [0, -1, -0.35], er: [0, 1, -0.35], head: nod(twist * 0.6, -0.08) });
        return act(2.8, 18, h, [[0.18, f(0, 0)], [0.32, f(0.45, 1)], [0.46, f(0.4, 0.4)], [0.62, f(-0.45, 1)], [0.76, f(-0.4, 0.4)]]);
    },
    // Bangs the fists together
    clang: (h) => {
        const apart = rest(h, { hl: [32, -46, 56], hr: [32, 46, 56], lean: -0.07, head: nod(0, 0.04) }), hit = rest(h, { hl: [36, -10, 46], hr: [36, 10, 46], z: 93, lean: 0.12, head: nod(0, 0.2) });
        return act(2, 16, h, [[0.18, apart], [0.28, hit, 'in'], [0.44, apart], [0.54, hit, 'in'], [0.72, rest(h, { hl: [22, -36, 8], hr: [22, 36, 8], head: nod(0, -0.15) })]]);
    },
    // Beats the breast with both fists in turn and roars
    drum: (h) => act(2.6, 28, h, [
        [0.12, rest(h, { hl: [34, -40, 52], hr: [34, 40, 52], lean: -0.1, z: 95, head: nod(0, -0.3) })],
        ...times(8, (i) => [0.18 + i * 0.07, rest(h, { hl: [i % 2 ? 36 : 19, i % 2 ? -30 : -9, 42], hr: [i % 2 ? 19 : 36, i % 2 ? 9 : 30, 42], lean: -0.12, z: 95, twist: i % 2 ? 0.06 : -0.06, head: nod(i % 2 ? 0.12 : -0.12, -0.34) }), 'line']),
        [0.84, rest(h, { hl: [18, -52, 30], hr: [18, 52, 30], lean: 0.16, z: 92, head: nod(0, -0.05) }), 'out'],
    ]),
    // Lets the pistol turn round the finger and blows over the muzzle
    twirl: (h) => {
        const show = { hr: [33, 25, 38], z: 96, hy: 3, pelvis: [0, 0.06], head: nod(0.25, 0.2) }, blow = rest(h, { ...show, hr: [26, 5, 55], aim: [0.1, 0, 1], head: nod(0.1, 0.12) }), begin = keyed([[0, rest(h)], [0.2, rest(h, { ...show, aim: [1, 0, 0] })]]), end = keyed([[0.62, rest(h, { ...show, aim: [1, 0, 0] })], [0.76, blow], [0.9, blow], [1, rest(h)]]);
        return once(2.6, 26, (t) => { if (t < 0.2) return begin(t); if (t > 0.62) return end(t); const a = ((t - 0.2) / 0.42) * TAU * 2; return full(rest(h, { ...show, aim: [cos(a), 0, sin(a)] })); });
    },
    // Touches the brim of the hat, bows a little
    hat: (h) => act(2.2, 14, h, [[0.2, spare(h, { hl: [17, -12, 80], el: [0, -1, 0.1], head: nod(-0.1, 0.06) })], [0.45, spare(h, { hl: [18, -11, 78], lean: 0.16, el: [0, -1, 0.1], head: nod(-0.1, 0.34) })], [0.62, spare(h, { hl: [17, -12, 80], head: nod(0.2, -0.05) })]]),
    // Laughs until the belly shakes
    laugh: (h) => {
        const l = (s) => rest(h, { grips: 0, hl: [17, -9, 14], lean: -0.13 + 0.06 * s, z: 95 - 1.6 * s, L: [2, -18, 0], R: [-3, 18, 0], head: nod(0.1 * s, -0.32 + 0.14 * s) });
        return act(2.4, 22, h, [[0.12, l(0)], ...times(9, (i) => [0.2 + i * 0.07, l((i + 1) % 2), 'line'])]);
    },
    // Holds it to the ear, shakes it, listens again
    listen: (h) => {
        const ear = (p) => rest(h, { hr: [5, 25, 70], er: [0.2, 1, -0.4], head: nod(0.2, 0.08, 0.28), ...p });
        return act(3.2, 24, h, [[0.16, ear()], [0.36, ear({ hl: [17, -12, 64] })], ...times(4, (i) => [0.46 + i * 0.05, rest(h, { hr: [36, 22, 52 + (i % 2) * 14], head: nod(0.3, 0.1) }), 'line']), [0.74, ear()], [0.86, rest(h, { hr: [40, 24, 34], lean: -0.08, hl: [14, -40, 28], head: nod(0.3, 0.08) }), 'out']]);
    },
    // Fingers at the temples, rises a hand's breadth above the ground
    float: (h) => {
        const temples = { hl: [6, -17, 73], hr: [6, 17, 73], el: [0.5, -1, -0.1], er: [0.5, 1, -0.1] }, f = (z) => rest(h, { ...temples, z: 97 + z, loose: 1, L: [4, -9, 12 + z], R: [-2, 9, 11 + z], foot: [0.6, 0.6], head: nod(0, -0.08) });
        return act(3.2, 18, h, [[0.18, rest(h, { ...temples, head: nod(0, 0.2) })], [0.42, f(24)], [0.58, f(20)], [0.74, f(24)], [0.88, rest(h, { z: 91 }), 'in']]);
    },
    // Strokes the beard and thinks of something bad
    ponder: (h) => { const p = (z, yaw) => spare(h, { hl: [18, -5, 60 + z], el: [0.3, -1, -0.8], hy: 3, head: nod(yaw, 0.1, 0.06) }); return act(3.4, 18, h, [[0.16, p(0, 0.1)], [0.3, p(-6, 0.15)], [0.4, p(0, 0.2)], [0.54, p(-6, 0.3)], [0.66, p(0, -0.3)], [0.8, p(-5, -0.4)]]); },
    // Down for a few push-ups
    pushUps: (h) => {
        const at = (up) => ({ ...BELLY, z: 22 + 17 * up, hx: 0, lean: 1.36 - 0.13 * up, level: 0.6, L: [-85, -10, 0], R: [-85, 10, 0], foot: [1.45, 1.45], toe: [0, 0], knee: { L: [0, 0, -1], R: [0, 0, -1] }, onL: [50, -26, 5], onR: [50, 26, 5], el: [-0.6, -1, -0.6], er: [-0.6, 1, -0.6], aim: [0, -0.2, 1], head: nod() });
        const squat = spare(h, { z: 42, lean: 1, L: [-6, -14, 0], R: [-12, 14, 0], foot: [0.8, 0.8], onL: [40, -24, 7], onR: [40, 24, 7] });
        return act(4.4, 30, h, [[0.1, squat], [0.2, at(1)], ...times(4, (i) => [[0.27 + i * 0.15, at(0)], [0.34 + i * 0.15, at(1)]]).flat(), [0.9, squat]]);
    },
    // Turns round to look what is going on behind
    lookAround: (h) => { const look = (side, p) => rest(h, { twist: 0.62 * side, turn: 0.08 * side, hy: side * 2, head: nod(0.6 * side, -0.04), ...p }); return act(3, 18, h, [[0.2, look(1)], [0.36, look(1.08, { head: nod(0.75, 0.05) })], [0.56, look(-1)], [0.74, look(-1.08, { head: nod(-0.75, 0.05) })]]); },
    // Kicks a stone away
    kickStone: (h) => act(1.9, 16, h, [[0.3, rest(h, { R: [-34, 11, 9], foot: [0, 0.8], lean: 0.08, head: nod(0, 0.36) })], [0.45, rest(h, { R: [46, 8, 12], foot: [0, -0.3], lean: -0.1, grips: 0, hl: [18, -40, 10], head: nod(0, 0.2) }), 'in'], [0.7, rest(h, { head: nod(0, -0.08) })]]),
    // Drinks from the bottle and wipes the mouth
    drink: (h) => act(3.4, 22, h, [
        [0.14, spare(h, { hl: [4, -24, 6], head: nod(-0.3, 0.35) })], [0.32, spare(h, { hl: [19, -6, 64], el: [0.3, -1, -0.3], head: nod(0, 0.05) })], [0.42, spare(h, { hl: [18, -5, 72], el: [0.3, -1, 0.1], lean: -0.05, head: nod(0, -0.38) })], [0.6, spare(h, { hl: [18, -5, 73], el: [0.3, -1, 0.1], lean: -0.06, head: nod(0, -0.42) })],
        [0.72, spare(h, { hl: [4, -24, 6], head: nod(-0.25, 0.3) })], [0.82, spare(h, { hl: [16, 4, 66], el: [0.5, -1, -0.2], head: nod(0, 0.05) })], [0.88, spare(h, { hl: [15, -10, 66], el: [0.3, -1, 0], head: nod(-0.1, 0.02) })],
    ]),
    // Leans on the handle and gets his breath back
    lean: (h) => {
        const on = (p) => rest(h, { z: 90, hx: 6, lean: 0.34, L: [-4, -15, 0], R: [-16, 14, 0], onR: [46, 6, 84], onL: [46, 0, 90], aim: [0.34, 0, -0.95], fist: [0, 0, 0], head: nod(0, 0.2), ...p });
        return act(4.2, 26, h, [[0.2, on()], [0.34, on({ lean: 0.37, z: 89 })], [0.46, on()], [0.56, on({ onL: undefined, hl: [15, -6, 76], head: nod(0.1, 0.1) })], [0.66, on({ onL: undefined, hl: [14, -26, 74], head: nod(-0.2, 0.05) })], [0.8, on({ head: nod(0.4, -0.05) })]]);
    },
    // Throws the hair back and ties it
    comb: (h) => act(3, 20, h, [
        [0.18, rest(h, { hl: [2, -13, 80], hr: [2, 15, 80], el: [0.1, -1, 0.2], er: [0.1, 1, 0.2], aim: [-0.2, 0.3, 1], head: nod(0, 0.15) })], [0.34, rest(h, { hl: [-10, -8, 72], hr: [-8, 12, 74], el: [0.1, -1, 0.2], er: [0.1, 1, 0.2], aim: [-0.2, 0.3, 1], lean: -0.05, head: nod(0, -0.1) })],
        [0.46, rest(h, { hl: [-12, -4, 66], hr: [-9, 9, 68], el: [0.1, -1, 0.2], er: [0.1, 1, 0.2], aim: [-0.2, 0.3, 1], hy: 3, head: nod(0.25, 0) })], [0.58, rest(h, { hl: [-10, -8, 72], hr: [-8, 12, 74], el: [0.1, -1, 0.2], er: [0.1, 1, 0.2], aim: [-0.2, 0.3, 1], hy: -2, head: nod(-0.25, 0) })], [0.74, rest(h, { head: nod(0.35, -0.12, 0.1) }), 'out'],
    ]),
    // Shifts the heavy load on the shoulder with a hop
    heave: (h) => act(2.2, 16, h, [[0.2, rest(h, { z: 88, lean: 0.12, head: nod(0, 0.1) })], [0.32, rest(h, { z: 97.5, lean: -0.04, gear: [-0.08, 0] }), 'out'], [0.42, rest(h, { z: 92, lean: 0.08, gear: [0.05, 0] }), 'in'], [0.58, rest(h, { z: 96, roll: -0.05, head: nod(0, -0.05, -0.25) })], [0.74, rest(h, { z: 96, roll: 0.05, head: nod(0, -0.05, 0.25) })]]),
};
