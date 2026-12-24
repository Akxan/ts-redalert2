// A sniper on a roof by the Thames, Big Ben in the fog.
import { PERSON_SCALE, Shape, gameModel, paint, person } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, hash, labOfHex, lerp, light, mix3, noise2, rng } from '../lib/math.mjs';
import { windows } from '../lib/town.mjs';

const EYE = 26, HORIZON = 330, FOCUS = 820, MOON = [262, 118];
const across = (px, d) => ((px - 640) / FOCUS) * d;
const FOG = labOfHex('#6f9484'), DEEP = labOfHex('#2b4d55'), LAMP = labOfHex('#b8b98a');
const WATER = paint('teal', 2, { mirror: { ripple: 0.045, long: 30, wide: 700, deep: '#0c2429', shine: 0.94, least: 0.3 } });
const TOWER = { at: [across(842, 232), 4, 232], yaw: -30 };
const ROOF = 24.35;

/** The clock tower of Westminster, 96 metres. */
function clockTower() {
    const m = new Shape('clock tower'), lime = light('#b9a67e'), stone = paint('sand', 5, { color: lime, pattern: (u, v) => (u % 1.55 < 0.5 ? -1.5 : v % 9 < 0.8 ? 1.3 : 0) }), plain = paint('sand', 5, { color: lime }), gold = paint('gold', 5.6), slate = paint('gun', 2.6, { color: light('#4a5a5e'), pattern: (u, v) => (v % 1.4 < 0.5 ? 0.7 : 0) });
    const lit = paint('ink', 2, { light: (u, v) => (u % 1.75 > 0.55 && v < 5.4 ? [light(v > 4 ? '#c8e08e' : '#f2f2a8'), 0.9] : null) }), face = paint('cream', 6, { glow: 1, color: light('#fff2b8') }), ring = paint('gold', 4), black = paint('ink', 1.5);
    m.box([-6.3, 0, -6.3], [6.3, 50, 6.3], stone);
    for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
            m.box([x * 6 - 0.9, 0, z * 6 - 0.9], [x * 6 + 0.9, 64, z * 6 + 0.9], plain).lathe([x * 6.6, 64, z * 6.6], [[0.8, 0], [0.55, 1.4], [0, 5.4]], plain, { sides: 6, soft: false });
        }
    }
    m.box([-7, 50, -7], [7, 51.2, 7], gold).box([-6.9, 51.2, -6.9], [6.9, 63, 6.9], plain).box([-7.4, 63, -7.4], [7.4, 64.4, 7.4], gold);
    for (let k = 0; k < 4; k++) {
        m.at([0, 57, 0], () => {
            m.lathe([0, 0, 6.8], [[0, 0.3], [5, 0.3], [5.5, 0]], ring, { sides: 36, axis: [0, 0, 1] }).lathe([0, 0, 7.05], [[0, 0.14], [4.5, 0.14]], face, { sides: 36, axis: [0, 0, 1] });
            for (let i = 0; i < 12; i++) {
                const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a);
                m.beam([c * 3.6, s * 3.6, 7.24], [c * 4.4, s * 4.4, 7.24], i % 3 ? 0.36 : 0.62, black, 0.1);
            }
            // Five minutes to twelve
            m.beam([0, 0, 7.3], [-1.75, 3.35, 7.3], 0.42, black, 0.1).beam([0, 0, 7.3], [-0.1, 2.5, 7.3], 0.62, black, 0.1);
        }, { yaw: k * 90 });
    }
    m.box([-5.7, 64.4, -5.7], [5.7, 70.4, 5.7], lit).box([-6.4, 70.4, -6.4], [6.4, 71.4, 6.4], gold);
    m.box([-6.2, 71.4, -6.2], [6.2, 80, 6.2], slate, { taper: 3 }).box([-3.4, 80, -3.4], [3.4, 80.7, 3.4], gold).box([-2.7, 80.7, -2.7], [2.7, 84.6, 2.7], paint('ink', 2, { light: (u) => (u % 1.35 > 0.45 ? [light('#fff0b0'), 0.95] : null) })).box([-3.4, 84.6, -3.4], [3.4, 85.2, 3.4], gold);
    for (let k = 0; k < 4; k++) {
        m.at([0, 0, 0], () => {
            for (const x of [-3, 0, 3]) {
                m.box([x - 0.6, 72.4, 5.4], [x + 0.6, 74, 6.4], plain, { taper: 0.2 }).poly([[x - 0.75, 74, 6.4], [x + 0.75, 74, 6.4], [x, 75.6, 6]], gold);
            }
        }, { yaw: k * 90 });
    }
    return m.box([-3, 85.2, -3], [3, 94.6, 3], slate, { taper: 2.86 }).lathe([0, 94.4, 0], [[0, 0], [0.55, 0.5], [0, 1.1]], gold, { sides: 8 }).beam([0, 95, 0], [0, 98.6, 0], 0.26, gold).beam([-0.8, 97.2, 0], [0.8, 97.2, 0], 0.26, gold);
}

/** The river front of Parliament: bays with tall windows, buttresses with pinnacles, two towers. */
function parliament() {
    const m = new Shape('parliament'), lime = light('#a8976f'), stone = paint('sand', 5, { color: lime }), slate = paint('gun', 2.4, { color: light('#3e4d52') }), bays = 38, wide = 5.6;
    const wall = paint('sand', 5, {
        color: lime, pattern: (u, v) => (v % 7 < 0.8 ? 1 : (u / wide % 1) % 0.33 < 0.09 ? -1 : 0),
        light: (u, v) => { const bay = Math.floor(u / wide), row = Math.floor(v / 7), p = u / wide - bay, q = v / 7 - row; return p > 0.24 && p < 0.76 && Math.abs(p - 0.5) > 0.05 && q > 0.28 && q < 0.82 && row < 3 && hash(bay, row, 4) < 0.62 ? [light(hash(bay, row, 6) < 0.25 ? '#e8f0b0' : '#ffd488'), 0.85] : null; },
    });
    m.box([0, 0, -9], [bays * wide, 22, 0], wall).box([-0.6, 22, -9.6], [bays * wide + 0.6, 23.4, 0.6], stone).box([1, 23.4, -8], [bays * wide - 1, 30, -1], slate, { taper: 3 });
    for (let i = 0; i <= bays; i++) {
        const tall = i % 6 === 0;
        m.box([i * wide - (tall ? 1.3 : 0.5), 0, -0.2], [i * wide + (tall ? 1.3 : 0.5), tall ? 30 : 25, tall ? 2 : 1], stone).lathe([i * wide, tall ? 30 : 25, 0.7], [[tall ? 1.6 : 0.8, 0], [tall ? 1.1 : 0.5, tall ? 2.6 : 1.2], [0, tall ? 9 : 5]], tall ? slate : stone, { sides: 6, soft: false });
    }
    const tower = (x, half, high) => {
        const body = paint('sand', 5, { color: lime, pattern: (u, v) => (u % 3 < 0.8 ? -1.3 : v % 14 < 1.4 ? 1.1 : 0), light: (u, v) => (u % 6 > 2.2 && u % 6 < 4.8 && v % 14 > 4 && v % 14 < 11 && hash(Math.floor(u / 6), Math.floor(v / 14), 8) < 0.4 ? [light('#ffdc94'), 0.7] : null) });
        m.box([x - half, 0, -9 - half], [x + half, high, half - 9], body).box([x - half - 0.8, high, -9.8 - half], [x + half + 0.8, high + 2, half - 8.2], stone);
        for (const s of [-1, 1]) {
            for (const t of [-1, 1]) {
                m.lathe([x + s * half, 0, -9 + t * half], [[half * 0.22, 0], [half * 0.22, high + 6], [half * 0.3, high + 6.4], [0, high + 16]], stone, { sides: 8, soft: false });
            }
        }
    };
    tower(bays * wide * 0.36, 6, 52);
    m.beam([bays * wide * 0.36, 54, -9], [bays * wide * 0.36, 71, -9], 0.5, slate);
    tower(bays * wide - 6, 11.5, 82);
    return m;
}

/** A row of brick houses under slate with chimneys in between. */
function terrace(houses, wide, high, seed, lit = 0.24) {
    const m = new Shape(`terrace${seed}`), brick = paint('brick', 3.2, { color: light('#5d4438'), light: windows({ cell: [1.9, 3.1], share: lit, seed, colors: ['#ffcf82', '#ffe0a0', '#d9e8a6'] }) }), slate = paint('gun', 2.6, { color: light('#37454c'), pattern: (u, v) => (v % 0.8 < 0.25 ? 0.6 : 0) }), stack = paint('brick', 3, { color: light('#6d4a3a') }), pot = paint('terracotta', 4.6), width = houses * wide;
    m.box([0, 0, -9], [width, high, 0], brick).poly([[0, high, 0], [width, high, 0], [width, high + 4.2, -4.5], [0, high + 4.2, -4.5]], slate, [[0, 0], [width, 0], [width, 6], [0, 6]]).poly([[width, high, -9], [0, high, -9], [0, high + 4.2, -4.5], [width, high + 4.2, -4.5]], slate).poly([[0, high, -9], [0, high, 0], [0, high + 4.2, -4.5]], stack).poly([[width, high, 0], [width, high, -9], [width, high + 4.2, -4.5]], stack);
    for (let i = 0; i <= houses; i++) {
        const x = clamp(i * wide, 0.6, width - 0.6), top = high + 5.4 + hash(i, seed) * 1.4;
        m.box([x - 0.55, high + 1, -6.4], [x + 0.55, top, -2.8], stack).box([x - 0.7, top, -6.6], [x + 0.7, top + 0.3, -2.6], stack);
        for (let k = 0; k < 4; k++) {
            m.lathe([x, top + 0.3, -6 + k * 0.95], [[0.26, 0], [0.2, 0.9], [0.27, 1]], pot, { sides: 6 });
        }
    }
    return m;
}

/** Arches of iron from bank to bank, lamps with three globes. */
function bridge(length) {
    const m = new Shape('bridge'), iron = paint('teal', 3.4, { color: light('#4e6e5c'), pattern: (u) => (u % 3 < 0.7 ? 0.8 : 0) }), pier = paint('stone', 3.8), road = paint('asphalt', 3), globe = paint('cream', 7, { glow: 1, color: light('#fff0b4') }), post = paint('ink', 3), spans = 7, wide = length / spans;
    m.box([0, 13.4, -8], [length, 14.4, 8], road, { front: iron }).box([0, 14.4, 7.4], [length, 15.4, 7.8], iron).box([0, 14.4, -7.8], [length, 15.4, -7.4], iron);
    for (let i = 0; i <= spans; i++) {
        m.box([i * wide - 1.8, -3, -9.5], [i * wide + 1.8, 13.4, 9.5], pier).lathe([i * wide, 13.4, 9.2], [[1.9, 0], [1.9, 2.4], [1.2, 2.6]], pier, { sides: 8, soft: false });
        for (const z of [7.6, -7.6]) {
            m.beam([i * wide, 15.4, z], [i * wide, 19.4, z], 0.3, post);
            for (const [x, y] of [[0, 19.8], [-0.9, 18.8], [0.9, 18.8]]) {
                m.lathe([i * wide + x, y, z], [[0, -0.6], [0.55, -0.15], [0.5, 0.4], [0, 0.7]], globe, { sides: 8 });
            }
        }
        for (let k = 0; i < spans && k < 12; k++) {
            const at = (t) => [i * wide + 1.8 + t * (wide - 3.6), 13.2 * Math.sin(Math.PI * clamp(t, 0.02, 0.98)) ** 0.55, 7.7], [a, b] = [at(k / 12), at((k + 1) / 12)];
            m.poly([a, b, [b[0], 13.6, 7.7], [a[0], 13.6, 7.7]], iron, [[a[0], a[1]], [b[0], b[1]], [b[0], 13.6], [a[0], 13.6]]).poly([[a[0], a[1], -7.7], [a[0], a[1], 7.7], [b[0], b[1], 7.7], [b[0], b[1], -7.7]], paint('ink', 2.4));
        }
    }
    return m;
}

/** A blimp that holds up steel cables against aircraft. */
function balloon() {
    const m = new Shape('balloon'), skin = paint('steel', 5, { pattern: (u) => (Math.abs(Math.sin(u * 4)) < 0.22 ? -1 : 0) }), hull = [[0, -10], [1.6, -9.2], [3, -7], [3.9, -3.5], [4, 0], [3.5, 3.6], [2.4, 7], [1.3, 9.2], [0, 10]];
    m.lathe([0, 0, 0], hull, skin, { sides: 22, axis: [1, 0, 0] });
    for (const [y, z] of [[1, 0], [-0.7, 0.8], [-0.7, -0.8]]) {
        const at = (x, r) => [x, y * r, z * r];
        m.poly([at(-4, 3), at(-10.5, 1.5), at(-12.5, 4.8), at(-8.4, 6)], skin).poly([at(-8.4, 6), at(-12.5, 4.8), at(-10.5, 1.5), at(-4, 3)], skin);
    }
    return m;
}

export default {
    name: 'britain',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: -25, up: 15, soft: 0.05 },
    lamps: [
        ...[[-16, 14], [14, 18]].map(([x, z]) => ({ at: [TOWER.at[0] + x, 7, TOWER.at[2] - z], reach: 100, near: 34, power: 1.5, channel: 0, size: 3 })),
        { at: [TOWER.at[0] - 3, 61, TOWER.at[2] - 26], reach: 46, near: 17, power: 1.2, channel: 0, size: 3 },
        ...[30, 75, 120, 165].map((x) => ({ at: [TOWER.at[0] + x, 6, TOWER.at[2] - 14 + x * 0.42], reach: 60, near: 20, power: 1, channel: 0, size: 3 })),
        { at: [across(470, 16.4), ROOF + 0.9, 16.2], reach: 8, near: 2.6, power: 1.7, channel: 1, size: 0.5, shadow: false },
        { at: [across(690, 11), 27.5, 10], reach: 16, near: 7, power: 0.9, channel: 2, size: 1 },
    ],
    rays: 5,
    colors: 116,
    sky: {
        gradient: [[0, '#93b096'], [0.1, '#7ba08c'], [0.24, '#5a8580'], [0.42, '#3b6569'], [0.64, '#234650'], [0.84, '#163039'], [1, '#0f242d']],
        bands: 26, brush: 0.12, lean: 0.1,
        sun: { x: MOON[0], y: MOON[1], r: 40, flat: 1, color: '#fbfbe0', shade: '#e4edcc', spots: '#cfdcba', glow: [[460, '#6c9a8c', 0.5], [230, '#9fc0a2', 0.5], [96, '#d6e4bc', 0.6]] },
        clouds: [
            { kind: 'streak', seed: 3, from: -60, to: 330, gap: 0.02, wide: 300, high: 20, steps: 8, relief: 0.9, reach: 420, warm: 0.5, base: 0.3, thin: 0.08, tones: ['#16323b', '#24474f', '#3a6164', '#5c8279', '#8aa88f', '#bccdA2'] },
            { plane: 'clouds', kind: 'streak', seed: 14, from: 40, to: 340, gap: 0.2, wide: 240, high: 13, steps: 7, relief: 1.1, reach: 460, warm: 0.5, base: 0.34, tones: ['#2c5057', '#456c6b', '#688e80', '#97b293', '#cbd8aa'] },
        ],
    },
    mood: {
        key: ['#d9efcc', 1.7], zenith: ['#5a8a8c', 0.6], side: ['#5f8c86', 0.62], ground: ['#5f8064', 0.4], back: ['#a8c49a', 0.45],
        lamps: [['#f0cf86', 2.2], ['#ffb45e', 3], ['#a9cfc6', 1.5]], windows: ['#ffd488', 1.05], rim: '#e6f2c8', line: '#0a181c', steps: 30,
        haze: (d, y, x) => {
            const near = clamp(1 - Math.hypot((x - TOWER.at[0]) / 60, (y - 40) / 60)), low = Math.exp(-Math.max(0, y - 2) / 22);
            return [clamp(1 - Math.exp(-Math.max(0, d - 24) / 420) + 0.24 * low * clamp((d - 45) / 70), 0, 0.94), mix3(mix3(DEEP, FOG, Math.round(clamp(0.35 + low * 0.5) * 8) / 8), LAMP, Math.round(near * 5) / 5 * 0.4)];
        },
    },
    build(world) {
        const random = rng(18);
        world.plane = 'city';
        world.put(new Shape('thames').poly([[-900, 0, -30], [900, 0, -30], [900, 0, -1500], [-900, 0, -1500]], WATER), { reach: 30 });
        // The far bank in the fog
        const quay = paint('stone', 3.4, { pattern: (u, v) => (v % 1.4 < 0.25 || u % 3.4 < 0.3 ? -0.8 : 0) });
        world.put(new Shape('quay').box([-600, -2, -420], [across(842, 250), 4, -300], quay).box([across(790, 250), -2, -520], [700, 4, -222], quay), { reach: 8 });
        for (let row = 0; row < 3; row++) {
            const d = [520, 410, 318][row];
            for (let x = across(-60, d); x < across(812, d); ) {
                const houses = 3 + Math.floor(random() * 5), wide = 6 + random() * 2.5;
                world.put(terrace(houses, wide, 13 + random() * 9 + row * -1 + (2 - row) * 5, Math.floor(random() * 999), 0.3), { at: [x, 4, d], yaw: random() * 6 - 3, reach: 9, rim: 0.4 });
                x += houses * wide + 1 + random() * 8;
            }
        }
        // Spires
        for (const [px, d, high] of [[96, 470, 62], [566, 540, 70]]) {
            const spire = new Shape('spire'), stone = paint('stone', 4, { pattern: (u) => (u % 2.6 < 0.8 ? -1 : 0) });
            spire.box([-5, 0, -5], [5, high * 0.55, 5], stone).lathe([0, high * 0.55, 0], [[5.4, 0], [3.4, high * 0.13], [0, high * 0.45]], paint('gun', 3), { sides: 8, soft: false });
            world.put(spire, { at: [across(px, d), 4, d], reach: 10 });
        }
        world.put(bridge(236), { at: [across(842, 226) - 246, 0, 206], yaw: 0, reach: 8, rim: 0.5, line: 0.2 });
        world.plane = 'bus';
        world.put(gameModel('DDBX'), { at: [across(560, 203), 14.4, 203], yaw: 0, scale: 2.1, reach: 4, rim: 0.7, line: 0.35, detail: 1, gain: 1.5, haze: 0.16, lamps: 1.3 });
        world.plane = 'tower';
        world.put(clockTower(), { ...TOWER, reach: 12, rim: 0.7, line: 0.25 });
        const front = world.put(parliament(), { at: [TOWER.at[0] + 9, 4, TOWER.at[2] + 4], yaw: 20, reach: 12, rim: 0.5, line: 0.15 });
        world.mast = world.project(front.placed([76.6, 71, -9])).map(Math.round);
        world.clock = world.project([TOWER.at[0], 61, TOWER.at[2] - 7]);
        world.plane = 'balloons';
        for (const [px, py, d, yaw] of [[1060, 92, 210, 196], [640, 60, 330, 188], [430, 150, 420, 200]]) {
            const [x, y] = world.placeAt(px, py, d), [, low] = world.placeAt(px, 345, d);
            world.put(balloon(), { at: [x, y, d], yaw, pitch: 6, scale: 1.15, reach: 8, rim: 0.9, line: 0.3, haze: 0.16 + d / 1400 });
            world.put(new Shape('cable').beam([0, 0, 0], [0, y - low - 4, 0], d * 0.0011, paint('gun', 3)), { at: [x, low, d], soft: true, reach: 2, haze: 0.4, dull: true });
        }

        world.plane = 'roofs';
        for (const [px, d, houses, high, yaw] of [[-40, 74, 5, 20.5, 8], [330, 96, 5, 18.6, -4], [-20, 44, 3, 21.4, 14]]) {
            world.put(terrace(houses, 6.4, high, Math.round(d), 0.3), { at: [across(px, d), 0, d], yaw, reach: 5, rim: 0.7, line: 0.3 });
        }
        const brick = paint('brick', 3.4, { color: light('#6b4a3b'), pattern: (u, v) => (v % 0.15 < 0.035 ? -0.55 : (u + (Math.floor(v / 0.15) % 2) * 0.2) % 0.4 < 0.035 ? -0.45 : Math.round(noise2(u * 2.6, v * 5, 4) * 2) * 0.35) }), slab = paint('stone', 4, { color: light('#8b8a78') }), lead = paint('gun', 2.7, { color: light('#4b585a'), pattern: (u, v, x, y, d) => (((x / 1.1) % 1 + 1) % 1 < 0.08 ? 0.9 : Math.round(noise2(x * 1.4, d * 2, 7) * 2) * 0.3) });
        const house = new Shape('house'), glass = paint('ink', 2.6), frame = paint('stone', 4.6, { color: light('#9a9a88') });
        house.box([-17, 0, -24], [0.9, ROOF, -13.6], brick, { top: lead }).box([-17.2, ROOF - 0.75, -13.62], [1.1, ROOF - 0.42, -13.3], slab).box([-17.2, ROOF - 0.12, -13.9], [1.12, ROOF + 0.14, -13.28], slab).box([0.7, ROOF - 0.12, -24], [1.12, ROOF + 0.14, -13.28], slab);
        for (let i = 0; i < 5; i++) {
            const x = -13.6 + i * 3;
            house.box([x - 0.75, ROOF - 3.8, -13.62], [x + 0.75, ROOF - 1.5, -13.55], glass).box([x - 0.86, ROOF - 3.95, -13.62], [x + 0.86, ROOF - 3.76, -13.4], slab).box([x - 0.95, ROOF - 1.5, -13.62], [x + 0.95, ROOF - 1.16, -13.48], slab);
            for (const k of [-0.75, 0, 0.75]) {
                house.beam([x + k, ROOF - 3.8, -13.52], [x + k, ROOF - 1.5, -13.52], 0.08, frame);
            }
            house.beam([x - 0.75, ROOF - 2.65, -13.5], [x + 0.75, ROOF - 2.65, -13.5], 0.1, frame);
        }
        world.put(house, { reach: 2.4, rim: 0.85, line: 0.4 });
        const stack = (px, d, w, high, pots) => {
            const m = new Shape('stack'), pot = paint('terracotta', 4.4, { pattern: (u, v) => (v % 0.3 < 0.06 ? 0.8 : 0) });
            m.box([-w / 2, 0, -0.6], [w / 2, high, 0.6], brick).box([-w / 2 - 0.12, high - 0.5, -0.72], [w / 2 + 0.12, high - 0.32, 0.72], slab).box([-w / 2 - 0.12, high, -0.72], [w / 2 + 0.12, high + 0.18, 0.72], slab);
            for (let i = 0; i < pots; i++) {
                const x = ((i + 0.5) / pots - 0.5) * (w - 0.1), h = 0.75 + hash(i, px) * 0.35;
                m.lathe([x, high + 0.18, 0], [[0.21, 0], [0.17, h * 0.75], [0.22, h * 0.86], [0.2, h], [0.12, h]], pot, { sides: 12 });
            }
            const at = [across(px, d), ROOF, d];
            world.put(m, { at, reach: 1.8, rim: 0.95, line: 0.5 });
            return [at[0], ROOF + high + 1, d];
        };
        world.stacks = [stack(168, 17.6, 2.7, 3.6, 5), stack(356, 21, 1.7, 2.9, 3)].map((p) => world.project(p).map(Math.round));
        for (const [px, d, up, yaw] of [[99, 17.6, 3.83, 20], [241, 17.6, 3.83, 170], [388, 21, 3.1, 10]]) {
            world.put(gameModel('CROW', { clip: 'Ready' }), { at: [across(px, d), ROOF + up, d], yaw, scale: 0.42, reach: 1, rim: 0.9 });
        }
        const vane = new Shape('vane'), iron = paint('ink', 3);
        vane.beam([0, 0, 0], [0, 3.1, 0], 0.08, iron).beam([-0.7, 2.3, 0], [0.7, 2.3, 0], 0.07, iron).poly([[0.62, 2.1, 0], [1, 2.3, 0], [0.62, 2.5, 0]], iron).poly([[-1, 2.1, 0], [-0.66, 2.3, 0], [-1, 2.5, 0]], iron);
        // The cock: breast, head with comb, back, three tail feathers
        const cock = [[0.1, 3.05], [0.36, 3.2], [0.44, 3.42], [0.42, 3.62], [0.6, 3.66], [0.46, 3.76], [0.42, 3.92], [0.3, 3.84], [0.22, 3.62], [0.06, 3.42], [-0.16, 3.4], [-0.3, 3.62], [-0.5, 3.82], [-0.74, 3.78], [-0.58, 3.66], [-0.78, 3.54], [-0.56, 3.44], [-0.7, 3.28], [-0.44, 3.22], [-0.14, 3.05]];
        world.put(vane.skin((u, v) => [...cock[Math.round(u * (cock.length - 1))].map((q, i) => (i ? 3.2 : -0.05) + (q - (i ? 3.2 : -0.05)) * v), 0], cock.length - 1, 1, iron), { at: [across(284, 21), ROOF, 21], yaw: 0, scale: 0.86, reach: 1, rim: 0.8 });
        const bags = new Shape('bags'), sack = paint('sand', 3.6, { pattern: (u, v, x, y) => Math.round(noise2(x * 9, y * 12, 3) * 2) * 0.4 });
        for (const [x, y, z] of [[0, 0, 0], [0.5, 0, 0.05], [1, 0, 0], [0.25, 0.22, 0], [0.76, 0.22, 0.03], [0.5, 0.44, 0]]) {
            bags.lathe([x, y + 0.12, z], [[0, -0.28], [0.1, -0.24], [0.14, 0], [0.1, 0.24], [0, 0.28]], sack, { sides: 10, axis: [1, 0, 0.12] });
        }
        world.put(bags, { at: [across(626, 14.3), ROOF + 0.1, 14.3], reach: 1, rim: 0.9, line: 0.5 });
        // Skylight with somebody still awake below
        const sky = new Shape('skylight'), bar = paint('ink', 2.2), pane = paint('gold', 6, { light: (u, v) => [light(['#ffe2a0', '#fcc470', '#eb9f4c', '#c27638'][clamp(Math.floor(Math.hypot((u - 0.95) * 1.5, (v - 0.55) * 2.4) * 2.3), 0, 3)]), 1] });
        sky.poly([[-0.9, 0, 0.5], [0.9, 0, 0.5], [0.9, 0.62, -0.3], [-0.9, 0.62, -0.3]], pane, [[0, 0], [1.8, 0], [1.8, 1], [0, 1]]).poly([[0.9, 0, 0.5], [0.9, 0, -0.3], [0.9, 0.62, -0.3]], lead).poly([[-0.9, 0, -0.3], [-0.9, 0, 0.5], [-0.9, 0.62, -0.3]], lead).poly([[0.9, 0, -0.3], [-0.9, 0, -0.3], [-0.9, 0.62, -0.3], [0.9, 0.62, -0.3]], lead);
        for (const x of [-0.9, -0.45, 0, 0.45, 0.9]) {
            sky.beam([x, 0.02, 0.53], [x, 0.64, -0.27], 0.06, bar);
        }
        sky.beam([-0.9, 0.33, 0.12], [0.9, 0.33, 0.12], 0.05, bar);
        world.put(sky.beam([-0.95, 0.02, 0.52], [0.95, 0.02, 0.52], 0.09, bar).beam([-0.95, 0.64, -0.3], [0.95, 0.64, -0.3], 0.09, bar), { at: [across(466, 16.6), ROOF, 16.6], yaw: 6, scale: 0.95, reach: 1.5, rim: 0.25, line: 0.3 });
        world.plane = 'sniper';
        const man = world.put(person('SNIPE', { clip: 'FireUp', pose: 0 }), { at: [across(588, 14.6), ROOF + 0.1, 14.6], yaw: 8, scale: PERSON_SCALE, reach: 1.6, rim: 1, line: 0.5, fine: true, team: '#b8262c' });
        world.muzzle = world.project(man.point('muzzle')).map(Math.round);
    },
    guides: ['city', 'tower'],
    points: ({ clock, stacks, muzzle, mast }) => ({ clock: clock.map(Math.round), stacks, muzzle, mast }),
    marker: {
        scale: 7,
        put(world) {
            world.put(gameModel('DDBX'), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.7, line: 0.7, reach: 3 });
        },
    },
};
