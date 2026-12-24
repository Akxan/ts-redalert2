// Birds: gull, crow, pigeon, eagle. They stand on z = 0; how high they fly is up to the renderer.
import { M } from '../lib/kit.mjs';
import { TAU, clamp, mulMat, rotX, rotY, rotZ } from '../lib/math.mjs';
import { loop, once } from '../lib/keys.mjs';
import { skeleton } from './beast.mjs';
import { coat, rigOf, trunk } from './land.mjs';

const { sin, cos, min, max, PI } = Math, plain = (c) => M.paint(c, { kind: 'none', edge: 0.5 });
const birdRig = skeleton([['breast', null, [0, 0, 2.6]], ['head', 'breast', [1.9, 0, 3.4]], ['tail', 'breast', [-2.2, 0, 2.6]], ...[['L', -1], ['R', 1]].flatMap(([id, s]) => [[`wing${id}`, 'breast', [0.6, s * 0.8, 3.2]], [`tip${id}`, `wing${id}`, [0.4, s * 4, 3.2]]]), ['legs', 'breast', [-0.2, 0, 1.8]]]);
const bird = (k, { body, back = body, belly = body, head = body, wing = back, tip = wing, tail = back, beak = 'gold:4.6', leg = beak, bill = 1.8, hook = 0 }) => (m) => {
    const down = coat((x, y, z) => (z > 3 * k ? back : z < 2 * k ? belly : body), { strands: 0.5 }), cap = coat(() => head, { strands: 0.4 }), feather = (c) => M.paint(c, { kind: 'none', edge: 0.7 });
    m.push().scale(k);
    const wings = (s) => ({
        [`wing${s < 0 ? 'L' : 'R'}`]: (q) => { q.extrude('z', [[1.8, s * 0.4], [2.5, s * 2.4], [2.2, s * 4.1], [-1.3, s * 4.2], [-1.7, s * 0.4]], 3, 3.4, feather(wing)); q.extrude('z', [[-1, s * 0.5], [-1, s * 4.1], [-2.1, s * 3.6], [-1.7, s * 2.8], [-2.4, s * 2], [-1.9, s * 1.2], [-2.5, s * 0.6]], 2.9, 3.15, feather(tip)); },
        // Hand of the wing: spread feathers at its end
        [`tip${s < 0 ? 'L' : 'R'}`]: (q) => { q.extrude('z', [[2.2, s * 3.9], [1.6, s * 6.2], [-0.9, s * 6.4], [-1.9, s * 5], [-1.6, s * 3.9]], 3.02, 3.36, feather(tip)); for (const [x, y, z] of [[1.5, 9.2, 0], [0.4, 9.6, 0.1], [-0.8, 8.8, 0.2]]) q.extrude('z', [[x * 0.8 + 0.5, s * 5.8], [x + 0.2, s * y], [x - 0.3, s * y], [x * 0.8 - 0.4, s * 5.8]], 3.05 + z, 3.3 + z, feather(tip)); },
    });
    birdRig.dress(m, {
        breast(q) { trunk(q, [[-2.8, 0.5, 0.5, 2.6], [-1.6, 1.15, 1.1, 2.5], [0.6, 1.35, 1.35, 2.6], [2, 0.9, 1, 3], [2.4, 0.5, 0.6, 3.3]], down); q.point('wound', 0, 0, 2.8); },
        head(q) { q.ball(2.5, 0, 4, 1.1, cap, { n: 7, rows: 4 }); q.oneSided(() => q.rod([3.2, 0, 3.9], [3.2 + bill, 0, 3.7 - hook], 0.55, plain(beak), { n: 4, r1: 0.12, open: true, bottom: null })); q.detail(() => q.both(() => q.box(2.9, 0.75, 4, 3.4, 1.05, 4.5, plain('ink:1')))); q.point('head', 2.4, 0, 5.2); },
        tail(q) { q.extrude('z', [[-1.8, -0.5], [-4.6, -1.3], [-4.9, 0], [-4.6, 1.3], [-1.8, 0.5]], 2.45, 2.8, feather(tail)); },
        ...wings(-1), ...wings(1),
        legs(q) { q.both(() => { q.beam([-0.2, 0.55, 1.8], [0, 0.6, 0.1], 0.4, 0.4, plain(leg)); q.box(-0.5, 0.2, 0, 1, 1, 0.3, plain(leg)); }); },
    });
    m.pop();
};
// up = beat of the arm of the wing, tip = of its hand (positive = up), fold 0..1 = laid to the body
const pose = ({ x = 0, z = 0, pitch = 0, roll = 0, turn = 0, up = 0, tip = 0, sweep = 0, fold = 0, head = [0, 0], tail = 0, legs = 0 }) => {
    const wing = (s) => mulMat(rotZ(s * (fold * 1.5 + sweep)), mulMat(rotY(fold * 0.9), rotX(s * up * (1 - fold)))), hand = (s) => mulMat(rotZ(s * fold * 0.12), rotX(s * (tip * (1 - fold))));
    return { at: [x, 0, z], body: mulMat(rotZ(turn), mulMat(rotY(pitch), rotX(roll))), head: mulMat(rotZ(head[1]), rotY(head[0] - pitch * 0.8)), tail: rotY(-tail), wingL: wing(-1), wingR: wing(1), tipL: hand(-1), tipR: hand(1), legs: rotY(legs) };
};
const flap = (a) => ({ up: 0.75 * sin(a), tip: 0.7 * sin(a - 1), sweep: -0.12 * cos(a), z: -0.7 * sin(a - 0.4) });
const perch = (p) => pose({ fold: 1, pitch: -0.2, ...p });
const moves = {
    Fly: loop(0.55, 8, (t) => pose({ ...flap(t * TAU), pitch: 0.05, legs: 1.3, head: [0.1, 0] })), Panic: loop(0.3, 8, (t) => pose({ ...flap(t * TAU), pitch: -0.25, legs: 1 })),
    Hover: loop(3, 8, (t) => { const a = t * TAU; return pose({ up: 0.16 + 0.05 * sin(2 * a), tip: 0.1 - 0.06 * sin(2 * a), roll: 0.14 * sin(a), head: [0.2, 0.3 * cos(a)], legs: 1.4, tail: 0.06 * sin(a) }); }),
    Ready: loop(2.4, 8, (t) => { const n = Math.floor(t * 8); return perch({ head: [[0, 0.1, 0, -0.1][n % 4], [0, 0.7, 0.7, -0.2, -0.8, -0.8, 0, 0.3][n]] }); }), Guard: loop(2, 4, () => perch({})),
    Walk: loop(0.5, 8, (t) => { const a = t * TAU; return perch({ z: 1.2 * max(0, sin(a)), pitch: -0.2 + 0.12 * cos(a), head: [0.25 * cos(a), 0], legs: -0.3 * cos(a) }); }, 5),
    // Pecks
    Idle1: once(1.8, 14, (t) => { const n = sin(t * PI), p = max(0, sin(t * TAU * 3)); return perch({ pitch: -0.2 + 0.9 * n, head: [0.5 * n + 0.7 * p * n, 0], tail: -0.3 * n, legs: -0.8 * n }); }),
    // Stretches the wings and shakes itself
    Idle2: once(1.8, 14, (t) => { const e = clamp(Math.min(t, 1 - t) * 6), a = t * TAU * 4; return pose({ fold: 1 - e, pitch: -0.35, up: 0.6 + 0.35 * sin(a), tip: 0.4 * sin(a - 1), head: [-0.2, 0.3 * sin(a)] }); }),
    // Spins with raised wings, ends on its back with open wings
    Die1: once(1.1, 12, (t) => { const spin = min(1, t / 0.8), down = max(0, t - 0.8) * 5; return pose({ turn: 7 * spin, roll: PI * spin, up: 0.9 - 1.05 * down, tip: 0.6 - 0.5 * down, pitch: 0.5 * sin(PI * spin), z: -1.5 * spin, legs: 0.6 * spin, head: [0.6 - 0.3 * down, 0.4] }); }),
};
moves.Die2 = moves.WetDie1 = moves.WetDie2 = moves.Die1;

export const models = Object.fromEntries(Object.entries({
    GULL: bird(0.95, { body: 'white:5.4', back: 'steel:5.2', wing: 'steel:5', tip: 'ink:4', tail: 'white:5', beak: 'gold:5' }),
    CROW: bird(0.85, { body: 'ink:3.6', wing: 'ink:4.4', tip: 'ink:3', beak: 'steel:5' }),
    PIGEON: bird(0.7, { body: 'steel:4.4', head: 'teal:3', wing: 'steel:5', tip: 'steel:3.4', belly: 'steel:5', beak: 'cream:4', leg: 'red:4', bill: 1.1 }),
    EAGLE: bird(1.35, { body: 'wood:2.4', head: 'white:5.4', wing: 'wood:3', tip: 'wood:1.8', tail: 'white:5', beak: 'gold:5', bill: 1.1, hook: 0.7 }),
}).map(([name, build]) => [name, { kind: 'animal', rig: 'bird', build }]));
export const rigs = { bird: rigOf(birdRig, moves) };
