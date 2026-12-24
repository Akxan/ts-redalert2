// What homes have and the building kit does not: porches, garden furniture, toys, workshops, trees of the kind that grows on the maps.
import { H, M, MAT, TAU } from '../../lib/house.mjs';
import { foliage, puff, windy } from '../../nature/leaves.mjs';
import * as trees from '../../nature/trees.mjs';

// ---------------------------------------------------------------- materials
export const DECK = H.planks('stone:4.4');
// Upright boards with a gap between them, for barns, sheds and gates.
export const upright = (c, pitch = 1.9) => H.once(`upright ${c} ${pitch}`, () => M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const i = Math.floor(s / pitch), u = M.mod(s, pitch);
    M.set(o, c, 0.9 + M.H(i, 0, seed) * 0.2 + (M.H(i * 3 + Math.floor(u / 0.4), t / 9 + M.H(i, 5, seed) * 7, 2) - 0.5) * 0.08);
    if (u < o.px) { M.mul(o, 0.6); M.wear(o, 0.7); }
}, { kind: 'wood', surface: 'none', edge: 0.8 }));
const bars = (c, pitch, wide) => H.once(`bars ${c} ${pitch}`, () => M.make((o, s) => { if (Math.abs(M.mod(s, pitch) - pitch / 2) < wide / 2) M.set(o, c); else o.index = 0; }, { cut: true, edge: 0, kind: 'wood' }));
const lattice = (c = 'white:5.4', pitch = 1.5) => H.once(`lattice ${c}`, () => M.make((o, s, t) => { if (M.mod(s + t, pitch) < 0.5 || M.mod(s - t, pitch) < 0.5) M.set(o, c, M.mod(s + t, pitch) < 0.5 ? 1.06 : 0.9); else o.index = 0; }, { cut: true, edge: 0, kind: 'wood' }));

// ---------------------------------------------------------------- what a fire leaves
// Chimney that stands alone in a ruin: the breast with its open fireplace to the side `face`, the stack above it, its top broken off.
export function lonelyStack(m, x, y, z0, z1, { w = 6.4, d = 4.4, breast = 15, wide = 1.5, face = 'S', mat = MAT.brickWall } = {}) {
    const dice = H.dice(m, `stack ${x} ${y}`), [bx, by] = [w * wide / 2, d * wide / 2], core = H.brick('brick:3.2');
    m.box(x - bx, y - by, z0, x + bx, y + by, z0 + breast, mat); m.loft([[bx, by, 0], [w / 2, d / 2, 4]].map(([a, b, h]) => [[x - a, y - b, z0 + breast + h], [x + a, y - b, z0 + breast + h], [x + a, y + b, z0 + breast + h], [x - a, y + b, z0 + breast + h]]), mat, { crease: 1 });
    // Four corners of different height, as the courses broke.
    const at = z0 + breast + 3.9, top = [0, 1, 2, 3].map((i) => z1 - [0, 2.6, 7, 4.2][i] - dice(0, 1.2));
    for (const [i, [a, b]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) m.box(x + Math.min(0, a) * w / 2, y + Math.min(0, b) * d / 2, at, x + Math.max(0, a) * w / 2, y + Math.max(0, b) * d / 2, top[i], mat, { top: core });
    H.on(m, face, face === 'S' ? y + by : face === 'N' ? y - by : face === 'E' ? x + bx : x - bx, face === 'S' || face === 'N' ? x : y, z0, () => { m.poly([[-2.6, 0.08, 0.2], [2.6, 0.08, 0.2], [2.6, 0.08, 6], [1.6, 0.08, 7.2], [-1.6, 0.08, 7.2], [-2.6, 0.08, 6]], [0, 1, 0], MAT.void); m.detail(() => { m.box(-3.4, -0.1, 7.6, 3.4, 0.5, 8.6, MAT.light); m.box(-3.4, -0.1, 0, 3.4, 2.2, 0.4, MAT.light); }); });
    return m;
}

// ---------------------------------------------------------------- woodwork
// Boards that close the corners of a wooden house.
export const cornerBoards = (m, rect, z0, z1, mat = MAT.trim, corners) => m.detail(() => H.piers(m, rect, z0, z1, { wide: 1.5, out: 0.35, mat, foot: 0, ...(corners && { corners }) }));
// Wooden railing from [x, y] to [x, y] at height z.
export function balustrade(m, a, b, z, { h = 8, mat = MAT.trim, colour = 'white:6', pitch = 1.5 } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return m.detail(() => H.stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        m.box(0, -0.45, h - 0.5, l, 0.45, h, mat); m.box(0, -0.25, 0.9, l, 0.25, 1.4, mat);
        m.level(() => m.texels(4, () => m.poly([[0, 0, 1.4], [l, 0, 1.4], [l, 0, h - 0.5], [0, 0, h - 0.5]], [0, 1, 0], bars(colour, pitch, 0.5))), () => { const n = Math.max(2, Math.round(l / pitch)); for (let i = 0; i < n; i++) { const x = ((i + 0.5) * l) / n; m.box(x - 0.2, -0.2, 1.3, x + 0.2, 0.2, h - 0.4, mat); } });
    }));
}
// Fence of pointed pickets, 1 m high, along points [x, y]; from afar the pickets are cut out of one board.
const pickets = (c) => H.once(`pickets ${c}`, () => M.make((o, s, t, w, h) => { const u = Math.abs(M.mod(s, 1.7) - 0.85); if (u < 0.46 && t < h - u * 1.1) M.set(o, c); else o.index = 0; }, { cut: true, edge: 0, kind: 'wood' }));
export function picketFence(m, points, { h = 8, mat = MAT.trim, colour = 'white:6' } = {}) {
    points.slice(1).forEach((b, i) => { const a = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), last = i === points.length - 2; H.stand(m, a[0], a[1], 0, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        m.level(() => m.texels(4, () => m.poly([[0, 0.1, 0.8], [l, 0.1, 0.8], [l, 0.1, h], [0, 0.1, h]], [0, 1, 0], pickets(colour))), () => { const n = Math.round(l / 1.7); for (let j = 0; j < n; j++) { const x = ((j + 0.5) * l) / n; m.extrude('y', [[x - 0.45, 0.8], [x + 0.45, 0.8], [x + 0.45, h - 0.5], [x, h], [x - 0.45, h - 0.5]], 0, 0.24, mat); } });
        m.detail(() => { for (const q of [2, h - 1.8]) m.box(0, -0.32, q - 0.35, l, 0.02, q + 0.35, mat); });
        const n = Math.max(1, Math.round(l / 16));
        for (let j = 0; j <= n - (last ? 0 : 1); j++) { const x = (l * j) / n; m.detail(() => { m.box(x - 0.55, -0.75, -0.3, x + 0.55, 0.35, h - 0.1, mat); m.box(x - 0.75, -0.95, h - 0.2, x + 0.75, 0.55, h + 0.3, mat); }); }
    }); });
    return m;
}
// Clipped hedge from [x, y] to [x, y] with small leaves, its outer layer ragged.
export function hedge(m, a, b, { w = 4.4, h = 9, leaf = 'leaf:3.1', tips = 'leaf:5' } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), seed = Math.round(a[0] + b[1]), leaves = (gaps) => foliage(leaf, { tips, share: 0.2, size: 1.1, body: [h * 0.5, h * 0.5], relief: 1.3, gaps, seed: seed + gaps * 6 });
    return H.stand(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        m.sway(0.05).chamfer(-l / 2, -w / 2, -0.4, l / 2, w / 2, h, 0.9, leaves(0), { low: false });
        m.detail(() => m.oneSided(() => m.chamfer(-l / 2 - 0.5, -w / 2 - 0.5, -0.4, l / 2 + 0.5, w / 2 + 0.5, h + 0.5, 1.2, leaves(0.5), { low: false }))).sway(0);
    });
}
// Turned post of a porch from z0 to z1.
export function turnedPost(m, x, y, z0, z1, mat = MAT.trim) {
    m.core(() => m.box(x - 0.6, y - 0.6, z0, x + 0.6, y + 0.6, z1, mat));
    m.detail(() => {
        m.box(x - 0.75, y - 0.75, z0, x + 0.75, y + 0.75, z0 + 8.6, mat); m.box(x - 0.75, y - 0.75, z1 - 3.6, x + 0.75, y + 0.75, z1, mat);
        m.level(() => m.cyl(x, y, z0 + 8.6, z1 - 3.6, 0.55, 0.55, mat, { n: 6 }), () => m.lathe(x, y, [[0.72, z0 + 8.6], [0.72, z0 + 9], [0.45, z0 + 9.4], [0.62, z0 + 10.4], [0.48, z1 - 4.6], [0.7, z1 - 4], [0.7, z1 - 3.6]], mat, { n: 10, smooth: true }));
    });
}
// Porch in the frame of a wall whose z = 0 is the ground: boards from x0 to x1 at height z on brick piers with a lattice between them, posts with brackets
// under a beam `high` above the boards, a railing. steps = [from, to]: left free for the landing of doorIn(), rails = false: open.
export function porch(m, x0, x1, deep, z, { high = 18.6, posts, steps: [s0, s1], mat = MAT.trim, boards = DECK, pier = H.brick('brick:3.6'), rails = true, colour } = {}) {
    const front = deep - 0.8, top = z + high;
    for (const [a, b] of [[x0, s0 - 0.25], [s1 + 0.25, x1]]) {
        m.box(a, -0.1, z - 0.8, b, deep, z, boards, { front: mat, side: mat, back: null });
        m.detail(() => m.texels(4, () => m.poly([[a, front, 0], [b, front, 0], [b, front, z - 0.7], [a, front, z - 0.7]], [0, 1, 0], lattice())));
    }
    m.detail(() => m.texels(4, () => { for (const x of [x0 + 0.3, x1 - 0.3]) m.poly([[x, 0, 0], [x, front, 0], [x, front, z - 0.7], [x, 0, z - 0.7]], [x > (x0 + x1) / 2 ? 1 : -1, 0, 0], lattice()); }));
    for (const x of posts) { m.box(x - 1.2, front - 1.4, -1.6, x + 1.2, front + 0.5, z - 0.7, pier); turnedPost(m, x, front - 0.6, z, top - 1.8, mat); }
    m.box(x0 - 0.3, front - 1.4, top - 1.9, x1 + 0.3, front + 0.2, top, mat);
    m.detail(() => { for (const x of posts) for (const s of [-1, 1]) if (x + s * 3 > x0 && x + s * 3 < x1) bracket(m, x + s * 0.7, front - 0.8, top - 1.9, s, 3.2, mat); });
    if (!rails) return m;
    const ends = [x0 + 0.7, ...posts.slice(1, -1), x1 - 0.7];
    for (let i = 0; i + 1 < posts.length; i++) if (posts[i + 1] <= s0 + 2 || posts[i] >= s1 - 2) balustrade(m, [posts[i] + 0.7, front - 0.6], [posts[i + 1] - 0.7, front - 0.6], z, { mat, colour });
    for (const x of [ends[0], ends.at(-1)]) balustrade(m, [x, 0.1], [x, front - 1.3], z, { mat, colour });
    return m;
}
// Curved wooden bracket below a beam, s = the way it reaches.
function bracket(m, x, y, z, s, r, mat) {
    const n = 4, arc = Array.from({ length: n + 1 }, (_, i) => { const a = (TAU / 4) * (i / n); return [x + s * (r - r * Math.sin(a)), z - r + r * Math.cos(a)]; });
    m.extrude('y', [[x - s * 0.1, z + 0.1], [x + s * r, z + 0.1], ...arc.map(([p, q]) => [p, q - 0.5]).slice(0, -1), [x - s * 0.1, z - r - 0.4]], y, y + 0.4, mat);
}

// ---------------------------------------------------------------- garden
// Tree of the kind that grows on the maps: broad cherry birch poplar fir ..., its foot at (x, y, z).
export const tree = (m, x, y, name = 'broad', o = {}, z = 0) => m.at(x, y, z, () => trees[name](m, o));
// Rounded shrub of radius r with leaves of its own size; flowers = colour of its blossoms.
export function shrub(m, x, y, r = 3.6, { h = r * 1.5, leaf = 'leaf:3.4', tips = 'leaf:5.4', flowers, share = flowers ? 0.34 : 0.16, z = 0 } = {}) {
    const seed = Math.round(x * 7 + y * 3), mat = (gaps) => foliage(leaf, { tips: flowers ?? tips, share, size: 1.1, body: [z + h * 0.5, h * 0.5], gaps, seed });
    const lumps = [[0, 0, 0.42, 0.8], ...[0, 1, 2].map((i) => { const a = i * 2.1 + seed; return [Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0.34 + 0.1 * H.hash(i, 4, seed), 0.6]; })];
    return m.at(x, y, z, () => windy(m, { z0: 0, z1: h, reach: r, amount: 0.16 }, () => m.lump([0, 0, h * 0.45], [r, r, h * 0.6], () => lumps.forEach(([px, py, up, k], i) => {
        const at = [px, py, h * up], size = [r * k, r * k, h * k * 0.62], o = { n: i ? 5 : 6, rows: 2, seed: seed + i, low: -0.85 };
        const draw = () => { puff(m, at, size, mat(0), o); m.detail(() => m.oneSided(() => puff(m, at, size, mat(0.5), { ...o, grow: 0.55, rough: 0.4 }))); };
        if (i) m.detail(draw); else draw();
    }))));
}
// Rocking chair, looking to +y.
export const rocker = (m, x, y, z, turn = 0, { mat = MAT.trim, cushion = H.cloth('red:4') } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    for (const s of [-1.5, 1.5]) {
        m.level(() => m.pipe([[s, -3.4, 0.7], [s, -0.2, 0.2], [s, 3, 0.7]], 0.2, mat, { n: 3 }), () => m.pipe([[s, -3.4, 0.8], [s, -1.4, 0.2], [s, 1.2, 0.2], [s, 3, 0.7]], 0.2, mat, { n: 5 }));
        m.rod([s, 1.6, 0.3], [s, 1.5, 5.4], 0.2, mat, { n: 3 }); m.rod([s, -1.6, 0.3], [s, -2.7, 9], 0.2, mat, { n: 3 }); m.box(s - 0.35, -2.2, 5.3, s + 0.35, 2, 5.6, mat);
    }
    m.box(-1.6, -1.8, 3, 1.6, 1.8, 3.3, mat); m.box(-1.4, -1.6, 3.3, 1.4, 1.6, 3.9, cushion, { bevel: 0.25 }); m.beam([0, -2.5, 8.2], [0, -2.6, 9.3], 3.2, 0.3, mat);
    m.fine(() => { for (const q of [-1, -0.35, 0.35, 1]) m.rod([q, -1.8, 3.4], [q, -2.5, 8.4], 0.12, mat, { n: 4 }); });
}));
// Small round table, `laid` with a jug and two glasses.
export const sideTable = (m, x, y, z, { r = 1.9, h = 4.4, mat = MAT.trim, laid = true } = {}) => m.detail(() => {
    m.round(r, (n) => m.cyl(x, y, z + h - 0.3, z + h, r, r, mat, { n })); m.cyl(x, y, z, z + h - 0.3, 0.3, 0.3, mat, { n: 6 }); m.cyl(x, y, z, z + 0.25, 1.1, 0.9, mat, { n: 8 });
    if (laid) { m.cyl(x - 0.4, y, z + h, z + h + 1.5, 0.45, 0.4, M.flat('gold:6', { surface: 'glass' }), { n: 7 }); m.fine(() => { for (const [a, b] of [[0.7, 0.6], [0.6, -0.8]]) m.cyl(x + a, y + b, z + h, z + h + 0.8, 0.22, 0.26, M.flat('glass:6', { surface: 'glass' }), { n: 6 }); }); }
});
// Pot with a plant that hangs from (x, y, z).
export const hangingPot = (m, x, y, z, colour = 'blossom:4.6', drop = 2.4) => m.detail(() => { const d = H.dice(m, `pot ${x} ${y}`); for (const a of [0, 2.1, 4.2]) m.rod([x + 0.9 * Math.cos(a), y + 0.9 * Math.sin(a), z - drop], [x, y, z], 0.06, MAT.black, { n: 3 }); m.cyl(x, y, z - drop - 1.4, z - drop, 0.6, 1, MAT.oak, { n: 8 }); for (let i = 0; i < 3; i++) H.blossoms(m, x + 0.55 * Math.cos(i * 2.1), y + 0.55 * Math.sin(i * 2.1), z - drop - 0.9, 1.1, 2, colour, d); });
export const flowerPot = (m, x, y, z, { r = 1.3, colour = 'red:4.8', mat = MAT.potClay } = {}) => m.detail(() => { const d = H.dice(m, `flowers ${x} ${y}`); m.round(r, (n) => m.lathe(x, y, [[r * 0.7, z], [r * 0.95, z + r * 1.4], [r * 1.1, z + r * 1.4], [r * 1.1, z + r * 1.8]], mat, { n: Math.min(n, 10), top: MAT.earth })); for (let i = 0; i < 3; i++) H.blossoms(m, x + r * 0.45 * Math.cos(i * 2.1), y + r * 0.45 * Math.sin(i * 2.1), z + r * 1.7, r * 0.8, r * 1.9, colour, d); });
// Dog that lies and looks up, its head at +x, 7 long.
export const dog = (m, x, y, z = 0, { turn = 0, c = 'sand:4.8', ears = 'wood:3' } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    const fur = (q) => H.once(`dog ${q}`, () => M.paint(q, { kind: 'none', surface: 'fur', grain: 0.14, edge: 0 })), coat = fur(c), dark = fur(ears), blob = (at, size) => { m.push().move(...at).scale(...size); m.level(() => m.ball(0, 0, 0, 1, coat, { n: 7, rows: 4 }), () => m.ball(0, 0, 0, 1, coat, { n: 12, rows: 7 })); m.pop(); };
    blob([0, 0, 1.15], [2.7, 1.25, 1.15]); blob([-1.7, 0.7, 1], [1.2, 0.9, 1.05]); blob([3, 0, 3.5], [0.95, 0.75, 0.75]);
    m.rod([1.6, 0, 1.4], [2.9, 0, 3.3], 0.85, coat, { n: 6, r1: 0.6 }); m.rod([3.5, 0, 3.4], [4.7, 0, 3.1], 0.42, coat, { n: 6, r1: 0.3 }); m.box(4.5, -0.2, 3, 4.85, 0.2, 3.35, MAT.black);
    for (const s of [-1, 1]) { m.rod([1.6, s * 0.75, 0.35], [4, s * 0.75 + 0.1, 0.3], 0.32, coat, { n: 5 }); m.beam([2.8, s * 0.6, 4.1], [2.7, s * 0.95, 2.9], 0.8, 0.2, dark); }
    m.rod([-2.2, 1.5, 0.3], [-0.6, 1.9, 0.3], 0.3, coat, { n: 5 }); m.pipe([[-2.5, 0, 0.9], [-3.4, -0.5, 0.4], [-3.5, -1.6, 0.25]], 0.22, coat, { n: 5, r1: 0.1 });
}));
// Boards with a ring for basketball in the frame of a wall, z = height of the ring.
const TARGET = M.make((o, s, t, w, h) => { M.set(o, 'white:6'); const u = Math.abs(s - w / 2), rim = Math.min(s, t, w - s, h - t) < 0.4, inner = u < 2.6 && t > 1.6 && t < 5.8 && !(u < 2.2 && t > 2 && t < 5.4); if (rim || inner) M.set(o, 'red:4.2'); }, { kind: 'wood', surface: 'none', edge: 0.5 });
export const hoop = (m, x, z) => m.detail(() => {
    const net = H.once('net', () => M.make((o, s, t) => { if (M.mod(s + t, 0.8) < o.px || M.mod(s - t, 0.8) < o.px) M.set(o, 'white:5.6'); else o.index = 0; }, { cut: true, edge: 0, kind: 'none' })), ring = H.plate('orange:4.4');
    for (const s of [-3, 3]) m.box(x + s - 0.25, -0.1, z + 0.4, x + s + 0.25, 1.4, z + 5.6, MAT.steelDark);
    m.texels(4, () => m.box(x - 7.2, 1.4, z - 1.2, x + 7.2, 1.75, z + 7.2, MAT.trim, { front: TARGET }));
    m.box(x - 0.6, 1.7, z - 0.2, x + 0.6, 2.4, z + 0.2, ring); m.level(() => m.torus(x, 4.1, z, 1.8, 0.16, ring, { n: 9, k: 3 }), () => m.torus(x, 4.1, z, 1.8, 0.14, ring, { n: 14, k: 4 }));
    m.texels(5, () => m.lathe(x, 4.1, [[1.1, z - 3], [1.75, z]], net, { n: 8, open: true, bottom: null }));
});
// Old tyre on a rope from a bough at height `top`, as a part of its own that swings. The source adds the animation with SWINGING.
export function tyreSwing(m, x, y, top, { low = 3.4, r = 2.5, part = 'swing' } = {}) {
    const now = m.now;
    m.part(part, { parent: m.parts[now].name, pivot: [x, y, top], casts: false });
    m.detail(() => { m.rod([x, y, low + 2 * r - 0.4], [x, y, top], 0.16, H.cloth('sand:4.6'), { n: 4 }); m.push().move(x, y, low + r).rotY(TAU / 4); m.level(() => m.torus(0, 0, 0, r - 0.7, 0.7, MAT.rubber, { n: 10, k: 4 }), () => m.torus(0, 0, 0, r - 0.7, 0.7, MAT.rubber, { n: 20, k: 8 })); m.pop(); });
    m.now = now;
}
export const swinging = (part = 'swing', axis = [0, 1, 0]) => ({ kind: 'swing', part, axis, angle: 0.14, seconds: 3.4 });
// Tricycle of a small child, 5 long.
export const tricycle = (m, x, y, turn = 0, c = 'red:4.4') => H.stand(m, x, y, 0, turn, () => m.detail(() => {
    const mat = H.plate(c), wheel = (a, b, r) => { m.push().move(a, b, r).rotX(TAU / 4); m.level(() => m.cyl(0, 0, -0.18, 0.18, r, r, MAT.rubber, { n: 9 }), () => { m.torus(0, 0, 0, r - 0.16, 0.18, MAT.rubber, { n: 12, k: 5 }); m.cyl(0, 0, -0.08, 0.08, r - 0.2, r - 0.2, mat, { n: 10 }); }); m.pop(); };
    wheel(1.9, 0, 1.2); for (const s of [-1, 1]) wheel(-1.6, s * 1.2, 0.8);
    m.rod([-1.6, -1.2, 0.8], [-1.6, 1.2, 0.8], 0.12, mat, { n: 4 }); m.pipe([[-1.6, 0, 0.8], [-0.6, 0, 2.2], [1.3, 0, 2.6]], 0.2, mat, { n: 5 }); m.rod([1.9, 0, 1.2], [1.2, 0, 4], 0.16, mat, { n: 4 }); m.rod([1.2, -1.2, 4], [1.2, 1.2, 4], 0.14, MAT.chrome, { n: 4 }); m.box(-1.1, -0.6, 2.2, 0.1, 0.6, 2.6, MAT.black, { bevel: 0.15 });
}));
export const toyBall = (m, x, y, { r = 0.95, z = 0, a = 'red:4.6', b = 'white:6' } = {}) => m.detail(() => { const mat = H.once(`toy ball ${a} ${b}`, () => M.swirl(M.flat(a, { surface: 'rubber' }), M.flat(b, { surface: 'rubber' }), 3, 0)); m.level(() => m.ball(x, y, z + r, r, mat, { n: 7, rows: 4 }), () => m.ball(x, y, z + r, r, mat, { n: 10, rows: 7 })); });
// Shelf with paint pots, tools on a board and a bench below, in the frame of an inner wall (as put()): what a garage or a shed is full of.
export const workBench = (m, x, y, z, turn = 0, { w = 18 } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    const d = H.dice(m, `bench ${x} ${y}`), steel = MAT.zinc;
    m.box(-w / 2, 0.1, 6.6, w / 2, 5, 7.1, MAT.oak); for (const q of [-w / 2 + 0.6, w / 2 - 1]) m.box(q, 0.4, 0, q + 0.5, 4.6, 6.6, MAT.oak); m.box(-w / 2, 0.1, 1.6, w / 2, 4, 2, MAT.oak);
    m.box(-w / 2, 0, 8.4, w / 2, 0.3, 14.4, H.planks('timber:4.2')); m.box(-w / 2, 0.1, 15.6, w / 2, 2.6, 16, MAT.oak);
    m.fine(() => { for (let q = -w / 2 + 1; q < w / 2 - 0.8; q += 1.9) m.cyl(q, 1.4, 16, 16 + d(1.2, 1.9), 0.75, 0.75, H.plate(d.pick(['white:5', 'red:4.2', 'teal:4', 'gold:4.6', 'steel:4.6'])), { n: 8 }); });
    m.fine(() => { for (const [q, l, h] of [[-6, 0.5, 4], [-4.6, 0.9, 3.2], [-2.8, 0.3, 4.6], [-0.6, 1.6, 2.4], [2, 0.4, 3.8], [3.8, 0.8, 3], [6, 0.5, 4.4]]) if (Math.abs(q) < w / 2 - 1) { m.box(q - 0.12, 0.3, 14 - h, q + 0.12, 0.6, 14, MAT.oak); m.box(q - l, 0.3, 13.2, q + l, 0.65, 14, steel); } m.box(w / 2 - 4, 1, 7.1, w / 2 - 2, 4, 9, H.plate('teal:3.4')); m.box(-3, 2.4, 7.1, -0.4, 3.4, 7.7, H.plate('red:4')); });
    for (const [q, h, c] of [[-w / 2 + 2.6, 3, 'orange:4'], [0.4, 3.6, 'olive:4'], [w / 2 - 3.4, 2.8, 'steel:4.4']]) m.box(q - 1.6, 0.8, 2, q + 1.6, 3.6, 2 + h, H.plate(c));
}));
// Broken boards that lie around (x, y) on the ground z after a hit, up to r away.
export const splinters = (m, x, y, { z = 0, r = 7, n = 9, mats = [MAT.board, MAT.trim, MAT.oak] } = {}) => m.detail(() => {
    const d = H.dice(m, `splinters ${x} ${y}`);
    for (let i = 0; i < n; i++) { const a = d(0, TAU), q = r * Math.sqrt(d(0.05, 1)), l = d(2, 5), w = d(0.4, 0.8), up = i % 3 ? 0 : d(0.4, 1); m.push().move(x + q * Math.cos(a), y + q * Math.sin(a), z - 0.05).rotZ(d(0, TAU)).rotY(-Math.asin(up / l)); m.box(0, -w / 2, 0, l, w / 2, 0.3, d.pick(mats)); m.pop(); }
});
// Room that lies open behind a gate without its leaf: floor, three walls and ceiling as one sees them from afar; from near the real walls take their place.
export const den = (m, [x0, y0, x1, y1], z, top, open, { wall = H.planks('timber:3.6'), floor = MAT.slab } = {}) => H.plain(m, () => m.texels(1.5, () => {
    const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], names = ['-y', '+x', '+y', '-x'], inward = [[0, 1, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0]];
    m.poly(c.map(([x, y]) => [x, y, z]), [0, 0, 1], floor); m.poly(c.map(([x, y]) => [x, y, top]), [0, 0, -1], wall);
    names.forEach((name, i) => { if (name !== open) { const a = c[i], b = c[(i + 1) % 4]; m.poly([[...a, z], [...b, z], [...b, top], [...a, top]], inward[i], wall); } });
}));
