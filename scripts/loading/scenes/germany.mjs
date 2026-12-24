// A tank destroyer in the rain before the Brandenburg Gate.
import { Shape, gameModel, paint, person, PERSON_SCALE } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, fbm, labOfHex, lerp, light, mix3, noise2, rng, smooth } from '../lib/math.mjs';
import { leafTree } from '../lib/trees.mjs';

const EYE = 2.7, HORIZON = 334, FOCUS = 820;
const across = (px, d) => ((px - 640) / FOCUS) * d;
const GATE = { at: [across(600, 106), 0, 106] }, TANK = { at: [across(796, 24), 0, 24], yaw: 218, scale: 1.12 };
const COLD = labOfHex('#3f6472'), WARM = labOfHex('#c79a5e');
/** Puddles on the boulevard. */
const puddles = (x, d) => lerp(0.4, 1, smooth(-0.06, 0.16, fbm(x / 3.4, d / 6.5, 4.2, 3)));
const STREET = paint('asphalt', 3.1, {
    mirror: { ripple: 0.035, long: 22, wide: 130, shine: 0.95, least: 0.3 },
    wet: puddles,
    pattern: (u, v, x, y, d) => (d < 34 && ((d / 0.42) % 1 < 0.24 || ((x + (Math.floor(d / 0.42) % 2) * 0.21) / 0.42 % 1 + 1) % 1 < 0.14) ? -0.7 : 0) + Math.round(noise2(x * 0.7, d * 0.4, 8) * 2) * 0.4,
});

/** Head, neck and legs of a horse that pulls the chariot, seen from the front. */
function horse(m, x, y, z, copper, lift) {
    const at = (a, b, c) => [x + a, y + b, z + c];
    m.limb(at(0, 1.75, -1.4), at(0, 1.9, 1), 0.62, 0.7, copper, 10).limb(at(0, 2.1, 0.8), at(0, 3.35, 1.45), 0.55, 0.3, copper, 8).limb(at(0, 3.45, 1.35), at(0, 2.75, 2.2), 0.33, 0.18, copper, 8);
    for (const s of [-1, 1]) {
        m.limb(at(s * 0.14, 3.55, 1.3), at(s * 0.17, 3.95, 1.35), 0.09, 0.03, copper, 5);
        const up = s === lift ? 0.55 : 0;
        m.limb(at(s * 0.3, 1.6, 0.9), at(s * 0.32, 0.9 + up, 1.35 + up * 0.6), 0.26, 0.15, copper, 7).limb(at(s * 0.32, 0.9 + up, 1.35 + up * 0.6), at(s * 0.32, up, 1.1), 0.15, 0.13, copper, 7);
        m.limb(at(s * 0.34, 1.6, -1.3), at(s * 0.36, 0.8, -1.6), 0.3, 0.16, copper, 7).limb(at(s * 0.36, 0.8, -1.6), at(s * 0.36, 0, -1.4), 0.16, 0.13, copper, 7);
    }
}

/** The gate: six pairs of columns, the attic and the four-horse chariot. The town side faces the viewer. */
function gate() {
    const m = new Shape('gate'), sand = light('#d8bd90'), stone = paint('sand', 5, { color: sand }), joint = paint('sand', 5, { color: sand, pattern: (u, v) => (v % 1.2 < 0.14 ? -1 : 0) }), copper = paint('teal', 5, { color: light('#9cc9b2') });
    const flutes = paint('sand', 5, { color: sand, pattern: (u) => (Math.abs(Math.sin(u * 9)) < 0.45 ? -0.9 : 0) }), frieze = paint('sand', 5, { color: sand, pattern: (u, v) => (u % 1.5 < 0.62 ? (u % 0.2 < 0.07 ? -1.6 : 0.6) : -1.1) }), relief = paint('sand', 5, { color: sand, pattern: (u, v) => Math.round(noise2(u * 1.5, v * 1.6, 5) * 2.4) * 0.8 });
    const places = [-14.7, -9.3, -3.7, 3.7, 9.3, 14.7];
    const column = (x, z, high, r) => m.lathe([x, 0, z], [[r * 1.2, 0], [r * 1.2, 0.3], [r, 0.5], [r * 0.96, high * 0.35], [r * 0.8, high - 0.9], [r * 0.86, high - 0.8], [r * 1.2, high - 0.45]], flutes, { sides: 20 }).box([x - r * 1.25, high - 0.45, z - r * 1.25], [x + r * 1.25, high, z + r * 1.25], stone);
    m.box([-17.6, -0.4, -7], [17.6, 0.16, 7], stone);
    for (const x of places) {
        column(x, 4.6, 13.6, 0.9);
        column(x, -4.6, 13.6, 0.9);
        m.box([x - 0.6, 0, -3.6], [x + 0.6, 13.6, 3.6], joint, { front: relief });
    }
    m.box([-16.2, 13.6, -5.8], [16.2, 14.6, 5.8], stone).box([-16.2, 14.6, -5.8], [16.2, 16, 5.8], frieze).box([-17, 16, -6.6], [17, 16.6, 6.6], stone).box([-15.6, 16.6, -5.4], [15.6, 17.3, 5.4], stone).box([-15, 17.3, -4.8], [15, 19.6, 4.8], stone).box([-7, 17.35, 4.7], [7, 19.4, 5.1], relief).box([-15.6, 19.6, -5.4], [15.6, 20.2, 5.4], stone).box([-6.2, 20.2, -4.2], [6.2, 21.5, 4.2], stone);
    // The halls beside it
    for (const s of [-1, 1]) {
        const x = (v) => s * v, box = (a, b, p, more) => m.box([Math.min(a[0], b[0]), a[1], a[2]], [Math.max(a[0], b[0]), b[1], b[2]], p, more);
        for (const z of [9.6]) {
            for (let i = 0; i < 5; i++) {
                column(x(18.8 + i * 3), z, 7.6, 0.6);
            }
        }
        box([x(18), 0, -4], [x(31.6), 7.6, 6.6], joint);
        box([x(17.7), 7.6, -4.4], [x(32), 9.1, 10.5], frieze);
        box([x(17.4), 9.1, -4.8], [x(32.4), 9.6, 11], stone);
        m.poly(s > 0 ? [[17.4, 9.6, 11], [32.4, 9.6, 11], [24.9, 12, 11]] : [[-32.4, 9.6, 11], [-17.4, 9.6, 11], [-24.9, 12, 11]], relief, [[0, 0], [15, 0], [7.5, 2.4]]).poly(s > 0 ? [[32.4, 9.6, 11], [32.4, 9.6, -4.8], [24.9, 12, -4.8], [24.9, 12, 11]] : [[-17.4, 9.6, 11], [-17.4, 9.6, -4.8], [-24.9, 12, -4.8], [-24.9, 12, 11]], stone).poly(s > 0 ? [[24.9, 12, 11], [24.9, 12, -4.8], [17.4, 9.6, -4.8], [17.4, 9.6, 11]] : [[-24.9, 12, 11], [-24.9, 12, -4.8], [-32.4, 9.6, -4.8], [-32.4, 9.6, 11]], stone);
    }
    const top = 21.5;
    [[-2.5, 1], [-0.85, -1], [0.85, 1], [2.5, -1]].forEach(([x, lift]) => horse(m, x, top, 2.2, copper, lift));
    m.lathe([0, top + 0.6, -1.6], [[1, 0], [1.3, 0.8], [1.35, 1.6]], copper, { sides: 14 }).limb([0, top + 0.6, -1.6], [0, top + 3.4, -1.6], 0.75, 0.42, copper, 12).limb([0, top + 3.4, -1.6], [0, top + 4.7, -1.6], 0.52, 0.36, copper, 10).lathe([0, top + 5.15, -1.6], [[0, -0.45], [0.36, -0.2], [0.38, 0.15], [0, 0.5]], copper, { sides: 10 });
    for (const s of [-1, 1]) {
        // Wings
        m.poly([[s * 0.2, top + 4.4, -2], [s * 1.2, top + 6.4, -2.4], [s * 2.3, top + 6.9, -2.5], [s * 1.9, top + 5, -2.4], [s * 1, top + 3, -2.1]], copper);
        m.poly([[s * 1, top + 3, -2.1], [s * 1.9, top + 5, -2.4], [s * 2.3, top + 6.9, -2.5], [s * 1.2, top + 6.4, -2.4], [s * 0.2, top + 4.4, -2]], copper);
    }
    m.limb([0.4, top + 4.4, -1.5], [1.3, top + 4.7, -0.5], 0.2, 0.14, copper, 6).limb([1.3, top + 2.4, -0.4], [1.3, top + 7.6, -0.4], 0.12, 0.1, copper, 6);
    for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU, ring = (k) => [1.3 + Math.cos(k) * 0.72, top + 7.9 + Math.sin(k) * 0.72, -0.4];
        m.beam(ring(a), ring(b), 0.24, copper);
    }
    return m.beam([0.5, top + 9.4, -0.4], [1.3, top + 8.7, -0.4], 0.3, copper).beam([2.1, top + 9.4, -0.4], [1.3, top + 8.7, -0.4], 0.3, copper);
}

export default {
    name: 'germany',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 16, up: 24, soft: 0.06 },
    lamps: [
        ...[-12, -6.5, 0, 6.5, 12].map((x) => ({ at: [GATE.at[0] + x, 0.7, GATE.at[2] - 9.5], reach: 34, near: 8, power: 1.7, channel: 0, size: 1 })),
        ...[-12, -6.5, 0, 6.5, 12].map((x) => ({ at: [GATE.at[0] + x, 0.6, GATE.at[2] + 1], reach: 18, near: 6, power: 1.5, channel: 0, size: 0.6 })),
        ...[-25, 25].map((x) => ({ at: [GATE.at[0] + x, 0.7, GATE.at[2] - 15], reach: 24, near: 7, power: 1.5, channel: 0, size: 1 })),
        { at: [GATE.at[0] - 4, 15, GATE.at[2] - 22], reach: 50, near: 18, power: 0.7, channel: 0, size: 2 },
        { at: [GATE.at[0] + 2, 20.4, GATE.at[2] - 9], reach: 20, near: 7, power: 1.7, channel: 0, size: 1 },
        { at: [TANK.at[0] + 3, 5.5, TANK.at[2] + 9], reach: 26, near: 9, power: 2.2, channel: 0, size: 1.5 },
        { at: [TANK.at[0] - 6, 5, TANK.at[2] - 10], reach: 24, near: 11, power: 1.35, channel: 1, size: 2 },
        ...[[-11.5, 30], [11.5, 38], [-11.5, 52], [11.5, 60], [-11.5, 76]].map(([x, d]) => ({ at: [x, 4.4, d], reach: 17, near: 6, power: 1.3, channel: 2, size: 0.3, shadow: false })),
    ],
    rays: 5,
    colors: 116,
    sky: {
        gradient: [[0, '#9c8a62'], [0.08, '#6f7a68'], [0.2, '#45616a'], [0.38, '#2c4757'], [0.62, '#1a3044'], [1, '#0e1b2c']],
        bands: 24, brush: 0.1, lean: 0.06, lightFrom: [600, 330],
        clouds: [
            { kind: 'streak', seed: 8, from: -120, to: 330, gap: -0.2, wide: 330, high: 30, steps: 8, relief: 1.1, reach: 560, warm: 0.5, base: 0.4, thin: 0, tones: ['#0d1a2b', '#132337', '#1b3044', '#264052', '#36525e', '#4f6661', '#757659'] },
            { plane: 'clouds', kind: 'streak', seed: 21, from: 60, to: 316, gap: 0.12, wide: 210, high: 22, steps: 8, relief: 1.3, reach: 480, warm: 0.55, base: 0.36, thin: 0, tones: ['#122235', '#1a2f43', '#274253', '#3b5760', '#5c6c60', '#8a8258'] },
        ],
    },
    mood: {
        key: ['#ffc988', 1.5], zenith: ['#4d7a92', 0.6], side: ['#4a7084', 0.6], ground: ['#a8854e', 0.3], back: ['#e8b468', 0.45],
        lamps: [['#ffb556', 2.6], ['#cfe8f4', 1.9], ['#ffd090', 2.2]], windows: ['#ffd084', 1.1], rim: '#ffdfa0', line: '#08131f', steps: 30,
        haze: (d, y, x) => [clamp(1 - Math.exp(-Math.max(0, d - 26) / 230)) * 0.9, mix3(COLD, WARM, Math.round(clamp(1 - Math.hypot((x - GATE.at[0]) / 46, (y - 8) / 30)) * 6) / 6 * 0.7)],
    },
    build(world) {
        world.plane = 'gate';
        const random = rng(12);
        world.put(new Shape('street').poly([[-400, 0, -5], [400, 0, -5], [400, 0, -900], [-400, 0, -900]], STREET), { reach: 6 });
        world.put(gate(), { ...GATE, reach: 7, rim: 0.4, line: 0.25 });
        // Houses of the square and the park behind the gate
        for (const [x, d, name, yaw] of [[-42, 50, 'CAPARS05', 0], [-43, 74, 'CAPARS14', 0], [-42, 99, 'CAPARS05', 180], [42, 54, 'CAPARS13', 180], [43, 80, 'CAPARS05', 90], [43, 104, 'CAPARS14', 180], [-68, 60, 'CAPARS13', 0], [70, 66, 'CAPARS14', 180]]) {
            world.put(gameModel(name), { at: [x, 0, d], yaw, scale: 1.55, reach: 10, detail: 0.7, lift: -0.8, rim: 0.4, line: 0.2, lamps: 0.95 });
        }
        const leaves = ['#1d3a34', '#29503c', '#3d6a41', '#5d8a48', '#93a94f'].map((hex, i) => paint('leaf', 2 + i, { color: light(hex), thin: 0.45 })), bark = paint('wood', 2, { color: light('#3a3026') });
        const linden = (x, d, seed, more) => world.put(leafTree({ seed, leaf: leaves, bark, high: 9.5, wide: 7.6, heads: 24, crown: [0.36, 0.94], tuft: Math.max(0.2, d * 0.0066), dense: 1.4, ...more }), { at: [x, 0.1, d], yaw: seed * 47, reach: 2.6 });
        for (const [x, d] of [[-14, 62], [14.5, 70], [-14.5, 82], [15, 86]]) {
            linden(x, d, Math.round(d));
        }
        for (let i = 0; i < 16; i++) {
            const px = 330 + i * 36, d = 150 + random() * 30;
            linden(across(px, d), d, 100 + i, { heads: 10 });
        }
        world.plane = 'avenue';
        linden(-13.2, 40, 6);
        linden(14, 47, 9);
        const curb = new Shape('curb');
        for (const s of [-1, 1]) {
            curb.box([Math.min(s * 9.8, s * 40), 0, -90], [Math.max(s * 9.8, s * 40), 0.16, -5], paint('stone', 2.6, { pattern: (u, v, x, y, d) => ((d / 0.9) % 1 < 0.14 || ((x / 0.9) % 1 + 1) % 1 < 0.1 ? -0.7 : 0) }));
        }
        world.put(curb, { reach: 3, rim: 0.5, line: 0 });
        for (const [x, d] of [[-11.5, 30], [11.5, 38], [-11.5, 52], [11.5, 60], [-11.5, 76]]) {
            world.put(gameModel('LT_EUR02'), { at: [x, 0.16, d], yaw: 90, scale: 1.25, reach: 3, rim: 0.6, line: 0.4 });
        }
        // Hedgehogs of steel girders
        const beam = paint('gun', 3.6, { pattern: (u, v) => (v % 0.5 < 0.1 ? 1 : 0) }), hedgehog = new Shape('hedgehog');
        for (const [a, b] of [[[-0.9, 0, -0.5], [0.9, 1.5, 0.5]], [[0.8, 0, -0.7], [-0.8, 1.5, 0.6]], [[0, 0, 0.95], [0, 1.5, -0.85]]]) {
            hedgehog.beam(a, b, 0.2, beam);
        }
        for (const [px, d, yaw] of [[404, 33, 10], [452, 29, 60], [350, 27, 35], [512, 36, 80]]) {
            world.put(hedgehog, { at: [across(px, d), 0, d], yaw, scale: 1.15, reach: 2, rim: 0.9, line: 0.5 });
        }
        world.plane = 'tank';
        const tank = world.put(gameModel('TNKD'), { ...TANK, reach: 3, rim: 0.95, line: 0.5, fine: true, team: '#a8372f', detail: 1 });
        world.tank = { headlight: [0, 1].map((i) => world.project(tank.point('lamp', i))).sort((a, b) => b[0] - a[0])[0], exhausts: [0, 1].map((i) => world.project(tank.point('exhaust', i))) };
        for (const [px, d, yaw, clip] of [[958, 21.5, 214, 'Guard'], [1004, 23.5, 250, 'Ready']]) {
            world.put(person('GGI', { clip }), { at: [across(px, d), 0, d], yaw, scale: PERSON_SCALE, reach: 2, rim: 0.95, line: 0.5, team: '#5d6c5a' });
        }
        // A column with posters, as they stand at every corner of the city
        const pillar = new Shape('pillar'), posters = ['#8f4634', '#a3987a', '#35596a', '#94763c', '#5f3548'].map((hex) => light(hex));
        const wall = paint('sand', 4, { color: light('#8d8770') });
        pillar.lathe([0, 0, 0], [[0.86, 0], [0.86, 0.35], [0.76, 0.45], [0.76, 2.9]], wall, { sides: 28 }).lathe([0, 2.9, 0], [[0.95, 0], [1, 0.16], [0.86, 0.24], [0.62, 0.62], [0.2, 0.9], [0.1, 1.15], [0, 1.35]], paint('teal', 3.4, { color: light('#4d6f66') }), { sides: 28 });
        for (let i = 0; i < 9; i++) {
            const from = i * 0.72, own = posters[(i * 3) % 5], low = 0.55 + (i % 3) * 0.12;
            for (let k = 0; k < 4; k++) {
                const [p, q] = [from + k * 0.14, from + (k + 1) * 0.14], at = (r, y) => [Math.cos(r) * 0.775, y, Math.sin(r) * 0.775];
                pillar.poly([at(q, low), at(p, low), at(p, low + 1.9), at(q, low + 1.9)], paint('sand', 5, { color: own, pattern: (u, v) => (v > 1.25 && v < 1.5 ? 2 : v > 0.35 && v < 1 && Math.abs(k - 1.5) < 1 ? -1.6 : v % 0.12 < 0.05 && v < 0.3 ? -1 : 0) }), [[k, 0], [k + 1, 0], [k + 1, 1.9], [k, 1.9]]);
            }
        }
        world.put(pillar, { at: [across(196, 23), 0.16, 23], yaw: 20, scale: 1.1, reach: 2.5, rim: 0.9, line: 0.5 });
        const mast = new Shape('mast').limb([0, 0, 0], [0, 9.4, 0], 0.09, 0.06, paint('steel', 5), 8).lathe([0, 9.4, 0], [[0, -0.12], [0.16, 0], [0, 0.18]], paint('gold', 6), { sides: 8 }), pole = [across(1024, 26), 0, 26];
        world.put(mast, { at: pole, reach: 2, rim: 0.9, line: 0.4 });
        world.pole = world.project([pole[0], 9.2, 26]).map(Math.round);
        // On the town side a wall of sandbags
        for (let i = 0; i < 3; i++) {
            world.put(gameModel('GASAND_5'), { at: [across(1076 + i * 62, 22 - i * 0.6), 0, 22 - i * 0.6], yaw: 86 + i * 5, reach: 2, rim: 0.8, line: 0.4 });
        }
    },
    guides: ['gate', 'avenue'],
    points: ({ tank, pole }) => ({ pole, ...tank }),
    marker: {
        scale: 6.4,
        put(world) {
            world.put(gameModel('TNKD'), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.8, line: 0.7, reach: 3, team: '#a8372f' });
        },
    },
};
