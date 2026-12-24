// The two armies face to face under the cloud of a nuclear strike. For observers, replays and everybody without a country.
import { PERSON_SCALE, Shape, gameModel, paint, person } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { TAU, clamp, fbm, labOfHex, lerp, light, mix3, noise2, rng, smooth } from '../lib/math.mjs';

const EYE = 1.6, HORIZON = 330, FOCUS = 820;
const across = (px, d) => ((px - 640) / FOCUS) * d;
const LEFT = { at: [across(404, 17.4), 0, 17.4], yaw: 338 }, RIGHT = { at: [across(884, 17.4), 0, 17.4], yaw: 202 };
const COOL = labOfHex('#4a5f92'), HOT = labOfHex('#d8703c'), RED = labOfHex('#7c3440');
const crack = (x, d) => { const p = x + noise2(x * 3.1, d * 2.2, 3) * 0.5, q = d + noise2(x * 2.4, d * 2.9, 4) * 0.7; return noise2(x * 0.3 + 5, d * 0.22, 12) > 0.56 && Math.abs(noise2(p * 0.9 + 7, q * 0.6, 5) - noise2(p * 0.9 + 40, q * 0.6 + 9, 6)) < 0.03; };
const ROAD = paint('asphalt', 3.2, {
    mirror: { ripple: 0.03, long: 20, wide: 110, shine: 1, least: 0.4 }, wet: (x, d) => lerp(0.3, 1, smooth(-0.04, 0.1, fbm(x / 3.6, d / 7, 6.4, 3) - 1)),
    pattern: (u, v, x, y, d) => (Math.abs(x) < 0.16 ? 2.6 - (noise2(x * 9, d * 3, 5) > 0.62 ? 2.4 : 0) : 0) + (d < 46 && crack(x, d) ? -1.6 : 0) + Math.round((fbm(x / 2.4, d / 3, 8, 3) - 1) * 3) * 0.35,
});

export default {
    name: 'duel',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 0, up: 13, soft: 0.1 },
    lamps: [
        // Blue from the left, red from the right
        { at: [LEFT.at[0] - 5.5, 6, 11.5], reach: 24, near: 8.5, power: 1.7, channel: 0, size: 1.4 },
        { at: [RIGHT.at[0] + 5.5, 6, 11.5], reach: 24, near: 8.5, power: 1.7, channel: 1, size: 1.4 },
        ...[[-34, 58], [-52, 84]].map(([x, d]) => ({ at: [x, 9, d - 9], reach: 34, near: 12, power: 1.2, channel: 0, size: 2 })),
        ...[[34, 58], [54, 84]].map(([x, d]) => ({ at: [x, 9, d - 9], reach: 34, near: 12, power: 1.2, channel: 1, size: 2 })),
        { at: [0, 26, 150], reach: 170, near: 50, power: 1.5, channel: 2, size: 12 },
    ],
    rays: 5,
    colors: 118,
    sky: {
        gradient: [[0, '#ffd98a'], [0.06, '#ffb35e'], [0.15, '#e87a48'], [0.28, '#a94650'], [0.45, '#5f3058'], [0.68, '#332452'], [1, '#191a3c']],
        bands: 26, brush: 0.12, lean: 0, lightFrom: [640, 300],
        sun: { x: 640, y: 236, r: 2, flat: 1, color: '#ffe6a0', shade: '#ffe6a0', glow: [[420, '#c65a4a', 0.42], [230, '#f08a4c', 0.5], [120, '#ffc070', 0.6]] },
        clouds: [
            { kind: 'streak', seed: 25, from: -120, to: 316, gap: 0.0, wide: 300, high: 28, steps: 8, relief: 1.2, reach: 470, warm: 0.7, base: 0.36, thin: 0.02, tones: ['#191a38', '#28234a', '#432a54', '#6e3856', '#a84c50', '#e07a4a', '#ffb462'] },
            { plane: 'clouds', kind: 'streak', seed: 41, from: -40, to: 250, gap: 0.2, wide: 220, high: 20, steps: 8, relief: 1.4, reach: 430, warm: 0.65, base: 0.32, tones: ['#1c1c3c', '#30284e', '#543055', '#874254', '#c4604c', '#f59a56'] },
            { plane: 'nuke', kind: 'heap', seed: 4, floor: 338, blobs: [[640, 128, 56], [586, 144, 46], [694, 144, 46], [544, 164, 32], [736, 164, 32], [612, 108, 40], [668, 108, 40], [640, 168, 44], [590, 174, 32], [690, 174, 32]], size: 30, rough: 0.9, dense: 1.2, dark: 0.3, shade: 1.5, sunBehind: 90, back: -0.4, warm: 0.6, lift: 0.1, reach: 260, tones: ['#5a2436', '#8a3438', '#c4533a', '#f08a44', '#ffc168', '#ffe79c', '#fffbe2'], steps: 9 },
            { plane: 'nuke', kind: 'heap', seed: 9, floor: 338, blobs: [[640, 212, 21], [637, 238, 19], [642, 264, 21], [638, 290, 25], [641, 314, 34], [596, 324, 26], [684, 324, 26], [556, 332, 18], [724, 332, 18]], size: 18, rough: 0.9, dense: 1.2, dark: 0.3, shade: 1.5, sunBehind: 90, back: -0.4, warm: 0.7, lift: 0.16, reach: 220, tones: ['#6a2a38', '#a03e3a', '#d8653c', '#f89a4a', '#ffcc74', '#ffeca8', '#fffbe2'], steps: 9 },
        ],
    },
    mood: {
        key: ['#ffb060', 1.7], zenith: ['#5c4a86', 0.6], side: ['#5c4878', 0.56], ground: ['#b06a48', 0.34], back: ['#ff9c58', 0.6],
        lamps: [['#6aaaff', 1.35], ['#ff6448', 1.25], ['#ffb060', 2.1]], windows: ['#ffd07c', 1.05], rim: '#ffdc9c', line: '#0f0c20', steps: 30,
        haze: (d, y, x) => { const side = x / Math.max(40, d); return [clamp((1 - Math.exp(-Math.max(0, d - 22) / 190)) * (0.65 + 0.35 * Math.exp(-y / 34))) * 0.9, mix3(side < 0 ? COOL : RED, HOT, Math.round(clamp(1.05 - Math.abs(side) * 2.1) * 8) / 8)]; },
    },
    build(world) {
        const random = rng(23);
        world.plane = 'far';
        world.put(new Shape('road').poly([[-500, 0, -40], [500, 0, -40], [500, 0, -900], [-500, 0, -900]], ROAD), { reach: 8 });
        // Ruined town under the cloud
        const ruin = new Shape('ruins'), wall = paint('stone', 3.6, { color: light('#7c6470'), pattern: (u, v) => ((u % 3.4) > 1.1 && (u % 3.4) < 2.4 && (v % 3.6) > 1 && (v % 3.6) < 2.8 ? -2.4 : 0) });
        for (let i = 0; i < 54; i++) {
            const d = 170 + random() * 90, x = (random() - 0.5) * 330, w = 8 + random() * 13, h = 7 + random() ** 1.6 * 27 * (Math.abs(x) > 26 ? 1 : 0.4);
            ruin.box([x, 0, -d - 9], [x + w, h * 0.72, -d], wall);
            for (let k = 0; k < 5; k++) {
                ruin.box([x + (k * w) / 5, h * 0.7, -d - 5], [x + ((k + 1) * w) / 5, h * (0.74 + random() * 0.32), -d], wall);
            }
        }
        world.put(ruin, { reach: 9 });
        world.plane = 'bases';
        for (const [name, px, d, yaw, scale, team] of [['GAAIRC', 40, 66, 300, 1.1, '#3f74d8'], ['GAPOWR', 214, 82, 310, 1.15, '#3f74d8'], ['GAPILL', 306, 52, 320, 1, '#3f74d8'], ['NARADR', 1226, 66, 230, 1.15, '#c8302a'], ['NAPOWR', 1070, 84, 240, 1.15, '#c8302a'], ['NATSLA', 976, 54, 230, 1.1, '#c8302a'], ['NATSLA', 1146, 46, 230, 1.1, '#c8302a']]) {
            const thing = world.put(gameModel(name), { at: [across(px, d), 0, d], yaw, scale, reach: 6, rim: 0.7, line: 0.3, team });
            if (name === 'NATSLA') {
                (world.coils ??= []).push(world.project(thing.placed([0, 9.2, 0])).map(Math.round));
            }
        }
        world.plane = 'front';
        world.put(new Shape('road').poly([[-60, 0, -3], [60, 0, -3], [60, 0, -42], [-60, 0, -42]], ROAD), { reach: 3 });
        const beam = paint('gun', 3.6, { pattern: (u, v) => (v % 0.5 < 0.1 ? 1 : 0) }), hedgehog = new Shape('hedgehog');
        for (const [a, b] of [[[-0.9, 0, -0.5], [0.9, 1.5, 0.5]], [[0.8, 0, -0.7], [-0.8, 1.5, 0.6]], [[0, 0, 0.95], [0, 1.5, -0.85]]]) {
            hedgehog.beam(a, b, 0.2, beam);
        }
        for (const [px, d, yaw] of [[596, 33, 10], [690, 35, 60], [640, 40, 35], [540, 38, 80], [748, 41, 20]]) {
            world.put(hedgehog, { at: [across(px, d), 0, d], yaw, scale: 1.2, reach: 2, rim: 0.9, line: 0.4 });
        }
        for (const [px, d, yaw, name, clip, pose, team] of [[236, 19.6, 330, 'GGI', 'Guard', 0, '#3f74d8'], [262, 25, 340, 'GI', 'Walk', 2, '#3f74d8'], [186, 24, 336, 'GI', 'Ready', 0, '#3f74d8'], [204, 17.6, 340, 'GI', 'Guard', 0, '#3f74d8'], [1050, 19.6, 210, 'CONS', 'Guard', 0, '#c8302a'], [1022, 25, 200, 'CONS', 'Walk', 3, '#c8302a'], [1100, 24, 204, 'CONS', 'Ready', 0, '#c8302a'], [1080, 17.6, 200, 'CONS', 'Guard', 0, '#c8302a']]) {
            world.put(person(name, { clip, pose }), { at: [across(px, d), 0, d], yaw, scale: PERSON_SCALE, reach: 2, rim: 0.95, line: 0.5, team });
        }
        const mast = new Shape('mast').limb([0, 0, 0], [0, 8.6, 0], 0.08, 0.05, paint('steel', 5), 8).lathe([0, 8.6, 0], [[0, -0.1], [0.14, 0], [0, 0.16]], paint('gold', 6), { sides: 8 });
        world.masts = [[318, 27], [962, 27]].map(([px, d]) => { world.put(mast, { at: [across(px, d), 0, d], reach: 2, rim: 0.9, line: 0.4 }); return world.project([across(px, d), 8.4, d]).map(Math.round); });
        for (const [px, d, yaw] of [[30, 19, 70], [80, 18, 80], [1200, 18, 100], [1250, 19, 110]]) {
            world.put(gameModel('GASAND_5'), { at: [across(px, d), 0, d], yaw, reach: 2, rim: 0.8, line: 0.4 });
        }
        world.plane = 'left';
        const a = world.put(gameModel('GTNK', { lift: { barrel: 1 } }), { ...LEFT, reach: 3, rim: 0.95, line: 0.5, fine: true, team: '#3f74d8' });
        world.plane = 'right';
        const b = world.put(gameModel('HTNK', { lift: { barrel: 1 } }), { ...RIGHT, reach: 3, rim: 0.95, line: 0.5, fine: true, team: '#c8302a' });
        world.exhausts = [a, b].map((tank) => world.project(tank.point('exhaust', 0)).map(Math.round));
    },
    guides: ['far', 'front'],
    points: ({ masts, exhausts, coils }) => ({ masts, exhausts, coils }),
    marker: {
        scale: 6.6,
        put(world) {
            world.put(gameModel('GTNK'), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.8, line: 0.7, reach: 3, team: '#3f74d8' });
        },
    },
};
