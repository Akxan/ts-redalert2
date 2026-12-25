// Movements of people in the water, whose surface is the ground of the model. The weapon stays dry, the left hand rows.
import { TAU } from '../lib/math.mjs';
import { full, keyed } from '../lib/human.mjs';
import { loop, once } from '../lib/keys.mjs';
import { flying, kicks, nod } from './clips.mjs';

const { sin, cos } = Math;
/** There is nothing to rest on below him. */
const DEEP = { floor: -400 };
const TREAD = { ...DEEP, z: -36, lean: 0.1, loose: 1, foot: [0.7, 0.7] };
// Legs that tread water and a hand that rows, at the phase a
const paddle = (a) => ({ L: [17 * cos(a), -18, -107 + 9 * sin(a)], R: [-17 * cos(a), 18, -107 - 9 * sin(a)] });
const row = (a) => [33 + 10 * cos(2 * a), -50 - 8 * sin(2 * a), 37 + 2 * sin(4 * a)];
const afloat = (h, a, p) => ({ ...TREAD, ...paddle(a), hl: row(a), ...h.wet(0), ...p });
const above = (hl, hr, aim) => ({ gun: undefined, grips: 0, hl, hr, aim, fist: [0, 0, 0] });

const treading = (h) => loop(1.8, 12, (t) => { const a = t * TAU; return full(afloat(h, a, { z: -36 + 3 * sin(2 * a), roll: 0.05 * sin(a), head: nod(0.35 * sin(a), -0.05) })); });
// On his side: one arm holds the weapon out of the water, the other one pulls, the legs beat
const swimming = (h) => loop(1.15, 14, (t) => {
    const a = t * TAU, k = a * 3, reach = cos(a);
    return full({ ...DEEP, z: -5 + 2 * sin(a), hx: -22, lean: 1.3, share: 1, level: 0.85, roll: 0.24 * sin(a + 0.8), loose: 1, L: [-106, -13, -8 + 9 * sin(k)], R: [-106, 13, -8 - 9 * sin(k)], foot: [1.1, 1.1], knee: { L: [0.2, 0, -1], R: [0.2, 0, -1] }, hl: [8 - 21 * sin(a), -30, 60 + 48 * reach], el: [-1, -0.8, 0], ...h.swim, head: nod(0.25 * sin(a), 0.05) });
}, 210);
const wetFiring = (h) => once(0.8, 11, (t) => { const k = h.fire.kick?.(t) ?? kicks(t, h.fire.shots), a = t * TAU; return full(afloat(h, a, { z: -31 - 3 * k, lean: 0.08 - 0.1 * k, ...h.wet(1, k), head: { ...h.fire.pose(0).head } })); });
// Lies on the back, a hand below the head, and lets the waves carry him
const floating = (h) => loop(4.2, 12, (t) => { const a = t * TAU, s = sin(a); return full({ ...DEEP, z: -7 + 2 * s, hx: -8, lean: -1.42, share: 1, level: 0.2, roll: 0.06 * cos(a), loose: 1, L: [76, -11, -2 + 3 * s], R: [72, 14, -3 - 3 * s], foot: [0.5, 0.5], knee: { L: [0, 0, 1], R: [0, 0, 1] }, hl: [-6, -15, 82], el: [0, -1, 0.2], ...(h.both ? { gun: { at: [18, 10, 22], dir: [0.12, -0.5, 0.86], one: true } } : { hr: [-6, 15, 82], er: [0, 1, 0.2], aim: [0.1, 0.9, 0.3], fist: [0, 0, 0] }), head: nod(0.2 * s, 0.1) }); });
// Dives like a duck: the feet stick out for a moment
const diving = (h) => {
    const down = (z, lean, p) => flying({ ...DEEP, z, hx: 14, lean, foot: [1.1, 1.1], L: [0, -9, -83], R: [4, 9, -82], ...above([8, -14, 104], [8, 14, 104], [0, 0, 1]), ...p });
    return once(2.6, 24, keyed([
        [0, afloat(h, 0)], [0.2, afloat(h, 0, { z: -20, lean: 0.45, ...above([44, -14, 68], [44, 14, 68], [0.8, 0, 0.5]) })], [0.42, down(-34, 2.7)], [0.56, down(-60, 3.1, { L: [14, -10, -82], R: [-14, 10, -82] })], [0.7, down(-135, 3.1, { hx: 0 })],
        [0.72, afloat(h, 0, { z: -165, ...above([22, -22, 96], [22, 22, 96], [0, 0, 1]) })], [0.86, afloat(h, 0, { z: -21, lean: -0.1, ...above([20, -34, 88], [20, 34, 88], [0.2, 0, 1]), head: nod(0, -0.4) }), 'out'], [1, afloat(h, 0)],
    ]));
};

export const WATER_MOVES = {
    Swim: swimming, Tread: treading, WetAttack: wetFiring, WetIdle1: floating, WetIdle2: diving,
    // Throws up the arms, turns once and goes under; a hand waves last
    WetDie1: (h) => {
        const under = (z, turn, hl) => afloat(h, 2, { z, turn, ...above(hl, [10, 50, 66], [0.2, 0.8, 0.2]), head: nod(0.2, -0.3) });
        return once(2.2, 22, keyed([
            [0, afloat(h, 0)], [0.12, afloat(h, 0, { z: -21, lean: -0.45, ...above([8, -46, 92], [8, 46, 92], [0.2, 0.6, 0.8]), head: nod(0, -0.4, 0.2) }), 'out'],
            [0.36, afloat(h, 1, { z: -50, turn: 1.4, lean: -0.2, roll: 0.3, ...above([18, -28, 106], [15, 52, 66], [0.2, 0.8, 0.2]), head: nod(0.2, -0.5, -0.2) })],
            [0.62, under(-102, 2.6, [10, -18, 112])], [0.74, under(-98, 2.8, [8, -38, 108])], [0.84, under(-108, 3, [8, -12, 112])], [1, under(-185, 3.2, [8, -24, 112]), 'in'],
        ]));
    },
    // Tips over on his face, drifts for a while, sinks
    WetDie2: (h) => {
        const drift = (z, p) => ({ ...DEEP, z, hx: 0, lean: 1.5, share: 1, level: 0, loose: 1, L: [-80, -24, z - 14], R: [-78, 24, z - 18], foot: [1.1, 1.1], knee: { L: [0.2, 0, -1], R: [0.2, 0, -1] }, ...above([22, -50, 72], [22, 54, 62], [0.4, 0.3, 0.9]), head: nod(0.2, 0.2), ...p });
        return once(2.8, 20, keyed([[0, afloat(h, 0)], [0.14, afloat(h, 0, { z: -27, lean: -0.3, twist: 0.6, ...above([24, -52, 66], [10, 58, 66], [0.4, 0.8, 0.3]), head: nod(0, 0.3, 0.3) }), 'out'], [0.34, drift(-10)], [0.7, drift(-9, { roll: 0.14, turn: 0.4 })], [1, drift(-95, { turn: 0.7, L: [-70, -24, -140], R: [-66, 26, -150] }), 'in']]));
    },
};
