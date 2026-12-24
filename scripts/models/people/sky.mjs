// Movements of people with a jet on the back, and how they fall. The height above the ground comes from the game.
import { TAU } from '../lib/math.mjs';
import { full, keyed } from '../lib/human.mjs';
import { loop, once } from '../lib/keys.mjs';
import { face } from './deaths.mjs';
import { flying, kicks, nod, rest } from './clips.mjs';

const { sin, cos, PI } = Math;
const LIMBS_OUT = { gun: undefined, grips: 0, fist: [0, 0, 0] };
/** Hangs in the straps of the jet: the thighs a little forward, the shins behind. */
const HANGS = { z: 100, loose: 1, foot: [0.75, 0.8], knee: { L: [1, -0.25, 0.1], R: [1, 0.25, 0.1] } };

const hovering = (h) => loop(2.2, 12, (t) => { const a = t * TAU, s = sin(a); return full({ ...rest(h), ...HANGS, z: 100 + 4 * s, lean: 0.1 + 0.03 * s, roll: 0.05 * cos(a), L: [-4 + 7 * cos(a), -13, 26 + 4 * s], R: [-12 - 7 * cos(a), 14, 33 + 4 * s], head: nod(0.35 * sin(a), 0.1), gear: [0.03 * s, 0] }); });
const flyingOn = (h) => loop(1.3, 10, (t) => { const a = t * TAU, s = sin(a); return full({ ...rest(h), z: 100 + 2 * s, hx: -6, lean: 0.92, share: 1, level: 0.9, roll: 0.06 * sin(a + 1), loose: 1, foot: [1, 1.05], L: [-76, -12, 64 + 4 * s], R: [-79, 13, 57 - 4 * s], knee: { L: [0.6, -0.1, -1], R: [0.6, 0.1, -1] }, gear: [0.03 * s, 0] }); });
const hoverFiring = (h) => once(0.8, 11, (t) => { const k = kicks(t, 3), p = h.fire.pose(k, t); return full({ ...p, ...HANGS, z: 100 + 3 * sin(t * PI), hx: -5 * k, lean: 0.08 - 0.08 * k, L: [2 + 9 * k, -14, 27 + 2 * k], R: [-12 + 8 * k, 14, 33 + 3 * k] }); });
const spinning = (turns, p) => (t) => full(flying({ z: 90, lean: t * TAU, turn: turns * t * TAU, L: [20, -26, -78], R: [32, 27, -68], hl: [28, -56, 60], hr: [22, 58, 56], aim: [0.4, 0.7, 0.5], ...LIMBS_OUT, head: nod(0.2 * sin(t * TAU), 0.3), ...p }));

export const SKY_MOVES = {
    Hover: hovering, Fly: flyingOn, FireFly: hoverFiring, Tumble: () => loop(0.8, 12, spinning(0)),
    AirDeathStart: (h) => once(0.55, 9, keyed([[0, { ...rest(h), ...HANGS, L: [-4, -13, 26], R: [-12, 14, 33] }], [0.3, flying({ z: 104, lean: -0.6, L: [30, -20, -78], R: [16, 24, -84], hl: [28, -54, 62], hr: [22, 56, 62], aim: [0.4, 0.7, 0.5], ...LIMBS_OUT, head: nod(0, 0.5, 0.2) }), 'out'], [1, spinning(0)(0)]])),
    AirDeathFalling: () => loop(0.7, 12, spinning(1, { roll: 0.3 })),
    // Hits the ground head first, bounces once
    AirDeathFinish: (h) => once(0.8, 12, keyed([
        [0, flying({ z: 58, lean: 1.2, L: [8, -24, -82], R: [22, 25, -76], hl: [28, -50, 72], hr: [28, 50, 72], aim: [0.4, 0.7, 0.5], ...LIMBS_OUT })],
        [0.2, face(h, { hx: 0, z: 16, lean: 1.72, L: [-54, -21, 46], R: [-56, 21, 40] }), 'in'], [0.45, face(h, { hx: 0, z: 34, lean: 1.4, L: [-62, -24, 12], R: [-62, 25, 12] }), 'out'], [0.7, face(h, { hx: 0, L: [-70, -26, 0], R: [-62, 27, 0] }), 'in'], [1, face(h, { hx: 0, L: [-70, -27, 0], R: [-60, 28, 0] })],
    ])),
};
