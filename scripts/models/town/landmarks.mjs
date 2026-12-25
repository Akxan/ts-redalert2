// Washington, Paris, Moscow, Mexico: landmarks of the world and the streets around them.
import {
    FELT, IRON, K, M, OAK, PAVE, S, TAU, awning, bench, bloom, board, brick, bush, car, flatRoof, gabled, hash, hedge, ledge, lime, lit, mansard, metal, parasol, path, prop, quoins, script, slopes, smallTree,
    spanOf, stack, stone, storeys, stripes, structure, tiles, tub, wall, wood,
} from './kit.mjs';
import { conifer, oct, onion, vault } from '../lib/parts.mjs';
import { clutter, palm, portico, strip, tower } from './city.mjs';
import { fountain } from './houses.mjs';

const MARBLE = stone('white:5.6', 11, 7), LIME = stone('cream:5.4', 10, 6), CREAM = stone('cream:5', 9, 5), PATINA = M.steel('teal:4', { px: 8, py: 8, rivets: false, kind: 'none' }), SLATE = tiles('asphalt:3.4'), PALE = S.concreteLight, SIDES = ['+x', '-x', '+y', '-y'];
const row = (l, n) => Array.from({ length: n }, (_, i) => l[i % l.length]).join(' '), counts = (r, p) => ({ x: Math.max(1, Math.floor((r[3] - r[1] - 5) / p)), y: Math.max(1, Math.floor((r[2] - r[0] - 5) / p)) });
const lawn = (m, x0, y0, x1, y1, c = 'field:4.4') => m.box(x0, y0, 0, x1, y1, 0.7, M.grass(c)), columnsRound = (m, x, y, r, n, z0, z1, mat, w = 1.6, from = 0) => { for (let i = 0; i < n; i++) {
    const a = from + (i / n) * TAU; m.lathe(x + Math.cos(a) * r, y + Math.sin(a) * r, [[w * 1.4, z0], [w * 1.4, z0 + 1], [w, z0 + 1.6], [w * 0.86, z1 - 2], [w * 1.4, z1 - 1], [w * 1.4, z1]], mat, { n: 8, smooth: true });
} };
const steps = (m, r, z0, n, high, wide, mat) => { for (let i = 0; i < n; i++) m.box(r[0] - (n - i) * wide, r[1] - (n - i) * wide, z0 + i * high, r[2] + (n - i) * wide, r[3] + (n - i) * wide, z0 + (i + 1) * high, mat); };
const stars = M.make((o, s, t, w, h) => M.set(o, s < w * 0.42 && t > h * 0.46 ? (M.mod(s, 2.4) < 1 && M.mod(t, 2.4) < 1 ? 'white:6.4' : 'cloth:3') : Math.floor((t / h) * 7) & 1 ? 'white:6.2' : 'red:4'), { kind: 'none', edge: 0 });
const pole = (m, name, x, y, z, h, mat = stars, w = 20) => {
    m.rod([x, y, z], [x, y, z + h], 0.7, S.pipe, { n: 6 }); m.ball(x, y, z + h + 0.6, 1, S.yellow, { n: 6, rows: 4 }); m.part(name, { pivot: [x, y, z + h - 6], casts: false });
    m.push().move(x, y, 0).rotZ(-TAU / 8).flag(0.6, 0, z + h - 0.4, w, w * 0.6, mat, { depth: 2 }).pop(); m.part(m.parts[m.home].name);
};

// ---------------------------------------------------------------- Washington
// Public building of pale stone: rows of windows, cornice, a portico on every side named.
const office = (w, h, { floors = 3, wall: mat = LIME, porches = ['+y'], dome, roof, court, half = 26, n = 6 } = {}) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, r = [8, 8, W - (porches.includes('+x') ? 24 : 12), H - 26], c = counts(r, 13.5), levels = [16, ...Array(floors - 1).fill(14)], z1 = 3 + levels.reduce((a, b) => a + b, 0);
    m.group('base'); m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, PAVE); m.box(r[0] - 3, r[1] - 3, 0.8, r[2] + 3, r[3] + 3, 3, S.concrete);
    m.group('house', 0.08);
    storeys(m, r, 3, levels, mat, { '+y': [row('w', c.y)], '-y': [row('wwd', c.y), row('w', c.y)], '+x': [row('w', c.x)], '-x': [row('w', c.x)] }, { frame: metal('white:6'), lintel: PALE, band: PALE, foot: S.concreteDark, margin: 2.5, w: 5.8, h: 8.4, sill: 3, lit: 0.3 });
    quoins(m, r, 4, z1 - 3, PALE);
    for (const s of porches) {
        const [a, b] = spanOf(s, r); wall(m, s, r, (a + b) / 2, 0.8, () => { portico(m, Math.min(half, (b - a) * 0.4), 5, z1 - 14, { n, out: 11, pediment: 9 }); m.box(-3.6, 0, 5, 3.6, 0.6, 18, wood('wood:3')); });
    }
    m.group('roof', 0.4); if (roof) roof(m, r, z1);
    else { flatRoof(m, r, z1, { cap: PALE, teeth: 5, h: 3.4 }); if (court) { const q = [r[0] + 22, r[1] + 20, r[2] - 22, r[3] - 20]; K.skylight(m, ...q, z1, 6); } else clutter(m, r, z1, { mat, tank: false, turn: 'fan', seed: w * h }); }
    if (dome) {
        const x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2, R = dome; m.prism(oct(x, y, R + 5), z1, z1 + 5, mat); m.lathe(x, y, [[R - 1, z1 + 5], [R - 1, z1 + 20]], mat, { n: 18, open: true });
        columnsRound(m, x, y, R + 1, 14, z1 + 5, z1 + 19, MARBLE, 1.1); m.lathe(x, y, [[R + 3, z1 + 19], [R + 3, z1 + 22], [R, z1 + 22]], MARBLE, { n: 18 }); m.dome(x, y, z1 + 22, R, R * 0.92, PATINA, { n: 18, rows: 6 });
        m.lathe(x, y, [[3.6, z1 + 21 + R * 0.92], [3.4, z1 + 28 + R * 0.92], [4.2, z1 + 29 + R * 0.92], [2, z1 + 32 + R * 0.92], [0.3, z1 + 40 + R * 0.92]], MARBLE, { n: 8 });
    }
    m.group('garden', 0.6); for (const x of [0.12, 0.88]) smallTree(m, W * x, H - 11, 24, 7, x < 0.5 && w > 3 ? 'blossom:5.6' : undefined); hedge(m, W * 0.2, H - 6, W * 0.36, H - 3, 4);
    hedge(m, W * 0.64, H - 6, W * 0.8, H - 3, 4); for (const x of [0.4, 0.6]) K.lamp(m, W * x, H - 4, 0.8, 19, IRON, { side: '+y', reach: 3 }); bench(m, W * 0.28, H - 11, 0.8, 0); if (w > 3) pole(m, 'flag', W - 7, H - 8, 0.8, 52);
    m.hole(r[2] - 12, r[3], z1 - 9, 12).hole(r[0] + 8, r[1] + 8, z1 - 3, 11).hole(r[2], r[1] + 16, 18, 9);
}, { men: 10, ruin: 'stone' });
const pentagon = (k) => structure(4, 4, (m) => {
    // Four pieces make the building with five sides around a court in the middle of 8 x 8 cells
    const [i, j] = [[0, 0], [1, 0], [1, 1], [0, 1]][k], ring = (r) => {
        const p = Array.from({ length: 5 }, (_, q) => { const a = -TAU / 4 + (q * TAU) / 5; return [160 - i * 160 + Math.cos(a) * r, 168 - j * 160 + Math.sin(a) * r]; }); return clip(p);
    };
    m.group('base'); m.box(0, 0, 0, 160, 160, 0.7, M.grass('field:4.2')); m.group('rings', 0.1);
    for (const [out, inn, z] of [[156, 128, 27], [122, 96, 24], [90, 68, 21]]) { const A = ring(out), B = ring(inn); ringWalls(m, A, 0.7, z, LIME, true); ringWalls(m, B, 0.7, z, LIME, false); ringTop(m, A, B, z); }
    m.detail(() => { for (let q = 0; q < 7; q++) {
        const x = 14 + ((q * 53) % 132), y = 20 + ((q * 37) % 120), [u, v] = [x + i * 160 - 160, y + j * 160 - 168], d = Math.hypot(u, v); if (d > 134 && d < 142) K.aircon(m, x - 4, y - 3, 27, 9, 7, 4.4);
    } });
    m.group('court', 0.5); const court = ring(56); if (court.length > 2) m.poly(court.map(([x, y]) => [x, y, 0.8]), [0, 0, 1], PAVE);
    for (const [x, y] of [[8, 8], [152, 8], [8, 152], [152, 152]]) { const d = Math.hypot(x + i * 160 - 160, y + j * 160 - 168); if (d > 170 || d < 50) smallTree(m, x, y, 25, 8); }
    car(m, i ? 30 : 120, j ? 152 : 8, 0, 'olive:4', 'van', 0.7); pole(m, 'flag', i ? 150 : 10, j ? 140 : 20, 0.7, 50);
    m.hole(80, 80, 22, 14).hole(i ? 40 : 120, j ? 40 : 120, 20, 12);
}, { men: 10, ruin: 'stone' });
// Outline cut to the square 0..160
function clip(p) {
    let out = p;
    for (const [axis, at, sign] of [[0, 0, 1], [0, 160, -1], [1, 0, 1], [1, 160, -1]]) {
        const next = [];
        out.forEach((a, q) => {
            const b = out[(q + 1) % out.length], da = (a[axis] - at) * sign, db = (b[axis] - at) * sign; if (da >= 0) next.push(a);
            if (da * db < 0) { const f = da / (da - db); next.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
        });
        out = next;
    }
    return out;
}
const onEdge = (a, b) => [0, 1].some((q) => Math.abs(a[q] - b[q]) < 0.01 && (Math.abs(a[q]) < 0.01 || Math.abs(a[q] - 160) < 0.01));
function ringWalls(m, p, z0, z1, mat, outward) {
    p.forEach((a, q) => {
        const b = p[(q + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1 || onEdge(a, b)) return; const s = outward ? 1 : -1, n = [(b[1] - a[1]) * s, (a[0] - b[0]) * s, 0];
        m.poly([[...a, z0], [...b, z0], [...b, z1], [...a, z1]], n, M.windows(mat, { bw: 8, bh: 8.4, ww: 0.44, wh: 0.52, lit: 0.24, base: 2 })); m.beam([...a, z1 + 0.4], [...b, z1 + 0.4], 2, 2.6, PALE);
    });
}
function ringTop(m, A, B, z) { for (let q = 0; q < A.length; q++) {
    const a = A[q], b = A[(q + 1) % A.length]; if (onEdge(a, b)) continue; const nearest = (p) => B.reduce((x, y) => (Math.hypot(y[0] - p[0], y[1] - p[1]) < Math.hypot(x[0] - p[0], x[1] - p[1]) ? y : x), B[0]);
    if (!B.length) continue; m.poly([[...a, z], [...b, z], [...nearest(b), z], [...nearest(a), z]], [0, 0, 1], FELT);
} }

export const washington = {
    CAWASH01: structure(4, 4, (m) => { // White House: bow of columns, portico, wings, garden
        const w = lime('white:6'), r = [22, 26, 138, 92], st = { frame: metal('white:6.4'), lintel: PALE, band: metal('white:6.4'), foot: S.concreteLight, margin: 3, w: 6, h: 9, sill: 3, lit: 0.34 };
        m.group('base'); lawn(m, 1, 1, 159, 159); path(m, 60, 100, 100, 158, PAVE, 0.9); m.group('house', 0.08);
        storeys(m, r, 0.7, [18, 17, 13], w, { '+y': ['w w w . . . w w w', 'w w w . . . w w w', 'w w w w w w w w w'], '-y': ['w w w w d w w w w', 'w w w w w w w w w'], '+x': ['w w w w'], '-x': ['w w w w'] }, st);
        for (const q of [[4, 40, 22, 78], [138, 40, 156, 78]]) { const z = storeys(m, q, 0.7, [17], w, { '+y': ['w'], '-y': ['w'], '+x': ['v v v'], '-x': ['v v v'] }, st); flatRoof(m, q, z, { cap: w, h: 3 }); }
        // Bow with columns to the garden
        m.lathe(80, 92, [[20, 0.7], [20, 3.4], [17.4, 3.4]], w, { n: 18 }); m.lathe(80, 92, [[14, 3.4], [14, 48]], w, { n: 16, open: true });
        for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI, x = 80 + Math.cos(a) * 17, y = 92 + Math.sin(a) * 17; m.lathe(x, y, [[1.9, 3.4], [1.9, 5], [1.4, 6], [1.2, 42], [2, 44], [2, 45]], w, { n: 8, smooth: true }); }
        m.detail(() => { for (let i = 0; i < 6; i++) for (const z of [6, 24]) m.push().move(80, 92, z).rotZ(((i + 0.5) / 6) * Math.PI).box(13.2, -2.6, 0, 14.5, 2.6, 11, i % 3 ? S.glassDark : lit('window')).pop(); });
        m.lathe(80, 92, [[20, 45], [20, 49], [18.4, 49], [18.4, 52], [16.8, 52], [16.8, 49.4]], w, { n: 18, top: FELT });
        K.rail(m, Array.from({ length: 9 }, (_, i) => [80 + Math.cos((i / 8) * Math.PI) * 18.6, 92 + Math.sin((i / 8) * Math.PI) * 18.6]), 24, 4, metal('white:6'), { gap: 9 });
        wall(m, '-y', r, 80, 0.7, () => portico(m, 22, 3, 40, { n: 4, out: 13, pediment: 9, mat: w }));
        m.group('roof', 0.4); flatRoof(m, r, 48.7, { cap: w, h: 4, teeth: 5 }); m.box(34, 38, 48.7, 126, 80, 56, w, { top: FELT }); for (const x of [44, 116]) stack(m, x - 3, 54, 48, 64, { w: 7, d: 5, mat: w, pots: 3 });
        K.vent(m, 60, 50, 56); K.vent(m, 100, 66, 56); pole(m, 'flag', 80, 59, 56, 30);
        m.group('garden', 0.6); fountain(m, 80, 132, 0.9, 10);
        for (const s of [-1, 1]) {
            hedge(m, 80 + s * 44 - 14, 106, 80 + s * 44 + 14, 110, 4); m.box(80 + s * 44 - 12, 114, 0.7, 80 + s * 44 + 12, 120, 2.4, bloom(s < 0 ? 'red:4.6' : 'gold:5.4', 0.7), { bevel: 0.6 });
            smallTree(m, 80 + s * 64, 140, 28, 10); smallTree(m, 80 + s * 34, 146, 22, 7, 'blossom:5.6'); K.lamp(m, 80 + s * 23, 112, 0.9, 19, IRON, { side: '+y', reach: 3 });
        }
        for (let x = 6; x < 156; x += 12.4) if (Math.abs(x - 80) > 22) m.detail(() => {
            m.box(x - 0.8, 155.4, 0, x + 0.8, 157, 8, w); m.beam([x, 156.2, 6], [Math.min(156, x + 12.4), 156.2, 6], 0.5, 0.5, IRON); m.beam([x, 156.2, 2], [Math.min(156, x + 12.4), 156.2, 2], 0.5, 0.5, IRON);
        });
        m.hole(120, 92, 34, 13).hole(40, 30, 46, 12).hole(74, 108, 44, 8);
    }, { ruin: 'stone' }),
    CAWASH03: office(4, 3, { floors: 3, half: 34, n: 8, court: true }), CAWASH04: office(4, 4, { floors: 4, dome: 22, half: 30, n: 7 }), CAWASH05: office(4, 2, { floors: 4, half: 24, n: 5, wall: stone('sand:5', 10, 6) }), CAWASH06: office(4, 4, { floors: 3, porches: ['+y', '+x'], court: true, wall: MARBLE }),
    CAWASH07: office(3, 3, { floors: 5, half: 20, n: 5, wall: brick('brick:4'), roof: (m, r, z) => mansard(m, r, z, 14, { roof: SLATE, wall: PALE, dormers: { '+y': 4, '+x': 4, '-y': 4, '-x': 4 } }) }), CAWASH08: tower(3, 4, { wall: LIME, tiers: [[0, 96], [16, 128]], crown: 'mansard', fill: strip('stone:3.4') }), CAWASH09: office(3, 3, { floors: 5, wall: stone('sand:5', 10, 6), half: 20, n: 5 }),
    CAWASH10: office(4, 4, { floors: 5, porches: ['+y', '+x'], court: true, half: 24, n: 5 }), CAWASH11: office(4, 4, { floors: 5, wall: stone('stone:5', 10, 6), half: 36, n: 9 }), CAWASH13: office(3, 4, { floors: 3, dome: 20, half: 22, n: 5, wall: MARBLE }), CAWASH17: office(6, 4, { floors: 3, dome: 26, half: 34, n: 8 }),
    CAWA2A: pentagon(0), CAWA2B: pentagon(1), CAWA2C: pentagon(2), CAWA2D: pentagon(3),
    CAWSH12: structure(3, 3, (m) => { // Needle of marble, flags in a ring
        m.group('base'); lawn(m, 1, 1, 119, 119); m.lathe(60, 60, [[46, 0.7], [45.4, 1.6]], PAVE, { n: 24 }); m.lathe(60, 60, [[26, 1.6], [25.4, 3]], S.slab, { n: 24 }); m.group('needle', 0.1);
        m.texels(1, () => m.prism([[48, 48], [72, 48], [72, 72], [48, 72]], 3, 176, MARBLE, { taper: 0.66 })); m.prism([[52, 52], [68, 52], [68, 68], [52, 68]], 176, 194, MARBLE, { taper: 0.03 });
        m.detail(() => {
            for (const s of SIDES) wall(m, s, [52.4, 52.4, 67.6, 67.6], 60, 178, () => { for (const x of [-3, 1.4]) m.push().move(x, 0, 0).rotX(0.42).box(0, -0.4, 0, 1.6, 0.5, 2.6, S.dark).pop(); });
            m.box(56, 71.6, 3, 64, 73, 14, S.steelDark);
        });
        m.group('flags', 0.6);
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU, x = 60 + 40 * Math.cos(a), y = 60 + 40 * Math.sin(a); m.rod([x, y, 1.6], [x, y, 28], 0.4, S.pipe, { n: 5 });
            m.push().move(x, y, 0).rotZ(-TAU / 8).flag(0.4, 0, 27.6, 10, 6, stars, { depth: 1.2, n: 3 }).pop();
        }
        for (const [x, y] of [[10, 10], [110, 110], [110, 10], [10, 110]]) smallTree(m, x, y, 24, 8, 'blossom:5.6'); for (const y of [36, 84]) K.spotlight(m, 100, y, 1.6, [-1, (60 - y) / 40, 1], 1.4); m.hole(70, 66, 80, 8);
    }, { ruin: 'stone' }),
    CAWASH14: structure(3, 3, (m) => { // Round temple with a flat dome
        m.group('base'); m.lathe(60, 60, [[58, 0], [58, 2], [54, 2], [54, 4], [50, 4], [50, 6], [46, 6], [46, 8]], MARBLE, { n: 28 }); m.group('temple', 0.15); m.lathe(60, 60, [[27, 8], [27, 34]], MARBLE, { n: 24, open: true });
        columnsRound(m, 60, 60, 37, 20, 8, 32, MARBLE, 1.7); m.lathe(60, 60, [[40, 32], [41, 33], [41, 37], [39, 38], [30, 38], [29, 42], [27.4, 44]], MARBLE, { n: 28 });
        m.dome(60, 60, 44, 27, 15, stone('white:5.8', 8, 6), { n: 24, rows: 5 }); m.lathe(60, 60, [[5, 58], [4, 60], [0, 61]], MARBLE, { n: 12 });
        m.push().move(60, 88, 0); m.box(-18, 0, 8, 18, 18, 10, MARBLE); for (let i = 0; i < 6; i++) m.lathe(-15 + i * 6, 15, [[1.9, 10], [1.4, 11.4], [1.3, 30], [2, 32]], MARBLE, { n: 8 }); m.box(-19, -4, 32, 19, 18, 36, MARBLE);
        m.extrude('y', [[-20, 36], [20, 36], [0, 44]], -8, 19, MARBLE, { sides: [MARBLE, FELT, FELT] }); m.box(-6, -0.4, 8, 6, 0.2, 26, S.dark); m.pop(); K.stairs(m, 44, 106, 0, 8, 32, '+y', MARBLE);
        m.lathe(60, 60, [[4, 8], [3.4, 12], [2.4, 13], [2, 22], [2.6, 25], [1.4, 30]], metal('copper:3'), { n: 8 }); for (const [x, y] of [[8, 8], [112, 8], [8, 112], [112, 112]]) smallTree(m, x, y, 22, 7, 'blossom:5.6');
        m.hole(90, 66, 34, 11).hole(44, 80, 50, 9);
    }, { ruin: 'stone' }),
    CAWASH15: structure(3, 4, (m) => { // Temple with 36 columns and the seated figure
        const r = [22, 22, 86, 134]; m.group('base'); steps(m, r, 0, 4, 2.6, 4, MARBLE); m.box(...r.slice(0, 2), 10.4, ...r.slice(2), 12, MARBLE); m.group('temple', 0.15); m.box(32, 34, 12, 72, 122, 40, MARBLE);
        m.box(71, 60, 12, 73, 96, 34, S.dark);
        for (const [n, f] of [[11, (i) => [[26, 27 + i * 10.2], [82, 27 + i * 10.2]]], [5, (i) => [[37.2 + i * 11.2, 27], [37.2 + i * 11.2, 129]]]]) for (let i = 0; i < n; i++) for (const [x, y] of f(i)) m.lathe(x, y, [[2.4, 12], [1.9, 13.4], [1.6, 34], [2.6, 36]], MARBLE, { n: 8, smooth: true });
        m.box(21, 21, 36, 87, 135, 43, MARBLE, { bevel: 0.6 }); m.box(30, 32, 43, 78, 124, 51, MARBLE, { top: FELT }); ledge(m, 30, 32, 78, 124, 49, 2, 1.4, MARBLE);
        m.detail(() => { for (let y = 26; y < 134; y += 9) for (const x of [20.6, 87]) m.lathe(x + 0.2, y, [[1.8, 38], [1.8, 41]], PALE, { n: 8 }); });
        m.box(56, 70, 12, 68, 86, 18, MARBLE); m.box(56, 69, 18, 60, 87, 34, MARBLE); m.box(60, 73, 18, 69, 83, 22, lime('white:6')); m.box(59, 74, 22, 65, 82, 31, lime('white:6'), { bevel: 1 });
        m.ball(63, 78, 34, 2.8, lime('white:6'), { n: 8, rows: 6 }); m.box(64, 72, 22, 70, 74, 25, lime('white:6')); m.box(64, 82, 22, 70, 84, 25, lime('white:6')); m.box(68, 74, 12, 71, 77, 22, lime('white:6'));
        m.box(68, 79, 12, 71, 82, 22, lime('white:6')); m.point('lamp', 74, 78, 34);
        K.stairs(m, 102, 58, 0, 12, 40, '+x', MARBLE); m.group('park', 0.5); for (const y of [10, 40, 116, 150]) smallTree(m, 112, y, 24, 7, y > 100 ? 'blossom:5.6' : undefined); hedge(m, 4, 4, 8, 154);
        m.hole(84, 110, 38, 11).hole(40, 30, 46, 9);
    }, { ruin: 'stone' }),
    CAWASH16: castle(),
    CAWASH18: structure(2, 2, (m) => {
        const water = M.paint('teal:4.6', { gloss: 0.8, kind: 'none' }), jet = M.paint('glass:6.4', { kind: 'none' }); m.group('basin');
        m.lathe(40, 40, [[37, 0], [37, 5], [34, 6], [33, 5], [33, 3]], MARBLE, { n: 28, top: water }); m.lathe(40, 40, [[7, 3], [6, 9], [16, 13], [17, 15], [15, 14.4]], MARBLE, { n: 20, top: water });
        m.lathe(40, 40, [[3, 14], [2.6, 22], [8, 25], [8.4, 26.4], [7, 26]], MARBLE, { n: 16, top: water }); m.lathe(40, 40, [[1.4, 26], [1.8, 30], [0, 32]], MARBLE, { n: 8 });
        m.part('CAWSH18A', { pivot: [40, 40, 26], casts: false }); m.lathe(40, 40, [[0.8, 31], [0.6, 46], [0, 50]], jet, { n: 6 });
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU, c = Math.cos(a), s = Math.sin(a); m.pipe([[40 + c * 7.6, 40 + s * 7.6, 26.4], [40 + c * 11, 40 + s * 11, 24], [40 + c * 12.6, 40 + s * 12.6, 15]], 0.35, jet, { n: 4 });
            m.pipe([[40 + c * 30, 40 + s * 30, 4], [40 + c * 26, 40 + s * 26, 13], [40 + c * 21, 40 + s * 21, 13], [40 + c * 18, 40 + s * 18, 4]], 0.4, jet, { n: 4 });
        }
        m.part('basin'); m.anim('CAWSH18A', { kind: 'spin', part: 'CAWSH18A', axis: [0, 0, 1], turnsPerSecond: 0.06 });
        for (let i = 0; i < 6; i++) {
            const a = ((i + 0.5) / 6) * TAU; m.lathe(40 + Math.cos(a) * 35, 40 + Math.sin(a) * 35, [[1.4, 6], [1, 8], [2, 9.4], [2, 10]], MARBLE, { n: 8 });
            m.ball(40 + Math.cos(a) * 35, 40 + Math.sin(a) * 35, 11, 1.8, bloom('red:4.6'), { n: 6, rows: 4 });
        }
    }),
    CAWASH19: structure(4, 4, (m) => { // Six soldiers raise a flag on a rock
        const bronze = metal('copper:2.4'), rock = M.paint('stone:3.2', { grain: 0.4, spread: 2 }); m.group('base'); lawn(m, 1, 1, 159, 159); m.lathe(80, 80, [[66, 0.7], [65, 1.8]], PAVE, { n: 28 });
        steps(m, [46, 50, 114, 110], 1.8, 3, 2, 4, S.concreteDark); m.box(46, 50, 7.8, 114, 110, 19, stone('ink:6', 12, 11), { bevel: 0.8 });
        wall(m, '+y', [46, 50, 114, 110], 80, 10, () => m.box(-28, 0, 0, 28, 0.5, 6, metal('ink:5'), { front: script('gold:5.6', 'ink:5', { size: 2.4 }) }));
        wall(m, '+x', [46, 50, 114, 110], 80, 10, () => m.box(-24, 0, 0, 24, 0.5, 6, metal('ink:5'), { front: script('gold:5.6', 'ink:5', { size: 2.4 }) }));
        m.group('men', 0.2);
        m.loft([[34, 28, 19], [28, 22, 25], [16, 13, 32], [6, 5, 36]].map(([a, b, z], j) => Array.from({ length: 12 }, (_, i) => {
            const t = (i / 12) * TAU, k = 0.84 + hash(i, j, 5) * 0.32; return [80 + Math.cos(t) * a * k, 80 + Math.sin(t) * b * k, z + (hash(i, j, 9) - 0.5) * 3];
        })), rock, { crease: 8 });
        const foot = [62, 80, 33], top = [106, 80, 104], at = (f) => foot.map((v, i) => v + (top[i] - v) * f); m.rod(foot, top, 1, S.pipe, { n: 6 });
        const man = (x, y, z, lean, grip) => {
            m.push().move(x, y, z).rotY(lean); for (const s of [-1, 1]) m.pipe([[s * 3.4, s * 1.8, 0], [s * 1.4 + 1.6, s * 1.8, 7], [0, s * 1.4, 13]], 1.7, bronze, { n: 6 });
            m.lathe(0, 0, [[2.8, 12], [3.2, 16], [3.9, 22], [2, 25]], bronze, { n: 8, smooth: true }); m.ball(0.6, 0, 27.6, 2.5, bronze, { n: 8, rows: 5 }); m.lathe(0.4, 0, [[3.3, 27.6], [2.6, 30], [0, 31]], bronze, { n: 8 });
            m.box(-5.4, -2.4, 15, -2.6, 2.4, 23, bronze, { bevel: 0.6 }); m.pop(); const g = at(grip), c = Math.cos(lean), s = Math.sin(lean), S0 = (u, q) => [x + 21 * s, y + u, z + 21 * c + q];
            for (const u of [-3, 3]) m.pipe([S0(u, 0), [(x + 21 * s + g[0]) / 2, y + u * 0.8, (z + 21 * c + g[2]) / 2 - 1], g], 1.25, bronze, { n: 5 });
        };
        man(56, 76, 29, 0.36, 0.2); man(60, 85, 28, 0.34, 0.24); man(68, 74, 31, 0.3, 0.32); man(72, 86, 31, 0.28, 0.36); man(80, 77, 33, 0.18, 0.44); man(91, 81, 32, -0.16, 0.42);
        m.part('CAWA19_A', { pivot: at(0.86), casts: false }); m.push().move(...at(0.99)).rotZ(-TAU / 8).flag(0, 0, 0, 30, 18, stars, { depth: 3 }).pop(); m.part('men'); m.group('park', 0.6);
        for (const [x, y] of [[14, 14], [146, 14], [14, 146], [146, 146]]) smallTree(m, x, y, 28, 10); for (const [x, y] of [[80, 146], [146, 80]]) bench(m, x, y, 1.8, x > 100 ? TAU / 4 : 0);
        for (const [x, y] of [[36, 124], [124, 124]]) K.spotlight(m, x, y, 1.8, [80 - x, 80 - y, 30], 1.6); m.hole(104, 104, 14, 9);
    }),
    CACOLO01: structure(5, 3, (m) => { // Chapel of seventeen sharp gables
        const alu = M.steel('steel:5.6', { px: 9, py: 12, rivets: false }), panes = [M.glass('glass:4.4', { px: 4, py: 5, frame: 'steel:3', lit: 0.4 }), M.glass('violet:4', { px: 4, py: 5, frame: 'steel:3', lit: 0.4 })];
        m.group('base'); m.box(2, 2, 0, 198, 118, 4, S.concrete, { bevel: 0.8 }); m.box(14, 22, 4, 186, 98, 9, S.slab, { bevel: 0.6 }); m.group('spires', 0.15);
        for (let i = 0; i < 9; i++) {
            const x = 20 + i * 18, tip = [x + 9, 60, 128];
            for (const s of [-1, 1]) {
                m.poly([[x, 60 + s * 36, 9], [x + 9, 60 + s * 40, 30], tip], [-1, s * 0.5, 0.3], alu); m.poly([[x + 18, 60 + s * 36, 9], [x + 9, 60 + s * 40, 30], tip], [1, s * 0.5, 0.3], alu);
                m.poly([[x, 60 + s * 36, 9], [x + 18, 60 + s * 36, 9], [x + 9, 60 + s * 40, 30]], [0, s, -0.2], panes[i & 1]);
            }
            m.poly([[x, 24, 9], [x, 96, 9], tip], [-1, 0, 0.1], panes[(i + 1) & 1]); m.poly([[x + 18, 24, 9], [x + 18, 96, 9], tip], [1, 0, 0.1], panes[(i + 1) & 1]);
            m.rod([...tip.slice(0, 2), 124], [x + 9, 60, 140], 0.5, S.chrome, { n: 5, r1: 0.1 });
        }
        m.box(182, 46, 9, 192, 74, 30, alu, { bevel: 0.6 }); K.door(m, '+x', 192, 54, 9, 12, 14, S.glassDark); K.stairs(m, 194, 48, 0, 9, 24, '+x', S.concreteLight); m.group('garden', 0.6);
        for (const x of [16, 60, 140, 184]) smallTree(m, x, 110, 20, 6); K.lamp(m, 100, 112, 4, 18, S.pipeDark, { side: '+y' }); m.hole(120, 90, 50, 11).hole(50, 40, 70, 10);
    }, { ruin: 'steel' }),
    CAARMY01: tent(3, 2), CAARMY02: tent(1, 1), CAARMY03: tent(1, 1, true), CAARMY04: tent(1, 1, false, 'sand:4.4'),
};
function tent(w, h, turn, c = 'olive:4') {
    return structure(w, h, (m) => {
        const canvas = M.cloth(c, { fold: 0.24, pitch: 7, kind: 'none' }), W = w * 40, H = h * 40, r = w > 1 ? [8, 10, W - 10, H - 22] : [6, 6, 33, 31]; m.group('tent'); if (turn) m.move(20, 20, 0).rotZ(TAU / 4).move(-20, -20, 0);
        const mid = (r[1] + r[3]) / 2, high = w > 1 ? 30 : 19, eave = w > 1 ? 12 : 7; m.extrude('x', [[r[1], 0], [r[3], 0], [r[3] + 0.6, eave], [mid, high], [r[1] - 0.6, eave]], r[0], r[2], canvas);
        m.extrude('x', [[r[1] - 2.4, eave - 1.4], [mid, high], [r[3] + 2.4, eave - 1.4], [r[3] + 2.4, eave - 0.6], [mid, high + 0.9], [r[1] - 2.4, eave - 0.6]], r[0] - 1.6, r[2] + 1.6, canvas);
        const x = r[2] + 0.1; m.poly([[x, mid - 4.4, 0], [x, mid + 4.4, 0], [x, mid + 2.4, eave + 2.4], [x, mid - 2.4, eave + 2.4]], [1, 0, 0], S.dark);
        m.poly([[x + 0.3, mid + 4, 0], [x + 0.3, mid + 7.4, 0], [x + 0.3, mid + 2.4, eave + 2.4]], [1, 0, 0], canvas);
        m.detail(() => {
            const n = w > 1 ? 6 : 3;
            for (let i = 0; i < n; i++) {
                const x = r[0] + ((r[2] - r[0]) * i) / (n - 1);
                for (const s of [-1, 1]) { const y = s > 0 ? r[3] : r[1]; m.beam([x, y + s * 2.2, eave - 1], [x, y + s * 7, 0.4], 0.3, 0.3, S.sack); m.box(x - 0.4, y + s * 7 - 0.4, 0, x + 0.4, y + s * 7 + 0.4, 1.6, OAK); }
            }
        });
        const redCross = M.make((o, s, t, a, b) => {
            const x = Math.abs(s - a / 2), y = Math.abs(t - b / 2); M.set(o, (x < a * 0.12 && y < b * 0.36) || (y < b * 0.12 && x < a * 0.36) ? 'red:4' : 'white:6');
        }, { kind: 'none', edge: 0 });
        if (w > 1) {
            const f = (k) => [mid + (r[3] + 2.4 - mid) * (1 - k), eave - 0.6 + (high + 0.9 - eave + 0.6) * k + 0.35];
            m.poly([[r[0] + 34, ...f(0.24)], [r[0] + 54, ...f(0.24)], [r[0] + 54, ...f(0.8)], [r[0] + 34, ...f(0.8)]], [0, 0.6, 0.8], redCross); m.push().move(W - 24, H - 12, 0);
            K.crate(m, -6, -4, 0, 9, 8, 7, M.planks('olive:4', { pw: 2 }), metal('olive:5')); K.crate(m, 5, -3, 0, 7, 7, 6, M.planks('olive:4', { pw: 2 }), metal('olive:5')); m.pop();
            K.drums(m, 20, H - 11, 0, [[0, 0, metal('olive:4')], [4.2, 0.6, metal('olive:4')]]); K.sandbags(m, [[34, H - 6], [72, H - 6]], 0, 2); pole(m, 'flag', 8, H - 8, 0, 40);
        }
        else K.crate(m, 34, 3, 0, 5, 5, 4); m.hole(r[2] - 8, mid + 4, eave + 6, w > 1 ? 7 : 4);
    }, { men: 0, ruin: 'wood' });
}
// Red sandstone castle with uneven towers
function castle() {
    return structure(5, 3, (m) => {
        const s = brick('brick:3.8'), e = stone('brick:4.6', 8, 5), r = [26, 26, 168, 84], z = 34; m.group('base'); lawn(m, 1, 1, 199, 119); path(m, 78, 88, 98, 119, PAVE, 0.9); m.group('house', 0.1);
        storeys(m, r, 0.7, [18, 15], s, { '+y': ['v v v . . v v v v', 'w w w . . w w w w'], '-y': ['v v v v v v v v v', 'w w w w w w w w w'], '+x': ['v v v', 'w w w'], '-x': ['v v v', 'w w w'] }, { frame: e, lintel: e, foot: e, band: e, lit: 0.36 });
        gabled(m, r, z, 17, 'x', { roof: SLATE, wall: s, trim: e, over: 2, end: 0.6, z0: 1 });
        m.group('towers', 0.3);
        const crenel = (x, y, R, top) => { for (let i = 0; i < 8; i++) {
            const a = ((i + 0.5) / 8) * TAU; m.push().move(x, y, top).rotZ(a).box(R - 1.8, -R * 0.2, 0, R + 0.4, R * 0.2, 3.4, e).pop();
        } }, round = (x, y, R, top, cone) => { m.prism(oct(x, y, R), 0.7, top, s, { taper: 0.96 }); for (const q of [0.4, 0.94]) m.prism(oct(x, y, R + 0.8), top * q, top * q + 2, e); m.detail(() => { for (let i = 0; i < 4; i++) for (const q of [0.2, 0.56]) m.push().move(x, y, top * q).rotZ((i * TAU) / 4).box(R * 0.9, -1.4, 0, R + 0.1, 1.4, 9, i & 1 ? S.dark : lit('window')).pop(); }); if (cone) m.lathe(x, y, [[R + 2, top], [R * 0.5, top + cone * 0.5], [0, top + cone]], SLATE, { n: 8 }); else crenel(x, y, R, top); };
        round(84, 90, 9, 88); round(104, 88, 7, 66, 22); round(30, 82, 8, 56, 20); round(166, 84, 9, 62); round(168, 28, 7, 50, 18); round(28, 28, 7, 60, 0); m.box(90, 84, 0.7, 102, 92, 40, s, { top: FELT });
        K.door(m, '+y', 91.4, 92, 0.7, 8.4, 14, wood('wood:3'), { frame: e }); m.box(76, 92, 0.7, 108, 104, 22, s, { top: FELT }); K.parapet(m, 76, 92, 108, 104, 22, 3, 1.6, e);
        K.door(m, '+y', 88, 104, 0.7, 8, 14, wood('wood:3'), { frame: e }); m.box(168, 40, 0.7, 192, 78, 26, s, { top: FELT }); K.parapet(m, 168, 40, 192, 78, 26, 3, 1.6, e);
        for (const y of [46, 58, 70]) K.window(m, '+x', 192, y - 3, 8, 6, 10, { frame: e }); pole(m, 'flag', 84, 90, 88, 26); stack(m, 60, 40, 40, 62, { mat: s }); stack(m, 136, 40, 40, 62, { mat: s });
        m.group('garden', 0.6); for (const [x, y, c] of [[14, 104], [50, 106, 'blossom:5.6'], [130, 106], [170, 104, 'blossom:5.6'], [12, 30]]) smallTree(m, x, y, 26, 9, c);
        for (const x of [62, 116]) hedge(m, x - 8, 110, x + 8, 114, 4); for (const x of [74, 102]) K.lamp(m, x, 112, 0.7, 19, IRON, { side: '+y', reach: 3 }); m.hole(140, 84, 24, 13).hole(48, 80, 38, 11).hole(88, 100, 60, 8);
    }, { ruin: 'brick' });
}

// ---------------------------------------------------------------- Paris
const parisian = (w, h, { floors = 4, wall: mat = LIME, cloths = ['red:4', 'white:6'], court, roof = SLATE, cafe } = {}) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, full = [5, 5, W - 8, H - (cafe ? 24 : 9)], rects = court ? [[5, 5, W - 8, 46], [5, 46, 46, H - 9]] : [full], frame = metal('white:6'); m.group('base');
    m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, PAVE); m.group('house', 0.08); const tops = [];
    rects.forEach((r, i) => {
        const c = counts(r, 13), g = counts(r, 18), shops = (n) => { const l = Array(n).fill('s'); l[n >> 1] = 'd'; return l.join(' '); }, up = (n) => row(cafe || !i ? 'wwbww' : 'w', n), plain = (n) => row('w', n), all = (a, b) => [a, b, b, b, b].slice(0, floors);
        tops.push(storeys(m, r, 0.8, [17, ...Array(floors - 1).fill(13.4)], mat, { '+y': rects.length > 1 && !i ? all(plain(c.y), plain(c.y)) : all(shops(g.y), up(c.y)), '+x': rects.length > 1 && i ? all(plain(c.x), plain(c.x)) : all(shops(g.x), up(c.x)), '-y': [i ? '.' : plain(Math.max(1, c.y - 2))], '-x': [plain(Math.max(1, c.x - 2))] }, { frame, lintel: PALE, band: PALE, foot: S.concreteDark, w: 5.4, h: 9, sill: 1.6, lit: 0.34, box: 0.2, door: metal('conifer:2.8'), margin: 2.5 }));
    });
    m.group('roof', 0.4);
    rects.forEach((r, i) => {
        const z = tops[i], n = counts(r, 17); mansard(m, r, z, 15, { roof, wall: PALE, inset: 6, dormers: { '+y': n.y, '+x': n.x, '-y': Math.max(1, n.y - 1), '-x': Math.max(1, n.x - 1) } });
        for (const [x, y] of [[r[0] + 7, r[1] + 7], [r[2] - 15, r[1] + 7]]) stack(m, x, y, z + 12, z + 28, { w: 8, d: 4, pots: 4 }); if (!i) K.antenna(m, r[2] - 6, r[3] - 6, z + 15, 9, { bars: 1 });
    });
    const s0 = rects[rects.length - 1], s1 = rects[0];
    for (const [s, r] of [['+y', s0], ['+x', s1]]) {
        const [a, b] = spanOf(s, r);
        wall(m, s, r, (a + b) / 2, 0, () => {
            awning(m, -(b - a) / 2 + 3, (b - a) / 2 - 3, 16.4, cafe ? 9 : 5, stripes(...cloths, 3), cafe ? 3 : 2.4);
            if (b - a > 40) board(m, -12, 12, 16.8, 20.6, script('gold:5.6', cafe ? 'red:2.8' : 'conifer:2.6', { size: 1.8 }));
        });
    }
    m.group('street', 0.6);
    if (cafe) { for (let i = 0; i < w * 2; i++) {
        const x = 14 + i * ((W - 28) / (w * 2 - 1)); if (i & 1) parasol(m, x, H - 9, 0.8, cloths[0]);
        else { m.detail(() => {
            m.lathe(x, H - 8, [[0.4, 0.8], [0.4, 5], [2.8, 5.2], [2.8, 5.8]], metal('white:5.6'), { n: 8 });
            for (const s of [-1, 1]) { m.box(x + s * 4.4 - 1.1, H - 9, 0.8, x + s * 4.4 + 1.1, H - 7, 3.6, wood('wood:3.4')); m.box(x + s * 5.4 - 0.3, H - 9, 3.6, x + s * 5.4 + 0.3, H - 7, 7, wood('wood:3.4')); }
        }); }
    } }
    if (court) {
        fountain(m, 46 + (W - 54) / 2, 46 + (H - 55) / 2, 0.8, 11); for (const [x, y] of [[62, H - 18], [W - 20, 64], [W - 20, H - 18]]) smallTree(m, x, y, 25, 8, x > 100 ? undefined : 'blossom:5.6');
        hedge(m, 52, H - 6, W - 6, H - 3, 5); bench(m, W * 0.6, H - 16, 0.8, 0);
    }
    K.lamp(m, W - 3.6, H - 3.6, 0.8, 20, IRON, { side: '-x', reach: 3 }); tub(m, 8, H - 4.4, 0.8, 2.4, { c: 'red:4.6' }); tub(m, W * 0.5, H - 4.4, 0.8, 2.4, { tree: true });
    m.hole(s1[2] - 10, s1[3], tops[0] - 8, 12).hole(s0[0] + 10, s0[3], tops[0] - 2, 11).hole(s1[2], s1[1] + 12, 20, 9);
}, { men: 10, ruin: 'stone' });
export const europe = {
    CAPARS01: structure(4, 4, (m) => { // Iron tower on four legs
        const iron = metal('wood:3.6'), card = M.truss('wood:3.6', { kind: 'metal' }), c = 80; m.group('base'); m.box(2, 2, 0, 158, 158, 0.8, PAVE);
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(c + x * 60 - 13, c + y * 60 - 13, 0.8, c + x * 60 + 13, c + y * 60 + 13, 8, stone('sand:4.4', 9, 6), { bevel: 1 });
        m.group('legs', 0.1);
        const W = (z) => (z < 78 ? 60 - (60 - 27) * Math.pow(z / 78, 0.72) : z < 140 ? 27 - (27 - 13) * Math.pow((z - 78) / 62, 0.8) : 13 - 10.6 * Math.pow((z - 140) / 156, 0.6)), T = (z) => (z < 78 ? 11 - z * 0.05 : z < 140 ? 7 - (z - 78) * 0.035 : 4.4 - (z - 140) * 0.022);
        const leg = (x, y, list) => { for (let i = 1; i < list.length; i++) {
            const [a, b] = [list[i - 1], list[i]], q = (z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c + x * W(z) + u * T(z), c + y * W(z) + v * T(z), z]), A = q(a), B = q(b);
            for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; m.poly([A[k], A[j], B[j], B[k]], [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][k], card); m.beam(A[k], B[k], 1.3, 1.3, iron); }
        } };
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { leg(x, y, [8, 32, 55, 76]); leg(x, y, [84, 104, 122, 138]); }
        for (const s of SIDES) wall(m, s, [20, 20, 140, 140], c, 0, () => { m.pipe(Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI, z = 20 + Math.sin(t) * 48; return [-Math.cos(t) * 44, -60 + W(z) + T(z) * 0.7, z]; }), 1.4, iron, { n: 5 }); });
        m.group('decks', 0.3);
        for (const [z, R] of [[76, 38], [138, 20]]) {
            m.box(c - R, c - R, z, c + R, c + R, z + 5, iron, { bevel: 0.6, side: M.truss('wood:4', { kind: 'metal', pitch: 5 }), front: M.truss('wood:4', { kind: 'metal', pitch: 5 }) });
            K.rail(m, [[c - R, c - R], [c + R, c - R], [c + R, c + R], [c - R, c + R], [c - R, c - R]], z + 5, 5, iron, { gap: 7 });
            m.box(c - R * 0.55, c - R * 0.55, z + 5, c + R * 0.55, c + R * 0.55, z + 15, M.glass('gold:3', { px: 6, py: 9, frame: 'wood:2.6', lit: 0.6 }), { top: iron });
        }
        const spire = [146, 176, 206, 236, 264, 288];
        for (let i = 1; i < spire.length; i++) {
            const [a, b] = [spire[i - 1], spire[i]], R = (z) => 13.4 - 10.4 * Math.pow((z - 146) / 142, 0.62), q = (z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c + u * R(z), c + v * R(z), z]), A = q(a), B = q(b);
            for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; m.poly([A[k], A[j], B[j], B[k]], [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][k], card); m.beam(A[k], B[k], 1.3, 1.3, iron); }
        }
        m.box(c - 5.4, c - 5.4, 288, c + 5.4, c + 5.4, 292, iron); m.box(c - 4, c - 4, 292, c + 4, c + 4, 300, M.glass('gold:3', { px: 4, py: 7, frame: 'wood:2.6', lit: 0.8 }));
        m.lathe(c, c, [[4, 300], [2.4, 305], [0.8, 307], [0.5, 326]], iron, { n: 8 }); m.ball(c, c, 327, 1.3, S.red, { n: 6, rows: 4 });
        m.group('park', 0.6); for (const [x, y] of [[80, 14], [80, 146], [14, 80], [146, 80]]) { smallTree(m, x - 10, y, 22, 7); smallTree(m, x + 10, y, 22, 7, 'blossom:5.6'); } fountain(m, 80, 80, 0.8, 12);
        for (const [x, y] of [[56, 146], [104, 146], [146, 56], [146, 104]]) K.lamp(m, x, y, 0.8, 19, IRON, { side: '+y', reach: 3 }); m.hole(110, 110, 60, 9).hole(90, 90, 180, 8);
    }),
    CAPARS02: parisian(6, 4, { floors: 5, court: true }), CAPARS04: parisian(3, 3, { floors: 4, cloths: ['conifer:4', 'white:6'] }), CAPARS05: parisian(3, 3, { floors: 5, wall: CREAM, cloths: ['cloth:4', 'white:6'] }), CAPARS06: parisian(3, 3, { floors: 3, wall: lime('blossom:4.6'), roof: tiles('teal:3.2'), cloths: ['violet:4', 'white:6'] }), CAPARS08: parisian(6, 4, { floors: 5, court: true, wall: CREAM, roof: tiles('teal:3.2'), cloths: ['gold:4.8', 'white:6'] }), CAPARS09: parisian(6, 4, { floors: 3, court: true, wall: brick('sand:5'), cloths: ['conifer:4', 'white:6'] }),
    CAPARS10: parisian(4, 3, { floors: 4, cafe: true }), CAPARS13: parisian(3, 4, { floors: 4, cafe: true, wall: CREAM, cloths: ['conifer:4', 'white:6'] }), CAPARS14: parisian(4, 3, { floors: 4, cafe: true, wall: lime('gold:5.8'), cloths: ['cloth:4', 'white:6'] }),
    // Museum: glass pyramid in a court between two wings
    CAPRS03: structure(6, 4, (m) => {
        m.group('base'); m.box(1, 1, 0, 239, 159, 0.8, PAVE); m.group('house', 0.08);
        const st = { frame: metal('white:6'), lintel: PALE, band: PALE, foot: S.concreteDark, w: 6, h: 9, sill: 2.6, lit: 0.4, margin: 3 }, A = [6, 6, 234, 40], B = [6, 40, 36, 146], z = storeys(m, A, 0.8, [17, 15], LIME, { '+y': ['. . . v v v v v v v v v v v v v', '. . . w w w w w w w w w w w w w'], '-y': [row('v', 13), row('w', 13)], '+x': ['v v'], '-x': ['v v'] }, st);
        storeys(m, B, 0.8, [17, 15], LIME, { '+x': ['v v v v v v v', 'w w w w w w w'], '-x': [row('w', 7)], '+y': ['v v'] }, st); m.group('roof', 0.4);
        mansard(m, A, z, 13, { roof: SLATE, wall: PALE, dormers: { '+y': 10, '-y': 8 } }); mansard(m, B, z, 13, { roof: SLATE, wall: PALE, dormers: { '+x': 5, '-x': 4 } }); m.box(108, 2, 0.8, 132, 44, 46, LIME);
        slopes(m, [106, 0.6, 134, 46], 46, 66, 9, SLATE); m.box(114, 9, 65, 126, 37, 67, PALE);
        wall(m, '+y', [108, 2, 132, 44], 120, 0.8, () => { m.box(-6, 0, 0, 6, 0.6, 16, S.dark); portico(m, 10, 2, 26, { n: 4, out: 5, pediment: 6 }); });
        m.group('court', 0.4);
        const glass = M.glass('glass:4.4', { px: 4.4, py: 4.4, frame: 'steel:5.6', lit: 0.3 }), pyramid = (x, y, r, h) => {
            slopes(m, [x - r, y - r, x + r, y + r], 1.6, h, r - 0.3, glass);
            m.detail(() => { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam([x + u * r, y + v * r, 1.6], [x, y, h + 0.4], 0.8, 0.8, S.steelLight); });
            m.box(x - r - 1, y - r - 1, 0.8, x + r + 1, y + r + 1, 1.6, S.concreteLight);
        };
        pyramid(138, 98, 30, 40); for (const [x, y] of [[84, 72], [196, 72], [196, 126]]) pyramid(x, y, 7, 11); m.box(134, 127, 0.8, 142, 130, 12, glass);
        for (const [x0, y0, x1, y1] of [[60, 88, 92, 128], [184, 88, 208, 112]]) {
            m.box(x0, y0, 0.8, x1, y1, 2.4, S.concreteLight);
            m.poly([[x0 + 1.6, y0 + 1.6, 2.5], [x1 - 1.6, y0 + 1.6, 2.5], [x1 - 1.6, y1 - 1.6, 2.5], [x0 + 1.6, y1 - 1.6, 2.5]], [0, 0, 1], M.paint('teal:4.4', { gloss: 0.8, kind: 'none' }));
        }
        for (const [x, y] of [[50, 148], [220, 60], [220, 148], [150, 150]]) smallTree(m, x, y, 24, 8); for (const x of [100, 176]) K.lamp(m, x, 146, 0.8, 20, IRON, { side: '+y', reach: 3 }); bench(m, 120, 142, 0.8, 0);
        m.hole(180, 40, 26, 13).hole(36, 120, 24, 12).hole(152, 116, 18, 8);
    }, { men: 10, ruin: 'stone' }),
    CAPARS07: prop((m) => {
        const c = metal('red:3.9'); m.box(-7, -7, 0, 7, 7, 1, S.concrete); for (const [x, y] of [[-5, -5], [5, -5], [5, 5], [-5, 5]]) m.box(x - 0.8, y - 0.8, 1, x + 0.8, y + 0.8, 24, c);
        const g = M.glass('glass:4', { px: 3, py: 4, frame: 'red:4.2', lit: 0.2 });
        for (const s of [-1, 1]) { m.box(s * 5 - 0.3, -4.2, 3, s * 5 + 0.3, 4.2, 20, g); if (s < 0) m.box(-4.2, -5.3, 3, 4.2, -4.7, 20, metal('red:3.4')); else m.box(-4.2, 4.7, 3, 4.2, 5.3, 20, g); }
        m.box(-6, -6, 20, 6, 6, 25, c, { bevel: 0.4, side: script('ink:4', 'white:6', { size: 1.6 }), front: script('ink:4', 'white:6', { size: 1.6 }) }); m.dome(0, 0, 25, 6, 3, c, { n: 12, rows: 3 });
        m.box(-3, -4.4, 9, 3, -3, 17, S.steelDark); m.box(-3, -3, 19.4, 3, 3, 20, S.lamp); m.point('lamp', 0, 0, 19);
    }),
    // Triumphal arch
    CAPARS11: structure(3, 4, (m) => {
        const r = [30, 24, 90, 136], s = LIME, d = CREAM; m.group('base'); m.lathe(60, 80, [[57, 0], [57, 0.9]], PAVE, { n: 28 }); m.group('arch', 0.08);
        const vaultOf = (a, b, z, h) => Array.from({ length: 9 }, (_, i) => { const t = Math.PI - (i / 8) * Math.PI; return [(a + b) / 2 + (Math.cos(t) * (b - a)) / 2, z + Math.sin(t) * h]; });
        for (const [y0, y1] of [[24, 60], [100, 136]]) {
            m.extrude('y', [[30, 0.9], [46, 0.9], ...vaultOf(46, 74, 46, 14), [74, 0.9], [90, 0.9], [90, 80], [30, 80]], y0, y1, s); m.box(28.6, y0 - 1.4, 0.9, 47, y1 + 1.4, 5, d, { bevel: 0.6 });
            m.box(73, y0 - 1.4, 0.9, 91.4, y1 + 1.4, 5, d, { bevel: 0.6 });
        }
        m.extrude('x', [[60, 60], ...vaultOf(60, 100, 60, 20).slice(1, -1).map(([y, z]) => [y, Math.min(80, z)]), [100, 60], [100, 100], [60, 100]], 30, 90, s); m.box(30, 24, 80, 90, 136, 100, s);
        m.box(27.6, 21.6, 78, 92.4, 138.4, 82, d, { bevel: 0.8 }); m.box(27, 21, 99, 93, 139, 103, d, { bevel: 0.8 }); m.box(32, 26, 103, 88, 134, 112, s, { top: FELT }); ledge(m, 32, 26, 88, 134, 110, 3, 1.4, d);
        m.detail(() => {
            for (const x of [29.6, 90]) for (const y of [42, 118]) {
                m.box(x, y - 9, 14, x + 0.8, y + 9, 40, stone('cream:4.4', 3, 3)); m.lathe(x + 0.4, y, [[2.4, 14], [2, 24], [3.4, 30], [1.4, 34], [1.8, 38], [0, 40]], s, { n: 7 });
                m.box(x, y - 10, 52, x + 0.8, y + 10, 66, stone('cream:4.4', 4, 4));
            }
            for (let y = 30; y < 134; y += 9) for (const x of [32, 88]) m.lathe(x, y, [[2, 104.6], [2, 108]], d, { n: 8 });
        });
        m.lathe(60, 80, [[5, 0.9], [4, 1.8]], S.slab, { n: 12 }); m.lathe(60, 80, [[1.4, 1.8], [1, 4], [0, 7]], M.make((o, u, v, a, h) => { o.index = v < h * 0.4 ? M.GLOW.hot : M.GLOW.flame; }, { edge: 0 }), { n: 6 });
        m.point('lamp', 60, 80, 6); m.group('park', 0.5); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; K.bollard(m, 60 + 53 * Math.cos(a), 80 + 53 * Math.sin(a), 0.9, 4); }
        for (const [x, y] of [[12, 12], [108, 12], [12, 148], [108, 148]]) { smallTree(m, x, y, 24, 8); } K.lamp(m, 112, 80, 0.9, 20, IRON, { side: '-x', reach: 3 }); m.hole(88, 110, 70, 12).hole(60, 134, 100, 11);
    }, { ruin: 'stone' }),
    // Cathedral with two towers, rose window, flying buttresses
    CAPARS12: structure(3, 5, (m) => {
        const s = LIME, d = CREAM, lead = tiles('teal:3'); m.group('base'); m.box(2, 2, 0, 118, 198, 0.8, PAVE); m.group('nave', 0.1); m.box(38, 14, 0.8, 82, 150, 52, s);
        gabled(m, [38, 14, 82, 150], 52, 26, 'y', { roof: lead, wall: s, trim: d, over: 1.6, end: 0.4, z0: 26, gutters: false });
        for (const [a, b] of [[20, 38], [82, 100]]) { m.box(a, 20, 0.8, b, 150, 26, s); m.extrude('y', a < 40 ? [[a - 1, 25], [b, 25], [b, 34], [a - 1, 27]] : [[a, 25], [b + 1, 25], [b + 1, 27], [a, 34]], 20, 150, lead); }
        m.box(14, 84, 0.8, 106, 112, 50, s); gabled(m, [14, 84, 106, 112], 50, 20, 'x', { roof: lead, wall: s, trim: d, over: 1.4, end: 0.4, gutters: false });
        m.lathe(60, 98, [[4, 74], [3, 84], [4, 86], [0.4, 122]], lead, { n: 8 }); m.lathe(60, 14, [[22, 0.8], [22, 44], [23, 46], [0, 62]], s, { n: 16, from: Math.PI, to: TAU, top: lead });
        const tall = M.make((o, u, v, a, h) => {
            const x = Math.abs(u - a / 2) / (a / 2), y = v / h; if (y > 0.76 && (y - 0.76) / 0.24 > Math.sqrt(1 - x * x)) { M.set(o, 'cream:5.2'); return; }
            if (x < 0.12 || Math.abs(y - 0.5) < 0.02 || x > 0.88) { M.set(o, 'ink:4'); return; } if (M.H(u / 2, v / 3, 4) > 0.55) o.index = M.LAMP.window;
            else M.set(o, ['cloth:4.4', 'red:3.8', 'gold:4.6', 'violet:4'][Math.floor(M.H(u / 2, v / 3, 7) * 4)]);
        }, { kind: 'none', edge: 0 });
        for (const sd of ['-x', '+x']) {
            for (const y of [30, 46, 62, 124, 140]) {
                wall(m, sd, [20, 20, 100, 150], y, 4, () => {
                    m.poly([[-3.6, 0.1, 0], [3.6, 0.1, 0], [3.6, 0.1, 18], [-3.6, 0.1, 18]], [0, 1, 0], tall); m.box(5, 0, -3, 9, 9, 24, d); m.extrude('y', [[4.4, 24], [9.6, 24], [7, 33]], 3, 9, d);
                });
                wall(m, sd, [38, 14, 82, 150], y, 34, () => {
                    m.poly([[-3.4, 0.1, 0], [3.4, 0.1, 0], [3.4, 0.1, 15], [-3.4, 0.1, 15]], [0, 1, 0], tall); m.pipe([[7, 24, -7], [7, 14, 6], [7, 6, 11], [7, -0.6, 12]], 1.4, d, { n: 5 });
                });
            }
            wall(m, sd, [14, 84, 106, 112], 98, 12, () => m.poly([[-7, 0.1, 0], [7, 0.1, 0], [7, 0.1, 30], [-7, 0.1, 30]], [0, 1, 0], tall));
        }
        m.group('front', 0.3); m.box(22, 150, 0.8, 98, 178, 54, s);
        for (const x of [22, 72]) {
            m.box(x, 150, 54, x + 26, 178, 92, s, { top: FELT }); K.parapet(m, x, 150, x + 26, 178, 92, 5, 1.8, d);
            for (const [u, v] of [[x, 150], [x + 26, 150], [x, 178], [x + 26, 178]]) m.prism([[u - 2, v - 2], [u + 2, v - 2], [u + 2, v + 2], [u - 2, v + 2]], 92, 104, d, { taper: 0.1 });
            for (const sd of SIDES) wall(m, sd, [x, 150, x + 26, 178], sd[1] === 'y' ? x + 13 : 164, 58, () => { for (const q of [-5, 5]) m.poly([[q - 3, 0.1, 0], [q + 3, 0.1, 0], [q + 3, 0.1, 27], [q - 3, 0.1, 27]], [0, 1, 0], M.make((o, u, v, a, h) => {
                const X = Math.abs(u - a / 2) / (a / 2), Y = v / h; if (Y > 0.8 && (Y - 0.8) / 0.2 > Math.sqrt(1 - X * X)) M.set(o, 'cream:5.2'); else M.set(o, M.mod(v, 4) < 1.4 ? 'wood:3' : 'ink:3');
            }, { kind: 'masonry', edge: 0 })); });
        }
        ledge(m, 22, 150, 98, 178, 25, 3, 1.6, d); ledge(m, 22, 150, 98, 178, 52, 3, 1.6, d);
        const rose = M.make((o, u, v, a, h) => {
            const X = u - a / 2, Y = v - h / 2, q = Math.hypot(X, Y) / (a / 2), t = Math.atan2(Y, X) / TAU; if (q > 1) { M.set(o, 'cream:5'); return; }
            if (q > 0.9 || Math.abs(q - 0.52) < 0.05 || q < 0.12 || Math.abs(M.mod(t * 12, 1) - 0.5) > 0.42) { M.set(o, 'ink:4'); return; } if (Math.floor(t * 12 + 12) & 1) o.index = M.LAMP.warm;
            else M.set(o, q > 0.52 ? 'cloth:4.6' : 'red:4.2');
        }, { kind: 'none', edge: 0 });
        wall(m, '+y', [22, 150, 98, 178], 60, 0.8, () => {
            m.poly([[-10, 0.15, 29], [10, 0.15, 29], [10, 0.15, 49], [-10, 0.15, 49]], [0, 1, 0], rose);
            for (const x of [-25, 0, 25]) {
                m.extrude('y', [[x - 9, 0], [x + 9, 0], [x + 9, 15], [x, 23], [x - 9, 15]], 0, 3, d); m.box(x - 5, 2.6, 0, x + 5, 3.3, 14, wood('wood:2.6'));
                m.extrude('y', [[x - 5, 14], [x + 5, 14], [x, 19]], 2.6, 3.4, stone('sand:4', 2, 2));
            }
            for (const x of [-34, -13, 13, 34]) m.box(x - 2.4, 0, 0, x + 2.4, 4, 50, d);
        });
        m.group('park', 0.6); for (const [x, y] of [[10, 186], [110, 186], [10, 60], [110, 40]]) smallTree(m, x, y, 24, 7); for (const x of [40, 80]) K.lamp(m, x, 194, 0.8, 19, IRON, { side: '+y', reach: 3 });
        m.hole(90, 176, 74, 11).hole(80, 60, 50, 11).hole(24, 130, 22, 9);
    }, { men: 10, ruin: 'stone' }),
    CAEURO05: structure(2, 2, (m) => { // Rider on a high plinth
        const bronze = PATINA, s = MARBLE; m.group('base'); steps(m, [20, 14, 60, 66], 0, 3, 1.8, 3.4, S.concrete); m.box(22, 16, 5.4, 58, 64, 34, s, { bevel: 1 }); ledge(m, 22, 16, 58, 64, 5.4, 4, 2, s);
        ledge(m, 22, 16, 58, 64, 30, 3, 2, s); wall(m, '+x', [22, 16, 58, 64], 40, 13, () => m.box(-12, 0, 0, 12, 0.6, 11, metal('copper:3'), { front: script('gold:5.4', 'copper:2.6', { size: 2 }) })); m.group('rider', 0.3);
        m.push().move(40, 40, 34).rotZ(TAU / 4);
        m.lump([0, 0, 17], [13, 5, 6], () => { m.push().move(0, 0, 17).scale(12, 4.8, 5.6).ball(0, 0, 0, 1, bronze, { n: 10, rows: 7 }).pop(); }); m.pipe([[8, 0, 19], [13, 0, 26], [15, 0, 31]], 3.2, bronze, { n: 7 });
        m.pipe([[14, 0, 32], [18, 0, 31], [21, 0, 28]], 2.2, bronze, { n: 7 }); for (const y of [-1, 1]) m.rod([14, y, 33], [13.6, y * 1.2, 36.4], 0.7, bronze, { n: 4, r1: 0.1 });
        m.pipe([[-11, 0, 19], [-15, 0, 16], [-16, 0, 6]], 1.6, bronze, { n: 6 });
        for (const [x, y, k] of [[8, 2.6, 1], [8, -2.6, 0], [-8, 2.8, 0], [-8, -2.8, 0]]) m.pipe(k ? [[x, y, 14], [x + 6, y, 11], [x + 5, y, 5]] : [[x, y, 14], [x - 1, y, 7], [x, y, 0]], 1.5, bronze, { n: 6 });
        m.lathe(-1, 0, [[3.4, 20], [3, 26], [4, 32], [2, 35]], bronze, { n: 8, smooth: true }); m.ball(-0.6, 0, 38, 2.6, bronze, { n: 8, rows: 6 }); m.box(-4.4, -1.4, 39, 3.6, 1.4, 41.4, bronze, { bevel: 0.6 });
        m.pipe([[-1, 3.6, 32], [4, 5, 36], [9, 4, 44]], 1.2, bronze, { n: 6 }); m.rod([9, 4, 42], [16, 3, 57], 0.5, bronze, { n: 4 }); m.pipe([[-1, -3.6, 32], [3, -4.4, 27], [8, -2, 27]], 1.2, bronze, { n: 6 });
        for (const y of [-4.4, 4.4]) m.pipe([[0, y * 0.7, 21], [4, y, 17], [3, y, 10], [5, y, 9.4]], 1.4, bronze, { n: 6 }); m.pop();
        m.group('garden', 0.6); for (const [x, y] of [[8, 8], [72, 8], [8, 72], [72, 72]]) bush(m, x, y, 4, { c: 'red:4.6' });
        m.detail(() => { for (const [a, b] of [[[14, 6], [66, 6]], [[66, 6], [74, 66]], [[14, 74], [66, 74]]]) m.cable([...a, 5], [...b, 5], 1.6, 0.35, S.steelDark, { steps: 5, n: 4 }); }); m.hole(58, 50, 24, 7); }),
};

// ---------------------------------------------------------------- Moscow
const KREMLIN = brick('brick:4.2'), EDGE = stone('white:5.6', 9, 6), GREENROOF = tiles('conifer:3.8'), GOLD = M.paint('gold:5.2', { gloss: 0.8, kind: 'none' });
const redStar = (m, x, y, z, r) => { m.rod([x, y, z - r - 3], [x, y, z - r * 0.6], 0.5, S.yellow, { n: 5 }); m.push().move(x, y, z).rotZ(TAU / 8).rotY(TAU / 4); K.emblem(m, 0, 0, -0.8, r, lit('red'), 1.6); m.pop(); };
const wallTower = (m, w, z, h2, h3, clock) => { const c = 20, q = (r) => [c - r, c - r, c + r, c + r]; m.box(...q(w).slice(0, 2), 0, ...q(w).slice(2), 5, S.sovietDark, { bevel: 0.6 }); m.box(...q(w - 1.4).slice(0, 2), 5, ...q(w - 1.4).slice(2), z, KREMLIN); for (const y of [z * 0.5, z - 3]) ledge(m, ...q(w - 1.4), y, 2, 1, EDGE); for (const s of SIDES) wall(m, s, q(w - 1.4), 20, 0, () => {
    m.box(-1.2, -0.4, 16, 1.2, 0.3, 23, S.dark); m.box(-1.2, -0.4, z * 0.6, 1.2, 0.3, z * 0.6 + 7, S.dark);
    for (const x of [-w + 3.4, 0, w - 3.4]) m.extrude('y', [[x - 1.8, z], [x + 1.8, z], [x + 1.8, z + 6], [x, z + 3.6], [x - 1.8, z + 6]], -1.6, 0.4, KREMLIN);
});
    const u = w - 5; m.box(...q(u).slice(0, 2), z, ...q(u).slice(2), h2, KREMLIN); ledge(m, ...q(u), h2 - 2, 2.4, 1.2, EDGE);
    for (const s of SIDES) wall(m, s, q(u), 20, z + 3, () => { if (clock) {
        m.push().move(0, 0.3, (h2 - z) * 0.45).rotX(-TAU / 4);
        m.lathe(0, 0, [[u * 0.72, 0], [u * 0.72, 0.8]], M.make((o, a, b, W, H) => {
            const x = a - W / 2, y = b - H / 2, d = Math.hypot(x, y) / (W / 2), t = Math.atan2(y, x);
            M.set(o, d > 0.84 ? 'gold:5.4' : d > 0.6 && M.mod((t / TAU) * 12 + 0.12, 1) < 0.24 ? 'gold:5.4' : (Math.abs(x) < 0.6 && y > -1 && y < W * 0.32) || (Math.abs(y) < 0.6 && x > -1 && x < W * 0.22) ? 'gold:6' : 'ink:4');
        }, { kind: 'none', edge: 0 }), { n: 16 });
        m.pop();
    } else for (const x of [-u * 0.4, u * 0.4]) m.box(x - 1.6, -0.4, 1, x + 1.6, 0.3, (h2 - z) * 0.6, S.dark); });
    m.prism([[c - u - 1.4, c - u - 1.4], [c + u + 1.4, c - u - 1.4], [c + u + 1.4, c + u + 1.4], [c - u - 1.4, c + u + 1.4]], h2, h3, GREENROOF, { taper: 0.1 });
    m.lathe(c, c, [[2, h3 - 1], [1.4, h3 + 3], [0.6, h3 + 5]], GOLD, { n: 8 }); redStar(m, c, c, h3 + 11, 4.4); m.point('lamp', c, c, h3 + 11); };
const wallPiece = (turn) => structure(1, 1, (m) => {
    m.push().move(20, 20, 0).rotZ(turn).move(-20, -20, 0); m.box(0, 11, 0, 40, 29, 5, S.sovietDark); m.box(0, 13, 5, 40, 27, 26, KREMLIN); m.box(0, 12, 22, 40, 28, 24, EDGE); m.box(0, 12.6, 26, 40, 27.4, 27.6, EDGE);
    for (let x = 5; x < 40; x += 10) m.extrude('y', [[x - 3.2, 27.6], [x + 3.2, 27.6], [x + 3.2, 37], [x, 33.6], [x - 3.2, 37]], 23.6, 27, KREMLIN, { sides: [KREMLIN, KREMLIN, EDGE, EDGE, KREMLIN] });
    m.detail(() => { for (let x = 5; x < 40; x += 10) for (const y of [12.7, 27]) m.box(x - 1, y, 11, x + 1, y + 0.3, 17, S.dark); }); m.pop(); m.hole(24, 24, 20, 8);
});
const gum = (w, h, corner) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, r = [4, 4, W - 6, H - 6], c = counts(r, 13), z = (m.group('base'), m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, PAVE), m.group('house', 0.08), storeys(m, r, 0.8, corner ? [18, 16, 14] : [18, 16], stone('sand:5.2', 9, 5), { '+y': [row('s', Math.max(1, Math.floor((r[2] - r[0]) / 18))), row('v', c.y), row('w', c.y)], '+x': [row('s', Math.max(1, Math.floor((r[3] - r[1]) / 18))), row('v', c.x), row('w', c.x)], '-y': [row('w', c.y), row('v', c.y), row('w', c.y)], '-x': [row('w', c.x), row('v', c.x), row('w', c.x)] }, { frame: metal('white:6'), lintel: EDGE, band: EDGE, foot: S.concreteDark, margin: 2.5, lit: 0.5, w: 5.6 }));
    m.group('roof', 0.4); flatRoof(m, r, z, { cap: EDGE, teeth: 4, h: 3 });
    if (corner) for (const [x, y] of [[r[0] + 5, r[1] + 5], [r[2] - 5, r[3] - 5]]) {
        m.prism(oct(x, y, 5.6), z, z + 10, EDGE); m.lathe(x, y, [[6.4, z + 10], [4, z + 18], [0.6, z + 30]], GREENROOF, { n: 8 }); m.ball(x, y, z + 31, 1.2, GOLD, { n: 6, rows: 4 });
    } else if (w > 1) vault(m, 'x', 12, H - 14, 2, W - 2, z + 1, 9, M.glass('glass:4', { px: 5, py: 5, frame: 'steel:4', lit: 0.4 }));
    else vault(m, 'y', 12, W - 14, 2, H - 2, z + 1, 9, M.glass('glass:4', { px: 5, py: 5, frame: 'steel:4', lit: 0.4 })); m.hole(r[2] - 6, r[3], z - 8, 9);
}, { men: 5, ruin: 'brick' });
const slab = (w, h, floors, o) => tower(w, h, { wall: M.concrete(o, { px: 11, py: 11, ties: false, kind: 'masonry' }), modern: true, tiers: [[[0, 0, 34, 0], 30 + floors * 11]], bay: 11, open: 0.5, fill: strip('stone:4.6', { floor: 11, share: 0.56 }), sign: ['+y', 'white:6.4', 'red:3.6'], tank: false, mast: 18 });
export const moscow = {
    CARUS01: structure(4, 4, (m) => { // Cathedral of many domes
        m.group('base'); m.box(6, 6, 0, 154, 154, 1, PAVE); m.prism(oct(80, 80, 66), 1, 12, KREMLIN, { bevel: 0.6 }); m.prism(oct(80, 80, 67.4), 11, 14, EDGE); K.stairs(m, 66, 146, 0, 13, 28, '+y', EDGE); m.group('towers', 0.1);
        const onionOf = (x, y, r, z, dome, wide, high) => {
            m.prism(oct(x, y, r), 13, z, KREMLIN); for (const q of [0.34, 0.66, 0.96]) m.prism(oct(x, y, r + 1), 13 + (z - 13) * q, 15.4 + (z - 13) * q, EDGE);
            m.detail(() => { for (let i = 0; i < 8; i += 2) for (const q of [0.12, 0.44, 0.74]) m.push().move(x, y, 13 + (z - 13) * q).rotZ((i / 8) * TAU).box(r * 0.88, -1.6, 0, r * 0.96, 1.6, (z - 13) * 0.17, q > 0.4 ? lit('window') : S.dark).pop(); });
            for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; m.push().move(x, y, z).rotZ(a - TAU / 4); m.extrude('y', [[-r * 0.36, 0], [r * 0.36, 0], [0, r * 0.7]], r * 0.7, r * 0.94, EDGE); m.pop(); }
            m.lathe(x, y, [[r * 0.62, z], [r * 0.6, z + 9], [r * 0.7, z + 10]], KREMLIN, { n: 12 }); onion(m, x, y, z + 10, wide, high, dome, { n: 16, tip: GOLD });
        };
        const A = (a, b, n = 7, t = 0.03) => M.swirl(M.paint(a, { kind: 'none', gloss: 0.4 }), M.paint(b, { kind: 'none', gloss: 0.4 }), n, t); onionOf(80, 80, 20, 66, GOLD, 1, 1); m.group('spire', 0.3);
        m.prism(oct(80, 80, 21), 66, 72, EDGE); m.prism(oct(80, 80, 17.4), 72, 86, KREMLIN);
        m.lathe(80, 80, [[18.4, 86], [6, 122], [5.4, 124]], M.make((o, s, t, w, h) => { const u = M.mod(s / w * 8, 1); M.set(o, u < 0.12 || M.mod(t, 9) < 1.4 ? 'white:5.6' : 'brick:4.4'); }, { kind: 'masonry' }), { n: 8 });
        onion(m, 80, 80, 124, 7.4, 13, GOLD, { n: 12, tip: GOLD });
        for (const [x, y, r, z, w, h, d] of [[80, 128, 12, 58, 13, 23, A('leaf:4', 'gold:5')], [128, 80, 12, 58, 13, 23, A('cloth:4.4', 'white:6')], [80, 32, 12, 58, 13, 23, A('red:4', 'white:6')], [32, 80, 12, 58, 13, 23, A('teal:4.4', 'gold:5')], [116, 116, 8.6, 42, 9.6, 17, A('red:4', 'conifer:4', 6)], [116, 44, 8.6, 42, 9.6, 17, A('gold:5', 'conifer:4', 6)], [44, 116, 8.6, 42, 9.6, 17, A('violet:4', 'white:6', 6)], [44, 44, 8.6, 42, 9.6, 17, A('cloth:4', 'gold:5', 6)]]) onionOf(x, y, r, z, d, w, h);
        m.group('yard', 0.6); for (const [x, y] of [[14, 14], [146, 14], [14, 146], [146, 146]]) K.lamp(m, x, y, 1, 21, IRON, { side: '+y', reach: 3 }); m.box(118, 138, 1, 130, 148, 9, MARBLE, { bevel: 0.6 });
        for (const [x, y, h] of [[121, 143, 15], [127, 143, 11]]) {
            m.lathe(x, y, [[2.4, 9], [2, 9 + h * 0.5], [2.6, 9 + h * 0.74], [1, 9 + h * 0.84]], PATINA, { n: 8, smooth: true }); m.ball(x, y, 9 + h * 0.94, 1.6, PATINA, { n: 7, rows: 5 });
        }
        m.hole(110, 124, 30, 9).hole(84, 100, 80, 9).hole(40, 60, 34, 8);
    }, { men: 10, ruin: 'brick' }),
    CARUS02A: structure(1, 1, (m) => wallTower(m, 15, 62, 100, 158)), CARUS02B: structure(1, 1, (m) => wallTower(m, 14, 46, 70, 112)), CARUS02G: structure(1, 1, (m) => wallTower(m, 16, 66, 108, 164, true), { men: 0 }), CARUS02C: wallPiece(0), CARUS02D: wallPiece(TAU / 4), CARUS02E: wallPiece(TAU / 2), CARUS02F: wallPiece(-TAU / 4),
    CARUS03: structure(2, 5, (m) => { // Palace: yellow walls, white frames, green dome with a flag
        const r = [6, 6, 66, 194], w = lime('gold:5.8'), c = counts(r, 13), g = metal('conifer:4'); m.group('base'); m.box(0.6, 0.6, 0, 79.4, 199.4, 0.8, PAVE); m.group('house', 0.08);
        const z = storeys(m, r, 0.8, [18, 16, 14], w, { '+x': [row('v', c.x), row('v', c.x), row('w', c.x)], '-x': [row('w', 9)], '+y': [row('v', c.y)], '-y': [row('v', c.y)] }, { frame: metal('white:6'), lintel: EDGE, band: EDGE, foot: S.concreteDark, w: 5.4, lit: 0.4, margin: 3 });
        quoins(m, r, 3, z - 3, EDGE); m.group('roof', 0.4); flatRoof(m, r, z, { cap: EDGE, teeth: 5 }); m.hip(9, 9, 63, 191, z, 12, GREENROOF, 0); m.box(20, 78, z, 52, 122, z + 18, w);
        ledge(m, 20, 78, 52, 122, z + 16, 2.4, 1.6, EDGE); m.lathe(36, 100, [[17, z + 18], [17, z + 26], [18.4, z + 27], [18, z + 32], [14, z + 40], [7, z + 45], [0, z + 47]], g, { n: 16, smooth: true });
        pole(m, 'flag', 36, 100, z + 46, 34, metal('red:4'), 22); for (const y of [30, 60, 140, 170]) stack(m, 33, y, z + 6, z + 20, { pots: 2 });
        wall(m, '+x', r, 100, 0.8, () => { portico(m, 24, 3, 40, { n: 6, out: 10, pediment: 9, mat: EDGE }); m.box(-4, 0, 3, 4, 0.6, 19, wood('wood:3')); }); m.group('garden', 0.6);
        for (const y of [24, 56, 144, 176]) conifer(m, 30, 13, { x: 73, y }); K.lamp(m, 74, 80, 0.8, 20, IRON, { side: '+x', reach: 3 }); K.lamp(m, 74, 120, 0.8, 20, IRON, { side: '+x', reach: 3 });
        m.hole(66, 150, 34, 12).hole(40, 190, 44, 10).hole(50, 60, 54, 9); }, { men: 10, ruin: 'stone' }),
    CARUS04: slab(4, 4, 6, 'stone:4.8'), CARUS05: slab(4, 4, 6, 'sand:5'), CARUS06: slab(4, 4, 3, 'stone:4.4'),
    CARUS07: structure(1, 1, (m) => {
        m.group('ring'); m.lathe(20, 20, [[18, 0], [18, 2.6], [17, 3]], stone('sand:4.8', 7, 4), { n: 20, top: M.apron('stone:4.6', { slab: 8, density: 1 }) });
        for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU; if (i === 2) continue; m.box(20 + Math.cos(a) * 15.6 - 1.1, 20 + Math.sin(a) * 15.6 - 1.1, 3, 20 + Math.cos(a) * 15.6 + 1.1, 20 + Math.sin(a) * 15.6 + 1.1, 9, EDGE);
        }
        m.lathe(20, 20, [[16.8, 9], [16.8, 10.6], [14.4, 10.6], [14.4, 9]], EDGE, { n: 20, open: true, from: TAU * 0.17, to: TAU * 1.11, bottom: null });
        m.lathe(20, 20, [[5, 3], [5, 5], [3.4, 5.4], [3.4, 8]], stone('stone:4.6', 5, 3), { n: 12 }); m.hole(32, 28, 7, 5);
    }, { men: 0 }),
    CARUS08: gum(1, 1, true), CARUS09: gum(2, 1, true), CARUS10: gum(1, 2), CARUS11: gum(2, 1),
};

// ---------------------------------------------------------------- Mexico
const TEMPLE = stone('sand:4.4', 7, 4), OLD = stone('sand:3.4', 6, 4);
// Stepped pyramid: terraces, stairs up the front (+y) and +x, a temple on top.
const pyramid = (w, h, { levels, high, inset, temple = true, stairs = ['+y'], men = 0, vines = 3 }) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40; let r = [6, 6, W - 6, H - 6], z = 0; m.group('steps');
    for (let i = 0; i < levels; i++) {
        m.prism([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], z, z + high, i & 1 ? OLD : TEMPLE, { taper: 0.965, bevel: 0.6 });
        m.detail(() => { for (const s of SIDES) {
            const [a, b] = spanOf(s, r), n = Math.max(2, Math.round((b - a) / 15));
            wall(m, s, r, 0, z + 2, () => { for (let k = 0; k < n; k++) {
                const x = a + ((k + 0.5) * (b - a)) / n; m.box(x - 3, -1.4, 0, x + 3, 0.4, high - 4, k % 3 === i % 3 ? M.paint('red:3', { kind: 'masonry', grain: 0.3 }) : OLD);
            } });
        } });
        z += high; r = [r[0] + inset, r[1] + inset, r[2] - inset, r[3] - inset];
    }
    m.group('stairs', 0.2);
    for (const s of stairs) {
        const [a, b] = spanOf(s, [0, 0, W, H]), wide = Math.min(13, (b - a) * 0.12);
        wall(m, s, [6, 6, W - 6, H - 6], (a + b) / 2, 0, () => {
            const deep = inset * levels, n = Math.round(z / 3.4); for (let i = 0; i < n; i++) m.box(-wide, -(deep * (i + 1)) / n - 2, (z * i) / n, wide, 4 - (deep * i) / n, (z * (i + 1)) / n, TEMPLE);
            for (const q of [-1, 1]) {
                m.extrude('x', [[6, 0], [-deep, 0], [-deep, z + 1.4], [-deep + 2, z + 1.4], [6, 3]], q > 0 ? wide : -wide - 3, q > 0 ? wide + 3 : -wide, OLD);
                m.box(q * (wide + 1.5) - 2, 4, 0, q * (wide + 1.5) + 2, 10, 4.4, OLD, { bevel: 1 }); m.detail(() => { m.box(q * (wide + 1.5) - 1.2, 10, 1, q * (wide + 1.5) + 1.2, 11.4, 2, M.paint('red:3.4', { kind: 'none' })); });
            }
        });
    }
    m.group('temple', 0.5);
    if (temple) {
        const q = [r[0] + 1, r[1] + 1, r[2] - 1, r[3] - 1], t = Math.min(26, (q[3] - q[1]) * 0.9); m.box(q[0], q[1], z, q[2], q[3], z + t * 0.62, TEMPLE); ledge(m, ...q, z + t * 0.62, 3, 1.6, OLD);
        m.box(q[0] + 2, q[1] + 2, z + t * 0.62 + 3, q[2] - 2, q[3] - 2, z + t * 0.9, OLD, { top: S.slab });
        wall(m, '+y', q, (q[0] + q[2]) / 2, z, () => { for (const x of [-7, 0, 7]) m.box(x - 2, -2, 0, x + 2, 0.2, t * 0.5, S.dark); }); wall(m, '+x', q, (q[1] + q[3]) / 2, z, () => m.box(-2.4, -2, 0, 2.4, 0.2, t * 0.5, S.dark));
        for (const x of [q[0] + 4, q[2] - 4]) m.lathe(x, q[3] + 2, [[1.2, z], [1.8, z + 3]], OLD, { n: 7, top: M.make((o) => { o.index = M.GLOW.flame; }, { edge: 0 }) });
    }
    m.group('jungle', 0.6); for (let i = 0; i < vines; i++) { const x = 8 + hash(i, w, 3) * (W - 16), side = i & 1; bush(m, side ? W - 5 : x, side ? 8 + hash(i, h, 4) * (H - 16) : H - 5, 3 + hash(i, w, 5) * 1.6); }
    if (w > 2) { palm(m, 8, H - 9, 32); palm(m, W - 10, 9, 28); }
    m.detail(() => { for (let i = 0; i < 4; i++) { const x = W * (0.2 + 0.2 * i); m.push().move(x, H - 7 - (i & 1) * inset, (i & 1) * high).box(-3, 0, 0.4, 3, 1.2, high * (0.5 + hash(i, w, 8) * 0.4), leafOf()).pop(); } });
    m.hole(W * 0.72, H - 8 - inset, high * 1.4, 10).hole(W - 8 - inset, H * 0.3, high * 1.6, 9);
}, { men, ruin: 'stone' });
const leafOf = () => M.leaves('leaf:3.6', { size: 1.2 });
export const mexico = {
    CAMEX01: structure(3, 2, (m) => { // Pyramid with a prism of crystal in its head
        const draw = pyramid(3, 2, { levels: 4, high: 15, inset: 7.6, temple: false, vines: 4 }); draw.build(m); m.group('prism', 0.7); const r = [36, 32, 84, 48]; m.box(36, 32, 60, 84, 48, 72, TEMPLE);
        ledge(m, 36, 32, 84, 48, 70, 3, 2, OLD); m.prism(oct(60, 40, 8), 73, 92, metal('gold:4.4'), { taper: 0.6 });
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; m.beam([60 + 7 * Math.cos(a), 40 + 7 * Math.sin(a), 74], [60 + 5 * Math.cos(a), 40 + 5 * Math.sin(a), 108], 1.4, 1.4, metal('gold:4.6')); }
        m.part('crystal', { pivot: [60, 40, 112] }); const g = M.make((o, s, t, w, h) => { const q = Math.abs(s / w - 0.5); o.index = q < 0.12 ? M.LAMP.white : t > h * 0.5 ? M.LAMP.blue : M.LAMP.window; }, { edge: 0 });
        m.lathe(60, 40, [[0, 96], [7, 110], [5.4, 122], [0, 132]], g, { n: 6 }); m.part('prism'); m.anim('CAMEX01_A', { kind: 'spin', part: 'crystal', axis: [0, 0, 1], turnsPerSecond: 0.15 }); m.point('muzzle', 60, 40, 118);
        wall(m, '+y', r, 60, 60, () => m.box(-5, 3, 0, 5, 4.6, 10, S.dark)); }),
    CAMEX02: pyramid(6, 4, { levels: 6, high: 11, inset: 9, stairs: ['+y', '+x'], men: 10, vines: 6 }), CAMEX03: pyramid(3, 3, { levels: 2, high: 9, inset: 14, vines: 4 }), CAMEX04: pyramid(4, 4, { levels: 3, high: 9, inset: 17, stairs: ['+y', '+x'], vines: 5 }), CAMEX05: pyramid(2, 2, { levels: 2, high: 9, inset: 8, temple: false, vines: 3 }),
};
