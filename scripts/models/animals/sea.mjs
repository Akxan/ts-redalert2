// Dolphin and giant squid. The surface of the water is z = 0; both swim half above it, so that the player sees them.
import { M, S } from '../lib/kit.mjs';
import { TAU, clamp, mulMat, rotX, rotY, rotZ } from '../lib/math.mjs';
import { keyedBy, loop, once } from '../lib/keys.mjs';
import { skeleton } from './beast.mjs';
import { coat, rigOf, team, trunk } from './land.mjs';

const { sin, cos, max, PI } = Math;
const skin = (paint, props) => coat(paint, { strands: 0.35, fine: 0.8, gloss: 0.4, ...props }), plain = (c) => M.paint(c, { kind: 'none', edge: 0.4, gloss: 0.4 });

// ---- dolphin with a sonar
const dolphinRig = skeleton([
    ['back', null, [0, 0, 0.6]], ['head', 'back', [5.2, 0, 0.8]], ['jaw', 'head', [9.2, 0, 0.1]], ['tail0', 'back', [-4.4, 0, 0.6]], ['tail1', 'tail0', [-8.4, 0, 0.6]], ['fluke', 'tail1', [-12.4, 0, 0.6]],
    ['finL', 'back', [2.6, -2.2, -0.6]], ['finR', 'back', [2.6, 2.2, -0.6]],
]);
const dolphin = (m) => {
    const hide = skin((x, y, z) => { const line = 0.2 + 0.5 * sin(x * 0.42); return z > line + 0.9 ? 'cloth:4.4' : z > line - 0.6 ? 'steel:5' : 'white:5.4'; }), dark = plain('cloth:3.4');
    const fin = (q, s) => q.extrude('z', [[3.6, 0], [1.4, 0], [-1.6, s * 4.4], [-0.6, s * 4.8]], -0.85, -0.45, dark);
    dolphinRig.dress(m, {
        back(q) {
            trunk(q, [[-5, 1.95, 2.3, 0.6], [-1.6, 2.6, 2.95, 0.6], [2.4, 2.7, 3.05, 0.6], [5.8, 2.35, 2.6, 0.75]], hide);
            q.extrude('y', [[1.2, 3.1], [-2.8, 3], [-4, 6.4], [-3, 6.5], [-0.6, 5]], -0.4, 0.4, dark, { bevel: 0.2 });
            // Belt with the sonar
            trunk(q, [[1.6, 2.95, 3.3, 0.6], [4, 2.85, 3.2, 0.65]], team, { smooth: false });
            q.box(1.6, -1.1, 3.3, 4.4, 1.1, 4.9, M.paint('steel:4.4'), { bevel: 0.4 });
            q.rod([4, 0, 4.3], [5, 0, 4.4], 0.85, S.gun, { n: 6, top: M.light('tesla') });
            q.point('wound', 1, 0, 2).point('muzzle', 5.4, 0, 4.4);
        },
        head(q) {
            trunk(q, [[4.6, 2.5, 2.75, 0.7], [7.4, 2.1, 2.3, 0.95], [9.2, 1.5, 1.55, 1], [10.2, 0.85, 0.7, 0.6], [13, 0.5, 0.42, 0.45]], hide);
            q.detail(() => q.both(() => q.box(8, 1.75, 1.2, 8.8, 2.15, 1.9, plain('ink:1'))));
            q.point('head', 7, 0, 3.4);
        },
        jaw(q) { q.box(8.8, -0.6, -0.5, 12.5, 0.6, 0, plain('white:5'), { top: plain('blossom:4') }); },
        tail0(q) { trunk(q, [[-8.8, 1.2, 1.5, 0.6], [-4.2, 2, 2.35, 0.6]], hide); }, tail1(q) { trunk(q, [[-12.8, 0.5, 0.75, 0.6], [-8.2, 1.25, 1.55, 0.6]], hide); },
        fluke(q) { q.extrude('z', [[-11.8, -0.5], [-14.2, -4], [-15.6, -4.2], [-14.4, 0], [-15.6, 4.2], [-14.2, 4], [-11.8, 0.5]], 0.4, 0.85, dark); },
        finL(q) { q.push().move(0, -2, 0); fin(q, -1); q.pop(); }, finR(q) { q.push().move(0, 2, 0); fin(q, 1); q.pop(); },
    });
};
// pose: x y z, pitch roll turn, head [pitch, yaw], jaw, bow = the whole back bent, beat = stroke of the tail at three places, fins
const FLOAT = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, turn: 0, head: [0, 0], jaw: 0, bow: 0, beat: [0, 0, 0], side: 0, fins: 0 };
const swim = (p) => {
    const q = { ...FLOAT, ...p }, bent = (i, yaw = 0) => mulMat(rotZ(yaw), rotY(q.beat[i] - q.bow * 0.3));
    return { at: [q.x, q.y, q.z], body: mulMat(rotZ(q.turn), mulMat(rotY(q.pitch), rotX(q.roll))), head: mulMat(rotZ(q.head[1]), rotY(q.head[0] + q.bow * 0.35)), jaw: rotY(q.jaw), tail0: bent(0, q.side), tail1: bent(1, q.side), fluke: bent(2, q.side), finL: rotX(q.fins), finR: rotX(-q.fins) };
};
const fish = keyedBy((p) => ({ ...FLOAT, ...p })), acted = (seconds, poses, keys) => { const at = fish(keys); return once(seconds, poses, (t) => swim(at(t))); };
const beat = (a, k = 1) => [0.16 * k * sin(a), 0.24 * k * sin(a - 0.8), 0.4 * k * sin(a - 1.6)];
const idle = loop(2.4, 8, (t) => { const a = t * TAU; return swim({ z: 0.45 * sin(a), pitch: -0.16 + 0.06 * cos(a), roll: 0.08 * sin(a + 1), head: [-0.1 + 0.08 * sin(a), 0.3 * sin(a)], beat: beat(2 * a, 0.7), fins: 0.2 * sin(2 * a), jaw: 0.1 }); });
const leaps = loop(1.2, 12, (t) => { const a = t * TAU, high = sin(a); return swim({ z: 0.4 + (high > 0 ? 5.4 : 3) * high, pitch: -0.62 * cos(a), bow: 0.6 * high, beat: beat(2 * a), fins: 0.3 * high }); });
const sonar = once(1, 12, (t) => { const up = sin(PI * clamp(t * 1.1)), p = sin(t * TAU * 4); return swim({ z: 1.6 * up, x: -1 * up, pitch: -0.42 * up, head: [0.2 * up + 0.05 * p, 0], jaw: t > 0.2 && t < 0.85 ? 0.35 + 0.2 * p : 0, beat: beat(t * TAU * 2, 0.8), fins: 0.5 * up }); });
const dolphinMoves = {
    Ready: idle, Guard: idle, Tread: idle, Walk: leaps, Swim: leaps, Panic: leaps, FireUp: sonar, WetAttack: sonar,
    // Dances backwards on its tail
    Idle1: once(2.8, 20, (t) => { const up = clamp(Math.min(t, 1 - t) * 5), e = up * up * (3 - 2 * up), a = t * TAU * 5; return swim({ x: -7 * sin(PI * t) * e, z: 8 * e, pitch: -1.35 * e, bow: 0.4 * e, head: [0.8 * e, 0.3 * sin(a * 0.4)], jaw: 0.35 * e, beat: beat(a, 1.6), fins: 0.6 * sin(a) * e, turn: 0.2 * sin(a * 0.4) * e }); }),
    // Rolls once round its axis and claps with a fin
    Idle2: once(2.6, 18, (t) => swim({ z: 0.6 * sin(PI * t), roll: TAU * clamp(t * 1.3 - 0.1) ** 1.4, fins: 0.9 * max(0, sin(t * TAU * 3)), beat: beat(t * TAU * 2), jaw: 0.2 })),
    Cheer: once(1.4, 14, (t) => { const a = t * TAU; return swim({ z: 9 * sin(PI * t) - 1, pitch: -a, bow: 0.8, jaw: 0.3, beat: beat(a) }); }),
};
// Rears up, turns its belly to the sky, drifts and goes down
const bellyUp = acted(3, 18, [[0, {}], [0.1, { z: 1.6, pitch: -0.4, roll: 0.5, jaw: 0.5, bow: -0.6, head: [-0.3, 0.3] }, 'out'], [0.26, { z: 0.2, pitch: 0.1, roll: 1.9, jaw: 0.4, side: 0.3, beat: [0.3, 0.4, 0.5] }, 'in'], [0.36, { z: 0.5, roll: 3.3, jaw: 0.3, side: -0.2, fins: -0.5 }], [0.6, { z: 0.2, roll: 3.05, pitch: 0.06, side: 0.1, jaw: 0.3, fins: -0.6, turn: 0.3, bow: 0.3 }], [0.78, { z: -0.6, roll: 3.2, pitch: -0.1, side: 0.1, jaw: 0.3, fins: -0.6, turn: 0.45, bow: 0.5 }], [1, { z: -9, roll: 3.3, pitch: -0.6, side: 0.15, jaw: 0.3, fins: -0.6, turn: 0.6, bow: 0.7 }, 'in']]);
// Thrown out of the water, falls back on its side
const hurled = acted(2.6, 18, [[0, {}], [0.2, { z: 13, x: -3, pitch: -1.2, roll: 1.4, bow: -0.8, jaw: 0.6, turn: 0.6, side: 0.4 }, 'out'], [0.42, { z: 0.4, x: -6, pitch: 0.7, roll: 2.8, bow: 0.5, jaw: 0.4, turn: 1, side: -0.3 }, 'in'], [0.52, { z: -2.4, x: -6.4, pitch: 0.2, roll: 3.1, turn: 1.1, jaw: 0.3 }, 'out'], [0.66, { z: 0.1, x: -6.6, roll: 3.2, turn: 1.2, jaw: 0.3, bow: 0.3 }], [0.8, { z: -0.6, x: -6.8, roll: 3.1, turn: 1.25, jaw: 0.3, bow: 0.4 }], [1, { z: -9, x: -7, pitch: 0.5, roll: 3, turn: 1.3, jaw: 0.3, bow: 0.6 }, 'in']]);
Object.assign(dolphinMoves, { WetIdle1: dolphinMoves.Idle1, WetIdle2: dolphinMoves.Idle2, Die1: bellyUp, WetDie1: bellyUp, Die2: hurled, WetDie2: hurled });

// ---- giant squid: eight arms and two long tentacles in front, the mantle with its fins behind
const ARM = 5, REACH = 6.4, arms = Array.from({ length: 8 }, (_, i) => { const q = ((i + 0.5) / 8) * TAU; return { i, y: 2 * cos(q), z: 1 + 1.4 * sin(q), side: cos(q), up: sin(q) }; }), longs = [-1, 1].map((s, i) => ({ i, y: s * 1.1, z: 1.2, side: s * 0.4 }));
const LINKS = ['a', 'b', 'c'], LONG = ['a', 'b', 'c', 'd'];
const squidRig = skeleton([
    ['mantle', null, [0, 0, 1.4]], ['head', 'mantle', [2.6, 0, 1.2]], ['finL', 'mantle', [-9, -2, 1.6]], ['finR', 'mantle', [-9, 2, 1.6]],
    ...arms.flatMap(({ i, y, z }) => LINKS.map((l, j) => [`arm${i}${l}`, j ? `arm${i}${LINKS[j - 1]}` : 'head', [7.4 + j * ARM, y, z]])),
    ...longs.flatMap(({ i, y, z }) => LONG.map((l, j) => [`long${i}${l}`, j ? `long${i}${LONG[j - 1]}` : 'head', [7.4 + j * REACH, y, z]])),
]);
const squid = (m) => {
    const hide = skin((x, y, z) => { const spot = sin(x * 1.9 + y) * sin(y * 1.7 + x * 0.6) * sin(z * 2 + 1); return spot > 0.42 ? 'brick:1.8' : z > 3.4 ? 'brick:3.4' : z > 0.6 ? 'brick:4' : 'blossom:5'; }), arm = skin((x, y, z) => (z < 0.4 + 0 * x ? 'blossom:4.6' : 'brick:3.6')), pale = plain('blossom:4.6'), dark = plain('brick:2.4');
    const link = (q, x, y, z, l, r0, r1, mat) => q.oneSided(() => q.rod([x - 0.3, y, z], [x + l, y, z], r0, mat, { n: 5, r1, open: true, bottom: null }));
    const draw = {
        mantle(q) {
            trunk(q, [[-20.4, 0.3, 0.3, 1.2], [-16.4, 1.8, 1.7, 1.3], [-11, 3.6, 3.4, 1.4], [-5, 4.6, 4.3, 1.5], [0, 4.7, 4.4, 1.5], [3, 4, 3.8, 1.4]], hide);
            // Two rings in the colour of the player and the rim of the mantle
            for (const [x0, x1, w, h] of [[-3.4, 0.4, 4.9, 4.6], [-7, -5.4, 4.65, 4.35]]) trunk(q, [[x0, w * 0.985, h * 0.985, 1.5], [x1, w, h, 1.5]], team, { smooth: false });
            q.oneSided(() => q.rod([2.4, 0, 1.4], [3.6, 0, 1.4], 4.3, dark, { n: 8, r1: 3.6, open: true, bottom: null }));
            q.point('wound', -2, 0, 4);
        },
        head(q) {
            trunk(q, [[2, 2.6, 2.4, 1.2], [4.6, 3, 2.7, 1.3], [7, 2.6, 2.3, 1.2], [8.6, 1.4, 1.2, 1.1]], hide);
            q.both(() => { q.ball(5.2, 2.6, 2.2, 1.45, plain('gold:5.4'), { n: 7, rows: 4 }); q.ball(5.7, 3.5, 2.5, 0.8, plain('ink:1'), { n: 5, rows: 3 }); });
            q.point('head', 5, 0, 4.4).point('muzzle', 12, 0, 2);
        },
        ...Object.fromEntries([['finL', -1], ['finR', 1]].map(([id, s]) => [id, (q) => q.extrude('z', [[-7, s * 2.8], [-10.6, s * 8.6], [-14.6, s * 8], [-19.8, s * 0.6], [-14, s * 1]], 1.3, 1.8, M.paint('brick:4.2', { kind: 'none', edge: 0.9 }))])),
    };
    for (const { i, y, z } of arms) LINKS.forEach((l, j) => { draw[`arm${i}${l}`] = (q) => link(q, 7.4 + j * ARM, y, z, ARM, 1.15 - j * 0.32, j === 2 ? 0.15 : 0.83 - j * 0.32, arm); });
    for (const { i, y, z } of longs) LONG.forEach((l, j) => { draw[`long${i}${l}`] = (q) => { if (j < 3) return link(q, 7.4 + j * REACH, y, z, REACH, 0.6, 0.6, pale); trunk(q, [[7.2 + j * REACH, 0.6, 0.6, z, y], [9.6 + j * REACH, 1.5, 0.8, z, y], [12.6 + j * REACH, 1.1, 0.6, z, y], [14 + j * REACH, 0.2, 0.2, z, y]], pale); return q; }; });
    squidRig.dress(m, draw);
};
// lift = arms rise out of the water, strike = tips come down, spread = apart, wave = playing, limp 0..1
const drift = ({ t = 0, x = 0, z = 0, pitch = 0, roll = 0, turn = 0, lift = 0, strike = 0, spread = 0.3, wave = 0.28, fins = 0.35, speed = 1, curl = 0 }) => {
    const a = t * TAU * speed, out = { at: [x, 0, z], body: mulMat(rotZ(turn), mulMat(rotY(pitch), rotX(roll))), head: rotY(-pitch * 0.4 + 0.05 * sin(a)), finL: rotX(-fins * sin(a + 0.6)), finR: rotX(fins * sin(a + 0.6)) };
    for (const { i, side, up } of arms) LINKS.forEach((l, j) => { const w = wave * (0.6 + 0.35 * j) * sin(a - j * 1.2 + i * 2.1); out[`arm${i}${l}`] = mulMat(rotZ(side * (j ? -spread * 0.25 : spread * 1.5) + w), rotY((j ? strike * 0.75 * j : -lift * (1 + 0.35 * up)) + curl * (up > 0 ? 0.6 : -0.6) + 0.12 * sin(a + i))); });
    for (const { i, side } of longs) LONG.forEach((l, j) => { out[`long${i}${l}`] = mulMat(rotZ(side * (j ? -0.3 * spread : 1.6 * spread) + wave * 0.6 * sin(a - j * 0.9 + i * 3)), rotY(j ? strike * 0.42 : -lift * 1.25)); });
    return out;
};
const floats = keyedBy((p) => ({ t: 0, x: 0, z: 0, pitch: 0, roll: 0, turn: 0, lift: 0, strike: 0, spread: 0.3, wave: 0.28, fins: 0.35, curl: 0, ...p })), dying = (seconds, poses, keys) => { const at = floats(keys); return once(seconds, poses, (t) => drift(at(t))); };
const lurking = loop(3, 8, (t) => drift({ t, z: -0.6 + 0.4 * sin(t * TAU), pitch: 0.04 * cos(t * TAU) })), pulsing = loop(1.2, 8, (t) => { const s = sin(t * TAU); return drift({ t, x: 0.8 * s, z: -0.5 + 0.4 * s, pitch: 0.06 * cos(t * TAU), spread: 0.24 - 0.12 * s, wave: 0.24, fins: 0.6 }); });
// The arms rise like a wall of ropes, crash down and pull
const grab = once(1.2, 14, (t) => drift(floats([[0, {}], [0.28, { t: 0.3, x: 1, z: 1.4, pitch: -0.2, lift: 1.25, strike: 0.3, spread: 0.42 }, 'out'], [0.46, { t: 0.5, x: 4, z: 0.6, pitch: 0.06, lift: 0.62, strike: 0.95, spread: 0.1, wave: 0.1 }, 'in'], [0.66, { t: 0.7, x: 1, lift: 0.4, strike: 0.7, spread: 0.05, wave: 0.16 }], [1, { t: 1 }]])(t)));
const limp = dying(3.2, 18, [[0, {}], [0.12, { t: 0.2, z: 2, pitch: -0.3, lift: 1, spread: 0.7, wave: 0.5 }, 'out'], [0.3, { t: 0.5, z: 0.4, roll: 0.9, lift: 0.3, strike: 0.5, spread: 0.6, wave: 0.4 }], [0.55, { t: 0.8, z: -0.2, roll: 1.8, spread: 0.8, wave: 0.16, turn: 0.2, fins: 0.1 }], [0.76, { t: 1, z: -1.4, roll: 2.3, pitch: -0.1, spread: 0.7, wave: 0.1, turn: 0.3, fins: 0.05, curl: 0.3 }], [1, { t: 1.2, z: -12, roll: 2.6, pitch: -0.5, spread: 0.4, wave: 0.1, turn: 0.4, fins: 0, curl: 0.5 }, 'in']]);
const burst = dying(2.6, 16, [[0, {}], [0.16, { t: 0.2, z: 8, x: -3, pitch: -0.7, roll: 0.8, lift: 1, spread: 0.9, wave: 0.6 }, 'out'], [0.36, { t: 0.4, z: 0, x: -5, pitch: 0.3, roll: 1.8, lift: 0.7, strike: 0.6, spread: 0.9, wave: 0.4 }, 'in'], [0.6, { t: 0.7, z: -0.8, x: -5.6, roll: 2.4, spread: 0.8, wave: 0.14, fins: 0.05 }], [1, { t: 1, z: -12, x: -6, roll: 2.8, pitch: 0.5, spread: 0.4, wave: 0.1, fins: 0, curl: 0.5 }, 'in']]);
const squidMoves = {
    Ready: lurking, Guard: lurking, Tread: lurking, Walk: pulsing, Swim: pulsing, Panic: pulsing, FireUp: grab, WetAttack: grab, Die1: limp, WetDie1: limp, Die2: burst, WetDie2: burst,
    // Looks out, lets the arms dance
    Idle1: once(3, 18, (t) => { const e = clamp(Math.min(t, 1 - t) * 5); return drift({ t, speed: 2, z: -0.6 + 1.8 * e, pitch: -0.24 * e, lift: 1.1 * e, strike: -0.2 * e, spread: 0.3 + 0.25 * e, wave: 0.28 + 0.3 * e }); }),
    // Dives and comes up again
    Idle2: once(3, 16, (t) => { const e = sin(PI * t); return drift({ t, z: -0.6 - 7 * e, pitch: 0.5 * sin(t * TAU), spread: 0.3 - 0.2 * e, fins: 0.7 }); }),
};
Object.assign(squidMoves, { WetIdle1: squidMoves.Idle1, WetIdle2: squidMoves.Idle2, Cheer: squidMoves.Idle1 });

export const models = { DLPH: { kind: 'animal', rig: 'dolphin', build: dolphin }, SQD: { kind: 'animal', rig: 'squid', build: squid } };
export const rigs = { dolphin: rigOf(dolphinRig, dolphinMoves), squid: rigOf(squidRig, squidMoves) };

