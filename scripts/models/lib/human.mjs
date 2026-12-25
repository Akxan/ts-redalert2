// Skeleton of people in the scale of life, and their movements. A pose says where hands and feet are; the joints follow from that.
//
//   HUMAN.dress(m, { hips(q) {…}, chest(q) {…}, … }, { size, broad })     draws every part in the frame of its joint
//   HUMAN.clip({ seconds: 0.8, poses: 12, way: 150 }, (t, i) => pose)
//
// Everything is in centimetres of a person of 1.83 m in boots: x = forward, y = right hand side, z = up, origin in the joint.
// At rest arms and legs hang straight down. A pose, what is left out is that of somebody who stands upright (STANDING):
//   z               height of the hips above the ground, REST = legs straight          hx, hy  shift of the hips over the feet
//   x, y, turn      way and turn of the whole body                                      lean, roll, twist  of the spine: forwards, to the
//   pelvis          [yaw, tilt] of the hips below the spine                                     right, around itself (radians)
//   share           how much of the lean the hips take part in (0..1), else by its size
//   L, R            feet: [x, y of the ankle, height of the sole above the ground]      foot    [left, right] pitch, toes down = positive
//   toe             [left, right] turned outwards                                       knee    { L, R } where the knees point to
//   floor           height of the ground, on which elbows and knees rest; far below for people in the water
//   loose           1 = the feet hang on the shins, `foot` is their pitch against them and the height is that of the ankle
//   hl, hr          hands in the frame of the chest, origin in the hips                 el, er  where the elbows point to
//   onL, onR        the same as places over the ground, x and y seen from the feet
//   gun             { at, dir, roll, left, one, still, ground }: the right hand at `at`, the weapon along `dir`, the left hand at `left` in
//                   the frame of the weapon, unless `one`; still: it keeps its place and direction while the chest twists below it;
//                   ground: `at` is a place over the ground and `dir` a direction there
//   aim, turned     direction and roll of what the right hand holds, without `gun`
//                   (clip options) ends: how far it reaches behind and before the hand, [-29, 69]; both ends stay above the ground;
//                   elbow: how high the elbows of somebody who wears much on his arms lie above the ground
//   fist            what the right hand closes around, as a direction in the frame of the weapon: [0.3, 0, 1] is a pistol grip,
//                   [1, 0, 0] the handle of a case, [0, 0, 0] = the hand turns as it likes; palms: [left, right] turns the hands further
//   head            { yaw, pitch, roll }, level = how far the head keeps upright and ahead while the body leans and twists (0..1)
//   gear            [pitch, roll] of what hangs on the back
import { add, arc, axesMat, clamp, cross, dot, length, lerp, moveMat, mulMat, norm, quatOf, rotX, rotY, rotZ, scale, sub, transposed, turnBy } from './math.mjs';
import { clipOf, frameFrom } from './rig.mjs';
import { keyedBy, mix } from './keys.mjs';

/** Units of the model per centimetre: one metre is 8 units. */
export const CM = 0.08;
// Lengths are multiples of 1/16 unit, the steps in which places are stored.
const THIGH = 43.75, SHIN = 43.75, ANKLE = 10.15625, WAIST = 12.5, UPPER = 32.03125, FORE = 32.8125, HIP = 9.375, NECK = 56.25, SHOULDER = [0, 17.96875, 50], GEAR = [-10.9375, 0, 46.875];
/** Height of the hips when the legs are straight. */
export const REST = THIGH + SHIN + ANKLE;
export const LENGTHS = { THIGH, SHIN, ANKLE, WAIST, UPPER, FORE, HIP, NECK, SHOULDER, GEAR };

const shoulder = (side, broad) => [SHOULDER[0], side * SHOULDER[1] * broad, SHOULDER[2]], under = (place, down) => (b) => add(place(b), [0, 0, -down]);
const armAt = (side) => (b) => shoulder(side, b), legAt = (side) => (b) => [0, side * HIP * b, 0];
// Part, parent, place of the joint at rest in the frame of the body (b = how broad it is).
const JOINTS = [
    ['hips', null, () => [0, 0, 0]], ['chest', 'hips', () => [0, 0, WAIST]], ['gear', 'chest', () => GEAR], ['head', 'chest', () => [0, 0, NECK]],
    ['armL', 'chest', armAt(-1)], ['foreL', 'armL', under(armAt(-1), UPPER)], ['armR', 'chest', armAt(1)], ['foreR', 'armR', under(armAt(1), UPPER)], ['weapon', 'foreR', under(armAt(1), UPPER + FORE)],
    ['thighL', 'hips', legAt(-1)], ['shinL', 'thighL', under(legAt(-1), THIGH)], ['footL', 'shinL', under(legAt(-1), THIGH + SHIN)],
    ['thighR', 'hips', legAt(1)], ['shinR', 'thighR', under(legAt(1), THIGH)], ['footR', 'shinR', under(legAt(1), THIGH + SHIN)],
];
const NAMES = JOINTS.map((j) => j[0]);

// ---- feet
/** Outline of a boot around the ankle, seen from the side: heel, ball, tip, instep, back. */
export const BOOT = [[-8.6, -ANKLE], [12.4, -ANKLE], [20.2, -8.4], [20.4, -6], [8, 1.4], [-8, 1.6]];
const turned = ([x, z], p) => [x * Math.cos(p) + z * Math.sin(p), z * Math.cos(p) - x * Math.sin(p)];
/** Height of the ankle above the ground on which a boot of this pitch stands. */
export const soleOf = (pitch) => -Math.min(...BOOT.map((p) => turned(p, pitch)[1]));
/** The place of the ankle when a boot that stood flat at x rolls over its heel (pitch < 0) or its ball and tip without slipping. */
export function rolled(x, pitch) {
    const [heel, ball, tip] = BOOT, along = Math.hypot(tip[0] - ball[0], tip[1] - ball[1]), rise = Math.atan2(tip[1] - ball[1], tip[0] - ball[0]);
    if (pitch <= 0) return x + heel[0] - turned(heel, pitch)[0];
    return pitch < rise ? x + ball[0] - turned(ball, pitch)[0] : x + ball[0] + along - turned(tip, pitch)[0];
}

// ---- limbs
/** How high elbows and knees lie above the ground when somebody rests on them. */
const ELBOW = 5.4, KNEE = 7;
// Two bones from a to b whose joint points to `out`. Returns the directions of both and that of the joint, square to the way.
// free = how far the joint may sink below a in the direction `down`: whoever lies props himself up on elbows and knees.
function bend(a, b, l1, l2, out, down, free) {
    const way = sub(b, a), far = length(way) || 1e-6, d = clamp(far, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.1), u = scale(way, 1 / far), along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    let o = norm(sub(out, scale(u, dot(out, u))));
    const least = (free - along * dot(u, down)) / (high || 1), slope = sub(down, scale(u, dot(down, u))), steep = length(slope);
    if (dot(o, down) > least && steep > 0.05) {
        const low = scale(slope, 1 / steep), side = cross(u, low), c = clamp(least / steep, -1, 1);
        o = add(scale(low, c), scale(side, Math.sqrt(1 - c * c) * (dot(o, side) < 0 ? -1 : 1)));
    }
    const joint = add(scale(u, along), scale(o, high));
    return [norm(joint), norm(sub(scale(u, d), joint)), o];
}
const DOWN = [0, 0, -1];
// Frame of a bone that points along `way`, its x axis as near to `front` as it can be.
const boneFrame = (way, front) => { const z = scale(way, -1), x = norm(sub(front, scale(way, dot(front, way)))); return axesMat(x, cross(z, x), z); };
function matOf(q) {
    const l = Math.hypot(...q), [x, y, z, w] = q.map((v) => v / l);
    return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0, 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0, 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0];
}
// Turn between two frames, t = 0..1.
function between(a, b, t) {
    if (t <= 0 || t >= 1) return t <= 0 ? a : b;
    const p = quatOf(a), q = quatOf(b), s = p.reduce((sum, v, i) => sum + v * q[i], 0) < 0 ? -1 : 1;
    return matOf(p.map((v, i) => v * (1 - t) + q[i] * t * s));
}
/** Frame of a weapon along `dir`. */
export const weaponFrame = (dir, roll = 0) => { const d = norm(dir); return mulMat(mulMat(rotZ(Math.atan2(d[1], d[0])), rotY(-Math.asin(clamp(d[2], -1, 1)))), rotX(roll)); };

// ---- poses with all their fields, so that any two can be mixed
export const STANDING = {
    x: 0, y: 0, z: 96, hx: 0, hy: 0, lean: 0.03, roll: 0, turn: 0, twist: 0, pelvis: [0, 0], level: 0.85, gear: [0, 0],
    L: [3, -13, 0], R: [-4, 12, 0], foot: [0, 0], toe: [0.22, 0.26], loose: 0, floor: 0, knee: { L: [1, -0.16, 0], R: [1, 0.18, 0] },
    hl: [6, -24, -9], hr: [6, 24, -9], el: [-1, -0.4, 0], er: [-1, 0.4, 0], aim: [1, 0, -0.2], left: [30, 0, 6], grips: 0, fist: [0.3, 0, 1], palms: [0, 0], head: { yaw: 0, pitch: 0, roll: 0 },
};
const spineOf = (p, k = 1) => mulMat(mulMat(rotY(p.lean * k), rotX(p.roll * k)), rotZ(p.twist * k));
const hipsOf = ({ lean, share, roll, pelvis: [yaw, tilt] }) => mulMat(mulMat(rotY(lean * share), rotX(roll + tilt)), rotZ(yaw));
/** Origin of the frame of the chest over the ground: the spine bends at the waist, above the hips. */
const originOf = (p) => add([p.hx, p.hy, p.z], sub(turnBy(hipsOf(p), [0, 0, WAIST]), turnBy(spineOf(p), [0, 0, WAIST])));
// The weapon is kept as a quaternion: a direction and a roll could not be mixed when it points along the spine.
const turnOf = (m) => { const q = quatOf(m), s = q[3] < 0 ? -1 : 1; return q.map((v) => v * s); };
export function full(p) {
    const q = { ...STANDING, ...p, head: { ...STANDING.head, ...p.head }, knee: { ...STANDING.knee, ...p.knee } }, g = p.gun;
    q.share ??= 0.35 + 0.65 * clamp(Math.abs(q.lean) / 1.1);
    for (const side of ['L', 'R']) q[side] = STANDING[side].map((v, i) => q[side][i] ?? v);
    const chest = transposed(spineOf(q)), origin = originOf(q);
    if (p.onL) q.hl = turnBy(chest, sub(p.onL, origin));
    if (p.onR) q.hr = turnBy(chest, sub(p.onR, origin));
    if (g) {
        const from = g.ground ? chest : transposed(rotZ(g.still ? q.twist : 0)), turn = mulMat(from, weaponFrame(g.dir, g.roll));
        Object.assign(q, { hr: turnBy(from, g.ground ? sub(g.at, origin) : g.at), aim: turnOf(turn) });
        if (!g.one) Object.assign(q, { left: g.left ?? q.left, hl: add(q.hr, turnBy(turn, g.left ?? q.left)), grips: 1 });
    }
    else if (q.aim.length === 3) q.aim = turnOf(weaponFrame(q.aim, q.turned));
    for (const key of ['gun', 'onL', 'onR', 'turned']) delete q[key];
    return q;
}
export const keyed = keyedBy(full);
export { mix };

/** Least height of the ends of a weapon above the ground. */
const CLEAR = 3.5;
// Whoever sinks down does not push his weapon into the ground: it turns about his hand until both ends are above it.
function aboveGround(p, [butt, muzzle]) {
    const chest = spineOf(p), weapon = matOf(p.aim), way = turnBy(chest, [weapon[0], weapon[4], weapon[8]]), room = Math.max(0, originOf(p)[2] + turnBy(chest, p.hr)[2] - p.floor - CLEAR), steep = clamp(way[2], -room / muzzle, room / -butt);
    if (steep === way[2]) return weapon;
    const flat = Math.sqrt(1 - steep * steep) / (Math.hypot(way[0], way[1]) || 1e-6);
    return mulMat(transposed(chest), mulMat(arc(way, [way[0] * flat, way[1] * flat, steep]), mulMat(chest, weapon)));
}

// Where shoulders, hands, hips and ankles of a pose are, hands in the frame of the chest, and how the hips and the weapon are turned.
function reachesOf(p, broad, ends) {
    const hips = hipsOf(p), weapon = ends ? aboveGround(p, ends) : matOf(p.aim), at = [p.hx, p.hy, p.z];
    const left = p.grips ? lerp(p.hl, add(p.hr, turnBy(weapon, p.left)), p.grips) : p.hl;
    return { hips, weapon, at, limbs: {
        L: { side: -1, arm: [shoulder(-1, broad), left], out: p.el }, R: { side: 1, arm: [shoulder(1, broad), p.hr], out: p.er },
        ...Object.fromEntries([['footL', -1, 0], ['footR', 1, 1]].map(([name, s, i]) => { const [x, y, lift] = i ? p.R : p.L; return [name, { side: s, leg: [add(at, turnBy(hips, [0, s * HIP * broad, 0])), [x, y, lift + (1 - p.loose) * soleOf(p.foot[i])]] }]; })),
    } };
}
/** Centimetres by which hands and feet are further away than arms and legs reach: { L, R, footL, footR }. */
export const overreach = (pose, { broad = 1, ends } = {}) => Object.fromEntries(Object.entries(reachesOf(full(pose), broad, ends).limbs).map(([name, { arm, leg }]) => [name, Math.max(0, length(sub(...(arm ?? leg))) - (arm ? UPPER + FORE : THIGH + SHIN))]));

// Numbers of one pose for the pack.
function frameOf(pose, { size = 1, broad = 1, ends, elbow = ELBOW }) {
    const p = full(pose), spin = rotZ(p.turn), chest = spineOf(p), { hips, weapon, at, limbs } = reachesOf(p, broad, ends), high = originOf(p)[2] - p.floor - elbow, world = { hips: mulMat(spin, hips), chest: mulMat(spin, chest) }, below = turnBy(transposed(chest), DOWN);
    for (const [name, { side, arm, out }] of [['L', limbs.L], ['R', limbs.R]]) {
        const [a, b, o] = bend(...arm, UPPER, FORE, out, below, high - dot(arm[0], below)), inside = scale(o, -1), free = boneFrame(b, inside), bar = turnBy(weapon, side < 0 ? [1, 0, 0] : norm(p.fist));
        // The hand turns round until its fist fits around what it holds, as far as that does not point along the arm.
        const grip = length(sub(bar, scale(b, dot(bar, b)))) > 0.2 ? between(free, boneFrame(b, bar), side < 0 ? p.grips : 1) : free;
        world[`arm${name}`] = mulMat(world.chest, boneFrame(a, inside));
        world[`fore${name}`] = mulMat(world.chest, mulMat(grip, rotZ(p.palms[side > 0 ? 1 : 0] * side)));
    }
    world.weapon = mulMat(world.chest, weapon);
    world.gear = mulMat(world.chest, mulMat(rotY(p.gear[0]), rotX(p.gear[1])));
    world.head = mulMat(spin, mulMat(mulMat(spineOf(p, 1 - p.level), mulMat(rotZ(p.head.yaw), rotY(p.head.pitch))), rotX(p.head.roll)));
    for (const [side, s, i] of [['L', -1, 0], ['R', 1, 1]]) {
        const { leg } = limbs[`foot${side}`], [a, b, o] = bend(...leg, THIGH, SHIN, p.knee[side], DOWN, leg[0][2] - p.floor - KNEE), shin = boneFrame(b, o), own = mulMat(rotZ(p.toe[i] * s), rotY(p.foot[i]));
        world[`thigh${side}`] = mulMat(spin, boneFrame(a, o));
        world[`shin${side}`] = mulMat(spin, shin);
        world[`foot${side}`] = mulMat(spin, between(own, mulMat(shin, own), p.loose));
    }
    return frameFrom(JOINTS, world, scale(sub(add(turnBy(spin, at), [p.x, p.y, 0]), [0, 0, REST]), CM * size));
}

export const HUMAN = {
    parts: NAMES,
    joints: JOINTS,
    // Creates all parts of the skeleton; the functions draw them, a missing one leaves its part empty.
    // size = 1 for a person of 1.83 m in boots, broad = width of shoulders and hips. Every part is shaded by itself alone: what lies
    // inside of the body at rest comes out of it when it moves.
    dress(m, draw, { size = 1, broad = 1 } = {}) {
        m.push().scale(CM * size);
        for (const [name, parent, place] of JOINTS) {
            const at = add(place(broad), [0, 0, REST]);
            m.part(name, { parent, pivot: at, casts: false });
            m.push().mul(moveMat(...at));
            draw[name]?.(m);
            m.pop();
        }
        for (const name of Object.keys(draw)) if (!NAMES.includes(name)) throw new Error(`a person has no part "${name}": ${NAMES.join(', ')}`);
        return m.pop();
    },
    // way = centimetres the body goes during one round, so that the feet stay where they are on the ground.
    clip({ seconds, loop = true, poses = 1, way, size = 1, broad, ends, elbow }, pose) { return clipOf({ seconds, loop, poses, way: way && way * CM * size }, (t, i) => frameOf(pose(t, i), { size, broad, ends, elbow })); },
};
