// Trees. Every kind is a function of (m, options); the origin lies at the foot of the trunk, sizes in units (a cell is 40).
import { M } from '../lib/kit.mjs';
import { TAU, add, cross, norm, scale, sub } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { foliage, puff, spread, windy } from './leaves.mjs';

const bark = (c, { ridge = 0.34, pitch = 1.5 } = {}) => M.make((o, s, t) => {
    M.set(o, c, 1 + (M.H(s / pitch, t / 4, 3) - 0.5) * 0.3);
    if (M.mod(s + Math.sin(t * 0.5) * 0.4, pitch) < o.px && M.H(s / pitch, t / 3, 7) > 0.25) M.mul(o, 1 - ridge);
}, { edge: 0.3, kind: 'wood' });
const birchBark = M.make((o, s, t) => {
    M.set(o, 'cream:6.3', 1 + (M.H(s / 2, t / 3, 1) - 0.5) * 0.12);
    if (M.H(s / 1.5, t / 1.5, 4) > 0.78 && M.mod(t, 1.5) < 1) M.set(o, 'ink:6');
}, { edge: 0.2, kind: 'wood' });
const palmBark = M.make((o, s, t) => { const f = M.mod(t, 2.4); M.set(o, 'timber:3', 1 + (M.H(t / 2.4, 0, 2) - 0.5) * 0.24); if (f < o.px) M.mul(o, 0.6); else if (f > 2.4 - o.px) M.mul(o, 1.2); }, { edge: 0.2, kind: 'wood' });
export const BARK = { brown: bark('wood:3.6'), dark: bark('wood:2.4'), plum: bark('brick:1.9'), grey: bark('stone:3.4'), red: bark('terracotta:2.8'), birch: birchBark, palm: palmBark, burnt: M.make((o, s, t) => { const q = M.H(s / 1.6, t / 2.4, 5); M.set(o, 'soot:3', 0.8 + q * 0.5); if (M.mod(s, 1.6) < o.px || M.mod(t + q * 2, 2.4) < o.px) M.mul(o, 0.55); else if (q > 0.86) M.set(o, 'stone:3.4'); }, { edge: 0.4, kind: 'wood' }) };

// Trunk with roots that forks into boughs towards `ends`.
export function trunk(m, mat, { h, r, lean = [0, 0], ends = [], roots = 4, seed = 1, bough = 0.55 }) {
    const top = [lean[0], lean[1], h], knee = [lean[0] * 0.35, lean[1] * 0.35, h * 0.5];
    m.pipe([[0, 0, -0.4], knee, top], r, mat, { n: 6, r1: r * 0.74 });
    m.detail(() => {
        for (const [i, e] of ends.entries()) {
            const mid = add(scale(add(top, e), 0.5), [(hash(i, 1, seed) - 0.5) * 3, (hash(i, 2, seed) - 0.5) * 3, -1.4]);
            m.pipe([add(top, [0, 0, -r]), mid, e], r * bough, mat, { n: 4, r1: r * 0.22 });
        }
        for (let i = 0; i < roots; i++) { const a = (i * TAU) / roots + hash(i, 5, seed) * 1.2; m.rod([0, 0, r * 1.5], [Math.cos(a) * r * 2.1, Math.sin(a) * r * 2.1, -0.4], r * 0.55, mat, { r1: r * 0.2, n: 4, bottom: null }); }
    });
}
// Crown out of round lumps: big solid ones, a ragged layer of leaves around them, small tufts that stick out.
export function crown(m, c, R, { leaf, tips, share, size = 2.1, big = 7, small = 12, lump = 0.44, tuft = 0.24, seed = 1, low = -0.45, wind = 0.5, round = 0.45, gaps = 0.58, relief, heart = true } = {}) {
    const r = (i, k) => hash(i, k, seed), skin = (z, h, more) => foliage(leaf, { tips, share, size, body: [z, h], seed, relief, ...more });
    windy(m, { z0: c[2] - R[2] * 1.4, z1: c[2] + R[2], reach: R[0], amount: wind, at: c }, () => m.lump(c, R, () => {
        if (heart) puff(m, c, R.map((v) => v * 0.56), foliage(leaf, { size, seed, body: [c[2] + R[2], R[2]] }), { n: 7, rows: 2, seed, low: -0.5 });
        for (const [i, d] of spread(big, low, r(0, 1) * TAU).entries()) {
            const k = lump * (0.84 + r(i, 2) * 0.34), far = 1 - k * 0.9, at = add(c, [d[0] * R[0] * far, d[1] * R[1] * far, d[2] * R[2] * far]), size3 = [R[0] * k, R[1] * k, R[2] * k * 1.05], q = { n: 6, rows: 3, seed: seed + i * 5, low: -0.55 };
            puff(m, at, size3, skin(at[2], size3[2]), q);
            m.detail(() => m.oneSided(() => puff(m, at, size3, skin(at[2], size3[2], { gaps, seed: seed + 9 }), { ...q, grow: 1.7, rough: 0.42 })));
        }
        m.detail(() => m.oneSided(() => {
            for (const [i, d] of spread(small, low - 0.05, r(1, 1) * TAU).entries()) {
                const k = tuft * (0.75 + r(i, 3) * 0.6), far = 0.97 + r(i, 4) * 0.12 - k * 0.5 - Math.max(0, 0.25 - d[2]) * 0.22, at = add(c, [d[0] * R[0] * far, d[1] * R[1] * far, d[2] * R[2] * far]), size3 = R.map((v) => v * k);
                puff(m, at, size3, skin(at[2], size3[2], { gaps: gaps * 0.75, seed: seed + 4 }), { n: 5, rows: 2, seed: seed + i * 3, low: -0.4, rough: 0.5 });
            }
        }));
    }, round));
}
const boughs = (c, R, count, seed) => spread(count, -0.1, seed).map((d) => [c[0] + d[0] * R[0] * 0.5, c[1] + d[1] * R[1] * 0.5, c[2] + d[2] * R[2] * 0.3]);

// Oak, lime, maple, cherry: a round crown on a forked trunk.
export function broad(m, { h = 60, w = 22, seed = 1, leaf = 'leaf:3.9', tips = 'leaf:5.6', wood = BARK.brown, lean = [0, 0], r = 2.8, foot = 0.34, flat = 0.36, ...more } = {}) {
    const c = [lean[0], lean[1], h * (1 - flat)], R = [w, w, h * flat];
    trunk(m, wood, { h: h * foot, r, lean, ends: boughs(c, R, 4, seed), seed });
    crown(m, c, R, { leaf, tips, seed, ...more });
}
export const cherry = (m, o = {}) => broad(m, { h: 48, w: 21, leaf: 'blossom:4.3', tips: 'blossom:6.8', wood: BARK.plum, r: 2.4, foot: 0.32, lean: [1.5, 1], share: 0.16, size: 2, big: 7, small: 13, lump: 0.42, tuft: 0.23, relief: 1.9, ...o });
// Several crowns on trunks that stand close together: [[x, y, options], ...]
export const group = (list) => (m) => { for (const [x, y, kind, o] of list) m.at(x, y, 0, () => kind(m, o)); };
// Fir or spruce: skirts of branches with drooping tips, one above the other, and a thin spire.
export function fir(m, { h = 80, w = 17, tiers = 8, from = 0.09, seed = 1, leaf = 'conifer:3', tips = 'leaf:5', wood = BARK.dark, wind = 0.35, droop = 0.2 } = {}) {
    const r = (i, k) => hash(i, k, seed), solid = foliage(leaf, { tips, share: 0.05, size: 1.8, rim: 2.6, seed }), rag = foliage(leaf, { tips, share: 0.17, size: 1.8, rim: 3.2, gaps: 0.5, fringe: 3.4, seed: seed + 5 }), tall = (h * (0.95 - from)) / tiers;
    m.cyl(0, 0, -0.4, h * (from + 0.1), h * 0.03 + 0.4, h * 0.024, wood, { n: 6 });
    windy(m, { z0: 0, z1: h, reach: w, amount: wind }, () => m.lump([0, 0, 0], [w, w, h * 0.5], () => {
        for (let i = 0; i < tiers; i++) {
            const t = i / tiers, z = h * from + i * tall, R = w * (1 - t) ** 0.95 + 1.2, k = i < tiers * 0.5 ? 6 : 5, turn = r(i, 1) * TAU, up = tall * (i === tiers - 1 ? 1.25 : 1.75);
            const skirt = (grow, mat, drop) => {
                const foot = Array.from({ length: k * 2 }, (_, q) => { const tip = q % 2 === 0, a = turn + (q * Math.PI) / k, l = R * (tip ? 0.92 + r(i * 7 + q, 2) * 0.24 : 0.7) + grow; return [Math.cos(a) * l, Math.sin(a) * l, z + (tip ? -R * droop : R * 0.06) - drop]; });
                const top = foot.map((_, q) => { const a = turn + (q * Math.PI) / k, l = R * 0.12 + grow * 0.4; return [Math.cos(a) * l, Math.sin(a) * l, z + up]; });
                m.skin([foot, top], mat, { crease: 24 });
            };
            m.oneSided(() => skirt(0, solid, 0));
            m.detail(() => m.oneSided(() => skirt(1.5, rag, 1.7)));
        }
        m.rod([0, 0, h * 0.86], [0, 0, h * 1.03], 1.5, solid, { r1: 0.35, n: 5, bottom: null });
    }, 0.3));
}
// Umbrella pine: a long bare trunk, flat pads of needles on its boughs.
export function pine(m, { h = 74, w = 19, seed = 1, leaf = 'conifer:3.4', tips = 'leaf:5', pads = 4, wood = BARK.red } = {}) {
    const lean = [(hash(1, 1, seed) - 0.5) * 9, (hash(1, 2, seed) - 0.5) * 9], ends = [];
    for (let i = 0; i < pads; i++) { const a = i * 2.4 + seed, q = i === 0 ? 0 : 1, l = w * (0.5 + hash(i, 3, seed) * 0.16) * q; ends.push([lean[0] + Math.cos(a) * l, lean[1] + Math.sin(a) * l, h * (0.9 - i * 0.055 - q * 0.02)]); }
    trunk(m, wood, { h: h * 0.62, r: 2.3, lean, ends, seed, bough: 0.6 });
    for (const [i, e] of ends.entries()) crown(m, [e[0], e[1], e[2] + 1], [w * (i ? 0.5 : 0.62), w * (i ? 0.5 : 0.62), h * 0.085], { leaf, tips, seed: seed + i * 11, big: i < 3 ? 2 : 1, small: 3, heart: false, lump: 0.66, tuft: 0.4, low: -0.1, wind: 0.4, round: 0.3 });
}
// Poplar or cypress: a slender flame of lumps along the trunk.
export function poplar(m, { h = 84, w = 9, seed = 1, leaf = 'leaf:4', tips = 'leaf:5.8', wood = BARK.brown, from = 0.13, floors = 5, tip = 0.35 } = {}) {
    const span = h * (1 - from), c = [0, 0, h * (from + 0.42)], R = [w, w, span * 0.56], r = (i, k) => hash(i, k, seed);
    trunk(m, wood, { h: h * (from + 0.12), r: 2.1, seed });
    windy(m, { z0: h * from * 0.5, z1: h, reach: w, amount: 0.55 }, () => m.lump(c, R, () => {
        for (let i = 0; i < floors; i++) {
            const t = (i + 0.5) / floors, wide = w * Math.sin(Math.PI * (0.16 + t * 0.78)) ** 0.7 * (1 - t * tip), a = r(i, 1) * TAU, tall = (span / floors) * 1.05, z = h * from + span * t;
            for (const s of i === floors - 1 ? [0] : [1, -1]) {
                const at = [Math.cos(a) * wide * 0.32 * s, Math.sin(a) * wide * 0.32 * s, z + s * tall * 0.24], size3 = [wide * (s ? 0.8 : 1), wide * (s ? 0.8 : 1), tall * (s ? 1 : 1.3)], q = { n: 6, rows: 3, seed: seed + i * 7 + s, low: -0.7 };
                puff(m, at, size3, foliage(leaf, { tips, body: [at[2], size3[2]], seed }), q);
                m.detail(() => m.oneSided(() => puff(m, at, size3, foliage(leaf, { tips, body: [at[2], size3[2]], gaps: 0.55, seed: seed + 9 }), { ...q, grow: 1.5, rough: 0.4 })));
            }
        }
    }, 0.4));
}
// Birches: thin white trunks that lean apart, light airy crowns.
export function birch(m, { h = 66, w = 13, stems = 2, seed = 1, leaf = 'leaf:4.8', tips = 'field:6.6' } = {}) {
    for (let i = 0; i < stems; i++) {
        const a = seed + i * (TAU / stems) + 0.6, k = 1 - i * 0.13, lean = [Math.cos(a) * w * (stems > 1 ? 0.62 : 0.15), Math.sin(a) * w * (stems > 1 ? 0.62 : 0.15)], H = h * k, c = [lean[0] * 1.15, lean[1] * 1.15, H * 0.69], R = [w * k, w * k, H * 0.31];
        m.at(Math.cos(a) * 2 * (stems - 1), Math.sin(a) * 2 * (stems - 1), 0, () => {
            m.pipe([[0, 0, -0.4], [lean[0] * 0.3, lean[1] * 0.3, H * 0.4], [lean[0], lean[1], H * 0.86]], 1.6, BARK.birch, { n: 5, r1: 0.6 });
            crown(m, c, R, { leaf, tips, share: 0.24, seed: seed + i * 13, big: stems > 1 ? 4 - i * 2 : 6, small: stems > 1 ? 8 : 12, heart: stems < 2, lump: stems > 1 ? 0.56 : 0.46, tuft: 0.3, gaps: 0.66, wind: 0.65, relief: 1.3 });
        });
    }
}
// Weeping willow: a dome with curtains of strands around it, open enough to show the trunk.
const strands = (c, tips, seed) => M.make((o, s, t, w, h) => {
    const i = Math.floor(s / 1.4), lot = hash(i, 1, seed), end = h * (0.06 + 0.44 * noise3(s / 5, seed, 2) ** 1.5 + 0.12 * lot);
    if (t < end || (t < h * 0.72 && hash(i, 2, seed) < 0.2)) { o.index = 0; return; }
    const leaf = (t + lot * 9) / 2.4;
    M.set(o, t < end + 4 || hash(i, Math.floor(leaf / 2), seed) > 0.84 ? tips : c);
    o.tone += (lot - 0.5) * 1.5 + (hash(i, Math.floor(leaf), seed) - 0.5) * 0.9 + (t / h - 0.5) * 1.4 - (M.mod(leaf, 1) < 0.25 ? 1 : 0);
}, { cut: true, edge: 0, kind: 'none' });
export function willow(m, { h = 58, w = 22, seed = 1, leaf = 'leaf:4.4', tips = 'field:6', curtains = 9 } = {}) {
    const c = [1, 0, h * 0.78], R = [w * 0.74, w * 0.74, h * 0.2], r = (i, k) => hash(i, k, seed);
    trunk(m, BARK.brown, { h: h * 0.5, r: 3.4, lean: [1, 0], ends: boughs(c, R, 5, seed), seed });
    crown(m, c, R, { leaf, tips, seed, big: 5, small: 6, low: -0.1 });
    windy(m, { z0: h, z1: h * 0.1, reach: w, amount: 0.9 }, () => m.lump([0, 0, h * 0.6], [w, w, h * 0.45], () => m.sheer(() => {
        for (let i = 0; i < curtains; i++) {
            const a = ((i + r(i, 1) * 0.4) / curtains) * TAU, half = (TAU / curtains) * (0.36 + r(i, 2) * 0.12), out = w * (0.92 + r(i, 3) * 0.16), foot = h * (0.14 + r(i, 4) * 0.16);
            const row = (q, z) => [-1, 0, 1].map((k) => { const b = a + k * half, l = out * q * (k ? 0.94 : 1.02); return [Math.cos(b) * l + 1, Math.sin(b) * l, z]; });
            const draw = () => m.skin([row(0.98, foot), row(1, h * 0.42), row(0.92, h * 0.68), row(0.6, h * 0.88)], strands(leaf, tips, seed + i * 7), { closed: false, crease: 85 });
            if (i % 3) m.detail(draw); else draw();
        }
    }), 0.5));
}
// Palm: a bent trunk with rings, fronds with a rib that rise and droop, coconuts.
const frond = (c) => M.make((o, s, t, w, h) => {
    const off = Math.abs(s - w / 2), k = off / (w / 2);
    if (off < 0.5) { M.set(o, c, 1.35); return; }
    if (M.mod(t - off * 0.9, 2) < 0.35 + k * 0.85) { o.index = 0; return; }
    M.set(o, c, 0.86 + M.H((t - off * 0.9) / 2, s > w / 2 ? 1 : 0, 3) * 0.34 - (1 - k) * 0.18);
}, { cut: true, edge: 0, kind: 'none' });
export function palm(m, { h = 58, seed = 1, bend = 11, l = 23, fronds = 10, steps = 4, leaf = 'leaf:4.9' } = {}) {
    const a = seed * 1.7, at = (t) => [Math.cos(a) * bend * t * t, Math.sin(a) * bend * t * t, h * 0.82 * t], top = at(1);
    m.pipe([[0, 0, -0.4], at(0.3), at(0.65), top], 2.3, BARK.palm, { n: 6, r1: 1.4 });
    m.detail(() => { for (let i = 0; i < 4; i++) { const b = i * 1.57 + seed; m.ball(top[0] + Math.cos(b) * 1.9, top[1] + Math.sin(b) * 1.9, top[2] - 0.6, 1.4, M.paint('wood:3'), { n: 5, rows: 3 }); } });
    windy(m, { z0: top[2] - l * 0.5, z1: top[2] + l * 0.4, reach: l, amount: 0.8, at: top }, () => {
        for (let i = 0; i < fronds; i++) {
            const high = i % 2, b = (i / fronds) * TAU + hash(i, 1, seed) * 0.4, len = l * (0.9 + hash(i, 2, seed) * 0.2), rise = high ? 0.75 : 0.25, mat = frond(hash(i, 3, seed) > 0.5 ? leaf : leaf.replace(/[\d.]+$/, (v) => Number(v) - 0.6));
            const rib = (t) => [top[0] + Math.cos(b) * len * t * (1 - 0.18 * t), top[1] + Math.sin(b) * len * t * (1 - 0.18 * t), top[2] + 0.8 + len * (rise * t - (high ? 1.05 : 0.95) * t * t)];
            const rows = Array.from({ length: steps + 1 }, (_, k) => { const t = k / steps, p = rib(t), wide = 3.6 * Math.sin(Math.PI * (0.14 + 0.8 * t)) ** 0.7 + 0.2, side = [-Math.sin(b) * wide, Math.cos(b) * wide, -wide * 0.42]; return [add(p, side), p, add(p, [-side[0], -side[1], side[2]])]; });
            const draw = () => m.sheer(() => m.skin(rows, mat, { closed: false, crease: 40 }));
            if (high) m.detail(draw); else draw();
        }
    });
}
// Bare tree: winter, drought or fire. Every branch bends once and forks at its end, the last twigs are detail.
export function bare(m, { h = 60, r = 2.6, depth = 3, seed = 1, wood = BARK.grey, spread: wide = 0.85, lean = [0.06, 0.03] } = {}) {
    const grow = (from, way, len, R, left, id) => {
        const q = (k) => hash(id, k, seed) - 0.5, d = norm(way), knee = add(from, scale(d, len * 0.5)), on = norm([d[0] + q(1) * 0.5, d[1] + q(2) * 0.5, d[2] + 0.12]), end = add(knee, scale(on, len * 0.5)), n = [3, 4, 5, 6][left];
        const draw = () => m.pipe(left > 1 ? [from, knee, end] : [from, end], R, wood, { n, r1: R * 0.6 });
        if (left < 2) m.detail(draw); else draw();
        if (!left) return;
        const count = left === depth ? 4 : 3, turn = hash(id, 7, seed) * TAU;
        for (let i = 0; i < count; i++) {
            const a = turn + (i * TAU) / count + q(i + 10) * 0.8, tilt = wide * (0.75 + hash(id, i + 20, seed) * 0.5), side = norm(Math.abs(on[2]) < 0.9 ? cross(on, [0, 0, 1]) : [1, 0, 0]), up = cross(side, on);
            const out = add(scale(side, Math.cos(a)), scale(up, Math.sin(a)));
            grow(i === count - 1 && left > 1 ? add(from, scale(sub(end, from), 0.72)) : add(end, scale(on, -R * 0.4)), add(add(on, scale(out, tilt)), [0, 0, 0.28]), len * (0.62 + hash(id, i + 30, seed) * 0.2), R * 0.56, left - 1, id * 5 + i + 1);
        }
    };
    grow([0, 0, -0.4], [...lean, 1], h * 0.42, r, depth, 1);
    m.detail(() => { for (let i = 0; i < 4; i++) { const a = i * 1.57 + seed; m.rod([0, 0, r * 1.5], [Math.cos(a) * r * 2.1, Math.sin(a) * r * 2.1, -0.4], r * 0.55, wood, { r1: r * 0.2, n: 4, bottom: null }); } });
}
// Dead tree: a broken trunk with splinters and a few stubs, its top beside it on the ground.
export function snag(m, { h = 34, r = 3.2, seed = 1, wood = BARK.dark, fungus } = {}) {
    const top = [2, -1, h * 0.72];
    m.pipe([[0, 0, -0.4], [0.6, 0, h * 0.4], top], r, wood, { n: 7, r1: r * 0.7 });
    for (let i = 0; i < 5; i++) { const a = i * 1.7 + seed, z = h * (0.28 + i * 0.09); m.rod([1, 0, z], [Math.cos(a) * 9, Math.sin(a) * 9, z + 5 + i], r * 0.4, wood, { r1: r * 0.12, n: 6 }); }
    m.detail(() => {
        for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.rod(add(top, [Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, -1]), add(top, [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 2 + hash(i, 1, seed) * 5]), r * 0.26, M.paint('timber:4', { kind: 'wood' }), { r1: 0.15, n: 3 }); }
        for (let i = 0; i < 5; i++) { const a = i * 0.7 + seed, z = h * (0.16 + i * 0.09); m.push().move(0.4 + (z / h) * 1.6, 0, z).rotZ(a).lathe(r * 0.8, 0, [[1.9 - i * 0.2, 0], [1.5, 0.5], [0, 0.8]], fungus ?? wood, { n: 7 }).pop(); }
        m.pipe([[-14, 11, 1.4], [-3, 13, 2], [9, 12, 1.2]], 1.9, wood, { n: 6, r1: 1 });
        m.rod([-4, 13, 2], [-7, 18, 6], 0.7, wood, { r1: 0.25, n: 4 });
    });
}
const spines = M.make((o, s, t) => { const f = M.mod(s, 2); M.set(o, 'leaf:3.4', f < 0.6 ? 0.72 : 1.05); if (f >= 1 && f < 1 + o.px && M.mod(t, 2) < o.px) M.set(o, 'sand:6'); }, { edge: 0.2, kind: 'none' });
export function cactus(m, { h = 36, r = 3.1, arms = 2, seed = 1 } = {}) {
    const column = (x, y, z0, z1, q, n = 6) => m.lathe(x, y, [[q * 0.86, z0], [q, z0 + 2], [q, z1 - q * 0.7], [q * 0.72, z1 - q * 0.2], [0, z1 + q * 0.12]], spines, { n, smooth: true, open: true });
    column(0, 0, -0.4, h, r, 8);
    for (let i = 0; i < arms; i++) {
        const a = seed + i * 2.7, z = h * (0.36 + i * 0.14), l = r * 2.9, x = Math.cos(a) * l, y = Math.sin(a) * l, q = r * 0.72;
        m.pipe([[Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, z], [x * 0.8, y * 0.8, z], [x, y, z + 3]], q, spines, { n: 5 });
        column(x, y, z + 2, z + h * (0.3 + hash(i, 1, seed) * 0.12), q);
        m.detail(() => m.ball(x, y, z + h * (0.32 + hash(i, 1, seed) * 0.12), 0.9, M.paint('blossom:5', { kind: 'none' }), { n: 5, rows: 3 }));
    }
    m.detail(() => { for (let i = 0; i < 4; i++) { const a = i * 1.6 + seed; m.at(Math.cos(a) * 7, Math.sin(a) * 7, 0, () => m.lathe(0, 0, [[1.4, -0.3], [2.1, 1.2], [1.6, 2.8], [0, 3.6]], spines, { n: 7, smooth: true, open: true })); } });
}
