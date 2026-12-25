// Street furniture, signs, lights, flags, leisure, goods in the open. Everything is drawn around its middle.
import {
    IRON, K, M, OAK, PAVE, S, TAU, TRIM, awning, bench, bicycle, bin, bloom, board, boards, bush, cloth, gabled, hash, lit, metal, parasol, path, prop, script, shingle, soil, storeys, stripes, thing, tin, tub,
    wall, wood,
} from './kit.mjs';
import { campfire } from './village.mjs';
import { container } from './tech.mjs';

const STEEL = metal('steel:4.6'), POLE = metal('gun:3.4'), WHITE = metal('white:5.8'), RED = metal('red:3.8'), GOLD = metal('gold:4.6'), DARK = metal('steel:2.6');
// Four models of one thing that looks to the east, north, south and west of the map.
const TURNS = { E: 0, S: 1, W: 2, N: 3 };
const turned = (id, draw, ways = 'ENSW') => Object.fromEntries([...ways].map((w) => [id + w, prop((m) => draw(m.rotZ((TURNS[w] * TAU) / 4)))]));

// ---------------------------------------------------------------- lights
const foot = (m, r = 1.6, mat = DARK) => { m.box(-r - 0.6, -r - 0.6, 0, r + 0.6, r + 0.6, 0.7, S.concrete); m.lathe(0, 0, [[r, 0.7], [r, 3], [r * 0.6, 4.2], [r * 0.6, 4.8]], mat, { n: 8 }); };
// Lamp on a curved arm over the road (+x)
function arm(m, n = 1, h = 44) {
    foot(m); m.rod([0, 0, 4], [0, 0, h - 8], 0.9, STEEL, { n: 8, r1: 0.7 });
    for (let i = 0; i < n; i++) {
        const s = i ? -1 : 1; m.pipe([[0, 0, h - 9], [s * 1.6, 0, h - 3], [s * 6, 0, h], [s * 12, 0, h + 0.6]], 0.6, STEEL, { n: 6 });
        m.box(Math.min(s * 11, s * 18), -1.7, h - 0.4, Math.max(s * 11, s * 18), 1.7, h + 1.6, STEEL, { bevel: 0.6 }); m.box(Math.min(s * 12, s * 17.4), -1.3, h - 1, Math.max(s * 12, s * 17.4), 1.3, h - 0.3, S.lamp);
        m.point('lamp', s * 14.6, 0, h - 1.4);
    }
    m.detail(() => m.box(-1.3, -1, 6, -0.7, 1, 9.6, DARK));
}
function lantern(m, x, y, z, r = 1.9) {
    m.lathe(x, y, [[r * 0.5, z], [r, z + r * 2]], lit('warm'), { n: 6, bottom: null, open: true }); m.lathe(x, y, [[r * 1.3, z + r * 2], [r * 0.5, z + r * 2.7], [0.3, z + r * 3.4], [0, z + r * 3.7]], POLE, { n: 6, bottom: POLE });
    m.detail(() => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.beam([x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z + r * 2], 0.25, 0.25, POLE); } });
    m.point('lamp', x, y, z + r);
}
function parkLamp(m, heads = 1, h = 26) {
    foot(m, 1.5, POLE); m.rod([0, 0, 4], [0, 0, h], 0.8, POLE, { n: 8, r1: 0.6 }); m.detail(() => { for (const z of [8, h - 4]) m.lathe(0, 0, [[0.8, z], [1.3, z + 0.5], [0.8, z + 1]], POLE, { n: 8, open: true, bottom: null }); });
    if (heads === 1) return lantern(m, 0, 0, h, 2.2);
    for (let i = 0; i < heads; i++) {
        const a = (i / heads) * TAU, c = Math.cos(a), s = Math.sin(a); m.pipe([[0, 0, h - 3], [c * 3, s * 3, h - 4], [c * 5, s * 5, h - 2], [c * 5, s * 5, h]], 0.4, POLE, { n: 5 }); lantern(m, c * 5, s * 5, h, 1.7);
    }
    m.ball(0, 0, h + 0.6, 1, POLE, { n: 6, rows: 4 });
}
// Traffic light on an arm over the road, heads to +x
const signal = (m, x, y, z, k) => {
    m.box(x - 1.1, y - 1.5, z, x + 1.1, y + 1.5, z + 8, POLE, { bevel: 0.3 });
    ['red', 'amber', 'green'].forEach((c, i) => {
        const q = z + 6.6 - i * 2.5; m.along([x + 1.12, y, q], [x + 1.3, y, q], () => m.lathe(0, 0, [[1, 0], [1, 0.2]], i === k ? lit(c) : M.paint(['brick:1.6', 'wood:2', 'conifer:1.4'][i], { kind: 'none' }), { n: 8 }));
        m.detail(() => m.box(x + 1, y - 1.1, q + 0.9, x + 2.4, y + 1.1, q + 1.2, POLE));
    });
};
function traffic(m, long, k) {
    foot(m, 1.7, POLE); m.rod([0, 0, 4], [0, 0, 32], 1, POLE, { n: 8, r1: 0.8 }); signal(m, 1.4, 0, 14, k);
    if (long) {
        m.pipe([[0, 0, 30], [0, -4, 33], [0, -10, 33.6], [0, -26, 33.6]], 0.7, POLE, { n: 6 }); signal(m, 0, -16, 25, k); signal(m, 0, -25, 25, k);
        m.detail(() => m.box(0.5, -12, 31, 0.9, -5, 34.4, metal('conifer:4'), { front: script('white:6', 'conifer:4', { size: 1.4 }) }));
    }
    m.detail(() => { m.box(-1.2, -1.2, 9, 1.2, 1.2, 11.6, GOLD); m.box(-2, -1.4, 20, -0.8, 1.4, 24, DARK); });
}
// ---------------------------------------------------------------- signs
const face = (m, x, y, z, w, h, mat, back = STEEL) => m.box(x, y - w / 2, z, x + 0.7, y + w / 2, z + h, back, { side: undefined, skip: '+x' }).poly([[x + 0.72, y - w / 2, z], [x + 0.72, y + w / 2, z], [x + 0.72, y + w / 2, z + h], [x + 0.72, y - w / 2, z + h]], [1, 0, 0], mat);
function stopSign(m) {
    m.box(-1.4, -1.4, 0, 1.4, 1.4, 0.6, S.concrete); m.rod([0, 0, 0.6], [0, 0, 24], 0.6, STEEL, { n: 6 });
    const ring = (r, x) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * TAU; return [x, Math.cos(a) * r, 21 + Math.sin(a) * r]; }), text = M.make((o, s, t, w, h) => {
        const d = Math.max(Math.abs(s - w / 2), Math.abs(t - h / 2), (Math.abs(s - w / 2) + Math.abs(t - h / 2)) * 0.707) / (w / 2);
        M.set(o, d > 0.86 || (Math.abs(t - h / 2) < h * 0.13 && Math.abs(s - w / 2) < w * 0.34 && M.mod(s - w / 2 + 0.2, w * 0.19) > w * 0.05) ? 'white:6.4' : 'red:3.8');
    }, { kind: 'metal', edge: 0 });
    m.poly(ring(5, 0.9), [1, 0, 0], text); m.poly(ring(5, 0.5).reverse(), [-1, 0, 0], STEEL); const R = ring(5, 0.9), B = ring(5, 0.5);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; m.poly([B[i], B[j], R[j], R[i]], [0, R[i][1] + R[j][1], R[i][2] + R[j][2] - 42], STEEL); } m.detail(() => m.box(-0.7, -1, 17, 0.5, 1, 18, STEEL));
}
const road = (c, ink, draw) => M.make((o, s, t, w, h) => { const rim = Math.min(s, w - s, t, h - t); M.set(o, rim < 0.8 || draw(s / w, t / h, s, t) ? ink : c); }, { kind: 'metal', edge: 0 });
const arrow = (u, v) => (Math.abs(u - 0.5) < 0.09 && v < 0.66) || (v >= 0.5 && v < 0.84 && Math.abs(u - 0.5) < (0.84 - v) * 0.8), lines = (u, v, s) => [0.72, 0.48, 0.24].some((q, i) => Math.abs(v - q) < 0.07 && u > 0.12 && u < 0.88 - i * 0.12 && M.mod(s, 1.7) > 0.4);
const SIGNS = [
    (m) => {
        for (const y of [-9, 9]) m.rod([0, y, 0], [0, y, 28], 0.7, STEEL, { n: 6 }); face(m, 0.4, 0, 13, 25, 14, road('conifer:4', 'white:6', (u, v, s) => (u > 0.76 ? arrow((u - 0.76) * 4.2, v) : lines(u * 1.32, v, s))));
        K.lamp(m, 0, 13.6, 0, 26, POLE, { side: '-y' });
    },
    (m) => {
        m.rod([0, 0, 0], [0, 0, 26], 0.7, STEEL, { n: 6 });
        const k = [[0.5, 0, 14.4], [0.5, 6.4, 20.8], [0.5, 0, 27.2], [0.5, -6.4, 20.8]], mark = M.make((o, s, t, w, h) => {
            const x = Math.abs(s - w / 2), y = Math.abs(t - h / 2), d = x + y;
            M.set(o, (d > w / 2 - 1.4 && d < w / 2 - 0.7) || (x < 0.7 && t > h * 0.42 && t < h * 0.76) || (x < 0.7 && t > h * 0.26 && t < h * 0.35) ? 'ink:4' : 'gold:5.2');
        }, { kind: 'metal', edge: 0 });
        m.poly(k.map(([x, y, z]) => [x + 0.4, y, z]), [1, 0, 0], mark); m.poly(k.slice().reverse(), [-1, 0, 0], STEEL);
    },
    (m) => {
        for (const y of [-14, 14]) { m.rod([0, y, 0], [0, y, 16], 1, OAK, { n: 6 }); m.beam([0.5, y, 0], [-7, y, 12], 1, 1, OAK); }
        face(m, 0.6, 0, 13, 36, 19, road('teal:3.6', 'cream:6', (u, v, s) => (v > 0.12 && v < 0.12 + Math.max(0, 0.42 - Math.abs(u - 0.26) * 1.7)) || (Math.hypot((u - 0.42) * 1.8, v - 0.74) < 0.12) || (u > 0.52 && lines((u - 0.5) * 2, v, s))));
        m.box(0, -18.6, 12, 1.8, 18.6, 13, OAK); m.box(0, -18.6, 32, 1.8, 18.6, 33, OAK);
        m.detail(() => { for (const y of [-10, 0, 10]) { m.beam([1, y, 33], [5, y, 35], 0.4, 0.4, IRON); m.box(4, y - 1, 34, 6, y + 1, 35, IRON, { bottom: S.lamp }); } });
    },
    (m) => {
        m.rod([0, 0, 0], [0, 0, 25], 0.7, POLE, { n: 6 });
        for (const [z, a, c] of [[21, 0.2, 'conifer:4'], [17.6, 1.5, 'conifer:4'], [14.2, -1.1, 'wood:3.6']]) m.push().move(0, 0, z).rotZ(a).box(0.8, -0.35, 0, 12, 0.35, 2.8, metal(c), { front: script('white:6', c, { size: 1.2 }), back: script('white:6', c, { size: 1.2 }) }).pop();
        m.ball(0, 0, 25.6, 1, GOLD, { n: 6, rows: 4 });
    },
    (m) => {
        m.rod([0, 0, 0], [0, 0, 24], 0.7, STEEL, { n: 6 });
        for (const [z, back] of [[20, 0]]) { m.along([0.6 - back, 0, z], [1.2 - back, 0, z], () => m.lathe(0, 0, [[5, 0], [5, 0.5]], M.make((o, s, t, w, h) => {
            const d = Math.hypot(s - w / 2, t - h / 2) / (w / 2); M.set(o, d > 0.78 ? 'red:4' : Math.abs(t - h / 2) < h * 0.16 && Math.abs(Math.abs(s - w / 2) - w * 0.14) < w * 0.09 && M.mod(s, 1.4) > 0.3 ? 'ink:4' : 'white:6');
        }, { kind: 'metal', edge: 0 }), { n: 14 })); }
        face(m, 0.5, 0, 10.6, 8, 3.4, road('white:6', 'ink:5', () => false));
    },
    (m) => {
        for (const y of [-7, 7]) m.box(-0.8, y - 0.8, 0, 0.8, y + 0.8, 17, OAK);
        m.box(-0.5, -9, 8, 0.5, 9, 15, boards('wood:4.6', 2.3), { front: M.make((o, s, t, w, h, X, Y, Z, seed) => { M.set(o, 'wood:4.6'); if (lines(s / w, t / h, s)) M.set(o, 'cream:6'); }, { kind: 'wood' }) });
        m.gable(-3, -10, 3, 10, 17, 2.6, 'y', shingle(), OAK, 1, 0.8); bush(m, 0, -10, 2.6, { c: 'gold:5.4' }); bush(m, 1, 9.6, 2.4);
    },
];
// ---------------------------------------------------------------- telephone poles: cross arms along y, wires to both sides in x
function telephone(m, lamp) {
    m.rod([0, 0, 0], [0, 0, 56], 1.3, wood('wood:3'), { n: 7, r1: 1 });
    for (const [z, l] of [[52, 9], [45, 7]]) {
        m.box(0.7, -l, z, 2, l, z + 1.8, wood('wood:3.4')); m.detail(() => { m.beam([1.4, -l * 0.6, z], [1, 0, z - 4], 0.4, 0.8, STEEL); m.beam([1.4, l * 0.6, z], [1, 0, z - 4], 0.4, 0.8, STEEL); });
        for (const y of [-l + 1, -l * 0.4, l * 0.4, l - 1]) m.lathe(1.4, y, [[0.4, z + 1.8], [0.9, z + 2.4], [0.5, z + 3], [0.9, z + 3.4], [0.3, z + 4.2]], M.paint('teal:5', { gloss: 0.6, kind: 'none' }), { n: 6 });
    }
    m.detail(() => { for (let i = 0; i < 9; i++) { const s = i & 1 ? 1 : -1; m.rod([0, 0, 8 + i * 4], [0, s * 2.2, 8 + i * 4], 0.3, STEEL, { n: 4 }); } });
    m.lathe(-3, 0, [[2.2, 34], [2.4, 35], [2.4, 40], [1.4, 41]], STEEL, { n: 10 }); m.box(-1.4, -0.7, 36, 0, 0.7, 38, DARK); m.detail(() => { m.pipe([[-3, 0, 41], [-2, 1, 44], [1, 4, 46.6]], 0.25, S.black, { n: 3 }); });
    if (lamp) { m.pipe([[0, 0, 28], [4, 0, 31], [9, 0, 31]], 0.5, STEEL, { n: 5 }); m.lathe(9.6, 0, [[2.4, 28.6], [1.2, 30.4], [0.6, 31.6]], STEEL, { n: 8, bottom: S.lamp }); m.point('lamp', 9.6, 0, 28.4); }
}
// ---------------------------------------------------------------- flags of nations: field = (u, v) => colour, u from the pole, v up
const starAt = (u, v, a, b, r) => {
    const x = (u - a) / r, y = ((v - b) * 0.62) / r, d = Math.hypot(x, y); if (d > 1) return false; const k = Math.abs(((((Math.atan2(x, y) / TAU) * 5) % 1) + 1) % 1 - 0.5) * 2; return d < 0.4 + 0.6 * k ** 1.7;
};
const NATIONS = {
    CAUSFGL: (u, v) => (u < 0.42 && v > 0.46 ? (Math.floor(u * 21) + Math.floor(v * 13)) % 2 && (u * 21) % 1 > 0.3 && (v * 13) % 1 > 0.3 ? 'white:6.4' : 'cloth:3' : Math.floor(v * 7) % 2 ? 'white:6.2' : 'red:4'),
    CARUFGL: (u, v) => (starAt(u, v, 0.2, 0.74, 0.12) || (Math.abs(Math.hypot(u - 0.2, (v - 0.44) * 0.62) - 0.09) < 0.022 && u > 0.17) || (Math.abs(u - 0.18 - (v - 0.42) * 0.5) < 0.02 && Math.abs(v - 0.42) < 0.16) ? 'gold:5.4' : 'red:3.8'),
    CAFRFGL: (u) => (u < 0.333 ? 'cloth:3.4' : u < 0.667 ? 'white:6.4' : 'red:4.2'),
    CACUFGL: (u, v) => (u < 0.5 - Math.abs(v - 0.5) * 0.9 ? (starAt(u, v, 0.15, 0.5, 0.11) ? 'white:6.6' : 'red:4') : Math.floor(v * 5) % 2 ? 'white:6.2' : 'cloth:3.6'),
    CASKFGL: (u, v) => {
        const x = u - 0.5, y = (v - 0.5) * 0.62, d = Math.hypot(x, y), a = Math.abs(Math.abs(x) - 0.33), bar = Math.abs(Math.abs(y) - 0.2) < 0.075 && a < 0.06 && Math.abs((Math.abs(y) - 0.2) * 40) % 2 < 1.2;
        return d < 0.17 ? (y * 0.86 + x * 0.5 > Math.sin((x / 0.17) * 3.1) * 0.04 ? 'red:4.2' : 'cloth:3.4') : bar ? 'ink:4' : 'white:6.4';
    },
    CALBFGL: (u, v) => (Math.abs(u - 0.62 + Math.abs(v - 0.5) * 0.1) < 0.012 || (Math.hypot(u - 0.5, (v - 0.5) * 0.62) < 0.16 && Math.hypot(u - 0.56, (v - 0.5) * 0.62) > 0.13) ? 'white:6.4' : starAt(u, v, 0.58, 0.5, 0.07) ? 'gold:5.6' : v > 0.8 ? 'red:4' : 'leaf:3.4'),
    CAGEFGL: (u, v) => (v > 0.667 ? 'ink:4' : v > 0.333 ? 'red:4.2' : 'gold:5.2'),
    CAUKFGL: (u, v) => {
        const x = Math.abs(u - 0.5), y = Math.abs(v - 0.5) * 0.62, d = Math.abs(y - x * 0.62);
        return x < 0.045 || y < 0.045 ? 'red:4.2' : x < 0.085 || y < 0.085 ? 'white:6.4' : d < 0.018 ? 'red:4.2' : d < 0.05 ? 'white:6.4' : 'cloth:2.8';
    },
    CAPOFGL: (u, v) => (v > 0.5 ? 'white:6.4' : 'red:4.4'),
};
function nationFlag(m, name, h = 84) {
    m.box(-7, -7, 0, 7, 7, 1.4, S.concreteDark, { bevel: 0.4 }); m.box(-5, -5, 1.4, 5, 5, 4, S.concreteLight, { bevel: 0.6 }); m.lathe(0, 0, [[2, 4], [2, 5], [1.1, 6], [1.1, 40], [0.8, h]], WHITE, { n: 8 });
    m.ball(0, 0, h + 1, 1.6, S.yellow, { n: 8, rows: 5 });
    for (const [x, y] of [[-5.6, 5.6], [5.6, 5.6], [5.6, -5.6], [-5.6, -5.6]]) m.ball(x, y, 1.6, 1.2, bloom('red:4.6'), { n: 6, rows: 3 });
    m.detail(() => { m.box(0.9, -0.5, 9, 1.8, 0.5, 11, DARK); m.rod([1.2, 0, 10], [0.9, 0, h - 1], 0.18, S.black, { n: 3 }); K.spotlight(m, 5, 5, 1.4, [-0.5, -0.5, 1], 1); });
    m.part(`${name}_A`, { pivot: [0, 0, h - 11], casts: false }); const field = NATIONS[name];
    m.push().rotZ(-TAU / 8).flag(0.8, 0, h - 0.6, 33, 21, M.make((o, s, t, w, q) => M.set(o, field(s / w, t / q)), { kind: 'none', edge: 0 }), { depth: 3 }).pop();
}
// ---------------------------------------------------------------- goods
const DRUM = { red: metal('red:3.6'), blue: metal('cloth:4', 0.3), green: metal('conifer:3.8'), yellow: metal('gold:4.2') };
const lying = (m, x, y, z, yaw, mat) => {
    m.push().move(x, y, z + 2.2).rotZ(yaw).rotX(TAU / 4);
    m.lathe(0, 0, [[2, -3], [2.2, -2.6], [2, -2.2], [2, -1], [2.2, -0.8], [2, -0.6], [2, 0.8], [2.2, 1], [2, 1.2], [2, 2.6], [2.2, 3]], mat, { n: 10, top: S.steelDark, bottom: S.steelDark }); m.pop();
};
const boxes = [
    (m) => { K.crate(m, -9, -8, 0, 11, 10, 9); K.crate(m, 3, -5, 0, 8, 8, 7); K.crate(m, -7, -6, 9, 8, 8, 6); K.crate(m, -4, 4, 0, 9, 8, 7); },
    (m) => K.crate(m, -7, -6, 0, 14, 12, 10), (m) => { K.crate(m, -10, -5, 0, 9, 9, 8); K.crate(m, 1, -5, 0, 9, 9, 8); K.crate(m, -5, -4, 8, 9, 8, 7); },
    (m) => { K.pallet(m, -8, -7, 0, 16, 13); m.box(-7, -6, 1.6, 7, 5, 9, S.sack, { bevel: 1 }); m.detail(() => { for (const x of [-3, 3]) m.box(x - 0.4, -6.2, 1.6, x + 0.4, 5.2, 9.2, OAK); }); },
    (m) => { m.push().move(-13, -5, 0); container(m, 0, 0, 0, 'red:3.6'); m.pop(); }, (m) => { container(m, -13, -10.4, 0, 'teal:3.6'); container(m, -13, 0.4, 0, 'orange:3.8'); container(m, -11, -5, 10.6, 'white:4.6'); },
    (m) => {
        K.crate(m, -8, -8, 0, 7, 16, 6, M.planks('olive:4', { pw: 2 }), metal('olive:5')); K.crate(m, 1, -8, 0, 7, 16, 6, M.planks('olive:4', { pw: 2 }), metal('olive:5'));
        K.crate(m, -4, -7, 6, 7, 14, 5.4, M.planks('olive:4', { pw: 2 }), metal('olive:5'));
    },
    (m) => { K.crate(m, -8, -6, 0, 9, 9, 8); K.drums(m, 6, -4, 0, [[0, 0, DRUM.blue], [0, 4.6, DRUM.blue], [-4, 7, DRUM.red]]); }, (m) => {
        m.box(-10, -7, 0, 10, 7, 13, M.planks('timber:4', { pw: 3 }), { bevel: 0.4 }); for (const x of [-10, -1, 8.4]) m.box(x, -7.4, 0, x + 1.6, 7.4, 13.4, OAK);
        m.box(-6, 7.2, 5, 4, 7.5, 9, script('ink:4', 'timber:5', { size: 1.4, kind: 'wood' }));
    },
];
// Crate with a surprise: gift of iron bands and a star
function prize(m, dark) {
    const c = dark ? metal('olive:4') : boards('timber:4.4', 3), band = dark ? S.steelDark : metal('gold:4.6');
    m.box(-8, -8, 0.4, 8, 8, 13, c, { bevel: 0.6 });
    for (const s of [-1, 1]) { m.box(s * 4.6 - 1, -8.5, 0, s * 4.6 + 1, 8.5, 13.5, band); m.box(-8.6, s * 7.6 - 0.8, 0, 8.6, s * 7.6 + 0.8, 1.6, band); m.box(-8.6, s * 7.6 - 0.8, 12, 8.6, s * 7.6 + 0.8, 13.6, band); }
    K.emblem(m, 0, 0, 13.4, 3.4, metal('red:4.2'), 0.6); m.box(8.4, -1.6, 6, 9.2, 1.6, 9.4, band, { bevel: 0.4 });
}
// ---------------------------------------------------------------- the list
const paving = (m, r = 18, mat = PAVE) => m.box(-r, -r, 0, r, r, 0.6, mat, { bevel: 0.2 });
const towel = (m, x, y, a, c) => { m.push().move(x, y, 0).rotZ(a); m.box(-7, -3.4, 0, 7, 3.4, 0.5, stripes(c, 'white:6', 1.7)); m.box(4.4, -2.4, 0.5, 6.6, 2.4, 1.6, cloth('white:6'), { bevel: 0.5 }); m.pop(); };
export const street = {
    ...turned('CALIT01', (m) => arm(m)), CALIT02L: prop((m) => arm(m, 2)), CALIT02R: prop((m) => arm(m.rotZ(TAU / 4), 2)), ...turned('CALIT03', (m) => { m.move(-6, 0, 0); parkLamp(m, 1, 28); }),
    ...turned('CAPOL01', (m) => telephone(m, true)), ...turned('CASIN01', stopSign),
    CASTRT01: prop((m) => traffic(m, true, 2)), CASTRT02: prop((m) => traffic(m.rotZ(TAU / 4), true, 0)), CASTRT03: prop((m) => traffic(m.rotZ(TAU / 2), true, 2)), CASTRT04: prop((m) => traffic(m.rotZ(-TAU / 4), true, 0)),
    // Bus stop: shelter of glass with a bench, map and bin
    CASTRT05: prop((m) => {
        paving(m, 19); const g = M.glass('glass:4', { px: 8, py: 10, frame: 'steel:5', lit: 0.1 });
        m.box(-15, -11, 0.6, 15, -10, 18, g);
        for (const s of [-1, 1]) {
            m.box(s * 15 - 0.5, -11, 0.6, s * 15 + 0.5, -2, 18, s < 0 ? g : M.fields(metal('red:4'), [[0.1, 0.1, 0.9, 0.9, script('white:6', 'cloth:4', { size: 1.6 })]]));
            m.rod([s * 14, 3, 0.6], [s * 14, 3, 18.4], 0.7, STEEL, { n: 6 });
        }
        m.extrude('x', [[-13, 18], [5, 20], [5, 21.2], [-13, 19.4]], -17, 17, RED); m.detail(() => m.box(-12, 4.9, 19.2, 12, 5.4, 21, script('white:6', 'red:3.6', { size: 1.7 }))); bench(m, -3, -6.6, 0.6, 0, 14);
        m.box(-3, -5, 17.2, 3, -3, 17.8, S.lamp); m.point('lamp', 0, -4, 17); bin(m, 11, -7, 0.6, 'conifer:4'); m.rod([16, 12, 0.6], [16, 12, 22], 0.6, STEEL, { n: 6 });
        m.box(15.4, 8.4, 16, 16.6, 15.6, 22, metal('cloth:4'), { side: road('cloth:4', 'white:6', (u, v) => v > 0.36 && v < 0.74 && u > 0.2 && u < 0.8) });
        m.box(15.6, 9.6, 8, 16.4, 14.4, 14, WHITE, { side: script('ink:4', 'white:6', { size: 1 }) });
    }),
    CAMISC01: prop((m) => {
        K.drums(m, 0, 0, 0, [[-5, -5, DRUM.red], [0, -5.4, DRUM.blue], [5, -4.6, DRUM.red], [-4.6, 0, DRUM.blue], [0.4, -0.4, DRUM.red], [-2.4, 4.6, DRUM.green]]); lying(m, 8, 5, 0, 0.4, DRUM.red);
        K.drums(m, -2.2, -2.6, 6.8, [[0, 0, DRUM.yellow]]);
    }),
    CAMISC02: prop((m) => { K.drums(m, 0, 0, 0, [[0, 0, DRUM.red]]); m.lathe(4, 3, [[2.6, 0], [2.4, 0.15], [0, 0.2]], M.paint('soot:1', { gloss: 0.8, kind: 'none' }), { n: 8 }); }),
    // Little hut that calls itself an office
    CAMISC03: prop((m) => {
        m.move(-20, -20, 0); const r = [8, 9, 32, 30]; path(m, 5, 6, 36, 37); m.group('house', 0.2);
        storeys(m, r, 0.6, [15], boards('teal:3.4', 2.5), { '+y': ['w d'], '+x': ['w'], '-x': ['w'], '-y': ['.'] }, { w: 7, h: 6.4, corner: TRIM, door: wood('red:3.4') });
        gabled(m, r, 15.6, 8, 'x', { roof: tin('steel:4.4', 3), wall: boards('teal:3.4', 2.5), over: 3, end: 2 }); wall(m, '+y', r, 14, 10.4, () => board(m, -5, 5, 0, 3.4, script('gold:5.4', 'ink:5', { size: 1.4 })));
        m.rod([26, 14, 18], [26, 14, 27], 0.9, DARK, { n: 6, open: true }); m.group('yard', 0.6); K.drums(m, 35, 14, 0, [[0, 0, DRUM.blue], [0, 4.4]]); K.crate(m, 34, 23, 0, 5, 6, 5); tub(m, 11, 34, 0.6, 2.2, { c: 'gold:5.4' });
    }),
    CAMISC04: prop((m) => {
        m.box(-3.4, -3, 0, 3.4, 3, 0.8, S.concrete); for (const [x, y] of [[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.8], [2.2, 1.8]]) m.box(x - 0.4, y - 0.4, 0.8, x + 0.4, y + 0.4, 2.4, DARK); const c = metal('cloth:3.8');
        m.box(-2.8, -2.4, 2.4, 2.8, 2.4, 9, c, { bevel: 0.3 }); m.extrude('x', [[-2.4, 9], [2.4, 9], [2.2, 10.6], [1, 11.8], [-1, 11.8], [-2.2, 10.6]], -2.8, 2.8, c);
        m.detail(() => { m.box(-1.8, 2.3, 9.2, 1.8, 2.8, 10.4, DARK); m.box(-2, 2.4, 4, 2, 2.6, 7.4, WHITE, { front: M.fields(WHITE, [[0.2, 0.4, 0.8, 0.7, metal('red:4')]]) }); });
    }),
    CAMISC05: prop((m) => {
        const c = metal('stone:4.4');
        for (const [x, z] of [[-6, 3.2], [0.6, 3.2], [7.2, 3.2], [-2.7, 8.8], [3.9, 8.8]]) {
            m.push().move(x, 0, z).rotX(TAU / 4); m.lathe(0, 0, [[3.2, -15], [3.2, 13], [3.7, 13.4], [3.7, 15], [2.7, 15], [2.7, -14.9]], c, { n: 12, open: true, bottom: null });
            m.lathe(0, 0, [[2.7, -15], [3.2, -15]], c, { n: 12, open: true, bottom: null }); m.pop();
        }
        m.box(-10.6, -9, 0, 11.6, -7, 1, OAK); m.box(-10.6, 7, 0, 11.6, 9, 1, OAK); m.box(-11.6, -9, 0, -9.4, -7, 3, OAK); m.box(-11.6, 7, 0, -9.4, 9, 3, OAK); m.box(10.6, -9, 0, 12.6, -7, 3, OAK);
        m.box(10.6, 7, 0, 12.6, 9, 3, OAK);
    }),
    // Rack with spare rockets
    CAMISC06: prop((m) => {
        for (const x of [-26, 0, 26]) {
            m.box(x - 1, -9, 0, x + 1, 9, 1.6, DARK); for (const y of [-8, 8]) m.beam([x, y, 0], [x, y * 0.86, 13], 1.4, 1.4, S.olive); for (const z of [4, 12]) m.box(x - 1, -8.6, z, x + 1, 8.6, z + 1.4, S.olive);
        }
        for (const [y, z] of [[-3.8, 8.4], [3.8, 8.4], [-3.8, 16.4], [3.8, 16.4]]) {
            m.push().move(0, y, z).rotY(TAU / 4);
            m.lathe(0, 0, [[2.2, -33], [3.2, -32], [3.2, 18], [2.6, 24], [1.2, 30], [0, 34]], M.bands(metal('white:5'), [[20, 22, metal('red:4')], [44, 47, S.steelDark]]), { n: 10, smooth: true }); m.pop();
            m.detail(() => { for (const a of [0.785, 2.356, 3.927, 5.498]) m.push().move(-29, y, z).rotX(a).box(-3, 3, -0.3, 3, 6, 0.3, metal('red:3.6')).pop(); });
        }
    }, { w: 2 }),
    AMMO01: prop((m) => {
        const g = M.planks('olive:4', { pw: 2 }), t = metal('olive:5'); K.pallet(m, -13, -12, 0, 26, 22); K.crate(m, -12, -11, 1.6, 11, 9, 7, g, t); K.crate(m, 1, -11, 1.6, 11, 9, 7, g, t); K.crate(m, -12, 0, 1.6, 11, 9, 7, g, t);
        K.crate(m, -9, -8, 8.6, 14, 9, 6, g, t); for (let i = 0; i < 5; i++) { const x = 2.4 + i * 2.3; m.lathe(x, 5, [[1, 1.6], [1, 7], [0.8, 8.4], [0, 10.6]], M.bands(S.yellow, [[5.4, 7, metal('red:4')]]), { n: 7 }); }
        m.detail(() => m.box(-11, 9.1, 3, -3, 9.4, 6.6, script('gold:5.4', 'olive:3.6', { size: 1.4 })));
    }),
    CAGARD01: prop((m) => {
        m.move(-20, -20, 0); path(m, 5, 5, 37, 37, S.slab); m.group('hut', 0.2); const r = [9, 9, 27, 27], w = M.bands(metal('white:5.6'), [[0, 6, stripes('red:4', 'white:6', 2.4)]]);
        storeys(m, r, 0.6, [17], w, { '+y': ['W'], '+x': ['w d'], '-x': ['W'], '-y': ['w'] }, { w: 6, h: 6.6, sill: 7.4, door: DARK, corner: DARK }); m.hip(9, 9, 27, 27, 17.6, 6, tin('red:3.6', 3), 3);
        m.box(6, 6, 16.8, 30, 30, 18, TRIM); K.spotlight(m, 18, 18, 23.6, [0.7, 0.6, -0.4], 1.6); m.group('bar', 0.6); m.box(31, 9, 0, 34, 12, 8, DARK); m.part('CAGRD1_A', { pivot: [32.5, 10.5, 7] });
        m.beam([32.5, 7, 7], [32.5, 37, 7], 1.1, 1.4, M.make((o, s, t, a, b) => M.set(o, M.mod(Math.max(s, t), 6) < 3 ? 'red:4' : 'white:6'), { kind: 'metal' })); m.box(31.4, 6, 5.6, 33.6, 9, 8.4, DARK); m.part('bar');
        m.anim('CAGRD1_A', { kind: 'swing', part: 'CAGRD1_A', axis: [1, 0, 0], angle: 0.5, seconds: 9 }); m.box(31.6, 36, 0, 33.4, 37.6, 6, DARK); K.sandbags(m, [[6, 33], [22, 33]], 0.6, 2);
    }),
    // Hot dog stand with a sausage on the roof
    CAMSC01: prop((m) => { paving(m, 18); const c = metal('red:4'); m.box(-11, -7, 3, 9, 5, 11, c, { bevel: 0.6, front: M.fields(c, [[0.06, 0.2, 0.94, 0.8, script('gold:5.6', 'red:4', { size: 2 })]]) }); m.box(-12, -8, 11, 10, 6.6, 12, WHITE, { bevel: 0.3 }); for (const [x, y] of [[-10.6, -6.6], [8.6, -6.6], [-10.6, 4.6], [8.6, 4.6]]) m.rod([x, y, 12], [x, y, 21], 0.5, STEEL, { n: 5 }); m.box(-11, -7, 12, -2, 0, 14.4, STEEL); m.box(0, -6, 12, 8, 0, 15.6, S.glass); m.push().move(-1, 4, 0); awning(m, -13, 12, 23.6, 7, stripes('red:4', 'white:6', 2.5), 2.6); m.pop(); m.extrude('x', [[-9, 21], [4, 21], [4, 23.6], [-9, 22.2]], -14, 11, stripes('red:4', 'white:6', 2.5));
        for (const s of [-1, 1]) m.oneSided(() => m.push().move(-1, s * 5.6 - 0.6, 3.4).rotX(-s * TAU / 4).lathe(0, 0, [[3.2, 0], [3.2, 0.9]], S.rubber, { n: 12, top: S.hub, bottom: null }).pop());
        const bun = M.paint('orange:4.6', { kind: 'none' }), dog = M.paint('brick:4.6', { kind: 'none', gloss: 0.5 });
        for (const y of [-4.4, -0.4]) m.push().move(-1, y, 25.6).scale(11, 2.4, 2.2).ball(0, 0, 0, 1, bun, { n: 10, rows: 6 }).pop(); m.push().move(-1, -2.4, 27).scale(13, 1.7, 1.7).ball(0, 0, 0, 1, dog, { n: 10, rows: 6 }).pop();
        m.detail(() => m.pipe(Array.from({ length: 12 }, (_, i) => [-11 + i * 1.8, -2.4 + (i & 1 ? 0.9 : -0.9), 28.6]), 0.35, M.paint('gold:5.4', { kind: 'none' }), { n: 4 })); bin(m, 14, -6, 0.6);
        parasol(m, 11, 12, 0.6, 'gold:4.8'); }),
    CAMSC02: prop((m) => { parasol(m, 0, 0, 0, 'cloth:4.4'); towel(m, -9, 11, 0.2, 'red:4.4'); m.ball(12, 10, 1.8, 1.8, stripes('red:4.4', 'white:6', 1.2), { n: 8, rows: 6 }); }),
    CAMSC03: prop((m) => { parasol(m, -4, -3, 0, 'gold:4.8'); towel(m, 8, 10, -0.3, 'teal:4.6'); m.box(12, -8, 0, 17, -4, 4, metal('cloth:4.4'), { bevel: 0.4, top: WHITE }); }),
    CAMSC04: prop((m) => {
        towel(m, -6, -6, 0.1, 'red:4.4'); towel(m, 4, 8, -0.2, 'cloth:4.4'); m.cyl(13, -4, 0, 3.4, 1.6, 2.1, metal('red:4.4'), { n: 8, top: M.paint('sand:5', { kind: 'none' }) });
    }), CAMSC05: prop((m) => { towel(m, 5, -8, 1.4, 'gold:4.8'); towel(m, -8, 4, 1.7, 'leaf:4.6'); m.ball(8, 9, 1.8, 1.8, stripes('cloth:4.4', 'white:6', 1.2), { n: 8, rows: 6 }); }),
    CAMSC06: prop((m) => campfire(m, 0, 0)),
    CAMSC11: prop((m) => {
        const tyre = (x, y, z, r = 4.4) => m.lathe(x, y, [[r * 0.54, z], [r, z + 0.5], [r, z + 2.3], [r * 0.54, z + 2.8], [r * 0.5, z + 0.3]], S.rubber, { n: 12, open: true, bottom: null });
        for (const [x, y, n] of [[-7, -5, 4], [3, -8, 3], [-3, 5, 2], [8, 3, 1]]) for (let i = 0; i < n; i++) tyre(x + hash(i, n, 3) - 0.5, y + hash(i, n, 7) - 0.5, i * 2.9); m.push().move(8, 11, 4.2).rotX(1.2);
        m.lathe(0, 0, [[2.4, -1.4], [4.4, -0.9], [4.4, 0.9], [2.4, 1.4]], S.rubber, { n: 12, open: true, bottom: null }); m.pop();
    }),
    CAMSC12: prop((m) => { m.lathe(0, 0, [[18.6, 0], [18.4, 0.5]], M.make((o, s, t, w, h) => {
        const d = Math.hypot(s - w / 2, t - h / 2) / (w / 2); M.set(o, Math.floor(d * 5) & 1 ? 'white:5.6' : 'red:4'); if (d > 0.96) M.mul(o, 0.7);
    }, { kind: 'masonry', edge: 0 }), { n: 28 }); }),
    // Wreck of an old tank, sunk in on one side
    CAMSC13: prop((m) => {
        const c = metal('wood:3.4'), d = metal('wood:2.4'); m.push().rotZ(TAU / 4 + 0.16).rotX(0.07); K.tracks(m, { x0: -17, x1: 17, y: 9, w: 5.6, h: 9, wheels: 5, frames: 1 });
        m.extrude('y', [[-17, 6], [15, 5], [18, 9], [11, 12.4], [-17, 12.4]], -7, 7, c); m.box(-16, -12.4, 9.6, 14, 12.4, 10.6, d); m.push().move(-1, 0, 12.4).rotZ(0.7).rotY(0.05);
        m.prism([[-9, -6], [5, -7], [9, -3], [9, 3], [5, 7], [-9, 6]], 0, 7, c, { taper: 0.8, bevel: 0.6 }); m.rod([8, 0, 3.4], [25, 0, 0.6], 1.1, d, { n: 8 }); m.lathe(-3, 2, [[2.6, 7], [2.6, 7.8]], d, { n: 10, top: S.dark });
        m.push().move(-5.6, 2, 7.8).rotY(-1.2).cyl(0, 0, 0, 0.8, 2.6, 2.6, d, { n: 10 }).pop(); m.pop(); m.pop(); for (const [x, y, r] of [[-13, -20, 3], [12, 24, 3.4], [14, -8, 2.4]]) bush(m, x, y, r);
        m.lathe(-14, 18, [[3, 0], [3, 1.6]], S.steelDark, { n: 10 });
    }, { h: 2 }),
    CAPARK01: prop((m) => { paving(m, 17); bench(m, -4, -6, 0.6, 0, 18); bin(m, 10, -7, 0.6, 'conifer:4'); tub(m, 12, 8, 0.6, 3, { c: 'red:4.6' }); bicycle(m, -9, 7, 0.6, 0.5); }),
    CAPARK02: prop((m) => {
        m.box(-33, -13, 0, 33, 13, 0.5, M.paint('sand:5', { kind: 'none' })); for (const x of [-26, 26]) for (const y of [-9, 9]) m.rod([x, y, 0], [x, 0, 27], 0.9, RED, { n: 6 });
        m.rod([-28, 0, 27], [28, 0, 27], 0.9, RED, { n: 6 });
        [-15, 0, 15].forEach((x, i) => {
            m.part(`swing${i}`, { pivot: [x, 0, 27] }); for (const s of [-1, 1]) m.rod([x + s * 3, 0, 26.6], [x + s * 3, 0, 6.6], 0.25, STEEL, { n: 3 });
            m.box(x - 3.6, -1.6, 6, x + 3.6, 1.6, 6.8, wood(['red:4', 'gold:4.8', 'cloth:4'][i])); m.part('body');
            m.anim(`swing${i}`, { kind: 'swing', part: `swing${i}`, axis: [1, 0, 0], angle: i === 1 ? 0.12 : 0.3, seconds: 2.4 + i * 0.3 });
        });
    }, { w: 2 }),
    CAPARK03: prop((m) => {
        m.lathe(0, 0, [[36, 0], [36, 0.8]], M.paint('sand:5', { kind: 'none' }), { n: 24 }); m.cyl(0, 0, 0, 3, 5, 4, DARK, { n: 10 }); m.part('roundabout', { pivot: [0, 0, 3] });
        m.lathe(0, 0, [[24, 3], [25, 3.4], [25, 4.6], [24, 5]], RED, { n: 20, top: M.make((o, s, t, w, h) => {
            const a = Math.atan2(t - h / 2, s - w / 2); M.set(o, Math.floor(((a / TAU + 1) % 1) * 8) & 1 ? 'gold:4.8' : 'cloth:4.2');
        }, { kind: 'metal' }) });
        m.rod([0, 0, 5], [0, 0, 13], 1.6, STEEL, { n: 8 });
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU, p = (r, z) => [Math.cos(a) * r, Math.sin(a) * r, z]; m.pipe([p(0, 12), p(12, 13), p(21, 12), p(23, 5)], 0.7, STEEL, { n: 5 });
            m.pipe([p(10, 5), p(10, 8), p(17, 8), p(17, 5)], 0.5, STEEL, { n: 5 });
        }
        m.ball(0, 0, 14, 2.2, RED, { n: 8, rows: 5 }); m.part('body'); m.anim('roundabout', { kind: 'spin', part: 'roundabout', axis: [0, 0, 1], turnsPerSecond: 0.12 });
    }, { w: 2, h: 2 }),
    // Screen of a drive-in cinema: looks to +x
    CAMOV01: prop((m) => { for (let y = -66; y <= 66; y += 22) {
        m.beam([-2, y, 0], [-2, y, 92], 2, 2, OAK); m.beam([-17, y, 0], [-3, y, 74], 1.6, 1.6, OAK); m.detail(() => { m.beam([-10, y, 34], [-2, y, 34], 1, 1, OAK); m.beam([-6, y, 56], [-2, y, 56], 1, 1, OAK); });
        m.box(-19, y - 2, 0, -14, y + 2, 2, S.concrete);
    } m.box(-1, -74, 22, 2, 74, 96, boards('wood:3.6', 6), { skip: '+x' }); m.box(2, -76, 20, 4, 76, 24, DARK); m.box(2, -76, 94, 4, 76, 98, DARK); m.box(2, -76, 24, 4, -73, 94, DARK); m.box(2, 73, 24, 4, 76, 94, DARK);
        // The picture: a car chase at dusk, a sea battle, painted in two frames
        const film = (k) => M.make((o, s, t, w, h) => {
            const u = s / w, v = t / h, sun = Math.hypot((u - 0.7) * 2, v - 0.5), hill = 0.34 + 0.12 * Math.sin(u * 9 + k) + 0.06 * Math.sin(u * 23);
            M.set(o, v < 0.2 ? (Math.abs(v - 0.1) < 0.012 && M.mod(u * 12 + k * 0.5, 1) < 0.5 ? 'white:6' : 'ink:6') : v < hill ? 'violet:3' : sun < 0.2 ? 'gold:6.4' : v < 0.62 ? 'orange:5.4' : v < 0.8 ? 'blossom:4.4' : 'violet:4.6');
            const x = u - 0.3 - k * 0.04; if (Math.abs(x) < 0.13 && v > 0.13 && v < 0.25) M.set(o, 'red:4.6'); if (Math.abs(x + 0.02) < 0.07 && v >= 0.25 && v < 0.33) M.set(o, 'glass:4');
            if (v > 0.09 && v < 0.16 && Math.abs(Math.abs(x) - 0.08) < 0.026) M.set(o, 'ink:2'); if (o.index === undefined || o.index < 0) M.wear(o, 0);
        }, { kind: 'none', edge: 0 });
        for (const k of [0, 1]) { m.part(`CAMOV01_${k ? 'B' : 'A'}`, {}); m.poly([[2.2 + k * 0.1, -73, 24], [2.2 + k * 0.1, 73, 24], [2.2 + k * 0.1, 73, 94], [2.2 + k * 0.1, -73, 94]], [1, 0, 0], film(k)); } m.part('body');
        m.anim('CAMOV01_A', { kind: 'blink', part: 'CAMOV01_B', seconds: 0.8, on: 0.5 }); m.box(-1, -30, 98, 3, 30, 108, RED, { side: script('gold:5.6', 'red:3.6', { size: 4 }), bevel: 0.6 });
        m.detail(() => { for (let y = -28; y <= 28; y += 4) m.ball(3.4, y, 109, 0.7, lit('warm'), { n: 5, rows: 3 }); }); hedgeRow(m); }, { h: 4 }),
    // Refreshment stand of the cinema
    CAMOV02: prop((m) => {
        m.move(-40, -40, 0); path(m, 4, 4, 76, 76); m.group('house', 0.1); const r = [14, 14, 62, 50];
        storeys(m, r, 0.6, [17], M.bands(metal('white:5.8'), [[0, 4, metal('red:4')]]), { '+y': ['s s s'], '+x': ['w d'], '-x': ['w w'], '-y': ['w . w'] }, { margin: 2, door: RED, frame: metal('white:6') });
        m.box(10, 10, 17.6, 66, 54, 20, RED, { bevel: 0.6, top: S.roof }); K.aircon(m, 20, 20, 20, 10, 8, 5); K.vent(m, 40, 24, 20); wall(m, '+y', r, 38, 14.4, () => awning(m, -23, 23, 2.4, 9, stripes('red:4', 'white:6', 3), 3));
        m.part('CAMOV02_A', { pivot: [38, 40, 20] }); m.lathe(38, 40, [[6, 24], [8, 38]], stripes('red:4', 'white:6', 2.4), { n: 12, open: true });
        for (let i = 0; i < 12; i++) { const a = i * 2.4, q = (i % 4) * 2.1; m.ball(38 + Math.cos(a) * q, 40 + Math.sin(a) * q, 38.6 + (3 - (i % 4)) * 1.1, 2.4, M.paint('gold:6', { kind: 'none' }), { n: 6, rows: 4 }); }
        m.rod([38, 40, 20], [38, 40, 24], 1.6, DARK, { n: 8 }); m.part('house'); m.anim('CAMOV02_A', { kind: 'spin', part: 'CAMOV02_A', axis: [0, 0, 1], turnsPerSecond: 0.1 }); m.group('yard', 0.6);
        parasol(m, 24, 66, 0.6, 'red:4.4'); parasol(m, 54, 66, 0.6, 'gold:4.8'); bin(m, 70, 56, 0.6, 'red:4'); K.sign(m, '+x', 71, 24, 0.6, 9, 11, script('gold:5.6', 'cloth:3', { size: 1.7 }), { post: 3 });
    }, { w: 2, h: 2 }),
    ...Object.fromEntries(Object.keys(NATIONS).map((id) => [id, prop((m) => nationFlag(m, id))])),
    // ---- terrain
    LT_GEN01: thing((m) => arm(m)), LT_GEN02: thing((m) => arm(m.rotZ(TAU / 4))), LT_GEN03: thing((m) => arm(m, 2)), LT_GEN04: thing((m) => arm(m.rotZ(TAU / 4), 2)), LT_SGN01: thing((m) => { arm(m); m.rotZ(TAU / 4); m.detail(() => face(m, 1, 0, 16, 9, 5, road('conifer:4', 'white:6', () => false))); }), LT_SGN02: thing((m) => { arm(m.rotZ(TAU / 4)); face(m, 1, 0, 16, 9, 5, road('conifer:4', 'white:6', () => false)); }),
    LT_SGN03: thing((m) => { parkLamp(m, 2); face(m, 0.8, 0, 14, 8, 4.4, road('cloth:4', 'white:6', () => false)); }), LT_SGN04: thing((m) => { parkLamp(m.rotZ(TAU / 4), 2); face(m, 0.8, 0, 14, 8, 4.4, road('cloth:4', 'white:6', () => false)); }), LT_EUR01: thing((m) => parkLamp(m)), LT_EUR02: thing((m) => parkLamp(m, 3)),
    POLE01: thing((m) => telephone(m)), POLE02: thing((m) => telephone(m.rotZ(TAU / 4))), ...Object.fromEntries(SIGNS.map((draw, i) => [`SIGN0${i + 1}`, thing(draw)])),
    TRFF01: thing((m) => traffic(m, true, 2)), TRFF02: thing((m) => traffic(m.rotZ(TAU / 4), true, 0)), TRFF03: thing((m) => traffic(m, false, 2)), TRFF04: thing((m) => traffic(m.rotZ(TAU / 4), false, 0)),
    HDSTN01: thing((m) => {
        const s = M.paint('stone:4.6', { grain: 0.24 }), d = M.paint('stone:3.6', { grain: 0.24 }), soil = M.paint('leaf:2.8', { kind: 'none', grain: 0.3 }), slabAt = (x, y, h, k) => {
            m.box(x - 0.9, y - 3.4, 0, x + 0.9, y + 3.4, h, k ? d : s, { bevel: 0.3 }); if (k < 2) m.push().move(x, y, h).rotY(TAU / 4).lathe(0, 0, [[3.4, -0.9], [3.4, 0.9]], k ? d : s, { n: 14 }).pop();
            m.box(x + 1.4, y - 3, 0, x + 12, y + 3, 1.2, soil, { bevel: 0.8 });
        };
        slabAt(-14, -12, 7, 0); slabAt(-14, 1, 8.4, 1); slabAt(-14, 13, 6, 2); m.box(3, -13.4, 0, 6, -10.4, 2, d); m.box(3.8, -12.7, 2, 5.2, -11.1, 14, s); m.box(3.8, -15.6, 8.6, 5.2, -8.2, 10.4, s);
        m.box(8, -14.6, 0, 18, -9, 1.2, soil, { bevel: 0.8 }); slabAt(4, 2, 7.4, 0); slabAt(4, 13, 8, 1);
        m.detail(() => { for (const [x, y, c] of [[-10, -12, 'red:4.6'], [-10, 13, 'white:6'], [9, 2, 'gold:5.4']]) m.ball(x, y, 1.6, 1.3, bloom(c), { n: 6, rows: 3 }); });
    }),
    SPKR01: thing((m) => {
        m.cyl(0, 0, 0, 1, 2, 1.8, S.concrete, { n: 8 }); m.rod([0, 0, 1], [0, 0, 12], 0.6, STEEL, { n: 6 });
        for (const s of [-1, 1]) {
            m.box(-1, s * 2 - 1.2, 9, 1, s * 2 + 1.2, 13, metal('steel:5'), { side: S.louvreDark, bevel: 0.3 }); m.detail(() => m.pipe([[0, s * 2, 9], [0.6, s * 2.4, 5], [0, s * 0.6, 7]], 0.25, S.black, { n: 3 }));
        }
    }),
    ...Object.fromEntries(boxes.map((draw, i) => [`BOXES0${i + 1}`, thing(draw)])),
    // ---- overlays
    ...Object.fromEntries([1, 0, 2, 7].map((k, i) => [`CRAT0${i + 1}`, thing(boxes[k], 'overlay')])), CRAT0A: thing(boxes[6], 'overlay'), CRAT0B: thing(boxes[8], 'overlay'), CRAT0C: thing(boxes[3], 'overlay'),
    DRUM01: thing((m) => K.drums(m, 0, 0, 0, [[0, 0, DRUM.red], [4.8, 1, DRUM.blue], [1.4, 5, DRUM.red]]), 'overlay'), DRUM02: thing((m) => { lying(m, 0, 0, 0, 0.3, DRUM.red); K.drums(m, 6, -4, 0, [[0, 0, DRUM.yellow]]); }, 'overlay'),
    PALET01: thing((m) => K.pallet(m, -7, -6, 0, 14, 12), 'overlay'), PALET02: thing((m) => { K.pallet(m, -7, -6, 0, 14, 12); K.crate(m, -6, -5, 1.6, 6, 5, 5); K.crate(m, 1, -5, 1.6, 5, 9, 6); }, 'overlay'), PALET03: thing((m) => { for (let i = 0; i < 4; i++) K.pallet(m, -7 + (i % 2) * 0.8, -6 + (i & 1) * 0.6, i * 1.7, 14, 12); }, 'overlay'), PALET04: thing((m) => {
        K.pallet(m, -7, -6, 0, 14, 12); K.drums(m, -4, -3, 1.6, [[0, 0, DRUM.blue], [4.6, 0, DRUM.blue], [0, 4.8, DRUM.blue], [4.6, 4.8, DRUM.red]]);
    }, 'overlay'),
    CRATE: thing((m) => prize(m), 'overlay'), WCRATE: thing((m) => prize(m, true), 'overlay'),
};
function hedgeRow(m) { for (let y = -70; y <= 70; y += 14) bush(m, 8, y, 3, { c: (y / 14) & 1 ? 'red:4.6' : undefined }); }
