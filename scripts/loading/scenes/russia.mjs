// A tesla tank before the Kremlin, snow at daybreak.
import { Shape, gameModel, paint, person, PERSON_SCALE } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { DEGREE, clamp, fbm, labOfHex, lerp, light, mix3, noise2, rng } from '../lib/math.mjs';
import { windows } from '../lib/town.mjs';

const EYE = 1.95, HORIZON = 342, FOCUS = 820;
const across = (px, d) => ((px - 640) / FOCUS) * d;
const TANK = { at: [across(566, 20.5), -0.16, 20.5], yaw: 326, scale: 1.06 }, WRECK = { at: [across(904, 29), 0, 29], yaw: 200 };
const CHURCH = [across(770, 150), 0, 150], TOWER = [across(474, 225), 0, 225];
const NIGHT = labOfHex('#40589c'), DAWN = labOfHex('#c08aa6');
const ahead = [Math.cos(TANK.yaw * DEGREE), Math.sin(TANK.yaw * DEGREE)];
/** Ruts that the tank has cut into the snow: 0 none, 1 rut, 2 print of a link. */
const rut = (x, d) => {
    const p = x - TANK.at[0], q = d - TANK.at[2], along = p * ahead[0] + q * ahead[1] + 0.25 * Math.sin(d * 0.2), aside = Math.abs(p * ahead[1] - q * ahead[0]);
    if (along < 1.5 && Math.abs(aside - 1.42) < 0.36) {
        return ((along * 2.4) % 1 + 1) % 1 < 0.36 ? 2 : 1;
    }
    // An older pair: the column that went ahead
    return d < 30 && Math.abs(Math.abs(d - 10.6 - 0.011 * (x + 9) ** 2) - 1.35) < 0.34 ? (((x * 2.6 + d) % 1 + 1) % 1 < 0.36 ? 2 : 1) : 0;
};
const hills = (x, z) => 0.16 * (fbm(x / 5.5, z / 7, 3, 3) - 1) + (z > -17 ? 0.34 * clamp((-z - 6 < 11 ? 17 + z : 0) / 9) * fbm(x / 4, z / 3, 9, 2) : 0) - (rut(x, -z) ? 0.1 : 0);
const SNOW = paint('snow', 6, { color: light('#dfe7fb'), pattern: (u, v, x, y, d) => (rut(x, d) === 2 ? -1.7 : rut(x, d) ? -1 : 0) + (d < 80 ? Math.round((fbm(x / 1.5, d / 0.8, 6, 3) - 1) * 2.6) * 0.22 : 0) });

/** The wall of the Kremlin with its swallow tails, `length` metres. */
function wall(length, high = 13) {
    const m = new Shape('wall'), brick = paint('brick', 4, { color: light('#9a4238'), pattern: (u, v) => (v < high - 2 && Math.abs((u % 6.4) - 3.2) < 2.3 && v > 2 ? -0.9 : v % 1.6 < 0.4 ? 0.35 : 0) }), pale = paint('stone', 5, { color: light('#c9b8a8') }), step = 3.2;
    m.box([0, 0, -4], [length, high, 0], brick).box([0, high - 1.7, -0.2], [length, high - 1.1, 0.5], pale);
    for (let i = 0; i * step + 2 < length; i++) {
        const x = i * step;
        for (const [p, q, a, b] of [[x, x + 1, 3, 2], [x + 1, x + 2, 2, 3]]) {
            m.poly([[p, high, 0.1], [q, high, 0.1], [q, high + b, 0.1], [p, high + a, 0.1]], brick).poly([[p, high + a, 0.1], [q, high + b, 0.1], [q, high + b, -1], [p, high + a, -1]], brick);
        }
        m.poly([[x + 2, high, 0.1], [x + 2, high, -1], [x + 2, high + 3, -1], [x + 2, high + 3, 0.1]], brick);
    }
    return m;
}

const onion = (r, h) => [[r * 0.62, 0], [r * 0.9, h * 0.1], [r, h * 0.24], [r * 0.93, h * 0.38], [r * 0.66, h * 0.54], [r * 0.34, h * 0.68], [r * 0.12, h * 0.85], [0, h]];

/** White cathedral with five golden domes, and the bell tower of Ivan the Great. */
function cathedrals() {
    const m = new Shape('cathedrals'), white = paint('white', 5, { color: light('#d8d2d6'), pattern: (u, v) => (u % 7 < 0.8 ? 0.7 : u % 7 > 3 && u % 7 < 4 && v > 9 && v < 17 ? -3 : 0) }), plain = paint('white', 5, { color: light('#d8d2d6') }), gold = paint('gold', 5.4, { color: light('#e8a83c') }), cross = (x, y, z, s) => m.beam([x, y, z], [x, y + 3.4 * s, z], 0.4 * s, gold).beam([x - 1 * s, y + 2.2 * s, z], [x + 1 * s, y + 2.2 * s, z], 0.36 * s, gold);
    m.box([-14, 0, -24], [14, 25, 0], white);
    for (let i = 0; i < 4; i++) {
        m.lathe([-10.5 + i * 7, 25, -1], [[3.4, -0.6], [3.4, 0], [2.6, 1.8], [0, 3]], plain, { sides: 14 });
    }
    for (const [x, z, r, h] of [[-9, -5, 2.7, 9], [9, -5, 2.7, 9], [-9, -19, 2.7, 9], [9, -19, 2.7, 9], [0, -12, 4, 13]]) {
        m.lathe([x, 25, z], [[r * 0.72, 0], [r * 0.72, h * 0.85]], white, { sides: 16 }).lathe([x, 25 + h * 0.85, z], onion(r * 1.14, h * 0.95), gold, { sides: 20 });
        cross(x, 25 + h * 1.76, z, r / 3);
    }
    m.lathe([40, 0, -6], [[7, 0], [7, 30], [7.6, 30.4], [7.6, 31.4], [5.8, 31.6], [5.8, 50], [6.4, 50.4], [6.4, 51.4], [4.6, 51.6], [4.6, 63], [5, 63.4]], white, { sides: 8, soft: false }).lathe([40, 63.4, -6], onion(5.2, 15), gold, { sides: 20 });
    cross(40, 77.6, -6, 1.4);
    return m;
}

/** The palace of the Senate with its green dome. */
function senate() {
    const m = new Shape('senate'), yellow = paint('sand', 5, { color: light('#c9a45e'), light: windows({ cell: [4, 6], share: 0.4, seed: 5, colors: ['#ffd488', '#ffc060'] }) }), white = paint('white', 5, { color: light('#d6d0cc') }), green = paint('conifer', 4, { color: light('#4d7a68') });
    m.box([-34, 0, -30], [34, 22, 0], yellow).box([-34.6, 22, -30], [34.6, 23, 0.6], white).box([-34, 23, -29], [34, 27, -1], green, { taper: 5 });
    m.lathe([0, 22, -14], [[12.4, 0], [12.4, 8.4], [13, 8.8], [13, 9.8]], white, { sides: 26 }).lathe([0, 31.8, -14], [[12.2, 0], [11.7, 3], [10, 6.4], [6.8, 9.2], [2.6, 10.8], [0, 11]], green, { sides: 26 });
    return m.limb([0, 42, -14], [0, 62, -14], 0.3, 0.2, paint('steel', 5), 6);
}

/** One of the seven high-rises of the city: steps, spires, thousands of windows. */
function highRise() {
    const m = new Shape('highrise'), stone = paint('stone', 4.6, { color: light('#9c93a0'), light: windows({ cell: [5, 6], share: 0.42, seed: 21, colors: ['#ffd08a', '#ffe6b4', '#ffb764'] }) }), edge = paint('stone', 5, { color: light('#aaa0aa') });
    const block = (x, w, h, z = 0) => m.box([x - w / 2, 0, -w - z], [x + w / 2, h, -z], stone).box([x - w / 2 - 1, h, -w - z - 1], [x + w / 2 + 1, h + 2, 1 - z], edge);
    block(-58, 30, 44);
    block(58, 30, 44);
    block(-34, 30, 74);
    block(34, 30, 74);
    block(0, 46, 118, 4);
    block(0, 32, 142, 10);
    return m.lathe([0, 144, -26], [[12, 0], [9, 10], [4, 16], [2.4, 34], [0.4, 56]], edge, { sides: 8, soft: false });
}

export default {
    name: 'russia',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 34, up: 9, soft: 0.05 },
    lamps: [
        // Warm: floodlights of the towers and lamps of the street
        ...[-18, 4, 22].map((x) => ({ at: [CHURCH[0] + x, 1.5, CHURCH[2] - 32], reach: 74, near: 26, power: 1.25, channel: 0, size: 2 })),
        { at: [TOWER[0] - 8, 3, TOWER[2] - 26], reach: 90, near: 30, power: 1.3, channel: 0, size: 2 },
        { at: [TOWER[0] - 70, 3, TOWER[2] - 22], reach: 50, near: 16, power: 1, channel: 0, size: 2 },
        ...[[-10.4, 27], [12.6, 33], [-13, 52], [17, 60], [-17, 88]].map(([x, d]) => ({ at: [x, 4.7, d], reach: 16, near: 5, power: 1.5, channel: 0, size: 0.3, shadow: d < 40 })),
        // Cold: the discharge
        { at: [TANK.at[0] + 2.6, 4.4, TANK.at[2] - 1.8], reach: 34, near: 7, power: 2.6, channel: 1, size: 0.5 },
        { at: [WRECK.at[0] - 1.6, 2.6, WRECK.at[2] - 2.2], reach: 22, near: 5, power: 2, channel: 1, size: 0.5 },
        // The burning wreck
        { at: [WRECK.at[0] + 0.6, 2.9, WRECK.at[2] - 2.4], reach: 22, near: 5.5, power: 2, channel: 2, size: 0.8 },
    ],
    rays: 5,
    colors: 116,
    lights: { flash: [0, 1, 0, 0] },
    sky: {
        gradient: [[0, '#f2b79a'], [0.07, '#e09a9c'], [0.17, '#a9809f'], [0.3, '#6673ab'], [0.48, '#36569c'], [0.7, '#1e3777'], [1, '#101f4e']],
        bands: 26, brush: 0.12, lean: 0.08, lightFrom: [960, 330],
        stars: { share: 0.0016, to: 150, tones: ['#6d86c4', '#a9bfe8', '#eef4ff'] },
        clouds: [
            { kind: 'streak', seed: 5, from: 40, to: 330, gap: 0.05, wide: 300, high: 24, steps: 8, relief: 1.1, reach: 520, warm: 0.6, base: 0.34, thin: 0.05, tones: ['#1c3270', '#2b4585', '#465c9c', '#6f74aa', '#a583a8', '#db9ba0', '#f6c0a0'] },
            { plane: 'clouds', kind: 'streak', seed: 17, from: 90, to: 330, gap: 0.24, wide: 220, high: 17, steps: 8, relief: 1.3, reach: 480, warm: 0.65, base: 0.32, tones: ['#223b7c', '#374f90', '#5d68a4', '#9a7fa8', '#d6969f', '#f8c6a4'] },
        ],
    },
    mood: {
        key: ['#ffb094', 1.35], zenith: ['#5b7cd0', 0.72], side: ['#6278be', 0.66], ground: ['#7f92d8', 0.42], back: ['#e79aa6', 0.5],
        lamps: [['#ffb04e', 2.7], ['#9fe6ff', 3.4], ['#ff8436', 2.8]], windows: ['#ffc870', 1.15], rim: '#ffd9c4', line: '#0c1438', steps: 30,
        haze: (d, y, x) => {
            const low = Math.exp(-Math.max(0, y - 3) / 26);
            return [clamp((1 - Math.exp(-Math.max(0, d - 26) / 430)) * (0.62 + 0.38 * low)) * 0.92, mix3(NIGHT, DAWN, Math.round(clamp(0.15 + low * 0.45 + (x - 10) / Math.max(120, d) * 0.5) * 8) / 8)];
        },
    },
    build(world) {
        const random = rng(31);
        world.plane = 'city';
        world.put(new Shape('snow').ground(-60, 60, -140, -47.6, 90, 40, hills, SNOW).poly([[-900, -0.05, -120], [900, -0.05, -120], [900, -0.05, -1600], [-900, -0.05, -1600]], SNOW), { reach: 6 });
        world.put(highRise(), { at: [across(1062, 860), 0, 860], yaw: 14, reach: 24, snow: 0.6 });
        world.put(cathedrals(), { at: [across(262, 330), 6, 330], yaw: -8, reach: 12, rim: 0.4, snow: 0.55 });
        world.put(senate(), { at: [across(74, 300), 4, 300], yaw: 5, reach: 12, rim: 0.4, snow: 0.7 });
        world.senate = world.project([across(74, 300), 65, 312]).map(Math.round);
        // Wall and towers
        world.put(wall(200), { at: [TOWER[0] - 200, 0, TOWER[2] + 4], yaw: 0, reach: 6, rim: 0.5, line: 0.25, snow: 0.75 });
        world.put(wall(70), { at: [TOWER[0] + 4, 0, TOWER[2] + 3], yaw: -14, reach: 6, rim: 0.5, line: 0.25, snow: 0.75 });
        const star = world.put(gameModel('CARUS02G'), { at: TOWER, yaw: 270, scale: 3, reach: 9, rim: 0.7, line: 0.3, snow: 0.62, detail: 0.9 });
        world.star = world.project(star.point('lamp')).map(Math.round);
        const small = world.put(gameModel('CARUS02B'), { at: [across(196, 214), 0, 214], yaw: 270, scale: 2.5, reach: 9, rim: 0.6, line: 0.3, snow: 0.62, detail: 0.9 });
        world.smallStar = world.project(small.point('lamp')).map(Math.round);
        for (let i = 0; i < 9; i++) {
            const px = 28 + i * 52 + random() * 14, d = 196 + random() * 8;
            world.put(gameModel(`FIR_${1 + (i % 4)}`), { at: [across(px, d), 0, d], yaw: random() * 360, scale: 1.1 + random() * 0.4, reach: 4, snow: 0.72, rim: 0.3 });
        }
        // Houses on the right
        for (const [px, d, name, yaw, scale] of [[1010, 150, 'CARUS04', 0, 1.5], [1128, 118, 'CARUS05', 90, 1.35], [1290, 92, 'CARUS04', 180, 1.3], [-20, 120, 'CARUS05', 0, 1.2]]) {
            world.put(gameModel(name), { at: [across(px, d), 0, d], yaw, scale, reach: 9, rim: 0.4, line: 0.25, snow: 0.8, detail: 0.8, lamps: 1.05 });
        }
        world.plane = 'church';
        world.put(gameModel('CARUS01'), { at: CHURCH, yaw: 236, scale: 2.4, reach: 8, rim: 0.7, line: 0.35, snow: 0.55, detail: 1 });
        for (const [px, d] of [[640, 122], [668, 128], [884, 124], [914, 119], [940, 126]]) {
            world.put(gameModel(`FIR_${1 + (px % 4)}`), { at: [across(px, d), 0, d], yaw: px, scale: 0.9 + (px % 7) * 0.05, reach: 4, snow: 0.75, rim: 0.3 });
        }
        world.plane = 'square';
        world.put(new Shape('snow').ground(-40, 40, -48, -5, 200, 150, hills, SNOW), { reach: 3 });
        for (const [x, d] of [[-10.4, 27], [12.6, 33], [-13, 52], [17, 60], [-17, 88]]) {
            world.put(gameModel('LT_EUR01'), { at: [x, 0, d], yaw: 20, scale: 1.35, reach: 3, rim: 0.7, line: 0.4, snow: 0.6 });
        }
        world.lights = [[-10.4, 27], [12.6, 33], [-13, 52], [17, 60], [-17, 88]].map(([x, d]) => world.project([x, 4.7, d]).map(Math.round));
        for (const [px, d, name, scale] of [[60, 25, 'FIR_2', 0.95], [150, 34, 'FIR_1', 1], [1196, 27, 'FIR_3', 1], [1120, 38, 'FIR_4', 1.05]]) {
            world.put(gameModel(name), { at: [across(px, d), -0.1, d], yaw: px, scale, reach: 3, snow: 0.72, rim: 0.4, line: 0.2, fine: true });
        }
        const wreck = world.put(gameModel('GTNK', { turn: { turret: 38 }, lift: { barrel: -13 } }), { ...WRECK, at: [WRECK.at[0], -0.25, WRECK.at[2]], roll: 9, pitch: -4, reach: 3, rim: 0.7, line: 0.5, snow: 0.35, gain: 0.55, team: '#39424e' });
        world.wreck = world.project(wreck.placed([-0.6, 2.2, 0])).map(Math.round);
        world.hit = world.project(wreck.placed([1.2, 2.1, 0.4])).map(Math.round);
        world.plane = 'tank';
        const tank = world.put(gameModel('TTNK', { turn: { turret: -6 } }), { ...TANK, reach: 3, rim: 0.95, line: 0.5, fine: true, team: '#b3262a', snow: 0.3 });
        world.coil = world.project(tank.point('muzzle')).map(Math.round);
        world.exhausts = [0, 1].map((i) => world.project(tank.point('exhaust', i)).map(Math.round));
        for (const [px, d, yaw, pose] of [[404, 24.5, 334, 1], [356, 27.5, 340, 5], [440, 31, 336, 3]]) {
            world.put(person('CONS', { clip: 'Walk', pose }), { at: [across(px, d), -0.1, d], yaw, scale: PERSON_SCALE, reach: 2, rim: 0.95, line: 0.5, team: '#a62c2c' });
        }
        world.plane = 'airship';
        const [x, y] = world.placeAt(922, 92, 250);
        world.put(gameModel('ZEP'), { at: [x, y, 250], yaw: 196, scale: 3.6, reach: 10, rim: 0.9, line: 0.35, team: '#a62c2c', haze: 0.34, snow: 0.3 });
    },
    guides: ['city', 'church'],
    points: ({ star, smallStar, senate: flag, coil, hit, wreck, exhausts, lights }) => ({ stars: [star, smallStar], flag, coil, hit, wreck, exhausts, lights }),
    marker: {
        scale: 6.6,
        put(world) {
            world.put(gameModel('TTNK'), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.8, line: 0.7, reach: 3, team: '#b3262a' });
        },
    },
};
