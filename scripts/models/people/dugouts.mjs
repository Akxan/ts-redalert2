// What soldiers dig in behind, in the frame of the ground: origin below the hips, x = forward. It hangs on the hips, which keep their place
// while he is dug in, see dugin.mjs.
import { tiers } from '../lib/bodies.mjs';
import * as M from '../lib/materials.mjs';
import { hash } from '../lib/noise.mjs';
import { POST } from './dugin.mjs';
import { TEAM, brass, canvas, gun, gunLight, metal } from './fabric.mjs';

const { cos, sin } = Math;
/** Draws in the frame of the hips, only while he is dug in. */
export const dugIn = (fn) => ({ hips: (q, L) => { if (q.state === 'deployed') { q.push().move(0, 0, -POST); fn(q, L); q.pop(); } } });

// ---- sandbags
// Filled bag, 58 x 30 x 15 cm: thick in the middle, flat below.
const SACKS = ['sand:4.5', 'sand:4', 'sand:4.9', 'sand:3.7'].map((c) => canvas(c));
const SACK = [[-29, 9.4, 2.4, 11, 2], [-25, 13, 0, 14, 0], [-10, 15.4, 0, 16.4, 2], [10, 15.6, 0, 16.6, 2], [25, 13, 0, 14, 0], [29, 9.4, 2.4, 11, 2]];
const OUTLINES = [[[-1, 0], [1, 0], [0.8, 1], [-0.8, 1]], [[-0.9, 0], [0.9, 0], [1, 0.5], [0.66, 1], [-0.66, 1], [-1, 0.5]], [[-0.8, 0], [0.8, 0], [1, 0.3], [0.96, 0.66], [0.5, 1], [-0.5, 1], [-0.96, 0.66], [-1, 0.3]]];
const sack = (q, x, y, z, turn, no) => {
    const n = hash(no, 3, 5), mat = SACKS[Math.floor(n * 3.99)];
    q.push().move(x, y, z).rotZ(turn + (n - 0.5) * 0.12);
    tiers(q, (near) => q.loft(SACK.filter((s) => s[4] <= near).map(([v, half, lo, hi]) => OUTLINES[near].map(([a, b]) => [a * half, v, lo + (hi - lo) * b])), mat, { crease: 46 }));
    q.pop();
};
// Four layers of an arc round the front, every one half a bag further; the middle of the top layer is low for the gun.
const ARC = [[0, 8, 1.92, 95], [1, 7, 1.65, 94], [2, 8, 1.9, 93], [3, 5, 1.12, 92]];
export const sandbags = (q) => {
    let no = 0;
    for (const [row, n, reach, r] of ARC) for (let i = 0; i < n; i++) { const a = -reach + (2 * reach * i) / (n - 1); sack(q, r * cos(a), r * sin(a), row * 14.6, a, no++); }
};
/** His pack stands beside him, with a box of ammunition. */
export const packBeside = (pack) => (q, L) => {
    q.push().move(-46, 40, 0).rotZ(-0.5).move(20, 0, -16);
    pack(q, L);
    q.pop();
    q.push().move(6, -52, 0).rotZ(0.5);
    q.box(-15, -9, 0, 15, 9, 18, metal('olive:3.4'), { bevel: 1 });
    q.detail(() => { q.box(-15.6, -9.6, 13, 15.6, 9.6, 15, metal('olive:4.6')); q.beam([-5, 0, 19.4], [5, 0, 19.4], 1.6, 1.6, gun); });
    q.fine(() => { for (let i = 0; i < 9; i++) q.rod([-11 + i * 2.6, 10.4, 0.8], [-9 + i * 2.2, 14 + (i % 3) * 2, 0.8], 0.8, brass, { n: 5 }); });
    q.pop();
};
// ---- shield of steel on two legs, with a slit for the rocket and the eyes
const FACE = [[-56, 6], [56, 6], [60, 26], [50, 66], [30, 72], [26, 60], [2, 58], [-2, 72], [-34, 74], [-52, 64], [-60, 26]];
export const shield = (q) => {
    q.push().move(74, 0, 0).rotY(-0.16);
    q.extrude('x', FACE, 0, 3, metal('steel:4'));
    q.box(3, -48, 24, 4.6, 48, 42, metal(TEAM));
    q.detail(() => {
        q.box(3, -55, 7, 5, 55, 11, M.hazard({ pitch: 1 }));
        for (const s of [1, -1]) { q.beam([-1, s * 34, 52], [-40, s * 42, 9], 4, 4, gunLight); q.box(3, s * 50 - 2, 12, 6, s * 50 + 2, 58, gunLight); }
    });
    q.fine(() => { for (const y of [-40, -20, 0, 20, 40]) for (const z of [18, 48]) q.rod([3, y, z], [4.4, y, z], 1.4, gunLight, { n: 6 }); });
    q.pop();
};
