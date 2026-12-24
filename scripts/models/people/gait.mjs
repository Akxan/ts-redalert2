// Steps of people. While a foot is on the ground it stays where it is and rolls from the heel over the ball to the toes; the body goes
// over it. Phase 0 = the left foot touches the ground, half a round later the right one.
import { TAU } from '../lib/math.mjs';
import { EASE } from '../lib/keys.mjs';
import { rolled } from '../lib/human.mjs';

const { cos, sin, PI } = Math;
/**
 * way      centimetres of a round, two steps              duty     share of the round that a foot is on the ground; below 0.5 people run
 * reach    share of its way on the ground that lies in front of the hips      strike, push   pitch of the foot when it comes down and when it leaves
 * lift     height of the sole in the air                  tuck     how far the foot turns up behind
 * z, bob   height of the hips and how much it changes     sway, tilt, yaw      of the hips to the side, down on the free side, around
 * twist    of the shoulders against the hips              wide     distance of a foot from the middle
 */
export const RUN = { way: 212, duty: 0.37, reach: 0.4, strike: 0.16, push: 0.85, lift: 17, tuck: 1.3, z: 88.5, bob: 3, lean: 0.15, sway: 1.6, tilt: 0.06, yaw: 0.16, twist: 0.2, wide: 8, seconds: 0.72 };

const between = (keys, v) => { const i = Math.max(1, keys.findIndex(([at]) => at >= v)), [a, p] = keys[i - 1], [b, q] = keys[i]; return p + (q - p) * EASE.soft((v - a) / (b - a)); };
// Place of a foot at the phase u of its own round: x of the ankle before the hips, height of the sole, pitch.
export const stepOf = ({ way, duty, reach, strike, push, lift, tuck }) => {
    const front = way * duty * reach, flat = (u) => front - way * u, leaves = rolled(flat(duty), push), lands = rolled(front, -strike), speed = -way * (1 - duty);
    return (phase) => {
        const u = ((phase % 1) + 1) % 1;
        if (u < duty) {
            const s = u / duty, pitch = s < 0.22 ? -strike * (1 - s / 0.22) : s > 0.5 ? push * EASE.in((s - 0.5) / 0.5) : 0;
            return { x: rolled(flat(u), pitch), lift: 0, pitch };
        }
        // Through the air: it goes on as fast as it left the ground and comes down going back a little already.
        const v = (u - duty) / (1 - duty), w = 1 - v, x = leaves * (1 + 2 * v) * w * w + speed * 0.8 * v * w * w + lands * v * v * (3 - 2 * v) - speed * 0.45 * v * v * w;
        return { x, lift: lift * sin(PI * v ** 0.8) ** 1.4, pitch: between([[0, push], [0.28, tuck], [0.66, tuck * 0.2], [0.88, -strike * 1.25], [1, -strike]], v) };
    };
};
/** Pose of the legs, hips and shoulders at the phase t of a round. */
export function stepping(g, t) {
    const a = t * TAU, c = cos(a), step = stepOf(g), l = step(t), r = step(t + 0.5), over = cos(TAU * (t - g.duty / 2)), high = cos(2 * TAU * (t - g.duty / 2 - (g.duty < 0.5 ? 0.25 : 0)));
    return {
        z: g.z + g.bob * high, hy: -g.sway * over, lean: g.lean - 0.02 * high, roll: 0.02 * over, pelvis: [g.yaw * c, -g.tilt * over], twist: -g.twist * c, share: g.share,
        L: [l.x, -g.wide, l.lift], R: [r.x, g.wide, r.lift], foot: [l.pitch, r.pitch], toe: [0.1, 0.12],
        head: { yaw: 0, pitch: 0.04 * high, roll: -0.02 * over }, gear: [0.05 * cos(2 * TAU * (t - 0.32)), 0.04 * sin(a)],
    };
}
