// Tick: a six-legged machine the height of a man's knee that climbs onto vehicles and saws them open.
import { DECK, G, M, NIGHT, RIGHT, RING, S, TAU, TEAM, add, aerial, circle, norm, scale, small, sub } from './common.mjs';
import { UNIT, axesMat, cross, length, mulMat, quatOf, quatToWorld, rotY, toWorld, transposed, turnBy } from '../lib/math.mjs';
import { round3 } from '../lib/pack.mjs';

const MIDDLE = [0, 0, 7.4], EYE = M.light('tail');
// Legs: name, angle from the front, phase in the walk (three always stand)
const LEGS = [['R', 0.86, 0], ['R', RIGHT, 0.5], ['R', 2.28, 0], ['L', -0.86, 0.5], ['L', -RIGHT, 0], ['L', -2.28, 0.5]].map(([side, a, phase], i) => {
    const at = (r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    return { name: `leg${side}${i % 3}`, phase, hip: at(4.6, 7.2), knee: at(9, 11.6), ankle: at(12.8, 1.8) };
});

// Dead it lies on its belly, the legs stretched away from it, no two of them alike.
export const tickLies = { body: { at: [0, 0, -2.6], turn: [0.16, 0.1, 0] }, ...Object.fromEntries(LEGS.flatMap(({ name, hip }, i) => {
    const yaw = Math.atan2(hip[1], hip[0]), down = 0.24 + ((i * 5) % 6) * 0.07;
    return [[name, { yaw, turn: [0, down, (i % 3 - 1) * 0.2] }], [`${name}Shin`, { yaw, turn: [0, -0.6 - down, 0] }], [`${name}Foot`, { yaw, turn: [0, 0.5, 0] }]];
})) };

export function tick(m) {
    m.part('body');
    m.prism(circle(0, 0, 5.6, 8), 6, 8.2, NIGHT, { bevel: 0.5, taper: 1.04 });
    m.lathe(0, 0, [[2.6, 4.2], [4.6, 5], [5.2, 6.1]], S.steelDark, { n: 10 });
    m.lathe(0, 0, [[0.9, 3], [1.6, 4.3]], S.brass, { n: 7 });
    // Six plates of a shell that overlap like petals, a spine with cooling fins between them
    for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) * TAU) / 6, edge = (r, w, z) => [Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w, z];
        const rows = [[edge(6.4, -2.7, 7.6), edge(6.4, 2.7, 7.6)], [edge(5.8, -3, 9), edge(5.8, 3, 9)], [edge(3.2, -1.9, 11), edge(3.2, 1.9, 11)], [edge(1, -0.7, 11.5), edge(1, 0.7, 11.5)]];
        m.loft(rows.map(([p, q]) => [p, q, [q[0], q[1], q[2] - 0.6], [p[0], p[1], p[2] - 0.6]]), i % 3 === 1 ? S.steelLight : TEAM, { crease: 1 });
        m.detail(() => { G.studs(m, edge(5.2, -2, 9.6), edge(5.2, 2, 9.6), 2, [Math.cos(a), Math.sin(a), 1.4], 0.36); });
    }
    m.lathe(0, 0, [[2, 11], [1.8, 12.2], [1, 12.8]], S.steelDark, { n: 8, bottom: null });
    small(m, () => { for (const a of [2.4, Math.PI, 3.9]) m.push().rotZ(a).extrude('y', [[2, 11], [5.8, 9.2], [6.6, 10.4], [2.4, 12.6]], -0.25, 0.25, S.steel).pop(); });
    // Head: five lenses, two mandibles, two arms with saws
    m.extrude('y', [[4, 5.8], [8, 5.6], [9, 7.2], [7.8, 9], [4, 9.4]], -2.6, 2.6, NIGHT, { bevel: 0.7 });
    small(m, () => { for (const [y, z, r] of [[0, 7.6, 0.95], [-1.6, 8, 0.6], [1.6, 8, 0.6], [-1.3, 6.5, 0.45], [1.3, 6.5, 0.45]]) m.push().move(8.4, y, z).rotY(RIGHT).lathe(0, 0, [[r * 1.3, -0.4], [r * 1.3, 0.3], [r * 0.9, 0.3], [0, 0.75]], S.steel, { n: 7, ...RING, bands: [S.steel, S.steel, EYE] }).pop(); });
    m.both((s) => {
        m.prism([[8, 0.8], [11.4, 1.4], [12.6, 0.4], [11.8, 2.4], [8.4, 2.6]], 5.2, 6, S.steelLight);
        m.beam([5.4, 2.4, 8.8], [9.4, 4.6, 10.4], 1.2, 1.2, DECK);
        G.piston(m, [4.8, 1.8, 10.4], [8.8, 3.8, 11.4], 0.4);
        m.detail(() => m.ball(9.6, 4.7, 10.4, 1.1, S.steelDark, { n: 7, rows: 4 }));
        G.hose(m, [[5, 3, 9.4], [7, 5, 11.6], [9.4, 5.4, 11]], 0.26);
    });
    m.point('muzzle', 12.4, 0, 7).point('smoke', 0, 0, 12.6).point('fire', 0, 0, 11.6).point('exhaust', -5.6, 0, 10.4);
    aerial(m, -2.4, 0, 11.4, 6, { lean: 0.3 });
    for (const { name, hip, knee, ankle } of LEGS) { m.part('body'); G.walkerLeg(m, name, hip, knee, ankle, { r: 1.05, claws: 3, mat: DECK, plate: TEAM }); }
    for (const [name, s] of [['sawR', 1], ['sawL', -1]]) {
        const c = [12, s * 5, 9.4];
        m.part(name, { parent: 'body', pivot: c });
        m.push().move(...c).rotX(-RIGHT);
        m.lathe(0, 0, [[2.4, -0.2], [2.4, 0.2]], S.steelLight, { n: 10 });
        small(m, () => { for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; m.prism([[Math.cos(a) * 2.3, Math.sin(a) * 2.3], [Math.cos(a + 0.12) * 3.3, Math.sin(a + 0.12) * 3.3], [Math.cos(a + 0.5) * 2.3, Math.sin(a + 0.5) * 2.3]], -0.18, 0.18, S.chrome); } m.cyl(0, 0, -0.7, 0.7, 0.9, 0.9, S.brass, { n: 6 }); });
        m.pop();
        m.anim(name, { kind: 'spin', part: name, axis: [0, 1, 0], turnsPerSecond: 3 });
        m.part('body');
        m.detail(() => m.beam([9.6, s * 4.7, 10.4], [12, s * 4.2, 9.4], 0.7, 0.9, S.steelDark));
    }
}

// Turn that takes a bone from its rest to a new direction, both seen in the upright plane of the leg.
const frame = (d, side) => { const n = norm(sub(side, scale(d, d[0] * side[0] + d[1] * side[1] + d[2] * side[2]))); return axesMat(d, n, cross(d, n)); };
const plane = (d) => norm([-d[1], d[0], 0]);
const turned = (from, to, a, b) => mulMat(frame(to, b), transposed(frame(from, a)));
// Knee of a leg between hip and ankle, always bent upwards.
function kneeOf(hip, ankle, l1, l2) {
    const way = sub(ankle, hip), far = Math.min(length(way), l1 + l2 - 0.02), u = norm(way), along = (l1 * l1 - l2 * l2 + far * far) / (2 * far);
    const up = norm(sub([0, 0, 1], scale(u, u[2])));
    return add(hip, add(scale(u, along), scale(up, Math.sqrt(Math.max(0, l1 * l1 - along * along)))));
}
// One pose: lift of the body, its pitch around its middle, and per leg how far its foot stands from its place at rest.
function pose({ z = 0, pitch = 0 }, foot) {
    const tilt = rotY(pitch), back = transposed(tilt), shift = add(sub(MIDDLE, turnBy(tilt, MIDDLE)), [0, 0, z]), quats = [tilt];
    for (const leg of LEGS) {
        const ankle = turnBy(back, sub(add(leg.ankle, foot(leg)), shift)), knee = kneeOf(leg.hip, ankle, length(sub(leg.knee, leg.hip)), length(sub(leg.ankle, leg.knee)));
        const a = plane(sub(leg.ankle, leg.hip)), b = plane(sub(ankle, leg.hip));
        const thigh = turned(norm(sub(leg.knee, leg.hip)), norm(sub(knee, leg.hip)), a, b), shin = turned(norm(sub(leg.ankle, leg.knee)), norm(sub(ankle, knee)), a, b);
        quats.push(thigh, mulMat(transposed(thigh), shin), mulMat(transposed(shin), back));
    }
    const still = rotY(0);
    return [...toWorld(shift.map((v) => v * UNIT)), ...[...quats, still, still].flatMap((q) => quatToWorld(quatOf(q)))].map(round3);
}
const clip = (seconds, poses, loop, fn, way) => ({ seconds, loop, ...(way && { way: round3(way * UNIT) }), frames: Array.from({ length: poses }, (_, i) => fn(i / poses)) });
const wave = (t) => Math.sin(t * TAU);
/** So far a foot reaches forward and back from its place at rest. */
const STRIDE = 4;
export const tickClips = {
    Ready: clip(1.6, 6, true, (t) => pose({ z: wave(t) * 0.35 }, () => [0, 0, 0])),
    // Three legs carry while the other three swing forward: a foot on the ground stays where it is
    Walk: clip(0.4, 12, true, (t) => pose({ z: 0.2 + Math.abs(wave(t)) * 0.5, pitch: wave(t * 2) * 0.02 }, ({ phase }) => { const p = (t + phase) % 1, q = (p - 0.5) * 2; return p < 0.5 ? [STRIDE - p * 4 * STRIDE, 0, 0] : [STRIDE * (q * q * (3 - 2 * q) * 2 - 1), 0, Math.sin(q * Math.PI) * 3.4]; }), 4 * STRIDE),
    // Rears up on its hind legs and saws
    FireUp: clip(0.5, 6, true, (t) => pose({ z: 1.6, pitch: -0.34 + wave(t) * 0.1 }, ({ name }) => (name.endsWith('0') ? [1.4 + wave(t) * 1.2, 0, 4.4 + wave(t + 0.25) * 1.4] : [0, 0, 0]))),
    // In the air, legs drawn in
    Jump: clip(0.4, 2, true, (t) => pose({ z: 6, pitch: -0.2 }, ({ ankle }) => [-ankle[0] * 0.25, -ankle[1] * 0.25, 7.4 + t])),
};
