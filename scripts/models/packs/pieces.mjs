// What is left when something breaks: rubble, bits of machines, household goods, flotsam, the things of soldiers.
// All of them fly, tumble and lie on any side, so they are drawn around their middle and closed all around. Only those that
// stand on the ground (UPRIGHT) begin at z = 0. Sizes are the real ones: 8 units = 1 m.
import { G } from '../lib/gear.mjs';
import { cutRect } from '../lib/Model.mjs';
import { K, M, S } from '../lib/kit.mjs';
import { moveMat, mulMat, pointBy, rotX, rotY, rotZ } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';

/** One pack for all of it, see build.mjs. */
export const together = true;

const TAU = Math.PI * 2, RIGHT = Math.PI / 2, { abs, cos, floor, hypot, max, min, sin } = Math;
const RING = { open: true, bottom: null };
const small = (m, fn) => m.detail(() => m.oneSided(fn));
const loose = (draw) => ({ kind: 'projectile', build(m) { m.part('body'); draw(m); } });

// ---------------------------------------------------------------- surfaces
const speckled = (ramp, low, high, size, props) => M.make((o, s, t, w, h, X, Y, Z) => {
    const n = noise3(X / size, Y / size, Z / size), q = hash(floor(X * 2.2), floor(Y * 2.2), floor(Z * 2.2));
    M.set(o, `${ramp}:${low + (high - low) * n}`, q > 0.86 ? 1.16 : q < 0.14 ? 0.84 : 1);
    if (q > 0.8) M.wear(o, 0.7);
}, { place: true, edge: 0.7, ...props });
// Outside of a wall and what is inside of it
const CAST = M.concrete('stone:4.8', { px: 99, py: 99, ties: false }), CORE = speckled('stone', 2.9, 4.6, 0.9, { kind: 'masonry' });
const PLASTER = M.plaster('cream:4.8'), BRICK = speckled('brick', 3.2, 4.6, 1.1, { kind: 'masonry' }), MORTAR = speckled('stone', 4, 5.4, 0.7, { kind: 'masonry' });
const REBAR = M.paint('wood:2.8', { kind: 'metal', grain: 0.4 }), IRON = M.steel('brick:2.9', { kind: 'metal', px: 9, py: 9, rivets: false }), BARE = M.paint('steel:4.6', { grain: 0.3 });
const TORN = M.make((o, s, t, w, h, X, Y, Z) => { M.set(o, 'gun:3.4', 0.84 + hash(floor(X * 2), floor(Y * 2), floor(Z * 2)) * 0.5); M.wear(o, 1); }, { edge: 0.4, kind: 'metal', place: true });
const grown = (c, long = 0) => M.make((o, s, t, w, h, X, Y, Z) => { const q = long ? Y : w > h ? t : s, p = long ? X : w > h ? s : t; M.set(o, c, 0.86 + noise3(q * 2.4, p * 0.22, long) * 0.34); if (hash(floor(q * 3), floor(p / 2.4), 7) > 0.9) { M.mul(o, 0.8); M.wear(o, 0.5); } }, { kind: 'wood', edge: 0.8 });
const BOARD = grown('timber:4'), OLD = grown('wood:4.6'), POLE = grown('wood:3.6'), SPLIT = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'timber:5.4', 0.82 + hash(floor(Y * 3), floor(Z * 3), floor(X)) * 0.36), { kind: 'wood', edge: 0.4, place: true });
const CHAR = M.make((o, s, t, w, h, X, Y, Z) => { const q = hash(floor(X * 1.6), floor(Y * 1.6), floor(Z * 1.6)); M.set(o, q > 0.8 ? 'soot:5' : 'soot:2', 0.8 + q * 0.4); }, { edge: 0.5, kind: 'wood', place: true });
const RUST = S.rust, GREEN = M.paint('olive:3.8', { kind: 'metal', grain: 0.2 }), KHAKI = M.cloth('olive:4', { fold: 0.14, pitch: 2.4 }), LEATHER = M.paint('wood:2.2', { kind: 'none', grain: 0.3 }), BONE = M.paint('cream:5.6', { kind: 'none', grain: 0.16 });
const EARTH = speckled('wood', 1.7, 3.4, 0.8, { kind: 'none' }), RED = M.steel('red:3.8', { px: 99, py: 99, rivets: false }), BLUE = M.steel('glass:3.2', { px: 99, py: 99, rivets: false, gloss: 0.2 });
const PANE = M.make((o, s, t) => { M.set(o, 'glass:4.6', M.mod(s + t, 3.2) < 0.5 ? 1.4 : 1); }, { edge: 0.9, gloss: 0.9 });

// ---------------------------------------------------------------- shapes
// Slides an outline [[y, z], ...] along a way: at(t) = [x, y, z, up, aside, roll]. torn = how far its ends are frayed.
function sweep(m, outline, steps, at, mat, { torn = 0, seed = 1, ...opt } = {}) {
    const rings = Array.from({ length: steps + 1 }, (_, i) => {
        const [x, y = 0, z = 0, up = 0, aside = 0, roll = 0] = at(i / steps), end = i === 0 ? -1 : i === steps ? 1 : 0;
        const frame = mulMat(mulMat(mulMat(moveMat(x, y, z), rotZ(aside)), rotY(-up)), rotX(roll));
        return outline.map(([a, b], k) => pointBy(frame, [end * torn * (hash(k, i, seed) - 0.35), a, b]));
    });
    return m.loft(rings, mat, { crease: 1, ...opt });
}
const profileI = (w, h, t) => [[-w, -h], [w, -h], [w, -h + t], [t / 2, -h + t], [t / 2, h - t], [w, h - t], [w, h], [-w, h], [-w, h - t], [-t / 2, h - t], [-t / 2, -h + t], [-w, -h + t]];
const profileL = (a, t) => [[0, 0], [a, 0], [a, t], [t, t], [t, a], [0, a]];
const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
// Broken lump with corners. flat = its upper side is a piece of the old wall, painted with `skin`.
function lump(m, [rx, ry, rz], seed, mat, { n = 7, rows = 4, flat = false, skin = CAST, rough = 0.34 } = {}) {
    const rings = Array.from({ length: rows + 1 }, (_, r) => {
        const v = r / rows, wide = flat ? 0.62 + 0.38 * Math.min(1, v * 1.7) : Math.max(0.34, sin(Math.PI * (0.12 + v * 0.76)));
        return Array.from({ length: n }, (_, k) => {
            const a = ((k + hash(k, 9, seed) * 0.6) * TAU) / n, q = wide * (1 - rough * hash(k, r, seed)), edge = r === rows || r === 0;
            return [cos(a) * rx * q, sin(a) * ry * q, -rz + 2 * rz * v + (edge && !(flat && r) ? (hash(k, r + 5, seed) - 0.5) * rz * 0.5 : 0)];
        });
    });
    return m.loft(rings, mat, { crease: 1, end: flat ? skin : mat, start: mat });
}
// Plate with a broken outline: skin on both sides, `core` on the edge that is rough by itself.
function shard(m, outline, t, seed, skin, core, { back = skin, by = 0.7, bend = 0 } = {}) {
    const edge = outline.flatMap(([x, y], i) => {
        const [a, b] = outline[(i + 1) % outline.length], l = hypot(a - x, b - y);
        return [[x, y], ...[0.28, 0.55, 0.8].map((q, k) => { const d = (hash(i, k, seed) - 0.6) * by; return [x + (a - x) * q + ((b - y) / l) * d, y + (b - y) * q - ((a - x) / l) * d]; })];
    });
    const z = (x) => x * x * bend, n = edge.length, ring = (s, k, q) => edge.map(([x, y], i) => [x * (1 - k * hash(i, q, seed)), y * (1 - k * hash(i, q, seed)), z(x) + s * t / 2]);
    const low = ring(-1, 0.1, 3), mid = edge.map(([x, y]) => [x, y, z(x)]), top = ring(1, 0.06, 4);
    m.skin([low, mid, top], core, { crease: 1 });
    if (!bend) return m.poly(top, [0, 0, 1], skin).poly(low, [0, 0, -1], back);
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        m.poly([[0, 0, t / 2], top[i], top[j]], undefined, skin).poly([[0, 0, -t / 2], low[j], low[i]], undefined, back);
    }
    return m;
}
// Torn piece of cloth in folds, both sides of it.
function rag(m, w, h, seed, mat) {
    const cols = 7, rows = 6, at = (i, j, up) => { const x = (i / cols - 0.5) * 2, y = (j / rows - 0.5) * 2, edge = abs(x) > 0.9 || abs(y) > 0.9 ? (hash(i, j, seed) - 0.6) * 0.5 : 0; return [w * (x + (abs(x) > 0.9 ? edge : 0)), h * (y + (abs(y) > 0.9 ? edge : 0)), sin(x * 2.6 + y * 1.4 + seed) * 0.42 + sin(y * 4.4 - x) * 0.2 + up]; };
    for (const up of [0.05, -0.05]) m.skin(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => at(i, j, up))), mat, { closed: false, crease: 60, flip: up < 0 });
}
const rebar = (m, points, r = 0.13) => m.pipe(points, r, REBAR, { n: 4 });
const turned = (m, profile, mat, opt = {}) => m.push().rotY(RIGHT).lathe(0, 0, profile.map(([x, r]) => [r, x]), mat, { n: 10, ...opt }).pop();

// ---------------------------------------------------------------- steel
const steel = {
    PC_GIRDER: loose((m) => {
        sweep(m, profileI(0.85, 1.25, 0.26), 3, (t) => [-13 + 26 * t, 0, sin(t * 3) * 0.25], IRON, { torn: 1.3, seed: 3, start: TORN, end: TORN });
        m.box(9.4, -0.42, -0.9, 12.2, -0.13, 0.9, RUST).box(9.4, 0.13, -0.9, 12.2, 0.42, 0.9, RUST);
        small(m, () => { for (const s of [1, -1]) for (const x of [9.9, 11.7]) for (const z of [-0.5, 0.5]) m.push().move(x, s * 0.42, z).rotX(-s * RIGHT).cyl(0, 0, 0, 0.2, 0.2, 0.16, BARE, { n: 6 }).pop(); for (const x of [-6, 1.5]) G.weld(m, [x, 0.13, -0.95], [x, 0.13, 0.95], 0.14); });
        m.box(-6.2, 0.1, -0.98, -5.9, 0.84, 0.98, IRON).box(-6.2, -0.84, -0.98, -5.9, -0.1, 0.98, IRON);
    }),
    PC_GIRDER_BENT: loose((m) => {
        const at = (t) => { const a = max(0, t - 0.42) * 1.5; return [-12 + 22 * t - a * a * 5, a * a * 2.4, a * a * 9 - 2, a * 0.9, a * 0.35, t * 0.5]; };
        sweep(m, profileI(0.85, 1.2, 0.26), 9, at, IRON, { torn: 1.8, seed: 8, start: TORN, end: TORN });
        small(m, () => { for (const x of [-9, -8]) for (const z of [-0.45, 0.45]) m.push().move(x, -0.1, z - 2).rotX(RIGHT).cyl(0, 0, 0, 0.24, 0.2, 0.16, BARE, { n: 6 }).pop(); });
    }),
    PC_ANGLE: loose((m) => {
        sweep(m, profileL(1.15, 0.2).map(([a, b]) => [a - 0.4, b - 0.4]), 7, (t) => { const a = max(0, 0.36 - t) * 2; return [-9 + 18 * t, a * a * 3, a * a * 5, -a * 1.4, -a * 0.6, t * 0.3]; }, RUST, { torn: 0.8, seed: 2, start: TORN, end: TORN });
        small(m, () => { for (const x of [3, 5, 7]) m.push().move(x, 0.35, -0.21).cyl(0, 0, 0, 0.18, 0.17, 0.14, BARE, { n: 5 }).pop(); });
    }),
    PC_TRUSS: loose((m) => {
        const chord = (z, s, bend) => sweep(m, profileL(0.8, 0.18).map(([a, b]) => [a - 0.3, s * (b - 0.3)]), 5, (t) => { const a = max(0, t - 0.6) * 2.4; return [-10 + 20 * t, bend * a * a * 1.6, z + a * a * bend, a * bend * 0.5, a * 0.3 * bend]; }, IRON, { torn: 1, seed: 4 + z, start: TORN, end: TORN });
        chord(2.1, -1, 1); chord(-2.1, 1, -0.5);
        for (let i = 0; i < 5; i++) { const x = -9 + i * 2.8, up = i & 1 ? 1 : -1; m.beam([x, 0, -2 * up], [x + 2.8, 0, 2 * up], 0.32, 0.2, RUST); }
        m.beam([-8.8, 0.1, -2], [-8.8, 0.1, 2], 0.34, 0.2, RUST);
    }),
    PC_PIPE: loose((m) => {
        turned(m, [[-7, 0.44], [-7, 0.56], [6.4, 0.56], [6.4, 0.5]], S.pipe, { n: 9, open: true, bottom: S.dark });
        m.push().rotY(RIGHT).lathe(0, 0, [[0.56, 5.6], [1.15, 5.6], [1.15, 6], [0.56, 6]], RUST, { n: 9, ...RING }).pop();
        m.push().move(6.4, 0, 0).rotY(RIGHT).cyl(0, 0, -0.02, 0, 0.5, 0.5, S.dark, { n: 9, bottom: null }).pop();
        small(m, () => { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.push().move(6, cos(a) * 0.86, sin(a) * 0.86).rotY(RIGHT).cyl(0, 0, 0, 0.2, 0.13, 0.13, BARE, { n: 5 }).pop(); } m.push().rotY(RIGHT).lathe(0, 0, [[0.6, -3], [0.7, -3], [0.7, -2.6], [0.6, -2.6]], S.steelDark, { n: 9, ...RING }).pop(); });
    }),
    PC_PIPE_BENT: loose((m) => {
        m.pipe([[-5.6, 0, -1.4], [-0.6, 0, -1.4], [1, 0, -0.9], [1.7, 0, 0.8], [2, 0.4, 4.4]], 0.5, S.pipe, { n: 8 });
        small(m, () => { m.rod([-2.4, 0, -1.4], [-2.4, 0, 0.5], 0.2, BARE, { n: 6 }); m.torus(-2.4, 0, 0.5, 0.95, 0.16, S.red, { n: 9, k: 4 }); m.beam([-3.3, 0, 0.5], [-1.5, 0, 0.5], 0.2, 0.14, S.red); m.beam([-2.4, -0.9, 0.5], [-2.4, 0.9, 0.5], 0.2, 0.14, S.red); });
        m.push().move(-2.4, 0, -1.4).rotY(RIGHT).cyl(0, 0, -0.6, 0.6, 0.72, 0.72, RUST, { n: 8 }).pop();
    }),
    PC_SHEET: loose((m) => shard(m, [[-5, -2.8], [1, -3.4], [5.4, -2], [4.4, 2.6], [-0.6, 3.2], [-4.6, 2]], 0.18, 5, M.steel('steel:4.2', { px: 3.6, py: 3, rivets: false }), TORN, { back: IRON, bend: 0.05, by: 1.4 })),
    PC_SHEET_RIBBED: loose((m) => {
        const cols = 13, z = (i, x) => (i % 2 ? 0.3 : -0.3) + 0.028 * x * x + sin(x * 0.7) * 0.2, row = (x, up) => Array.from({ length: cols }, (_, i) => [x + (abs(x) > 6 ? (hash(i, x, 3) - 0.4) * 1.3 : 0), -3.6 + i * 0.6 + sin(x * 0.4) * 0.5, z(i, x) + up]);
        const xs = [-7.2, -3, 0.6, 3.6, 7.4], ribs = (up, flip, mat) => m.skin(xs.map((x) => row(x, up)), mat, { closed: false, crease: 30, flip });
        ribs(0.07, false, M.paint('steel:4.8', { grain: 0.3 })); ribs(-0.07, true, RUST);
    }),
    PC_GEAR: loose((m) => {
        const teeth = 12, outline = Array.from({ length: teeth * 4 }, (_, i) => { const a = (i * TAU) / (teeth * 4), r = i % 4 < 2 ? 2.5 : 2; return [cos(a) * r, sin(a) * r]; });
        m.prism(outline, -0.4, 0.4, S.gun, { top: S.steelDark, bottom: S.steelDark });
        m.lathe(0, 0, [[0.9, -0.75], [0.9, 0.75]], BARE, { n: 9, top: S.dark, bottom: S.dark });
        small(m, () => { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; for (const s of [1, -1]) m.push().move(cos(a) * 1.4, sin(a) * 1.4, s * 0.41).rotX(s < 0 ? Math.PI : 0).cyl(0, 0, 0, 0.1, 0.26, 0.26, S.dark, { n: 6 }).pop(); } });
    }),
    PC_SPRING: loose((m) => {
        m.pipe(Array.from({ length: 37 }, (_, i) => { const a = (i * TAU) / 8; return [-2.2 + i * 0.122, cos(a) * 0.72, sin(a) * 0.72]; }), 0.14, RUST, { n: 4 });
        turned(m, [[-3, 0.3], [-2.4, 0.42], [0.6, 0.42], [0.6, 0.22], [3, 0.22]], S.gun, { n: 7 });
        for (const x of [-3.2, 3.2]) m.push().move(x, 0, 0).rotX(RIGHT).cyl(0, 0, -0.4, 0.4, 0.42, 0.42, S.steelDark, { n: 7 }).pop();
    }),
    PC_CABLE: loose((m) => {
        const P = Array.from({ length: 23 }, (_, i) => { const a = i * 0.62, r = 2.4 + (hash(i, 1) - 0.5) * 1.1 + i * 0.03; return [cos(a) * r * 1.3 + i * 0.05, sin(a) * r, i * 0.05 - 0.5]; });
        m.pipe([...P, [4.4, 2.6, 0.7], [6.6, 3, 0.2]], 0.17, S.hose, { n: 5 });
        small(m, () => { for (const d of [-0.3, 0, 0.3]) m.rod([6.6, 3, 0.2], [7.6, 3 + d, 0.25 + abs(d)], 0.05, S.copper, { n: 3 }); });
    }),
    PC_DUCT: loose((m) => {
        const at = (x, k) => [[-1.9, -1.7], [1.9 * k, -1.8], [1.7, 1.8 * k], [-2, 1.6]].map(([y, z]) => [x, y, z]), wall = S.ribbed;
        m.skin([at(-3.8, 0.8), at(-1, 1), at(3.6, 0.9)], wall, { crease: 1 }).skin([at(-3.8, 0.8), at(-1, 1), at(3.6, 0.9)].map((r) => r.map(([x, y, z]) => [x, y * 0.95, z * 0.95])), S.dark, { crease: 1, flip: true });
        const rim = (x, k) => { const a = at(x, k), b = a.map(([p, y, z]) => [p, y * 0.95, z * 0.95]), o = a.map(([p, y, z]) => [p, y * 1.12, z * 1.12]); m.skin(x < 0 ? [b, o] : [o, b], BARE, { crease: 1 }).skin(x < 0 ? [o, a.map(([p, y, z]) => [p + 0.3, y * 1.12, z * 1.12]), a.map(([p, y, z]) => [p + 0.3, y, z])] : [a.map(([p, y, z]) => [p - 0.3, y, z]), a.map(([p, y, z]) => [p - 0.3, y * 1.12, z * 1.12]), o], BARE, { crease: 1 }); };
        rim(-3.8, 0.8); rim(3.6, 0.9);
    }),
};
// Links of a track, 16 cm each and 58 cm wide: at(i) = [x, z, lean, turn] of link i.
function track(m, count, at) {
    for (let i = 0; i < count; i++) {
        const [x, z = 0, lean = 0, turn = 0] = at(i);
        m.push().move(x, 0, z).rotZ(turn).rotY(-lean);
        m.box(-0.56, -2.3, -0.24, 0.56, 2.3, 0.2, S.gun, { bevel: 0.12 });
        m.box(-0.16, -2.2, -0.5, 0.16, 2.2, -0.22, S.steelDark);
        small(m, () => {
            m.box(0.5, -1.5, -0.2, 0.86, -0.6, 0.16, S.gun).box(0.5, 0.6, -0.2, 0.86, 1.5, 0.16, S.gun);
            m.push().move(0.68, 0, -0.02).rotX(RIGHT).cyl(0, 0, -2.4, 2.4, 0.13, 0.13, BARE, { n: 5 }).pop();
            for (const y of [-1.25, 1.25]) m.box(-0.36, y - 0.62, 0.18, 0.36, y + 0.62, 0.34, S.rubber);
            m.extrude('y', [[-0.32, 0.18], [0.32, 0.18], [0.1, 0.92], [-0.1, 0.92]], -0.3, 0.3, BARE);
        });
        m.pop();
    }
    return m;
}
const machines = {
    PC_TRACK3: loose((m) => track(m, 3, (i) => [(i - 1) * 1.3, [0.12, 0, 0.3][i], [-0.12, 0, 0.36][i], (i - 1) * 0.05])),
    PC_TRACK5: loose((m) => track(m, 5, (i) => [(i - 2) * 1.28, [0, -0.1, 0.05, 0.4, 1.1][i], [0.1, 0, 0.14, 0.42, 0.7][i], (i - 2) * 0.07])),
    PC_TRACK9: loose((m) => track(m, 9, (i) => { const a = i < 6 ? 0 : (i - 5) * 0.62; return [i < 6 ? -4.6 + i * 1.3 : 1.9 + sin(a) * 1.75, i < 6 ? sin(i * 1.4) * 0.1 : (1 - cos(a)) * 1.75, a, sin(i * 0.9) * 0.08]; })),
    PC_WHEEL: loose((m) => {
        m.lathe(0, 0, [[2.5, -1.1], [3.1, -0.85], [3.1, 0.85], [2.5, 1.1], [2.3, 0.7], [1.2, 0.35], [0.9, 0.9], [0, 1]], S.rubber, { n: 16, open: true, bottom: null, bands: [S.rubber, S.rubber, S.rubber, S.steelDark, S.olive, S.steelDark, BARE] });
        m.push().rotX(Math.PI).lathe(0, 0, [[2.5, 1.1], [2.3, 0.7], [1.2, 0.35], [0.8, 0.7], [0, 0.7]], S.rubber, { n: 16, ...RING, bands: [S.steelDark, S.olive, S.steelDark, RUST] }).pop();
        small(m, () => { for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; m.push().move(cos(a) * 1.75, sin(a) * 1.75, 0.42).cyl(0, 0, 0, 0.26, 0.2, 0.16, BARE, { n: 5 }).pop(); } });
    }),
    PC_AXLE: loose((m) => {
        turned(m, [[-5.4, 0.34], [-1, 0.4], [-1, 1], [1, 1], [1, 0.4], [5, 0.34]], S.gun, { n: 8 });
        turned(m, [[4.6, 0.36], [4.6, 1.3], [5, 1.3], [5, 0.36]], S.steelDark, { n: 9, ...RING });
        small(m, () => { for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; m.rod([5, cos(a) * 0.9, sin(a) * 0.9], [5.5, cos(a) * 0.9, sin(a) * 0.9], 0.13, BARE, { n: 5 }); } });
    }),
};

// ---------------------------------------------------------------- stone
const stone = {
    PC_CONCRETE1: loose((m) => lump(m, [2.8, 2.3, 1.5], 11, CORE, { flat: true })),
    PC_CONCRETE2: loose((m) => { lump(m, [4.6, 3.2, 1.9], 5, CORE, { flat: true, n: 9 }); rebar(m, [[3, -1.2, 0.3], [5.4, -1.4, 0.6], [7, -0.6, 1.8]]); rebar(m, [[3, 0.6, 0.2], [5.6, 1, 0.1], [6.8, 2.2, -0.4]]); rebar(m, [[-3, 0.4, 0.2], [-5.6, 0.2, 0.9]]); }),
    PC_CONCRETE3: loose((m) => lump(m, [1.6, 1.3, 1.05], 23, CORE, { n: 6, rows: 3 })),
    PC_CONCRETE4: loose((m) => { lump(m, [3.6, 3.4, 2.4], 31, CORE, { n: 8 }); rebar(m, [[1, 1.4, 1.4], [2, 2.6, 3], [3.4, 2.8, 3.8]]); }),
    PC_SLAB: loose((m) => {
        shard(m, [[-6.4, -4], [1, -4.8], [6.4, -3], [5.4, 3.4], [0, 4.6], [-5.6, 3.6]], 1.7, 13, CAST, CORE, { by: 1.6 });
        for (const y of [-2.4, 0, 2.2]) rebar(m, [[5, y, 0.1], [7.2, y + 0.2, 0.3], [8.4 + hash(y, 3) * 1.4, y + 0.7, 1.2 - y * 0.3]]);
        rebar(m, [[-2, -4, 0], [-2.2, -6, -0.2], [-3, -7, -0.9]]);
    }),
    PC_PILLAR: loose((m) => {
        sweep(m, cutRect(-1.7, -1.7, 1.7, 1.7, 0.3), 4, (t) => [-6 + 11 * t], CAST, { torn: 2.4, seed: 6, start: CORE, end: CORE });
        for (const [y, z] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) { rebar(m, [[4, y, z], [6.4, y * 1.1, z], [7.8 + hash(y, z) * 1.4, y * 1.5, z * 1.3 + 0.4]], 0.16); rebar(m, [[-5, y, z], [-7.2 - hash(z, y), y * 0.8, z * 1.2]], 0.16); }
    }),
    PC_BRICK: loose((m) => m.box(-0.96, -0.46, -0.29, 0.96, 0.46, 0.29, BRICK, { bevel: 0.06 })),
    PC_BRICK_HALF: loose((m) => sweep(m, rect(0.92, 0.58), 2, (t) => [-0.5 + t], BRICK, { torn: 0.4, seed: 3 })),
    PC_BRICKS: loose((m) => {
        for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
            const x = -3.9 + i * 2.05 + (j & 1) * 1.02, far = hypot(x + 0.8, (j - 2) * 1.2);
            if (far > 3.2 + hash(i, j, 4) * 1.2) continue;
            m.box(x, -0.46, -1.6 + j * 0.64, x + (hash(i, j) > 0.8 ? 1.2 : 1.92), 0.46, -1.04 + j * 0.64, BRICK, { bevel: 0.05 });
        }
        m.box(-2.6, -0.4, -1.5, 2.8, 0.4, 1.5, MORTAR);
    }),
    PC_BRICKS_CORNER: loose((m) => {
        lump(m, [3, 1.9, 2], 9, MORTAR, { n: 8, rough: 0.42 });
        for (let i = 0; i < 15; i++) m.push().move((hash(i, 1) - 0.5) * 4, (hash(i, 2) - 0.5) * 2.2, -1.2 + (i % 5) * 0.62).rotZ(i % 3 ? 0 : RIGHT).box(-0.96, -0.46, -0.28, 0.96, 0.46, 0.28, BRICK, { bevel: 0.05 }).pop();
    }),
    PC_TILE: loose((m) => roofTile(m, TILE)), PC_TILE_GREY: loose((m) => roofTile(m, SLATE)), PC_TILE_RED: loose((m) => roofTile(m, REDTILE)),
    PC_TILES: loose((m) => {
        m.beam([-3.6, 0.9, -0.4], [3.6, 0.9, -0.4], 0.42, 0.3, OLD);
        for (let i = 0; i < 3; i++) roofTile(m.push().move(-2.2 + i * 2.1, (hash(i, 3) - 0.5) * 0.8, 0.12 * i).rotY(0.06).rotZ(RIGHT + (hash(i, 4) - 0.5) * 0.25), i === 1 ? REDTILE : TILE).pop();
    }),
    PC_STONE: loose((m) => lump(m, [2, 1.6, 1.2], 41, speckled('stone', 3.2, 4.8, 1.6, { kind: 'masonry' }), { n: 8, rough: 0.2 })),
    PC_PEBBLE: loose((m) => lump(m, [0.8, 0.65, 0.5], 47, speckled('stone', 3.4, 5, 0.8, { kind: 'masonry' }), { n: 6, rows: 3, rough: 0.2 })),
    PC_CLOD: loose((m) => lump(m, [1.9, 1.6, 1.1], 53, EARTH, { n: 8, rough: 0.4 })),
    PC_CLOD_GRASS: loose((m) => {
        const TURF = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'field:4', 0.7 + hash(floor(X * 3), floor(Y * 3), floor(Z * 2)) * 0.6), { edge: 0, kind: 'none', place: true });
        lump(m, [1.7, 1.5, 0.75], 59, EARTH, { n: 8, rough: 0.3 });
        m.push().move(0, 0, 0.72), lump(m, [1.95, 1.75, 0.34], 61, TURF, { n: 9, rows: 2, rough: 0.3 }), m.pop();
        for (let i = 0; i < 5; i++) { const a = i * 2.4, r = i ? 0.95 : 0; m.push().move(cos(a) * r, sin(a) * r, 0.86).rotZ(a).rotY(0.25 + hash(i, 3) * 0.2).lathe(0, 0, [[0.62, 0], [0.4, 0.3], [0, 0.62 + hash(i, 2) * 0.3]], TURF, { n: 5, ...RING }).pop(); }
    }),
};
const TILE = M.paint('terracotta:4', { kind: 'masonry', grain: 0.24 }), SLATE = M.paint('asphalt:4', { kind: 'masonry', grain: 0.24 }), REDTILE = M.paint('brick:3.4', { kind: 'masonry', grain: 0.24 });
// S-shaped roof tile, 40 x 24 cm, one corner broken off
function roofTile(m, mat) {
    const z = (y) => 0.22 * sin(y * 3.1), row = (x, up) => Array.from({ length: 7 }, (_, i) => { const y = -0.98 + i * 0.326; return [x + (x > 0 && i > 4 ? -(i - 4) * 0.5 : 0), y, z(y) + up]; });
    const top = [-1.6, 0, 1.6].map((x) => row(x, 0.09)), low = [-1.6, 0, 1.6].map((x) => row(x, -0.09));
    m.skin(top, mat, { closed: false, crease: 60 }).skin(low, mat, { closed: false, crease: 60, flip: true });
    m.skin([low[0], top[0]], mat, { closed: false, crease: 30, flip: true }).skin([low[2], top[2]], mat, { closed: false, crease: 30 });
    for (const i of [0, 6]) m.skin([low.map((r) => r[i]), top.map((r) => r[i])], mat, { closed: false, crease: 30, flip: i > 0 });
    return m;
}

// ---------------------------------------------------------------- wood
const nail = (m, x, y, z, up = 1) => m.rod([x, y, z], [x + 0.06, y, z + 0.42 * up], 0.06, BARE, { n: 4 });
const plank = (m, x0, x1, w, t, seed, mat = BOARD, torn = 1.1) => sweep(m, rect(w, t), 3, (q) => [x0 + (x1 - x0) * q, 0, sin(q * 3 + seed) * 0.08], mat, { torn, seed, start: SPLIT, end: SPLIT });
const wood = {
    PC_PLANK: loose((m) => { plank(m, -9.6, 9.6, 1.6, 0.3, 3); small(m, () => { nail(m, -8, 0.4, 0.1); nail(m, -8, -0.4, 0.1); nail(m, 7.4, 0.3, -0.1, -1); }); }),
    PC_PLANK_SHORT: loose((m) => { plank(m, -4.6, 4.4, 1.7, 0.3, 9, OLD, 2.2); small(m, () => nail(m, -3.6, 0, 0.1)); }),
    PC_BOARDS: loose((m) => {
        for (const [y, a, b, s] of [[-1.85, -6, 5, 2], [0, -5.2, 6.6, 5], [1.85, -6.4, 3.4, 7]]) m.push().move(0, y, 0), plank(m, a, b, 1.7, 0.28, s, s === 5 ? OLD : BOARD, 1.6), m.pop();
        for (const x of [-3.8, 2]) m.push().move(x, 0, 0.3).rotZ(RIGHT), plank(m, -2.9, 2.9, 1, 0.3, 4 + x, OLD, 0.3), m.pop();
        small(m, () => { for (const x of [-3.8, 2]) for (const y of [-1.8, 0, 1.8]) m.cyl(x, y, 0.44, 0.52, 0.14, 0.14, BARE, { n: 5 }); });
    }),
    PC_BEAM: loose((m) => { sweep(m, rect(1.7, 1.7), 4, (t) => [-11 + 22 * t, 0, sin(t * 2.6) * 0.2, 0, 0, t * 0.05], POLE, { torn: 2.6, seed: 12, start: SPLIT, end: SPLIT }); m.box(3.4, -0.95, -0.95, 4.2, 0.95, 0.95, RUST); small(m, () => { for (const y of [-0.5, 0.5]) m.push().move(3.8, y, 0.95).cyl(0, 0, 0, 0.18, 0.2, 0.16, BARE, { n: 6 }).pop(); }); }),
    PC_BEAM_BURNT: loose((m) => { sweep(m, rect(1.5, 1.5), 7, (t) => [-9 + 18 * t, 0, sin(t * 2.6) * 0.3], CHAR, { torn: 2.8, seed: 15 }); }),
    PC_SPLINTER: loose((m) => sweep(m, rect(0.5, 0.26), 2, (t) => [-2.4 + 4.8 * t, 0, 0, 0, 0, t * 0.4], SPLIT, { torn: 1.6, seed: 5 })),
    PC_WINDOW: loose((m) => {
        const FRAME = M.paint('white:5', { kind: 'wood', grain: 0.14 });
        for (const y of [-4.3, 4.3]) m.beam([-5.6, y, 0], [5.6, y, 0], 0.7, 0.55, FRAME);
        for (const [x, a, b] of [[-5.3, -4.3, 4.3], [0, -4.3, 4.3], [5.3, -4.3, 4.3]]) m.beam([x, a, 0], [x, b, 0], 0.62, 0.6, FRAME);
        m.beam([-5.2, 0, 0], [0, 0, 0], 0.4, 0.46, FRAME);
        const glass = (list) => { m.poly(list.map(([x, y]) => [x, y, 0.04]), [0, 0, 1], PANE).poly(list.map(([x, y]) => [x, y, -0.04]), [0, 0, -1], PANE); };
        glass([[-5, -4], [-2.6, -4], [-3.8, -2.6], [-3.4, -1.4], [-5, -0.4]]); glass([[-0.3, 0.2], [-0.3, 2.6], [-1.6, 1.4], [-3, 0.2]]); glass([[5, 4], [2.8, 4], [3.6, 2.4], [2.6, 0.4], [4.2, -0.6], [5, -2]]); glass([[0.3, -4], [1.8, -4], [0.9, -2.4], [0.3, -1.6]]);
    }),
    PC_DOOR: loose((m) => {
        const PAINT = M.paint('teal:4.4', { kind: 'wood', grain: 0.2 });
        m.box(-8.4, -3.6, -0.22, 8, 3.6, 0.22, PAINT);
        small(m, () => { for (const s of [1, -1]) for (const [a, b] of [[-7.4, -1], [0.2, 7]]) for (const y of [-1.7, 1.7]) { const z = s * 0.22; m.box(a, y - 1.2, min(z, z + s * 0.12), b, y + 1.2, max(z, z + s * 0.12), M.paint('teal:4.9', { kind: 'wood' })); } for (const s of [1, -1]) { m.push().move(-0.4, 3, s * 0.22).rotX(s < 0 ? Math.PI : 0).cyl(0, 0, 0, 0.4, 0.2, 0.2, S.brass, { n: 6 }).pop(); m.beam([-0.4, 3, s * 0.6], [-0.4, 2, s * 0.6], 0.16, 0.16, S.brass); } for (const x of [-6, 5.6]) m.box(x, -3.8, -0.3, x + 1.2, -3.5, 0.3, S.steelDark); });
    }),
    PC_CRATE: loose((m) => crate(m, 4, 3, 2.6)), PC_CRATE_BROKEN: loose((m) => crate(m, 4, 3, 2.6, true)),
    PC_PALLET: loose((m) => { for (const y of [-3.5, 0, 3.5]) m.box(-4.8, y - 0.4, -0.5, 4.8, y + 0.4, 0.3, POLE); for (let i = 0; i < 7; i++) if (i !== 4) m.box(-4.8 + i * 1.4, -4, 0.3, -3.7 + i * 1.4, 4 - hash(i, 2) * 0.4, 0.56, OLD); for (const x of [-4.4, 0, 3.6]) m.box(x, -4, -0.74, x + 1, 4, -0.5, OLD); }),
};
// Box of boards with a frame. broken: one side is open and boards stick out
function crate(m, x, y, z, broken = false) {
    const SIDE = M.planks('timber:4', { pw: 1.7, dir: 1 }), TOP = M.planks('timber:4.4', { pw: 1.7 });
    if (!broken) m.box(-x, -y, -z, x, y, z, SIDE, { top: TOP, bottom: TOP });
    else {
        const wall = (a, b, c, d, e, f, mat) => m.box(a, b, c, d, e, f, mat);
        wall(-x, -y, -z, x, y, -z + 0.3, TOP); wall(-x, -y, -z, -x + 0.3, y, z, SIDE); wall(-x, -y, -z, x, -y + 0.3, z, SIDE); wall(x - 0.3, -y, -z, x, y, z * 0.2, SIDE);
        m.push().move(-1, y - 0.1, -z + 0.9).rotX(-0.5).rotZ(0.06), plank(m, -3.6, 3.4, 1.5, 0.26, 4), m.pop();
        m.push().move(0.6, y + 0.5, -z + 2.4).rotX(-0.9).rotZ(-0.12), plank(m, -3, 3.6, 1.5, 0.26, 6, OLD), m.pop();
    }
    const post = (a, b) => m.box(a - 0.26, b - 0.26, -z - 0.05, a + 0.26, b + 0.26, z * (broken && a > 0 ? 0.7 : 1) + 0.05, OLD);
    for (const a of [-x, x]) for (const b of [-y, y]) if (!broken || a < 0 || b < 0) post(a, b);
    for (const b of broken ? [-y] : [-y, y]) for (const c of [-z, z]) m.box(-x, b - 0.24, c - 0.26, x, b + 0.24, c + 0.26, OLD);
    for (const a of broken ? [-x] : [-x, x]) for (const c of [-z, z]) m.box(a - 0.24, -y, c - 0.26, a + 0.24, y, c + 0.26, OLD);
    small(m, () => { for (const b of [-y - 0.24, ...(broken ? [] : [y + 0.24])]) m.beam([-x + 0.3, b, -z + 0.2], [x - 0.3, b, z - 0.2], 0.4, 0.14, OLD); if (!broken) for (const b of [-1, 1]) m.box(-1.2, b * y - 0.06, -0.5, 1.2, b * y + 0.06, 0.6, M.paint('ink:4', { kind: 'wood' })); });
    return m;
}

// ---------------------------------------------------------------- house and yard
const SEAT = M.cloth('red:2.8', { pitch: 4, fold: 0.1 }), SHEET = M.cloth('white:5', { pitch: 5, fold: 0.1 }), BLANKET = M.cloth('cloth:3.6', { pitch: 4, fold: 0.16 }), ENAMEL = M.paint('white:5.4', { kind: 'metal', grain: 0.08 }), WALNUT = grown('wood:3.8');
const drum = (mat, { dent = 0, burnt = false } = {}) => loose((m) => {
    const n = 14, ring = (r, z) => Array.from({ length: n }, (_, k) => { const a = (k * TAU) / n, q = r * (1 - dent * max(0, cos(a - 0.7)) ** 3 * max(0, 1 - abs(z) / 3.4)); return [cos(a) * q, sin(a) * q, z]; });
    m.skin([[2.15, -3.5], [2.32, -3.4], [2.32, -1.25], [2.46, -1.15], [2.32, -1.05], [2.32, 1.05], [2.46, 1.15], [2.32, 1.25], [2.32, 3.4], [2.15, 3.5]].map(([r, z]) => ring(r, z)), mat, { crease: 40 });
    for (const s of [1, -1]) m.push().rotX(s < 0 ? Math.PI : 0).lathe(0, 0, [[2.2, 3.5], [2.1, 3.28], [0, 3.28]], burnt ? CHAR : mat, { n, ...RING }).pop();
    small(m, () => { m.cyl(1.35, 0, 3.26, 3.56, 0.34, 0.34, S.steelDark, { n: 7 }).cyl(-1.3, 0.5, 3.26, 3.44, 0.2, 0.2, S.steelDark, { n: 6 }); });
    if (burnt) m.push().move(0, 0, 3.32).poly([[-0.9, -1.4, 0], [0.7, -0.8, 0], [0.3, 0.9, 0], [-1.2, 0.6, 0]], [0, 0, 1], S.dark).pop();
});
const house = {
    PC_CHAIR: loose((m) => {
        m.move(0, 0, -3.4);
        for (const x of [-1.5, 1.4]) for (const y of [-1.45, 1.45]) m.beam([x, y, 0], [x + (x < 0 ? 0.1 : 0), y, 3.5], 0.34, 0.34, WALNUT);
        m.box(-1.75, -1.75, 3.5, 1.7, 1.75, 3.95, WALNUT, { top: SEAT });
        for (const y of [-1.45, 1.45]) m.beam([-1.5, y, 3.9], [-2.1, y, 7.4], 0.34, 0.34, WALNUT);
        for (const z of [5, 6, 7]) m.box(-1.95 - (z - 5) * 0.16, -1.5, z - 0.26, -1.7 - (z - 5) * 0.16, 1.5, z + 0.26, WALNUT);
        m.beam([-1.5, -1.45, 1.5], [1.4, -1.45, 1.5], 0.24, 0.24, WALNUT).beam([-1.5, 1.45, 1.5], [1.4, 1.45, 1.5], 0.24, 0.24, WALNUT);
    }),
    PC_TABLE: loose((m) => { m.move(0, 0, -3); m.box(-4.8, -3.2, 5.6, 4.8, 3.2, 6.1, M.planks('wood:4.2', { pw: 2.2, nails: false }), { bevel: 0.12 }); m.box(-4.2, -2.6, 4.8, 4.2, 2.6, 5.6, WALNUT); for (const [x, y] of [[-4, -2.4], [4, -2.4], [4, 2.4]]) m.beam([x, y, 0], [x, y, 5.2], 0.6, 0.6, WALNUT); m.beam([-4, 2.4, 2.8], [-4, 2.4, 5.2], 0.6, 0.6, WALNUT); }),
    PC_BED: loose((m) => {
        m.move(0, 0, -2.4);
        m.box(-8, -3.7, 2, 8, 3.7, 2.7, WALNUT).box(-8.4, -3.9, 0, -7.9, 3.9, 6.4, WALNUT, { bevel: 0.1 }).box(7.9, -3.9, 0, 8.4, 3.9, 4, WALNUT, { bevel: 0.1 });
        m.rounded(-7.8, -3.5, 2.7, 7.8, 3.5, 4.2, 0.7, SHEET, { n: 2 }).rounded(-1.6, -3.9, 2.9, 7.4, 3.8, 4.5, 0.6, BLANKET, { n: 2 }).rounded(-7.3, -2.4, 4.1, -4.6, 2.4, 5, 0.7, SHEET, { n: 2 });
    }),
    PC_CUPBOARD: loose((m) => {
        m.box(-2.2, -4, -7.4, 2, 4, 7.4, WALNUT, { bevel: 0.2 });
        small(m, () => { for (const s of [-1, 1]) { m.box(1.95, s * 2 - 1.8, -5.4, 2.2, s * 2 + 1.8, 6.8, M.planks('wood:4.4', { pw: 3.6, nails: false })); m.box(2.15, s * 0.5 - 0.14, 0, 2.5, s * 0.5 + 0.14, 1.4, S.brass); } m.box(1.95, -3.8, -7.1, 2.25, 3.8, -5.7, M.paint('wood:4.7', { kind: 'wood' })); m.box(2.15, -0.8, -6.5, 2.5, 0.8, -6.2, S.brass); });
    }),
    PC_SOFA: loose((m) => { m.move(0, 0, -2.6); m.rounded(-3.2, -7.4, 0.7, 3.4, 7.4, 3.2, 0.7, SEAT, { n: 2 }).rounded(-3.6, -7.4, 1, -1.6, 7.4, 6.6, 0.8, SEAT, { n: 2 }); for (const s of [-1, 1]) m.rounded(-3.4, s * 7 - 0.9, 1, 3.4, s * 7 + 0.9, 4.9, 0.8, SEAT, { n: 2 }); for (const y of [-3.1, 3.1]) m.rounded(-1.5, y - 2.9, 3, 3.3, y + 2.9, 4, 0.5, M.cloth('red:3.4', { pitch: 5, fold: 0.1 }), { n: 2 }); for (const x of [-2.8, 2.8]) for (const y of [-6.6, 6.6]) m.box(x - 0.3, y - 0.3, 0, x + 0.3, y + 0.3, 0.8, WALNUT); }),
    PC_STOVE: loose((m) => {
        m.box(-2.4, -2.4, -3.4, 2.4, 2.4, 3.4, ENAMEL, { bevel: 0.16, top: S.gun });
        small(m, () => { for (const [x, y] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) m.lathe(x, y, [[0.85, 3.38], [0.85, 3.56], [0.4, 3.56]], S.black, { n: 9, bottom: null }); m.box(2.36, -1.9, -2.6, 2.6, 1.9, 1.2, M.paint('ink:5', { kind: 'metal' })); m.box(2.55, -1.5, -1.9, 2.66, 1.5, 0.4, S.glassDark); m.rod([2.85, -1.6, 1], [2.85, 1.6, 1], 0.14, BARE, { n: 5 }); for (const y of [-1.5, -0.5, 0.5, 1.5]) m.push().move(2.4, y, 2.3).rotY(RIGHT).cyl(0, 0, 0, 0.36, 0.3, 0.26, S.black, { n: 7 }).pop(); });
    }),
    PC_DRUM_RED: drum(RED), PC_DRUM_BLUE: drum(BLUE, { dent: 0.2 }), PC_DRUM_OLIVE: drum(GREEN), PC_DRUM_STEEL: drum(S.steel), PC_DRUM_BURNT: drum(RUST, { dent: 0.34, burnt: true }),
    PC_JERRYCAN: loose((m) => { m.move(0, 0, -1.9); G.jerrycan(m, 0, 0, 0); }),
    PC_BARREL: loose((m) => {
        const STAVE = M.make((o, s, t, w, h, X, Y, Z) => { const i = floor((s / w) * 14); M.set(o, 'wood:4.6', 0.86 + hash(i, 2) * 0.26); if (M.mod((s / w) * 14, 1) < 0.12) M.mul(o, 0.6); }, { kind: 'wood' });
        m.lathe(0, 0, [[2, -3.4], [2.5, -1.2], [2.5, 1.2], [2, 3.4]], STAVE, { n: 14, smooth: true, ...RING });
        for (const z of [-2.7, -1, 1, 2.7]) { const r = 2.55 - (abs(z) > 2 ? 0.32 : 0); m.lathe(0, 0, [[r - 0.15, z - 0.24], [r + 0.02, z - 0.24], [r + 0.02, z + 0.24], [r - 0.15, z + 0.24]], RUST, { n: 14, ...RING }); }
        for (const s of [1, -1]) m.push().rotX(s < 0 ? Math.PI : 0).lathe(0, 0, [[2.02, 3.4], [1.85, 3.2], [0, 3.2]], M.planks('wood:4.2', { pw: 1.1, nails: false }), { n: 14, ...RING }).pop();
    }),
};

// ---------------------------------------------------------------- nature
const LEAF = M.leaves('leaf:4', { size: 0.9, gaps: 0.2 }), TWIG = M.paint('wood:3', { kind: 'wood', grain: 0.4 });
// What a fire leaves of a fir: a bare trunk with the stubs of its branches, as high as a living one. Stands on the ground.
function burntFir(seed, H) {
    return { kind: 'tree', build(m) {
        m.part('body');
        const luck = (a, b = 0) => hash(seed, a, b), bend = (z) => [sin((z / H) * 2.3 + seed) * 0.9, cos((z / H) * 1.9 + seed * 2) * 0.8];
        const thick = (z) => 2.5 * (1 - z / H) ** 0.85 + 0.16;
        const rings = [-0.6, 2.4, 6.6, 15, 28, 42, 56, 69, H].map((z, i) => {
            const [x, y] = bend(max(0, z)), foot = i === 0 ? 2.1 : i === 1 ? 0.8 : 0;
            return Array.from({ length: 7 }, (_, k) => { const a = (k * TAU) / 7, r = (thick(max(0, z)) + foot * (0.7 + luck(k, 5) * 0.6)) * (0.88 + luck(k, i) * 0.24); return [x + cos(a) * r, y + sin(a) * r, z]; });
        });
        m.loft(rings, CHAR, { crease: 45 });
        for (let z = 12.5, i = 0; z < H - 5; z += 4.6 + luck(i, 40) * 2.6, i++) {
            const count = z > H * 0.8 ? 3 : 4;
            for (let k = 0; k < count; k++) {
                const long = (1 - z / (H + 5)) * 19 * (0.3 + 0.8 * luck(i, k + 50));
                if (luck(i, k + 60) < 0.12 || long < 1) continue;
                const a = i * 2.4 + ((k + (luck(i, k + 70) - 0.5) * 0.7) * TAU) / count, [x, y] = bend(z), r = 0.2 + 0.42 * (1 - z / H), up = (luck(i, k + 80) - 0.7) * 0.5;
                const at = (t, side, drop) => [x + (cos(a) * t - sin(a) * side) * long, y + (sin(a) * t + cos(a) * side) * long, z + (up * t - drop) * long];
                const middle = at(0.55, 0, 0.02);
                m.rod(at(0, 0, 0), middle, r, CHAR, { n: 4, r1: r * 0.6, open: true, bottom: null });
                m.rod(middle, at(1, (luck(i, k + 90) - 0.5) * 0.24, 0.16), r * 0.6, CHAR, { n: 3, r1: 0, open: true, bottom: null });
                if (long > 5) m.detail(() => m.rod(middle, at(0.84, luck(i, k + 95) > 0.5 ? 0.24 : -0.24, 0.1), r * 0.45, CHAR, { n: 3, r1: 0, open: true, bottom: null }));
            }
        }
    } };
}
function branch(m, leaves) {
    m.pipe([[-5.4, 0, -0.3], [-1.6, 0.3, 0.1], [2.4, -0.2, 0.5], [6, 0.4, 0.3]], 0.36, TWIG, { n: 5, r1: 0.12 });
    const twigs = [[-1.4, 0.3, 0.1, 1.6, 2.6, 1.4], [0.8, 0, 0.3, 3.6, -2.6, 1.2], [2.4, -0.2, 0.5, 5, 1.6, 2], [3.6, 0, 0.5, 6, -1.8, -0.4], [-3, 0.2, 0, -1, -2.4, -0.6]];
    for (const [x, y, z, a, b, c] of twigs) m.pipe([[x, y, z], [(x + a) / 2 + 0.2, (y + b) / 2, (z + c) / 2 + 0.2], [a, b, c]], 0.18, TWIG, { n: 4, r1: 0.07 });
    if (leaves) for (const [i, [x, y, z, r]] of [[1.8, 2.7, 1.5, 1.7], [3.8, -2.6, 1.2, 1.8], [5.2, 1.6, 1.8, 1.9], [6.4, 0.2, 0.4, 1.6], [6, -1.8, -0.2, 1.4], [-1, -2.4, -0.4, 1.3], [2.4, 0.4, 1.6, 1.5]].entries()) m.push().move(x, y, z).rotZ(i * 1.3).scale(1, 0.86, 0.6).ball(0, 0, 0, r, LEAF, { n: 7, rows: 4 }).pop();
}
// What the wind takes along: one leaf as it falls from a tree, and a clump of grass with its roots.
const blade = (m, seed, ramp) => shard(m, [[-0.75, 0], [-0.3, -0.38], [0.3, -0.36], [0.8, 0], [0.3, 0.36], [-0.3, 0.38]], 0.08, seed, M.make((o, s, t, w, h, X, Y) => M.set(o, ramp, abs(Y) < 0.06 ? 1.35 : 1), { kind: 'none', edge: 0, place: true }), TWIG, { by: 0.06, bend: 0.22 });
function tuft(m, ramp) {
    const STEM = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, ramp, 0.72 + hash(floor(X * 3), floor(Y * 3), floor(Z * 2)) * 0.6), { kind: 'none', edge: 0, place: true });
    lump(m, [0.7, 0.62, 0.42], 67, EARTH, { n: 7, rough: 0.4 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.36 * hash(i, 5), up = 0.2 + hash(i, 6) * 0.62; m.push().move(cos(a) * r, sin(a) * r, 0.3).rotZ(a).rotY(up).lathe(0, 0, [[0.15, 0], [0.12, 0.9], [0, 1.7 + hash(i, 7) * 0.9]], STEM, { n: 3, ...RING }).pop(); }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; m.rod([cos(a) * 0.3, sin(a) * 0.3, -0.3], [cos(a) * 0.7, sin(a) * 0.7, -0.85 - hash(i, 9) * 0.4], 0.07, TWIG, { n: 3, r1: 0.03 }); }
}
const nature = {
    PC_LEAF: loose((m) => blade(m, 5, 'leaf:4.6')), PC_LEAF_DRY: loose((m) => blade(m, 9, 'copper:4.4')),
    PC_TUFT: loose((m) => tuft(m, 'field:4.4')), PC_TUFT_DRY: loose((m) => tuft(m, 'sand:4')),
    PC_BRANCH: loose((m) => branch(m, true)), PC_BRANCH_DRY: loose((m) => branch(m, false)),
    PC_LOG: loose((m) => {
        const BARK = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'wood:3.2', 0.74 + noise3(s * 1.6, t * 0.35, 3) * 0.6), { kind: 'wood' }), RINGS = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'timber:4.8', M.mod(hypot(Y, Z), 0.5) < 0.18 ? 0.8 : 1), { kind: 'wood', edge: 0, place: true });
        const ring = (x, r, q) => Array.from({ length: 10 }, (_, k) => { const a = (k * TAU) / 10, d = r * (0.92 + hash(k, q, 6) * 0.16); return [x, cos(a) * d, sin(a) * d]; });
        m.loft([ring(-7.6, 1.45, 1), ring(-2, 1.36, 2), ring(3, 1.3, 3), ring(7.4, 1.18, 4)], BARK, { crease: 60, start: RINGS, end: RINGS });
        m.rod([-1, 0.6, 1], [-0.2, 1, 2.6], 0.36, BARK, { n: 6, r1: 0.26, top: SPLIT }).rod([3.4, -0.8, -0.6], [4.4, -2.2, -1], 0.3, BARK, { n: 6, r1: 0.2, top: SPLIT });
    }),
    PC_LOG_BURNT: loose((m) => { const ring = (x, r, q) => Array.from({ length: 9 }, (_, k) => { const a = (k * TAU) / 9, d = r * (0.8 + hash(k, q, 6) * 0.3); return [x + (abs(x) > 5 ? (hash(k, q) - 0.5) * 2 : 0), cos(a) * d, sin(a) * d]; }); m.loft([ring(-6.6, 0.9, 1), ring(-3, 1.4, 2), ring(1, 1.3, 3), ring(4, 1.2, 5), ring(6.4, 0.7, 4)], CHAR, { crease: 20 }); }),
    PC_FIR_BURNT1: burntFir(3, 80), PC_FIR_BURNT2: burntFir(11, 80),
    PC_TUMBLEWEED: loose((m) => {
        const STRAW = M.paint('sand:3.6', { kind: 'none', grain: 0.4 });
        for (let i = 0; i < 26; i++) { const u = hash(i, 1) * TAU, v = Math.acos(hash(i, 2) * 2 - 1), d = [sin(v) * cos(u), sin(v) * sin(u), cos(v)], w = hash(i, 3) * TAU, e = [cos(w), sin(w), hash(i, 4) - 0.5], P = [-1.1, -0.4, 0.4, 1.1].map((q) => { const p = d.map((c, k) => c * cos(q) + e[k] * sin(q)), l = hypot(...p) || 1, r = 2.5 + hash(i, q * 7) * 0.5; return p.map((c) => (c / l) * r); }); m.pipe(P, 0.1, STRAW, { n: 3, open: true }); }
        for (let i = 0; i < 9; i++) { const u = hash(i, 5) * TAU, v = Math.acos(hash(i, 6) * 2 - 1); m.rod([0, 0, 0], [sin(v) * cos(u) * 2.5, sin(v) * sin(u) * 2.5, cos(v) * 2.5], 0.09, STRAW, { n: 3 }); }
    }),
};

// ---------------------------------------------------------------- soldiers
const helmet = (mat, strap = true) => (m) => {
    const dome = (r, h, z) => Array.from({ length: 5 }, (_, i) => { const a = (RIGHT * i) / 4; return [i === 4 ? 0 : r * cos(a), z + h * sin(a)]; });
    m.push().scale(1.12, 1, 1);
    m.lathe(0, 0, [[1.25, -0.7], [1.14, -0.45], ...dome(1.06, 1.05, -0.2)], mat, { n: 14, smooth: true, ...RING });
    m.lathe(0, 0, [[0, 0.7], [0.62, 0.52], [0.94, 0], [1.08, -0.4], [1.25, -0.7]], S.dark, { n: 14, smooth: true, ...RING });
    m.pop();
    if (strap) small(m, () => m.pipe([[0.2, 1, -0.5], [0.4, 0.8, -1.3], [0.6, 0, -1.7], [0.3, -0.8, -1.3], [0.2, -1, -0.5]], 0.08, LEATHER, { n: 3 }));
};
function rifle(m, { wood = false } = {}) {
    const stock = wood ? grown('wood:3.6') : S.black, METAL = S.gun;
    m.extrude('y', [[-3.9, -0.62], [-3.9, 0.2], [-1.6, 0.34], [-1.6, -0.1]], -0.2, 0.2, stock, { bevel: 0.06 });
    m.box(-1.7, -0.22, -0.2, 0.9, 0.22, 0.4, METAL, { bevel: 0.06 });
    m.extrude('y', [[-1.2, -0.2], [-0.8, -0.2], [-1.1, -1.05], [-1.5, -1.05]], -0.16, 0.16, stock);
    m.extrude('y', [[-0.4, -0.2], [0.2, -0.2], [wood ? 0.62 : 0.3, -1.4], [wood ? 0.1 : -0.3, -1.4]], -0.14, 0.14, wood ? RUST : METAL);
    m.box(0.9, -0.24, -0.16, 2.5, 0.24, 0.34, stock, { bevel: 0.08 });
    m.rod([2.4, 0, 0.12], [4.1, 0, 0.12], 0.11, METAL, { n: 6 });
    small(m, () => { m.box(3.4, -0.06, 0.12, 3.6, 0.06, 0.62, METAL); if (wood) m.box(0.2, -0.08, 0.38, 0.5, 0.08, 0.6, METAL); else m.box(-1.4, -0.07, 0.72, 0.4, 0.07, 0.9, METAL).box(-1.4, -0.07, 0.4, -1.1, 0.07, 0.74, METAL).box(0.1, -0.07, 0.4, 0.4, 0.07, 0.74, METAL); m.rod([3.9, 0, 0.12], [4.35, 0, 0.12], 0.18, METAL, { n: 6 }); m.pipe([[-3.2, 0.2, -0.3], [-1, 0.5, -1.3], [1.4, 0.4, -1], [2.2, 0.2, -0.1]], 0.07, LEATHER, { n: 3 }); });
    return m;
}
const sandbag = (m, seed = 1) => { const SACK = M.cloth('sand:3.8', { fold: 0.1, pitch: 1.6 }), ring = (x, w, h) => Array.from({ length: 9 }, (_, k) => { const a = (k * TAU) / 9, q = 0.93 + hash(k, x * 3, seed) * 0.14; return [x, cos(a) * w * q, sin(a) * h * (sin(a) < 0 ? 0.8 : 1) * q]; }); return m.loft([ring(-2.5, 0.7, 0.2), ring(-2.1, 1.2, 0.5), ring(-0.8, 1.4, 0.7), ring(0.8, 1.42, 0.68), ring(2.1, 1.16, 0.5), ring(2.5, 0.72, 0.2)], SACK, { crease: 60 }); };
const shellCase = (m, n, l = 5, r = 0.52, mat = S.brass) => turned(m, [[-l / 2, r * 1.14], [-l / 2 + r * 0.3, r * 1.14], [-l / 2 + r * 0.34, r], [l * 0.32, r], [l * 0.4, r * 0.82], [l / 2, r * 0.8], [l / 2, r * 0.66]], mat, { n, top: S.dark });
const soldiers = {
    PC_HELMET: loose(helmet(GREEN)), PC_HELMET_STEEL: loose(helmet(M.paint('steel:3.4', { grain: 0.24 }))), PC_HELMET_WHITE: loose(helmet(M.paint('white:5', { kind: 'metal' }))),
    PC_HARDHAT: loose((m) => { helmet(M.paint('gold:4.6', { kind: 'none' }), false)(m); m.push().move(0.9, 0, -0.62).box(0, -0.9, -0.08, 0.95, 0.9, 0.08, M.paint('gold:4.6', { kind: 'none' }), { bevel: 0.04 }).pop(); m.push().rotX(RIGHT).torus(0, -0.2, 0, 1.06, 0.12, M.paint('gold:5.4', { kind: 'none' }), { n: 8, k: 4, from: 0, to: Math.PI }).pop(); }),
    PC_USHANKA: loose((m) => { const FUR = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'wood:3.4', 0.76 + hash(floor(X * 4), floor(Y * 4), floor(Z * 4)) * 0.5), { kind: 'none', place: true }); m.lathe(0, 0, [[0.9, -0.6], [1.06, -0.5], [1.02, 0.5], [0.8, 0.86], [0, 0.95]], M.paint('olive:3.4', { kind: 'none' }), { n: 11, open: true, bottom: S.dark }); m.lathe(0, 0, [[1, -0.62], [1.26, -0.5], [1.24, 0.24], [1.04, 0.3]], FUR, { n: 11, ...RING }); for (const s of [1, -1]) m.box(-0.5, s * 1.22 - 0.16, -1.5, 0.5, s * 1.22 + 0.16, 0.1, FUR, { bevel: 0.1 }); small(m, () => m.push().move(1.24, 0, 0).rotY(RIGHT).cyl(0, 0, 0, 0.1, 0.24, 0.2, S.red, { n: 5 }).pop()); }),
    PC_CAP: loose((m) => { const C = M.paint('teal:3', { kind: 'none', grain: 0.2 }); m.lathe(0, 0, [[0.92, -0.4], [1, 0.1], [1.3, 0.4], [1.1, 0.62], [0, 0.7]], C, { n: 11, open: true, bottom: S.dark, bands: [M.paint('ink:4', { kind: 'none' }), C, C, C] }); m.extrude('z', [[0.5, -0.9], [1.4, -0.6], [1.7, 0], [1.4, 0.6], [0.5, 0.9]], -0.44, -0.3, S.black); }),
    PC_RIFLE: loose((m) => rifle(m)), PC_RIFLE_WOOD: loose((m) => rifle(m, { wood: true })),
    PC_TUBE: loose((m) => { turned(m, [[-5, 0.62], [-4.6, 0.46], [4, 0.46], [4, 0.6], [4.8, 0.6], [4.8, 0.4]], GREEN, { n: 9, top: S.dark, bottom: S.dark }); m.box(-0.6, -0.16, -1.3, -0.2, 0.16, -0.4, S.black).box(1.2, -0.16, -1.2, 1.6, 0.16, -0.4, S.black).box(-0.8, 0.36, -0.1, 0.8, 0.8, 0.5, S.steelDark); }),
    PC_BOOT: loose((m) => { const B = M.paint('ink:5', { kind: 'none', grain: 0.2 }); m.push().scale(1.05).rounded(-0.72, -0.44, -1.2, 1.5, 0.44, -0.3, 0.38, B, { n: 2 }).loft([[-0.72, 0.5, -0.5], [-0.66, 0.42, 1.2]].map(([x, w, z]) => [[x, -w * 0.8, z], [x + 1.15, -w * 0.8, z], [x + 1.25, 0, z], [x + 1.15, w * 0.8, z], [x, w * 0.8, z]]), B, { crease: 50, end: S.dark }).box(-0.8, -0.5, -1.42, 1.62, 0.5, -1.16, S.rubber).pop(); small(m, () => { for (let i = 0; i < 4; i++) m.beam([0.5, -0.3, -0.2 + i * 0.34], [0.5, 0.3, -0.1 + i * 0.34], 0.08, 0.08, M.paint('sand:4', { kind: 'none' })); }); }),
    PC_PACK: loose((m) => { m.rounded(-1.1, -1.5, -1.9, 1, 1.5, 1.7, 0.6, KHAKI, { n: 2 }); m.rounded(0.8, -1, -1.5, 1.6, 1, 0.2, 0.3, KHAKI, { n: 2 }); m.push().move(0, 0, 2).rotX(RIGHT).cyl(0, 0, -1.7, 1.7, 0.5, 0.5, M.cloth('sand:3.4', { pitch: 1 }), { n: 8 }).pop(); small(m, () => { for (const y of [-0.8, 0.8]) m.pipe([[-1.1, y, 1.4], [-1.7, y, 0.6], [-1.6, y, -1], [-1.1, y, -1.6]], 0.13, LEATHER, { n: 4 }); }); }),
    PC_AMMOBOX: loose((m) => { m.box(-2.2, -0.9, -1.1, 2.2, 0.9, 0.7, GREEN, { bevel: 0.08 }).box(-2.3, -1, 0.7, 2.3, 1, 1.1, GREEN, { bevel: 0.12 }); small(m, () => { G.handle(m, [-0.9, 0, 1.1], [0.9, 0, 1.1], [0, 0, 0.5], S.pipe, 0.12); for (const s of [-1, 1]) m.box(s * 2.2 - 0.14, -0.3, 0.2, s * 2.2 + 0.14, 0.3, 0.9, S.steelDark); for (const s of [-1, 1]) m.box(-1.2, s * 0.9 - 0.04, -0.6, 1.2, s * 0.9 + 0.04, 0, S.yellow); }); }),
    PC_SHELLCASE: loose((m) => shellCase(m, 9)), PC_BRASS: loose((m) => turned(m, [[-0.55, 0.18], [0.3, 0.16], [0.55, 0.11]], S.brass, { n: 5, top: S.dark })),
    PC_MAGAZINE: loose((m) => { sweep(m, rect(0.34, 0.72), 4, (t) => [-1 + 2 * t, 0, (t - 0.5) ** 2 * 0.9, (t - 0.5) * 0.8], S.gun, { seed: 2 }); small(m, () => m.box(-1.16, -0.24, -0.24, -0.98, 0.24, 0.62, S.steelDark)); }),
    PC_SANDBAG: loose((m) => sandbag(m)),
    PC_BONE: loose((m) => { turned(m, [[-1.7, 0.16], [1.7, 0.18]], BONE, { n: 6 }); for (const [x, y] of [[-1.8, 0.2], [-1.8, -0.2], [1.8, 0.24], [1.8, -0.24]]) m.ball(x, y, 0, 0.3, BONE, { n: 6, rows: 4 }); }),
    PC_RIBS: loose((m) => { const FLESH = M.paint('red:2.4', { kind: 'none', gloss: 0.5, grain: 0.4 }); m.pipe([[-2.2, 0, -0.2], [0, 0, 0.1], [2.2, 0, 0]], 0.26, BONE, { n: 5 }); for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const x = -1.6 + i * 0.75, k = 1 - abs(i - 2) * 0.12; m.pipe([[x, 0, 0], [x + 0.1, s * 1.1 * k, -0.1], [x + 0.2, s * 1.4 * k, -0.9], [x + 0.3, s * 0.8 * k, -1.6]], 0.13, BONE, { n: 4 }); } m.push().move(0.2, 0, -0.5).scale(1.5, 0.9, 0.5).ball(0, 0, 0, 1, FLESH, { n: 7, rows: 4 }).pop(); }),
    PC_SKULL: loose((m) => { m.push().scale(1.16, 0.92, 1).ball(0, 0, 0.2, 0.86, BONE, { n: 9, rows: 6 }).pop(); m.box(0.3, -0.42, -0.9, 0.96, 0.42, -0.3, BONE, { bevel: 0.08 }); small(m, () => { for (const s of [1, -1]) m.push().move(0.86, s * 0.34, 0.06).rotY(RIGHT).cyl(0, 0, 0, 0.12, 0.22, 0.2, S.dark, { n: 6 }).pop(); m.box(0.94, -0.3, -0.62, 1, 0.3, -0.56, S.dark); }); }),
};
// These stand on the ground: a rifle with a helmet on it, a cross, sandbags, cases of shells, a burnt frame.
const upright = {
    PC_GRAVE: loose((m) => { m.push().move(0, 0, 4.3).rotY(RIGHT + 0.08), rifle(m, { wood: true }), m.pop(); m.push().move(-0.6, 0, 8.5).rotY(-0.25), helmet(GREEN)(m), m.pop(); m.push().move(0, 0, 0.1).scale(2.6, 2.2, 0.7).ball(0, 0, 0, 1, EARTH, { n: 9, rows: 4 }).pop(); }),
    PC_CROSS: loose((m) => {
        m.push().move(0, 0, 4.7).rotY(-RIGHT + 0.05), plank(m, -5.3, 5, 1, 0.42, 3, OLD, 0.5), m.pop();
        m.push().move(0.38, 0, 7).rotZ(RIGHT).rotY(0.04), plank(m, -2.9, 2.8, 0.9, 0.36, 7, OLD, 0.4), m.pop();
        small(m, () => { for (const z of [6.8, 7.2]) m.push().move(0.56, 0, z).rotY(RIGHT).cyl(0, 0, 0, 0.1, 0.12, 0.1, BARE, { n: 5 }).pop(); m.pipe([[0.6, -0.5, 7.5], [0.65, 0.5, 6.5]], 0.09, M.paint('sand:3.4', { kind: 'none' }), { n: 3 }); });
        m.push().move(0, 0, 0).scale(1.9, 2.4, 0.6).ball(0, 0, 0, 1, EARTH, { n: 9, rows: 4 }).pop();
    }),
    PC_SANDBAGS: loose((m) => { for (const [x, y, z, a, s] of [[-2.6, -1.7, 0.6, 0.1, 1], [2.6, -1.5, 0.6, -0.12, 2], [-2.3, 1.5, 0.6, -0.06, 3], [2.8, 1.6, 0.6, 0.14, 4], [-0.2, -1.2, 1.8, 0.05, 5], [0.4, 1.4, 1.75, 1.2, 6]]) m.push().move(x, y, z).rotZ(a), sandbag(m, s), m.pop(); }),
    PC_SHELLS: loose((m) => { for (const [x, y, z, a, b] of [[-0.6, -1.7, 0.6, 0.12, 0], [0.5, -0.4, 0.6, -0.1, 0], [-0.2, 0.9, 0.6, 0.2, 0], [0.1, 2.2, 0.6, 0.6, 0], [0, -1, 1.55, 0.04, 0], [0.4, 0.3, 1.58, 0.3, 0.05]]) m.push().move(x, y, z).rotZ(a).rotY(b), shellCase(m, 7), m.pop(); }),
    PC_EMBERS: loose((m) => {
        const EMBER = M.make((o, s, t, w, h, X, Y, Z) => { const q = noise3(X * 0.9, Y * 0.9, Z * 0.9); if (q > 0.64) o.index = M.GLOW.fire; else M.set(o, 'soot:2', 0.8 + q * 0.6); }, { edge: 0, kind: 'none', place: true });
        for (const [a, b, z, seed] of [[0.3, 0.06, 0.7, 1], [1.5, 0.1, 1.4, 2], [2.4, -0.08, 0.8, 3], [-0.5, 0.3, 1.9, 4]]) m.push().move((hash(seed, 1) - 0.5) * 2, (hash(seed, 2) - 0.5) * 2, z).rotZ(a).rotY(b), sweep(m, rect(1.1, 1.1), 5, (t) => [-5 + 10 * t, 0, sin(t * 3) * 0.2], seed === 1 ? EMBER : CHAR, { torn: 2, seed }), m.pop();
        m.push().scale(3.4, 3, 0.45).ball(0, 0, 0, 1, EMBER, { n: 9, rows: 4 }).pop();
    }),
};

// ---------------------------------------------------------------- what swims
const ORANGE = M.paint('orange:4.4', { kind: 'none', grain: 0.12 }), ROPE = M.paint('sand:4.4', { kind: 'none', grain: 0.3 });
const sea = {
    PC_RAFT: loose((m) => {
        const TUBE = M.paint('orange:4', { kind: 'none', grain: 0.14 }), path = [[-6, -3.2], [4.6, -3.2], [7, -1.2], [7, 1.2], [4.6, 3.2], [-6, 3.2]], P = path.map(([x, y]) => [x, y, 0]);
        for (let i = 0; i < P.length; i++) { m.rod(P[i], P[(i + 1) % P.length], 1.15, TUBE, { n: 8, ...RING }); m.ball(...P[i], 1.15, TUBE, { n: 8, rows: 5 }); }
        m.box(-5.6, -2.8, -0.6, 5.4, 2.8, -0.3, M.paint('ink:5', { kind: 'none' })); m.push().move(0, 0, 0).rotX(RIGHT).cyl(0, 0, -2.6, 2.6, 0.7, 0.7, TUBE, { n: 8 }).pop();
        small(m, () => { for (const s of [1, -1]) m.pipe([[-5.4, s * 4.35, 0.2], [-2.6, s * 4.4, -0.4], [0, s * 4.35, 0.2], [2.4, s * 4.4, -0.4], [4.4, s * 4.3, 0.2]], 0.12, ROPE, { n: 4 }); });
    }),
    PC_LIFERING: loose((m) => { m.lathe(0, 0, Array.from({ length: 9 }, (_, i) => { const a = (i * TAU) / 8; return [2.3 + 0.72 * cos(a), 0.6 * sin(a)]; }), M.make((o, s, t, w) => M.set(o, M.mod((s / w) * 4, 1) < 0.3 ? 'white:6' : 'orange:4.2'), { edge: 0.3, kind: 'none' }), { n: 20, smooth: true, ...RING }); small(m, () => { for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + 0.5, b = a + TAU / 4 - 0.4, at = (q, r, z) => [cos(q) * r, sin(q) * r, z]; m.pipe([at(a, 3, 0), at(a + 0.4, 3.5, 0.1), at(b - 0.4, 3.5, 0), at(b, 3, 0)], 0.1, ROPE, { n: 4 }); } }); }),
    PC_LIFEJACKET: loose((m) => { for (const s of [1, -1]) m.rounded(-1.9, s * 1.3 - 0.95, -0.5, 1.9, s * 1.3 + 0.95, 0.5, 0.42, ORANGE, { n: 2 }); m.pipe([[1.6, -1.3, 0], [2.6, -1, 0.1], [2.9, 0, 0.2], [2.6, 1, 0.1], [1.6, 1.3, 0]], 0.5, ORANGE, { n: 7 }); small(m, () => { for (const x of [-1, 0.6]) m.box(x - 0.16, -2.4, 0.44, x + 0.16, 2.4, 0.58, M.paint('ink:5', { kind: 'none' })); m.box(0.9, -1.9, 0.46, 1.5, -0.8, 0.56, M.paint('white:6.4', { kind: 'none' })); }); }),
    PC_MATTRESS: loose((m) => { const TICK = M.make((o, s, t, w, h, X, Y) => M.set(o, M.mod(Y, 1.2) < 0.35 ? 'cloth:3.6' : 'white:5'), { kind: 'none', edge: 0.4, place: true }); sweep(m, cutRect(-3.3, -0.55, 3.3, 0.55, 0.3), 6, (t) => { const u = t - 0.5; return [15 * u, 0, u * u * 2.4, u * 0.6]; }, TICK, { crease: 40 }); }),
    PC_OAR: loose((m) => { m.rod([-9, 0, 0], [5, 0, 0], 0.24, BOARD, { n: 6 }); m.loft([[4.4, 0.24, 0.24], [6, 0.6, 0.16], [9, 0.72, 0.1], [9.4, 0.5, 0.08]].map(([x, w, t]) => cutRect(-w, -t, w, t, 0.06).map(([y, z]) => [x, y, z])), M.paint('red:3.8', { kind: 'wood' }), { crease: 40 }); m.rod([-9.4, 0, 0], [-7.6, 0, 0], 0.3, LEATHER, { n: 6 }); }),
    PC_ROPE: loose((m) => { m.pipe([...Array.from({ length: 34 }, (_, i) => { const a = i * 0.55, r = 1.9 + sin(i * 1.7) * 0.18; return [cos(a) * r, sin(a) * r, -0.5 + i * 0.033 + sin(i) * 0.08]; }), [2.8, -1.2, 0.2], [4.6, -1.6, -0.4], [5.8, -0.6, -0.5]], 0.2, ROPE, { n: 5 }); }),
    PC_BUOY: loose((m) => { m.ball(0, 0, 0, 2.6, RED, { n: 14, rows: 8 }); m.lathe(0, 0, [[2.62, -0.4], [2.68, -0.4], [2.68, 0.4], [2.62, 0.4]], M.paint('white:6', { kind: 'metal' }), { n: 14, ...RING }); m.cyl(0, 0, 2.3, 3.1, 0.6, 0.5, S.steelDark, { n: 8 }); small(m, () => { m.push().move(0, 0, 3.1).rotX(RIGHT).torus(0, 0.4, 0, 0.44, 0.13, S.steel, { n: 9, k: 4 }).pop(); m.pipe([[0, 0, -2.5], [0.4, 0, -3.6], [0.1, 0.3, -4.6]], 0.2, RUST, { n: 4 }); }); }),
    PC_PAPER: loose((m) => { const PRINT = M.make((o, s, t, w, h, X, Y) => { M.set(o, 'white:5.6'); if (abs(X) < 1.55 && abs(Y) < 1.05 && abs(Y) > 0.08 && M.mod(X, 0.42) < 0.2) M.set(o, 'cloth:4.4'); if (X < -1.05 && X > -1.55 && abs(Y) < 1) M.set(o, 'gun:3.6'); }, { kind: 'none', edge: 0, place: true }); shard(m, [[-1.8, -1.3], [1.8, -1.3], [1.8, 1.3], [-1.8, 1.3]], 0.08, 7, PRINT, PRINT, { by: 0.1, bend: 0.12 }); }),
    PC_PAPERS: loose((m) => { const PAGE = M.make((o, s, t, w, h) => { M.set(o, 'white:6'); if (M.mod(t, 0.5) < 0.18 && s > 0.2 && s < w - 0.3 && t > 0.3 && t < h - 0.3) M.set(o, 'cloth:4'); }, { kind: 'none', edge: 0 }); for (const [x, y, z, a, b] of [[-1.2, 0.4, 0, 0.3, 0.05], [0.9, -0.8, 0.1, 1.1, -0.08], [0.8, 1.3, -0.1, -0.5, 0.1]]) m.push().move(x, y, z).rotZ(a).rotX(b), m.box(-1.2, -0.85, -0.03, 1.2, 0.85, 0.03, PAGE), m.pop(); }),
    PC_HATCH: loose((m) => { m.lathe(0, 0, [[2.4, -0.3], [2.5, 0.05], [2, 0.42], [0, 0.6]], S.steel, { n: 14, open: true, bottom: S.steelDark }); m.box(-3.2, -0.7, -0.25, -2.1, 0.7, 0.2, RUST); small(m, () => { m.torus(0, 0, 0.95, 0.9, 0.13, S.red, { n: 10, k: 4 }); for (const a of [0, RIGHT]) m.push().rotZ(a).beam([-0.9, 0, 0.95], [0.9, 0, 0.95], 0.14, 0.14, S.red).pop(); m.cyl(0, 0, 0.5, 0.95, 0.18, 0.18, BARE, { n: 6 }); }); }),
};

// ---------------------------------------------------------------- larger things
// Rubble that has come to rest: a mound of small stuff with whole pieces that stick out of it. `parts` = [draw, x, y, z, turn, tip].
function heap(m, [rx, ry, h], seed, mat, parts) {
    const rings = [1, 0.84, 0.56, 0.26].map((q, i) => Array.from({ length: 13 }, (_, k) => { const a = (k * TAU) / 13, r = q * (0.78 + 0.36 * hash(k, i, seed)); return [cos(a) * rx * r, sin(a) * ry * r, [-0.4, 0.3, 0.72, 1][i] * h * (i ? 0.8 + 0.4 * hash(k, i + 4, seed) : 1)]; }));
    m.loft(rings, mat, { crease: 1, start: mat, end: mat });
    for (const [draw, x, y, z, turn = 0, tip = 0, roll = 0] of parts) m.push().move(x, y, z).rotZ(turn).rotY(-tip).rotX(roll), draw(m), m.pop();
}
const RUBBLE = M.make((o, s, t, w, h, X, Y, Z) => { const n = noise3(X / 1.3, Y / 1.3, Z / 1.3), q = hash(floor(X * 1.7), floor(Y * 1.7), floor(Z * 1.7)); M.set(o, q > 0.84 ? 'brick:3.6' : `stone:${2.6 + 1.9 * n}`, q < 0.16 ? 0.78 : 1); if (q > 0.7) M.wear(o, 0.6); }, { place: true, edge: 0.7, kind: 'masonry' });
const BRICKDUST = M.make((o, s, t, w, h, X, Y, Z) => { const n = noise3(X / 1.2, Y / 1.2, Z / 1.2), q = hash(floor(X * 1.8), floor(Y * 1.8), floor(Z * 1.8)); M.set(o, q > 0.8 ? 'stone:4.4' : `brick:${2.6 + 1.9 * n}`, q < 0.16 ? 0.78 : 1); if (q > 0.7) M.wear(o, 0.6); }, { place: true, edge: 0.7, kind: 'masonry' });
const slabOf = (a, b, seed) => (m) => shard(m, [[-a, -b * 0.8], [a * 0.2, -b], [a, -b * 0.6], [a * 0.84, b * 0.7], [0, b], [-a * 0.88, b * 0.74]], 1.1, seed, CAST, CORE, { by: 1.2 });
const lumpOf = (r, seed, flat = false) => (m) => lump(m, [r * 1.2, r, r * 0.72], seed, CORE, { flat, n: 7 });
const bricksOf = (rows, cols, seed) => (m) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (hash(i, j, seed) < 0.86) m.box(-cols + i * 2 + (j & 1) * 0.9, -0.46, j * 0.64, -cols + i * 2 + 1.9 + (j & 1) * 0.9, 0.46, j * 0.64 + 0.56, BRICK); m.box(-cols + 0.6, -0.4, 0.1, cols - 0.6, 0.4, rows * 0.64 - 0.2, MORTAR); };
const girderOf = (l, seed) => (m) => sweep(m, profileI(0.6, 0.9, 0.22), 2, (t) => [-l + 2 * l * t, 0, sin(t * 3) * 0.3], IRON, { torn: 1.2, seed, start: TORN, end: TORN });
const boardOf = (l, seed, mat = OLD) => (m) => plank(m, -l, l, 1.5, 0.3, seed, mat);
const beamOf = (l, seed, mat = POLE) => (m) => sweep(m, rect(1.4, 1.4), 2, (t) => [-l + 2 * l * t, 0, 0], mat, { torn: 2, seed, start: SPLIT, end: SPLIT });
const flesh = (seed, [x, y, z], bone) => loose((m) => {
    const MEAT = M.make((o, s, t, w, h, X, Y, Z) => { const n = noise3(X * 1.6, Y * 1.6, Z * 1.6), q = hash(floor(X * 3), floor(Y * 3), floor(Z * 3)); M.set(o, `red:${1.6 + 2.2 * n}`, q > 0.9 ? 1.4 : 1); }, { edge: 0.5, kind: 'none', gloss: 0.6, place: true });
    lump(m, [x, y, z], seed, MEAT, { n: 7, rows: 3, rough: 0.4 });
    if (bone) m.rod([x * 0.2, 0, 0], [x * 1.7, y * 0.3, z * 0.4], 0.14, BONE, { n: 5, top: M.paint('red:3', { kind: 'none' }) });
});
const large = {
    PC_HEAP_CONCRETE1: loose((m) => heap(m, [9, 7.4, 2.6], 2, RUBBLE, [[slabOf(4.6, 3.2, 21), -3, 1.6, 3, 0.5, 0.42], [slabOf(3.6, 2.6, 22), 4, -1.6, 2.2, 2.2, 0.3], [lumpOf(1.7, 23), 1.4, 3.6, 1.6], [lumpOf(1.2, 24), -5.6, -3, 0.9], [lumpOf(1.4, 25, true), 6.4, 2.8, 0.8], [girderOf(5.2, 26), 0.6, -2.4, 3, -0.6, 0.34], [(q) => { for (const y of [-0.8, 0.6]) rebar(q, [[0, y, 0], [2.4, y, 0.6], [3.6, y * 1.6, 2.2]], 0.15); }, -0.4, 1.8, 3.6, 0.5]])),
    PC_HEAP_CONCRETE2: loose((m) => heap(m, [7.6, 8.2, 2.2], 5, RUBBLE, [[slabOf(4, 3.4, 31), 1.4, 2, 2.4, 1.2, -0.36, 0.2], [lumpOf(2, 32, true), -3.6, -2.4, 1.6, 0.4], [lumpOf(1.3, 33), 4.4, -3.6, 0.9], [lumpOf(1, 34), -5, 3.4, 0.7], [beamOf(5.4, 35), -1, -0.6, 2.6, 2.2, 0.3], [(q) => q.pipe([[-3, 0, 0], [0, 0.2, 0.3], [2.6, 0, 1.4]], 0.45, S.pipe, { n: 7 }), 2.4, -2, 2.4, -0.8]])),
    PC_HEAP_BRICK1: loose((m) => heap(m, [8.4, 7, 2.4], 7, BRICKDUST, [[bricksOf(4, 4, 41), -2.6, 1.4, 1.8, 0.4, 0.3, 0.7], [bricksOf(3, 3, 42), 3.8, -2, 1.7, 2.1, -0.24, -0.5], [boardOf(5.6, 43), 0.8, 2.6, 2.3, -0.5, 0.26], [beamOf(5, 44), -1.6, -2.4, 2, 0.9, 0.3], ...[[-6, -2.4], [6, 2.4], [1.6, -5], [-3, 5], [5.4, -3.8]].map(([x, y], i) => [(q) => q.box(-0.96, -0.46, -0.29, 0.96, 0.46, 0.29, BRICK), x, y, 0.5, i * 1.3, 0.1])])),
    PC_HEAP_BRICK2: loose((m) => heap(m, [7, 7.6, 2], 9, BRICKDUST, [[bricksOf(3, 4, 51), 1.8, 2, 1.6, -0.6, 0.2, 0.9], [lumpOf(1.6, 52, true), -3.4, -1.6, 1.4], [boardOf(5, 53, BOARD), -1, 0.6, 2.2, 1.2, 0.2], [boardOf(4.2, 54), 2.4, -2.6, 1.6, 0.3, -0.24], ...[[-5.4, 2.6], [5, -1.2], [0.6, 5.4], [-1.6, -5]].map(([x, y], i) => [(q) => q.box(-0.96, -0.46, -0.29, 0.96, 0.46, 0.29, BRICK), x, y, 0.45, i * 0.9, -0.1])])),
    PC_HEAP_WOOD: loose((m) => heap(m, [7.4, 6.4, 1.3], 12, speckled('wood', 2.2, 3.8, 1, { kind: 'wood' }), [[boardOf(7, 61), -0.6, 1.4, 1.7, 0.3, 0.14], [boardOf(6, 62, BOARD), 1.6, -1.4, 1.9, -0.9, 0.2], [beamOf(7.4, 63), 0.4, 0.2, 2.2, 1.9, 0.16], [boardOf(5, 64), -2.8, -2, 1.5, 2.5, -0.2], [beamOf(5.4, 65, CHAR), 2.6, 2.6, 1.6, -0.2, 0.22], [boardOf(4.4, 66, SPLIT), 3.8, -2.8, 1.2, 0.8, 0.3]])),
    PC_HEAP_STEEL: loose((m) => heap(m, [7.4, 6.6, 1.1], 15, speckled('gun', 2.6, 4.4, 1.2, { kind: 'metal' }), [[girderOf(7, 71), -0.6, 1, 1.6, 0.4, 0.2], [girderOf(5.6, 72), 1.8, -1.6, 2, -1, 0.26], [(q) => shard(q, [[-4, -2.4], [1, -3], [4.2, -1.6], [3.4, 2.4], [-3.6, 2]], 0.18, 73, M.steel('steel:4.2', { px: 3, py: 3, rivets: false }), TORN, { back: IRON, by: 1.2 }), -3, -1.6, 1.8, 0.8, 0.4], [(q) => q.pipe([[-4, 0, 0], [0, 0.3, 0.4], [3.4, 0, 0.2], [4.4, 0.4, 1.8]], 0.5, S.pipe, { n: 7 }), 1, 2.8, 1.4, 2.6, 0.1], [lumpOf(1.2, 74), 4.8, 1, 0.8]])),
    PC_LIFEBOAT: loose((m) => {
        const HULLPAINT = M.paint('white:5.2', { kind: 'none', grain: 0.1 }), ORANGERIM = M.paint('orange:4.2', { kind: 'none' }), INSIDE = M.paint('cream:4.4', { kind: 'none', grain: 0.16 });
        const wide = (x) => 6 * Math.pow(max(0, 1 - Math.pow(abs(x) / 18.6, 2.7)), 0.55), side = (x, q, z, k = 1) => [x, q * wide(x) * k, z + (abs(x) / 18) ** 3 * 1.5], X = [-18, -15.6, -11, -4, 4, 11, 15.6, 18];
        const row = (x, list) => list.map(([q, z, k]) => side(x, q, z, k));
        const OUT = [[1, 2.8], [0.94, 0.6], [0.6, -2], [0.1, -2.9], [-0.1, -2.9], [-0.6, -2], [-0.94, 0.6], [-1, 2.8]], IN = [[0.9, 2.8], [0.82, 0.8], [0.5, -1.3], [-0.5, -1.3], [-0.82, 0.8], [-0.9, 2.8]];
        m.skin(X.map((x) => row(x, OUT)), HULLPAINT, { closed: false, crease: 40, flip: true }); m.skin(X.map((x) => row(x, IN)), INSIDE, { closed: false, crease: 40 });
        for (const s of [1, -1]) { m.pipe(X.map((x) => side(x, s * 0.96, 2.95)), 0.5, ORANGERIM, { n: 6 }); m.skin([X.map((x) => side(x, s * 0.99, 2.3, 1.02)), X.map((x) => side(x, s * 0.96, 1.1, 1.03))], ORANGERIM, { closed: false, crease: 40, flip: s > 0 }); }
        for (const x of [-11, -4, 3.4, 10.4]) m.box(x - 1.1, -wide(x) * 0.84, 1.3, x + 1.1, wide(x) * 0.84, 1.7, BOARD);
        small(m, () => { for (const s of [1, -1]) m.pipe(X.slice(1, -1).flatMap((x, i) => [side(x, s * 1.06, 1.8), side(x + 2.4, s * 1.06, 0.4 + (i & 1) * 0.3)]), 0.13, ROPE, { n: 3 }); m.rod([-8, 1.6, 1.9], [9, 2.4, 1.9], 0.22, BOARD, { n: 5 }); m.torus(-17.4, 0, 4, 0.7, 0.14, S.steel, { n: 8, k: 4 }); });
    }),
    PC_RAG: loose((m) => rag(m, 3.1, 2.3, 91, KHAKI)), PC_RAG_TEAM: loose((m) => rag(m, 2.8, 2.6, 93, M.cloth('team:4', { fold: 0.16, pitch: 2 }))),
    // Of a parachute that came down: it lies in folds, some air is still below it.
    PC_CLOTH: loose((m) => {
        const SILK = M.make((o, s, t, w, h, X, Y) => { M.set(o, floor((Math.atan2(Y, X) / TAU + 0.5) * 12) % 2 ? 'cream:5.4' : 'white:5.8', 0.86 + noise3(X * 0.5, Y * 0.5, 4) * 0.24); }, { kind: 'none', edge: 0.2, place: true });
        const spokes = 26, reach = (k) => 15 + 5 * noise3(k * 0.6, 1, 2) + (k % 2 ? 1.4 : -1), at = (k, q) => { const a = (k * TAU) / spokes, r = reach(k % spokes) * q; return [cos(a) * r, sin(a) * r * 0.82, max(0.12, (1 - q) * 2.6 * noise3(cos(a) * q * 2 + 5, sin(a) * q * 2 + 5, 7) + (k % 2 ? 0.75 : 0.12) * sin(Math.PI * min(1, q * 1.1)) * (0.6 + noise3(k, q * 3, 9)))]; };
        const rows = [0.02, 0.3, 0.56, 0.8, 1].map((q) => Array.from({ length: spokes }, (_, k) => at(k, q)));
        m.skin(rows, SILK, { crease: 50, flip: true }); m.skin(rows.map((r) => r.map(([x, y, z]) => [x, y, z - 0.1])), SILK, { crease: 50 });
        small(m, () => { for (const k of [2, 9, 15, 21]) { const a = (k * TAU) / spokes, r = reach(k); m.pipe([[cos(a) * r, sin(a) * r * 0.82, 0.2], [cos(a) * (r + 5), sin(a) * r * 0.82 + 1.4, 0.12], [cos(a + 0.2) * (r + 9), sin(a + 0.1) * (r + 6) * 0.82, 0.12]], 0.09, ROPE, { n: 3 }); } });
    }),
    PC_GIB1: flesh(81, [1, 0.8, 0.55], false), PC_GIB2: flesh(83, [1.5, 0.9, 0.7], true), PC_GIB3: flesh(85, [0.7, 0.6, 0.45], false),
};

export const models = { ...steel, ...machines, ...stone, ...wood, ...house, ...nature, ...soldiers, ...upright, ...sea, ...large };
