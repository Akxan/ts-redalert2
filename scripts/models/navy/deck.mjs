// What stands on the decks and hangs on the walls of ships in the scale of life. Places are x, y, z of the foot; `yaw` turns around the upright axis; `side` is the
// direction a wall looks to ('+y', '-x' ... or 'here' = the present frame, see House.on and Hull.on).
//
//   D.rails(m, [[0, 30, 22], [60, 28, 23]], { chains: [2] });      railing along the edge of a deck, its third bay closed by chains only
//   D.door(m, '+y', 12, 28, 22);                                   watertight door in a wall
//
// The numbers behind the comments are triangles core / detail / fine.
import { bore, lod, onto, shell, small, smooth, tiny } from '../lib/gear.mjs';
import { roundRect } from '../lib/Model.mjs';
import { TAU, add, cross, length, lerp, norm, scale, sub } from '../lib/math.mjs';
import { RIGHT, RING, row } from './hull.mjs';
import { G, LAMPS, M, N, S } from './paint.mjs';

const { abs, cos, max, round, sign, sin } = Math, UP = [0, 0, 1];
export const stand = (m, x, y, z, yaw, fn) => { m.push().move(x, y, z); if (yaw) m.rotZ(yaw); fn(); return m.pop(); };
/** Frame whose Z runs along X (or along Y): drums, shafts and wheels lie down in it. */
export const lying = (m, x, y, z, fn, axis = 'x') => { m.push().move(x, y, z); if (axis === 'x') m.rotY(RIGHT); else m.rotX(-RIGHT); fn(); return m.pop(); };
/** Thin bar, bent bar or wire. 0 / 6 / 10 per piece */
export const bar = (m, points, r, mat = N.bare, opt = {}) => small(m, () => m.level(() => m.pipe(points, r, mat, { n: 3, open: true, ...opt }), () => m.pipe(points, r, mat, { n: 5, open: true, ...opt })));
const disc = (r, n, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * TAU; return [r * cos(a), r * sin(a)]; });
const flat = (m, outline, z, mat, up = 1) => m.poly(outline.map(([x, y]) => [x, y, z]), [0, 0, up], mat);
const rect = (w, h, r, n) => (d) => roundRect(-w / 2 - d, -h / 2 - d, w / 2 + d, h / 2 + d, max(0.1, r + d), n);
// Frame on a wall whose foot is at (x, y, z), its middle `up` above it.
const above = (m, side, x, y, z, up, fn) => (side === 'here' ? onto(m, side, x, y + up, z, fn) : onto(m, side, x, y, z + up, fn));
const lift = (points, h) => points.map(([x, y, z]) => [x, y, z + h]);
// Places along a line, at its corners and about `every` apart between them.
export const walk = (line, every) => line.flatMap((a, i) => { const b = line[i + 1]; if (!b) return [a]; const n = max(1, round(length(sub(b, a)) / every)); return row(n, 0, 1 - 1 / n).map((t) => lerp(a, b, t)); });
// Bar of a hand wheel or a rim: ring around Z.
const rim = (m, R, r, mat, z = 0) => m.level(() => m.torus(0, 0, z, R, r, mat, { n: 7, k: 3 }), () => m.torus(0, 0, z, R, r, mat, { n: 12, k: 4 }));

export const D = {
    // ================================================================ edges of decks
    /** Railing along places of the deck: stanchions, a bar on top, wires below it. chains = numbers of the bays that only chains close. 0 / 18 / 48 per bay */
    rails(m, line, { h = 8.4, every = 12, r = 0.17, mat = N.bare, wire = N.wire, chains = [] } = {}) {
        const posts = walk(line, every), runs = [];
        let from = 0;
        for (const bay of [...chains, posts.length - 1]) { if (bay > from) runs.push(posts.slice(from, bay + 1)); from = bay + 1; }
        return small(m, () => {
            m.level(() => {
                for (const p of posts) m.rod(p, add(p, [0, 0, h]), r, mat, { n: 3, ...RING });
                for (const run of runs) for (const [k, q] of [[1, r], [0.5, r * 0.5]]) m.pipe(lift(run, h * k), q, mat, { n: 3, open: true });
            }, () => {
                for (const p of posts) { m.rod(p, add(p, [0, 0, h]), r, mat, { n: 5, ...RING }); m.lathe(p[0], p[1], [[0.5, p[2] - 0.1], [0.4, p[2] + 0.18]], mat, { n: 6, bottom: null }); }
                for (const run of runs) { m.pipe(lift(run, h), r, mat, { n: 5, open: true }); for (const k of [0.36, 0.68]) m.pipe(lift(run, h * k), 0.07, wire, { n: 3, open: true }); }
            });
            for (const bay of chains) for (const k of [0.95, 0.5]) m.cable(...lift([posts[bay], posts[bay + 1]], h * k), 1.5, 0.11, wire, { steps: 4, n: 3 });
        });
    },
    /** Nets around a landing deck, folded down to the outside (out = 1: to the right of the way along the edge). 0 / 14 / 40 per panel */
    nets(m, line, { w = 7, every = 11, out = 1, rise = 0.5 } = {}) {
        const posts = walk(line, every);
        posts.slice(1).forEach((q, i) => {
            const p = posts[i], d = norm(sub(q, p)), o = scale(norm(cross(d, UP)), w * out), a = add(p, scale(d, 0.3)), b = sub(q, scale(d, 0.3)), far = (v) => add(v, add(o, [0, 0, rise]));
            m.detail(() => m.poly([a, b, far(b), far(a)], [-o[0] * rise, -o[1] * rise, w * w], N.net));
            bar(m, [a, far(a), far(b), b], 0.16);
            tiny(m, () => { for (const v of [a, b]) m.box(v[0] - 0.35, v[1] - 0.35, v[2] - 0.5, v[0] + 0.35, v[1] + 0.35, v[2] + 0.25, N.dark); });
        });
        return m;
    },
    /** Thin wall that stands on places of a deck, h high, t thick, with a bar on top: bulwarks, screens, breakwaters. 6 / 12 / 16 per piece */
    screen(m, line, h, mat, { t = 0.3, inner = mat, rim = N.bare } = {}) {
        const out = line.map((p, i) => { const way = (q) => norm(cross(norm(sub(line[Math.min(q + 1, line.length - 1)], line[max(0, Math.min(q, line.length - 2))])), UP)), a = way(max(0, i - 1)), b = way(i), n = norm(add(a, b)); return scale(n, t / 2 / max(0.4, n[0] * a[0] + n[1] * a[1])); });
        const row = (s, up) => line.map(([x, y, z], i) => [x + out[i][0] * s, y + out[i][1] * s, z + up]);
        m.skin([row(1, -0.05), row(1, h), row(-1, h), row(-1, -0.05)], mat, { closed: false, crease: 1, mats: (r) => (r === 2 ? inner : mat) });
        return bar(m, lift(line, h + 0.05), t * 0.9, rim);
    },
    /** Kerb along the edge of a deck or a roof: flat bar on end. 0 / 6 / 6 per piece */
    kerb(m, line, h = 0.7, mat = N.bare, t = 0.2) { return small(m, () => line.slice(1).forEach((b, i) => m.beam(add(line[i], [0, 0, h / 2 - 0.05]), add(b, [0, 0, h / 2 - 0.05]), t, h, mat))); },

    // ================================================================ moorings and anchors
    /** Twin bitts, r = radius of a post; rope = its line lies on them. 0 / 70 / 190, with rope 130 / 400 */
    bitts(m, x, y, z, { yaw = 0, r = 0.95, h = 4, gap = 5, mat = N.black, rope } = {}) {
        return stand(m, x, y, z, yaw, () => small(m, () => {
            m.box(-gap / 2 - 1.6, -1.5, -0.05, gap / 2 + 1.6, 1.5, 0.3, mat);
            for (const s of [-1, 1]) {
                m.level(() => m.lathe(s * gap / 2, 0, [[r, 0.3], [r, h - 0.6], [r * 1.3, h - 0.45], [r * 1.3, h]], mat, { n: 6, bottom: null }), () => m.lathe(s * gap / 2, 0, [[r, 0.3], [r, h - 0.7], [r * 1.35, h - 0.5], [r * 1.35, h - 0.12], [r * 1.1, h]], mat, { n: 11, bottom: null }));
                if (rope) m.level(() => m.lathe(s * gap / 2, 0, [[r, 0.5], [r + 0.4, 0.7], [r + 0.4, 2.2], [r, 2.4]], rope, { n: 6, ...RING }), () => m.lathe(s * gap / 2, 0, [0, 1, 2, 3].flatMap((i) => [[r + 0.08, 0.45 + i * 0.5], [r + 0.4, 0.7 + i * 0.5]]).concat([[r, 2.5]]), rope, { n: 11, ...RING, smooth: true }));
            }
            if (rope) for (const [s, q] of [[1, 0.8], [-1, 1.3], [1, 1.8]]) bar(m, [[-gap / 2, -s * (r + 0.1), q], [gap / 2, s * (r + 0.1), q]], 0.24, rope);
        }));
    },
    /** Rope laid down in rings, R = its radius. 0 / 32 / 150 */
    coil(m, x, y, z, R = 2.3, { mat = N.rope, h = 0.8, end = 1 } = {}) {
        return small(m, () => {
            m.level(() => m.lathe(x, y, [[R, z - 0.05], [R, z + h], [R * 0.4, z + h * 0.8], [R * 0.36, z]], mat, { n: 7, ...RING }), () => m.lathe(x, y, [[R, z - 0.05], [R + 0.06, z + h * 0.45], [R - 0.2, z + h], [R - 0.46, z + h * 0.7], [R - 0.7, z + h], [R - 0.96, z + h * 0.66], [R * 0.42, z + h * 0.9], [R * 0.36, z]], mat, { n: 13, ...RING, smooth: true }));
            tiny(m, () => m.pipe(smooth([[x + R - 0.2, y, z + h], [x + R + 0.4, y + end * 0.8, z + 0.3], [x + R + 0.2, y + end * 2.2, z + 0.2], [x + R + 1.4, y + end * 2.8, z + 0.2]], 3), 0.2, mat, { n: 4 }));
        });
    },
    /** Horn cleat for a thin line. 0 / 10 / 32 */
    cleat(m, x, y, z, { yaw = 0, k = 1, mat = N.bare } = {}) { return stand(m, x, y, z, yaw, () => { m.scale(k); small(m, () => m.level(() => m.box(-1.1, -0.2, 0, 1.1, 0.2, 0.7, mat), () => { for (const s of [-1, 1]) m.box(s * 0.5 - 0.18, -0.16, -0.05, s * 0.5 + 0.18, 0.16, 0.5, mat); m.pipe([[-1.4, 0, 0.72], [-0.6, 0, 0.52], [0.6, 0, 0.52], [1.4, 0, 0.72]], 0.18, mat, { n: 5 }); })); }); },
    /** Fairlead at the edge of a deck: two rollers between horns. 0 / 34 / 130 */
    fairlead(m, x, y, z, { yaw = 0, k = 1, mat = N.black } = {}) {
        return stand(m, x, y, z, yaw, () => { m.scale(k); small(m, () => {
            m.box(-2.4, -0.8, -0.05, 2.4, 0.8, 0.35, mat);
            for (const s of [-1, 1]) { m.extrude('y', [[s * 2.4, 0.3], [s * 2.5, 2.4], [s * 1.5, 2.9], [s * 1.9, 1.8], [s * 1.8, 0.3]], -0.5, 0.5, mat); tiny(m, () => m.lathe(s * 1.1, 0, [[0.62, 0.35], [0.42, 0.9], [0.42, 1.6], [0.62, 2.1]], N.bare, { n: 8, bottom: null })); }
        }); });
    },
    /** Chain along a way: links with holes on two strips that cross each other, w wide. 0 / 8 / 8 per piece */
    chain(m, points, w = 1, mat = N.chain) {
        const side = (i) => { const d = sub(points[Math.min(i + 1, points.length - 1)], points[max(0, i - 1)]); return norm(cross(abs(norm(d)[2]) > 0.95 ? [1, 0, 0] : UP, d)); };
        const strip = (list, of) => m.skin(list.map((p, i) => [-1, 1].map((s) => add(p, scale(of(i), (s * w) / 2)))), mat, { closed: false, crease: 80 });
        const way = (i) => norm(sub(points[Math.min(i + 1, points.length - 1)], points[max(0, i - 1)]));
        return m.detail(() => { strip(points, side); strip([sub(points[0], scale(way(0), 0.72)), ...points.slice(1)], (i) => norm(cross(way(i), side(i)))); });
    },
    /** Stockless anchor drawn up into its hawse pipe, in a frame on the plating. 0 / 90 / 190 */
    anchor(m, k = 1, { mat = N.iron, lip = N.bare } = {}) {
        m.push().scale(k);
        small(m, () => {
            m.round(2.4 * k, (n) => m.lathe(0, 0, [[2.6, -0.5], [2.5, 0.35], [2.1, 0.5], [1.7, 0.2]], lip, { n, ...RING }));
            flat(m, disc(1.8, 8), 0.24, N.hollow);
            m.beam([0, -5.2, 0.8], [0, 0.8, 0.15], 0.8, 0.7, mat);
            m.level(() => m.box(-2.5, -6.2, 0.2, 2.5, -5, 1.5, mat), () => { m.chamfer(-2.5, -6.2, 0.2, 2.5, -5, 1.5, 0.28, mat); lying(m, 0, -5.6, 0.85, () => m.cyl(0, 0, -2.8, 2.8, 0.32, 0.32, lip, { n: 7 })); });
            for (const s of [-1, 1]) m.loft([[[s * 1.1, -5.2, 0.35], [s * 2.4, -5.2, 0.35], [s * 2.4, -5.2, 1.1], [s * 1.1, -5.2, 1.1]], [[s * 1, -2.8, 0.7], [s * 2.5, -2.8, 0.7], [s * 2.4, -2.8, 1.05], [s * 1.1, -2.8, 1.05]], [[s * 1.7, -0.6, 0.95], [s * 1.9, -0.6, 0.95], [s * 1.9, -0.6, 1.1], [s * 1.7, -0.6, 1.1]]], mat, { crease: 40 });
        });
        return m.pop();
    },
    /** Hawse on deck: rim around a dark pipe that swallows a chain. 0 / 40 / 80 */
    hawse(m, x, y, z, r = 1.5, mat = N.bare) { return stand(m, x, y, z, 0, () => small(m, () => { m.round(r, (n) => m.lathe(0, 0, [[r * 1.6, -0.1], [r * 1.5, 0.5], [r * 1.1, 0.7], [r, 0.3]], mat, { n, ...RING })); flat(m, disc(r * 1.05, 8), 0.34, N.hollow); })); },
    /** Anchor windlass, its axis across: two cable lifters at y = lifters, warping heads outside of them, gear box, brake wheels. 0 / 260 / 720 */
    windlass(m, x, y, z, { lifters = 3.4, mat = N.plate('steel:4.4'), drum = N.dark } = {}) {
        return stand(m, x, y, z, 0, () => small(m, () => {
            const a = lifters, end = a + 5;
            m.box(-3.2, -a - 2.4, -0.05, 3.2, a + 2.4, 0.4, mat);
            m.level(() => m.box(-2, -1.6, 0.4, 2, 1.6, 5.2, mat, { bevel: 0.6 }), () => { m.rounded(-2, -1.6, 0.4, 2, 1.6, 5.2, 0.5, mat, { n: 2, edge: 0.4, steps: 1 }); G.studs(m, [-1.5, 0, 5.2], [1.5, 0, 5.2], 4, [0, 0, 1], 0.12, N.bare); });
            lying(m, -2, 0, 3, () => m.round(1.3, (n) => m.lathe(0, 0, [[1.1, -3.8], [1.3, -3.5], [1.3, 0]], drum, { n, open: true })));
            m.both(() => {
                lying(m, 0, 0, 3, () => m.level(
                    () => m.lathe(0, 0, [[2.1, a - 1], [1.45, a - 0.2], [1.45, a + 0.2], [2.1, a + 1], [0.6, a + 1], [0.6, a + 2], [1.6, a + 2.3], [1, a + 3.3], [1, a + 4.1], [1.5, end]], drum, { n: 7, bottom: null }),
                    () => m.lathe(0, 0, [[0.6, 1.6], [0.6, a - 1], [2.1, a - 1], [2.1, a - 0.75], [1.4, a - 0.25], [1.4, a + 0.25], [2.1, a + 0.75], [2.1, a + 1], [0.6, a + 1], [0.6, a + 2], [1.6, a + 2.1], [1.6, a + 2.4], [1.05, a + 3], [1, a + 4.1], [1.5, a + 4.7], [1.4, end]], drum, { n: 12, bottom: null })), 'y');
                m.box(-1.1, a + 1.2, 0.4, 1.1, a + 1.9, 4, mat, { bevel: 0.5 });
                // Brake wheel on its spindle
                m.push().move(-2.7, a, 3.9).rotY(-0.7);
                rim(m, 1.15, 0.14, N.red);
                tiny(m, () => { m.rod([0, 0, -2.6], [0, 0, 0.2], 0.16, N.bare, { n: 5 }); for (const k of [0, 1]) m.push().rotZ(k * RIGHT).box(-1.1, -0.1, -0.08, 1.1, 0.1, 0.08, N.red).pop(); });
                m.pop();
            });
        }));
    },

    // ================================================================ safety and work
    /** Life raft in its canister on a cradle, lying along X. 0 / 84 / 230 */
    raft(m, x, y, z, { yaw = 0, l = 10.4, r = 2.6, mat = N.white, frame = N.dark } = {}) {
        return stand(m, x, y, z, yaw, () => small(m, () => {
            lying(m, -l / 2, 0, r + 0.9, () => m.level(() => m.lathe(0, 0, [[r * 0.72, 0], [r, 0.8], [r, l - 0.8], [r * 0.72, l]], mat, { n: 8 }), () => {
                m.lathe(0, 0, [[r * 0.66, 0], [r * 0.94, 0.35], [r, 1], [r, l - 1], [r * 0.94, l - 0.35], [r * 0.66, l]], mat, { n: 14, smooth: true });
                for (const q of [0.24, 0.76]) m.lathe(0, 0, [[r + 0.08, l * q - 0.3], [r + 0.08, l * q + 0.3]], N.dark, { n: 14, ...RING });
                m.lathe(0, 0, [[r + 0.02, l / 2 - 0.18], [r + 0.16, l / 2 - 0.1], [r + 0.16, l / 2 + 0.1], [r + 0.02, l / 2 + 0.18]], mat, { n: 14, ...RING });
            }));
            for (const s of [-1, 1]) m.extrude('x', [[-r - 0.3, -0.05], [r + 0.3, -0.05], [r + 0.3, 1.6], [r * 0.7, 1.5], [0, 1], [-r * 0.7, 1.5], [-r - 0.3, 1.6]], s * l * 0.26 - 0.25, s * l * 0.26 + 0.25, frame);
            tiny(m, () => m.both(() => G.marking(m, '+y', 0, r, r + 0.9, 0.9, { text: 'RAFT', color: 'ink:4', lift: 0.08 })));
        }));
    },
    /** Life ring on a wall or a railing. 0 / 48 / 170 */
    buoy(m, side, x, y, z, { R = 2.3, r = 0.55, colour = N.orange } = {}) {
        const ring = (n, k) => m.skin(row(n + 1, 0, TAU).map((a) => row(k + 1, 0, TAU).slice(0, k).map((b) => { const q = R + r * cos(b); return [q * cos(a), q * sin(a), r * sin(b) * 0.9]; })), colour, { crease: 80, flip: true, mats: (i) => (i % (n / 4) === 0 ? N.white : colour) });
        return onto(m, side, x, y, z, () => small(m, () => {
            m.push().rotZ(TAU / 16);
            m.move(0, 0, r * 0.9);
            m.level(() => ring(8, 3), () => ring(16, 5));
            m.pop();
            tiny(m, () => { m.box(-0.5, R - 0.2, -0.05, 0.5, R + 0.8, 0.3, N.bare); m.pipe(row(9, 0.3, TAU - 0.3).map((a, i) => { const q = R + r + (i & 1 ? 0.35 : 0.05); return [q * sin(a), q * cos(a), r * 0.9]; }), 0.08, N.rope, { n: 3 }); });
        }));
    },
    /** Reel with a hose on a wall, seen from its end. 0 / 40 / 110 */
    reel(m, side, x, y, z, r = 2.7) {
        return onto(m, side, x, y, z, () => small(m, () => {
            m.box(-0.5, -r - 0.8, -0.05, 0.5, r * 0.2, 0.5, N.red);
            m.round(r, (n) => m.lathe(0, 0, [[r * 0.94, 0.5], [r, 0.6], [r, 0.8], [r * 0.8, 0.9], [r * 0.8, 1.7], [r, 1.8], [r, 2]], N.red, { n, open: true, bands: [N.red, N.red, N.red, N.rope, N.red, N.red] }));
            m.texels(8, () => m.poly([[-r, -r, 2.02], [r, -r, 2.02], [r, r, 2.02], [-r, r, 2.02]], [0, 0, 1], N.hoseEnd, [[0, 0], [2 * r, 0], [2 * r, 2 * r], [0, 2 * r]], [2 * r, 2 * r]));
            tiny(m, () => { m.pipe(smooth([[r * 0.8, -0.4, 1.3], [r * 0.9, -r * 0.9, 1.4], [r * 0.5, -r * 1.25, 1], [r * 0.1, -r * 1.1, 0.5]], 3), 0.22, N.rope, { n: 5 }); m.rod([r * 0.1, -r * 1.1, 0.5], [-r * 0.5, -r * 1.02, 0.4], 0.26, N.brass, { n: 6, r1: 0.14 }); });
        }));
    },
    /** Chest on deck with lids. 0 / 24 / 100 */
    locker(m, x0, y0, z0, x1, y1, z1, { mat = N.white, lids = 1, way = 1 } = {}) {
        const w = (x1 - x0) / lids;
        return small(m, () => {
            m.box(x0 + 0.2, y0 + 0.2, z0 - 0.05, x1 - 0.2, y1 - 0.2, z1 - 0.3, mat);
            for (let i = 0; i < lids; i++) {
                const a = x0 + w * i, b = a + w;
                m.box(a + 0.06, y0, z1 - 0.4, b - 0.06, y1, z1, mat, { bevel: 0.2 });
                tiny(m, () => { const y = way > 0 ? y1 : y0, back = way > 0 ? y0 : y1; G.handle(m, [a + w / 2 - 0.6, y, z1 - 0.8], [a + w / 2 + 0.6, y, z1 - 0.8], [0, way * 0.35, 0], N.bare, 0.09); for (const q of [0.22, 0.78]) m.rod([a + w * q - 0.4, back, z1 - 0.3], [a + w * q + 0.4, back, z1 - 0.3], 0.16, N.dark, { n: 5 }); });
            }
        });
    },
    /** Ventilator with a flat round hood. 0 / 60 / 170 */
    mushroom(m, x, y, z, r = 1.8, h = 4.6, mat = N.white) {
        return small(m, () => m.level(() => m.lathe(x, y, [[r * 0.66, z - 0.05], [r * 0.66, z + h - 1.5], [r, z + h - 1.5], [r, z + h - 0.8], [r * 0.55, z + h]], mat, { n: 8, bottom: null, bands: [mat, N.gloom] }),
            () => m.lathe(x, y, [[r * 0.95, z - 0.05], [r * 0.95, z + 0.25], [r * 0.66, z + 0.3], [r * 0.66, z + h - 1.3], [r * 0.96, z + h - 1.5], [r, z + h - 1.5], [r, z + h - 0.9], [r * 0.78, z + h - 0.3], [r * 0.4, z + h]], mat, { n: 13, bottom: null, bands: [N.bare, N.bare, mat, N.gloom] })));
    },
    /** Air pipe with its mouth bent down. 0 / 40 / 90 */
    gooseneck(m, x, y, z, h = 5, { yaw = 0, r = 0.55, mat = N.white } = {}) {
        const c = r * 2.6, way = (n) => [[0, 0, -0.1], ...row(n, 0, Math.PI).map((a) => [c - c * cos(a), 0, h - c + c * sin(a)]), [2 * c, 0, h - c - r * 1.4]];
        return stand(m, x, y, z, yaw, () => small(m, () => { m.level(() => m.pipe(way(4), r, mat, { n: 5, open: true }), () => { m.pipe(way(6), r, mat, { n: 8, open: true }); m.lathe(0, 0, [[r * 1.9, -0.05], [r * 1.8, 0.2]], N.bare, { n: 8, bottom: null }); }); m.push().move(2 * c, 0, h - c - r * 1.4); flat(m, disc(r * 0.98, 6), 0.05, N.hollow, -1); m.pop(); }));
    },
    /** Old ventilator: pipe that opens like a horn towards yaw, red inside. 0 / 110 / 230 */
    cowl(m, x, y, z, r = 1.6, h = 7, { yaw = 0, mat = N.white, inside = N.red } = {}) {
        const line = [[0, 0, -0.05, r, 0], [0, 0, h - r * 1.8, r, 0], [r * 0.3, 0, h - r * 0.7, r * 1.15, 0.5], [r * 1.1, 0, h, r * 1.45, 1.1], [r * 1.9, 0, h + r * 0.1, r * 1.8, 1.45]];
        const ring = (n, [a, , c, q, t], d = 0) => disc(1, n).map(([u, v]) => { const R = q - d; return [a + u * R * cos(t), v * R, c - u * R * sin(t)]; });
        return stand(m, x, y, z, yaw, () => small(m, () => m.round(r * 1.4, (n) => {
            m.loft(line.map((p) => ring(n, p)), mat, { caps: false, crease: 60 });
            m.skin(line.slice(1).reverse().map((p) => ring(n, p, 0.12)), inside, { crease: 60 });
            m.loft([ring(n, line.at(-1)), ring(n, line.at(-1), 0.13)], N.bare, { caps: false });
            flat(m, disc(r, n), h - r * 1.8, N.hollow);
        })));
    },
    /** Round deck hatch, closed: coaming, lid and hand wheel. 0 / 50 / 170 */
    scuttle(m, x, y, z, r = 2.6, { mat = N.dark, wheel = N.bare } = {}) {
        return stand(m, x, y, z, 0, () => small(m, () => {
            m.level(() => m.lathe(0, 0, [[r * 1.05, -0.05], [r, 0.9], [r * 0.7, 1.15]], mat, { n: 8, bottom: null }), () => { m.lathe(0, 0, [[r * 1.12, -0.05], [r, 0.12], [r, 0.7], [r * 1.05, 0.75], [r * 1.05, 0.95], [r * 0.7, 1.18]], mat, { n: 15, bottom: null }); m.box(-r * 1.2, -0.5, 0.2, -r * 0.8, 0.5, 1.1, mat); });
            m.push().move(0, 0, 1.75); rim(m, r * 0.42, 0.13, wheel); tiny(m, () => { m.rod([0, 0, -0.7], [0, 0, 0.1], 0.16, wheel, { n: 5 }); for (const k of [0, 1]) m.push().rotZ(k * RIGHT).box(-r * 0.4, -0.08, -0.08, r * 0.4, 0.08, 0.08, wheel).pop(); }); m.pop();
        }));
    },
    /** Steep stairs from (x, y, z0) up to z1 that climb towards yaw, with handrails that go on over the upper deck. 0 / 120 / 330 */
    stairs(m, x, y, z0, z1, { yaw = 0, w = 5.6, slope = 0.6, mat = N.bare, rail = N.bare, up = 7.6 } = {}) {
        const H = z1 - z0, run = H * slope, n = round(H / 1.9), step = (i) => [run * i / n, H * i / n];
        return stand(m, x, y, z0, yaw, () => small(m, () => {
            for (const s of [-1, 1]) {
                m.beam([-0.2, s * w / 2, 0], [run, s * w / 2, H], 0.26, 1.5, mat);
                bar(m, [[-0.4, s * w / 2, up * 0.86], [run + 0.6, s * w / 2, H + up], [run + 3, s * w / 2, H + up], [run + 3, s * w / 2, H - 0.05]], 0.17, rail);
                for (const i of [0.6, n * 0.52]) { const [a, b] = step(i); bar(m, [[a, s * w / 2, b], [a - 0.5, s * w / 2, b + up * 0.94]], 0.15, rail); }
            }
            m.level(() => { for (let i = 1; i < n; i++) { const [a, b] = step(i); m.box(a - 0.8, -w / 2, b - 0.2, a + 0.9, w / 2, b, mat, { skip: '+y -y' }); } }, () => { for (let i = 1; i < n; i++) { const [a, b] = step(i); m.box(a - 0.8, -w / 2, b - 0.16, a + 0.9, w / 2, b, mat); m.box(a - 0.86, -w / 2 + 0.3, b - 0.03, a - 0.55, w / 2 - 0.3, b + 0.08, N.yellow); } });
        }));
    },

    // ================================================================ in walls
    /** Watertight door, closed: frame, leaf with rounded corners, dogs, hinges, hand wheel; z = deck in front of it. 0 / 34 / 220 */
    door(m, side, x, y, z, { w = 6.8, h = 15.2, sill = 1.4, mat = N.white, frame = N.bare, hinge = 1, port = false } = {}) {
        return above(m, side, x, y, z, sill + h / 2, () => small(m, () => {
            const far = rect(w, h, 1.3, 1), near = rect(w, h, 1.3, 2);
            m.level(() => { shell(m, far, [[0.5, 0], [0.4, 0.3], [-0.1, 0.34]], frame, { mats: (i) => (i ? mat : frame) }); flat(m, far(-0.1), 0.34, mat); }, () => {
                shell(m, near, [[0.6, -0.05], [0.55, 0.24], [0.12, 0.24], [0.1, 0.12]], frame);
                shell(m, near, [[-0.05, 0.12], [-0.08, 0.5], [-0.3, 0.6]], mat);
                flat(m, near(-0.3), 0.6, mat);
                for (const [a, b, t] of [[-w / 2, h * 0.3, 0], [-w / 2, -h * 0.3, 0], [w / 2, h * 0.3, 0], [w / 2, -h * 0.3, 0], [0, h / 2, 1], [0, -h / 2, 1]]) { m.push().move(a, b, 0.6).rotZ(t * RIGHT + 0.3); m.box(-0.75, -0.16, -0.4, 0.75, 0.16, 0.22, frame, { bottom: frame }); m.pop(); }
                for (const s of [-1, 1]) m.rod([hinge * (w / 2 + 0.25), s * h * 0.38 - 0.7, 0.42], [hinge * (w / 2 + 0.25), s * h * 0.38 + 0.7, 0.42], 0.26, frame, { n: 6 });
            });
            m.push().move(-hinge * w * 0.12, 0, 0.95); rim(m, 1.05, 0.13, frame); tiny(m, () => { m.rod([0, 0, -0.4], [0, 0, 0.05], 0.18, frame, { n: 5 }); m.box(-1, -0.1, -0.06, 1, 0.1, 0.06, frame); }); m.pop();
            if (port) D.port(m, 'here', 0, h * 0.27, 0.6, { r: 0.95 });
        }));
    },
    /**
     * Door that stands open with a lit passage behind it, `deep` into the ship, hinged on the left (hinge = -1) or the right for who looks at it.
     * 0 / 70 / 170
     */
    passage(m, side, x, y, z, { w = 6.8, h = 15.2, sill = 1.4, deep = 9, hinge = -1, angle = 1.9, mat = N.white, frame = N.bare, lamp = S.warm, inside = N.inside, end = N.litRoom } = {}) {
        return above(m, side, x, y, z, sill + h / 2, () => {
            const near = rect(w, h, 1.3, 2);
            m.detail(() => bore(m, near(0), -0.9, 0.3));
            small(m, () => {
                shell(m, near, [[0.6, -0.05], [0.55, 0.24], [0, 0.24], [0, -0.9]], frame);
                // The passage: four walls and its end
                const a = w / 2 + 1.4, b = h / 2 + 1.2, c = -h / 2 - sill + 0.2, wall = (pts, n, q) => m.poly(pts, n, q);
                wall([[-a, c, -deep], [a, c, -deep], [a, b, -deep], [-a, b, -deep]], [0, 0, 1], end);
                wall([[-a, c, -0.6], [a, c, -0.6], [a, c, -deep], [-a, c, -deep]], [0, 1, 0], N.dark);
                wall([[-a, b, -0.6], [a, b, -0.6], [a, b, -deep], [-a, b, -deep]], [0, -1, 0], inside);
                for (const s of [-1, 1]) wall([[s * a, c, -0.6], [s * a, c, -deep], [s * a, b, -deep], [s * a, b, -0.6]], [-s, 0, 0], inside);
                m.box(-1.5, b - 0.6, -deep * 0.62, 1.5, b, -deep * 0.38, lamp);
                m.box(-a, b - 2.6, -deep, a, b - 2, -deep + 0.6, N.red);
                // The leaf, seen from both sides
                m.push().move(hinge * (w / 2 + 0.3), 0, 0.5).rotY(hinge * angle).move(-hinge * (w / 2 + 0.3), 0, 0);
                m.level(() => m.box(-w / 2, -h / 2, -0.22, w / 2, h / 2, 0.22, mat), () => { shell(m, near, [[-0.25, -0.24], [0, -0.14], [0, 0.14], [-0.25, 0.24]], mat); flat(m, near(-0.25), 0.24, mat); flat(m, near(-0.25), -0.24, mat, -1); });
                for (const s of [-1, 1]) { m.push().move(-hinge * w * 0.12, 0, s * 0.55); rim(m, 1, 0.13, frame); tiny(m, () => m.box(-1, -0.1, -0.06, 1, 0.1, 0.06, frame)); m.pop(); }
                m.pop();
                for (const s of [-1, 1]) m.rod([hinge * (w / 2 + 0.3), s * h * 0.36 - 0.8, 0.4], [hinge * (w / 2 + 0.3), s * h * 0.36 + 0.8, 0.4], 0.34, frame, { n: 5 });
            });
        });
    },
    /** Round window with a thick rim and a lip against the rain; lit = somebody is in, flat = only painted. 0 / 2 / 66 */
    port(m, side, x, y, z, { r = 1.5, lit = false, flat: painted = false, mat = N.bare } = {}) {
        const R = r * 1.3, picture = () => m.texels(5, () => m.poly([[-R, -R, 0.12], [R, -R, 0.12], [R, R, 0.12], [-R, R, 0.12]], [0, 0, 1], lit ? N.portLit : N.port, [[0, 0], [2 * R, 0], [2 * R, 2 * R], [0, 2 * R]], [2 * R, 2 * R]));
        return onto(m, side, x, y, z, () => small(m, () => m.level(picture, painted ? picture : () => {
            m.lathe(0, 0, [[R, -0.05], [r * 1.12, 0.34], [r, 0.08]], mat, { n: 10, ...RING });
            flat(m, disc(r * 1.02, 10), 0.12, lit ? S.warm : S.optic);
            const lip = (q, d) => row(5, 0.4, Math.PI - 0.4).map((a) => [cos(a) * q, sin(a) * q, d]);
            m.skin([lip(R * 1.16, -0.05), lip(R * 1.2, 0.6), lip(R * 1.02, 0.1)], mat, { closed: false, crease: 60 });
        })));
    },
    /** Lamp in a cage on a wall. 0 / 22 / 80 */
    wallLamp(m, side, x, y, z, { r = 0.6, lens = S.warm } = {}) { return onto(m, side, x, y, z, () => small(m, () => { m.round(r, (n) => m.lathe(0, 0, [[r * 1.35, -0.05], [r * 1.35, 0.3], [r, 0.32], [r, 0.8], [r * 0.6, 1.15]], N.bare, { n, bottom: null, bands: [N.bare, N.bare, lens, lens], top: lens })); tiny(m, () => { for (const k of [0, 1]) m.push().rotZ(k * RIGHT).pipe([[-r * 1.2, 0, 0.3], [-r * 1.1, 0, 1.05], [0, 0, 1.36], [r * 1.1, 0, 1.05], [r * 1.2, 0, 0.3]], 0.06, N.bare, { n: 3 }).pop(); }); })); },
    /** Navigation light in its box, on the right side green, on the left red, white at the stern and on the mast. 0 / 20 / 60 */
    light(m, side, x, y, z, colour = 'white', k = 1) { return onto(m, side, x, y, z, () => { m.scale(k); small(m, () => { m.box(-0.9, -1, -0.05, 0.9, 1, 0.5, N.black); m.round(0.62, (n) => m.lathe(0, 0, [[0.66, 0.5], [0.66, 1], [0.4, 1.35]], LAMPS[colour], { n, bottom: null, top: LAMPS[colour] })); tiny(m, () => m.box(-1, 0.95, -0.05, 1, 1.15, 1.6, N.black)); }); m.point('lamp', 0, 0, 1.35); }); },

    /** Slats before an opening for air in a wall, w x h. 2 / 14 / 60 */
    louvre(m, side, x, y, z, w, h, { mat = N.bare } = {}) {
        return onto(m, side, x, y, z, () => m.oneSided(() => {
            const sheet = (paint, d) => m.poly([[-w / 2, -h / 2, d], [w / 2, -h / 2, d], [w / 2, h / 2, d], [-w / 2, h / 2, d]], [0, 0, 1], paint);
            m.core(() => sheet(N.gloom, 0.1));
            m.detail(() => m.level(() => sheet(N.slats, 0.12), () => { sheet(N.gloom, 0.1); const n = round(h / 1.1); for (let i = 0; i < n; i++) { const v = -h / 2 + ((i + 0.2) * h) / n; m.poly([[-w / 2, v, 0.55], [w / 2, v, 0.55], [w / 2, v + 0.75, 0.12], [-w / 2, v + 0.75, 0.12]], [0, 0.5, 0.8], mat); } }));
            small(m, () => { for (const [a, b, c, d] of [[-w / 2, -h / 2, w / 2, -h / 2], [w / 2, h / 2, -w / 2, h / 2], [w / 2, -h / 2, w / 2, h / 2], [-w / 2, h / 2, -w / 2, -h / 2]]) m.poly([[a, b, 0.6], [c, d, 0.6], [c + sign(c) * 0.4, d + sign(d) * 0.4, 0.6], [a + sign(a) * 0.4, b + sign(b) * 0.4, 0.6]], [0, 0, 1], mat); });
        }));
    },

    // ================================================================ lamps, radar, aerials
    /** Searchlight on a post; shutter = a signal lamp with slats. 0 / 70 / 170 */
    searchlight(m, x, y, z, { yaw = 0, tilt = 0, r = 1.7, h = 5, mat = N.white, shutter = false } = {}) {
        return stand(m, x, y, z, yaw, () => small(m, () => {
            m.level(() => m.rod([0, 0, -0.05], [0, 0, h - r - 0.5], 0.4, mat, { n: 5, ...RING }), () => m.lathe(0, 0, [[1.1, -0.05], [1, 0.2], [0.42, 0.4], [0.42, h - r - 0.6]], mat, { n: 9, bottom: null }));
            m.extrude('x', [[-r - 0.5, h + 0.3], [-r - 0.5, h - r], [-r * 0.4, h - r - 0.6], [r * 0.4, h - r - 0.6], [r + 0.5, h - r], [r + 0.5, h + 0.3], [r + 0.25, h + 0.3], [r + 0.25, h - r + 0.2], [r * 0.3, h - r - 0.3], [-r * 0.3, h - r - 0.3], [-r - 0.25, h - r + 0.2], [-r - 0.25, h + 0.3]], -0.3, 0.3, N.dark);
            m.push().move(0, 0, h).rotY(RIGHT - tilt);
            m.round(r, (n) => m.lathe(0, 0, [[r * 0.4, -r * 1.05], [r * 0.85, -r * 0.7], [r, -r * 0.2], [r, r * 0.75], [r * 1.08, r * 0.8], [r * 1.08, r], [r * 0.92, r]], mat, { n, open: true }));
            flat(m, disc(r * 0.95, 10), r * 0.92, shutter ? N.shutter : S.lens);
            m.pop();
        }));
    },
    /** Dome over an aerial, on a foot. 0 / 100 / 240 */
    dome(m, x, y, z, r = 3.4, h = 2, mat = N.white) { return lod(m, () => m.lathe(x, y, [[r * 0.5, z - 0.05], [r, z + h + r * 0.55], [r * 0.7, z + h + r * 1.5]], mat, { n: 6 }), ...[[9, 4], [16, 6]].map(([n, k]) => () => m.oneSided(() => m.lathe(x, y, [[r * 0.6, z - 0.05], [r * 0.52, z + h], ...row(k + 1, -0.9, RIGHT).map((a) => [a > 1.57 ? 0 : r * cos(a), z + h + r * 0.78 + r * sin(a)])], mat, { n, smooth: true, bottom: null, bands: [N.bare] })))); },
    /** Navigation radar: a bar that turns on its gear box, as the part and animation `name`. 0 / 44 / 130 */
    radarBar(m, name, x, y, z, l = 16, { turnsPerSecond = 0.55, mat = N.white, foot = 1.8 } = {}) {
        const home = m.now;
        small(m, () => { m.box(x - 1.5, y - 1.3, z - 0.05, x + 1.5, y + 1.3, z + foot, mat, { bevel: 0.4 }); m.cyl(x, y, z + foot - 0.1, z + foot + 0.5, 0.6, 0.6, N.bare, { n: 7, bottom: null }); });
        m.part(name, { parent: m.parts[home].name, pivot: [x, y, z + foot + 0.5] });
        small(m, () => { m.level(() => m.box(x - 0.7, y - l / 2, z + foot + 0.5, x + 0.8, y + l / 2, z + foot + 1.8, mat), () => { m.chamfer(x - 0.7, y - l / 2, z + foot + 0.5, x + 0.8, y + l / 2, z + foot + 1.8, 0.3, mat); m.box(x + 0.7, y - l / 2 + 0.5, z + foot + 0.75, x + 0.95, y + l / 2 - 0.5, z + foot + 1.5, N.dark); }); });
        m.now = home;
        return m.anim(name, { kind: 'spin', part: name, axis: UP, turnsPerSecond });
    },
    /** Search radar: bent lattice w wide and h high with its feed in front, turning around (x, y). 0 / 120 / 300 */
    radarDish(m, name, x, y, z, { w = 22, h = 9, turnsPerSecond = 0.28, mat = N.bare, foot = 2.4, tilt = 0.12 } = {}) {
        const home = m.now, at = (u, v) => [-2.4 + (u * u) * w * 0.13 + v * h * tilt - (1 - v * v) * 0.7, (u * w) / 2, (v * h) / 2];
        small(m, () => m.round(1.4, (n) => m.lathe(x, y, [[1.7, z - 0.05], [1.4, z + foot]], N.white, { n, bottom: null })));
        m.part(name, { parent: m.parts[home].name, pivot: [x, y, z + foot] });
        m.push().move(x, y, z + foot + h / 2 + 0.4);
        const net = (n) => m.skin([-1, 0, 1].map((v) => row(n, -1, 1).map((u) => at(u, v * (1 - 0.16 * abs(u) ** 3)))), N.lattice, { closed: false, crease: 60 });
        m.core(() => m.skin([-1, 1].map((v) => [-1, 0, 1].map((u) => at(u, v))), N.lattice, { closed: false }));
        m.detail(() => m.level(() => net(5), () => net(9)));
        bar(m, [...row(7, -1, 1).map((u) => at(u, 1 - 0.16 * abs(u) ** 3)), ...row(7, 1, -1).map((u) => at(u, -1 + 0.16 * abs(u) ** 3)), at(-1, 0.84)], 0.22, mat);
        small(m, () => {
            m.box(-1.4, -1.6, -h / 2 - 0.5, 1.6, 1.6, -h / 2 + 1.1, mat, { bevel: 0.3 });
            bar(m, [[0.6, 0, -h / 2 + 1], [w * 0.3, 0, -h * 0.22], [w * 0.3, 0, 0]], 0.26, mat);
            m.box(w * 0.3 - 0.5, -1.1, -0.7, w * 0.3 + 0.5, 1.1, 0.7, N.dark);
            for (const s of [-1, 1]) bar(m, [[-0.8, s * 1.3, -h / 2 + 1], at(s * 0.52, 0)], 0.2, mat);
        });
        m.pop();
        m.now = home;
        return m.anim(name, { kind: 'spin', part: name, axis: UP, turnsPerSecond });
    },
    /** Whip aerial on an insulator. 0 / 14 / 44 */
    whip(m, x, y, z, h = 24, { lean = [0, 0], mat = N.white } = {}) { return small(m, () => { m.round(0.4, (n) => m.lathe(x, y, [[0.55, z - 0.05], [0.4, z + 0.5], [0.5, z + 0.8], [0.32, z + 1.8]], N.dark, { n: n > 6 ? 7 : 4, bottom: null })); bar(m, [[x, y, z + 1.6], [x + lean[0] * 0.4, y + lean[1] * 0.4, z + h * 0.55], [x + lean[0], y + lean[1], z + h]], 0.15, mat, { r1: 0.05 }); }); },
    /** Flag on a staff at (x, y, z), h high; the cloth hangs away from the bow. 0 / 60 / 90 */
    ensign(m, x, y, z, h = 18, { w = 11, high = 7, lean = -1.6, cloth = N.teamCloth, mat = N.bare, yaw = Math.PI } = {}) {
        bar(m, [[x, y, z - 0.05], [x + lean, y, z + h]], 0.2, mat);
        tiny(m, () => m.ball(x + lean, y, z + h + 0.3, 0.42, N.brass, { n: 7, rows: 4 }));
        return m.detail(() => stand(m, x + lean * 0.96, y, z + h * 0.95, yaw, () => m.flag(0.2, 0, 0, w, high, cloth, { waves: 1.1, depth: 1.2, steps: 5 })));
    },
    /** Signal flags one below the other on a line from a to b. 0 / 12 / 12 each */
    signals(m, a, b, cloths, { size = 3.4 } = {}) {
        const l = length(sub(b, a)), d = scale(sub(b, a), 1 / l);
        bar(m, [a, b], 0.06, N.rope);
        return m.detail(() => cloths.forEach((cloth, i) => { const [x, y, z] = add(a, scale(d, l * 0.14 + i * size * 1.24)); m.push().move(x, y, z).rotZ(Math.PI); m.flag(0.1, 0, 0, size * 1.25, size, cloth, { waves: 0.8, depth: 0.5, steps: 2 }); m.pop(); }));
    },

    // ================================================================ boats and cranes
    /** Boat with an air-filled rim, console, seats and outboard motor, 40 long, on chocks. 0 / 330 / 760 */
    boat(m, x, y, z, { yaw = 0, rim: tube = N.plate('gun:4.4', { kind: 'none', surface: 'rubber' }), hull = N.plate('steel:4.4'), chocks = true } = {}) {
        const half = [[-19, 5.6, 4.6], [-6, 5.8, 4.7], [6, 5.6, 4.9], [13, 4.2, 5.4], [17.4, 2, 6]], way = [...half, [18.8, 0, 6.2], ...half.map(([a, b, c]) => [a, -b, c]).reverse()];
        return stand(m, x, y, z, yaw, () => small(m, () => {
            m.level(() => m.pipe(way, 1.9, tube, { n: 5 }), () => { m.pipe(smooth(way, 2), 1.9, tube, { n: 8 }); m.pipe(way.map(([a, b, c]) => [a, b * 1.34, c + 0.4]), 0.12, N.rope, { n: 3 }); });
            // Bottom with its keel, floor, transom
            m.both(() => m.skin([[[-17, 0, 1.2], [6, 0, 1.2], [14, 0, 2.6], [18, 0, 5]], [[-17, 5, 3.4], [6, 4.8, 3.6], [13, 3.4, 4.4], [18, 0, 5.4]]], hull, { closed: false, crease: 50, flip: true }));
            m.poly([[-17, -4.6, 4.2], [12, -3.4, 4.2], [15, 0, 4.4], [12, 3.4, 4.2], [-17, 4.6, 4.2]], [0, 0, 1], N.dark);
            m.box(-17.6, -4.4, 1.8, -16.6, 4.4, 7.2, hull);
            // Console with a screen and a wheel, seat behind it
            m.box(0.4, -1.9, 4.2, 3.4, 1.9, 9, N.white, { bevel: 0.6 });
            m.poly([[2.9, -1.8, 8.7], [2.9, 1.8, 8.7], [1.7, 1.5, 11.4], [1.7, -1.5, 11.4]], [0.9, 0, 0.4], S.optic);
            for (const a of [-3.6, -8.6]) m.box(a - 1.6, -1.6, 4.2, a + 1.4, 1.6, 7.4, N.dark, { bevel: 0.6, top: N.rubber });
            tiny(m, () => { m.push().move(0.1, 0, 8.2).rotY(-1.1); m.torus(0, 0, 0, 1.05, 0.12, N.black, { n: 10, k: 3 }); m.pop(); m.box(-14, 1, 4.2, -11, 3.6, 6.6, N.red, { bevel: 0.3 }); D.coil(m, 10.5, 0, 4.3, 1.5); m.rod([-10, -3.6, 4.7], [8, -3.2, 4.8], 0.2, N.wood, { n: 5 }); m.box(8, -3.7, 4.5, 11.4, -2.7, 4.8, N.wood); });
            // Outboard motor, tilted up
            m.push().move(-17.8, 0, 7.4).rotY(0.5);
            m.level(() => m.box(-3.4, -1.5, 0.4, 0.6, 1.5, 4.6, N.black, { bevel: 0.7 }), () => m.rounded(-3.4, -1.5, 0.4, 0.6, 1.5, 4.6, 0.9, N.black, { n: 2, edge: 0.9, steps: 2 }));
            m.box(-1.9, -0.45, -6.2, -0.4, 0.45, 0.4, N.dark);
            m.box(-3.2, -0.3, -5.6, 0.2, 0.3, -5.1, N.dark);
            m.pop();
            if (chocks) for (const a of [-10, 8]) m.extrude('x', [[-5.4, -0.05], [5.4, -0.05], [5, 3.6], [2.4, 2.4], [0, 1.4], [-2.4, 2.4], [-5, 3.6]], a - 0.4, a + 0.4, N.wood);
        }));
    },
    /** Crane on a post: boom raised by `up`, l long, a ram below it, cable with a hook `drop` long. 0 / 130 / 330 */
    crane(m, x, y, z, { yaw = 0, h = 14, l = 26, up = 0.35, drop = 8, mat = N.white, tip = N.yellow } = {}) {
        return stand(m, x, y, z, yaw, () => {
            const at = (d, q = 0) => [d * cos(up) - q * sin(up), 0, h + d * sin(up) + q * cos(up)], end = at(l);
            m.core(() => { m.cyl(0, 0, 0, h + 1, 1.4, 1.2, mat, { n: 5 }); m.beam(at(0), at(l), 1.4, 1.6, mat); });
            small(m, () => {
                m.round(1.7, (n) => m.lathe(0, 0, [[2.5, -0.05], [2.4, 0.4], [1.6, 0.5], [1.4, h - 1.4], [1.9, h - 1.2], [1.9, h + 0.4]], mat, { n, bottom: null }));
                m.push().move(0, 0, h).rotY(-up);
                m.extrude('y', [[-2, -0.6], [l, -0.4], [l, 0.5], [l * 0.3, 1.2], [-2, 1]], -0.8, 0.8, mat, { sides: [mat, mat, mat, mat, mat] });
                m.box(l - 3, -0.86, -0.52, l + 0.2, 0.86, 0.66, tip);
                m.box(-3.4, -1.3, 0.2, -0.6, 1.3, 2.6, N.dark, { bevel: 0.4 });
                m.pop();
                G.piston(m, [1.5, 0, h * 0.42], at(l * 0.42, -0.4), 0.55, { share: 0.55 });
                bar(m, [at(-1.4, 2.4), at(l - 0.6, 0.9), [end[0], 0, end[2] - drop]], 0.09, N.wire);
                m.box(end[0] - 0.5, -0.4, end[2] - drop - 1.6, end[0] + 0.5, 0.4, end[2] - drop, N.yellow);
                tiny(m, () => m.pipe([[end[0], 0, end[2] - drop - 1.4], [end[0], 0, end[2] - drop - 2.2], [end[0] + 0.6, 0, end[2] - drop - 2.8], [end[0] + 0.1, 0, end[2] - drop - 3.3], [end[0] - 0.5, 0, end[2] - drop - 2.9]], 0.18, N.bare, { n: 5 }));
            });
        });
    },
};
