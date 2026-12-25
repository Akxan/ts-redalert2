// Bushes, grasses, flowers, water plants and dead wood. Origin in the middle on the ground, sizes in units (a cell is 40).
import { M } from '../lib/kit.mjs';
import { TAU, add, cross, norm, scale } from '../lib/math.mjs';
import { hash } from '../lib/noise.mjs';
import { card, foliage, puff, windy } from './leaves.mjs';
import { BARK, crown } from './trees.mjs';

const plain = (c) => M.paint(c, { kind: 'none' });
// Blades of grass, each with a lean of its own, on a card that is otherwise see-through.
const blades = (c, { pitch = 0.9, low = 0.45, seed = 0 } = {}) => M.make((o, s, t, w, h) => {
    for (let i = Math.floor(s / pitch) - 1; i < s / pitch + 2; i++) {
        const tall = h * (low + M.H(i, 1, seed) * (0.98 - low)), at = (i + 0.5) * pitch + (M.H(i, 2, seed) - 0.5) * t * 0.55;
        if (t < tall && Math.abs(s - at) < 0.62 * (1 - (t / tall) ** 2) + 0.14) { M.set(o, c, 0.72 + (t / tall) * 0.42 + M.H(i, 3, seed) * 0.24); return; }
    }
    o.index = 0;
}, { cut: true, edge: 0, kind: 'none' });
// Leaf with a rib and leaflets on both sides, for ferns.
const leaflet = (c) => M.make((o, s, t, w, h) => {
    const off = Math.abs(s - w / 2), wide = (w / 2) * Math.sin(Math.PI * Math.min(1, 0.2 + (t / h) * 0.8)) ** 0.8;
    if (off > wide || (off > 0.5 && M.mod(t - off * 0.7, 1.7) < 0.6)) { o.index = 0; return; }
    M.set(o, c, off < 0.5 ? 1.2 : 0.84 + (t / h) * 0.3);
}, { cut: true, edge: 0, kind: 'none' });
const rings = (c) => M.make((o, s, t, w, h) => {
    const d = Math.hypot(s - w / 2, t - h / 2), r = Math.min(w, h) / 2;
    M.set(o, c, d > r - 0.7 ? 0.6 : M.mod(d + M.H(Math.atan2(t - h / 2, s - w / 2) * 2, 0, 3) * 0.5, 1.5) < 0.5 ? 0.86 : 1.04);
    if (d < 0.5) M.mul(o, 0.72);
}, { edge: 0.3, kind: 'wood' });
const END = rings('timber:5.6'), OLD_END = rings('timber:4');
const LOG_BARK = M.make((o, s, t) => {
    M.set(o, 'timber:4', 1 + (M.H(s / 2, t / 5, 3) - 0.5) * 0.3);
    if (M.mod(s, 2) < o.px && M.H(s / 2, t / 3, 7) > 0.3) M.mul(o, 0.68);
    if (M.H(s / 3, t / 3, 9) > 0.93 && M.mod(s, 3) < 1 && M.mod(t, 3) < 1) M.set(o, 'wood:1.6');
}, { edge: 0.4, kind: 'wood' });

// Cards that stand on the ground are lit like the ground, or those that lean away from the sun would turn black.
const upwards = (m, h, fn) => m.sheer(() => m.lump([0, 0, -h * 4], [1, 1, 1], fn, 0.85));

// Domed bush. flowers = colour of blossoms in place of the light tips.
export function bush(m, { w = 13, h = 15, seed = 1, leaf = 'leaf:3', tips = 'field:6.2', flowers, share = 0.2, big = 5, small = 7, heart } = {}) {
    crown(m, [0, 0, h * 0.4], [w, w, h * 0.6], { leaf, tips: flowers ?? tips, share, size: flowers ? 1.5 : 1.8, big, small, lump: 0.54, tuft: 0.34, low: -0.05, wind: 0.22, round: 0.45, relief: 2.1, heart, seed });
}
// Clipped hedge along x.
export function hedge(m, { l = 40, w = 9, h = 13, seed = 1, leaf = 'leaf:3.1', tips = 'leaf:5' } = {}) {
    const mat = foliage(leaf, { tips, share: 0.2, size: 1.7, body: [h * 0.55, h * 0.5], relief: 1.3, seed }), rag = foliage(leaf, { tips, share: 0.24, size: 1.7, body: [h * 0.55, h * 0.5], gaps: 0.55, seed: seed + 3 });
    m.sway(0.08).chamfer(-l / 2, -w / 2, -0.4, l / 2, w / 2, h, 1.6, mat, { low: false });
    m.detail(() => m.oneSided(() => m.chamfer(-l / 2 - 0.9, -w / 2 - 0.9, -0.4, l / 2 + 0.9, w / 2 + 0.9, h + 0.9, 2, rag, { low: false }))).sway(0);
}
// Clump of grass or reeds: cards of blades that lean outwards.
export function tuft(m, { h = 9, r = 3, w = 7, n = 6, seed = 1, c = 'field:4.6', lean = 0.45, ...look } = {}) {
    windy(m, { z0: 0, z1: h, reach: r + h * lean, amount: 0.8 }, () => upwards(m, h, () => {
        for (let i = 0; i < n; i++) {
            const a = (i * TAU) / n + hash(i, 1, seed), far = i < 2 ? 0 : r * (0.5 + hash(i, 2, seed) * 0.5), way = [Math.cos(a) * lean, Math.sin(a) * lean, 1], l = h * (0.8 + hash(i, 3, seed) * 0.35);
            const draw = () => card(m, [Math.cos(a) * far, Math.sin(a) * far, -0.3], way, [-Math.sin(a), Math.cos(a), 0], w * 0.75, l, blades(c, { seed: seed + i * 7, ...look }), { droop: h * 0.12, w1: w });
            if (i < 3) draw(); else m.detail(draw);
        }
    }));
}
// Open flower: petals around a heart, on a round face.
const petals = (c, heart, count) => M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h / 2, d = Math.hypot(x, y) / (Math.min(w, h) / 2), fold = Math.abs(Math.cos((Math.atan2(y, x) * count) / 2));
    if (d > 0.62 + fold * 0.42) { o.index = 0; return; }
    if (d < 0.32) M.set(o, heart); else M.set(o, c, fold < 0.3 ? 0.78 : 0.94 + d * 0.14);
}, { cut: true, edge: 0, kind: 'none' });
// Meadow flowers: a low clump of leaves with open flowers on stems, each turned to its own side.
export function flowers(m, { h = 9, r = 6, n = 8, size = 2.1, count = 5, seed = 1, c = 'leaf:4.4', colours = ['white:6.4'], heart = 'gold:5.2' } = {}) {
    tuft(m, { h: h * 0.72, r: r * 0.8, n: 5, seed, c });
    windy(m, { z0: 0, z1: h, reach: r, amount: 0.7 }, () => m.sheer(() => {
        for (let i = 0; i < n; i++) {
            const a = i * 2.4 + seed, q = r * Math.sqrt((i + 0.3) / n), top = [Math.cos(a) * q, Math.sin(a) * q, h * (0.72 + hash(i, 1, seed) * 0.4)], R = size * (0.85 + hash(i, 2, seed) * 0.3), up = norm([Math.cos(a) * q * 0.09, Math.sin(a) * q * 0.09, 1]), e = norm(cross(up, [0, 1, 0])), f = cross(up, e);
            const rim = Array.from({ length: 6 }, (_, k) => add(top, add(scale(e, Math.cos((k * TAU) / 6) * R), scale(f, Math.sin((k * TAU) / 6) * R))));
            m.poly(rim, up, petals(colours[i % colours.length], heart, count));
            m.detail(() => m.rod([top[0] * 0.7, top[1] * 0.7, 0], add(top, scale(up, -0.2)), 0.25, plain(c), { n: 3, bottom: null }));
        }
    }));
}
export function reeds(m, { h = 25, r = 6, n = 8, seed = 1, heads = 5 } = {}) {
    tuft(m, { h, r, w: 7, n, seed, c: 'field:4.2', lean: 0.16, pitch: 1.3, low: 0.55 });
    windy(m, { z0: 0, z1: h, reach: r, amount: 0.6 }, () => m.detail(() => {
        for (let i = 0; i < heads; i++) {
            const a = i * 2.4 + seed, q = r * (0.2 + hash(i, 5, seed) * 0.7), x = Math.cos(a) * q, y = Math.sin(a) * q, top = h * (0.78 + hash(i, 6, seed) * 0.24), X = x * 1.35, Y = y * 1.35;
            m.rod([x, y, 0], [X, Y, top], 0.3, plain('field:4'), { n: 3, bottom: null });
            m.rod([X, Y, top - 1], [X * 1.04, Y * 1.04, top + 4], 0.9, plain('wood:2.6'), { n: 5 });
            m.rod([X * 1.04, Y * 1.04, top + 4], [X * 1.06, Y * 1.06, top + 6], 0.25, plain('sand:4'), { r1: 0.1, n: 3, bottom: null });
        }
    }));
}
export function fern(m, { r = 9, h = 7, n = 9, seed = 1, c = 'leaf:4.6' } = {}) {
    windy(m, { z0: 0, z1: h, reach: r, amount: 0.5 }, () => upwards(m, h, () => {
        for (let i = 0; i < n; i++) {
            const a = (i * TAU) / n + hash(i, 1, seed) * 0.4, steep = i % 2 ? 1.5 : 0.75;
            const draw = () => card(m, [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0], [Math.cos(a), Math.sin(a), steep], [-Math.sin(a), Math.cos(a), 0], 4.4, r * (0.95 + hash(i, 2, seed) * 0.3), leaflet(hash(i, 3, seed) > 0.5 ? c : 'leaf:3.8'), { droop: r * (i % 2 ? 0.75 : 0.62), steps: 3, w1: 3.2 });
            if (i < 5) draw(); else m.detail(draw);
        }
    }));
}
const pad = M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h / 2, d = Math.hypot(x, y) / (Math.min(w, h) / 2);
    M.set(o, 'leaf:4.6', d > 0.86 ? 1.3 : 0.98); if (d < 0.8 && M.mod(Math.atan2(y, x), TAU / 7) < 0.16) M.mul(o, 1.18);
}, { edge: 0, kind: 'none' });
export function lilies(m, { n = 7, r = 13, seed = 1, flowers = ['blossom:6', 'white:6.4'] } = {}) {
    for (let i = 0; i < n; i++) {
        const a = i * 2.4 + seed, q = r * Math.sqrt((i + 0.4) / n), x = Math.cos(a) * q, y = Math.sin(a) * q, R = 3.4 - (i % 3) * 0.7, notch = hash(i, 2, seed) * TAU, z = 0.35 + (i % 3) * 0.12;
        const rim = Array.from({ length: 8 }, (_, k) => { const b = notch + 0.24 + ((TAU - 0.48) * k) / 7; return [x + Math.cos(b) * R, y + Math.sin(b) * R, z + (k % 3 === 0 ? 0.25 : 0)]; });
        m.sheer(() => m.poly([[x, y, z], ...rim], [0, 0, 1], pad));
        if (i < flowers.length) m.at(x + 0.6, y, z, () => m.detail(() => {
            const c = plain(flowers[i]);
            m.lathe(0, 0, [[0.6, 0], [2, 0.9], [1.7, 1.3]], c, { n: 6, open: true, bottom: null });
            m.lathe(0, 0, [[0.4, 0.2], [1.2, 1.9], [0.8, 2.1]], c, { n: 5, open: true, bottom: null });
            m.ball(0, 0, 1, 0.6, plain('gold:5.4'), { n: 5, rows: 3 });
        }));
    }
}
// Raised bed with a border of stone or wood and rows of flowers in the given colours.
export function bed(m, { l = 32, w = 14, seed = 1, border = M.brick('brick:4', { bw: 4, bh: 2 }), flowers = ['red:5', 'gold:5.4', 'blossom:5.6'], z = 2.2 } = {}) {
    const x = l / 2, y = w / 2, soil = M.paint('wood:2', { grain: 0.4, kind: 'none' });
    for (const [a, b, c, d] of [[-x, -y, x, -y + 1.6], [-x, y - 1.6, x, y], [-x, -y + 1.6, -x + 1.6, y - 1.6], [x - 1.6, -y + 1.6, x, y - 1.6]]) m.box(a, b, -0.4, c, d, z, border, { bevel: 0.4 });
    m.box(-x + 1.6, -y + 1.6, 0, x - 1.6, y - 1.6, z - 0.7, soil);
    const cols = Math.round((l - 4) / 6), rows = Math.max(1, Math.round((w - 4) / 6));
    windy(m, { z0: 0, z1: 9, reach: 40, amount: 0.3 }, () => {
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
            const at = [-x + 2 + ((l - 4) * (i + 0.5)) / cols, -y + 2 + ((w - 4) * (j + 0.5)) / rows, z + 0.4], R = [3.4, 3.2, 3 + hash(i, j, seed) * 1.6], c = flowers[(rows > 1 ? j + (i >> 1) : i) % flowers.length], q = { n: 6, rows: 3, seed: seed + i * 3 + j, low: -0.25 };
            m.oneSided(() => puff(m, at, R, foliage('leaf:3.6', { tips: c, share: 0.46, size: 1.3, body: [at[2] + 1, 3], seed: seed + i }), q));
            if (cols * rows < 9) m.detail(() => m.oneSided(() => puff(m, at, R, foliage(c, { size: 1.3, gaps: 0.9, body: [at[2] + 1, 3], seed: seed + i + 5 }), { ...q, n: 5, rows: 2, grow: 0.8 })));
        }
    });
}
const MOSS = foliage('leaf:3.9', { tips: 'field:5.8', share: 0.3, size: 1.4 });
export function stump(m, { r = 5, h = 7, seed = 1, roots = 5, wood = BARK.brown, end = END } = {}) {
    m.lathe(0, 0, [[r * 1.35, -0.4], [r * 1.05, h * 0.3], [r, h - 0.4], [r * 0.95, h]], wood, { n: 9, top: end });
    for (let i = 0; i < roots; i++) { const a = (i * TAU) / roots + hash(i, 1, seed); m.rod([Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, h * 0.36], [Math.cos(a) * r * 2, Math.sin(a) * r * 2, -0.5], r * 0.3, wood, { r1: r * 0.12, n: 5, bottom: null }); }
    m.detail(() => {
        m.oneSided(() => puff(m, [r * 0.5, -r * 0.7, h * 0.5], [r * 0.6, r * 0.55, h * 0.4], MOSS, { n: 6, rows: 3, seed }));
        mushroom(m, -r * 1.1, r * 0.8, 2.6); mushroom(m, -r * 1.35, r * 0.2, 1.8);
    });
}
export function mushroom(m, x, y, h, c = 'red:4.4') {
    m.cyl(x, y, -0.2, h * 0.7, h * 0.18, h * 0.14, plain('cream:5.6'), { n: 5 });
    m.lathe(x, y, [[h * 0.44, h * 0.6], [h * 0.36, h * 0.85], [0, h * 1.05]], M.make((o, s, t) => M.set(o, M.H(s / 0.8, t / 0.8, 2) > 0.76 ? 'cream:6.4' : c), { edge: 0, kind: 'none' }), { n: 7, smooth: true });
}
// Trunk that lies on the ground, along x.
export function log(m, { l = 34, r = 3.4, seed = 1, wood = BARK.brown, moss = true } = {}) {
    m.rod([-l / 2, 0, r * 0.85], [l / 2, 0, r * 0.7], r, wood, { n: 9, r1: r * 0.8, top: OLD_END, bottom: OLD_END });
    for (const [x, a] of [[-l * 0.12, 1], [l * 0.2, -1]]) m.rod([x, 0, r], [x + 4, a * 6, r + 5], r * 0.34, wood, { r1: r * 0.12, n: 5 });
    if (moss) m.detail(() => m.oneSided(() => { for (const [x, k] of [[-l * 0.3, 1], [l * 0.05, 0.8]]) puff(m, [x, 0, r * 1.25], [l * 0.13 * k, r * 0.9, r * 0.6], MOSS, { n: 7, rows: 2, seed: seed + x, low: -0.2 }); mushroom(m, l * 0.34, r * 1.1, 2.2, 'orange:4.6'); }));
}
const cut = (m, from, to, r) => m.rod(from, to, r, LOG_BARK, { n: 9, top: END, bottom: END });
// Sawn logs: two that stand and one that lies.
export function logs(m, { r = 5, h = 14, turn = 0 } = {}) {
    m.push().rotZ(turn);
    cut(m, [-r * 1.1, -r * 0.9, -0.3], [-r * 1.1, -r * 0.9, h], r); cut(m, [r * 0.9, -r * 1.4, -0.3], [r * 0.9, -r * 1.4, h * 1.15], r * 0.95);
    cut(m, [r * 0.2 - h * 0.45, r * 1.5, r * 0.9], [r * 0.2 + h * 0.55, r * 1.1, r * 0.9], r * 0.95);
    m.pop();
}
// Stack of trunks between stakes, along x.
export function stack(m, { l = 32, r = 3.6, rows = 3, wide = 4 } = {}) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < wide - j; i++) { const y = (i - (wide - j - 1) / 2) * r * 2.02, off = (hash(i, j, 3) - 0.5) * 3; cut(m, [-l / 2 + off, y, r * 0.95 + j * r * 1.74], [l / 2 + off, y, r * 0.95 + j * r * 1.74], r * (0.94 + hash(i, j, 4) * 0.1)); }
    m.detail(() => { for (const x of [-l * 0.3, l * 0.3]) for (const s of [-1, 1]) m.rod([x, s * (wide * r + 0.7), -0.3], [x, s * (wide * r + 1.5), r * (rows + 1.4)], 0.8, M.paint('timber:3', { kind: 'wood' }), { n: 5 }); });
}
// Heap of dry branches.
export function brush(m, { r = 10, n = 12, seed = 1 } = {}) {
    for (let i = 0; i < n; i++) { const a = hash(i, 1, seed) * TAU, q = hash(i, 2, seed) * r * 0.4, x = Math.cos(a * 3) * q, y = Math.sin(a * 3) * q, l = r * (0.7 + hash(i, 3, seed) * 0.4), z = 0.6 + (i / n) * 4; const draw = () => m.rod([x - Math.cos(a) * l, y - Math.sin(a) * l, z], [x + Math.cos(a) * l, y + Math.sin(a) * l, z + 2 + hash(i, 4, seed) * 3], 0.9, i % 2 ? BARK.brown : BARK.grey, { r1: 0.35, n: 4 }); if (i < 6) draw(); else m.detail(draw); }
}
