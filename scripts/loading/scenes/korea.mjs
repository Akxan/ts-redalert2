// Black Eagles over the palace pond of Seoul: moon, blossoms and the coloured lights of the city.
import { Shape, gameModel, paint } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, fbm, labOfHex, lerp, light, mix3, noise2, rng, smooth } from '../lib/math.mjs';
import { tower, windows } from '../lib/town.mjs';
import { leafTree } from '../lib/trees.mjs';

const EYE = 6.5, HORIZON = 372, FOCUS = 820, MOON = [586, 152];
const across = (px, d) => ((px - 640) / FOCUS) * d;
const GLOW = labOfHex('#c0559f'), DUSK = labOfHex('#3a3a8c');
const WATER = paint('teal', 2, { mirror: { ripple: 0.03, long: 30, wide: 260, deep: '#0a1238', shine: 0.97, least: 0.5 } });
const HALL = { at: [across(806, 94), 0, 94], yaw: -24 };
/** Jets from near to far: middle in the picture, distance, course. */
const JETS = [{ px: 606, py: 168, d: 60, yaw: 28, pitch: 13, roll: 42 }, { px: 262, py: 196, d: 104, yaw: 30, pitch: 12, roll: 34 }, { px: 838, py: 92, d: 122, yaw: 26, pitch: 14, roll: 46 }];

/** The banquet hall in the pond: stone pillars, an open floor and a wide roof with rising corners. */
function hall() {
    const m = new Shape('hall'), A = 22, B = 17.5, EAVE = 13, HIGH = 9.6, GABLE = 13.4, SPLIT = 0.46;
    const stone = paint('stone', 4.4), red = paint('brick', 4), plank = paint('wood', 3.6), tiles = (wide) => paint('stone', 3.4, { color: light('#565a80'), pattern: (u, v) => 2.2 * Math.abs(Math.sin((u - 0.5) * wide * 2 * (Math.PI / 0.95))) - 1.5 - (v < 0.03 ? 1.2 : 0) });
    const ridge = paint('stone', 5.4), beam = paint('teal', 4.4, { pattern: (u) => (u % 1.6 < 0.3 ? 1.8 : 0) }), brackets = paint('teal', 4, { pattern: (u, v) => (u % 1.1 < 0.5 ? -1.6 : v > 0.55 ? 1.6 : 0) }), rafters = paint('brick', 3.4, { pattern: (u) => (u % 0.9 < 0.42 ? -1.4 : 0) });
    const lattice = paint('gold', 5.6, { light: (u, v) => (u % 1.35 < 0.22 || v % 1.1 < 0.2 || u % 4.86 < 0.5 ? null : [light(v < 1.2 ? '#ff9f4a' : '#ffd58a'), 0.92]) });
    m.box([-19.5, -2, -15.5], [19.5, 1.5, 15.5], paint('stone', 3.8, { pattern: (u, v) => (v % 0.9 < 0.16 || (u + (Math.floor(v / 0.9) % 2) * 0.9) % 1.8 < 0.16 ? -1 : 0) }));
    for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 6; j++) {
            const x = -17 + i * 4.857, z = -13.5 + j * 5.4;
            if (i % 7 && j % 5 && (i + j) % 2) {
                continue;
            }
            m.box([x - 0.5, 1.5, z - 0.5], [x + 0.5, 6.4, z + 0.5], stone);
            if (!(i % 7) || !(j % 5)) {
                m.limb([x, 7.2, z], [x, 11.8, z], 0.42, 0.38, red, 8);
            }
        }
    }
    m.box([-18.4, 6.4, -14.9], [18.4, 7.2, 14.9], plank, { front: beam, side: beam });
    for (const [a, b] of [[[-18.2, 14.7], [18.2, 14.7]], [[-18.2, -14.7], [18.2, -14.7]], [[-18.2, -14.7], [-18.2, 14.7]], [[18.2, -14.7], [18.2, 14.7]]]) {
        for (const y of [7.7, 8.4]) {
            m.beam([a[0], y, a[1]], [b[0], y, b[1]], 0.16, red);
        }
    }
    m.box([-14.6, 7.2, -11], [14.6, 11.8, 11], lattice, { top: plank });
    m.box([-17.6, 11.6, -14.1], [17.6, 12.5, 14.1], beam).box([-18.4, 12.5, -14.9], [18.4, 13.3, 14.9], brackets);
    const height = (v, corner) => EAVE + HIGH * (0.52 * v + 0.48 * v * v) + 1.9 * corner ** 4 * (1 - Math.min(1, v / SPLIT)) ** 1.5;
    const reach = (v, full, end) => (v < SPLIT ? lerp(full, end, v / SPLIT) : end);
    for (const s of [1, -1]) {
        // Long side: from the eave up to the ridge
        m.skin((u, v) => { const x = clamp((u - 0.5) * 2 * A, -reach(v, A, GABLE), reach(v, A, GABLE)); return [x, height(v, Math.abs(x) / A), s * B * (1 - v)]; }, 72, 14, tiles(A));
        // Short side: ends below the gable
        m.skin((u, v) => { const t = v * SPLIT, z = clamp((u - 0.5) * 2 * B, -B * (1 - t), B * (1 - t)); return [s * reach(t, A, GABLE), height(t, Math.abs(z) / B), z]; }, 56, 7, tiles(B));
        const gable = [height(SPLIT, 0), height(1, 0)], z = B * (1 - SPLIT), wall = paint('brick', 4.4, { pattern: (u, v) => (v % 1 < 0.2 ? 1.2 : 0) });
        m.poly(s > 0 ? [[GABLE - 0.6, gable[0], z], [GABLE - 0.6, gable[0], -z], [GABLE - 0.6, gable[1], 0]] : [[0.6 - GABLE, gable[0], -z], [0.6 - GABLE, gable[0], z], [0.6 - GABLE, gable[1], 0]], wall, [[0, 0], [8, 0], [4, 5]]);
        for (const k of [1, -1]) {
            for (let i = 0; i < 6; i++) {
                const at = (v) => [s * reach(v, A, GABLE), height(v, reach(v, A, GABLE) / A * (v < SPLIT ? 1 : 0)) + 0.3, k * B * (1 - v)];
                m.beam(at(i / 6 * SPLIT), at((i + 1) / 6 * SPLIT), 0.62, ridge, 0.7).beam(at(lerp(SPLIT, 1, i / 6)), at(lerp(SPLIT, 1, (i + 1) / 6)), 0.6, ridge, 0.7);
            }
        }
        m.box([s * GABLE - 0.7, height(1, 0), -0.8], [s * GABLE + 0.7, height(1, 0) + 1.9, 0.8], ridge);
    }
    m.box([-GABLE, height(1, 0) - 0.2, -0.5], [GABLE, height(1, 0) + 1.1, 0.5], ridge);
    // Rafters under the eaves
    m.poly([[-A, EAVE - 0.1, B], [-17, EAVE + 0.4, 14], [17, EAVE + 0.4, 14], [A, EAVE - 0.1, B]], rafters, [[0, 0], [5, 3], [39, 3], [44, 0]]).poly([[A, EAVE - 0.1, B], [17, EAVE + 0.4, 14], [17, EAVE + 0.4, -14], [A, EAVE - 0.1, -B]], rafters, [[0, 0], [4, 5], [32, 5], [36, 0]]).poly([[-A, EAVE - 0.1, -B], [-17, EAVE + 0.4, -14], [-17, EAVE + 0.4, 14], [-A, EAVE - 0.1, B]], rafters, [[0, 0], [4, 5], [32, 5], [36, 0]]);
    // Lanterns of red and blue silk
    const silk = [paint('red', 5.4, { glow: 0.85, color: light('#ff5a4a') }), paint('glass', 5, { glow: 0.8, color: light('#4a86ff') }), paint('gold', 5)];
    for (const [x, z] of [...Array.from({ length: 8 }, (_, i) => [-19 + i * 5.43, 16]), ...Array.from({ length: 5 }, (_, i) => [-20.4, -12 + i * 6])]) {
        m.lathe([x, 11.3, z], [[0.16, 0], [0.47, 0.25], [0.5, 0.6]], silk[1], { sides: 10 }).lathe([x, 11.9, z], [[0.5, 0], [0.47, 0.35], [0.16, 0.6]], silk[0], { sides: 10 }).beam([x, 12.4, z], [x, 13.4, z], 0.1, silk[2]);
    }
    return m;
}

/** The hill in the middle of the city and the tower on it. */
function hill(high, wide) {
    const forest = paint('conifer', 3, { pattern: (u, v, x, y) => Math.round(fbm(x / 26, y / 15, 2, 3) * 3) * 0.8 });
    return new Shape('hill').skin((u, v) => {
        const a = u * TAU, r = v * wide, c = Math.cos(a), s = Math.sin(a);
        return [c * r * 1.7, high * Math.exp(-((v * 1.75) ** 2)) * (1 + 0.16 * noise2(c * r / 90 + 3, s * r / 90, 4)) + 5 * noise2(c * r / 14, s * r / 14, 6) * (1 - v), s * r];
    }, 90, 40, forest);
}
function television() {
    const m = new Shape('television'), shaft = paint('stone', 5, { glow: 0.8, color: light('#3fc8ff') }), deck = paint('stone', 4.6), glass = paint('gold', 6, { glow: 0.95, color: light('#ffe2a8') }), white = paint('white', 5, { glow: 0.55 }), red = paint('red', 5, { glow: 0.7 });
    m.lathe([0, 0, 0], [[9, 0], [5.4, 20], [4.6, 100]], shaft, { sides: 14 });
    m.lathe([0, 96, 0], [[4.6, 0], [10.5, 9], [11.5, 11]], deck).lathe([0, 107, 0], [[11.6, 0], [11.6, 4]], glass).lathe([0, 111, 0], [[12.6, 0], [12.6, 2], [9, 3.4]], deck).lathe([0, 114, 0], [[9, 0], [9, 4]], glass).lathe([0, 118, 0], [[10, 0], [9.4, 2], [4, 4], [3, 9]], deck);
    for (let i = 0; i < 8; i++) {
        m.limb([0, 126 + i * 13, 0], [0, 139 + i * 13, 0], 2.7 - i * 0.28, 2.5 - i * 0.28, i % 2 ? white : red, 6);
    }
    return m.lathe([0, 230, 0], [[0, 0], [2.4, 1.2], [0, 2.6]], paint('red', 6, { glow: 1, color: light('#ff4a4a') }));
}

export default {
    name: 'korea',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: -8, up: 17, soft: 0.05 },
    lamps: [
        { at: [HALL.at[0] - 2, 10, HALL.at[2] - 21], reach: 42, near: 13, power: 1.5, channel: 0, shadow: false },
        { at: [HALL.at[0], 5, HALL.at[2]], reach: 26, near: 9, power: 1.2, channel: 0, shadow: false },
        { at: [across(560, 46), 31, 46], reach: 34, near: 20, power: 1.5, channel: 1, size: 3 },
        { at: [across(120, 24), 1.4, 20], reach: 16, near: 7, power: 1.6, channel: 0, size: 0.5 },
        { at: [across(1190, 30), 1.4, 26], reach: 16, near: 7, power: 1.4, channel: 0, size: 0.5 },
    ],
    rays: 5,
    colors: 118,
    sky: {
        gradient: [[0, '#ff9cb8'], [0.05, '#e86fae'], [0.13, '#ad52ac'], [0.24, '#6d439f'], [0.38, '#3f3a8c'], [0.56, '#232c72'], [0.76, '#141d55'], [1, '#0a1038']],
        bands: 26, brush: 0.07, lean: 0.05,
        stars: { share: 0.0024, to: 300, tones: ['#6f86d8', '#a9c4ff', '#ffffff', '#ffd9ec'] },
        sun: { x: MOON[0], y: MOON[1], r: 92, flat: 1, color: '#fffaea', shade: '#ffe6d2', spots: '#e4c3c0', glow: [[420, '#5b5cc0', 0.42], [230, '#8f86dc', 0.5], [132, '#d9c4f0', 0.55]] },
        clouds: [
            { kind: 'veil', seed: 4, from: 0, to: 210, gap: 0.14, wide: 260, high: 12, slant: 0.06, tones: ['#2b3680', '#4b4c9c', '#8a78bc', '#c9aede'], solid: 0.6, reach: 560 },
            { plane: 'streaks', kind: 'streak', seed: 12, from: 150, to: 372, gap: 0.2, wide: 210, high: 8, tones: ['#33307c', '#5a3f94', '#93509f', '#d468a6', '#ff9cb4'], warm: 0.1, base: 0.36, reach: 500 },
        ],
    },
    mood: {
        key: ['#cfe0ff', 1.9], zenith: ['#4a5cc0', 0.62], side: ['#6a55b8', 0.6], ground: ['#e0559a', 0.62], back: ['#ff7fb4', 0.5],
        lamps: [['#ffa24e', 2.6], ['#dfe8ff', 1.7]], windows: ['#ffcf8a', 1.1], rim: '#dfe9ff', line: '#070a22', steps: 30,
        haze: (d, y) => [clamp(1 - Math.exp(-Math.max(0, d - 130) / 1500)) * 0.86, mix3(GLOW, DUSK, Math.round(smooth(0, 300, y) * 8) / 8)],
    },
    build(world) {
        world.plane = 'city';
        const random = rng(21);
        world.put(hill(262, 400), { at: [across(402, 1560), -4, 1560], reach: 40, rim: 0.4, haze: 0.42 });
        world.put(television(), { at: [across(396, 1560), 250, 1560], scale: 1.12, reach: 20, rim: 0.6, haze: 0.1 });
        const colors = [['#ffd58a', '#ffe6b4', '#ff8fc4'], ['#9fe4ff', '#d8f4ff', '#ffd58a'], ['#ffc6e6', '#ff86c0', '#ffe6b4']], neon = ['#ff4fa8', '#3fe0ff', '#ffc24a', '#8f6bff', '#ff6a5a'];
        for (let row = 0; row < 4; row++) {
            const d = [1900, 1300, 900, 560][row], px = d / FOCUS;
            for (let x = -30; x < 1310; x += [26, 34, 44, 62][row] * (0.7 + random() * 0.7)) {
                const tall = [150, 118, 92, 44][row] * (0.45 + random() ** 1.6) * (1 - 0.35 * smooth(250, 400, x) * smooth(560, 410, x)), inside = row < 2 && x > 215 && x < 590, wide = [18, 22, 30, 44][row] * px * (0.6 + random() * 0.6), seed = Math.floor(random() * 1e4), y = tall;
                if (inside) {
                    continue;
                }
                const wall = paint('soot', 2 + random() * 1.4, { light: windows({ cell: [px * (2 + Math.floor(random() * 2)), px * (2.4 + random())], share: 0.3 + random() * 0.25, colors: colors[Math.floor(random() * 3)], seed, glow: 0.9 - row * 0.05 }) }), sign = neon[Math.floor(random() * neon.length)];
                const body = tower(wide, wide, tall, wall, { steps: 1 + Math.floor(random() * 2.2), seed, crown: random() < 0.5 ? paint('gold', 6, { glow: 0.95, color: light(sign) }) : undefined });
                if (random() < 0.5) {
                    const h = tall * (0.3 + random() * 0.3), sx = wide * (random() - 0.5) * 0.7;
                    body.box([sx - px * 1.6, y * 0.35, wide / 2], [sx + px * 1.6, y * 0.35 + h, wide / 2 + px], paint('gold', 6, { glow: 1, color: light(neon[Math.floor(random() * neon.length)]) }));
                }
                world.put(body, { at: [across(x, d), 0, d + random() * 90], yaw: random() * 40 - 20, reach: 30, rim: 0.35, line: 0.2 });
            }
        }
        // Tall glass needle further east
        const needle = new Shape('needle').lathe([0, 0, 0], [[36, 0], [31, 150], [20, 330], [9, 420], [6, 440]], paint('glass', 3, { light: (u, v, x) => (Math.abs((v % 30) - 15) < 11 ? [light('#8fd8ff'), 0.32 + 0.4 * (v / 440)] : null) }), { sides: 10, soft: false });
        world.put(needle, { at: [across(1052, 2300), 0, 2300], reach: 30, haze: 0.36 });

        world.put(new Shape('pond').poly([[-400, 0, -20], [400, 0, -20], [400, 0, -190], [-400, 0, -190]], WATER), { reach: 20 });
        world.put(new Shape('near pond').poly([[-60, 0, -2], [60, 0, -2], [120, 0, -20], [-120, 0, -20]], WATER), { reach: 20 });
        // Far bank with its wall and trees
        const bank = paint('stone', 3, { pattern: (u, v) => (v % 1.1 < 0.2 || u % 2.4 < 0.2 ? -0.8 : 0) }), tiles = paint('soot', 2.6);
        world.put(new Shape('bank').box([-260, -1, -230], [260, 1.7, -190], bank, { top: paint('field', 2) }).box([-260, 1.7, -214], [260, 5.6, -213], paint('sand', 3.2)).box([-260, 5.6, -215.4], [260, 6.6, -211.6], tiles, { taper: 0.9 }), { reach: 5 });
        for (let i = 0; i < 46; i++) {
            const d = 194 + random() * 14, px = -20 + (i / 46) * 1330 + random() * 20, name = ['CHERRY_1', 'PINE_1', 'CHERRY_3', 'PINE_3', 'WILLOW_1', 'CHERRY_2'][Math.floor(random() * 6)];
            world.put(gameModel(name), { at: [across(px, d), 1.6, d], yaw: random() * 360, scale: 1.1 + random() * 0.7, reach: 5, detail: 0.6, rim: 0.5 });
        }
        for (let i = 0; i < 26; i++) {
            const px = 10 + i * 51 + random() * 10;
            world.put(new Shape('lamp').beam([0, 0, 0], [0, 2.6, 0], 0.2, paint('ink', 3)).lathe([0, 2.6, 0], [[0.4, 0], [0.7, 0.5], [0.4, 1]], paint('gold', 6, { glow: 1, color: light('#ffd08a') })), { at: [across(px, 191), 1.7, 191], reach: 2 });
        }
        world.put(hall(), { ...HALL, reach: 9, rim: 0.85, line: 0.4 });
        // Bridge of stone from the hall to the bank
        const bridge = new Shape('bridge'), slab = paint('stone', 4.6);
        for (let i = 0; i < 5; i++) {
            bridge.box([i * 5.2, 1, -1.7], [i * 5.2 + 5.2, 1.7, 1.7], slab).box([i * 5.2 + 4.6, -1, -1.5], [i * 5.2 + 5.8, 1, 1.5], slab);
            for (const z of [-1.6, 1.6]) {
                bridge.box([i * 5.2 - 0.16, 1.7, z - 0.16], [i * 5.2 + 0.16, 3, z + 0.16], slab).beam([i * 5.2, 2.6, z], [i * 5.2 + 5.2, 2.6, z], 0.2, slab);
            }
        }
        world.put(bridge, { at: [HALL.at[0] + 17.6, 0, HALL.at[2] - 7], yaw: -24, reach: 4, rim: 0.8, line: 0.3 });

        world.plane = 'trees';
        const petals = ['#a8508e', '#c869a4', '#e88abb', '#ffaed0', '#ffd6e6'].map((hex, i) => paint('blossom', 3 + i, { color: light(hex), thin: 0.55 })), bark = paint('wood', 2.4, { color: light('#4a2f3e') });
        const blossom = (px, d, more, scale = 1) => world.put(leafTree({ leaf: petals, bark, tuft: d * 0.0068, dense: 1.5, ...more }), { at: [across(px, d), 0.3, d], scale, reach: 2.6, rim: 0, line: 0 });
        const grass = paint('field', 2.4, { color: light('#2c4a4c'), pattern: (u, v, x, y, d) => Math.round(noise2(x * 5, d * 2.4, 3) * 3) * 0.6 }), fallen = petals.slice(2), random2 = rng(6);
        const height = (x, z) => 1.1 * (x < 0 ? smooth(-7.4, -10.5, x + noise2(z / 4, 1, 2) * 1.4) : smooth(12.4, 16.4, x + noise2(z / 4, 5, 2) * 1.5 + (z + 26) * 0.32)) - 0.5;
        const shore = new Shape('shore').ground(-24, -7.2, -30, -8, 60, 60, height, grass).ground(9.6, 34, -40, -8, 60, 60, height, grass);
        for (let i = 0; i < 1500; i++) {
            const x = random2() < 0.5 ? lerp(-22, -8, random2()) : lerp(11, 32, random2()), z = -lerp(10, 34, random2()), y = height(x, z), k = 0.05 + random2() * 0.06;
            if (y > 0.25 || random2() < 0.12) {
                const h = Math.max(0, y) + 0.03;
                shore.poly([[x - k * 1.6, h, z], [x, h, z + k], [x + k * 1.6, h, z], [x, h, z - k]], fallen[Math.floor(random2() * 3)]);
            }
        }
        world.put(shore, { reach: 2, rim: 0 });
        blossom(84, 21, { seed: 3, high: 8.6, wide: 8.8, heads: 26, lean: 1.2 });
        blossom(268, 33, { seed: 8, high: 7.4, wide: 7.4, heads: 22, lean: -0.6 });
        blossom(1216, 26, { seed: 5, high: 9.6, wide: 9.2, heads: 26, lean: -1.4 });
        for (const [px, d] of [[338, 25], [1120, 30]]) {
            const rock = paint('stone', 4.2), m = new Shape('stone lamp').lathe([0, 0, 0], [[0.36, 0], [0.36, 0.14], [0.2, 0.2], [0.13, 0.32], [0.12, 0.8], [0.3, 0.92]], rock, { sides: 8, soft: false }).lathe([0, 0.92, 0], [[0.2, 0], [0.2, 0.36]], paint('gold', 6, { glow: 1, color: light('#ffc070') }), { sides: 8, soft: false }).lathe([0, 1.28, 0], [[0.46, 0], [0.4, 0.1], [0.12, 0.3], [0.08, 0.42], [0, 0.56]], rock, { sides: 8, soft: false });
            for (let k = 0; k < 8; k++) {
                m.beam([Math.cos(k * TAU / 8) * 0.22, 0.92, Math.sin(k * TAU / 8) * 0.22], [Math.cos(k * TAU / 8) * 0.22, 1.3, Math.sin(k * TAU / 8) * 0.22], 0.08, rock);
            }
            world.put(m, { at: [across(px, d), 0.5, d], scale: 1.25, reach: 2, rim: 0.8, line: 0.5 });
        }

        world.jets = [];
        [...JETS].reverse().forEach(({ px, py, d, ...course }, i) => {
            world.plane = i === 2 ? 'hero' : 'wingmen';
            const jet = world.put(gameModel('BEAG', { without: ['gear'] }), { at: world.placeAt(px, py, d), ...course, scale: 3, reach: 6, rim: 0.95, line: 0.35, fine: i === 2, haze: i === 2 ? 0 : 0.1, detail: 1 });
            const spot = (...at) => world.project(jet.placed(at)).map((v) => Math.round(v * 10) / 10);
            world.jets.push({ fires: [spot(-2.6, 0.7, 0.2), spot(-2.6, 0.7, -0.2)], back: spot(-5.6, 0.7, 0), tips: [spot(-1.6, 0.8, 2.6), spot(-1.6, 0.8, -2.6)], size: Math.round((820 / d) * 10) / 10 });
        });
    },
    guides: ['city'],
    points: (world) => ({ jets: world.jets, mast: world.project([across(396, 1560), 250 + 231 * 1.12, 1560]).map(Math.round) }),
    marker: {
        scale: 6,
        put(world) {
            world.put(gameModel('BEAG', { without: ['gear'] }), { at: [0, 0.4, MARKER_FAR], yaw: 4, roll: 22, rim: 0.8, line: 0.6, reach: 3 });
        },
    },
};
