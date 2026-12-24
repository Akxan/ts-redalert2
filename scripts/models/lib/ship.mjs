// Ships: hulls out of frames, painted by height, and everything that stands on a deck. Front = +X, right hand side = +Y,
// z = 0 is the surface of the water, sizes in units.
//
//   const h = B.hull(m, [[-40, 7, 6.4, 7], …, [44, 0.3, 0.1, 10]], { mat: B.paint({ side: 'white:4.4' }), deck: S.deckGrey });
//   h.deck(x)                      height of the deck there
//   h.half(x, z)                   half the width of the hull at a height
//   h.on(x, z, side, fn)           draws on the plating: X to the right for somebody who looks at it, Y up, Z out of it
//
// Small things are details by themselves. The number behind a comment tells roughly how many triangles something costs.
import * as M from './materials.mjs';
import { G, letter } from './gear.mjs';
import { S } from './kit.mjs';
import './plane.mjs';
import { circle } from './Model.mjs';
import { TAU, axesMat, clamp, cross, lerp, norm, scale, sub } from './math.mjs';
import { hash } from './noise.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null }, { mod } = M, { sin, cos, abs, hypot, floor, max, min, round } = Math;
const small = (m, fn) => m.detail(() => m.oneSided(fn));
// Loose things a damaged ship has lost: about half of them, always the same ones.
const lost = (m, x, y) => m.damaged && hash(round(x), round(y), 3) < 0.45;
const row = (n, a, b) => Array.from({ length: n }, (_, i) => (n > 1 ? a + ((b - a) * i) / (n - 1) : (a + b) / 2));

Object.assign(S, {
    deckGrey: M.make((o, s, t, w, h, X, Y, Z, seed) => plating(o, 'steel:3.2', X, Y, 9, 7, 0.78, seed), { edge: 0.6 }),
    deckDark: M.make((o, s, t, w, h, X, Y, Z, seed) => plating(o, 'steel:2.4', X, Y, 9, 7, 0.76, seed), { edge: 0.6 }),
    deckRed: M.make((o, s, t, w, h, X, Y, Z, seed) => plating(o, 'brick:2.8', X, Y, 9, 7, 0.76, seed), { edge: 0.6, kind: 'metal' }),
    deckWood: M.make((o, s, t, w, h, X, Y) => {
        const j = floor(Y / 1.33), u = mod(X + hash(j, 3, 5) * 14, 14);
        M.set(o, 'timber:4.2', 0.94 + hash(j, floor((X + hash(j, 3, 5) * 14) / 14), 9) * 0.16);
        if (mod(Y, 1.33) < o.px) { M.mul(o, 0.74); M.wear(o, 0.6); }
        else if (u < o.px) M.mul(o, 0.8);
    }, { edge: 0.5 }),
    rails: M.make((o, s, t, w, h) => { if (mod(s, 3) < o.px || s > w - o.px || t > h - o.px || abs(t - h * 0.52) < o.px * 0.51) M.set(o, 'white:5'); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', casts: false }),
    net: M.make((o, s, t, w, h) => { if (mod(s, 4) < o.px || t < o.px || t > h - o.px || mod(s + t, 1.34) < o.px || mod(s - t, 1.34) < o.px) M.set(o, 'steel:3.6'); else o.index = 0; }, { cut: true, edge: 0, casts: false }),
    rungs: M.make((o, s, t, w) => { if (s < o.px || s > w - o.px || mod(t, 1.34) < o.px) M.set(o, 'steel:5'); else o.index = 0; }, { cut: true, edge: 0, casts: false }),
    chain: M.make((o, s, t, w, h) => { const u = mod(t, 1.34), v = abs(s - w / 2); if (u < 0.67 ? v < w * 0.5 && v > w * 0.16 : v < w * 0.2) M.set(o, u < 0.34 ? 'gun:5.4' : 'gun:4'); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal' }),
    buoy: M.make((o, s, t, w) => M.set(o, mod((s / w) * 4, 1) < 0.5 ? 'orange:3.6' : 'white:6'), { edge: 0.4, kind: 'none' }),
    canister: M.make((o, s, t, w, h) => M.set(o, mod(t, h / 3) < o.px * 1.1 ? 'steel:3.4' : 'white:5.8'), { edge: 0.6, kind: 'none' }),
    shutter: M.ribbed('steel:4.2', { pitch: 1.34, depth: 0.3, dir: 1, sheet: 60 }),
    antenna: M.make((o, s, t) => M.set(o, mod(s, 1) < o.px || mod(t, 1) < o.px ? 'steel:5.4' : 'steel:3'), { edge: 0.6 }),
    antennaGrid: M.make((o, s, t, w, h) => { if (mod(s, 1.34) < o.px || mod(t, 1.34) < o.px || s > w - o.px || t > h - o.px) M.set(o, 'steel:4.8'); else o.index = 0; }, { cut: true, edge: 0 }),
    bronze: M.paint('copper:5', { kind: 'metal' }),
    sooty: M.paint('gun:3', { kind: 'metal' }),
});
// Plates of a deck, laid by the place in the ship, so that they run through below everything that stands on it.
function plating(o, c, X, Y, pw, ph, seam, seed) {
    const j = floor(Y / ph), a = X + (j & 1) * pw * 0.5, i = floor(a / pw);
    M.set(o, c, 0.94 + M.H(i, j, seed) * 0.14);
    if (mod(a, pw) < o.px || mod(Y, ph) < o.px) { M.mul(o, seam); M.wear(o, 0.9); }
}
// Points between the given frames along a smooth curve; n per gap.
function smooth(frames, n) {
    const out = [];
    for (let i = 0; i + 1 < frames.length; i++) for (let k = 0; k < n; k++) {
        const t = k / n, [p, a, b, q] = [frames[max(0, i - 1)], frames[i], frames[i + 1], frames[min(frames.length - 1, i + 2)]];
        out.push(a.map((v, c) => { const lo = min(v, b[c]), hi = max(v, b[c]), u = 0.5 * (2 * v + (b[c] - p[c]) * t + (2 * p[c] - 5 * v + 4 * b[c] - q[c]) * t * t + (3 * v - p[c] - 3 * b[c] + q[c]) * t ** 3); return c ? clamp(u, lo - (hi - lo) * 0.15, hi + (hi - lo) * 0.15) : v + (b[c] - v) * t; }));
    }
    return [...out, frames[frames.length - 1]];
}

export const B = {
    // Paint of a hull by height: primer below the water, dark belt with a light line, plates with seams above it.
    //   side, low, belt, line   colours; seams = [length, height] of the plates
    //   fields   [[x0, x1, z0, z1, colour or material], …]; a later one covers the earlier ones
    //   ports    [[x0, x1, z, pitch, share that is lit], …] rows of portholes
    //   text     [[x, z, height, 'text', colour], …] x = middle; reads the right way round on both sides
    paint({ side = 'white:4.4', low = 'brick:2.5', belt = 'ink:5', line = 'white:6', top = 1.3, seams = [10, 3.4], fields = [], ports = [], text = [], marks = [] } = {}) {
        return M.make((o, s, t, w, h, X, Y, Z, seed) => {
            const j = floor(Z / seams[1]), a = X + (j & 1) * seams[0] * 0.5, seam = mod(a, seams[0]) < o.px || mod(Z, seams[1]) < o.px;
            const pane = Z < 0 ? low : Z < top - 0.4 ? belt : Z < top ? line : side;
            const field = Z >= top ? fields.findLast(([x0, x1, z0, z1]) => X >= x0 && X < x1 && Z >= z0 && Z < z1) : undefined;
            if (field && typeof field[4] !== 'string') field[4].shade(o, X - field[0], Z - field[2], field[1] - field[0], field[3] - field[2], X, Y, Z, seed);
            else M.set(o, field ? field[4] : pane, 1 + (M.H(floor(a / seams[0]), j, seed) - 0.5) * 0.12);
            if (Z >= top || Z < 0) { if (seam) { M.mul(o, 0.7); M.wear(o, 0.95); } }
            else M.wear(o, 0.8);
            for (const [x0, x1, z, pitch, lit = 0.3] of ports) {
                if (X < x0 || X >= x1) continue;
                const i = floor((X - x0) / pitch), r = hypot(X - x0 - (i + 0.5) * pitch, Z - z);
                if (r < 0.62) { if (hash(i, floor(z), 7) < lit) o.index = M.LAMP.warm; else M.set(o, 'glass:1.6'); }
                else if (r < 1.02) { M.set(o, 'steel:5.4'); M.wear(o, 1); }
            }
            for (const [x, z, size, words, colour = 'white:6'] of text) {
                const k = size / 5, wide = (words.length * 4 - 1) * k, u = o.y > 0 ? X - x + wide / 2 : x + wide / 2 - X, v = Z - z + size / 2;
                if (u >= 0 && u < wide && v >= 0 && v < size && letter(words, u / k, 5 - v / k)) M.set(o, colour);
            }
            // Marks of the draught: short strokes above each other
            for (const x of marks) if (abs(X - x) < 0.5 && Z > top && Z < top + 4 && mod(Z - top, 1) < 0.4) M.set(o, 'white:6');
        }, { edge: 0.7, kind: 'metal', place: true });
    },
    // Hull out of frames [x, half width of the deck, half width at the water, height of the deck], stern first.
    //   deep   depth below the water, rake = how far the stem leans forward, flare > 1 = the bow is hollow
    //   wall   height of the bulwark, a number or a function of x; fine = pieces between two frames; inner = its inner side
    // 24 per piece, all in the core
    hull(m, frames, { mat, deck = S.deckGrey, deep = 4, rake = 5, flare = 1.7, wall = 0.6, fine = 2, inner = S.steelDark, transom = 0.12, keel = 0.3 } = {}) {
        const list = smooth(frames, fine), stem = list.at(-1)[0], stern = list[0][0], high = typeof wall === 'function' ? wall : () => wall;
        const at = (x) => { const i = clamp(list.findIndex(([a]) => a >= x), 1, list.length - 1), [a, b] = [list[i - 1], list[i]]; return lerp(a, b, clamp((x - a[0]) / (b[0] - a[0]))); };
        const halfOf = ([, b, w, top], z) => (z < 0 ? w * (keel + (1 - keel) * (1 - (z / -deep) ** 3) ** 0.5) : w + (b - w) * (z / top) ** flare);
        const shift = (x, z, top) => { const k = clamp((x / stem - 0.35) / 0.65) ** 2, q = 1 - z / top, aft = clamp((x / stern - 0.8) / 0.2); return -rake * k * q ** 1.15 + (z < 0 ? aft * -z * 0.7 : 0) + aft * (top - max(0, z)) * transom; };
        const place = (f, z) => [f[0] + shift(f[0], z, f[3]), halfOf(f, z), z];
        const levels = [() => -deep, () => -deep * 0.62, () => -deep * 0.2, () => 0, (f) => f[3] * 0.4, (f) => f[3] * 0.74, (f) => f[3], (f) => f[3] + high(f[0])], used = levels.filter((_, i) => i < 7 || list.some((f) => high(f[0]) > 0));
        const rows = used.map((z) => list.map((f) => { const p = place(f, min(z(f), f[3])); return [p[0], max(0.12, p[1]), z(f)]; })), edge = rows.at(-1), thick = 0.45;
        const inside = (z) => list.map((f, i) => [edge[i][0] - (i === list.length - 1 ? 0.8 : 0), max(0.02, edge[i][1] - thick), z(f)]);
        m.both(() => {
            m.skin(rows, mat, { closed: false, crease: 34, flip: true });
            m.oneSided(() => m.skin([edge, inside((f) => f[3] + high(f[0])), inside((f) => f[3])], inner, { closed: false, crease: 1, flip: true }));
        });
        // Bottom, transom and the edge of the stem lie between the two sides
        for (const [line, flip] of [[rows[0], false], [rows.map((r) => r[0]), false], [rows.map((r) => r.at(-1)), true]]) m.skin([line, line.map(([x, y, z]) => [x, -y, z])], mat, { closed: false, crease: 50, flip });
        const rim = inside((f) => f[3]);
        m.skin([rim.map(([x, y, z]) => [x, -y, z]), rim], deck, { closed: false, crease: 50 });
        const half = (x, z) => halfOf(at(x), z);
        const on = (x, z, side, fn) => {
            const p = (u, v) => { const f = at(u); return [u + shift(u, v, f[3]), side * halfOf(f, v), v]; }, o = p(x, z), a = norm(scale(sub(p(x + 0.6, z), p(x - 0.6, z)), side)), up = norm(sub(p(x, z + 0.3), p(x, max(z - 0.3, 0)))), n = norm(cross(a, up)), out = n[1] * side > 0 ? n : scale(n, -1), b = cross(out, a), sign = b[2] > 0 ? 1 : -1;
            m.push().mul(axesMat(a, scale(b, sign), out, o));
            fn(side);
            return m.pop();
        };
        return { deck: (x) => at(x)[3], half, on, stem, stern, aft: (z) => place(list[0], z), wide: (x) => at(x)[1], edge: (x) => [x, at(x)[1] - thick - 0.15, at(x)[3]], top: (x) => at(x)[3] + high(x) };
    },
    // What a transom carries: number, rubbing strake, two mooring ports, rungs out of the water, lamp on the edge of the deck. 130
    transom(m, h, text, { size = 3, color = 'white:6', rungs = true } = {}) {
        const top = h.deck(h.stern), v = top / 2, [low, w] = h.aft(v), up = norm([h.stern - low, 0, v]), q = w * 0.72;
        m.push().mul(axesMat([0, 1, 0], up, [-up[2], 0, up[0]], [low, 0, v]));
        m.push().move(rungs ? -1.5 : 0, v * 0.12, 0).scale(1, -1, 1); G.marking(m, 'top', 0, 0, 0, size, { text, color }); m.pop();
        if (rungs) m.detail(() => m.poly([[q - 2.9, -v, 0.3], [q - 1.2, -v, 0.3], [q - 1.2, v, 0.3], [q - 2.9, v, 0.3]], [0, 0, 1], S.rungs, [[0, 0], [1.7, 0], [1.7, top], [0, top]], [1.7, top]));
        small(m, () => {
            m.box(-w, -v * 0.6, 0, w, -v * 0.6 + 0.6, 0.5, S.gun, { bevel: 0.2 });
            for (const s of [-q, q]) { m.box(s - 1, v * 0.42, 0, s + 1, v * 0.42 + 1.5, 0.18, S.steelLight, { bevel: 0.2 }); m.box(s - 0.7, v * 0.42 + 0.3, 0.1, s + 0.7, v * 0.42 + 1.2, 0.26, S.black); }
            m.box(-0.45, v - 0.5, 0, 0.45, v + 0.4, 0.8, S.steelDark); m.box(-0.3, v + 0.4, 0.1, 0.3, v + 0.95, 0.7, S.lamp);
        });
        return m.pop();
    },
    // The same on both sides of the hull. fn(side)
    sides(h, x, z, fn) { for (const s of [1, -1]) h.on(x, z, s, fn); },
    // Railing with wires as a card along points, h high. 4 per piece
    rail(m, points, h = 2.4, mat = S.rails) { return m.detail(() => { for (let i = 1; i < points.length; i++) { if (lost(m, ...points[i])) continue; const [a, b] = [points[i - 1], points[i]], l = hypot(b[0] - a[0], b[1] - a[1]); m.poly([a, b, [b[0], b[1], b[2] + h], [a[0], a[1], a[2] + h]], [a[1] - b[1], b[0] - a[0], 0], mat, [[0, 0], [l, 0], [l, h], [0, h]], [l, h]); } }); },
    // Railings along both edges of a deck between x0 and x1
    railing(m, h, x0, x1, { n = 5, high = 2.4, mat = S.rails } = {}) { return m.both(() => B.rail(m, row(n, x0, x1).map((x) => { const [a, y] = h.edge(x); return [a, y + 0.3, h.top(x)]; }), high, mat)); },
    // Rail around a rectangle; gap = side that stays open
    fence(m, x0, y0, x1, y1, z, { high = 2.2, gap = '' } = {}) {
        const side = { '-x': [[x0, y1, z], [x0, y0, z]], '-y': [[x0, y0, z], [x1, y0, z]], '+x': [[x1, y0, z], [x1, y1, z]], '+y': [[x1, y1, z], [x0, y1, z]] };
        for (const [name, points] of Object.entries(side)) if (!gap.includes(name)) B.rail(m, points, high);
        return m;
    },
    // Two bollards on a plate. 64
    bitts(m, x, y, z, yaw = 0, r = 0.55) { return small(m, () => { m.push().move(x, y, z).rotZ(yaw).box(-1.7, -0.7, 0, 1.7, 0.7, 0.25, S.gun); for (const a of [-0.95, 0.95]) m.lathe(a, 0, [[r, 0.25], [r, 1.2], [r * 1.5, 1.3], [r * 1.4, 1.65]], S.gun, { n: 6, bottom: null }); m.pop(); }); },
    // Anchor in its hawse pipe on the plating: use in h.on(). 60
    anchor(m, k = 1) {
        return small(m, () => {
            m.push().scale(k);
            m.lathe(0, 1.2, [[1.2, -0.3], [1.2, 0.35], [0.7, 0.45], [0.6, 0]], S.gun, { n: 8, ...RING });
            m.box(-0.35, -2, 0.1, 0.35, 1.3, 0.75, S.steelDark);
            for (const s of [-1, 1]) m.prism([[0, -2.5], [s * 1.5, -1.9], [s * 2.1, -0.5], [s * 1.05, -1], [0, -1.5]], 0.1, 0.8, S.steelDark);
            m.pop();
        });
    },
    // Windlass with two chains that run to the hawse pipes at (x1, ±y1). 130
    windlass(m, x, z, x1, y1, z1, { w = 1.6 } = {}) {
        return small(m, () => {
            m.box(x - 1.5, -w - 1, z, x + 1.3, w + 1, z + 0.35, S.gun);
            m.rod([x, -w - 0.9, z + 1.3], [x, w + 0.9, z + 1.3], 0.5, S.steel, { n: 6 });
            for (const y of [-w, w]) m.rod([x, y - 0.5, z + 1.3], [x, y + 0.5, z + 1.3], 1.05, S.gun, { n: 8 });
            m.box(x - 0.8, -0.8, z + 0.3, x + 0.8, 0.8, z + 2, S.steelDark, { bevel: 0.3 });
            for (const s of [-1, 1]) m.along([x + 0.9, s * w, z + 0.9], [x1, s * y1, z1 + 0.15], (l) => m.poly([[-0.45, 0, 0], [0.45, 0, 0], [0.45, 0, l], [-0.45, 0, l]], [0, 1, 0], S.chain, [[0, 0], [0.9, 0], [0.9, l], [0, l]], [0.9, l]));
            for (const s of [-1, 1]) m.lathe(x1, s * y1, [[0.95, z1], [0.8, z1 + 0.5], [0.5, z1 + 0.5]], S.gun, { n: 6, bottom: null, top: S.dark });
        });
    },
    // Life ring on a wall. 50
    ring(m, side, x, y, z, r = 1.05) { return lost(m, x, y) ? m : small(m, () => { const s = side[0] === '-' ? -1 : 1, along = side[1] === 'x'; m.push().move(x + (along ? s * 0.3 : 0), y + (along ? 0 : s * 0.3), z); along ? m.rotY(RIGHT) : m.rotX(RIGHT); m.torus(0, 0, 0, r * 0.78, r * 0.27, S.buoy, { n: 8, k: 3 }); m.pop(); }); },
    // Life raft in its canister on a cradle, along Y (or X with yaw). 56
    raft(m, x, y, z, { yaw = 0, l = 3.4, r = 0.95 } = {}) { return lost(m, x, y) ? m : small(m, () => { m.push().move(x, y, z).rotZ(yaw); for (const q of [-0.3, 0.3]) m.box(-r, l * q - 0.2, 0, r, l * q + 0.2, 0.8, S.steelDark); m.move(0, -l / 2, r + 0.45).rotX(-RIGHT).lathe(0, 0, [[r * 0.75, 0], [r, 0.35], [r, l - 0.35], [r * 0.75, l]], S.canister, { n: 7 }); m.pop(); }); },
    // Boat hanging in davits outside of (x, y), covered or as a motor boat. 170, 40 in the core
    boat(m, x, y, z, { l = 9, w = 1.7, cover = S.boatCover, mat = S.dome } = {}) {
        if (lost(m, x, y)) return m;
        const ring = (q, k, a, b) => [[x + q * l, y - w * k, z + b], [x + q * l, y - w * k * 0.8, z + a + (b - a) * 0.4], [x + q * l, y, z + a], [x + q * l, y + w * k * 0.8, z + a + (b - a) * 0.4], [x + q * l, y + w * k, z + b]];
        m.loft([ring(-0.5, 0.6, 0.6, 2), ring(-0.25, 1, 0, 1.8), ring(0.15, 1, 0, 1.8), ring(0.38, 0.62, 0.4, 2.1), ring(0.5, 0.08, 1.2, 2.5)], mat, { crease: 40 });
        return small(m, () => {
            m.loft([ring(-0.48, 0.55, 2, 2).map(([a, b, c], i) => [a, b, c + sin((i / 4) * Math.PI) * 0.4]), ring(-0.2, 0.95, 1.8, 1.8).map(([a, b, c], i) => [a, b, c + sin((i / 4) * Math.PI) * 1]), ring(0.15, 0.95, 1.8, 1.8).map(([a, b, c], i) => [a, b, c + sin((i / 4) * Math.PI) * 1]), ring(0.44, 0.3, 2.2, 2.2).map(([a, b, c], i) => [a, b, c + sin((i / 4) * Math.PI) * 0.3])], cover, { crease: 40 });
            for (const q of [-0.3, 0.3]) { m.pipe([[x + q * l, y - w - 1.1, z - 1], [x + q * l, y - w - 0.9, z + 3.2], [x + q * l, y - w * 0.3, z + 4.4], [x + q * l, y, z + 4.2]], 0.3, S.pipe, { n: 4 }); m.beam([x + q * l, y, z + 4.1], [x + q * l, y, z + 2.4], 0.14, 0.14, S.black); }
            m.box(x - l * 0.44, y + w * 0.86, z + 1.2, x + l * 0.3, y + w + 0.12, z + 1.5, S.boatCover);
        });
    },
    // Rubber boat with an outboard motor, lying on a deck. 130
    dinghy(m, x, y, z, { yaw = 0, k = 1, hull = S.rubber } = {}) {
        return small(m, () => {
            m.push().move(x, y, z).rotZ(yaw).scale(k);
            m.loft([[-3.4, 1, 0.3], [1.4, 1, 0.3], [3.4, 0.1, 0.9]].map(([a, w, b]) => [[a, -w, b + 0.7], [a, 0, b - 0.2], [a, w, b + 0.7]]), S.dome, { crease: 1 });
            m.both(() => m.pipe([[-3.8, 1.25, 1], [1.4, 1.25, 1], [2.9, 0.75, 1.3], [3.7, 0, 1.6]], 0.55, hull, { n: 6 }));
            m.box(-0.6, -0.6, 0.9, 0.6, 0.6, 2.2, S.dome, { bevel: 0.2, side: S.glassDark }); m.box(-4.2, -0.4, 0.4, -3.5, 0.4, 2, S.gun, { bevel: 0.2 });
            m.pop();
        });
    },
    // Watertight door with hand wheel and coaming, handed out by the side it faces. 74, 12 in the core
    door(m, side, x, y, z, { w = 1.9, h = 3.6, mat = S.steel } = {}) {
        const s = side[0] === '-' ? -1 : 1, along = side[1] === 'x';
        m.push().mul(along ? axesMat([0, s, 0], [0, 0, 1], [s, 0, 0], [x, y, z]) : axesMat([-s, 0, 0], [0, 0, 1], [0, s, 0], [x, y, z]));
        m.box(-w / 2 - 0.3, 0, 0, w / 2 + 0.3, h + 0.3, 0.2, S.steelDark);
        small(m, () => {
            m.prism([[-w / 2, 0.45], [-w / 2 + 0.4, 0.15], [w / 2 - 0.4, 0.15], [w / 2, 0.45], [w / 2, h - 0.4], [w / 2 - 0.4, h - 0.1], [-w / 2 + 0.4, h - 0.1], [-w / 2, h - 0.4]], 0.2, 0.5, mat);
            m.torus(0, h * 0.52, 0.75, 0.5, 0.12, S.chrome, { n: 6, k: 3 });
            for (const v of [0.22, 0.78]) m.box(-w / 2 - 0.25, h * v - 0.25, 0.2, -w / 2 + 0.35, h * v + 0.25, 0.7, S.pipe);
            m.box(-w / 2 - 0.4, h + 0.3, 0, w / 2 + 0.4, h + 0.6, 0.9, S.steelDark); m.box(-0.35, h + 0.6, 0, 0.35, h + 1.2, 0.6, S.lamp);
        });
        return m.pop();
    },
    // Upright ladder on a wall: a card with rungs between two bars. 28
    ladder(m, side, x, y, z0, z1, { w = 1.7, mat = S.rungs } = {}) {
        const s = side[0] === '-' ? -1 : 1, along = side[1] === 'x', at = (u, v, q) => (along ? [x + s * v, y + u, q] : [x + u, y + s * v, q]);
        return m.detail(() => m.poly([at(-w / 2, 0.45, z0), at(w / 2, 0.45, z0), at(w / 2, 0.45, z1 + 1), at(-w / 2, 0.45, z1 + 1)], along ? [s, 0, 0] : [0, s, 0], mat, [[0, 0], [w, 0], [w, z1 + 1 - z0], [0, z1 + 1 - z0]], [w, z1 + 1 - z0]));
    },
    // Slanted stairs with railings between two decks, from (x0, z0) up to (x1, z1) at y. 40
    stairs(m, x0, z0, x1, z1, y, w = 2) {
        const n = max(3, round((z1 - z0) / 1.1)), left = y - w / 2, right = y + w / 2;
        for (const q of [left, right]) B.rail(m, [[x0, q, z0 + 0.3], [x1, q, z1]], 2);
        m.detail(() => { for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, x = x0 + (x1 - x0) * q, z = z0 + (z1 - z0) * q; m.poly([[x - 0.5, left, z], [x + 0.5, left, z], [x + 0.5, right, z], [x - 0.5, right, z]], [0, 0, 1], S.steelLight); } });
        return small(m, () => { for (const q of [left, right]) m.beam([x0, q, z0 + 0.2], [x1, q, z1], 0.25, 0.6, S.steel); });
    },
    // ---------------------------------------------------------------- superstructure
    // House with leaning walls and cut corners. front, back, side = how far a wall leans in; cut, rear = size of the corners in front and behind.
    // Returns at(share of the height) -> { a, b, w, z } = rear end, front end, half width, height. 30, all in the core
    block(m, x0, x1, w, z0, z1, { front = 0, back = 0, side = 0, cut = 0, rear = 0, mat = S.white, roof = S.deckGrey, lip = 0, y = 0 } = {}) {
        const at = (q) => ({ a: x0 + back * q, b: x1 - front * q, w: w - side * q, z: z0 + (z1 - z0) * q });
        const ring = (q, grow = 0, up = 0) => { const p = at(q), a = p.a - grow, b = p.b + grow, h = p.w + grow, z = p.z + up, list = [...(cut ? [[b, -h + cut], [b, h - cut], [b - cut, h]] : [[b, -h], [b, h]]), ...(rear ? [[a + rear, h], [a, h - rear], [a, -h + rear], [a + rear, -h]] : [[a, h], [a, -h]]), ...(cut ? [[b - cut, -h]] : [])]; return list.map(([u, v]) => [u, v + y, z]); };
        m.loft([ring(0), ring(1)], mat, { crease: 1, end: roof, start: mat });
        if (lip) small(m, () => m.loft([ring(1, lip, -0.1), ring(1, lip, 0.45)], mat, { crease: 1, end: roof }));
        return at;
    },
    // Storey with windows all around the front: wall up to the sill, panes that lie back, a roof that overhangs them.
    // glass = [from, to] heights of the panes above z; long = how far the windows run aft. 90, 60 in the core
    bridge(m, x0, x1, w, z, h, { glass = [0.42, 0.78], cut = 1.6, lean = 0, long = 5, mat = S.white, roof = S.deckGrey, pane = S.bridgeGlass, back = 0, visor = true, rear = 0 } = {}) {
        const za = z + h * glass[0], zb = z + h * glass[1], inn = 0.4;
        B.block(m, x0, x1 - lean * glass[0], w, z, za, { front: 0, cut, rear, mat });
        B.block(m, x0 + 0.3, x1 - inn - lean * glass[0], w - inn, za, zb, { front: -lean * 0.4, cut, mat: pane });
        B.block(m, x0, x1 - long + inn, w, za - 0.05, zb + 0.05, { mat, rear, back });
        const top = B.block(m, x0 - 0.2, x1 + 0.5, w + 0.5, zb, z + h, { cut, rear, mat, roof });
        if (visor) small(m, () => { for (const s of [-1, 1]) { m.box(x1 - cut - inn - 0.3, s * (w - inn * 0.4) - 0.22, za, x1 - cut - inn + 0.3, s * (w - inn * 0.4) + 0.22, zb, mat); m.box(x1 - inn - 0.28, s * (w - cut) - 0.25, za, x1 - inn + 0.3, s * (w - cut) + 0.25, zb, mat); } for (const q of row(3, -0.4, 0.4)) m.box(x1 - inn - 0.1, q * w - 0.1, za, x1 - inn + 0.14, q * w + 0.1, zb, S.gun); });
        return top;
    },
    // Funnel: round, leaning aft, with a band of the player, louvres, cap and pipes. Gives the points exhaust and smoke. 190, 60 in the core
    funnel(m, x0, x1, w, z0, z1, { lean = 2, mat = S.white, band = S.house, pipes = 2, y = 0, n = 10 } = {}) {
        const mid = (x0 + x1) / 2, ring = (q, k = 1, up = 0) => circle(0, 0, 1, n, 0.5).map(([a, b]) => [mid - lean * q + (a * (x1 - x0) * k) / 2, y + b * w * k, z0 + (z1 - z0) * q + up]);
        m.loft([ring(0), ring(0.42, 0.96), ring(0.74, 0.94), ring(1, 0.92)], mat, { crease: 40, mats: (r) => (r === 1 ? band : r === 2 ? S.sooty : mat), end: S.dark });
        small(m, () => {
            m.skin([ring(0.96, 0.97), ring(0.96, 1.05), ring(1, 1.05, 0.4), ring(1, 0.9, 0.4), ring(1, 0.88, -0.2)], S.sooty, { crease: 40 });
            for (const q of row(pipes, -0.22, 0.22)) m.lathe(mid - lean + q * (x1 - x0), y, [[0.75, z1 - 1.2], [0.75, z1 + 1.5], [0.5, z1 + 1.5], [0.5, z1 + 0.8]], S.steelDark, { n: 6, bottom: null, open: true });
            for (const s of [-1, 1]) m.box(mid - 1.4, y + s * w * 0.9 - 0.3, z0 + 0.8, mid + 1, y + s * w * 0.9 + 0.35, z0 + (z1 - z0) * 0.34, S.louvreDark);
        });
        return m.point('exhaust', mid - lean, y, z1 + 1).point('smoke', mid - lean, y, z1 + 1.6);
    },
    // Air intakes and vents on a deck. 40 to 60
    mushroom(m, x, y, z, r = 0.9, h = 2) { return small(m, () => { m.cyl(x, y, z, z + h - 0.4, r * 0.6, r * 0.6, S.steelLight, { n: 6, ...RING }); m.lathe(x, y, [[r * 0.8, z + h - 0.7], [r, z + h - 0.3], [r * 0.6, z + h + 0.1], [0, z + h + 0.2]], S.steelLight, { n: 7, open: true }); }); },
    cowl(m, x, y, z, { r = 0.8, h = 3, yaw = 0 } = {}) { return small(m, () => { m.push().move(x, y, z).rotZ(yaw); m.pipe([[0, 0, 0], [0, 0, h * 0.62], [0.5, 0, h * 0.95], [1.2, 0, h]], r * 0.62, S.white, { n: 6, r1: r * 1.1 }); m.push().move(1.22, 0, h).rotY(RIGHT).poly(circle(0, 0, r * 0.95, 6).map(([a, b]) => [a, b, 0]), [0, 0, 1], S.tubeRed).pop(); m.pop(); }); },
    // Tripod or pole mast with yards, lamps and wires. 130, 40 in the core
    mast(m, x, z, h, { y = 0, spread = 2.4, yard = 4, r = 0.62, mat = S.steelLight, legs = true, aft = 5, light = S.head } = {}) {
        m.rod([x, y, z], [x, y, z + h], r, mat, { n: 6, r1: r * 0.55 });
        if (legs) for (const s of [-1, 1]) m.rod([x - spread, y + s * spread * 0.8, z], [x, y, z + h * 0.62], r * 0.6, mat, { n: 5, ...RING });
        small(m, () => {
            for (const [q, k] of [[0.56, 1], [0.8, 0.6]]) {
                m.beam([x, y - yard * k, z + h * q], [x, y + yard * k, z + h * q], 0.42, 0.42, mat);
                for (const s of [-1, 1]) { m.beam([x, y + s * yard * k, z + h * q - 0.7], [x, y + s * yard * k, z + h * q + 1.3], 0.3, 0.3, mat); if (aft) m.rod([x, y + s * yard * k * 0.9, z + h * q], [x - aft, y + s * yard * 0.6, z], 0.1, S.black, { n: 3, ...RING }); }
            }
            m.box(x + r * 0.6, y - 0.35, z + h * 0.42, x + r * 0.6 + 0.8, y + 0.35, z + h * 0.42 + 0.7, light);
            m.lathe(x, y, [[0.5, z + h], [0.6, z + h + 0.5], [0, z + h + 1.1]], light, { n: 5, bottom: null });
        });
        return m.point('lamp', x + r + 1, y, z + h * 0.42 + 0.3);
    },
    // Whip aerial that thins out. 16
    whip(m, x, y, z, h = 9, lean = 0.06) { return small(m, () => { m.lathe(x, y, [[0.5, z], [0.3, z + 1]], S.steelDark, { n: 5, bottom: null }); m.rod([x, y, z + 0.8], [x - h * lean, y, z + h], 0.24, S.steelLight, { n: 4, r1: 0.12 }); }); },
    // Tower mast out of plates that carries flat antennas. 60 in the core
    tower(m, x0, x1, w, z0, z1, { mat = S.white, faces = true, lean = 1.4 } = {}) {
        const at = B.block(m, x0, x1, w, z0, z1, { front: lean, back: lean * 0.5, side: lean * 0.7, cut: w * 0.4, rear: w * 0.3, mat });
        if (faces) small(m, () => { for (const s of [-1, 1]) { const q = at(0.55); m.push().move(q.b - w * 0.2, s * (q.w - w * 0.2), q.z).rotZ((s * TAU) / 8).rotY(-0.12); m.box(-0.1, -w * 0.3, -w * 0.32, 0.4, w * 0.3, w * 0.32, S.antenna, { bevel: 0.12 }); m.pop(); } });
        return at;
    },
    // Turning radar: 'bar' = beam antenna, 'grid' = bent lattice with a horn, 'dish'. The part and animation `name`. 60 to 110, 20 in the core
    radar(m, name, x, y, z, w, { kind = 'bar', h = 2.4, seconds = 3, mat = S.steelLight } = {}) {
        const now = m.now;
        m.cyl(x, y, z - 1, z, 0.7, 0.55, S.steelDark, { n: 6 });
        m.part(name, { parent: m.parts[now].name, pivot: [x, y, z] });
        if (kind === 'bar') { m.box(x - 0.55, y - w / 2, z + 0.5, x + 0.55, y + w / 2, z + 1.5, mat, { bevel: 0.25 }); small(m, () => { m.box(x - 0.5, y - 0.5, z, x + 0.5, y + 0.5, z + 0.5, S.steelDark); m.box(x + 0.5, y - w / 2 + 0.3, z + 0.7, x + 0.7, y + w / 2 - 0.3, z + 1.3, S.antenna); }); }
        else if (kind === 'grid') {
            const arc = row(6, -1, 1).map((a) => [x - 0.5 + a * a * w * 0.16, y + (a * w) / 2]);
            m.skin([arc.map(([a, b]) => [a - 0.2, b, z + 0.5]), arc.map(([a, b]) => [a + 0.35, b, z + 0.5 + h])], S.antennaGrid, { closed: false, crease: 60 });
            small(m, () => { m.box(x - 0.6, y - 0.5, z, x + 0.4, y + 0.5, z + 0.7, S.steelDark); for (const v of [0.5, 0.5 + h]) for (let i = 1; i < arc.length; i++) m.beam([arc[i - 1][0] + (v > 1 ? 0.3 : -0.2), arc[i - 1][1], z + v], [arc[i][0] + (v > 1 ? 0.3 : -0.2), arc[i][1], z + v], 0.3, 0.3, mat); m.beam([x, y, z + 0.4], [x + w * 0.42, y, z + 0.5 + h * 0.4], 0.3, 0.3, S.pipeDark); m.box(x + w * 0.38, y - 0.5, z + h * 0.42, x + w * 0.5, y + 0.5, z + h * 0.42 + 0.8, S.steelDark); });
        }
        else { m.box(x - 0.4, y - 0.4, z, x + 0.4, y + 0.4, z + 0.9, S.steelDark); m.push().move(x, y, z + 0.9 + w * 0.42).rotY(RIGHT - 0.25); m.lathe(0, 0, [[0, -0.4], [w * 0.3, -0.25], [w * 0.5, 0.35], [w * 0.44, 0.35], [w * 0.26, -0.02], [0, -0.12]], mat, { n: 9, smooth: true, ...RING }); small(m, () => m.rod([0, 0, 0], [0, 0, w * 0.4], 0.16, S.pipeDark, { n: 4 })); m.pop(); }
        m.now = now;
        return m.anim(name, { kind: 'spin', part: name, axis: [0, 0, 1], turnsPerSecond: 1 / seconds });
    },
    // Dome of an antenna on its foot. 70
    dome(m, x, y, z, r = 1.7) { m.cyl(x, y, z, z + r * 0.5, r * 0.6, r * 0.7, S.steelDark, { n: 6, open: true, bottom: null }); return m.ball(x, y, z + r * 1.35, r, S.dome, { n: 8, rows: 5 }); },
    // Lamp that looks for things: turned to yaw. 60; gives no point
    searchlight(m, x, y, z, yaw = 0, r = 0.85) { return small(m, () => { m.push().move(x, y, z).rotZ(yaw); m.box(-0.2, -0.2, 0, 0.2, 0.2, 0.8, S.pipeDark); for (const s of [-1, 1]) m.box(-0.2, s * r * 1.1 - 0.12, 0.6, 0.2, s * r * 1.1 + 0.12, 0.8 + r, S.pipeDark); m.move(0, 0, 0.8 + r).rotY(RIGHT - 0.1); m.lathe(0, 0, [[r * 0.6, -r * 1.1], [r, -r * 0.4], [r, r * 0.6]], S.steelDark, { n: 8, open: true }); m.poly(circle(0, 0, r, 8).map(([a, b]) => [a, b, r * 0.58]), [0, 0, 1], S.head); m.pop(); }); },
    // Flag on a pole that leans aft. 60
    ensign(m, x, y, z, { h = 6, w = 5.4, high = 3.2, mat = S.house, lean = 0.12 } = {}) { m.rod([x, y, z], [x - h * lean, y, z + h], 0.28, S.pipe, { n: 4 }); return m.detail(() => { m.push().move(x - h * lean, y, 0).scale(-1, 1, 1); m.flag(0.1, 0, z + h - 0.3, w, high, mat, { steps: 5, depth: 0.9 }); m.pop(); m.ball(x - h * lean, y, z + h + 0.2, 0.36, S.brass, { n: 5, rows: 3 }); }); },
    // Boxes, reels and lockers on a deck. 20 to 60
    locker(m, x, y, z, w = 2.4, d = 1.4, h = 1.6, mat = S.white) { return small(m, () => { m.box(x, y, z, x + w, y + d, z + h, mat, { bevel: 0.25 }); m.box(x - 0.1, y - 0.1, z + h * 0.62, x + w + 0.1, y + d + 0.1, z + h * 0.7, S.steelDark); }); },
    reel(m, x, y, z, { w = 2, r = 1, rope = S.rope } = {}) { return small(m, () => { m.rod([x, y - w / 2, z + r + 0.2], [x, y + w / 2, z + r + 0.2], r * 0.75, rope, { n: 7, ...RING }); for (const s of [-1, 1]) { m.rod([x, y + (s * w) / 2 - 0.1, z + r + 0.2], [x, y + (s * w) / 2 + 0.1, z + r + 0.2], r, S.gun, { n: 8 }); m.box(x - 0.5, y + (s * w) / 2 + 0.15, z, x + 0.5, y + (s * w) / 2 + 0.4, z + r + 0.6, S.steelDark); } }); },
    // Hatch with coaming, lid and dogs. 40
    hatch(m, x, y, z, w = 2.6, d = 2.6, mat = S.steel) { return small(m, () => { m.box(x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + 0.5, S.steelDark); m.box(x - w / 2 - 0.15, y - d / 2 - 0.15, z + 0.5, x + w / 2 + 0.15, y + d / 2 + 0.15, z + 0.85, mat, { bevel: 0.25 }); G.handle(m, [x + w * 0.2, y - 0.6, z + 0.8], [x + w * 0.2, y + 0.6, z + 0.8], [0, 0, 0.45]); }); },
    // Fender of rubber or an old tyre on the side of a hull. 48
    tyre(m, x, y, z, r = 1.5) { return small(m, () => m.push().move(x, y, z).rotX(RIGHT).torus(0, 0, 0, r * 0.72, r * 0.32, S.rubber, { n: 8, k: 3 }).pop()); },
    // ---------------------------------------------------------------- weapons
    // Vertical launchers: field of lids in the deck. 12 per lid
    cells(m, x0, y0, x1, y1, z, nx, ny, { lid = S.steel, rim = 0.5 } = {}) {
        m.box(x0 - rim, y0 - rim, z - 0.2, x1 + rim, y1 + rim, z + 0.35, S.steelDark, { bevel: 0.2 });
        return small(m, () => { const w = (x1 - x0) / nx, d = (y1 - y0) / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = x0 + i * w + 0.14, b = y0 + j * d + 0.14; m.box(a, b, z + 0.35, a + w - 0.28, b + d - 0.28, z + 0.72, lid, { bevel: 0.18 }); } });
    },
    // Fast firing gun against aircraft: dome on a mount, bundle of barrels. 150, 40 in the core
    ciws(m, x, y, z, yaw = 0, { mat = S.dome } = {}) {
        m.push().move(x, y, z).rotZ(yaw);
        m.cyl(0, 0, 0, 0.6, 1.7, 1.6, S.steelDark, { n: 8 });
        m.lathe(-0.2, 0, [[1, 1.8], [1.05, 3.4], [0.8, 4.4], [0, 4.8]], mat, { n: 8, open: true });
        small(m, () => {
            for (const s of [-1, 1]) m.box(-1, s * 1.25 - 0.3, 0.6, 1, s * 1.25 + 0.3, 2.7, S.steel, { bevel: 0.2 });
            m.box(-1.1, -0.9, 0.9, 1.2, 0.9, 2.1, S.steel, { bevel: 0.2 });
            m.rod([1.1, 0, 1.6], [3.8, 0, 1.75], 0.4, S.gun, { n: 6, top: S.dark }); m.rod([2.6, 0, 1.67], [2.9, 0, 1.69], 0.56, S.steelDark, { n: 6 }); m.rod([-0.6, -0.6, 0.8], [-0.6, 0.6, 0.8], 0.7, S.gun, { n: 6 });
        });
        return m.pop();
    },
    // Turret of a ship's gun out of slanted plates. l, w, h = size; guns = places of the barrels, up = how far they point upwards,
    // base = height of the ring it stands on, z = top of it. The part `name` with the child `barrel`.
    // 200 and 230 per barrel, 90 in the core
    gun(m, x, y, z, { l = 9, w = 6.4, h = 4.6, name = 'turret', barrel = 'barrel', guns = [0], reach = 11, r = 0.85, up = 0.14, base = 1.8, mat = S.white, cap = S.house, muzzle = true, yaw = 0 } = {}) {
        const home = m.now;
        m.cyl(x, y, z - base - 0.4, z, w * 0.6, w * 0.56, mat, { n: 12, bottom: null, top: S.steelDark });
        m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
        m.push().move(x, y, z).rotZ(yaw);
        const half = (k, a, b, q) => [[b - q * 0.3, -k * 0.34], [b - q * 0.3, k * 0.34], [b - q - k * 0.3, k], [a + k * 0.3, k], [a, k * 0.6], [a, -k * 0.6], [a + k * 0.3, -k], [b - q - k * 0.3, -k]];
        const ring = (q, k, a, b, lean) => half(k, a, b, lean).map(([u, v]) => [u, v, q]);
        m.loft([ring(0.15, w * 0.46, -l * 0.42, l * 0.44, 0), ring(h * 0.4, w * 0.5, -l * 0.46, l * 0.5, 0), ring(h, w * 0.34, -l * 0.36, l * 0.2, 0.6)], mat, { crease: 1, end: cap, mats: (r) => (r ? cap : mat) });
        small(m, () => {
            m.box(-l * 0.02, w * 0.05, h - 0.1, l * 0.13, w * 0.24, h + 0.8, S.steelDark, { bevel: 0.2, side: S.glassDark });
            m.lathe(-l * 0.18, -w * 0.1, [[w * 0.15, h - 0.1], [w * 0.15, h + 0.3], [w * 0.11, h + 0.5]], S.steelDark, { n: 8, bottom: null, top: S.steel });
            m.box(-l * 0.48, -w * 0.15, h * 0.1, -l * 0.4, w * 0.15, h * 0.74, S.steelDark, { bevel: 0.15 });
            for (const s of [-1, 1]) m.box(-l * 0.2, s * w * 0.46 - 0.2, h * 0.3, l * 0.05, s * w * 0.46 + 0.35, h * 0.55, S.steelDark);
        });
        m.part(barrel, { parent: name, pivot: [l * 0.26, 0, h * 0.46] });
        m.push().move(l * 0.26, 0, h * 0.46).rotY(-up).move(-l * 0.26, 0, -h * 0.46);
        for (const q of guns) {
            m.box(l * 0.24, q - 1, h * 0.28, l * 0.5, q + 1, h * 0.72, S.steelDark, { bevel: 0.4 });
            m.push().move(l * 0.46, q, h * 0.48).rotY(RIGHT);
            m.lathe(0, 0, [[r + 0.4, 0], [r + 0.4, reach * 0.3], [r, reach * 0.35], [r * 0.82, reach]], S.steelLight, { n: 8, top: S.dark, bands: [mat, mat, S.steelLight] });
            small(m, () => { m.lathe(0, 0, [[r * 0.8, reach - 1.4], [r + 0.3, reach - 1.2], [r + 0.3, reach], [r * 0.55, reach], [r * 0.5, reach - 0.8]], S.brake, { n: 8, ...RING }); m.lathe(0, 0, [[r + 0.2, reach * 0.26], [r + 0.6, reach * 0.28], [r + 0.6, reach * 0.33], [r, reach * 0.35]], S.steelDark, { n: 8, ...RING }); });
            m.pop();
            if (muzzle) m.point('muzzle', l * 0.46 + reach, q, h * 0.48);
        }
        m.pop();
        m.pop();
        m.now = home;
        return m;
    },
    // Machine gun on a pedestal behind a shield. 130
    mount(m, x, y, z, yaw = 0, { shield = S.steel, twin = false } = {}) {
        return small(m, () => {
            m.push().move(x, y, z).rotZ(yaw);
            m.lathe(0, 0, [[0.8, 0], [0.4, 0.5], [0.35, 1.7]], S.steelDark, { n: 6, bottom: null });
            m.box(-0.9, -0.5, 1.7, 0.8, 0.5, 2.5, S.gun, { bevel: 0.2 });
            for (const q of twin ? [-0.35, 0.35] : [0]) { m.rod([0.8, q, 2.2], [4, q, 2.4], 0.24, S.gun, { n: 5, top: S.dark }); m.rod([1, q, 2.2], [2.4, q, 2.3], 0.36, S.jacket, { n: 6 }); }
            if (shield) for (const s of [-1, 1]) m.extrude('x', [[s * 0.3, 1.2], [s * 1.6, 1.4], [s * 1.5, 3.3], [s * 0.3, 3.6]], 0.7, 0.95, shield);
            m.box(-0.8, 0.5, 1.6, 0.2, 1.1, 2.5, S.can);
            m.pop();
        });
    },
    // Three torpedo tubes on a turning mount. 150
    torpedoes(m, x, y, z, yaw = 0, { n = 3, l = 6.4, r = 0.62, mat = S.steel } = {}) {
        return small(m, () => { m.push().move(x, y, z).rotZ(yaw); m.cyl(0, 0, 0, 0.7, 1.1, 0.9, S.steelDark, { n: 8 }); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + RIGHT, [q, v] = n === 1 ? [0, 1.4] : [cos(a) * r * 1.2, 1.6 + sin(a) * r * 1.2 + r * 0.3]; m.push().move(-l / 2, q, v).rotY(RIGHT).lathe(0, 0, [[r, 0], [r, l], [r * 0.7, l], [r * 0.7, l - 0.5]], mat, { n: 7, ...RING }).poly(circle(0, 0, r, 7).map(([a, b]) => [a, b, 0]), [0, 0, -1], S.steelDark).poly(circle(0, 0, r * 0.7, 7).map(([a, b]) => [a, b, l - 0.4]), [0, 0, 1], S.tubeRed).pop(); } for (const q of [-0.25, 0.3]) m.box(l * q, -r * 2.2, 0.6, l * q + 0.5, r * 2.2, 0.6 + r * 3.4, S.steelDark); m.pop(); });
    },
    // ---------------------------------------------------------------- below the water
    // Propeller on its shaft with bracket and nut; the part and animation `name`. 130
    screw(m, name, x, y, z, r = 1.9, { blades = 4, turn = 1, shaft = 6, mat = S.bronze } = {}) {
        const home = m.now;
        small(m, () => { m.rod([x + 0.5, y, z], [x + shaft, y, z + shaft * 0.1], 0.32, S.steel, { n: 5, ...RING }); m.beam([x + 1, y, z], [x + 1.6, y * 0.92, z + r * 1.2], 0.35, 0.8, S.steelDark); });
        m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
        small(m, () => {
            m.push().move(x, y, z).rotY(-RIGHT);
            m.lathe(0, 0, [[r * 0.24, -0.6], [r * 0.24, 0.3], [0, 0.9]], mat, { n: 6, open: true });
            m.pop();
        });
        m.detail(() => {
            m.push().move(x, y, z).rotY(-RIGHT);
            for (let i = 0; i < blades; i++) { m.push().rotZ((i * TAU) / blades); m.face({ pts: [[r * 0.2, -0.25, -0.35 * turn], [r * 0.62, -r * 0.42, -0.5 * turn], [r, -0.1, 0], [r * 0.7, r * 0.36, 0.5 * turn], [r * 0.2, 0.25, 0.35 * turn]], nrm: Array(5).fill([0, 0, 1]), uv: [[0, 0], [1, 0], [2, 0.6], [1, 1.4], [0, 0.8]], tris: [[0, 1, 2], [0, 2, 3], [0, 3, 4]], mat, size: [2, 1.4] }); m.pop(); }
            m.pop();
        });
        m.now = home;
        return m.anim(name, { kind: 'spin', part: name, axis: [1, 0, 0], turnsPerSecond: 1.6 * turn });
    },
    // Rudder blade below the stern. 24
    rudder(m, x, y, z0, z1, l = 2.4, mat = S.steelDark) { return small(m, () => m.loft([[[x - l, y, z0], [x, y - 0.3, z0], [x + 0.4, y, z0], [x, y + 0.3, z0]], [[x - l * 0.8, y, z1], [x, y - 0.35, z1], [x + 0.5, y, z1], [x, y + 0.35, z1]]], mat, { crease: 40 })); },
    // Bilge keels and the places the wake comes from. 24
    keels(m, h, x0, x1, z = -2.2, mat = M.paint('brick:2')) { return m.both(() => { m.beam([x0, h.half(x0, z) + 0.1, z], [x1, h.half(x1, z) + 0.1, z], 1, 0.3, mat); m.point('wake', h.stem * 0.8, h.half(h.stem * 0.8, 0), 0).point('wake', h.stern + 1, h.half(h.stern, 0) * 0.6, 0); }); },
    // Small figure of the crew in a coloured shirt. 34
    sailor(m, x, y, z, shirt = 'gold:4.6', yaw = 0) { return small(m, () => { m.push().move(x, y, z).rotZ(yaw); m.box(-0.3, -0.45, 0, 0.3, 0.45, 1.3, S.trousers); m.box(-0.38, -0.62, 1.3, 0.38, 0.62, 2.5, shirtOf(shirt)); m.ball(0.05, 0, 2.95, 0.42, shirtOf(shirt), { n: 5, rows: 3 }); m.pop(); }); },
};
Object.assign(S, {
    boatCover: M.paint('orange:3.6', { kind: 'none' }),
    rope: M.make((o, s, t) => M.set(o, 'sand:4', mod(t, 0.7) < o.px ? 0.7 : 1), { edge: 0, kind: 'none' }),
    trousers: M.paint('ink:7', { kind: 'none' }),
});
const shirts = new Map();
const shirtOf = (c) => { if (!shirts.has(c)) shirts.set(c, M.paint(c, { kind: 'none' })); return shirts.get(c); };
export { G, M, S, circle, row, small };
