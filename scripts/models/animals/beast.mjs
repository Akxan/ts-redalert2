// Skeleton of everything on four legs and its movements. beast(measures) → { parts, dress, clip }.
// Frames: x forward, y right hand side, z up, origin in the joint. At rest the legs hang straight down.
import { TAU, add, arc, mulMat, rotX, rotY, rotZ, scale, sub, transposed, turnBy } from '../lib/math.mjs';
import { keyedBy, loop, once } from '../lib/keys.mjs';
import { bend, clipOf, frameFrom } from '../lib/rig.mjs';

const { sin, cos, PI } = Math, DOWN = [0, 0, -1];

// measures, all in units: hip and shoulder = [x, z] of the joints of the legs, wide = [rear, front] half the gauge, legs = [rear, front]
// as [upper, lower]; spine, neck, head, jaw = [x, z] of the other joints, tail = list of [x, z]. knee = [rear, front] where the joints
// point to along x, size = factor for all of it and for what is drawn. pose: x y z shift, pitch roll turn of the whole around its middle, arch side = front half against the rear one,
// neck [pitch, yaw], head [pitch, yaw, roll], jaw, tail [pitch, yaw] of every link, FL FR RL RR = feet from where they stand,
// air = 1: feet given from the joint instead, legs stretched to the ground side of the body.
const STILL = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, turn: 0, arch: 0, side: 0, neck: [0, 0], head: [0, 0, 0], jaw: 0, tail: [0, 0], FL: [0, 0, 0], FR: [0, 0, 0], RL: [0, 0, 0], RR: [0, 0, 0], air: 0 };
export const keyed = keyedBy((p) => ({ ...STILL, ...p }));

export function beast(d) {
    const { hip, shoulder, wide, legs, spine, neck, head, jaw, tail, knee = [-1, 1], size = 1 } = d, at3 = ([x, z]) => [x, 0, z];
    const LEGS = [['FL', 'front', shoulder, -wide[1], legs[1], knee[1]], ['FR', 'front', shoulder, wide[1], legs[1], knee[1]], ['RL', 'rear', hip, -wide[0], legs[0], knee[0]], ['RR', 'rear', hip, wide[0], legs[0], knee[0]]];
    const joints = [
        ['rear', null, at3(hip)], ['front', 'rear', at3(spine)], ['neck', 'front', at3(neck)], ['head', 'neck', at3(head)], ['jaw', 'head', at3(jaw)],
        ...tail.map((p, i) => [`tail${i}`, i ? `tail${i - 1}` : 'rear', at3(p)]),
        ...LEGS.flatMap(([id, on, [x, z], y, [upper]]) => [[`thigh${id}`, on, [x, y, z]], [`shin${id}`, `thigh${id}`, [x, y, z - upper]]]),
    ];
    const middle = [(hip[0] + shoulder[0]) / 2, 0, hip[1]], root = at3(hip);
    const frame = (pose) => {
        const p = { ...STILL, ...pose }, spin = rotZ(p.turn), rear = mulMat(spin, mulMat(rotY(p.pitch), rotX(p.roll))), front = mulMat(rear, mulMat(rotZ(p.side), rotY(p.arch)));
        const at = add(add(middle, [p.x, p.y, p.z]), turnBy(rear, sub(root, middle))), chest = add(at, turnBy(rear, sub(at3(spine), root)));
        const world = { rear, front, neck: mulMat(front, mulMat(rotZ(p.neck[1]), rotY(p.neck[0]))) };
        world.head = mulMat(world.neck, mulMat(mulMat(rotZ(p.head[1]), rotY(p.head[0])), rotX(p.head[2])));
        world.jaw = mulMat(world.head, rotY(p.jaw));
        tail.forEach((_, i) => { world[`tail${i}`] = mulMat(i ? world[`tail${i - 1}`] : rear, mulMat(rotZ(p.tail[1]), rotY(-p.tail[0]))); });
        for (const [id, on, [x, z], y, [upper, lower], out] of LEGS) {
            const body = world[on], joint = on === 'rear' ? add(at, turnBy(rear, sub([x, y, z], root))) : add(chest, turnBy(front, sub([x, y, z], at3(spine)))), foot = p[id], paw = z - upper - lower;
            const stands = turnBy(spin, [x + foot[0], y + foot[1], paw + foot[2]]), hangs = add(joint, turnBy(body, [foot[0], foot[1], foot[2] - upper - lower])), goal = stands.map((v, i) => v + (hangs[i] - v) * p.air);
            const [a, b] = bend(joint, goal, upper, lower, turnBy(body, [out, y * 0.06, 0.1]));
            world[`thigh${id}`] = mulMat(body, arc(DOWN, turnBy(transposed(body), a)));
            world[`shin${id}`] = mulMat(arc(a, b), world[`thigh${id}`]);
        }
        return frameFrom(joints, world, scale(sub(at, root), size));
    };
    return {
        parts: joints.map((j) => j[0]),
        dress: (m, draw) => dressed(m, joints, draw, size),
        clip: ([options, pose]) => clipOf({ ...options, way: options.way && options.way * size }, (t, i) => frame(pose(t, i))),
    };
}
// Draws the parts: legs in the frame of their joint, everything else where it is in the animal at rest.
function dressed(m, joints, draw, size = 1) {
    m.push().scale(size);
    for (const [name, parent, at] of joints) {
        m.part(name, { parent, pivot: at });
        m.push();
        if (/^(thigh|shin)/.test(name)) m.move(...at);
        draw[name]?.(m);
        m.pop();
    }
    for (const name of Object.keys(draw)) if (!joints.some((j) => j[0] === name)) throw new Error(`this animal has no part "${name}": ${joints.map((j) => j[0])}`);
    return m.pop();
}
// Any other skeleton, joints = [name, parent, [x, y, z]]. Its poses give the turns of the parts against their parents as matrices:
// { at: shift, body: turn of the first part, wing: …, … }
export const skeleton = (joints) => ({
    parts: joints.map((j) => j[0]),
    dress: (m, draw) => dressed(m, joints, draw),
    clip: ([options, pose]) => clipOf(options, (t, i) => {
        const p = pose(t, i), world = {};
        for (const [name, parent] of joints) world[name] = parent ? (p[name] ? mulMat(world[parent], p[name]) : world[parent]) : p.body ?? rotX(0);
        return frameFrom(joints, world, p.at ?? [0, 0, 0]);
    }),
});

// ---- gaits. Every foot stands for the share `duty` of the round and then swings to the front.
const BEATS = { walk: { RL: 0, FL: 0.23, RR: 0.5, FR: 0.73 }, trot: { RL: 0, FR: 0.03, RR: 0.5, FL: 0.53 }, gallop: { RL: 0, RR: 0.1, FL: 0.45, FR: 0.57 } };
const path = (u, { A, lift, duty }) => { const v = (u - duty) / (1 - duty); return u < duty ? [A * (1 - (2 * u) / duty), 0, 0] : [-A + 2 * A * v * v * (3 - 2 * v), 0, sin(PI * v) * lift]; };
export const gait = ({ kind = 'walk', seconds, A, lift, duty = 0.6, bounce = 0.2, pitch = 0.02, arch = 0, nod = 0.06, neck = 0, wag = 0.1, tail = 0, roll = 0.03, sway = 0.05 }) => loop(seconds, 8, (t) => {
    const a = t * TAU, feet = Object.fromEntries(Object.entries(BEATS[kind]).map(([id, from]) => [id, path((t + 1 - from) % 1, { A, lift, duty })])), twice = kind === 'gallop' ? 1 : 2;
    return { ...feet, z: bounce * cos(twice * (a - 1.1)) - bounce, pitch: pitch * sin(twice * a + 0.6), roll: roll * sin(a), arch: arch * (0.35 + cos(a + 0.6)), side: sway * sin(a), neck: [neck - pitch * sin(twice * a) + nod * sin(twice * a - 0.4), -sway * sin(a)], head: [-neck * 0.8, 0, 0], tail: [tail + 0.12 * cos(twice * a - 0.8), wag * sin(a - 0.6)] };
}, (2 * A) / duty);

export const standing = ({ seconds = 3, look = 0.4, wag = 0.15, tail = 0, wags = 2 } = {}) => loop(seconds, 8, (t) => { const a = t * TAU; return { z: 0.07 * sin(2 * a), neck: [0.05 * sin(2 * a), look * 0.5 * sin(a)], head: [0.04 * sin(a + 1), look * sin(a + 0.3), 0.08 * sin(a)], tail: [tail, wag * sin(wags * a)] }; });
const nods = (n, from, to, pose) => Array.from({ length: n }, (_, i) => [from + ((to - from) * i) / (n - 1), pose(i % 2)]);
// Head to the ground: grazing, sniffing, drinking
export const grazing = (down, { seconds = 3.4, jaw = 0.25, kneel = 0 } = {}) => { const p = (s) => ({ z: -kneel, arch: kneel * 0.12, neck: [down + s * 0.07, 0.15], head: [down * 0.1 + s * 0.1, 0, 0], jaw: s * jaw, tail: [0, s ? 0.3 : -0.3] }); return once(seconds, 16, keyed([[0, {}], ...nods(8, 0.24, 0.78, p), [1, {}]])); };
// Falls on its side, the legs go stiff; low = how far the middle of the body sinks
export const falling = (low, { seconds = 1.1, way = 1 } = {}) => { const side = { roll: 1.5 * way, z: -low, air: 1 }; return once(seconds, 12, keyed([
    [0, {}], [0.14, { z: -0.5, pitch: 0.06, neck: [-0.4, 0.4], jaw: 0.5, head: [-0.2, 0, 0.3] }, 'out'],
    [0.42, { roll: 0.5 * way, z: -low * 0.3, air: 0.5, FL: [1.5, 0, 0.6], FR: [2, 0, 1], RL: [-1, 0, 0.6], RR: [-1.5, 0, 1], neck: [-0.2, -0.3] }, 'in'],
    [0.6, { ...side, FL: [2.6, 0, 1.6], FR: [3.4, 0, 1.4], RL: [-1.4, 0, 1.4], RR: [-2.2, 0, 1.2], neck: [0.1, 0.3 * way], jaw: 0.4 }, 'in'], [0.7, { ...side, z: 0.7 - low, roll: 1.36 * way, FL: [2, 0, 1], FR: [2.6, 0, 0.6], RL: [-1, 0, 0.8], RR: [-1.6, 0, 0.6], neck: [0, -0.2 * way] }, 'out'],
    [0.8, { ...side, FL: [1.8, 0, 1], FR: [2.8, 0, 0.8], RL: [-0.8, 0, 0.8], RR: [-1.8, 0, 0.6], neck: [0.15, 0.1 * way], jaw: 0.2 }, 'in'], [1, { ...side, FL: [1.4, 0, 0.6], FR: [2.6, 0, 0.4], RL: [-0.6, 0, 0.6], RR: [-1.8, 0, 0.3], neck: [0.15, 0.12 * way], jaw: 0.2 }],
])); };
// Thrown up by an explosion, turns over in the air and stays on its back or side
export const blown = (low, { seconds = 1.3, up = 9 } = {}) => once(seconds, 14, keyed([
    [0, {}], [0.08, { z: -0.8 }, 'out'], [0.34, { z: up, x: -3, roll: -1.8, pitch: -0.4, air: 1, turn: 0.4, FL: [2, 0, 1.4], FR: [-1, 0, 0.8], RL: [1.6, 0, 1], RR: [-2, 0, 0.6], neck: [-0.4, 0.4], jaw: 0.5, tail: [0.6, 0.6] }, 'out'],
    [0.62, { z: -low, x: -6, roll: -4.4, pitch: 0.1, air: 1, turn: 0.8, FL: [2.4, 0, 1.8], FR: [1, 0, 1.4], RL: [-1.6, 0, 1.6], RR: [-2.4, 0, 1.2], neck: [0.1, -0.4], jaw: 0.4 }, 'in'], [0.72, { z: 1.4 - low, x: -6.8, roll: -4.8, air: 1, turn: 0.9, FL: [2, 0, 1], RR: [-2, 0, 0.8] }, 'out'],
    [0.84, { z: -low, x: -7.2, roll: -4.74, air: 1, turn: 0.9, FL: [2.2, 0, 0.8], FR: [1, 0, 0.6], RL: [-0.6, 0, 0.6], RR: [-2, 0, 0.4], neck: [0.1, -0.2], jaw: 0.2 }, 'in'], [1, { z: -low, x: -7.2, roll: -4.71, air: 1, turn: 0.9, FL: [2, 0, 0.5], FR: [1.2, 0, 0.4], RL: [-0.6, 0, 0.4], RR: [-1.8, 0, 0.3], neck: [0.12, -0.2], jaw: 0.2 }],
]));
// Crouches, leaps with open jaws, bites and pulls
export const leaping = ({ up = 4, far = 5, seconds = 0.8 } = {}) => once(seconds, 13, keyed([
    [0, { neck: [0.1, 0], jaw: 0.2 }], [0.16, { z: -1.6, x: -1, pitch: 0.12, neck: [-0.3, 0], jaw: 0.35, tail: [0.3, 0], RL: [0.6, 0, 0], RR: [0.6, 0, 0] }],
    [0.36, { z: up, x: far, pitch: -0.42, arch: -0.1, air: 1, FL: [4.4, 0, 2.6], FR: [4, 0, 1.6], RL: [-3, 0, 0.6], RR: [-2.6, 0, 0.4], neck: [0.2, 0], head: [-0.1, 0, 0], jaw: 0.75, tail: [0.2, 0] }, 'out'],
    [0.5, { z: up * 0.8, x: far * 1.15, pitch: -0.1, air: 1, FL: [3, 0, 2.6], FR: [3.4, 0, 2.2], RL: [-2, 0, 1.6], RR: [-1.6, 0, 1.8], neck: [0.5, 0.2], head: [0.3, 0, 0.5], jaw: 0 }], [0.6, { z: up * 0.4, x: far, pitch: 0.12, air: 0.7, FL: [2, 0, 0.6], FR: [2.4, 0, 0.6], neck: [0.4, -0.4], head: [0.2, 0, -0.5], jaw: 0 }],
    [0.74, { z: -1, x: far * 0.6, pitch: 0.08, FL: [far * 0.7, 0, 0], FR: [far * 0.8, 0, 0], RL: [far * 0.4, 0, 0], RR: [far * 0.5, 0, 0], neck: [0.2, 0.2], jaw: 0.4 }, 'in'], [1, {}],
]));
// Sits down, scratches behind the ear with a hind leg
export const sitting = ({ low = 2.4, pitch = -0.5, seconds = 3.2 } = {}) => { const sit = (p) => ({ z: -low * 0.55, x: -0.6, pitch, arch: -0.05, neck: [0.35, 0], head: [0.1, 0, 0], RL: [3.4, -0.5, 0], RR: [3.4, 0.5, 0], tail: [0.4, 0], ...p }), scratch = (s) => sit({ roll: -0.16, neck: [0.4, 0.5], head: [0.2, 0.2, 0.5], RR: [6.4 + s, 0.8, 4.6 + 1.6 * s] }); return once(seconds, 22, keyed([[0, {}], [0.16, sit()], [0.3, sit({ head: [0, 0.6, 0], tail: [0.4, 0.4] })], ...nods(9, 0.4, 0.74, scratch), [0.84, sit({ tail: [0.4, -0.4] })], [1, {}]])); };
// Throws the head up: howls, roars, moos
export const calling = (up, { rear = 0, seconds = 2, jaw = 0.5 } = {}) => { const p = (s) => ({ pitch: -rear, z: rear * 4.5, air: rear ? 0.6 : 0, neck: [-up - s * 0.06, 0], head: [-up * 0.4, 0, 0], jaw: jaw * (0.7 + 0.3 * s), FL: rear ? [2, 0, 2.6] : [0, 0, 0], FR: rear ? [2.6, 0, 1.8] : [0, 0, 0], tail: [0.3, 0] }); return once(seconds, 14, keyed([[0, {}], [0.16, { z: -0.6, neck: [0.3, 0] }], ...nods(6, 0.34, 0.76, p), [1, {}]])); };
