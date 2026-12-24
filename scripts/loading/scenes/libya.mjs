// A demolition truck races out of a sandstorm, Roman ruins in the evening sun.
import { Shape, gameModel, paint } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, fbm, hash, labOfHex, light, mix3, noise2, rng, smooth } from '../lib/math.mjs';

const EYE = 1.75, HORIZON = 326, FOCUS = 820;
const across = (px, d) => ((px - 640) / FOCUS) * d;
const TRUCK = { at: [across(596, 15.6), 0, 15.6], yaw: 336 };
const AIR = labOfHex('#d9c79a'), DUST = labOfHex('#c98d52');
const STONE = light('#dcb888');
const blocks = (u, v) => { const row = Math.floor(v / 0.9), p = u / 1.7 + (row % 2) * 0.5; return (v / 0.9) % 1 < 0.1 || ((p % 1) + 1) % 1 < 0.06 ? -1.1 : (hash(row, Math.floor(p), 3) - 0.5) * 0.9; };
const stone = paint('sand', 5, { color: STONE, pattern: blocks }), smoothStone = paint('sand', 5.2, { color: STONE });

/** Waves of sand: a long slope, a sharp crest, a steep side in shadow. */
const dune = (x, d) => {
    const w = x * 0.017 + d * 0.013 + (fbm(x / 95, d / 80, 5, 3) - 1) * 1.7, saw = w - Math.floor(w), h = saw < 0.74 ? smooth(0, 0.74, saw) : 1 - smooth(0.74, 1, saw);
    return h * (4 + 11 * smooth(90, 260, d)) * smooth(56, 110, d) * (0.6 + 0.4 * hash(Math.floor(w), 2));
};
const sand = (x, z) => dune(x, -z) + 0.22 * (fbm(x / 7, z / 6, 4, 3) - 1);
const track = (x, d) => { const c = Math.cos(TRUCK.yaw * TAU / 360), s = Math.sin(TRUCK.yaw * TAU / 360), p = x - TRUCK.at[0], q = d - TRUCK.at[2], along = p * c + q * s, aside = Math.abs(p * s - q * c + 0.02 * Math.min(0, along + 4) ** 2 * 0.2); return along < 1.6 && Math.abs(aside - 0.95) < 0.24; };
const SAND = paint('sand', 5, {
    color: light('#e2ae68'),
    pattern: (u, v, x, y, d) => (track(x, d) ? -1.1 - (((x * 3.1) % 1 + 1) % 1 < 0.4 ? 0.5 : 0) : 0) + (d < 34 ? (Math.sin(d * 9 + x * 1.6 + noise2(x * 0.5, d * 0.6, 7) * 9) > 0.55 ? -0.34 : 0) : 0) + Math.round((fbm(x / 6, d / 5, 9, 2) - 1) * 3) * 0.18,
});

/** Shaft with flutes, base and a capital of leaves. `cut` = height at which it broke. */
function column(m, [x, y, z], high, r, cut) {
    const flutes = paint('sand', 5, { color: STONE, pattern: (u, v) => (Math.sin((u / r) * 18) < -0.35 ? -1.1 : 0) - (hash(Math.floor(v / 2.1), Math.round(x * 7), 6) < 0.25 ? 0.6 : 0) }), leaves = paint('sand', 5, { color: STONE, pattern: (u, v) => (Math.sin((u / r) * 8 + Math.floor(v * 3.2) * 1.6) * 1.5 - ((v * 3.2) % 1 < 0.25 ? 1 : 0)) });
    m.box([x - r * 1.35, y, z - r * 1.35], [x + r * 1.35, y + 0.34, z + r * 1.35], smoothStone).lathe([x, y + 0.34, z], [[r * 1.26, 0], [r * 1.3, 0.12], [r * 1.12, 0.26], [r * 1.16, 0.36], [r, 0.5]], smoothStone, { sides: 24 });
    if (cut) {
        // Broken at a slant
        return m.lathe([x, y + 0.84, z], [[r, 0], [r * 0.98, cut - 0.5], [r * 0.7, cut + 0.12], [0, cut - 0.05]], flutes, { sides: 24 });
    }
    m.lathe([x, y + 0.84, z], [[r, 0], [r * 0.99, high * 0.33], [r * 0.84, high - 2.1]], flutes, { sides: 24 });
    return m.lathe([x, y + high - 1.26, z], [[r * 0.84, 0], [r * 0.92, 0.06], [r * 0.9, 0.34], [r * 1.06, 0.5], [r, 0.7], [r * 1.42, 1.04], [r * 1.3, 1.08]], leaves, { sides: 24 }).box([x - r * 1.4, y + high - 0.18, z - r * 1.4], [x + r * 1.4, y + high, z + r * 1.4], smoothStone);
}

/** The four-sided arch of Leptis Magna with its broken pediments. */
function arch() {
    const m = new Shape('arch'), relief = paint('sand', 5, { color: STONE, pattern: (u, v) => (v % 2.4 < 0.2 ? 0.8 : Math.round(noise2(u * 1.6, v * 1.5, 5) * 2) * 0.45 - 0.5) }), half = 6.4, open = 3, spring = 7.6, top = 12.6;
    for (let k = 0; k < 4; k++) {
        m.at([0, 0, 0], () => {
            m.box([open, 0, open], [half, top, half], stone);
            const at = (i) => { const a = Math.PI * (1 - i / 16); return [open * Math.cos(a), spring + open * Math.sin(a)]; };
            for (let i = 0; i < 16; i++) {
                const [ax, ay] = at(i), [bx, by] = at(i + 1);
                m.poly([[ax, ay, half], [bx, by, half], [bx, top, half], [ax, top, half]], relief, [[ax, ay], [bx, by], [bx, top], [ax, top]]).poly([[bx, by, half], [ax, ay, half], [ax, ay, open], [bx, by, open]], stone);
                m.poly([[ax * 1.16, spring + (ay - spring) * 1.16, half + 0.16], [ax, ay, half + 0.16], [bx, by, half + 0.16], [bx * 1.16, spring + (by - spring) * 1.16, half + 0.16]], smoothStone);
            }
            for (const s of [-1, 1]) {
                column(m, [s * (half - 0.6), 0, half + 0.9], 11.4, 0.62);
                m.box([s * (half - 0.6) - 0.95, 11.4, half - 0.2], [s * (half - 0.6) + 0.95, 12.6, half + 1.8], stone);
                // Half a gable: its middle is missing
                const x0 = s * (half + 0.5), x1 = s * 2.3;
                m.poly(s < 0 ? [[x0, 12.9, half + 1.2], [x1, 12.9, half + 1.2], [x1, 15, half + 1.2]] : [[x1, 12.9, half + 1.2], [x0, 12.9, half + 1.2], [x1, 15, half + 1.2]], relief, [[0, 0], [4, 0], [4, 2]]).box([Math.min(x1, x1 - s * 0.3), 12.9, half - 0.4], [Math.max(x1, x1 - s * 0.3), 15, half + 1.2], stone);
            }
        }, { yaw: k * 90 });
    }
    m.box([-half - 0.6, top, -half - 0.6], [half + 0.6, top + 0.5, half + 0.6], smoothStone).box([-half + 0.4, top + 0.5, -half + 0.4], [half - 0.4, top + 4.6, half - 0.4], relief).box([-half, top + 4.6, -half], [half, top + 5.2, half], smoothStone);
    return m.box([-2.6, top + 5.2, -3.4], [3.4, top + 6.1, 2.6], stone).box([-1.8, top + 6.1, -1.5], [0.6, top + 6.8, 1.6], stone);
}

export default {
    name: 'libya',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 74, up: 21, soft: 0.03 },
    rays: 5,
    colors: 116,
    sky: {
        gradient: [[0, '#f2dfae'], [0.07, '#dcdcb4'], [0.18, '#a6d0bd'], [0.34, '#69b5b8'], [0.55, '#3a92a6'], [0.78, '#22708f'], [1, '#17527a']],
        bands: 26, brush: 0.1, lean: 0.05, lightFrom: [1240, 120],
        clouds: [
            { kind: 'streak', seed: 9, from: -30, to: 270, gap: 0.34, wide: 300, high: 16, steps: 7, relief: 1, reach: 700, warm: 0.6, base: 0.5, tones: ['#4f9fae', '#86bcb8', '#c2d8c0', '#eee6c2', '#fff4d6'] },
            { plane: 'storm', kind: 'heap', seed: 6, floor: 336, blobs: [[-20, 176, 96], [70, 150, 84], [150, 186, 78], [226, 196, 74], [120, 250, 90], [300, 236, 66], [364, 262, 54], [30, 260, 100], [424, 284, 42], [250, 290, 70], [476, 304, 30], [340, 310, 50], [520, 318, 20], [-60, 240, 110], [186, 142, 50], [16, 96, 48], [214, 246, 62], [170, 230, 60]], size: 46, rough: 0.62, dense: 1.3, dark: 0.3, shade: 1, reach: 900, tones: ['#7d4a30', '#9a5f3a', '#b97a48', '#d49a5c', '#e8bb7a', '#f6d79c', '#ffedc0'], steps: 9, haze: 0.2 },
        ],
    },
    mood: {
        key: ['#ffdc9c', 2.75], zenith: ['#6db4d4', 0.72], side: ['#7fb0c0', 0.62], ground: ['#e2a458', 0.5], back: ['#ffdca0', 0.35],
        lamps: [], windows: ['#ffd488', 1], rim: '#fff3cc', line: '#3b1d18', steps: 30,
        haze: (d, y, x) => { const storm = clamp((-x / Math.max(60, d) + 0.12) * 2.2); return [clamp((1 - Math.exp(-Math.max(0, d - 24) / 380)) * (1 + storm * 0.9) * (0.7 + 0.3 * Math.exp(-y / 24))) * 0.88, mix3(AIR, DUST, Math.round(storm * 8) / 8)]; },
    },
    build(world) {
        const random = rng(5);
        world.plane = 'far';
        world.put(new Shape('dunes').ground(-330, 330, -520, -70, 220, 145, sand, SAND), { reach: 8 });
        for (const [px, d, k, scale] of [[1086, 88, 2, 1.3], [1112, 94, 4, 1.4], [1140, 84, 1, 1.2], [1172, 92, 3, 1.35], [1204, 86, 5, 1.1], [1062, 98, 3, 1.1]]) {
            world.put(gameModel(`PALM_${k}`), { at: [across(px, d), sand(across(px, d), -d), d], yaw: px * 3, scale, reach: 3, rim: 0.4 });
        }
        world.plane = 'ruins';
        world.put(new Shape('sand').ground(-70, 70, -72, -20, 180, 80, sand, SAND), { reach: 5 });
        const at = (px, d, up = 0) => [across(px, d), sand(across(px, d), -d) + up, d];
        world.put(arch(), { at: at(862, 60, -0.5), yaw: 24, reach: 6, rim: 0.6, line: 0.3 });
        const row = new Shape('columns'), places = [[-15.4, 25], [-14.6, 30.6], [-13.8, 36.2], [-13, 41.8], [-12.2, 47.4]];
        places.forEach(([x, d], i) => column(row, [x, sand(x, -d) - 0.4, -d], 9.6, 0.62, i === 2 ? 4.4 : 0));
        for (const [a, b] of [[0, 1], [3, 4]]) {
            const p = places[a], q = places[b], y = sand(p[0], -p[1]) + 9.2;
            row.beam([p[0], y + 0.45, -p[1]], [q[0], y + 0.45, -q[1]], 1.1, stone, 0.9).beam([p[0], y + 1.1, -p[1]], [q[0], y + 1.1, -q[1]], 1.4, smoothStone, 0.36);
        }
        world.put(row, { reach: 4, rim: 0.7, line: 0.35 });
        const right = new Shape('columns');
        [[1010, 33, 9.6, 0], [1080, 30, 9.6, 3.1], [1152, 28, 9.6, 0], [1242, 26, 9.6, 5.6]].forEach(([px, d, high, cut]) => column(right, [...at(px, d, -0.3).slice(0, 2), -d], high, 0.62, cut));
        world.put(right, { reach: 4, rim: 0.7, line: 0.35 });
        world.plane = 'front';
        world.put(new Shape('sand').ground(-24, 24, -21, -3, 220, 90, sand, SAND), { reach: 2.5 });
        // What fell down
        const fallen = new Shape('fallen');
        for (const [px, d, yaw, l, r] of [[250, 17, 20, 2.4, 0.6], [338, 19, -30, 1.5, 0.58], [1120, 13, -12, 2.6, 0.6]]) {
            const [x, y] = at(px, d), a = (yaw * TAU) / 360, side = [Math.cos(a), 0.04, Math.sin(a)];
            fallen.lathe([x, y + r * 0.72, -d], [[0, -l / 2], [r, -l / 2], [r, l / 2], [0, l / 2]], paint('sand', 5, { color: STONE, pattern: (u) => (Math.sin((u / r) * 18) < -0.35 ? -1.1 : 0) }), { sides: 26, axis: side });
        }
        for (let i = 0; i < 46; i++) {
            const d = 8 + random() * 13, x = across(60 + random() * 1180, d), s = 0.06 + random() ** 4 * 0.75;
            if (Math.abs(x - TRUCK.at[0]) > 3.4 || Math.abs(d - TRUCK.at[2]) > 2.4) {
                fallen.at([x, sand(x, -d) - s * 0.15, -d], (m) => m.box([-s * 0.7, 0, -s * 0.5], [s * 0.7, s * 0.7, s * 0.5], stone, { taper: s * 0.06 }), { yaw: random() * 360 });
            }
        }
        world.put(fallen, { reach: 1.6, rim: 0.8, line: 0.4 });
        // A tank of the last war, half buried
        world.put(gameModel('HTNK', { turn: { turret: 32 }, lift: { barrel: -8 } }), { at: at(1022, 22, -0.95), yaw: 214, roll: 11, pitch: 5, reach: 3, rim: 0.8, line: 0.45, team: '#8a7350', gain: 0.9, hazeColor: '#c99a62', haze: 0.34 });
        const mast = new Shape('mast').limb([0, 0, 0], [0, 7.4, 0], 0.07, 0.045, paint('steel', 5), 8).lathe([0, 7.4, 0], [[0, -0.1], [0.13, 0], [0, 0.15]], paint('gold', 6), { sides: 8 }), pole = at(748, 27);
        world.put(mast, { at: pole, reach: 2, rim: 0.8, line: 0.4 });
        world.pole = world.project([pole[0], pole[1] + 7.2, 27]).map(Math.round);
        world.plane = 'truck';
        const truck = world.put(gameModel('TRUCKA', { pack: 'cars' }), { ...TRUCK, at: [TRUCK.at[0], sand(TRUCK.at[0], -TRUCK.at[2]) - 0.05, TRUCK.at[2]], reach: 2.4, rim: 0.9, line: 0.5, fine: true, team: '#3c7a4a' });
        world.wheels = [[-1.7, 0.2, 1], [-1.7, 0.2, -1], [1.5, 0.2, 1]].map((p) => world.project(truck.placed(p)).map(Math.round));
        const bx = across(291, 80);
        world.put(gameModel('TRUCKA', { pack: 'cars' }), { at: [bx, sand(bx, -80), 80], yaw: 340, reach: 2.4, rim: 0.6, line: 0.3, team: '#3c7a4a' });
        world.second = world.project([bx - 2, sand(bx, -80) + 0.3, 80]).map(Math.round);
    },
    guides: ['front'],
    points: ({ wheels, second, pole }) => ({ wheels, second, pole }),
    marker: {
        scale: 7,
        put(world) {
            world.put(gameModel('TRUCKA', { pack: 'cars' }), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.8, line: 0.7, reach: 3, team: '#3c7a4a' });
        },
    },
};
