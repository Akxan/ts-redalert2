// A desolator between burning oil wells, the spiral minaret in the smoke.
import { Shape, gameModel, paint, person, PERSON_SCALE } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, fbm, hash, labOfHex, light, mix3, noise2, rng, smooth } from '../lib/math.mjs';
import { windows } from '../lib/town.mjs';

const EYE = 1.12, HORIZON = 330, FOCUS = 820;
const across = (px, d) => ((px - 640) / FOCUS) * d;
const MAN = [across(606, 8.7), 0, 8.7];
/** Column of the picture, distance: the first two stand near. */
const WELLS = [[392, 62], [1030, 84], [196, 180], [716, 260], [1190, 210]], HIGH = 1.7;
const SMOKE = labOfHex('#3a2226'), GLOW = labOfHex('#d8763a');
const oil = (x, d) => smooth(-0.1, 0.02, fbm(x / 4.2 + 3, d / 7.5, 14, 3) - 1) * (Math.hypot((x - MAN[0]) / 2.4, (d - MAN[2]) / 3) > 1 ? 1 : 0);
const crack = (x, d) => { const a = noise2(x * 1.1 + 7, d * 0.8, 5), b = noise2(x * 1.1 + 40, d * 0.8 + 9, 6); return Math.abs(a - b) < 0.035; };
const DESERT = paint('sand', 3.6, {
    color: light('#b0825a'), mirror: { ripple: 0.018, long: 16, wide: 90, shine: 0.96, least: 0.42 }, wet: oil,
    pattern: (u, v, x, y, d) => (oil(x, d) > 0.4 ? -4 : d < 42 && crack(x, d) ? -1.3 : Math.round((fbm(x / 2.6, d / 3.4, 8, 3) - 1) * 3) * 0.4),
});

/** The minaret of Samarra: a ramp that winds five times around the tower. */
function minaret() {
    const m = new Shape('minaret'), turns = 5, high = 46, brick = paint('sand', 4.6, { color: light('#c49a68'), pattern: (u, v) => Math.round(noise2(u * 90, v * 60, 3) * 2) * 0.3 + ((v * turns + u) % 1 > 0.86 ? 1.9 : (v * turns + u) % 1 < 0.16 ? -1.9 : (v * 60) % 1 < 0.2 ? -0.4 : 0) }), radius = (coil) => 16.5 - coil * 2.55;
    m.box([-17.5, 0, -17.5], [17.5, 3, 17.5], brick);
    m.skin((u, v) => {
        const a = u * TAU, rise = v * turns + u, coil = Math.floor(rise), part = rise - coil, r = Math.max(2.8, radius(coil - 0.35) - part * 0.35 - (part > 0.94 ? (part - 0.94) / 0.06 * 2.2 : 0));
        return [Math.cos(a) * r, 3 + v * high, -Math.sin(a) * r];
    }, 72, 170, brick);
    return m.lathe([0, 49, 0], [[3, 0], [3, 5.4], [3.3, 5.6], [3.3, 6.4], [0, 6.6]], paint('sand', 4.6, { color: light('#c49a68'), pattern: (u) => ((u % 2.3) < 0.9 ? -2 : 0) }), { sides: 20 });
}

/** Low houses, a dome and two thin towers. */
function town(random) {
    const m = new Shape('town'), wall = paint('sand', 4, { color: light('#8f6a4a'), light: windows({ cell: [3.4, 3.6], share: 0.12, seed: 9, colors: ['#ffc86a', '#ffb050'] }) }), blue = paint('teal', 4.4, { color: light('#3f8a86') }), pale = paint('sand', 5, { color: light('#c8a070') });
    for (let i = 0; i < 46; i++) {
        const x = -150 + i * 6.8, w = 7 + random() * 8, h = 5 + random() * 9;
        m.box([x, 0, -10 - random() * 24], [x + w, h, random() * 6], wall).box([x + 1, h, -8], [x + 4, h + 2 + random() * 2, -3], wall);
    }
    m.box([-13, 0, -26], [13, 15, 0], pale).lathe([0, 15, -13], [[8.6, 0], [8.6, 3], [9.4, 5], [9.2, 8], [7.4, 12], [4, 15.4], [1, 17.6], [0, 19]], blue, { sides: 24 });
    for (const x of [-19, 19]) {
        m.lathe([x, 0, -4], [[1.9, 0], [1.7, 30], [2.7, 30.6], [2.7, 32], [1.4, 32.2], [1.4, 38], [2, 38.4], [0.9, 41], [0, 44]], pale, { sides: 12 });
    }
    return m;
}

function drum(paintOf) {
    return new Shape('drum').lathe([0, 0, 0], [[0.29, 0], [0.31, 0.03], [0.29, 0.06], [0.29, 0.29], [0.31, 0.31], [0.29, 0.33], [0.29, 0.58], [0.31, 0.6], [0.29, 0.62], [0.29, 0.86], [0.31, 0.89], [0.28, 0.9], [0.27, 0.87], [0, 0.87]], paintOf, { sides: 24 });
}

export default {
    name: 'iraq',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 12, up: 9, soft: 0.06 },
    lamps: [
        ...WELLS.map(([px, d]) => ({ at: [across(px, d), 17, d - 2], reach: 60 + d * 0.5, near: 15 + d * 0.06, power: 1.7, channel: 0, size: 5 })),
        { at: [across(560, 24), 5, 24], reach: 26, near: 10, power: 1.2, channel: 0, size: 3 },
        { at: [MAN[0] + 2.6, 2.7, MAN[2] + 2.4], reach: 9, near: 3.2, power: 1.9, channel: 0, size: 0.6, shadow: false },
        // Radiation: from the ground up
        { at: [MAN[0] + 0.5, 0.5, MAN[2] - 0.9], reach: 11, near: 2.1, power: 0.7, channel: 1, size: 0.3, shadow: false },
        { at: [MAN[0] - 0.9, 0.35, MAN[2] + 0.7], reach: 9, near: 1.7, power: 0.5, channel: 1, size: 0.3, shadow: false },
        { at: [MAN[0] + 0.4, 0.5, MAN[2] - 0.8], reach: 20, near: 3.4, power: 2.6, channel: 2, size: 0.4, shadow: false },
    ],
    rays: 5,
    colors: 116,
    lights: { pulse: [0, 0, 1, 0] },
    sky: {
        gradient: [[0, '#ffbe62'], [0.05, '#f39a45'], [0.14, '#cf6c34'], [0.27, '#95442e'], [0.45, '#5b2b2d'], [0.7, '#301c28'], [1, '#170f1a']],
        bands: 26, brush: 0.14, lean: 0.1, lightFrom: [700, 320],
        sun: { x: 742, y: 214, r: 30, flat: 1, color: '#ffd27a', shade: '#ff9d4a', glow: [[300, '#d9743a', 0.5], [130, '#f29a4c', 0.5], [60, '#ffbe6a', 0.55]] },
        clouds: [
            { kind: 'streak', seed: 12, from: -80, to: 316, gap: -0.02, wide: 260, high: 34, steps: 8, relief: 1.2, reach: 430, warm: 0.7, base: 0.36, thin: 0.02, tones: ['#130c16', '#20131c', '#371c20', '#5a2a24', '#8a4227', '#c26a31', '#f0a04c'] },
            { plane: 'clouds', kind: 'streak', seed: 33, from: -20, to: 250, gap: 0.16, wide: 210, high: 26, steps: 8, relief: 1.4, reach: 400, warm: 0.6, base: 0.3, tones: ['#0f0a13', '#1a1018', '#2c181e', '#4a2422', '#743825', '#aa5a2e', '#dd8a42'] },
        ],
    },
    mood: {
        key: ['#ffb060', 1.15], zenith: ['#6a3a3c', 0.62], side: ['#7a4238', 0.6], ground: ['#a8602c', 0.34], back: ['#ff9c4a', 0.62],
        lamps: [['#ff9038', 2.6], ['#8cff3a', 0.75], ['#a4ff48', 3]], windows: ['#ffc060', 1], rim: '#ffc684', line: '#120a10', steps: 30,
        haze: (d, y, x) => [clamp((1 - Math.exp(-Math.max(0, d - 16) / 210)) * (0.6 + 0.4 * Math.exp(-y / 40))) * 0.9, mix3(SMOKE, GLOW, Math.round(clamp(0.75 - Math.abs(x / Math.max(60, d) - 0.1) * 0.9 - y / 90) * 8) / 8)],
    },
    build(world) {
        const random = rng(8);
        world.plane = 'far';
        world.put(new Shape('desert').poly([[-700, 0, -34], [700, 0, -34], [700, 0, -1300], [-700, 0, -1300]], DESERT), { reach: 8 });
        world.put(town(random), { at: [across(560, 330), 0, 330], yaw: 4, reach: 12 });
        world.put(minaret(), { at: [across(858, 205), 0, 205], yaw: 40, reach: 10, rim: 0.5 });
        const fires = [];
        WELLS.forEach(([px, d], i) => {
            world.plane = i > 1 ? 'far' : 'wells';
            const well = world.put(gameModel('CAOILD'), { at: [across(px, d), 0, d], yaw: i > 1 ? 40 + i * 50 : 30 + i * 70, scale: HIGH, reach: 5, ...(i > 1 ? {} : { rim: 0.8, line: 0.3, gain: 0.5 }) }), [x, , z] = well.point('oil');
            fires[i] = [...world.project([x, 2.4, z]), (10 * HIGH * FOCUS) / d].map(Math.round);
        });
        world.fires = fires;
        world.plane = 'ground';
        world.put(new Shape('desert').poly([[-60, 0, -3], [60, 0, -3], [60, 0, -36], [-60, 0, -36]], DESERT), { reach: 3 });
        for (const [px, d, k, scale] of [[1112, 37, 2, 1.25], [1172, 44, 4, 1.35], [262, 46, 3, 1.3], [84, 33, 1, 1.25], [1246, 32, 5, 1.2]]) {
            world.put(gameModel(`PALM_${k}`), { at: [across(px, d), 0, d], yaw: px, scale, reach: 3, rim: 0.7, line: 0.2, gain: 0.6 });
        }
        world.put(gameModel('V3'), { at: [across(962, 31), 0, 31], yaw: 208, reach: 3, rim: 0.9, line: 0.5, team: '#8a3a2a', gain: 0.8 });
        // A pipeline leads to the first well
        const pipe = new Shape('pipe'), steel = paint('gun', 3.4, { pattern: (u, v) => (v % 4 < 0.16 ? 1.4 : 0) }), foot = paint('stone', 3), from = [across(-90, 13.5), 0.95, -13.5], to = [across(352, 60), 1.3, -60];
        pipe.limb(from, to, 0.42, 0.42, steel, 14);
        for (let i = 0; i < 9; i++) {
            const t = 0.03 + i * 0.12, p = from.map((v, k) => v + (to[k] - v) * t);
            pipe.box([p[0] - 0.5, 0, p[2] - 0.25], [p[0] + 0.5, p[1] - 0.2, p[2] + 0.25], foot).lathe([p[0], p[1], p[2]], [[0.42, -0.1], [0.56, -0.1], [0.56, 0.1], [0.42, 0.1]], steel, { sides: 14, axis: to.map((v, k) => v - from[k]) });
        }
        world.put(pipe, { reach: 2, rim: 0.85, line: 0.4 });
        // Drums, one with the sign that everybody understands
        const rust = (hex, seed) => paint('sand', 4, { color: light(hex), pattern: (u, v) => (noise2(u * 5 + seed, v * 6, 4) > 0.66 ? -1.6 : Math.round(noise2(u * 9, v * 9 + seed, 5) * 2) * 0.35) });
        const sign = paint('gold', 5, { color: light('#d8a02c'), pattern: (u, v) => { const x = u - 0.29 * 1.62, y = v - 0.45, r = Math.hypot(x, y), a = ((Math.atan2(y, x) / TAU) * 3 + 0.25 + 3) % 1; return r < 0.045 || (r > 0.07 && r < 0.2 && a < 0.5) ? -6 : r < 0.24 ? 0.6 : noise2(u * 5, v * 6, 4) > 0.7 ? -1.6 : -0.6; } });
        for (const [px, d, own, more] of [[404, 11.4, rust('#7a3c28', 1), {}], [452, 12.4, sign, {}], [366, 13, rust('#38505a', 7), {}], [806, 11.6, rust('#6a4a2c', 4), { pitch: 90, yaw: 24, up: 0.3 }], [856, 13, sign, {}]]) {
            const { up = 0, ...turn } = more;
            world.put(drum(own), { at: [across(px, d), up, d], scale: 1.12, reach: 1.4, rim: 0.95, line: 0.5, ...turn });
        }
        const stone = paint('stone', 3.2, { color: light('#7d5f48') });
        for (let i = 0; i < 40; i++) {
            const d = 5.5 + random() ** 1.4 * 22, r = 0.05 + random() ** 3 * 0.2, x = (random() - 0.5) * d * 1.7;
            if (Math.hypot(x - MAN[0], d - MAN[2]) > 1.2) {
                world.put(new Shape('stone').lathe([0, 0, 0], [[r * 0.8, -0.02], [r, r * 0.35], [r * 0.55, r * 0.85], [0, r]], stone, { sides: 11 }), { at: [x, 0, d], yaw: random() * 360, reach: 0.8, rim: 0.8 });
            }
        }
        world.plane = 'man';
        const man = world.put(person('DESO', { clip: 'Deployed' }), { at: MAN, yaw: 300, scale: PERSON_SCALE, reach: 1.6, rim: 1, line: 0.5, fine: true, team: '#a83226' });
        world.feet = world.project(MAN).map(Math.round);
        world.gun = world.project(man.placed([0.5, 0.3, 0])).map(Math.round);
    },
    guides: ['far', 'ground'],
    points: ({ fires, feet, gun }) => ({ fires, feet, gun }),
    marker: {
        scale: 6,
        put(world) {
            world.put(gameModel('V3'), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.8, line: 0.7, reach: 3, team: '#8a3a2a' });
        },
    },
};
