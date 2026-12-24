// Ore and gems in twelve stages of growth, and the drill that brings them up. Origin in the middle of the cell.
import { M, S } from '../lib/kit.mjs';
import { TAU, clamp } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { leafAt, puff } from './leaves.mjs';

export const STAGES = 12;
const gold = (seed) => M.make((o, s, t, w, h) => {
    const cell = leafAt(o.x / 2.6, o.y / 2.6, o.z / 2.6, seed), lot = (cell.id * 37.1) % 1, up = clamp(t / h);
    M.set(o, lot > 0.84 ? 'copper:3.4' : 'gold:4.1');
    o.tone += (up - 0.4) * 1.6 + (lot - 0.5) * 1.1;
    if (cell.e - cell.d < 0.1) o.tone -= 1.1;
    if (lot > 0.42 && lot < 0.5 && cell.d < 0.3) M.set(o, 'cream:7');
}, { edge: 0.5, kind: 'none' });
// Loose grains between the nuggets, thinning out towards the border of the cell.
const grains = (list, seed, reach) => M.make((o) => {
    const cell = leafAt(o.x / 1.5, o.y / 1.5, o.z / 3, seed), far = Math.max(Math.abs(o.x), Math.abs(o.y)) / reach, lot = (cell.id * 53.3) % 1;
    if (far > 0.62 && lot < (far - 0.62) * 2.7) { o.index = 0; return; }
    M.set(o, list[Math.floor(lot * list.length)]);
    o.tone += (noise3(o.x / 5, o.y / 5, seed) - 0.5) * 1.6 + ((cell.id * 17.9) % 1 - 0.5) * 1.2;
    if (cell.e - cell.d < 0.1) o.tone -= 1;
}, { cut: true, edge: 0, kind: 'none' });
// Carpet of grains that rises to a heap in the middle.
function heap(m, mat, { high, reach, seed }) {
    const n = 5, at = (i, j) => { const x = (i / n) * 2 - 1, y = (j / n) * 2 - 1, d = Math.max(Math.abs(x), Math.abs(y)); return [x * reach, y * reach, 0.15 + (d > 0.95 ? 0 : high * (1 - d * d) ** 0.8 * (0.62 + hash(i, j, seed) * 0.62))]; };
    m.oneSided(() => m.skin(Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i, j))), mat, { closed: false, crease: 60 }));
}
// Places over the cell, the first ones near the middle.
const spots = (count, seed, reach) => Array.from({ length: count }, (_, i) => { const a = i * 2.39996 + seed * 1.3, r = reach * Math.sqrt((i + 0.5) / count) * (0.86 + hash(i, 1, seed) * 0.2); return [Math.cos(a) * r, Math.sin(a) * r, i, 1 - r / reach]; });
// stage 0..11: a few nuggets at first, at the end a heap of them.
export function ore(m, { stage, seed = 1 }) {
    const grow = stage / (STAGES - 1), count = 4 + Math.round(grow * 13), high = Math.max(0, grow - 0.25) * 9, skins = [gold(seed), gold(seed + 7)];
    heap(m, grains(['gold:3.4', 'gold:4.2', 'gold:5', 'copper:3', 'timber:3'], seed, 13 + grow * 8), { high, reach: 13 + grow * 8, seed });
    for (const [x, y, i, mid] of spots(count, seed, 9 + grow * 9)) {
        const r = (1.9 + hash(i, 2, seed) * 2.3) * (0.82 + grow * 0.34), z = high * (1 - (1 - mid) ** 2) * 0.9 - 0.2, q = { n: 5 + (i % 2), rows: 2, seed: seed * 5 + i, low: -0.3, rough: 0.42, full: 0.8, crease: 16 };
        const draw = () => puff(m, [x, y, z + r * 0.2], [r * 1.15, r, r * (0.8 + hash(i, 3, seed) * 0.4)], skins[i % 2], q);
        if (r > 2.6 || i < 4) draw(); else m.detail(draw);
    }
}
export const GEMS = { blue: ['glass:4.2', 'glass:6.4', 'glass:2.6'], green: ['leaf:5.2', 'field:6.8', 'leaf:3.6'], red: ['red:4.4', 'blossom:6', 'red:2.6'], violet: ['violet:4.4', 'violet:6.6', 'violet:2.6'] };
// Facets of a crystal: every side has one tone, a light edge along its left border and a glint near the tip.
const crystal = ([c, light, deep], n) => M.make((o, s, t, w, h) => {
    const side = Math.floor((s / w) * n), u = M.mod(s, w / n), k = t / h, tone = M.H(side, 0, 5);
    M.set(o, tone > 0.7 ? light : tone < 0.3 ? deep : c, 0.94 + k * 0.24);
    if (u < o.px) M.set(o, light, 1.1); else if (Math.abs(u - (w / n) * 0.6 - (k - 0.6) * 3) < 0.4 && k > 0.42 && k < 0.78) M.set(o, 'white:6.8');
    if (k < 0.12) M.mul(o, 0.72);
}, { edge: 0.6, kind: 'none' });
export function gems(m, { stage, seed = 1, colours }) {
    const grow = stage / (STAGES - 1), count = 3 + Math.round(grow * 8), skins = colours.map((c) => [6, 4].map((n) => crystal(GEMS[c], n))), [c, light, deep] = GEMS[colours[0]];
    heap(m, grains([deep, c, 'stone:3.4', 'stone:2.8', light], seed, 12 + grow * 7), { high: grow * 3, reach: 12 + grow * 7, seed });
    for (const [x, y, i, mid] of spots(count, seed, 7 + grow * 9)) {
        const r = (1.5 + hash(i, 2, seed) * 1.1) * (0.86 + grow * 0.3), h = r * (2.8 + hash(i, 3, seed) * 2.2) * (0.8 + mid * 0.5), [big, small] = skins[i % 4 === 3 ? 1 : 0], lean = 0.2 + (1 - mid) * 0.35, a = Math.atan2(y, x) + (hash(i, 4, seed) - 0.5);
        m.push().move(x, y, grow * 3 * mid - 0.3).rotZ(a).rotY(lean);
        m.lathe(0, 0, [[r * 0.72, 0], [r, h * 0.62], [0, h]], big, { n: 6, open: true, bottom: null });
        m.pop();
        m.detail(() => { for (const k of [1, -1]) m.push().move(x, y, grow * 3 * mid - 0.3).rotZ(a + k * 1.7).rotY(0.62).move(r * 0.5, 0, 0).lathe(0, 0, [[r * 0.45, 0], [r * 0.54, h * 0.34], [0, h * 0.54]], small, { n: 4, open: true, bottom: null }).pop(); });
    }
}
// Drill over a shaft: four legs, a motor that turns, a bit that goes up and down, ore around the hole.
export function drill(m, { seed = 1 } = {}) {
    m.lathe(0, 0, [[13, -0.3], [11.6, 2.4], [8, 3], [7, 1]], M.paint('stone:3.4', { grain: 0.5, spread: 1.6 }), { n: 10, open: true, bottom: null });
    m.poly(Array.from({ length: 10 }, (_, i) => [Math.cos((i * TAU) / 10) * 7.2, Math.sin((i * TAU) / 10) * 7.2, 1.1]), [0, 0, 1], S.dark);
    for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4 + TAU / 8, c = Math.cos(a), s = Math.sin(a);
        m.beam([c * 13, s * 13, 0], [c * 3.4, s * 3.4, 34], 1.7, 1.7, S.yellow);
        m.box(c * 13 - 2.4, s * 13 - 2.4, -0.3, c * 13 + 2.4, s * 13 + 2.4, 1.2, S.steelDark, { bevel: 0.4 });
        m.detail(() => { const b = a + TAU / 4, on = (k, z) => { const q = 13 - (z / 34) * 9.6; return [Math.cos(k) * q, Math.sin(k) * q, z]; }; m.beam(on(a, 10), on(b, 10), 0.8, 0.8, S.steelDark); m.beam(on(a, 22), on(b, 22), 0.8, 0.8, S.steelDark); m.beam(on(a, 10), on(b, 22), 0.6, 0.6, S.steelDark); });
    }
    m.box(-4.6, -4.6, 33, 4.6, 4.6, 36, S.steelDark, { bevel: 0.5 });
    m.box(-3.4, -3.4, 36, 3.4, 3.4, 42, S.yellow, { bevel: 0.8 });
    m.detail(() => { m.box(-2, 3.4, 37, 2, 4, 41, S.louvre); m.box(-2, -4, 37, 2, -3.4, 41, S.louvre); m.pipe([[3.4, 0, 39], [6.4, 0, 38], [7, 0, 30], [10.4, 0, 9]], 0.55, S.black, { n: 5 }); m.rod([0, 0, 42], [0, 0, 47], 0.5, S.pipe, { n: 5 }); });
    m.ball(0, 0, 47.6, 1, S.red, { n: 6, rows: 4 });
    m.detail(() => { for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, r = 1.8 + hash(i, 2, seed) * 1.5, q = 15 + hash(i, 3, seed) * 3; puff(m, [Math.cos(a) * q, Math.sin(a) * q, 0], [r * 1.2, r, r], gold(seed), { n: 5, rows: 2, seed: seed + i, low: -0.2, rough: 0.4, crease: 16 }); } });
    m.part('bit', { pivot: [0, 0, 20] });
    m.rod([0, 0, 13], [0, 0, 33], 1.5, S.chrome, { n: 6 });
    m.lathe(0, 0, [[0.2, 1.4], [3.4, 7], [2.2, 8], [4, 12], [2, 13.6]], M.swirl(S.steel, S.steelDark, 3, 0.12), { n: 9 });
    m.anim('TIBTRE', { kind: 'slide', part: 'bit', way: [0, 0, 5], seconds: 2.6 });
}
