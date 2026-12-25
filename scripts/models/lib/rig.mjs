// Skeleton of people and their movements. A pose says where hands and feet are; the joints follow from that.
//
//   PERSON.dress(m, { hips(m) {…}, chest(m) {…}, … }, { k, bulk })     draws every part in the frame of its joint
//   PERSON.clip({ seconds: 0.8, loop: true, poses: 8 }, (t, i) => pose)
//
// Frames: x = forward, y = right hand side, z = up, origin in the joint. At rest arms and legs hang straight down.
// pose (units; "body frame" = origin in the hips, z along the spine):
//   z               height of the hips (11.2 standing, REST = legs straight)          hx, hy  shift of the hips
//   lean, roll      spine forward / sideways (radians)                                turn    whole body around z
//   pelvis          [yaw, tilt] of the hips below the spine                           twist   the chest around the spine
//   share           how much of the lean the hips take part in (0..1), else by its size
//   L, R            feet [x, y, z], from the point between them on the ground         toe     feet turned outwards
//   foot            [left, right] pitch of the feet                                   knee    where the knees point to, or { L, R }
//   hl, hr          hands in the body frame                                           el, er  where the elbows point to
//   gun             { at, dir, roll, hold, one }: right hand at `at`, weapon along `dir`, left hand `hold` further on, unless
//                   `one`; still: it keeps its place and direction while the chest twists below it
//   aim             direction of what the right hand holds, without `gun`
//   head            { yaw, pitch, roll }, level = how far the head stays upright when the body leans (0..1)
//   gear            [pitch, roll] of what hangs on the back
import { UNIT, add, arc, clamp, dot, length, moveMat, mulMat, norm, quatOf, quatToWorld, rotX, rotY, rotZ, scale, sub, toWorld, transposed, turnBy } from './math.mjs';
import { round3 } from './pack.mjs';

export const REST = 12.6;
const WAIST = 1.2, THIGH = 5.9, SHIN = 5.9, UPPER = 4.4, FORE = 4.5, ANKLE = 0.9, HIP = 1.75, NECK = 9.2;
const shoulder = (b) => 3.63 * b;
// Part, parent, place of the joint at rest in the body frame (b = bulk of the body).
const JOINTS = [
    ['hips', null, () => [0, 0, 0]],
    ['chest', 'hips', () => [0, 0, WAIST]],
    ['gear', 'chest', () => [-2.2, 0, 6.6]],
    ['head', 'chest', () => [0.2, 0, NECK]],
    ['armL', 'chest', (b) => [0, -shoulder(b), 7.1]], ['foreL', 'armL', (b) => [0, -shoulder(b), 7.1 - UPPER]],
    ['armR', 'chest', (b) => [0, shoulder(b), 7.1]], ['foreR', 'armR', (b) => [0, shoulder(b), 7.1 - UPPER]],
    ['weapon', 'foreR', (b) => [0, shoulder(b), 7.1 - UPPER - FORE]],
    ['thighL', 'hips', (b) => [0, -HIP * b, 0.1]], ['shinL', 'thighL', (b) => [0, -HIP * b, 0.1 - THIGH]], ['footL', 'shinL', (b) => [0, -HIP * b, 0.1 - THIGH - SHIN]],
    ['thighR', 'hips', (b) => [0, HIP * b, 0.1]], ['shinR', 'thighR', (b) => [0, HIP * b, 0.1 - THIGH]], ['footR', 'shinR', (b) => [0, HIP * b, 0.1 - THIGH - SHIN]],
];
const NAMES = JOINTS.map((j) => j[0]);

// Two bones from a towards b whose joint points to `out`: directions of both.
export function bend(a, b, l1, l2, out) {
    const way = sub(b, a), far = length(way) || 1e-6, d = clamp(far, Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.02), u = scale(way, 1 / far);
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along)), o = norm(sub(out, scale(u, dot(out, u))));
    const joint = add(scale(u, along), scale(o, high));
    return [norm(joint), norm(sub(scale(u, d), joint))];
}
const DOWN = [0, 0, -1];

// Numbers of one pose for the pack: shift of the body in world units, then a quaternion per joint [name, parent].
// world = direction of every part, shift in units.
export function frameFrom(joints, world, shift) {
    const turns = joints.flatMap(([name, parent]) => quatToWorld(quatOf(parent ? mulMat(transposed(world[parent]), world[name]) : world[name])));
    return [...toWorld(shift).map((v) => v * UNIT), ...turns].map(round3);
}
function frameOf(p, { k = 1, bulk = 1 } = {}) {
    const lean = p.lean ?? 0, roll = p.roll ?? 0, share = p.share ?? 0.35 + 0.65 * clamp(Math.abs(lean) / 1.1), spin = rotZ(p.turn ?? 0), twist = rotZ(p.twist ?? 0), [yaw, tilt] = p.pelvis ?? [0, 0];
    const spine = mulMat(mulMat(rotY(lean), rotX(roll)), twist), hips = mulMat(mulMat(rotY(lean * share), rotX(roll + tilt)), rotZ(yaw)), at = [p.hx ?? 0, p.hy ?? 0, p.z ?? 11.2];
    const world = { hips: mulMat(spin, hips), chest: mulMat(spin, spine) }, still = (v) => (p.gun?.still ? turnBy(transposed(twist), v) : v);
    const gun = p.gun ? { ...p.gun, at: still(p.gun.at), dir: norm(still(p.gun.dir)) } : null, right = gun ? gun.at : p.hr ?? [1.5, 5, 0.4], aim = gun ? gun.dir : norm(p.aim ?? [0.35, 0, -1]);
    const left = gun && !gun.one ? add(add(gun.at, scale(aim, gun.hold ?? 4.6)), [0, 0, -0.3]) : p.hl ?? [1.5, -5, 0.4];
    for (const [side, hand, out] of [['L', left, p.el ?? [-0.3, -1, -0.7]], ['R', right, p.er ?? [-0.4, 1, -0.7]]]) {
        const from = [0, (side === 'L' ? -1 : 1) * shoulder(bulk), 7.1], [a, b] = bend(from, hand, UPPER, FORE, out), arm = arc(DOWN, a);
        world[`arm${side}`] = mulMat(world.chest, arm);
        world[`fore${side}`] = mulMat(world.chest, mulMat(arc(a, b), arm));
    }
    world.weapon = mulMat(world.chest, mulMat(mulMat(rotZ(Math.atan2(aim[1], aim[0])), rotY(-Math.asin(clamp(aim[2], -1, 1)))), rotX(gun?.roll ?? 0)));
    world.gear = mulMat(world.chest, mulMat(rotY(p.gear?.[0] ?? 0), rotX(p.gear?.[1] ?? 0)));
    world.head = mulMat(world.chest, mulMat(mulMat(rotZ(p.head?.yaw ?? 0), rotY((p.head?.pitch ?? 0) - lean * (p.level ?? 0.75))), rotX(p.head?.roll ?? 0)));
    for (const [side, foot, i] of [['L', p.L ?? [0, undefined], 0], ['R', p.R ?? [0, undefined], 1]]) {
        const s = i ? 1 : -1, joint = add(at, turnBy(hips, [0, s * HIP * bulk, 0.1])), goal = [foot[0], foot[1] ?? s * 2, foot[2] ?? ANKLE], [a, b] = bend(joint, goal, THIGH, SHIN, p.knee?.[side] ?? (p.knee?.length ? p.knee : [1, 0, 0.1]));
        // Seen from the hips, so that the knee keeps facing forward.
        const first = turnBy(transposed(hips), a), leg = mulMat(hips, arc(DOWN, first));
        world[`thigh${side}`] = mulMat(spin, leg);
        world[`shin${side}`] = mulMat(spin, mulMat(arc(a, b), leg));
        world[`foot${side}`] = mulMat(spin, mulMat(rotZ((p.toe ?? 0.12) * s), rotY(p.foot?.[i] ?? 0)));
    }
    return frameFrom(JOINTS, world, scale(sub(add(turnBy(spin, at), [p.x ?? 0, p.y ?? 0, 0]), [0, 0, REST]), k));
}

// A movement of `poses` steps; t runs from 0 to 1, on loops the last pose is one step short of the first.
export const clipOf = ({ seconds, loop = true, poses = 1, way }, frame) => ({ seconds: round3(seconds), loop, ...(way && { way: round3(way * UNIT) }), frames: Array.from({ length: poses }, (_, i) => frame(poses > 1 ? i / (loop ? poses : poses - 1) : 0, i)) });

export const PERSON = {
    parts: NAMES,
    joints: JOINTS,
    lengths: { WAIST, THIGH, SHIN, UPPER, FORE, ANKLE, HIP, NECK },
    // Creates all parts of the skeleton; the functions draw them, a missing one leaves its part empty. k = size of the person.
    dress(m, draw, { k = 1, bulk = 1 } = {}) {
        m.push().scale(k);
        for (const [name, parent, place] of JOINTS) {
            const at = add(place(bulk), [0, 0, REST]);
            m.part(name, { parent, pivot: at });
            m.push().mul(moveMat(...at));
            draw[name]?.(m);
            m.pop();
        }
        for (const name of Object.keys(draw)) if (!NAMES.includes(name)) throw new Error(`a person has no part "${name}": ${NAMES.join(', ')}`);
        return m.pop();
    },
    // way = units the body walks during one round, so that the feet stay where they are on the ground.
    clip({ seconds, loop = true, poses = 1, way, ...size }, pose) { return clipOf({ seconds, loop, poses, way: way && way * (size.k ?? 1) }, (t, i) => frameOf(pose(t, i), size)); },
};
