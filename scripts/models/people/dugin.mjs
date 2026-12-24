// Dug in: kneeling behind sandbags. What stands around him hangs on the hips, which therefore stay upright, at one place and one height.
import { TAU } from '../lib/math.mjs';
import { full, keyed } from '../lib/human.mjs';
import { loop, once } from '../lib/keys.mjs';
import { kicks, nod, rest } from './clips.mjs';

const { sin } = Math;
/** Height of the hips behind the sandbags. */
export const POST = 40;
// On the heel of the right foot, the left one stands before him.
const KNEELS = { z: POST, share: 0, lean: 0.12, L: [34, -17, 0], R: [-14, 12, 0], foot: [0, 1.45], toe: [0.1, 0.1] };
export const kneeling = (h, p) => ({ ...KNEELS, ...h.post(0), ...p });
const upright = (h, p) => rest(h, { share: 0, ...p });
// A hand at the helmet: the weapon stays on its bipod or on the shoulder
const busy = (h, p) => { const q = kneeling(h); return { ...q, gun: { ...q.gun, one: true }, ...p }; };

export const DUG_IN_MOVES = {
    Deploy: (h) => once(1, 14, keyed([[0, upright(h)], [0.2, upright(h, { z: 90, lean: 0.2, head: nod(0, 0.3) })], [0.55, kneeling(h, { lean: 0.42, head: nod(0, 0.3) }), 'in'], [0.75, kneeling(h, { lean: 0.3, head: nod(0.3, 0.1) })], [1, kneeling(h)]])),
    Deployed: (h) => loop(3.6, 10, (t) => { const a = t * TAU, p = full(kneeling(h)); return { ...p, lean: p.lean + 0.012 * sin(a * 2), head: { ...p.head, yaw: p.head.yaw + 0.22 * sin(a) } }; }),
    DeployedFire: (h) => once(0.8, 14, (t) => full({ ...KNEELS, ...h.post(kicks(t, 3)) })),
    // Looks over the edge, ducks quickly, pushes the helmet back
    DeployedIdle: (h) => once(3.4, 22, keyed([
        [0, kneeling(h)], [0.16, busy(h, { hl: [26, -22, 34], lean: 0.02, head: nod(0.7, -0.1) })], [0.34, busy(h, { hl: [26, -22, 34], lean: 0.02, head: nod(-0.7, -0.1) })], [0.42, busy(h, { hl: [24, -18, 40], lean: 0.62, head: nod(0, 0.4) }), 'in'], [0.58, busy(h, { hl: [20, -14, 60], lean: 0.58, head: nod(0.2, 0.35) })],
        [0.74, busy(h, { hl: [15, -8, 78], el: [0.2, -1, 0], lean: 0.2, head: nod(0.2, -0.05) })], [0.8, busy(h, { hl: [14, -8, 81], el: [0.2, -1, 0], lean: 0.18, head: nod(0.2, -0.22) }), 'out'], [1, kneeling(h)],
    ])),
    Undeploy: (h) => once(0.8, 11, keyed([[0, kneeling(h)], [0.3, kneeling(h, { lean: 0.4, head: nod(0, 0.2) })], [0.8, upright(h, { z: 93, lean: 0.12 }), 'out'], [1, upright(h)]])),
};
