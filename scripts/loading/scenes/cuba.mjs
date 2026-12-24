// Storm over the seawall of Havana: an old car, a man with a pack, waves over the wall.
import { PERSON_SCALE, Shape, gameModel, paint, person } from '../lib/meshes.mjs';
import { MARKER_FAR } from '../lib/paint.mjs';
import { DEGREE, TAU, clamp, fbm, hash, labOfHex, lerp, light, mix3, noise2, rng, smooth } from '../lib/math.mjs';

const EYE = 2.05, HORIZON = 322, FOCUS = 820;
const across = (px, d) => ((px - 640) / FOCUS) * d;
const CAR = { at: [across(574, 13.6), 0, 13.6], yaw: 208 }, WALL = 7.4, SEA = -2.6;
const RAIN = labOfHex('#4b6076'), LIGHT = labOfHex('#c9a17c');
const wet = (x, d) => (x > WALL - 4.4 ? 0.75 : lerp(0.35, 1, smooth(-0.1, 0.12, fbm(x / 3, d / 6, 5.1, 3) - 1)));
const ROAD = paint('asphalt', 3, {
    mirror: { ripple: 0.04, long: 20, wide: 120, shine: 0.95, least: 0.3 }, wet,
    pattern: (u, v, x, y, d) => (Math.abs(x + 3.4) < 0.09 && (d / 5.2) % 1 < 0.55 ? 3 : 0) + Math.round(noise2(x * 0.8, d * 0.5, 8) * 2) * 0.35,
});

/** A cruiser of the fifties with fins, two colours and a lot of chrome. It looks to the right, 5.2 metres. */
function cruiser() {
    const m = new Shape('cruiser'), sea = light('#2fa9a4'), body = paint('teal', 5, { color: sea }), cream = paint('white', 5.4, { color: light('#efe6cf') }), chrome = paint('steel', 6, { color: light('#cfd8e0'), pattern: (u, v, x, y, d, n) => (n[1] > 0.3 ? 1.2 : n[1] < -0.2 ? -1.8 : 0) }), dark = paint('ink', 1.4), glass = paint('glass', 3, { color: light('#39566a'), pattern: (u, v) => ((u + v * 0.8) % 1.1 < 0.3 ? 1.4 : 0) });
    const lens = paint('cream', 7, { glow: 1, color: light('#fff6d0') }), tail = paint('red', 5, { glow: 0.9, color: light('#ff4030') }), tyre = paint('ink', 1.8), white = paint('white', 6, { color: light('#e8e4d8') });
    const half = (x) => 0.93 - 0.1 * smooth(1.7, 2.6, x) - 0.08 * smooth(1.6, 2.6, -x), top = (x) => (x > 0.55 ? lerp(1.0, 0.9, smooth(0.7, 2.6, x)) : lerp(0.99, 0.94, smooth(1.2, 2.6, -x)));
    const at = (u, v) => {
        const x = -2.58 + 5.16 * u, end = Math.max(0, Math.abs(x) - 2.38) / 0.2, w = half(x) * (1 - 0.1 * end * end), a = Math.PI * v, c = Math.cos(a), s = Math.sin(a);
        return [x, 0.3 + (top(x) - 0.3) * (1 - 0.08 * end * end) * Math.abs(s) ** 0.32, w * Math.sign(c) * Math.abs(c) ** 0.3];
    };
    // Cream flash along the side, colour above and below it
    m.skin(at, 60, 44, (u, v) => { const [x, y, z] = at(u, v), line = 0.7 - 0.05 * x; return Math.abs(z) > 0.6 && x < 1.3 && y < line && y > line - 0.05 - 0.14 * smooth(1.3, -1.4, x) ? cream : body; });
    for (const s of [-1, 1]) {
        const cap = [];
        for (let i = 0; i <= 20; i++) {
            cap.push(at(s > 0 ? 1 : 0, s > 0 ? i / 20 : 1 - i / 20));
        }
        m.poly(cap, body);
    }
    // Roof with thin pillars
    const roof = (y, k) => [[-1.42 + k * 0.42, y], [0.78 - k * 0.62, y]], z = (k) => 0.82 - k * 0.12;
    const [a0, b0] = roof(0.97, 0), [a1, b1] = roof(1.4, 1);
    for (const s of [-1, 1]) {
        const side = [[...a0, s * z(0)], [...b0, s * z(0)], [...b1, s * z(1)], [...a1, s * z(1)]];
        m.poly(s > 0 ? side : [...side].reverse(), glass, (s > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]).map((i) => [side[i][0], side[i][1]]));
        for (const t of [0, 0.36, 0.62, 1]) {
            const p = [lerp(a0[0], b0[0], t), 0.97, s * (z(0) + 0.005)], q = [lerp(a1[0], b1[0], t), 1.4, s * (z(1) + 0.005)];
            m.beam(p, q, t === 0.36 ? 0.05 : 0.07, t === 0 ? cream : chrome);
        }
        m.beam([...a0, s * (z(0) + 0.02)], [...b0, s * (z(0) + 0.02)], 0.035, chrome);
    }
    m.poly([[...b0, z(0)], [...b0, -z(0)], [...b1, -z(1)], [...b1, z(1)]], glass, [[0, 0], [1.6, 0], [1.4, 0.6], [0.1, 0.6]]).poly([[...a0, -z(0)], [...a0, z(0)], [...a1, z(1)], [...a1, -z(1)]], glass, [[0, 0], [1.6, 0], [1.4, 0.6], [0.1, 0.6]]);
    m.skin((u, v) => { const x = lerp(a1[0] - 0.05, b1[0] + 0.05, u), w = z(1) + 0.03, t = v * 2 - 1; return [x, 1.4 + 0.1 * (1 - t ** 4) * (1 - (u * 2 - 1) ** 6 * 0.7), -t * w]; }, 16, 14, cream);
    for (const s of [-1, 1]) {
        // Fin, lamps, strips, wheels
        const fin = [[-0.9, 0.96], [-2.2, 1.2], [-2.66, 1.24], [-2.5, 0.86]], w = s * 0.8;
        m.poly((s > 0 ? [...fin].reverse() : fin).map(([x, y]) => [x, y, w + s * 0.045]), body).poly((s > 0 ? fin : [...fin].reverse()).map(([x, y]) => [x, y, w - s * 0.045]), body);
        for (let i = 0; i < 3; i++) {
            const [p, q] = [fin[i], fin[i + 1]];
            m.beam([...p, w], [...q, w], 0.09, i < 2 ? chrome : body, 0.05);
        }
        m.lathe([-2.6, 0.98, w], [[0, 0], [0.09, 0], [0.07, 0.1], [0, 0.16]], tail, { sides: 14, axis: [-1, 0.1, 0] }).lathe([-2.56, 0.74, w], [[0, 0], [0.12, 0], [0.1, 0.05], [0, 0.07]], chrome, { sides: 14, axis: [-1, 0, 0] });
        // The wing runs from the screen to the lamp and ends in a hood over it.
        m.limb([0.72, 0.855, s * 0.76], [2.42, 0.765, s * 0.69], 0.14, 0.2, body, 18).lathe([2.4, 0.765, s * 0.69], [[0.2, 0], [0.205, 0.22], [0.17, 0.24]], body, { sides: 24, axis: [1, 0, 0] }).limb([1.7, 0.96, s * 0.72], [2.42, 0.965, s * 0.69], 0.012, 0.028, chrome, 8);
        m.lathe([2.6, 0.765, s * 0.69], [[0.185, 0], [0.18, 0.035], [0.14, 0.04]], chrome, { sides: 22, axis: [1, 0, 0] }).lathe([2.61, 0.765, s * 0.69], [[0, 0], [0.145, 0], [0.1, 0.045], [0, 0.065]], lens, { sides: 18, axis: [1, 0, 0] });
        m.beam([2.35, 0.72 - 0.05 * 1.9, s * 0.945], [-2.3, 0.72 + 0.1, s * 0.95], 0.03, chrome).beam([1.2, 0.6, s * 0.95], [-2.3, 0.56, s * 0.945], 0.025, chrome).beam([-0.02, 0.4, s * 0.945], [-0.02, 0.96, s * 0.93], 0.014, dark).beam([-1.1, 0.4, s * 0.945], [-1.1, 0.96, s * 0.93], 0.014, dark);
        m.beam([-0.25, 0.8, s * 0.97], [-0.07, 0.8, s * 0.97], 0.035, chrome).limb([0.56, 1, s * 0.9], [0.56, 1.1, s * 1.02], 0.02, 0.02, chrome, 6).lathe([0.56, 1.12, s * 1.03], [[0, -0.02], [0.08, 0], [0, 0.03]], chrome, { sides: 12, axis: [1, 0, 0] });
        for (const x of [1.55, -1.5]) {
            m.lathe([x, 0.4, s * 0.9], [[0.42, 0], [0.42, 0.055], [0, 0.055]], dark, { sides: 26, axis: [0, 0, s] });
            m.lathe([x, 0.33, s * 0.74], [[0, 0.24], [0, 0], [0.33, 0.01], [0.34, 0.05], [0.34, 0.2], [0.31, 0.235], [0.25, 0.24]], tyre, { sides: 26, axis: [0, 0, s] }).lathe([x, 0.33, s * 0.74], [[0.27, 0.243], [0.19, 0.245]], white, { sides: 26, axis: [0, 0, s] }).lathe([x, 0.33, s * 0.74], [[0.19, 0.24], [0.17, 0.26], [0.07, 0.25], [0.05, 0.29], [0, 0.3]], chrome, { sides: 20, axis: [0, 0, s] });
        }
    }
    // Bumpers with bullets, grille, bonnet jet
    for (const [x, s] of [[2.66, 1], [-2.66, -1]]) {
        m.limb([x, 0.46, -0.84], [x, 0.46, 0.84], 0.085, 0.085, chrome, 12).limb([x, 0.46, 0.84], [x - s * 0.42, 0.46, 0.96], 0.085, 0.06, chrome, 10).limb([x, 0.46, -0.84], [x - s * 0.42, 0.46, -0.96], 0.085, 0.06, chrome, 10);
        for (const w of [-0.4, 0.4]) {
            m.lathe([x, 0.5, w], [[0.1, -0.04], [0.09, 0.06], [0.05, 0.15], [0, 0.19]], chrome, { sides: 12, axis: [s, 0, 0] });
        }
    }
    m.box([2.5, 0.5, -0.5], [2.57, 0.74, 0.5], paint('ink', 2, { pattern: (u, v) => (v % 0.08 < 0.035 || u % 0.25 < 0.04 ? 5 : 0) })).limb([1.1, 1.0, 0], [2.2, 0.99, 0], 0.05, 0.02, chrome, 8);
    m.points.lamp = [[2.68, 0.765, 0.69], [2.68, 0.765, -0.69]];
    return m;
}

/** A palm in the wind: the trunk bends, every leaf streams to the left. */
function stormPalm(seed, high) {
    const m = new Shape(`palm${seed}`), random = rng(seed), bark = paint('wood', 3, { color: light('#6b5340'), pattern: (u, v) => (v % 0.3 < 0.09 ? -1 : 0) }), leaves = ['#1f3b30', '#2c5239', '#44713f', '#6d9448'].map((hex, i) => paint('leaf', 2 + i, { color: light(hex), thin: 0.4 }));
    const trunk = (t) => [-high * 0.34 * t ** 2.1, high * t * (1 - 0.06 * t), 0];
    for (let i = 0; i < 12; i++) {
        m.limb(trunk(i / 12), trunk((i + 1) / 12), 0.2 - 0.09 * (i / 12) + (i ? 0 : 0.08), 0.2 - 0.09 * ((i + 1) / 12), bark, 10);
    }
    const [cx, cy] = trunk(1);
    for (let i = 0; i < 15; i++) {
        // They start all around and are blown over to one side.
        const turn = (i / 15) * TAU + random() * 0.3, from = [Math.cos(turn) * 0.5, 0.55 + random() * 0.5, Math.sin(turn) * 0.8], long = high * (0.34 + random() * 0.16), side = Math.sin(turn);
        const way = (t) => [cx + from[0] * t * 1.6 * (1 - t) - long * (0.16 * t + 0.86 * t * t), cy + from[1] * t * 1.7 - (0.5 + random() * 0.02) * long * t ** 2.2 * (0.4 + 0.55 * Math.abs(Math.cos(turn * 0.5))), side * long * 0.42 * t];
        const spine = Array.from({ length: 15 }, (_, k) => way(k / 14));
        for (let k = 1; k < 15; k++) {
            const p = spine[k - 1], q = spine[k], dir = q.map((v, j) => v - p[j]), l = Math.hypot(...dir), n = 3;
            m.limb(p, q, 0.028, 0.022, leaves[1], 4);
            for (let h = 0; h < n; h++) {
                const t = (k - 1 + h / n) / 14, o = p.map((v, j) => lerp(v, q[j], h / n)), reach = high * 0.085 * Math.sin(Math.PI * clamp(0.16 + t * 0.86)) ** 0.7, own = leaves[Math.floor(random() * 2.4 + (side > 0 ? 1.2 : 0.2))];
                for (const s of [-1, 1]) {
                    const tip = [o[0] + (dir[0] / l) * reach * 0.75 - reach * 0.35, o[1] - reach * (0.5 + random() * 0.35) + (dir[1] / l) * reach * 0.3, o[2] + s * reach * 0.6], wide = 0.045 + high * 0.004;
                    m.tri([o[0] + wide, o[1], o[2]], [o[0] - wide, o[1], o[2]], tip, own, { n: [0, 0.6, s * 0.4 + 0.5] });
                }
            }
        }
    }
    return m;
}

/** An old town house over an arcade: shutters, balconies, plaster that comes off. Its front looks to +z. */
function townHouse(seed, wide, floors, hex) {
    const m = new Shape(`house${seed}`), own = light(hex), wall = paint('sand', 5, { color: own, pattern: (u, v) => (fbm(u / 2.6 + seed, v / 2.2, seed, 3) > 1.24 ? -1.5 : 0) - (v % 4.4 < 0.12 ? 0.5 : 0) }), trim = paint('white', 5, { color: light('#d9cdb8') }), wood = paint('teal', 4, { color: light(['#2f6f78', '#48705a', '#6b4a3c', '#36597c'][seed % 4]), pattern: (u, v) => (v % 0.16 < 0.06 ? -0.9 : 0) }), iron = paint('ink', 2.4), dark = paint('ink', 2), bays = Math.max(2, Math.round(wide / 3.4)), step = wide / bays, low = 5;
    m.box([0, low, -9], [wide, low + floors * 4.4, 0], wall).box([0, 0, -9], [wide, low, -3.4], paint('sand', 3, { color: own })).box([-0.05, low - 0.5, -3.4], [wide + 0.05, low, 0.12], trim).box([-0.1, low + floors * 4.4, -9], [wide + 0.1, low + floors * 4.4 + 0.5, 0.45], trim).box([0, low + floors * 4.4 + 0.5, -0.4], [wide, low + floors * 4.4 + 1.4, 0], wall);
    for (let i = 0; i <= bays; i++) {
        m.box([clamp(i * step - 0.3, 0, wide - 0.6), 0, -0.6], [clamp(i * step + 0.3, 0.6, wide), low - 0.5, 0.05], trim);
    }
    for (let i = 0; i < bays; i++) {
        const x = (i + 0.5) * step;
        // Shop or door under the arcade
        if (hash(i, seed, 1) < 0.45) {
            m.box([x - 1, 0.2, -3.42], [x + 1, 3.2, -3.36], paint('gold', 5, { glow: 1, color: light('#ffc56a') }));
        }
        for (let f = 0; f < floors; f++) {
            const y = low + f * 4.4 + 0.25, lit = hash(i, f, seed) < 0.34, w = 0.62, h = 2.9;
            m.box([x - w - 0.16, y, 0], [x + w + 0.16, y + h + 0.2, 0.07], trim).box([x - w, y, 0.05], [x + w, y + h, 0.09], lit ? paint('gold', 5, { glow: 1, color: light(hash(i, f, 3) < 0.5 ? '#ffbe62' : '#ffd890') }) : dark);
            const open = hash(i, f, seed + 5) < 0.6;
            for (const s of [-1, 1]) {
                const a = open ? x + s * (w + 0.1) : x + s * 0.02, b = open ? x + s * (w * 2 + 0.05) : x + s * w;
                m.box([Math.min(a, b), y + 0.05, 0.08], [Math.max(a, b), y + h, 0.16], wood);
            }
            if (f === 0 || hash(i, f, seed + 9) < 0.5) {
                m.box([x - 1.25, y - 0.2, 0], [x + 1.25, y - 0.05, 1], trim).beam([x - 1.22, y + 0.95, 0.97], [x + 1.22, y + 0.95, 0.97], 0.06, iron);
                for (let k = 0; k <= 9; k++) {
                    m.beam([x - 1.2 + k * 0.267, y - 0.05, 0.97], [x - 1.2 + k * 0.267, y + 0.95, 0.97], 0.035, iron);
                }
            }
        }
    }
    return m;
}

/** The fort on the rock at the mouth of the harbour, and its lighthouse. */
function morro() {
    const m = new Shape('morro'), rock = paint('stone', 3.2, { color: light('#5c5450'), pattern: (u, v) => Math.round(noise2(u * 0.5, v * 0.6, 3) * 3) * 0.5 }), wall = paint('sand', 4.4, { color: light('#a8906c'), pattern: (u, v) => (v % 2 < 0.24 ? -0.5 : 0) }), tower = paint('sand', 5.4, { color: light('#dccfae') });
    m.skin((u, v) => { const x = -64 + 128 * u, h = 15 * smooth(0, 0.16, u) * (1 - 0.86 * smooth(0.55, 1, u)) + 2.4 * noise2(u * 16, v * 3, 5) - 2; return [x, (h + 1) * Math.sin((Math.PI / 2) * (1 - v)) - 2, 26 * v + 5 * noise2(u * 14, v * 4, 8)]; }, 70, 16, rock);
    m.poly([[-46, 11, 8], [22, 9, 8], [22, 21, 6], [-46, 24, 6]], wall, [[0, 0], [68, 0], [68, 12], [0, 13]]).poly([[-52, 9, -10], [-46, 11, 8], [-46, 24, 6], [-51, 24, -8]], wall, [[0, 0], [19, 0], [19, 13], [0, 13]]).poly([[22, 9, 8], [34, 7, -8], [33, 20, -8], [22, 21, 6]], wall, [[0, 0], [20, 0], [20, 12], [0, 12]]).poly([[-46, 24, 6], [22, 21, 6], [33, 20, -8], [-51, 24, -8]], wall);
    m.lathe([-34, 23, 0], [[3.7, 0], [3.3, 14], [3.1, 15], [3.9, 15.4], [3.9, 16.4], [2.3, 16.6]], tower, { sides: 18 }).lathe([-34, 39.6, 0], [[2.2, 0], [2.2, 3.2]], paint('gold', 7, { glow: 1, color: light('#fff0b0') }), { sides: 14 }).lathe([-34, 42.8, 0], [[2.7, 0], [2.4, 0.8], [1, 2.6], [0, 4]], paint('ink', 3), { sides: 14 });
    return m.limb([4, 21, 2], [4, 34, 2], 0.24, 0.16, paint('steel', 5), 6);
}

export default {
    name: 'cuba',
    size: [1280, 592],
    camera: { x: 640, horizon: HORIZON, focus: FOCUS, eye: EYE },
    sun: { side: 24, up: 7, soft: 0.06 },
    lamps: [
        ...[17, 30, 45, 64, 90, 130].map((d, i) => ({ at: [WALL - 1.3, 5.2, d], reach: 20, near: 6.5, power: 1.6, channel: 0, size: 0.4, shadow: i < 2 })),
        ...[26, 42, 62].map((d) => ({ at: [-13.6, 2.6, d], reach: 13, near: 4.4, power: 1.3, channel: 0, size: 1, shadow: false })),
        // Headlights on the wet road
        { at: [CAR.at[0] - 3.6, 0.8, CAR.at[2] - 1.6], reach: 11, near: 2.6, power: 1.3, channel: 2, size: 0.4, shadow: false },
        // Lightning over the sea
        { at: [70, 74, 120], reach: 420, near: 130, power: 2.1, channel: 1, size: 4 },
        { at: [CAR.at[0] + 6, 7, CAR.at[2] + 5], reach: 30, near: 11, power: 1.2, channel: 1, size: 2 },
    ],
    rays: 5,
    colors: 118,
    lights: { flash: [0, 1, 0, 0] },
    sky: {
        gradient: [[0, '#f7c07c'], [0.05, '#e59a72'], [0.12, '#a87c84'], [0.24, '#5f6d8c'], [0.42, '#3a4d74'], [0.68, '#222f54'], [1, '#141b38']],
        bands: 26, brush: 0.12, lean: 0.12, lightFrom: [880, 318],
        clouds: [
            { kind: 'streak', seed: 15, from: -140, to: 300, gap: -0.18, wide: 320, high: 34, steps: 8, relief: 1.2, reach: 560, warm: 0.6, base: 0.36, thin: 0, tones: ['#12182f', '#1b2440', '#283454', '#3b4866', '#5a5f78', '#8d7680', '#c9907a'] },
            { plane: 'clouds', kind: 'streak', seed: 27, from: -30, to: 282, gap: 0.1, wide: 230, high: 26, steps: 8, relief: 1.4, reach: 500, warm: 0.6, base: 0.32, thin: 0, tones: ['#161d38', '#212b49', '#32405f', '#4c5772', '#77707f', '#b78879', '#efb27a'] },
        ],
    },
    mood: {
        key: ['#ffb27c', 1.2], zenith: ['#5a78a8', 0.7], side: ['#56749c', 0.66], ground: ['#8a7468', 0.32], back: ['#e8a27c', 0.5],
        lamps: [['#ffb656', 2.7], ['#cfe4ff', 2.6], ['#fff0b8', 2.4]], windows: ['#ffc870', 1.1], rim: '#ffd8b0', line: '#0d1228', steps: 30,
        haze: (d, y, x) => [clamp((1 - Math.exp(-Math.max(0, d - 22) / 260)) * (0.6 + 0.4 * Math.exp(-Math.max(0, y) / 26))) * 0.9, mix3(RAIN, LIGHT, Math.round(clamp(0.1 + x / Math.max(80, d) * 1.1 - y / 90) * 8) / 8 * 0.8)],
    },
    build(world) {
        const random = rng(44);
        world.plane = 'sea';
        const swell = (x, z) => SEA + (0.9 * Math.sin(x * 0.12 - z * 0.05 + 3 * noise2(x * 0.02, z * 0.02, 3)) + 1.5 * (fbm(x / 26, z / 40, 7, 3) - 1)) * smooth(4, 40, Math.hypot(x - WALL, 0) + 6);
        world.put(new Shape('sea').ground(WALL + 0.6, 260, -620, -6, 190, 230, swell, paint('teal', 3, {
            color: light('#2f6a78'), mirror: { ripple: 0.07, long: 26, wide: 200, deep: '#1b4654', shine: 0.72, least: 0.14 },
        })), { reach: 6 });
        const foam = new Shape('foam'), white = paint('white', 6, { color: light('#b9d4d6') });
        for (let i = 0; i < 420; i++) {
            const d = 16 + random() ** 1.7 * 420, x = WALL + 2 + random() ** 1.4 * Math.min(230, d * 0.86), l = (0.4 + random() ** 2 * 2.6) * (0.4 + d / 150), y = swell(x, -d) + 0.2;
            foam.poly([[x - l, y, -d], [x + l * 0.8, y, -d], [x + l * 0.4, y + 0.03 + d * 0.0013, -d - 0.5], [x - l * 0.5, y + 0.04 + d * 0.0013, -d - 0.5]], white);
        }
        world.put(foam, { reach: 1, casts: false, dull: true });
        const fort = world.put(morro(), { at: [across(952, 380), SEA, 380], yaw: 6, reach: 14, rim: 0.4 });
        world.beacon = world.project(fort.placed([-34, 41.2, 0])).map(Math.round);
        world.flag = world.project(fort.placed([4, 34, 2])).map(Math.round);

        world.plane = 'street';
        const curb = paint('stone', 4.4, { color: light('#9a9488'), pattern: (u, v, x, y, d) => ((d / 1.6) % 1 < 0.05 ? -1 : 0) }), wall = paint('stone', 4.4, { color: light('#a39a88'), pattern: (u, v, x, y, d) => ((d / 4) % 1 < 0.03 ? -1.2 : Math.round(noise2(d * 0.6, y * 2.4, 5) * 2) * 0.4 - (y < 0.35 ? 0.8 : 0)) });
        world.put(new Shape('road').poly([[-60, 0, -3], [WALL - 4, 0, -3], [WALL - 4, 0, -700], [-60, 0, -700]], ROAD), { reach: 5 });
        world.put(new Shape('walk').poly([[WALL - 4, 0.16, -3], [WALL + 0.2, 0.16, -3], [WALL + 0.2, 0.16, -700], [WALL - 4, 0.16, -700]], paint('stone', 4, { color: light('#8d887e'), mirror: { ripple: 0.05, long: 16, wide: 90, shine: 0.8, least: 0.24 }, wet: () => 0.7, pattern: (u, v, x, y, d) => ((d / 1.4) % 1 < 0.06 || Math.abs(((x / 1.4) % 1 + 1) % 1) < 0.05 ? -0.9 : 0) })).box([WALL - 4.16, 0, -700], [WALL - 4, 0.17, -3], curb), { reach: 4 });
        // The seawall
        world.put(new Shape('wall').box([WALL, 0, -700], [WALL + 0.95, 1.12, -3], wall).box([WALL - 0.08, 1.02, -700], [WALL + 1.02, 1.16, -3], curb), { reach: 4, rim: 0.7, line: 0.3 });
        // Houses in the colours of sweets
        const colors = ['#d98f7a', '#7fb3a6', '#dcb668', '#b07f9c', '#86a7c4', '#d8a08c', '#a9bd84', '#c98562'];
        let d = 14;
        for (let i = 0; d < 300; i++) {
            const wide = 10 + Math.round(random() * 3) * 2.2;
            world.put(townHouse(i + 2, wide, i === 1 ? 2 : 2 + Math.floor(random() * 2.2), colors[i % 8]), { at: [-14.6 - (i % 3) * 0.3, 0, d], yaw: 90, reach: 5, rim: 0.4, line: 0.25 });
            d += wide + (i % 4 === 3 ? 4 : 0);
        }
        world.put(new Shape('kerb').box([-14.6, 0, -400], [-11.4, 0.16, -3], curb), { reach: 3 });
        world.plane = 'avenue';
        for (const [k, far] of [17, 30, 45, 64, 90, 130].entries()) {
            world.put(gameModel('LT_EUR01'), { at: [WALL - 1.3, 0.16, far], yaw: 90, scale: 1.45, reach: 3, rim: 0.8, line: 0.4, haze: k > 3 ? 0.4 : undefined });
        }
        world.lights = [17, 30, 45, 64, 90].map((far) => world.project([WALL - 1.3, 5.2, far]).map(Math.round));
        for (const [x, far, high] of [[4.3, 24, 7.6], [4.2, 37, 8.2], [4.4, 54, 7.4], [-10.4, 36, 8.6], [-10.2, 58, 8.2], [4.2, 82, 8]]) {
            world.put(stormPalm(Math.round(far * 3 + x), high), { at: [x, 0.1, far], yaw: random() * 16 - 8, reach: 2.4, rim: 0.4 });
        }
        world.plane = 'car';
        const car = world.put(cruiser(), { ...CAR, reach: 2, rim: 0.95, line: 0.45 });
        world.headlights = [0, 1].map((i) => world.project(car.point('lamp', i)).map(Math.round));
        world.plane = 'man';
        world.put(person('TRST', { clip: 'Guard' }), { at: [across(806, 12.6), 0.02, 12.6], yaw: 222, scale: PERSON_SCALE, reach: 1.6, rim: 1, line: 0.5, fine: true, team: '#a8372f' });
        world.surf = [[21, 1], [40, 0.62], [70, 0.38]].map(([far, size]) => [...world.project([WALL + 1, 1.1, far]).map(Math.round), size]);
    },
    guides: ['sea', 'street'],
    points: ({ beacon, flag, lights, headlights, surf }) => ({ beacon, flag, lights, headlights, surf }),
    marker: {
        scale: 6.6,
        put(world) {
            world.put(cruiser(), { at: [0, 0, MARKER_FAR], yaw: 0, rim: 0.8, line: 0.7, reach: 3 });
        },
    },
};
