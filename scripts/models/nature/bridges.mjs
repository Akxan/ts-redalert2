// Bridges, one piece per cell along the road and three cells wide. Origin in the corner of the ground with the smallest x and y.
// Pieces are drawn along x around their middle and turned for bridges along y. Units drive at z = 0 of the deck.
import { M, S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { LINES, track } from './ways.mjs';

const HALF = 20, SIDE = 57;
// What the numbers of the overlays stand for: 0-3 sound, 4/5 cracked towards the end with the smaller/larger x, 6 half broken,
// 7/8 torn off at that end; + 9 for bridges along y, where the two ends change places; 18/19 end, 20/21 start along x,
// 22/23 start, 24/25 end along y, each sound/torn off.
export function kindOf(v) {
    const y = (v >= 9 && v < 18) || v >= 22, seed = v + 1;
    if (v >= 18) { const start = v >= 20 && v < 24, torn = Boolean(v & 1); return { y, seed, head: start ? -1 : 1, tornHi: torn && start, tornLo: torn && !start, pier: true, holes: [] }; }
    let k = v % 9;
    if (y) k = { 4: 5, 5: 4, 7: 8, 8: 7 }[k] ?? k;
    const holes = { 4: [[-15, 12, 8], [-13, -34, 6]], 5: [[15, 22, 8], [12, -20, 7]], 6: [[-6, 28, 11], [8, -10, 11], [0, -44, 8]] }[k] ?? [];
    return { y, seed, holes, tornLo: k === 7, tornHi: k === 8, pier: k % 2 === 0, hurt: k > 3 };
}
// Runs draw() in the frame of the piece. place(o) tells a material where along and across the road it paints.
function lay(m, k, draw) {
    m.push().move(...(k.y ? [60, HALF, 0] : [HALF, 60, 0]));
    if (k.y) m.rotZ(TAU / 4);
    draw(k.y ? (o) => [o.y - HALF, 60 - o.x] : (o) => [o.x - HALF, o.y - 60]);
    m.pop();
}
const inHole = (k, x, y, grow = 1) => k.holes.some(([a, b, r]) => ((x - a) / (r * grow)) ** 2 + ((y - b) / (r * grow * 1.15)) ** 2 < 1);
// Broken concrete: large corners and small ones, 0.5 to 1.5.
const jag = (k, y, n) => { const at = (w, s) => { const i = Math.floor(y / w + n * 7.3), f = y / w + n * 7.3 - i; return hash(i, s + n, k.seed) * (1 - f) + hash(i + 1, s + n, k.seed) * f; }; return 0.5 + at(8, 11) * 0.72 + at(2.6, 29) * 0.28; };
// What is left of the deck in the strip across the road between y0 and y1: [[from, to], ...]
function left(k, i, y0, y1) {
    const y = (y0 + y1) / 2, a = k.tornLo ? 9 - jag(k, y, 3) * 12 : -HALF, b = k.tornHi ? -9 + jag(k, y, 4) * 12 : HALF, cuts = k.holes.map(([x, c, r]) => { const d = 1 - ((y - c) / (r * 1.15)) ** 2; return d > 0 ? [x - r * Math.sqrt(d) * jag(k, y, 1), x + r * Math.sqrt(d) * jag(k, y, 2)] : null; }).filter(Boolean).sort((p, n) => p[0] - n[0]);
    let list = [[a, b]];
    for (const [p, n] of cuts) list = list.flatMap(([c, d]) => [[c, Math.min(d, p)], [Math.max(c, n), d]].filter(([e, f]) => f - e > 1));
    return list;
}
// Many narrow strips where it is torn: the edge of a hole must not look like steps.
const strips = (k, n = k.holes.length ? 57 : 38) => (k.hurt || k.tornLo || k.tornHi ? Array.from({ length: n }, (_, i) => [-SIDE + (2 * SIDE * i) / n, -SIDE + (2 * SIDE * (i + 1)) / n, i]) : [[-SIDE, SIDE, 0]]).map(([a, b, i]) => [a, b, left(k, i, a, b), i]);
// Reaches from the sound end to the tear, for kerbs, rails and beams.
const span = (k, slack = 0) => [k.tornLo ? 3 - slack : -HALF, k.tornHi ? -3 + slack : HALF];

const asphalt = (k, place) => M.make((o) => {
    const [x, y] = place(o), a = Math.abs(y), patch = noise3(o.x / 9 + k.seed * 3, o.y / 9, 1), grit = M.H(o.x * 2, o.y * 2, 3);
    M.set(o, 'asphalt:2.6', 0.94 + patch * 0.16 + (grit > 0.93 ? 0.18 : grit < 0.05 ? -0.16 : 0));
    if (Math.abs(noise3(o.x / 6 + k.seed, o.y / 6, 5) - 0.5) < (k.hurt ? 0.02 : 0.006)) M.mul(o, 0.74);
    if (a < 1.1 && Math.abs(x) < 11) M.set(o, 'orange:5', 0.9 + patch * 0.2);
    else if (a > 44.4 && a < 45.6 && M.mod(x, 2.5) < 1.5) M.set(o, 'stone:5.4');
    if (k.head && Math.abs(x - k.head * 13) < 0.7 && M.mod(y, 3) < 1.5 && a < 44) M.set(o, 'stone:5.4');
    for (const [c, d, r] of k.holes) { const q = Math.hypot(x - c, (y - d) / 1.15) / r; if (q < 1.5 + patch * 0.6) M.mul(o, 0.5 + (q - 0.8) * 0.5); }
}, { edge: 0.5, kind: 'masonry' });
const FASCIA = M.concrete('stone:4.2', { px: 20, py: 9 }), UNDER = M.concrete('stone:3', { px: 14, py: 9, ties: false }), LIGHT = M.concrete('cream:4.6', { px: 20, py: 20, ties: false, kind: 'masonry' }), METAL = M.paint('cream:4.8', { kind: 'metal' }), BROKEN = M.paint('stone:3.4', { grain: 0.5, spread: 1.4 }), REBAR = M.paint('copper:2.6', { kind: 'metal' });
const TEETH = M.make((o, s, t, w, h, ...rest) => { LIGHT.shade(o, s, t, w, h, ...rest); if (M.mod(s, 2.5) < 1) M.mul(o, 0.66); }, { edge: 0.8, kind: 'masonry' });
// Posts and rails on both sides. Broken ends hang down.
function railing(m, k, { mat, posts, high = 10.4, foot = -5, draw }) {
    const [a, b] = span(k, 6);
    for (const s of [-1, 1]) {
        const gone = (x) => x < a + 1 || x > b - 1 || inHole(k, x, s * 50, 1.3), P = posts.filter((x) => !gone(x));
        for (const x of P) draw.post(m, x, s * (SIDE + 1.2), foot, high, k.hurt ? (hash(x, s, k.seed) - 0.5) * 0.24 : 0);
        for (const [z, r] of draw.rails) {
            const from = k.tornLo ? P[0] ?? 0 : -HALF, to = k.tornHi ? P[P.length - 1] ?? 0 : HALF;
            if (to - from < 2) continue;
            m.beam([from, s * (SIDE + 1.2), z], [to, s * (SIDE + 1.2), z], r, r, mat);
            if (k.tornLo || k.tornHi) { const e = k.tornHi ? to : from, w = k.tornHi ? 1 : -1; m.detail(() => m.pipe([[e, s * (SIDE + 1.2), z], [e + w * 5, s * (SIDE + 1.6), z - 1.6], [e + w * 9, s * (SIDE + 3), z - 6]], r * 0.45, mat, { n: 4 })); }
        }
    }
}
const STEEL = { rails: [[9.8, 1.2], [5.4, 0.7]], post(m, x, y, foot, high, lean) { m.box(x - 1 + lean, y - 0.9, foot, x + 1 + lean, y + 0.9, high, METAL, { bevel: 0.4 }); } };
// Block at the end of a road bridge: base of concrete, stripes on all sides, an orange lid.
const STRIPES = M.hazard({ pitch: 7, a: 'orange:4.6', b: 'ink:5' }), LID = M.paint('orange:5.2', { grain: 0.1, kind: 'masonry' });
const block = (m, x, y) => {
    m.box(x - 5.5, y - 5.5, -6, x + 5.5, y + 5.5, 3, LIGHT, { bevel: 0.5 });
    m.box(x - 4.7, y - 4.7, 3, x + 4.7, y + 4.7, 12.6, STRIPES, { top: LID });
    m.box(x - 5.1, y - 5.1, 12.6, x + 5.1, y + 5.1, 14, LIGHT, { top: LID, bevel: 0.5 });
    m.detail(() => { m.box(x - 6.6, y - 0.6, 0, x - 5.3, y + 0.6, 16, METAL); m.box(x - 6.7, y - 0.8, 13.4, x - 5.2, y + 0.8, 15.4, S.amber); });
};
// Wall that carries the end of a high bridge where it meets the land: up to `high` behind the beams, up to `seat` below them.
const COURSES = M.brick('stone:4.2', { bw: 10, bh: 5, kind: 'masonry' }), COPING = M.paint('cream:4.4', { grain: 0.2, kind: 'masonry' });
const abutment = (m, side, high, seat) => {
    const box = (a, b, y0, y1, z0, z1, mat, o) => m.box(Math.min(a * side, b * side), y0, z0, Math.max(a * side, b * side), y1, z1, mat, o);
    box(9, 20, -SIDE, SIDE, -1, high, COURSES);
    box(2, 9, -SIDE, SIDE, -1, seat - 2, COURSES); box(1, 9, -SIDE - 1, SIDE + 1, seat - 2, seat, COPING, { bevel: 0.5 });
    box(-2, 20, -SIDE - 3, SIDE + 3, -1, 5, UNDER, { bevel: 1.4 });
    m.detail(() => { for (const y of [-50, -17, 17, 50]) m.prism([[2 * side, y - 5], [2 * side, y + 5], [-4 * side, y + 5], [-4 * side, y - 5]], -1, seat - 9, COURSES, { taper: 0.6, ox: 2.4 * side, top: COPING }); });
};
// ---- road bridges of concrete. high = height of the deck above the ground
export function roadBridge(m, v, { high = 0 } = {}) {
    const k = kindOf(v);
    lay(m, k, (place) => {
        m.push().move(0, 0, high);
        const road = asphalt(k, place), thick = high ? 5 : 4.4, [a, b] = span(k);
        for (const [y0, y1, list] of strips(k)) for (const [p, q] of list) {
            m.box(p, y0, -thick, q, y1, 0.3, list.length > 1 || k.hurt ? BROKEN : UNDER, { top: road, bottom: UNDER });
            m.detail(() => { for (const [e, w] of [[p, -1], [q, 1]]) if (Math.abs(e) < HALF - 0.5) if (hash(y0 * 3, e, k.seed) < 0.4) for (let i = 0; i < 1; i++) { const y = (y0 + y1) / 2, l = 2 + hash(e * 9, i, k.seed) * 3.4; m.rod([e - w, y, -2.2], [e + w * l, y + hash(e * 7, i, 2) - 0.5, -2.4 - hash(e * 5, i, 3) * l * 0.7], 0.32, REBAR, { n: 4 }); } });
        }
        for (const s of [-1, 1]) {
            const pieces = k.holes.some(([, y, r]) => Math.abs(y - s * 52) < r + 4) ? [[a, -9], [9, b]] : [[a, b]];
            for (const [p, q] of pieces) { m.box(p, s * 48.6, 0.3, q, s * (SIDE + 0.3), 2.4, LIGHT, { front: TEETH, back: TEETH, bevel: 0.4 }); m.box(p, s * SIDE, -thick - 2.4, q, s * (SIDE + 1), 1.4, FASCIA); }
        }
        const depth = high ? 9 : 5.4;
        for (const y of [-44, -16, 16, 44]) { m.box(a, y - 2.4, -thick - depth, b, y + 2.4, -thick, high ? GIRDER : UNDER); if (high) for (const z of [-thick - depth, -thick - 1]) m.box(a, y - 4, z, b, y + 4, z + 1, IRON); }
        railing(m, k, { mat: METAL, posts: [-13.4, 0, 13.4], draw: STEEL });
        if (k.head) for (const s of [-1, 1]) block(m, k.head * 13.5, s * (SIDE - 1));
        m.pop();
        const top = high - thick - depth;
        if (high && k.head) { abutment(m, k.head, high - thick, top); return; }
        if (!k.pier) return;
        m.box(-5, -53, top - 6, 5, 53, top, FASCIA, { bevel: 0.6 });
        for (const y of high ? [-34, 34] : [-40, 0, 40]) {
            if (high) { m.rounded(-4.6, y - 9, 5, 4.6, y + 9, top - 6, 4, FASCIA, { edge: 0 }); m.box(-9, y - 14, -1, 9, y + 14, 5, UNDER, { bevel: 1.4 }); m.detail(() => { for (const z of [20, 36]) m.box(-5, y - 9.4, z, 5, y + 9.4, z + 1.2, LIGHT); }); }
            else m.cyl(0, y, -26, top - 6, 5, 4.4, UNDER, { n: 9 });
        }
        if (high) m.detail(() => { m.box(-1, -25, 30, 1, 25, 33, FASCIA); m.pipe([[3, 25.4, top - 4], [5.6, 25.4, top - 8], [5.6, 25.4, 6]], 0.8, S.pipe, { n: 6 }); });
    });
}
const GIRDER = M.steel('teal:3.4', { px: 10, py: 12, kind: 'metal' }), IRON = M.paint('teal:3', { kind: 'metal' });
// ---- bridges of wood
const log = (c) => M.make((o, s, t) => { M.set(o, c, 0.92 + M.H(s / 1.6, t / 6, 3) * 0.22); if (M.mod(s, 1.6) < o.px && M.H(s / 1.6, t / 4, 5) > 0.4) M.mul(o, 0.72); }, { edge: 0.5, kind: 'wood' });
const LOG = log('timber:3.6'), OLD = log('wood:3.2'), CUT = M.paint('timber:5.2', { grain: 0.2, kind: 'wood' }), ROPE = M.paint('sand:5', { kind: 'none', grain: 0.3, spread: 0.8 });
const board = (c) => M.make((o, s, t, w, h) => {
    const [u, l, len] = w > h ? [t, s, w] : [s, t, h];
    M.set(o, c, 0.92 + M.H(u / 0.9, l / 8, 3) * 0.2);
    if (M.H(u / 0.5, l / 9, 7) < 0.12) M.mul(o, 0.82);
    for (const y of [7, 32, 57, 82, 107]) if (Math.abs(l - y) < o.px && Math.abs(u - (w > h ? h : w) / 2) < 1.4 && M.mod(u, 2) < o.px) { M.set(o, 'gun:3'); M.wear(o, 0.9); }
    if (l < 1 || l > len - 1) M.mul(o, 0.86);
}, { edge: 0.8, kind: 'wood' });
const BOARDS = ['timber:4.6', 'timber:4.1', 'wood:4.6', 'timber:5'].map(board);
const TIMBER = { rails: [[9.6, 1.6], [5.2, 1.4]], post(m, x, y, foot, high, lean) { m.rod([x, y, foot], [x + lean * 5, y, high + 1], 1.4, LOG, { n: 7, r1: 1.25, top: CUT }); m.detail(() => m.lathe(x + lean * 4, y, [[1.6, 8.4], [1.9, 9.2], [1.6, 10.4]], ROPE, { n: 7, open: true, bottom: null })); } };
export function woodBridge(m, v, { high = 0 } = {}) {
    const k = kindOf(v), q = (i, n) => hash(i, n, k.seed);
    lay(m, k, () => {
        m.push().move(0, 0, high);
        const [a, b] = span(k, 3), n = 8, wide = 40 / n;
        for (let i = 0; i < n; i++) {
            const x0 = -HALF + i * wide, x1 = x0 + wide - 0.35, mid = (x0 + x1) / 2, lift = q(i, 1) * 0.35;
            if (mid < a - 4 || mid > b + 4) continue;
            // Boards at a tear or a hole are broken off somewhere.
            const near = (k.tornLo && mid < a + 5) || (k.tornHi && mid > b - 5), ends = [[-SIDE - 1 - q(i, 2) * 1.6, near ? -8 - q(i, 3) * 38 : SIDE + 1 + q(i, 4) * 1.6]];
            if (near) ends.push([10 + q(i, 5) * 34, SIDE + 1]);
            const list = k.holes.reduce((all, [x, y, r]) => all.flatMap(([c, d]) => { if (Math.abs(mid - x) > r * 0.9) return [[c, d]]; const h = r * (0.9 + q(i, 6) * 0.6); return [[c, Math.min(d, y - h)], [Math.max(c, y + h), d]].filter(([e, f]) => f - e > 3); }), ends);
            for (const [c, d] of list) m.box(x0, c, -1.6 + lift, x1, d, 0.3 + lift, BOARDS[(i * 7 + k.seed) % 4]);
            if (near) m.detail(() => m.push().move(mid, -12 + q(i, 7) * 40, -3).rotX(0.5 + q(i, 8) * 0.5).rotZ(0.2).box(-2, -9, -0.8, 2, 9, 0.8, BOARDS[i % 4]).pop());
        }
        for (const y of [-50, -25, 0, 25, 50]) { const c = q(y, 9) * 3; m.rod([a - (k.tornLo ? c : 0), y, -4.2], [b + (k.tornHi ? c : 0), y, -4.2], 2.5, OLD, { n: 7, top: CUT, bottom: CUT }); }
        railing(m, k, { mat: LOG, posts: [-10, 10], high: 11, foot: -6, draw: TIMBER });
        if (k.head) for (const s of [-1, 1]) {
            const x = k.head * 14, y = s * (SIDE - 1);
            m.rod([x, y, -8], [x, y, 17], 3.3, LOG, { n: 9, r1: 3, top: CUT });
            m.lathe(x, y, [[3.3, 10.4], [3.7, 11], [3.7, 13], [3.2, 13.6]], ROPE, { n: 9, open: true, bottom: null });
            m.detail(() => { m.beam([x, y - s * 3, 15], [x, y - s * 7.4, 15], 0.9, 0.9, OLD); m.rod([x, y - s * 6.6, 14.6], [x, y - s * 6.6, 13.2], 0.2, S.black, { n: 3 }); m.lathe(x, y - s * 6.6, [[1, 9.4], [1.3, 12.2]], LANTERN, { n: 6, bottom: null, open: true }); m.lathe(x, y - s * 6.6, [[1.7, 12.1], [0.3, 13.5]], S.black, { n: 6 }); });
            m.point('light', x, y - s * 6.6, 11);
        }
        m.pop();
        if (high && k.head) { abutment(m, k.head, high - 1.8, high - 6.6); return; }
        if (!k.pier) return;
        // Posts that spread towards the ground, tied together by beams and crosses.
        const top = high - 6.4, foot = high ? -1 : -26, out = (y, z) => y * (1 + ((top - z) / (top - foot)) * (high ? 0.16 : 0.04));
        m.rod([0, -56, top - 2], [0, 56, top - 2], 2.7, LOG, { n: 7, top: CUT, bottom: CUT });
        const legs = high ? [-46, -16, 16, 46] : [-50, -25, 0, 25, 50], floors = high ? [6, 24, 42] : [-15];
        for (const y of legs) m.rod([0, out(y, foot), foot], [0, y, top - 2], 2.7, OLD, { n: 7, r1: 2.3 });
        for (const z of floors) m.rod([2.4, out(-50, z), z], [2.4, out(50, z), z], 1.6, LOG, { n: 6, top: CUT, bottom: CUT });
        m.detail(() => { for (const [i, z] of floors.entries()) { const up = floors[i + 1] ?? top - 4; for (const s of [-1, 1]) m.beam([-2.6 * s, out(-46 * s, z), z], [-2.6 * s, out(46 * s, up), up], 1.2, 2.2, OLD); } });
    });
}
const LANTERN = M.make((o, s, t, w, ...rest) => { if (M.mod(s, w / 6) < 0.4) M.set(o, 'ink:3'); else M.light('warm').shade(o, s, t, w, ...rest); }, { edge: 0, casts: false });
// ---- railway bridge: one line between two lattice girders
export function railBridge(m, v, { high = 0 } = {}) {
    const k = kindOf(v);
    lay(m, k, () => {
        m.push().move(0, 0, high);
        const [a, b] = span(k, 3), whole = !k.tornLo && !k.tornHi, end = (x) => Math.max(a, Math.min(b, x));
        for (const s of [-1, 1]) {
            m.box(a, s * 19 - 1.4, -9, b, s * 19 + 1.4, -1, GIRDER);
            for (const [z, h] of [[-1, 1.6], [17, 2]]) m.box(a, s * 21 - 1.6, z, b, s * 21 + 1.6, z + h, IRON);
            for (const x of [-19, 0, 19]) if (x >= a && x <= b) m.box(x - 1.1, s * 21 - 1, 0, x + 1.1, s * 21 + 1, 17, IRON);
            for (const [p, q] of [[-19, 0], [19, 0]]) if (end(p) === p && end(q) === q && !inHole(k, p, s * 20, 1.2)) m.beam([p, s * 21, 1], [q, s * 21, 17], 1.4, 1.4, IRON);
        }
        for (const x of [-13, 0, 13]) if (x > a && x < b) m.box(x - 1.4, -20, -6, x + 1.4, 20, -2, IRON);
        if (whole) track(m, LINES.x, { sleepers: k.hurt ? 4 : 6 });
        else for (let x = a + 3; x < b; x += 6.6) m.box(x - 1.5, -8.2, 0.9, x + 1.5, 8.2, 2.2, OLD);
        m.box(a, -12, -2, b, 12, 0, UNDER);
        m.pop();
        if (!k.pier) return;
        const top = high - 9;
        m.box(-5, -24, top - 5, 5, 24, top, FASCIA, { bevel: 0.6 });
        m.prism([[-5, -16], [5, -16], [5, 16], [-5, 16]], 4, top - 5, M.brick('stone:4.4', { bw: 7, bh: 4, kind: 'masonry' }), { taper: 0.86 });
        m.box(-9, -21, -1, 9, 21, 4, UNDER, { bevel: 1.2 });
    });
}
