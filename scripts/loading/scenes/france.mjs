// The grand cannon on a bastion above Paris, a minute before the sun is gone.
import { PERSON_SCALE, Shape, gameModel, paint, person } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { clamp, labOfHex, lerp, mix3, noise2, rng, smooth } from '../lib/math.mjs';

const EYE = 48.7, TERRACE = 45, SUN = [498, 348], TOWER = [512, 1240];
/** Street lamps on the bastion: right, distance. */
const LAMPS = [[-6.9, 24.2], [21, 40]], LAMP_HIGH = 5.15;
/** Height of the flagpole on the bastion. */
const POLE = 11.6;
const FAR = labOfHex('#a8648a'), WARM = labOfHex('#ffb077');

/** The tower in its real proportions: four lattice legs that lean together on three decks. */
function eiffelTower() {
    const m = new Shape('tower'), iron = paint('wood', 2.6), deck = paint('wood', 3.2), lamp = paint('gold', 6, { glow: 1 });
    const outer = [[0, 62.5], [18, 52], [38, 42.6], [57, 35.4], [80, 28.4], [115, 20.4], [150, 14.6], [190, 9.8], [235, 6.4], [276, 4.6]];
    const thick = [[0, 25.5], [18, 23], [38, 20], [57, 17.4], [80, 14.6], [115, 11.4], [150, 9.6], [190, 9.8]];
    const at = (list, h) => {
        let i = 1;
        while (i < list.length - 1 && h > list[i][0]) i++;
        const [a, b] = [list[i - 1], list[i]];
        return lerp(a[1], b[1], clamp((h - a[0]) / (b[0] - a[0])));
    };
    const levels = [];
    for (let h = 0; h < 190; h += clamp(17.5 - h * 0.045, 9, 18)) levels.push(h);
    levels.push(190);
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const corner = (h, i, j) => { const o = at(outer, h), t = at(thick, h); return [sx * (o - i * t), h, sz * (o - j * t)]; };
            for (let k = 1; k < levels.length; k++) {
                const [a, b] = [levels[k - 1], levels[k]], w = a < 57 ? 3 : a < 115 ? 2.6 : 2.1;
                for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) m.beam(corner(a, i, j), corner(b, i, j), w, iron);
                // Only the outer sides carry crosses: seen from here, those of the inner ones would run into them.
                for (const [p, q] of [[[0, 0], [1, 0]], [[0, 0], [0, 1]]]) {
                    m.beam(corner(a, ...p), corner(b, ...q), w * 0.56, iron).beam(corner(a, ...q), corner(b, ...p), w * 0.56, iron).beam(corner(b, ...p), corner(b, ...q), w * 0.7, iron);
                }
            }
        }
    }
    for (let h = 190; h < 276; h += 8.6) {
        const top = Math.min(276, h + 8.6), [a, b] = [at(outer, h), at(outer, top)];
        for (const [i, j, p, q] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
            m.beam([i * a, h, j * a], [i * b, top, j * b], 1.7, iron).beam([i * a, h, j * a], [p * b, top, q * b], 0.9, iron).beam([p * a, h, q * a], [i * b, top, j * b], 0.9, iron).beam([i * b, top, j * b], [p * b, top, q * b], 0.9, iron);
        }
    }
    // Arches between the legs
    for (const along of [true, false]) {
        for (const s of [-1, 1]) {
            const p = (a, r) => { const u = Math.cos(a) * r, y = 6 + Math.sin(a) * (r + 6), o = s * (at(outer, clamp(y, 0, 57)) - 1); return along ? [u, y, o] : [o, y, u]; };
            for (let i = 0; i < 18; i++) {
                const [a, b] = [Math.PI * (i / 18), Math.PI * ((i + 1) / 18)];
                m.beam(p(a, 37), p(b, 37), 1.8, iron).beam(p(a, 41), p(b, 41), 1.4, iron).beam(p(a, 37), p(b, 41), 0.8, iron);
            }
        }
    }
    const platform = (h, r, high, windows) => {
        m.box([-r, h, -r], [r, h + high, r], deck).box([-r - 1.6, h + high, -r - 1.6], [r + 1.6, h + high + 1.4, r + 1.6], iron);
        for (let i = 0; i < windows; i++) {
            const x = -r + (2 * r * (i + 0.5)) / windows;
            m.box([x - 0.9, h + 1.2, r], [x + 0.9, h + high - 1.2, r + 0.3], lamp).box([r, h + 1.2, x - 0.9], [r + 0.3, h + high - 1.2, x + 0.9], lamp);
        }
    };
    platform(55, 36, 6, 14);
    platform(113, 21, 5, 8);
    platform(274, 7.5, 6, 3);
    m.box([-4, 280, -4], [4, 290, 4], deck, { taper: 1.2 }).lathe([0, 290, 0], [[3.6, 0], [3.2, 3], [1.4, 6]], deck, { sides: 8 }).beam([0, 294, 0], [0, 330, 0], 1.8, iron);
    return m.box([-1.2, 296, -1.2], [1.2, 299, 1.2], lamp);
}

/** Stone bridge along x with arches of the given width, lamps on its piers. */
function bridge(long, arches, high = 13) {
    const m = new Shape('bridge'), stone = paint('sand', 4), rail = paint('sand', 5), lamp = paint('gold', 7, { glow: 1 }), span = long / arches, deep = 11;
    m.box([-long / 2, high - 2.4, -deep], [long / 2, high, deep], stone, { top: paint('asphalt', 4) }).box([-long / 2, high, deep - 0.8], [long / 2, high + 1.6, deep], rail);
    for (let i = 0; i <= arches; i++) {
        const x = -long / 2 + i * span;
        m.box([x - 2.4, -3, -deep - 1.5], [x + 2.4, high - 2, deep + 1.5], stone);
        m.beam([x, high, deep - 0.4], [x, high + 7, deep - 0.4], 0.7, paint('gun', 2)).box([x - 0.8, high + 7, deep - 1.2], [x + 0.8, high + 8.8, deep + 0.4], lamp);
        if (i === arches) continue;
        for (let k = 0; k < 10; k++) {
            const [a, b] = [Math.PI * (k / 10), Math.PI * ((k + 1) / 10)], r = span / 2 - 2.4, c = x + span / 2, y = (q) => Math.sin(q) * (high - 4);
            m.poly([[c - Math.cos(a) * r, y(a), deep], [c - Math.cos(b) * r, y(b), deep], [c - Math.cos(b) * r, high - 2, deep], [c - Math.cos(a) * r, high - 2, deep]].reverse(), stone);
            m.poly([[c - Math.cos(a) * r, y(a), deep], [c - Math.cos(b) * r, y(b), deep], [c - Math.cos(b) * r, y(b), -deep], [c - Math.cos(a) * r, y(a), -deep]], stone);
        }
    }
    return m;
}

/** Middle of the river as seen in the picture, and half its width in metres. */
const river = (d) => {
    const px = lerp(330, 494, smooth(180, 980, d));
    return [((px - 640) / 820) * d, 78];
};

export default {
    name: 'france',
    size: [1280, 592],
    camera: { x: 640, horizon: 366, focus: 820, eye: EYE },
    sun: { side: -74, up: 15, soft: 0.03 },
    get lamps() {
        return [
            ...LAMPS.map(([x, d]) => ({ at: [x, TERRACE + LAMP_HIGH, d], reach: 14, power: 2.2, near: 2.4, channel: 0, shadow: false })),
            { at: gunPoint(BARREL, 'muzzle').map((v, i) => v + [-1.5, 0.6, 0][i]), reach: 60, power: 3.2, near: 11, channel: 1, size: 2 },
        ];
    },
    rays: 5,
    colors: 112,
    sky: {
        gradient: [[0, '#ffe9a6'], [0.08, '#ffc978'], [0.2, '#fd9c5e'], [0.34, '#e2706a'], [0.48, '#a9527f'], [0.64, '#6a4288'], [0.82, '#3b3273'], [1, '#222055']],
        bands: 24, brush: 0.085, lean: 0.2,
        sun: { x: SUN[0], y: SUN[1], r: 50, flat: 1.5, color: '#fffbe0', shade: '#ffe08c', glow: [[520, '#ff9450', 0.42], [260, '#ffb95e', 0.6], [110, '#ffe7a4', 0.7]] },
        clouds: [
            { kind: 'veil', seed: 4, from: 0, to: 218, gap: 0.1, wide: 250, high: 13, slant: -0.12, tones: ['#54407f', '#8f508c', '#d5728a', '#ffa67e'], solid: 0.8, reach: 760 },
            { plane: 'clouds', kind: 'heap', seed: 7, floor: 316, blobs: [[812, 262, 46], [866, 226, 62], [918, 188, 66], [968, 166, 58], [1010, 198, 70], [1070, 224, 74], [1130, 252, 62], [1190, 238, 58], [1250, 262, 52], [1296, 226, 60], [900, 280, 48], [980, 272, 60], [1060, 284, 54]], size: 52, rough: 1.0, dense: 0.8, dark: 0.36, shade: 1.7, sunBehind: 120, back: -0.5, warm: 0.42, lift: 0.1, reach: 760, tones: ['#4a3b76', '#5f447e', '#7f4e86', '#a95a86', '#d4707f', '#f79273', '#ffc184', '#ffe8b4'], haze: 0.3, tall: 180 },
            { plane: 'clouds', kind: 'heap', seed: 21, floor: 304, blobs: [[-20, 262, 44], [36, 238, 52], [92, 256, 46], [140, 272, 34]], size: 44, rough: 1.0, dense: 0.8, dark: 0.36, shade: 1.6, sunBehind: 120, back: -0.5, warm: 0.5, lift: 0.1, reach: 620, tones: ['#54407c', '#754a82', '#a35786', '#d8707d', '#f99a72', '#ffc987', '#ffeab4'], haze: 0.3, tall: 110 },
            { plane: 'streaks', kind: 'streak', seed: 2, from: 236, to: 360, gap: 0.2, wide: 180, high: 6.5, tones: ['#5b3f7b', '#8d4f82', '#c9667c', '#f48b6c', '#ffbf78', '#ffe9b0'], warm: 0.6, base: 0.26 },
        ],
    },
    mood: {
        key: ['#ffa862', 4.4], zenith: ['#5a62b8', 0.5], side: ['#6d68b4', 0.34], ground: ['#5a3a5c', 0.22], back: ['#ff8f52', 0.5],
        lamps: [['#ffb45c', 1], ['#ffd08a', 1.6]], windows: ['#ffc86a', 1.1], rim: '#ffdc9c', line: '#171430', steps: 30,
        haze: (d, y, x) => {
            const near = clamp(1 - Math.abs(640 + (820 * x) / d - SUN[0]) / 620);
            return [clamp(1 - Math.exp(-Math.max(0, d - 120) / 1050)), mix3(FAR, WARM, Math.round(near * 8) / 8)];
        },
    },
    build(world) {
        world.plane = 'city';
        const random = rng(12), pick = (list) => list[Math.floor(random() * list.length)];
        const land = new Shape('land'), water = paint('teal', 3, { mirror: { ripple: 0.011, long: 30, wide: 1500, deep: '#33305f', shine: 0.94 } });
        land.poly([[-4000, 0, -90], [4000, 0, -90], [4000, 0, -9000], [-4000, 0, -9000]], paint('stone', 1.8));
        for (let d = 120; d < 1160; d += 40) {
            const [a, wa] = river(d), [b, wb] = river(d + 40);
            land.poly([[a - wa, 0.4, -d], [a + wa, 0.4, -d], [b + wb, 0.4, -d - 40], [b - wb, 0.4, -d - 40]], water);
        }
        world.put(land, { reach: 30 });
        // Houses, street by street, with trees along the river
        const houses = ['CAPARS10', 'CAPARS13', 'CAPARS14', 'CAPARS02', 'CAPARS08', 'CAPARS09'].map((n) => gameModel(n, { core: true })), trees = ['TREE01', 'OAK_1', 'OAK_2', 'TREE09'].map((n) => gameModel(n));
        const [towerPx, towerD] = TOWER, towerX = ((towerPx - 640) / 820) * towerD;
        for (let d = 170; d < 1700; d += d < 700 ? 46 : 58) {
            const half = 0.8 * d + 40;
            for (let x = -half; x < half; x += 50) {
                const px = x + (random() - 0.5) * 10, pd = d + (random() - 0.5) * 12, [r, w] = river(Math.min(pd, 1160));
                if ((pd < 1200 && Math.abs(px - r) < w + 30) || (Math.abs(px - towerX) < 130 && Math.abs(pd - towerD) < 140)) continue;
                world.put(pick(houses), { at: [px, 0, pd], yaw: Math.floor(random() * 4) * 90 + 14, scale: 1.55 + random() * 0.6, reach: 14, lamps: 1.15 });
            }
            if (d < 1160) {
                const [r, w] = river(d);
                for (const s of [-1, 1]) for (const k of [0, 22]) world.put(pick(trees), { at: [r + s * (w + 8), 0, d + k + random() * 8], yaw: random() * 360, scale: 1.4 + random() * 0.5, reach: 6 });
            }
        }
        for (let i = 0; i < 26; i++) world.put(pick(trees), { at: [towerX + (random() - 0.5) * 240, 0, towerD - 60 - random() * 40], scale: 1.6 + random() * 0.7, reach: 6 });
        for (const d of [610, 900]) world.put(bridge(176, d < 700 ? 5 : 6), { at: [river(d)[0], 0, d], yaw: 5, reach: 10, line: 0.4 });
        world.put(gameModel('CAPARS12'), { at: [-560, 0, 1010], yaw: -20, scale: 2.6, reach: 12 });
        world.put(gameModel('CAPARS11'), { at: [260, 0, 1300], yaw: 40, scale: 3.4, reach: 12 });
        world.put(eiffelTower(), { at: [towerX, 0, towerD], yaw: 32, reach: 24, soft: true, haze: 0.3, hazeColor: '#c2688a' });
        const hills = new Shape('hills'), ridge = (px) => 26 + 74 * Math.exp(-(((px - 640) / 60) ** 2)) + 46 * Math.exp(-(((px - 180) / 150) ** 2)) + 34 * Math.exp(-(((px - 1130) / 210) ** 2)) + noise2(px / 40, 1) * 14;
        for (let px = -40; px < 1320; px += 8) {
            const at = (p, h) => [((p - 640) / 820) * 4600, h, -4600];
            hills.poly([at(px, 0), at(px + 8, 0), at(px + 8, 48 + ridge(px + 8)), at(px, 48 + ridge(px))], paint('conifer', 3));
        }
        world.put(hills, { reach: 1, haze: 0.8, hazeColor: '#c9768a' });
        const church = new Shape('church'), white = paint('cream', 6), dome = (x, r, h, z = 0) => church.lathe([x, h, z], [[r, 0], [r, r * 0.6], [r * 0.95, r * 1.2], [r * 0.6, r * 1.9], [r * 0.18, r * 2.3], [r * 0.1, r * 2.9]], white, { sides: 10 });
        church.box([-24, 0, -20], [24, 26, 20], white);
        dome(0, 11, 26);
        for (const s of [-1, 1]) dome(s * 17, 5.5, 24, 12);
        world.put(church, { at: [((640 - 640) / 820) * 4500, 134, 4500], scale: 1.5, reach: 20, haze: 0.62, hazeColor: '#e08d8c' });
        bastion(world);
    },
    marker: {
        scale: 17,
        put(world) {
            const m = new Shape('marker');
            shell(m, -0.98, 0, { lying: true });
            world.put(m, { at: [0, 0, MARKER_FAR], rim: 0.9, line: 0.5, reach: 2 });
        },
    },
    guides: ['city', 'front'],
    lights: { flash: [0, 1, 0, 0] },
    points(world) {
        const at = (p) => world.project(p).map((v) => Math.round(v * 10) / 10), muzzle = gunPoint(BARREL, 'muzzle');
        return {
            muzzle: at(muzzle), back: at(gunPoint({ ...BARREL, slide: { barrel: -1 } }, 'muzzle')),
            lamps: LAMPS.map(([x, d]) => at([x, TERRACE + LAMP_HIGH, d])), pole: at([15.6, TERRACE + POLE, 33]),
        };
    },
};

/** Where a named place of the gun lies in the world. */
function gunPoint(options, name) {
    const [x, y, z] = gameModel('GTGCAN', options).points[name][0], c = Math.cos((GUN.yaw * Math.PI) / 180), s = Math.sin((GUN.yaw * Math.PI) / 180);
    return [GUN.at[0] + x * c + z * s, GUN.at[1] + y, GUN.at[2] + x * s - z * c];
}
const NEAR = { reach: 4, rim: 0.9, line: 0.8, fine: true, team: '#2c62d6' };
const BARREL = { lift: { barrel: 27 }, stretch: { barrel: [1.42, 1.22, 1.22] } }, GUN = { ...NEAR, at: [9.6, TERRACE, 27.5], yaw: 168, detail: 1 };

/** Shell of the great calibre, standing on its base. */
function shell(m, x, z, { high = 1.75, lying = false } = {}) {
    const r = high * 0.17, brass = paint('gold', 4.2), steel = paint('steel', 3.4), band = paint('red', 4.4), axis = lying ? [1, 0, 0.16] : undefined, y = lying ? r : 0;
    m.lathe([x, y, z], [[0, 0], [r * 1.12, 0], [r * 1.12, 0.06], [r, 0.08], [r, high * 0.55]], brass, { sides: 12, axis });
    m.lathe([x, y, z], [[r, high * 0.55], [r * 0.98, high * 0.6]], band, { sides: 12, axis });
    m.lathe([x, y, z], [[r * 0.98, high * 0.6], [r * 0.92, high * 0.74], [r * 0.62, high * 0.9], [r * 0.2, high]], steel, { sides: 12, axis });
}

function bastion(world) {
    world.plane = 'front';
    const joints = (long, deep) => (u, v, x, y, d) => {
        const row = Math.floor(d / deep), at = x / long + (row % 2) * 0.5 + 400;
        return noise2(Math.floor(at) * 3.1, row * 2.7) * 1.3 + ((d / deep) % 1 < 0.1 || at % 1 < 0.06 ? -1.4 : 0) + noise2(x * 0.5, d * 0.5) * 0.8;
    };
    const floor = paint('stone', 2.1, { pattern: joints(0.85, 0.6) }), puddle = paint('teal', 1, { mirror: { ripple: 0.0014, long: 40, wide: 400, deep: '#1b1936', shine: 0.86 } });
    const wall = paint('stone', 3.4, { pattern: (u, v) => { const row = Math.floor(v / 0.36), c = u / 0.9 + (row % 2) * 0.5; return noise2(Math.floor(c) * 2.3, row * 1.9) * 1.3 + ((v / 0.36) % 1 < 0.13 || (c + 90) % 1 < 0.06 ? -1.3 : 0); } });
    const m = new Shape('bastion'), wet = (x, z) => noise2(x / 5.2, z / 2.6, 4) * 0.7 + noise2(x / 1.9, z / 1.1, 7) * 0.3 > 0.17;
    const edge = [[-44, 21], [-20, 23.4], [1.2, 27.2], [2.6, 46], [70, 56]];
    const border = (x) => { let i = 1; while (i < edge.length - 1 && x > edge[i][0]) i++; const [a, b] = [edge[i - 1], edge[i]]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); };
    for (let z = 3; z < 60; z += z < 18 ? 0.25 : 0.4) {
        const size = z < 18 ? 0.25 : 0.4, half = 0.85 * z + 4;
        for (let x = -half; x < half; x += size) {
            if (z < border(x)) m.poly([[x, TERRACE, -z], [x + size, TERRACE, -z], [x + size, TERRACE, -z - size], [x, TERRACE, -z - size]], wet(x, z) ? puddle : floor);
        }
    }
    // Parapet with merlons along the edge
    for (let i = 1; i < edge.length; i++) {
        const [a, b] = [edge[i - 1], edge[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        m.at([a[0], TERRACE, -a[1]], () => {
            m.box([0, 0, -0.45], [long, 0.62, 0.45], wall, { top: paint('stone', 5) });
            for (let x = 0.5; x < long - 1.5; x += 3.6) m.box([x, 0.62, -0.42], [x + 1.5, 1.2, 0.42], wall, { top: paint('stone', 5.4) });
        }, { yaw: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI });
    }
    world.put(m, { reach: 5, line: 0.5, rim: 0.7 });
    // A tower of the fort stands out of sight and throws its shade over the foreground.
    world.put(new Shape('shade').box([-30, 0, -0.5], [30, 40, 0.5], paint('stone', 3)), { at: [-34, TERRACE, 6], yaw: 96, hidden: true });
    world.put(gameModel('CAFRFGL', { only: ['body'] }), { ...NEAR, at: [15.6, TERRACE, 33], scale: POLE / 10.48, gain: 0.62 });
    // Ammunition
    const ammo = new Shape('ammo');
    for (const [x, z] of [[0, 0], [0.75, 0.1], [1.5, -0.05], [0.4, 0.7], [1.15, 0.75]]) shell(ammo, x, z);
    ammo.box([-0.5, -0.02, -0.5], [2, 0.1, 1.2], paint('wood', 4));
    ammo.at([-2.6, 0, 1.6], (q) => { shell(q, 0, 0, { lying: true }); shell(q, 0.4, 0.75, { lying: true }); });
    world.put(ammo, { ...NEAR, at: [1.4, TERRACE, 22.5], yaw: 12 });
    for (const [name, x, d, yaw] of [['CRAT02', 16.4, 22.5, 20], ['CRAT03', 18.6, 24, -12], ['CRAT0B', 17.4, 21, 70], ['DRUM02', 14.6, 20.6, 0]]) world.put(gameModel(name, { pack: 'props' }), { ...NEAR, at: [x, TERRACE, d], yaw });
    for (const [x, d, yaw] of [[4.4, 40, -4], [-1.6, 27.4, -10], [-6.6, 26.4, -10]]) world.put(gameModel('GASAND_10', { pack: 'walls' }), { ...NEAR, at: [x, TERRACE, d], yaw, scale: 1.05 });
    // Crew
    const crew = (name, options, at, yaw) => world.put(person(name, options), { ...NEAR, at: [at[0], TERRACE, at[1]], yaw, scale: PERSON_SCALE });
    crew('GI', { without: ['weapon'], bend: { armL: [34, 0, 158], foreL: [0, 0, 10], armR: [-10, 0, -8], foreR: [0, 0, 24] } }, [-1.1, 23.4], 164);
    crew('ENGINEER', { clip: 'Cheer', pose: 4, without: ['weapon'] }, [4.6, 20.6], 130);
    crew('GI', { without: ['weapon'], bend: { armR: [-24, 0, 62], foreR: [0, 0, 96], armL: [24, 0, 62], foreL: [0, 0, 96] } }, [-5.3, 24.6], 118);
    crew('GI', { clip: 'Guard', pose: 2 }, [-3.9, 25], 104);
    crew('GI', { clip: 'Guard', pose: 2 }, [15.4, 24.6], 190);
    for (const [x, d] of LAMPS) world.put(gameModel('LT_EUR01', { pack: 'props' }), { ...NEAR, at: [x, TERRACE, d], scale: 1.12 });
    // The barrel lies between the bastion and the turret, so that it can run back into it.
    for (const [plane, parts] of [['barrel', { only: ['barrel'] }], ['gun', { without: ['barrel'] }]]) {
        world.plane = plane;
        world.put(gameModel('GTGCAN', { ...parts, ...BARREL }), GUN);
    }
}
