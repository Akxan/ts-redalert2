// Paratroopers over the harbour of New York, early in the morning.
import { PERSON_SCALE, Shape, gameModel, paint, person } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, labOfHex, lerp, light, mix3, rng, smooth } from '../lib/math.mjs';

const EYE = 27, HORIZON = 352, FOCUS = 820, SUN = [1030, 314];
const COLD = labOfHex('#6a9ead'), WARM = labOfHex('#ffd49a');
const WATER = paint('teal', 3, { mirror: { ripple: 0.05, long: 34, wide: 900, deep: '#0f3a4e', shine: 0.95 } });
/** Place on the ground that is seen in column `px`. */
const across = (px, d) => ((px - 640) / FOCUS) * d;

/** Houses of a skyline far away, three rows of the game's towers. */
function skyline(world, { from, to, near, far, tall, seed, step = 13 }) {
    const random = rng(seed), towers = ['CANEWY06', 'CANEWY07', 'CANEWY08', 'CANEWY16', 'CANEWY10', 'CANEWY15', 'CANEWY13'].map((n) => gameModel(n)), high = [34, 32, 26, 33, 26, 26, 30];
    for (let row = 0; row < 3; row++) {
        const d = lerp(far, near, row / 2);
        for (let px = from; px < to; px += step * (0.75 + random() * 0.6)) {
            const k = Math.floor(random() * towers.length), height = tall(px, random) * (1 - row * 0.2);
            world.put(towers[k], { at: [across(px, d), 0, d + random() * 120], yaw: Math.floor(random() * 4) * 90 + 24, scale: height / high[k], reach: 40, detail: 0.4, lamps: 0.75 });
        }
    }
}

/** Two stone towers and the road, and apart from them the cables. */
function bridge() {
    const m = new Shape('bridge'), ropes = new Shape('cables'), stone = paint('brick', 4), rope = paint('gun', 3), road = paint('asphalt', 3);
    m.box([-420, 38, -8], [420, 43, 8], road);
    for (const x of [-240, 240]) {
        m.box([x - 9, 0, -14], [x + 9, 84, 14], stone).box([x - 11, 84, -16], [x + 11, 89, 16], stone);
    }
    const high = (x) => 45 + 39 * (Math.abs(x) < 240 ? (x / 240) ** 2 : clamp(1 - (Math.abs(x) - 240) / 180) ** 1.6);
    for (let x = -420; x < 420; x += 20) {
        ropes.beam([x, high(x), 0], [x + 20, high(x + 20), 0], 3, rope).beam([x, 42, 0], [x, high(x), 0], 1.1, rope);
    }
    return [m, ropes];
}

/** An open canopy and apart from it its lines, the harness at the origin. `thick` = metres of a line. */
function canopy(thick, gores, tones, middle) {
    const silk = new Shape('canopy'), lines = new Shape('lines'), R = 2.95, H = 2.15, cord = paint('cream', 5), hold = 0.62;
    const at = (a, t) => {
        // Between two seams the cloth bulges out and its lower border rises.
        const bulge = Math.abs(Math.sin((a * gores) / 2)) ** 0.8, r = R * Math.sin(0.06 + t * 1.86) * (1 + 0.075 * (bulge - 0.4) * smooth(0, 0.5, t));
        return [Math.cos(a) * r, middle + H * Math.cos(0.06 + t * 1.86) + 0.2 * bulge * smooth(0.8, 1, t), Math.sin(a) * r];
    };
    const cloth = tones.map((tone) => paint(...tone, { thin: 0.62, pattern: (u, v) => (u < 0.045 || u > 0.955 ? -1.5 : v > 0.965 ? -1 : v % 0.25 < 0.012 ? -0.6 : 0) }));
    for (let g = 0; g < gores; g++) {
        silk.skin((u, t) => at(((g + u) / gores) * TAU, t), 5, 16, cloth[g % cloth.length]);
        const a = (g / gores) * TAU;
        lines.beam([Math.cos(a) > 0 ? 0.13 : -0.13, hold, Math.sin(a) > 0 ? 0.1 : -0.1], at(a, 1), thick, cord);
    }
    for (const x of [-0.13, 0.13]) {
        for (const z of [-0.1, 0.1]) {
            lines.beam([x * 1.5, 0, z * 0.6], [x, hold, z], thick * 1.6, paint('olive', 4));
        }
    }
    return [silk, lines];
}

/** The Statue of Liberty on its star of walls, 93 metres high. */
function liberty() {
    const m = new Shape('liberty'), BASE = 47, copper = paint('teal', 5, { color: light('#8cc0ae') }), shade = paint('teal', 2, { color: light('#3d6c66') }), plate = paint('teal', 5, { color: light('#a3d2bf'), pattern: (u, v) => (v < 0.45 || v > 7.2 ? -2 : 0) }), gold = paint('gold', 6, { glow: 0.55 });
    const joints = (high) => (u, v) => (v % high < 0.35 ? -0.7 : (u + (Math.floor(v / high) % 2) * 2.4) % 4.8 < 0.35 ? -0.45 : 0), stone = paint('sand', 4.8, { color: light('#d9bf9f'), pattern: joints(2.4) }), wall = paint('stone', 4.2, { pattern: joints(2) }), dark = paint('ink', 2.4), lawn = paint('field', 4);
    const along = (list, h) => {
        const i = Math.max(1, list.findIndex(([at]) => at >= h));
        return lerp(list[i - 1][1], list[i][1], smooth(list[i - 1][0], list[i][0], h));
    };
    const wide = [[0, 6.1], [5, 5.4], [12, 4.7], [18, 4.4], [22, 4], [25.4, 4.3], [27.6, 3.1], [28.9, 1.3]], deep = [[0, 5.4], [5, 4.7], [12, 4], [18, 3.6], [22, 3.2], [25.4, 3], [27.6, 2.2], [28.9, 1.2]];
    // The dress falls in upright folds, the cloak over it lies aslant and ends in a hem.
    m.skin((u, v) => {
        const a = u * TAU, h = v * 28.8, hem = 10.5 + 6 * Math.cos(a - 2.5), over = smooth(hem - 0.3, hem + 0.3, h), top = 1 - smooth(25, 28, h);
        const dress = (Math.abs(Math.sin(a * 9 + Math.sin(h * 0.25) * 0.35)) ** 0.7 - 0.55) * 0.2, cloak = (Math.abs(Math.sin(a * 4 + h * 0.4)) ** 0.8 - 0.4) * 0.2 + 0.09;
        const r = 1 + lerp(dress, cloak, over) * top;
        return [Math.cos(a) * along(wide, h) * r + 0.5 * Math.sin(h * 0.11), BASE + h, Math.sin(a) * along(deep, h) * r];
    }, 144, 64, copper);
    const at = (x, y, z) => [x, BASE + y, z];
    m.limb(at(0, 28, 0), at(0, 30.2, 0.2), 1.35, 1.15, copper);
    m.lathe(at(0, 32, 0.25), [[0, -2.7], [0.95, -2.4], [1.65, -1.2], [1.9, 0.3], [1.85, 1.4], [1.2, 2.4], [0, 2.8]], copper, { sides: 18 }).lathe(at(0, 31.6, -1.3), [[0, -1.4], [1.4, -0.4], [1.4, 0.6], [0, 1.6]], copper);
    m.beam(at(0, 32.6, 2), at(0, 31.4, 2.35), 0.5, copper);
    for (const x of [-0.85, 0.85]) {
        m.beam(at(x - 0.45, 32.5, 1.95), at(x + 0.45, 32.5, 1.95), 0.5, shade);
    }
    m.beam(at(-0.6, 30.7, 1.95), at(0.6, 30.7, 1.95), 0.35, shade);
    m.lathe(at(0, 33.2, 0.1), [[1.95, 0], [2.25, 0.2], [2.7, 1.5], [2.3, 1.6]], copper, { sides: 20, from: -0.2, to: Math.PI + 0.2 });
    for (let i = 0; i < 7; i++) {
        const a = 0.12 + (i / 6) * (Math.PI - 0.24), c = Math.cos(a), s = Math.sin(a);
        m.limb([c * 2.2, BASE + 34, s * 2.2], [c * 5.3, BASE + 37.6 + s * 0.5, s * 4.6], 0.5, 0.3, copper, 5);
    }
    // Right arm with the torch, left arm with the tablet
    m.limb(at(-3, 25, 0), at(-4.9, 31.6, 0.3), 2.3, 1.5, copper).limb(at(-4.9, 31, 0.3), at(-5.2, 38.4, 0.9), 1.25, 0.85, copper).lathe(at(-5.2, 38.6, 0.9), [[0, -1], [0.95, -0.4], [0.95, 0.5], [0, 1]], copper);
    m.limb(at(-5.2, 37.6, 0.9), at(-5.2, 41, 0.9), 0.4, 0.62, copper).lathe(at(-5.2, 41, 0.9), [[0.7, 0], [1.9, 0.5], [2, 1.3], [1.5, 1.4], [0, 1.4]], copper).lathe(at(-5.2, 42.4, 0.9), [[0.95, 0], [1.35, 0.9], [1.05, 2.1], [0.45, 3.4], [0, 4.4]], gold);
    m.limb(at(3.4, 26, 0), at(5.4, 20, 0.4), 1.9, 1.7, copper).limb(at(5.4, 20, 0.4), at(4.6, 17.8, 3.4), 1.5, 0.8, copper).beam(at(3.7, 15.2, 4.4), at(2.7, 22.8, 3.8), 0.9, plate, 4.6);
    // Pedestal
    const ring = (r, y) => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU + 0.143, k = i % 2 ? r * 0.8 : r; return [Math.cos(a) * k, y, Math.sin(a) * k]; });
    const low = ring(37, 0), high = ring(35.6, 9);
    low.forEach((p, i) => m.poly([low[(i + 1) % 22], p, high[i], high[(i + 1) % 22]], wall, [[8, 0], [0, 0], [0, 9], [8, 9]]).poly([[0, 8.4, 0], high[(i + 1) % 22], high[i]], lawn));
    m.box([-14.5, 8, -14.5], [14.5, 14, 14.5], stone, { taper: 0.8 }).box([-12, 14, -12], [12, 16.4, 12], stone, { taper: 0.5 }).box([-9.9, 16.4, -9.9], [9.9, 39, 9.9], stone, { taper: 1.7 }).box([-9.6, 39, -9.6], [9.6, 40.6, 9.6], stone).box([-8.6, 40.6, -8.6], [8.6, 42.2, 8.6], stone).box([-6.9, 42.2, -6.9], [6.9, 47.1, 6.9], stone, { taper: 0.4 });
    for (let k = 0; k < 4; k++) {
        m.at([0, 0, 0], () => {
            m.box([-4.7, 26, 7.6], [4.7, 36, 8.95], dark).box([-5.6, 36, 7.6], [5.6, 37.4, 9.6], stone).box([-5.6, 24.6, 7.6], [5.6, 26, 9.7], stone);
            for (const x of [-4.9, -1.75, 1.75, 4.9]) {
                m.limb([x, 26, 9], [x, 36, 8.9], 0.72, 0.62, stone, 8);
            }
            m.box([-1.7, 14, 9.5], [1.7, 20.5, 10.2], dark);
        }, { yaw: k * 90 });
    }
    m.points.torch = [at(-5.2, 44, 0.9)];
    return m;
}

/** Someone under a canopy: feet at a pixel, `d` metres away. */
function jumper(world, px, py, d, { yaw = 330, pose = 0, gores = 20, tones = [['cream', 6], ['sand', 5.4]], turn = 9, middle = 4.7, ...look } = {}) {
    const [x, y] = world.placeAt(px, py, d), style = { reach: 3, rim: 0.95, line: 0.6, team: '#3f62a8', ...look }, [silk, lines] = canopy(Math.max(0.02, d * 0.0015), gores, tones, middle);
    world.put(lines, { ...style, at: [x, y + 1.62, d], yaw: turn, rim: 0, line: 0, soft: true });
    world.put(person('GI', { clip: 'Paradrop', pose }), { ...style, at: [x, y, d], yaw, scale: PERSON_SCALE });
    world.put(silk, { ...style, at: [x, y + 1.62, d], yaw: turn, rim: 0.75, line: 0.35 });
}

/** The statue on its island. */
const ISLAND = [across(872, 330), 0, 330];
const OLIVE = [['olive', 5], ['olive', 4.2]];
export default {
    name: 'america',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 54, up: 18, soft: 0.03 },
    lamps: [{ at: [ISLAND[0] + 120, 84, ISLAND[2] - 78], reach: 260, near: 160, power: 1.1, size: 6 }],
    rays: 5,
    colors: 112,
    sky: {
        gradient: [[0, '#fff3c4'], [0.07, '#ffe0a0'], [0.18, '#fbc48e'], [0.3, '#dcb19c'], [0.42, '#9db4ae'], [0.56, '#5c9cae'], [0.72, '#347599'], [0.88, '#1f5480'], [1, '#173f68']],
        bands: 24, brush: 0.075, lean: 0.16,
        sun: { x: SUN[0], y: SUN[1], r: 36, flat: 1.4, color: '#fffdf0', shade: '#fff0b4', glow: [[560, '#ffc27a', 0.46], [280, '#ffdb96', 0.6], [120, '#fff3c0', 0.75]] },
        clouds: [
            { kind: 'veil', seed: 9, from: 0, to: 190, gap: 0.12, wide: 260, high: 12, slant: 0.1, tones: ['#3f7c9a', '#7fa9ae', '#d9c3a0', '#ffe0a8'], solid: 0.7, reach: 760 },
            { plane: 'clouds', kind: 'heap', seed: 13, floor: 300, blobs: [[1330, 214, 62], [1258, 186, 68], [1190, 226, 52], [1140, 252, 40], [1240, 250, 52], [1310, 262, 50]], size: 50, rough: 1, dense: 0.8, dark: 0.34, shade: 1.7, sunBehind: 130, back: -0.5, warm: 0.42, lift: 0.1, thin: 0.06, reach: 620, tones: ['#54869c', '#7f9fa4', '#b0ada0', '#e2bd96', '#ffd89c', '#ffecb8', '#fffadc'], haze: 0.35, tall: 130 },
            { plane: 'clouds', kind: 'heap', seed: 31, floor: 292, blobs: [[-20, 196, 62], [50, 164, 70], [120, 200, 60], [184, 226, 50], [240, 250, 40], [30, 240, 60], [110, 252, 50]], size: 52, rough: 1, dense: 0.8, dark: 0.34, shade: 1.7, sunBehind: 160, back: -0.35, warm: 0.4, lift: 0.14, thin: 0.06, reach: 1200, tones: ['#356684', '#4f8197', '#86a3a4', '#c4b49e', '#f0c896', '#ffe2ac', '#fff4d0'], haze: 0.35, tall: 140 },
            { plane: 'streaks', kind: 'streak', seed: 5, from: 214, to: 344, gap: 0.24, wide: 190, high: 6, tones: ['#7f9ba0', '#c9b196', '#f4c48c', '#ffe0a0', '#fff4c8'], warm: 0.6, base: 0.3 },
        ],
    },
    mood: {
        key: ['#ffcf8c', 4], zenith: ['#6aa6c8', 0.78], side: ['#78aabc', 0.56], ground: ['#4a7884', 0.36], back: ['#ffc678', 0.6],
        lamps: [['#ffcf96', 2.4]], windows: ['#ffdc8c', 1.05], rim: '#fff0be', line: '#0f2233', steps: 30,
        haze: (d, y, x) => {
            const near = clamp(1 - Math.abs(640 + (FOCUS * x) / d - SUN[0]) / 700);
            return [clamp(1 - Math.exp(-Math.max(0, d - 160) / 2300)), mix3(COLD, WARM, Math.round(near * 8) / 8)];
        },
    },
    build(world) {
        world.plane = 'city';
        world.put(new Shape('sea').poly([[-9000, 0, -40], [9000, 0, -40], [9000, 0, -12000], [-9000, 0, -12000]], WATER), { reach: 30 });
        const shore = (from, to, d, high) => {
            const m = new Shape('shore'), at = (px, h) => [across(px, d), h, -d];
            for (let px = from; px < to; px += 10) m.poly([at(px, 0), at(px + 10, 0), at(px + 10, high), at(px, high)], paint('stone', 2.4));
            world.put(m, { reach: 4 });
        };
        shore(-40, 760, 2250, 9);
        shore(850, 1320, 3300, 12);
        // Manhattan: highest at the tip and again further up
        const hill = (px, at, wide) => Math.exp(-(((px - at) / wide) ** 2));
        skyline(world, { from: -20, to: 744, near: 2300, far: 3100, seed: 5, tall: (px, random) => (72 + 215 * hill(px, 486, 86) + 170 * hill(px, 150, 110)) * (0.55 + random() * 0.65) });
        for (const [name, px, d, scale] of [['CANWY05', 176, 2700, 9.4], ['CANEWY16', 452, 2450, 10.4], ['CANEWY06', 540, 2400, 8.6]]) {
            world.put(gameModel(name), { at: [across(px, d), 0, d], yaw: 24, scale, reach: 60, detail: 0.45, lamps: 0.75 });
        }
        skyline(world, { from: 1090, to: 1310, near: 3400, far: 3900, seed: 8, step: 15, tall: (px, random) => 30 + random() * 40 });
        const [towers, cables] = bridge(), far = { at: [across(1064, 2500), 0, 2500], yaw: -8, reach: 12, haze: 0.5, hazeColor: '#c79c80' };
        world.put(towers, far);
        world.put(cables, { ...far, soft: true, dull: true });
        const [x, , d] = ISLAND, random = rng(3);
        world.torch = world.put(liberty(), { at: ISLAND, yaw: -24, reach: 14, rim: 0.95, line: 0.35, haze: 0.06 }).point('torch');
        for (let i = 0; i < 30; i++) {
            const a = (i / 30) * TAU + random() * 0.2, r = 30 + random() * 8;
            world.put(gameModel(['OAK_1', 'OAK_2', 'MAPLE_1', 'BUSH_2'][i % 4]), { at: [x + Math.cos(a) * r, r > 33 ? 1 : 8.4, d - Math.sin(a) * r], yaw: random() * 360, scale: 0.8 + random() * 0.5, reach: 6, rim: 0.8, line: 0.3, detail: 0.5, haze: 0.06 });
        }
        world.put(new Shape('island').lathe([0, 0, 0], [[45, -1], [43, 1.2], [40, 1.6], [0, 2]], paint('stone', 3.6), { sides: 48 }), { at: ISLAND, reach: 6, rim: 0.7, line: 0.3, haze: 0.06 });
        world.put(gameModel('AEGIS'), { at: [across(300, 860), 0, 860], yaw: -8, scale: 11.5, reach: 14, rim: 0.8, detail: 0.8, team: '#2f5fae' });
        world.put(gameModel('TUG'), { at: [across(1066, 520), 0, 520], yaw: 160, scale: 5, reach: 8, rim: 0.8, team: '#2f5fae' });
        // Transports
        world.plane = 'flight';
        for (const [px, py, d, k] of [[930, 104, 270, 0], [1090, 66, 350, 3], [800, 62, 370, 6], [1206, 112, 640, 4], [1010, 34, 700, 1]]) {
            const [x, y] = world.placeAt(px, py, d);
            world.put(gameModel('PDPLANE', { without: ['gear'] }), { at: [x, y, d], yaw: 186 + k, roll: 3, scale: 3.3, reach: 10, rim: 0.9, line: 0.4, detail: 0.9, team: '#e8e2cc', haze: 0.1 + d / 4000 });
        }
        world.plane = 'far';
        jumper(world, 806, 244, 62, { yaw: 300, pose: 2, haze: 0.14, gores: 12, tones: OLIVE });
        jumper(world, 262, 236, 58, { yaw: 340, pose: 5, haze: 0.14, gores: 12 });
        world.plane = 'mates';
        jumper(world, 398, 318, 27, { yaw: 320, pose: 4, turn: 20, gores: 16, tones: OLIVE });
        jumper(world, 1136, 416, 33, { yaw: 250, pose: 1, turn: 50, gores: 16 });
        world.plane = 'hero';
        jumper(world, 604, 411, 18, { yaw: 322, pose: 0, fine: true, gores: 24, middle: 4.1 });
    },
    marker: {
        scale: 3.4,
        put(world) {
            world.put(gameModel('PDPLANE', { without: ['gear'] }), { at: [0, 0, MARKER_FAR], yaw: 8, rim: 0.8, line: 0.7, reach: 4, team: '#e8e2cc' });
        },
    },
    guides: ['city'],
    points: (world) => ({ torch: world.project(world.torch).map(Math.round) }),
};
