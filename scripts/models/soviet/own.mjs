// Pieces that the structures of the Soviets and of Yuri share and the building kit has not: banners, loudspeakers, clocks, brick stacks, sentry boxes,
// fire boards, heaps of coal, gear of the drill yard. Units and levels as in lib/house.mjs; "in the frame of a wall" = inside H.on().
import { H, M, MAT, TAU, TEAM, TEAMDARK } from '../lib/house.mjs';
import { hash, noise3 } from '../lib/noise.mjs';

export const BRICK = H.brick('brick:3.5'), BRICKDARK = H.brick('brick:2.7'), COARSE = H.concrete('stone:4.3'), GRANITE = H.stone('stone:5'), GILT = H.plate('gold:4.8', { gloss: 0.5 }), INK = H.plate('ink:4');
// Cast bronze, painted calm: the renderer browns it, polishes its edges and lets verdigris run down.
export const BRONZE = M.paint('copper:3.5', { grain: 0.1, spread: 0.3, kind: 'copper', surface: 'cast' });
// Ore as the miners bring it: ochre lumps, some of which shine.
export const ORE = M.make((o, s, t, w, h, X, Y, Z) => { const q = hash(Math.floor(X * 0.8 + Z * 0.5), Math.floor(Y * 0.8 + Z * 0.6), 5); M.set(o, q > 0.9 ? 'gold:6' : q > 0.55 ? 'gold:4.6' : q > 0.2 ? 'gold:3.8' : 'gold:3'); }, { kind: 'none', surface: 'gravel', edge: 0.2, place: true });
// Slanted stripes in the colours of the owner.
export const STRIPES = M.hazard({ a: 'team:4.4', b: 'white:5.6', pitch: 5 }), WARN = M.hazard();
export const star5 = (x, y, r, k = 0.4) => { const q = Math.hypot(x, y) / r; if (q > 1) return false; const a = Math.abs(M.mod(Math.atan2(y, x) - TAU / 4 + TAU / 10, TAU / 5) - TAU / 10), C = Math.cos(TAU / 10) * k, K = Math.sin(TAU / 10) * k; return (C - 1) * q * Math.sin(a) - K * (q * Math.cos(a) - 1) > 0; };
export const circle = (r, n, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (TAU * (i + turn)) / n; return [r * Math.cos(a), r * Math.sin(a)]; });

// ---------------------------------------------------------------- cloth
const bannerCloth = (torn, field, ink) => H.once(`banner ${torn} ${field} ${ink}`, () => {
    const base = H.canvas(field);
    return M.make((o, s, t, w, h, ...at) => {
        base.shade(o, s, t, w, h, ...at);
        const low = torn ? h * (0.2 + 0.34 * noise3(s * 0.45, 1.3, 0) + 0.2 * noise3(s * 1.7, 4.1, 0)) : 0;
        if (torn && (t < low || noise3(s * 0.4, t * 0.4, 7) > 0.78)) { o.index = 0; return; }
        const rim = Math.min(s, w - s);
        if (star5(s - w / 2, t - h + w * 0.66, w * 0.36) || (rim > 0.45 && rim < 0.8) || (rim > 0.45 && ((t > 2.2 && t < 2.7) || (t > 3.3 && t < 4.6)))) M.set(o, ink, o.tone);
        else if (torn && t < low + 0.8) M.set(o, 'soot:3');
    }, { kind: 'none', surface: 'canvas', edge: 0.3, cut: torn });
});
// Long banner with a star on an iron arm in the frame of a wall: x = middle, z = its upper edge. The lower end moves in the wind. 90 / 130
export function banner(m, x, z, { w = 6.4, h = 28, reach = 1.5, field = 'team:4.2', ink = 'white:5.8', cords = true } = {}) {
    const mat = bannerCloth(m.damaged, field, ink), [, , top] = m.at3([x, 0, z]), before = m.wind;
    H.bar(m, [x - w / 2 - 0.9, reach, z], [x + w / 2 + 0.9, reach, z], 0.24, MAT.steelDark);
    m.detail(() => { for (const s of [-1, 1]) { const q = x + s * (w / 2 - 0.6); m.box(q - 0.15, -0.1, z - 0.2, q + 0.15, reach + 0.1, z + 0.2, MAT.steelDark); m.ball(x + s * (w / 2 + 1), reach, z, 0.42, GILT, { n: 6, rows: 4 }); } });
    const cloth = (cols, rows) => {
        m.wind = (...p) => Math.max(0, Math.min(1, (top - p[2]) / h)) ** 1.4 * 0.22;
        for (const [k, side] of [[0, 1], [-0.12, -1]]) {
            const P = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => { const t = 1 - j / rows, s = i / cols; return [x - w / 2 + w * s, reach + k + Math.sin(s * TAU * 1.5 + t * 2.6) * 0.34 * t + 0.1, z - 0.1 - h * t]; }));
            m.skin(P, mat, { closed: false, crease: 70, flip: side < 0, size: [w, h] });
        }
        m.wind = before;
    };
    m.texels(5, () => { m.core(() => cloth(2, 3)); m.detail(() => m.level(() => cloth(4, 4), () => cloth(8, 8))); });
    if (cords) m.fine(() => { for (const s of [-1, 1]) m.rod([x + s * (w / 2 + 0.7), reach, z - 0.1], [x + s * (w / 2 + 0.7), reach + 0.1, z - 5.4], 0.09, GILT, { n: 4, r1: 0.2 }); });
    return m;
}

// ---------------------------------------------------------------- signs of power
// Star with raised ridges, standing upright on (x, z) of a wall frame: cast metal, seen from the front; back = also from behind. 20 / 40
export function castStar(m, x, z, r, { mat = GILT, y = 0, high = r * 0.2, back = false, k = 0.4 } = {}) {
    const P = Array.from({ length: 10 }, (_, i) => { const a = (TAU * i) / 10 + TAU / 4, q = i & 1 ? r * k : r; return [x + q * Math.cos(a), z + q * Math.sin(a)]; });
    for (const s of back ? [1, -1] : [1]) for (let i = 0; i < 10; i++) { const [a, b] = [P[i], P[(i + 1) % 10]], pts = [[x, y + s * high, z], [a[0], y, a[1]], [b[0], y, b[1]]], u = pts[1].map((v, q) => v - pts[0][q]), v = pts[2].map((w, q) => w - pts[0][q]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; m.poly(pts, n[1] * s > 0 ? n : n.map((c) => -c), mat); }
    return m;
}
// The star on the top of a roof, on a rod with a ball: x y z = tip of the roof. Seen from all sides. 60 / 110
export function finial(m, x, y, z, { r = 4, rod = 3.6, turn = 0, mat = GILT } = {}) {
    m.core(() => m.cyl(x, y, z - 0.6, z + rod + r * 0.6, 0.5, 0.3, mat, { n: 4 }));
    m.detail(() => m.round(0.9, (n) => m.lathe(x, y, [[0.9, z - 0.6], [0.5, z + 0.2], [0.8, z + 0.9], [0.5, z + 1.5], [0.24, z + 1.8], [0.24, z + rod + r * 0.6]], mat, { n: Math.max(6, n), smooth: true })));
    return H.stand(m, x, y, z + rod + r, turn, () => castStar(m, 0, 0, r, { mat, back: true, high: r * 0.17 }));
}

// Steep roof of sheet over a rectangle: all sides meet in one point, the eaves swing out. Returns the height of the tip. 60 / 150
export function tent(m, [x0, y0, x1, y1], z, h, { over = 2.4, mat = H.sheet('team:4.2', 0, 3.2), hips = H.plate('team:3.6'), trim = MAT.steelDark, knee = 0.16, flare = 1.6 } = {}) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2, ring = (q, up) => [[cx - a - q, cy - b - q, up], [cx + a + q, cy - b - q, up], [cx + a + q, cy + b + q, up], [cx - a - q, cy + b + q, up]], tip = [cx, cy, z + h], low = ring(over, z - 0.2), mid = ring(-a * knee * 0.8 + flare * 0.2, z + h * knee), N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, [u, v] = N[i]; m.poly([low[i], low[j], mid[j], mid[i]], [u, v, 1.4], mat); m.poly([mid[i], mid[j], tip], [u, v, 0.6], mat); m.poly([low[i], low[j], low[j].with(2, z - 1.3), low[i].with(2, z - 1.3)], [u, v, 0], trim); }
    m.poly(ring(over, z - 1.3), [0, 0, -1], trim);
    m.detail(() => { for (let i = 0; i < 4; i++) { m.beam(low[i], mid[i], 0.8, 0.8, hips); m.beam(mid[i], tip, 0.8, 0.8, hips); } });
    for (let i = 0; i < 4; i++) for (const t of [0.2, 0.5, 0.8]) { const p = low[i], q = low[(i + 1) % 4]; m.point('eave', p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, z - 1.3); }
    return z + h;
}

// ---------------------------------------------------------------- loudspeakers, clocks
// Horn loudspeaker at the origin of the frame, pointing along +y. 60 / 100
export function horn(m, { s = 1, mat = H.plate('stone:4.4') } = {}) {
    m.push().rotX(-TAU / 4).scale(s);
    m.detail(() => m.level(() => m.lathe(0, 0, [[0.6, -1.8], [0.5, 0], [0.9, 2.3], [1.9, 3.5]], mat, { n: 8, top: MAT.void }), () => m.lathe(0, 0, [[0.4, -1.8], [0.62, -1.6], [0.62, -0.3], [0.32, 0], [0.5, 1.2], [1, 2.5], [1.9, 3.5], [1.78, 3.5], [0.85, 2.4]], mat, { n: 16, top: MAT.void })));
    m.core(() => m.cyl(0, 0, -1.6, 3.5, 0.4, 1.9, mat, { n: 4, top: MAT.void }));
    return m.pop();
}
// Little pitched roof over a door on two timber brackets, in the frame of a wall: x = middle, z = its eaves. Reaches into the wall. 60 / 130
export function porch(m, x, z, { w = 13, out = 6, rise = 4, mat = H.tile('gun:4.4'), trim = MAT.trim, beam = MAT.oak } = {}) {
    const a = w / 2 + 0.8;
    for (const s of [-1, 1]) { m.extrude('y', [[x + s * a, z], [x, z + rise], [x, z + rise + 0.9], [x + s * a, z + 0.8]], -0.3, out, mat, { end: trim }); m.box(x + s * (w / 2 - 0.9) - 0.4, -0.2, z - 0.75, x + s * (w / 2 - 0.9) + 0.4, out - 0.7, z + 0.1, beam); }
    return m.detail(() => { m.poly([[x - w / 2, out - 0.6, z], [x + w / 2, out - 0.6, z], [x, out - 0.6, z + rise - 0.2]], [0, 1, 0], trim); m.box(x - 0.45, -0.2, z + rise + 0.5, x + 0.45, out + 0.12, z + rise + 1.25, mat); for (const s of [-1, 1]) { const q = x + s * (w / 2 - 0.9); m.box(q - 0.36, -0.2, z - 5.6, q + 0.36, 0.7, z - 0.6, beam); m.beam([q, 0.4, z - 5.2], [q, out - 1.6, z - 0.6], 0.62, 0.62, beam); } });
}
// Horns on a bracket of a mast or a corner at (x, y, z): list of directions in degrees, 0 = +x, 90 = +y.
export const horns = (m, x, y, z, list, { s = 1, mat } = {}) => { for (const [i, a] of list.entries()) { const q = (a * Math.PI) / 180; m.push().move(x, y, z + (i % 2) * 0.5).rotZ(q - TAU / 4); m.detail(() => m.box(-0.18, -0.2, -0.18, 0.18, 1.9 * s, 0.18, MAT.steelDark)); m.move(0, 3.2 * s, 0).rotX(0.12); horn(m, { s, mat }); m.pop(); } return m; };
// Dial of a tower clock: lit from behind at night.
const DIAL = H.once('dial', () => { const lit = H.lamp('white'); return M.make((o, s, t, w, h, ...at) => { const x = (s - w / 2) / (w / 2), y = (t - h / 2) / (h / 2), r = Math.hypot(x, y); lit.shade(o, s, t, w, h, ...at); if (r > 0.92) { M.set(o, 'ink:4'); return; } const a = M.mod(Math.atan2(y, x), TAU / 12), q = Math.min(a, TAU / 12 - a) * r, main = Math.abs(M.mod(Math.atan2(y, x) + TAU / 24, TAU / 4) - TAU / 24) < TAU / 24; if (r > (main ? 0.58 : 0.7) && r < 0.88 && q < (main ? 0.075 : 0.045)) M.set(o, 'ink:4'); }, { edge: 0 }); });
// Tower clock of radius r in the frame of a wall, (x, z) = its middle. name = prefix of its two hands, which turn; axis = direction the wall faces. 90 / 130
export function clock(m, x, z, r, name, axis, { rim = MAT.steelDark, at = 1.83 } = {}) {
    const now = m.now, group = m.parts[now].name;
    m.round(r, (n) => { const P = circle(1, Math.max(12, n)).map(([a, b]) => [x + a * r, z + b * r]); m.extrude('y', P, -0.2, 0.5, rim, { end: m.damaged ? MAT.void : DIAL }); });
    m.detail(() => m.round(r, (n) => { m.push().move(x, 0, z).rotX(-TAU / 4); m.lathe(0, 0, [[r + 0.7, 0], [r + 0.7, 1], [r + 0.2, 1.2], [r - 0.1, 0.5]], rim, { n: Math.max(14, n), open: true, bottom: null }); m.pop(); }));
    for (const [id, long, wide, y, share] of [['h', 0.52, 0.8, 0.72, at], [`m`, 0.8, 0.5, 1, 0.15]]) {
        m.part(`${name}${id}`, { parent: group, pivot: [x, y, z], casts: false });
        m.push().move(x, y, z).rotY(share * TAU / (id === 'h' ? 12 : 1));
        m.box(-wide / 2, -0.08, -r * 0.16, wide / 2, 0.1, r * long, INK);
        m.pop();
        m.anim(`${name}${id.toUpperCase()}`, { kind: 'spin', part: `${name}${id}`, axis, turnsPerSecond: id === 'h' ? 1 / 720 : 1 / 60 });
    }
    m.now = now;
    return m.detail(() => m.push().move(x, 0, z).rotX(-TAU / 4).cyl(0, 0, 0.5, 1.2, 0.5, 0.4, INK, { n: 8 }).pop());
}

// ---------------------------------------------------------------- stacks
// What a hit has left of the head of a stack: a ragged edge around the flue, from the height z up.
function brokenHead(m, x, y, z1, r, z, at, mat) {
    const n = 14, ragged = circle(1, n).map(([a, b], i) => [a, b, z + (z1 - z) * (0.12 + 0.78 * (0.5 + 0.5 * Math.sin((i / n) * TAU + x)) * (0.55 + 0.45 * hash(i, 3, 41)))]), row = (q, up) => ragged.map(([a, b, top]) => [x + a * q, y + b * q, up ?? top]);
    m.skin([row(at(z), z), row(at(z1) + 0.05), row(r - 0.9), row(r - 1, z - 1)], mat, { crease: 20 });
    m.poly(row(r - 1, z - 1), [0, 0, 1], MAT.void);
}
// Round stack of brick, concrete or steel from z0 to z1, radius r0 at the foot and r1 at the head, with iron hoops, rungs on the side `climb` (degrees)
// and a corbelled head. Sets `chimney`. 60 / 260 / 520
export function stack(m, x, y, z0, z1, { r0 = 3.6, r1 = 2.6, mat = BRICK, head = mat, hoops = Math.round((z1 - z0) / 10), climb = 90, rungsFrom = z0 + 8, band, point = 'chimney', lining = MAT.void } = {}) {
    const at = (z) => r0 + ((r1 - r0) * (z - z0)) / (z1 - z0), e = Math.max(0.35, r1 * 0.16);
    if (m.damaged) brokenHead(m, x, y, z1, r1, z1 - Math.min(9, r1 * 2.4), at, mat);
    else {
        m.core(() => m.lathe(x, y, [[at(z1 - 4.4), z1 - 4.4], [r1 + e, z1 - 3.4], [r1 + e * 0.4, z1]], head, { n: 8, top: lining, bottom: null }));
        m.detail(() => m.texels(3, () => m.round(r0, (n) => m.lathe(x, y, [[at(z1 - 4.4), z1 - 4.4], [r1 + e, z1 - 3.6], [r1 + e, z1 - 2.2], [r1 + e * 0.3, z1 - 1.6], [r1 + e * 0.3, z1], [r1 - 0.7, z1], [r1 - 0.8, z1 - 3]], head, { n, bottom: null, top: lining }))));
    }
    const top = m.damaged ? z1 - Math.min(9, r1 * 2.4) : z1 - 4.4;
    m.core(() => m.lathe(x, y, [[r0, z0], [at(top), top]], mat, { n: 8, open: true }));
    m.detail(() => m.texels(3, () => m.round(r0, (n) => m.lathe(x, y, [[r0, z0], [at(top), top]], mat, { n, open: true }))));
    if (band) m.round(r0, (n) => { for (const [a, b, c] of band.filter((q) => q[1] <= top)) m.lathe(x, y, [[at(a) + 0.12, a], [at(b) + 0.12, b]], c, { n, open: true, bottom: null }); });
    m.detail(() => m.round(r0, (n) => { for (let i = 1; i <= hoops; i++) { const z = z0 + ((z1 - z0 - 5) * i) / (hoops + 0.5), r = at(z) + 0.14; if (z > top - 0.4) continue; m.lathe(x, y, [[r - 0.2, z - 0.3], [r, z - 0.3], [r, z + 0.3], [r - 0.2, z + 0.3]], MAT.steelDark, { n, open: true, bottom: null }); } }));
    if (climb !== null) { const a = (climb * Math.PI) / 180; m.fine(() => { for (let z = rungsFrom; z < z1 - 4; z += H.SIZE.rung) { const r = at(z); m.push().move(x, y, z).rotZ(a - TAU / 4); for (const s of [-1, 1]) m.box(s * 1.2 - 0.1, r - 0.4, -0.1, s * 1.2 + 0.1, r + 1, 0.1, MAT.steelDark); m.box(-1.3, r + 0.84, -0.12, 1.3, r + 1.06, 0.12, MAT.steelDark); m.pop(); } }); }
    return point ? m.point(point, x, y, z1 + 0.4) : m;
}

// ---------------------------------------------------------------- heaps
// Heap of coal, ore or sand: rx, ry = its half axes, h = height. Lumps lie on it and around it. 40 / 200 / 420
export function heap(m, x, y, z, rx, ry, h, { mat = M.paint('ink:5', { kind: 'masonry', surface: 'gravel', grain: 0.5, spread: 3 }), lumps = Math.round(rx * ry * 0.4), size = 1, seed = 1, spill = 1.12 } = {}) {
    const R = (a, k) => 0.86 + noise3(Math.cos(a) * 1.7 + seed * 5, Math.sin(a) * 1.7, k) * 0.3, row = (n, k, q, up) => Array.from({ length: n }, (_, i) => { const a = (TAU * i) / n; return [x + rx * k * R(a, q) * Math.cos(a), y + ry * k * R(a, q) * Math.sin(a), z + up]; });
    const rows = [row(12, 1, 0, -0.1), row(12, 0.82, 1, h * 0.3), row(12, 0.52, 2, h * 0.68), row(12, 0.24, 3, h * 0.94), row(12, 0.08, 4, h)];
    m.level(() => m.loft([row(8, 1, 0, -0.1), row(8, 0.62, 1, h * 0.6), row(8, 0.2, 2, h)], mat, { crease: 30 }), () => m.loft(rows, mat, { crease: 24 }));
    const lump = (p, s, i) => { m.push().move(...p).rotZ(i * 2.4).rotX(hash(i, 5, seed) * 6); m.lathe(0, 0, [[s * 0.55, -s * 0.55], [s, 0], [s * 0.5, s * 0.6]], mat, { n: 5 }); m.pop(); };
    // Lumps on the edges of the heap, so that each one touches it, and some that rolled away.
    return m.fine(() => { for (let i = 0; i < lumps; i++) { const s = size * (0.4 + hash(i, 3, seed) * 0.55), t = hash(i, 2, seed) * 5.6, k = Math.floor(hash(i, 1, seed) * 12), j = Math.floor(t), f = t - j; if (j < 4) lump(rows[j][k].map((v, q) => v + (rows[j + 1][k][q] - v) * f), s, i); else { const a = hash(i, 4, seed) * TAU, q = 1 + (t - 4) * 0.625 * (spill - 1) + 0.06; if (spill > 1) lump([x + rx * q * Math.cos(a), y + ry * q * Math.sin(a), z + s * 0.3], s * 0.8, i); } } });
}
// Bin of planks with coal in it, open to +y in its frame. w x d, boards h high.
export function coalBin(m, x, y, z, { w = 14, d = 10, h = 7, turn = 0, seed = 1, mat } = {}) {
    return H.stand(m, x, y, z, turn, () => {
        for (const s of [-1, 1]) m.box(s * w / 2 - 0.3, -d / 2, 0, s * w / 2 + 0.3, d / 2 - 1, h, MAT.board);
        m.box(-w / 2, -d / 2 - 0.3, 0, w / 2, -d / 2 + 0.3, h, MAT.board); m.box(-w / 2 + 0.3, d / 2 - 1.4, 0, w / 2 - 0.3, d / 2 - 0.9, h * 0.34, MAT.board);
        m.detail(() => { for (const s of [-1, 1]) for (const q of [-d / 2 + 0.06, d / 2 - 1]) m.box(s * w / 2 - 0.5, q - 0.5, 0, s * w / 2 + 0.5, q + 0.5, h + 0.7, MAT.oak); });
        heap(m, 0, -0.6, 0, w * 0.5, d * 0.45, h * 0.86, { seed, mat, spill: 0.9 });
    });
}
// ---------------------------------------------------------------- tools and things of daily life
const HANDLE = H.wood('timber:4.4'), RED = H.plate('red:4.2');
// Shovel leaning or standing: from its blade at the origin up along +z, 12 units long.
export function shovel(m, { long = 11 } = {}) { m.rod([0, 0, 2.6], [0, 0, long], 0.17, HANDLE, { n: 5 }); m.box(-0.85, -0.1, 0, 0.85, 0.1, 2.8, MAT.steel); return m.box(-0.6, -0.14, long - 0.3, 0.6, 0.14, long, HANDLE); }
export const bucket = (m, x, y, z, { r = 1.15, h = 2.3, mat = MAT.zinc, full = null } = {}) => m.detail(() => { m.round(r, (n) => m.lathe(x, y, [[r * 0.76, z], [r, z + h], [r - 0.12, z + h], [r * 0.8, z + h * 0.5]], mat, { n: Math.max(8, n), top: full ?? MAT.dark })); m.fine(() => m.pipe([[x - r, y, z + h - 0.1], [x - r * 0.7, y + 0.5, z + h + 0.8], [x + r * 0.7, y + 0.5, z + h + 0.8], [x + r, y, z + h - 0.1]], 0.07, MAT.steelDark, { n: 3 })); });
// Board with the tools against fire in the frame of a wall, a box of sand below it: x = middle, z = lower edge, ground = height of the ground. 90 / 260
export function fireBoard(m, x, z, { w = 9.4, h = 8.6, ground = 0, sand = true } = {}) {
    m.detail(() => {
        const a = x - w / 2, b = x + w / 2; m.box(a, -0.1, z, b, 0.35, z + h, H.planks('white:5')); H.frame(m, a - 0.3, z - 0.3, b + 0.3, z + h + 0.3, 0.7, -0.1, 0.6, RED);
        for (const [q, s] of [[a + 2.3, 1], [b - 2.3, -1]]) m.push().move(q, 1.2, z + 3.1).rotY(s * 0.06).lathe(0, 0, [[0.1, -1.9], [1.1, 1.4]], RED, { n: 9, top: MAT.dark }).pop();
        m.push().move(x - 1.1, 0.7, z + 0.9).rotY(-0.05); shovel(m, { long: 7 }); m.pop();
        m.rod([x + 1.2, 0.65, z + 0.8], [x + 1.4, 0.65, z + h - 0.8], 0.17, HANDLE, { n: 5 }); m.box(x + 0.4, 0.5, z + h - 2.6, x + 2.9, 0.8, z + h - 1.3, RED);
        m.rod([a + 0.6, 0.7, z + h - 0.5], [b - 0.6, 0.7, z + h - 0.9], 0.15, HANDLE, { n: 4 }); m.box(b - 1.2, 0.55, z + h - 1.8, b - 0.8, 0.85, z + h - 0.6, RED);
        if (sand) { m.box(x - 4.4, 0.3, ground, x + 4.4, 5, ground + 4.2, RED); m.push().move(0, 0.3, ground + 4.2).rotX(0.16); m.box(x - 4.6, 0, 0, x + 4.6, 5, 0.35, RED); m.pop(); }
    });
    return m;
}
// Barrow with one wheel, its tray along +x; load = material of the heap in it.
export const barrow = (m, x, y, z, { turn = 0, load } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    m.loft([[[-2.6, -1.6, 2.4], [2, -1.4, 2.2], [2, 1.4, 2.2], [-2.6, 1.6, 2.4]], [[-3.6, -2.4, 4.4], [3.4, -2.1, 4.6], [3.4, 2.1, 4.6], [-3.6, 2.4, 4.4]]], H.plate('steel:3.8'), { crease: 1, end: load ? MAT.void : MAT.dark });
    if (load) m.lathe(-0.1, 0, [[2.5, 4.2], [1.4, 5.2], [0.2, 5.6]], load, { n: 7, open: true });
    for (const s of [-1, 1]) { m.beam([-7, s * 1.7, 3.6], [4.2, s * 0.6, 1.5], 0.36, 0.36, HANDLE); m.beam([-2, s * 1.6, 2.6], [-2.6, s * 1.8, 0], 0.3, 0.3, MAT.steelDark); }
    m.push().move(4.6, -0.35, 1.5).rotX(-TAU / 4); m.round(1.5, (n) => m.cyl(0, 0, 0, 0.7, 1.5, 1.5, MAT.rubber, { n: Math.max(9, n) })); m.pop();
}));
// Cat of the works, lying with its legs drawn in, head towards +y. 60 / 200
export const cat = (m, x, y, z, { turn = 0, mat = H.cloth('sand:3.4'), white = H.cloth('white:5.4') } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    m.push().move(0, 0, 0.95).rotX(-TAU / 4); m.round(0.9, (n) => m.lathe(0, 0, [[0.5, -2.1], [0.95, -1.3], [0.95, 0.1], [0.72, 1.3], [0.4, 1.8]], mat, { n: Math.max(8, n), smooth: true })); m.pop();
    m.ball(0, 2.1, 1.7, 0.66, mat, { n: 8, rows: 6 }); m.ball(0, 2.62, 1.5, 0.3, white, { n: 6, rows: 4 });
    for (const s of [-1, 1]) { m.cyl(s * 0.4, 2.05, 2.1, 2.75, 0.24, 0.02, mat, { n: 4 }); m.box(s * 0.5 - 0.2, 1.1, 0, s * 0.5 + 0.2, 2.7, 0.4, white, { bevel: 0.1 }); }
    m.pipe([[0.3, -1.9, 0.5], [1.2, -1.8, 0.3], [1.5, -0.6, 0.3], [1.35, 0.7, 0.3]], 0.22, mat, { n: 5, r1: 0.12 });
}));
// Pair of high boots standing with their heels at the origin, toes to +y.
export const boots = (m, x, y, z, { turn = 0, mat = H.rubber('ink:4.4') } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => { for (const s of [-0.62, 0.62]) { m.box(s - 0.44, 0, 0, s + 0.44, 2.1, 0.9, mat, { bevel: 0.3 }); m.cyl(s, 0.55, 0.5, 3.1, 0.46, 0.56, mat, { n: 7, top: MAT.void }); } }));

// ---------------------------------------------------------------- steelwork
// Box girder of lattice from a to b (points on the middle of its upper face): w wide, h high, four chords, laced on all sides. 48 / 500 / 700 for 60 units
export function lattice(m, a, b, { w = 6, h = 5, n, mat = MAT.steel, chord = 0.8, lace = 0.34, top = true } = {}) {
    return m.along(a, b, (l) => {
        const k = n ?? Math.max(2, Math.round(l / (h * 1.25))), x = w / 2, at = (i) => (l * i) / k, c = chord / 2;
        for (const s of [-1, 1]) for (const y of [0, -h]) m.box(s * x - c, y - c, 0, s * x + c, y + c, l, mat);
        m.detail(() => { for (let i = 0; i < k; i++) { const [p, q] = i & 1 ? [0, -h] : [-h, 0], [u, v] = i & 1 ? [x, -x] : [-x, x]; for (const s of [-1, 1]) m.beam([s * x, p, at(i)], [s * x, q, at(i + 1)], lace, lace, mat); m.beam([u, -h, at(i)], [v, -h, at(i + 1)], lace, lace, mat); if (top) m.fine(() => m.beam([v, 0, at(i)], [u, 0, at(i + 1)], lace, lace, mat)); } });
        m.detail(() => { for (let i = 0; i <= k; i++) { const z = Math.min(l - c, Math.max(c, at(i))); for (const y of [0, -h]) m.beam([-x, y, z], [x, y, z], lace, lace, mat); m.level(() => {}, () => { for (const s of [-1, 1]) m.beam([s * x, 0, z], [s * x, -h, z], lace, lace, mat); }); } });
    });
}
// Round vessel of plate, silo, tank, tower at (x, y): P = its outline [[r, z], ...] from below, core = a simpler outline for the core, hoops = heights of the
// bands around it (painted below the fine level), n = most sides. Open above and below unless top / bottom are given.
export function vessel(m, x, y, P, mat, { core = P, hoops = [], hoop = MAT.steelDark, top, bottom = null, n: most = 99, smooth = false, out = 0.35, wide = 0.4 } = {}) {
    const r = Math.max(...P.map((p) => p[0])), at = (z) => { const i = Math.max(1, P.findIndex((p) => p[1] >= z)), [a, b] = [P[i - 1], P[i]], t = b[1] === a[1] ? 0 : (z - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * t; }, skin = hoops.length ? hooped(mat, hoops, hoop, wide) : mat;
    m.core(() => m.lathe(x, y, core.map(([a, z]) => [a * 1.03, z]), skin, { n: 8, bottom, top, open: !top }));
    return m.detail(() => m.level(() => m.lathe(x, y, P, skin, { n: Math.min(H.segCoarse(r), 12, most), bottom, top, open: !top, smooth }), () => { const n = Math.min(H.seg(r), most); m.lathe(x, y, P, mat, { n, bottom, top, open: !top, smooth }); for (const z of hoops) { const q = at(z); m.lathe(x, y, [[q + out, z - wide], [q + out, z + wide], [q - 0.1, z + wide + out * 0.4]], hoop, { n, open: true, bottom: null }); } }));
}
// The same surface with bands of another one at the heights `list`.
export const hooped = (mat, list, hoop = MAT.steelDark, wide = 0.4) => H.onceOf(mat, `hoops ${list} ${wide} ${hoop.kind}`, () => ({ ...mat, place: true, shade(o, s, t, w, h, X, Y, Z, seed) { (list.some((z) => Math.abs(Z - z - 0.1) < wide + 0.1) ? hoop : mat).shade(o, s, t, w, h, X, Y, Z, seed); } }));
// Letters painted on a round wall of radius r around (cx, cy): list of { text, a (angle of their middle), z0, z1, w, ink }.
export const lettered = (mat, [cx, cy, r], list) => H.onceOf(mat, `letters ${cx} ${cy} ${JSON.stringify(list)}`, () => ({ ...mat, place: true, shade(o, s, t, w, h, X, Y, Z, seed) {
    mat.shade(o, s, t, w, h, X, Y, Z, seed);
    for (const { text, a, z0, z1, w: wide, ink } of list) {
        const u = wide / 2 - (M.mod(Math.atan2(Y - cy, X - cx) - a + Math.PI, TAU) - Math.PI) * r; if (Z < z0 || Z > z1 || u < 0 || u > wide) continue;
        const { ramp, tone, index } = o, want = {}; M.set(want, ink); H.writing(text, ink, 'soot:0', { border: false }).plain.shade(o, u, Z - z0, wide, z1 - z0);
        if (o.ramp === want.ramp && o.tone === want.tone) o.index = -1; else { o.ramp = ramp; o.tone = tone; o.index = index; }
    }
} }));
// Ladder of the kit, whose rungs are single faces below the fine level. 12 / 90 / 700 for 40 units
export function climb(m, side, at, a, z0, z1, { off = 1.8, wide = 3.6, mat = MAT.galvanised, cage = z1 - z0 > 26 } = {}) {
    m.fine(() => H.ladder(m, side, at, a, z0, z1, { off, wide, mat, cage }));
    return H.on(m, side, at, a, 0, () => {
        const w = wide / 2, top = z1 + H.SIZE.rail + 0.4, R = 2.8, arc = Array.from({ length: 5 }, (_, i) => { const q = (i / 4) * Math.PI; return [i % 4 ? -Math.cos(q) * R * 0.86 : i ? w : -w, off + Math.sin(q) * R * 1.55]; });
        m.core(() => m.box(-w, off - 0.2, z0, w, off + 0.2, z1, mat));
        m.detail(() => m.level(() => {
            for (const s of [-w, w]) { m.box(s - 0.14, off - 0.3, z0, s + 0.14, off + 0.3, top, mat); m.beam([s, off, top - 0.1], [s, -1.4, top - 0.1], 0.3, 0.3, mat); for (let z = z0 + 4; z < z1; z += 16) m.box(s - 0.1, 0, z - 0.2, s + 0.1, off, z + 0.2, mat); }
            for (let z = z0 + H.SIZE.rung; z < z1 + 0.4; z += H.SIZE.rung) m.poly([[-w, off + 0.1, z - 0.12], [w, off + 0.1, z - 0.12], [w, off + 0.1, z + 0.12], [-w, off + 0.1, z + 0.12]], [0, 1, 0], mat);
            if (cage) { for (let z = z0 + 20; z <= top + 0.1; z += 7.2) for (let i = 0; i < 4; i++) { const [p, q] = [arc[i], arc[i + 1]], n = [p[1] - q[1], q[0] - p[0], 0]; for (const k of [1, -1]) m.poly([[...p, z - 0.16], [...q, z - 0.16], [...q, z + 0.16], [...p, z + 0.16]], n.map((v) => v * k), mat); } for (const i of [1, 2, 3]) m.rod([...arc[i], z0 + 20], [...arc[i], top], 0.13, mat, { n: 3 }); }
        }, () => {}));
    });
}
// Round gallery of grating around a vessel at (x, y): radius r0 of the hole, r1 of the rim, z = its upper side; brackets run down to the vessel, whose radius
// `drop` below is `foot`; gaps = list of the fields without a railing (0 points to +x, they go round towards +y). 32 / 330 / 600 with 12 fields
export function gallery(m, x, y, z, r0, r1, { n = 12, rail = MAT.steelDark, mat = MAT.steel, gaps = [], drop = 4, foot = r0, brackets = Math.round(n / 2), rails = true } = {}) {
    const ring = (r, up, k = n) => circle(r, k).map(([a, b]) => [x + a, y + b, up]), quads = (A, B, dir, mat) => A.forEach((p, i) => { const j = (i + 1) % A.length; m.poly([p, A[j], B[j], B[i]], dir, mat); });
    m.core(() => { quads(ring(r0, z, 8), ring(r1, z, 8), [0, 0, 1], mat); quads(ring(r0, z - 0.8, 8), ring(r1, z - 0.8, 8), [0, 0, -1], mat); m.lathe(x, y, [[r1, z - 0.8], [r1, z]], mat, { n: 8, open: true, bottom: null }); });
    return m.detail(() => {
        m.texels(4, () => { quads(ring(r0, z), ring(r1, z), [0, 0, 1], MAT.grating); quads(ring(r0, z - 0.1), ring(r1, z - 0.1), [0, 0, -1], MAT.grating); });
        m.lathe(x, y, [[r1 - 0.2, z - 1.2], [r1 + 0.05, z - 1.2], [r1 + 0.05, z + 0.5], [r1 - 0.2, z + 0.5]], mat, { n, open: true, bottom: null });
        for (const [a, b] of circle(1, brackets, 0.5)) { m.beam([x + a * foot * 0.98, y + b * foot * 0.98, z - drop], [x + a * (r1 - 0.6), y + b * (r1 - 0.6), z - 0.9], 0.5, 0.5, mat); m.beam([x + a * r0, y + b * r0, z - 0.7], [x + a * r1, y + b * r1, z - 0.7], 0.5, 0.8, mat); }
        if (rails) circle(r1 - 0.1, n).forEach(([a, b], i, P) => { if (gaps.includes(i)) return; const [c, d] = P[(i + 1) % n], B = (p, q, r) => m.level(() => m.rod(p, q, r, rail, { n: 3 }), () => m.rod(p, q, r, rail, { n: 6 })); B([x + a, y + b, z], [x + a, y + b, z + H.SIZE.rail], 0.17); if (gaps.includes((i + 1) % n)) B([x + c, y + d, z], [x + c, y + d, z + H.SIZE.rail], 0.17); const bar = (q, r) => B([x + a, y + b, z + q], [x + c, y + d, z + q], r); bar(H.SIZE.rail, 0.18); m.fine(() => bar(H.SIZE.rail / 2, 0.12)); });
    });
}

// Narrow rails from a to b on sleepers: gauge between the rails. 24 / 24 / 900 for 75 units
export function track(m, a, b, { gauge = 3.8, every = 4.4 } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return H.stand(m, a[0], a[1], a[2], Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        m.detail(() => { for (const s of [-1, 1]) { m.box(0, (s * gauge) / 2 - 0.2, 0.2, l, (s * gauge) / 2 + 0.2, 0.9, MAT.steel); m.fine(() => m.box(0, (s * gauge) / 2 - 0.45, 0.2, l, (s * gauge) / 2 + 0.45, 0.4, MAT.rust)); } for (const x of [0.6, l - 0.6]) m.box(x - 0.6, -gauge / 2 - 0.7, 0.1, x + 0.6, gauge / 2 + 0.7, 2, MAT.oak); });
        m.fine(() => { for (let x = 3; x < l - 2; x += every) m.box(x - 0.8, -gauge / 2 - 1.3, -0.3, x + 0.8, gauge / 2 + 1.3, 0.28, MAT.darkwood); });
    });
}
// The segment of a wall below a barrel roof of H.vault() with the same rect, z, h and over, on the side E or W of a barrel along x (S or N along y).
export function lunette(m, side, rect, z, h, over, mat, { t = 1.2, n = 10 } = {}) {
    const [x0, y0, x1, y1] = rect, alongX = side === 'E' || side === 'W', [b0, b1] = alongX ? [y0, y1] : [x0, x1], at = { E: x1, W: x0, S: y1, N: y0 }[side], out = side === 'E' || side === 'S' ? 1 : -1, w = (b1 - b0) / 2 + over, mid = (b0 + b1) / 2, R = (w * w + h * h) / (2 * h), c = z + h - R - 0.6, half = (b1 - b0) / 2 - 0.1;
    const P = Array.from({ length: n + 1 }, (_, i) => { const u = -half + (2 * half * i) / n; return [mid + u, c + Math.sqrt(R * R - u * u)]; });
    return m.extrude(alongX ? 'x' : 'y', [[mid + half, z - 0.2], [mid - half, z - 0.2], ...P], Math.min(at, at - out * t) + 0.05 * out, Math.max(at, at - out * t) - 0.05 * out + (out > 0 ? 0 : 0), mat);
}

// ---------------------------------------------------------------- fire
// Flames of burnt-off gas at (x, y, z): pictures that take turns, the first one is only the pilot flame. Parts <name>Off, <name>0 ..., animation <name>.
export function flame(m, name, x, y, z, { r = 1.8, h = 9, count = 4, seconds = 0.5, lean = [0.5, 0.2] } = {}) {
    const now = m.now, parent = m.parts[now].name, parts = [`${name}Off`], [fire, hot] = [H.lamp('fire'), H.lamp('hot')];
    // One tongue: a = where it starts (angle), q = its radius, high, k = number of the picture. Below it is white hot, its tip orange.
    const tongue = (n, a, off, q, high, k, steps = [[0, 0.6], [0.16, 1], [0.4, 0.82], [0.7, 0.42], [1, 0.04]]) => {
        const row = ([t, w]) => { const wave = Math.sin(t * 5.2 + k * 2.1 + a) * 0.9 * q * t, up = t * high; return circle(q * w, n, k * 0.21 + t * 0.4).map(([c, d]) => [x + c + off * Math.cos(a) * (1 - t * 0.5) + lean[0] * up * t * 0.55 + wave, y + d + off * Math.sin(a) * (1 - t * 0.5) + lean[1] * up * t * 0.55 - wave * 0.7, z + up]); };
        m.loft(steps.map(row), fire, { crease: 80, mats: (i) => (i < 2 ? hot : fire), start: hot });
    };
    m.part(parts[0], { parent, casts: false }); tongue(5, 0, 0, r * 0.45, h * 0.24, 0, [[0, 1], [0.5, 0.7], [1, 0.1]]);
    for (let k = 0; k < count; k++) {
        m.now = now; m.part(`${name}${k}`, { parent, casts: false }); parts.push(`${name}${k}`);
        const high = h * (0.78 + hash(k, 1, 8) * 0.44), side = (i, n, steps) => tongue(n, k * 1.3 + (i * TAU) / 3, r * 0.5, r * 0.5, high * (0.4 + 0.35 * hash(k, i, 12)), k + i * 2, steps);
        m.core(() => tongue(3, 0, 0, r * 1.1, high, k, [[0, 0.6], [0.3, 1], [1, 0.05]]));
        m.detail(() => m.level(() => { tongue(5, 0, 0, r * 0.8, high, k, [[0, 0.6], [0.2, 1], [0.6, 0.6], [1, 0.05]]); side(0, 4, [[0, 0.7], [0.3, 1], [1, 0.05]]); side(1, 4, [[0, 0.7], [0.3, 1], [1, 0.05]]); }, () => { tongue(8, 0, 0, r * 0.8, high, k); for (let i = 0; i < 3; i++) side(i, 6); }));
    }
    m.now = now;
    return m.anim(name, { kind: 'frames', parts, seconds });
}

// ---------------------------------------------------------------- electricity
// Electric arc between a and b: pictures that take turns, each with small branches. The first picture is an empty one, a knob at `knob`: it is what
// one sees without power. Makes the parts <name>Off, <name>0 ... and the animation <name>. 60 to 110 per picture
export function arc(m, name, a, b, { count = 5, seconds = 0.55, amp = 3.4, steps = 11, r = 0.24, colour = 'tesla', knob = a, forks = 2 } = {}) {
    const now = m.now, parent = m.parts[now].name, parts = [`${name}Off`], mat = H.lamp(colour), l = Math.hypot(...b.map((v, i) => v - a[i]));
    m.part(parts[0], { parent, casts: false }); m.ball(...knob, 0.5, MAT.steelDark, { n: 6, rows: 4 });
    for (let k = 0; k < count; k++) {
        m.now = now; m.part(`${name}${k}`, { parent, casts: false }); parts.push(`${name}${k}`);
        const R = (i, j) => hash(k * 31 + j, i, 97) - 0.5, at = (i) => { const t = i / steps, wide = Math.sin(Math.PI * t) ** 0.7 * amp * 2; return a.map((v, j) => v + (b[j] - v) * t + R(i, j) * wide); };
        m.level(() => m.pipe(Array.from({ length: Math.ceil(steps / 3) + 1 }, (_, i) => at(Math.min(steps, i * 3))), r, mat, { n: 3 }), () => m.pipe(Array.from({ length: steps + 1 }, (_, i) => at(i)), r, mat, { n: 4 }));
        m.detail(() => { for (let q = 0; q < forks; q++) { const i = 2 + Math.floor(hash(k, q, 5) * (steps - 4)), from = at(i), way = b.map((v, j) => ((v - a[j]) / l) * 3 + R(q + 20, j) * 9), P = [from, from.map((v, j) => v + way[j] * 0.5 + R(q + 30, j) * 1.6), from.map((v, j) => v + way[j])]; m.pipe(P, r * 0.6, mat, { n: 3, r1: 0.05 }); } });
    }
    m.now = now;
    return m.anim(name, { kind: 'frames', parts, seconds });
}
const PORCELAIN = H.plate('brick:3', { gloss: 0.6 }), GLAZED = H.ceramic('cream:4.8', { gloss: 0.6 }), POLISHED = H.plate('steel:4.8', { gloss: 0.9, grain: 0.02 }), RINGS = H.plate('copper:4.4', { gloss: 0.6 });
// Polished ball around the height z: it mirrors the sky above, the dark line of the horizon and the pale ground below it.
export const mirrorBall = (z, r, [sky, line, ground] = ['steel:5.4', 'gun:3.6', 'steel:4.2']) => H.once(`mirror ${z} ${r} ${sky} ${line} ${ground}`, () => M.make((o, s, t, w, h, X, Y, Z) => { const q = Math.max(-1, Math.min(1, (Z - z) / r + noise3(X * 0.5, Y * 0.5, 3) * 0.14 - 0.07)); if (q > 0.1) M.set(o, sky, 0.8 + q * 0.75); else if (q > -0.16) M.set(o, line, 1.1); else M.set(o, ground, 1.25 + q * 0.7); }, { kind: 'metal', surface: 'none', gloss: 0.8, place: true }));
// Column of porcelain that carries high tension: concrete block, stool of steel, `sections` of ribbed insulator with flanges, rings against sparks and a
// polished ball. z = ground, top = middle of the ball. 110 / 330 / 1100
export function sparkColumn(m, x, y, z, top, { r = 2.5, ball = 4.2, sections = 3, mat = GLAZED, metal = mirrorBall(top, ball), rings = RINGS, stool = TEAM } = {}) {
    const foot = z + 9, end = top - ball - 1.6, p = (end - foot) / sections, sheds = (n, k) => { for (let i = 0; i < sections; i++) { const a = foot + i * p + 0.7, h = p - 1.4, q = r * (1 - i * 0.09); m.lathe(x, y, k ? Array.from({ length: k }, (_, j) => [[q * 0.62, a + (h * j) / k], [q * 1.3, a + (h * (j + 0.34)) / k], [q * 1.22, a + (h * (j + 0.52)) / k], [q * 0.62, a + (h * (j + 0.8)) / k]]).flat().concat([[q * 0.62, a + h]]) : [[q, a], [q * 0.94, a + h]], mat, { n, open: true, bottom: null }); } };
    m.box(x - 5, y - 5, z - 0.2, x + 5, y + 5, z + 3, MAT.foot, { bevel: 0.5 });
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.box(x + i * 3 - 0.55, y + j * 3 - 0.55, z + 2.9, x + i * 3 + 0.55, y + j * 3 + 0.55, foot - 1, MAT.steelDark);
    m.box(x - 3.9, y - 3.9, foot - 1.2, x + 3.9, y + 3.9, foot, stool);
    m.core(() => sheds(7, 0)); m.detail(() => m.level(() => sheds(10, 3), () => sheds(16, 4)));
    m.detail(() => { for (let i = 0; i <= sections; i++) { const q = r * (1 - i * 0.09) + 0.5; m.round(r, (n) => m.cyl(x, y, foot + i * p - 0.65, foot + i * p + 0.65, q, q, MAT.steel, { n })); H.bolts(m, x, y, foot + i * p + 0.6, q * 0.82, 8, { high: 0.3 }); } });
    m.detail(() => { for (const [q, d] of [[ball + 1.6, end + 0.4], [ball + 0.5, end - 3.4]]) { m.round(q, (n) => m.torus(x, y, d, q, 0.46, rings, { n: Math.max(12, n), k: 5 })); for (let i = 0; i < 3; i++) { const a = (TAU * i) / 3; m.rod([x, y, d], [x + q * Math.cos(a), y + q * Math.sin(a), d], 0.2, rings, { n: 4 }); } } });
    m.cyl(x, y, end - 0.6, top - ball * 0.8, 1.3, 1, MAT.steel, { n: 7 });
    m.core(() => m.ball(x, y, top, ball, metal, { n: 8, rows: 5 })); m.detail(() => m.round(ball, (n) => m.ball(x, y, top, ball, metal, { n: Math.max(16, n), rows: Math.max(10, Math.round(n * 0.6)), smooth: true })));
    return m;
}
// Bushing through a wall in its frame: flange, ribbed porcelain that leans outwards, terminal. Returns the point of the terminal in the frame. 14 / 60 / 190
export function bushing(m, x, z, { l = 7, r = 1, lean = 0.35 } = {}) {
    m.push().move(x, 0, z).rotX(-TAU / 4 + lean);
    m.level(() => m.cyl(0, 0, -0.4, l, r, r * 0.55, PORCELAIN, { n: 6 }), () => m.lathe(0, 0, Array.from({ length: 7 }, (_, i) => [[r * 0.7, 0.4 + i], [r * (1.25 - i * 0.07), 0.8 + i], [r * 0.7, 1.1 + i]].map(([a, b]) => [a, (b * l) / 7.4])).flat(), PORCELAIN, { n: 11, smooth: true }));
    m.detail(() => { m.cyl(0, 0, -0.5, 0.4, r * 1.6, r * 1.6, MAT.steel, { n: 10 }); m.cyl(0, 0, l - 0.2, l + 0.9, 0.3, 0.3, POLISHED, { n: 6 }); });
    m.pop();
    return [x, (l + 0.6) * Math.cos(lean), z + (l + 0.6) * Math.sin(lean)];
}
// Cooler: a box of louvres with a fan in its roof. part = name of the fan, which turns; steam rises from it. 60 / 230 / 600
export function cooler(m, x, y, z, { w = 14, d = 9, h = 12, turn = 0, part = 'cooler', mat = H.plate('steel:4.2'), speed = 0.7, point = 'steam' } = {}) {
    H.stand(m, x, y, z, turn, () => {
        m.box(-w / 2, -d / 2, 0, w / 2, d / 2, 1.6, MAT.foot); m.box(-w / 2 + 0.4, -d / 2 + 0.4, 1.6, w / 2 - 0.4, d / 2 - 0.4, h, mat);
        m.detail(() => { for (const s of [-1, 1]) { m.box(-w / 2 + 1.2, s * (d / 2 - 0.4) - 0.12, 2.6, w / 2 - 1.2, s * (d / 2 - 0.4) + 0.12, h - 1.6, H.louvre('gun:4', 1)); m.box(s * (w / 2 - 0.4) - 0.12, -d / 2 + 1.2, 2.6, s * (w / 2 - 0.4) + 0.12, d / 2 - 1.2, h - 1.6, H.louvre('gun:4', 1)); } for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.box(i * (w / 2 - 0.3) - 0.5, j * (d / 2 - 0.3) - 0.5, 1.5, i * (w / 2 - 0.3) + 0.5, j * (d / 2 - 0.3) + 0.5, h + 0.3, MAT.steelDark); });
        const r = Math.min(w, d) * 0.4; m.round(r, (n) => m.lathe(0, 0, [[r + 0.7, h], [r + 0.3, h + 2.2], [r + 0.7, h + 3], [r + 0.4, h + 3], [r, h + 1.9], [r, h + 0.2]], mat, { n, open: true, bottom: null }));
        H.rotor(m, 0, 0, h + 1.6, r - 0.1, { part, blades: 6 });
        m.point(point, 0, 0, h + 3.4);
    });
    return m.anim(part, { kind: 'spin', part, axis: [0, 0, 1], turnsPerSecond: speed });
}
// Yellow triangle with a flash on a wall or a fence, in its frame.
export const flash = (m, x, z, r = 2) => m.detail(() => { const P = (k) => [[x - r * k, z - r * 0.6 * k], [x + r * k, z - r * 0.6 * k], [x, z + r * 1.1 * k]]; m.extrude('y', P(1), 0.06, 0.24, H.plate('gold:5')); m.texels(6, () => m.extrude('y', [[x + 0.12 * r, z + 0.62 * r], [x - 0.3 * r, z + 0.02 * r], [x - 0.02 * r, z + 0.02 * r], [x - 0.12 * r, z - 0.46 * r], [x + 0.3 * r, z + 0.16 * r], [x + 0.04 * r, z + 0.16 * r]], 0.24, 0.32, INK)); });

// ---------------------------------------------------------------- machines
// Steam turbine with its generator on one bed, l along x, to be seen through the windows of a hall. 60 / 200 / 520
export function turboset(m, x, y, z, { l = 26, mat = TEAM, turn = 0 } = {}) {
    return H.stand(m, x, y, z, turn, () => {
        const a = -l / 2, barrel = (n, from, P, c) => { m.push().move(from, 0, 6.6).rotY(TAU / 4); m.lathe(0, 0, P, c, { n }); m.pop(); };
        m.box(a, -3.4, 0, l / 2, 3.4, 3.2, MAT.foot);
        m.round(3.6, (n) => { barrel(n, a + 1, [[1.4, 0], [1.9, 0.6], [2.5, 1], [3.1, l * 0.2], [3.9, l * 0.32], [3.9, l * 0.42], [1.6, l * 0.45]], mat); barrel(n, a + l * 0.54, [[1.2, -0.6], [3, 0], [3.4, 0.6], [3.4, l * 0.34], [3, l * 0.36], [1.5, l * 0.38], [1.5, l * 0.42]], H.plate('steel:4.2')); });
        m.detail(() => { m.push().move(a, 0, 6.6).rotY(TAU / 4).cyl(0, 0, 0.4, l - 0.6, 0.5, 0.5, MAT.chrome, { n: 7 }).pop(); m.box(a + l * 0.6, -3.5, 3.1, a + l * 0.86, 3.5, 5.4, H.plate('steel:3.8')); H.tube(m, [[a + 4, 1.4, 8.6], [a + 4, 1.4, 12.4], [a + 1, 1.4, 12.4], [a + 1, 1.4, 3]], 0.7, MAT.copper); });
        m.fine(() => { for (let q = 0; q < 6; q++) { const s = a + l * 0.58 + q * l * 0.05; m.push().move(s, 0, 6.6).rotY(TAU / 4).cyl(0, 0, 0, 0.3, 3.56, 3.56, MAT.steelDark, { n: 14 }).pop(); } });
    });
}
// Belt conveyor from a to b (points on the belt) between two lattice beams, with a load on it, drums at both ends and trestles at the shares `legs` down
// to `ground`; walk = side with a gangway (1, -1 or 0), hood = sheet over the belt. 60 / 700 / 1500 for 60 units
export function conveyor(m, a, b, { w = 5, load = null, legs = [0.3, 0.8], ground = 0, walk = 1, hood = false, mat = H.plate('gun:4.4'), belt = H.rubber('ink:4.4'), rail = H.plate('gold:4.6') } = {}) {
    const P = (t) => a.map((v, i) => v + (b[i] - v) * t), flat = Math.hypot(b[0] - a[0], b[1] - a[1]), side = [-(b[1] - a[1]) / flat, (b[0] - a[0]) / flat], h = w / 2;
    m.along(a, b, (l) => {
        const n = Math.max(2, Math.round(l / 5.4)), at = (s, y, i) => [s * h, y, (l * i) / n];
        m.core(() => { for (const s of [-1, 1]) m.box(s * h - 0.3, -2.4, 0, s * h + 0.3, 0.5, l, mat); });
        m.detail(() => { for (const s of [-1, 1]) { for (const y of [-2.4, 0.4]) m.beam([s * h, y, 0], [s * h, y, l], 0.5, 0.5, mat); m.level(() => { const k = Math.max(2, Math.round(n / 2)); for (let i = 0; i < k; i++) m.beam([s * h, i & 1 ? 0.4 : -2.4, (l * i) / k], [s * h, i & 1 ? -2.4 : 0.4, (l * (i + 1)) / k], 0.4, 0.4, mat); }, () => { for (let i = 0; i < n; i++) { m.beam(at(s, i & 1 ? 0.4 : -2.4, i), at(s, i & 1 ? -2.4 : 0.4, i + 1), 0.3, 0.3, mat); if (i) m.beam(at(s, -2.4, i), at(s, 0.4, i), 0.3, 0.3, mat); } }); } m.level(() => {}, () => { for (let i = 0; i <= n; i++) m.beam(at(-1, -2.4, i), at(1, -2.4, i), 0.4, 0.4, mat); }); });
        m.box(-h + 0.7, 0, 0.2, h - 0.7, 0.22, l - 0.2, belt); m.detail(() => m.box(-h + 0.9, -1.6, 0.4, h - 0.9, -1.45, l - 0.4, belt));
        m.fine(() => { for (let z = 1.6; z < l; z += 3.2) { m.push().move(-h, -0.25, z).rotY(TAU / 4).cyl(0, 0, 0, w, 0.24, 0.24, MAT.zinc, { n: 6 }).pop(); } });
        m.detail(() => { for (const z of [0.4, l - 0.4]) m.push().move(-h - 0.5, -0.7, z).rotY(TAU / 4).cyl(0, 0, 0, w + 1, 0.95, 0.95, MAT.steelDark, { n: 11 }).pop(); });
        if (load) { m.core(() => m.extrude('z', [[-h + 1.2, 0.2], [h - 1.2, 0.2], [0, 1.2]], 1, l - 1, load)); m.detail(() => { const pile = (step) => { const k = Math.round(l / step), row = (i) => { const q = 0.7 + hash(i, 3, 11) * 0.5, z = 1 + ((l - 2) * i) / k; return [[-h + 1.1, 0.2, z], [-0.7 * q, 0.95 * q, z], [0.5 * q, 1.15 * q, z], [h - 1.1, 0.2, z]]; }; m.skin(Array.from({ length: k + 1 }, (_, i) => row(i)), load, { closed: false, crease: 20 }); }; m.level(() => pile(5), () => pile(1.8)); }); }
        if (hood) { const arc = (r, k) => Array.from({ length: k + 1 }, (_, i) => { const q = Math.PI * (i / k); return [-Math.cos(q) * r, 0.5 + Math.sin(q) * r]; }); m.round(h, () => m.extrude('z', [...arc(h + 0.3, 7), ...arc(h, 7).reverse()], 2, l - 2, H.sheet('steel:4.6', 1), { crease: 40, end: MAT.steelDark })); }
        if (walk) m.detail(() => { const x0 = walk * (h + 0.3), x1 = walk * (h + 5); m.poly([[x0, -2.2, 0], [x1, -2.2, 0], [x1, -2.2, l], [x0, -2.2, l]], [0, 1, 0], MAT.grating); m.beam([x1, -2.3, 0], [x1, -2.3, l], 0.3, 0.6, mat); });
    });
    // Railing of the gangway: posts stand upright, however steep the belt is.
    if (walk) m.detail(() => { const out = walk * (h + 4.8), k = Math.max(2, Math.round(flat / 9)), low = -2.2, Q = (t, up) => { const p = P(t); return [p[0] + side[0] * out, p[1] + side[1] * out, p[2] + low + up]; }; for (let i = 0; i <= k; i++) H.bar(m, Q(i / k, 0), Q(i / k, 8.4), 0.18, rail); H.bar(m, Q(0, 8.4), Q(1, 8.4), 0.2, rail); H.bar(m, Q(0, 4.4), Q(1, 4.4), 0.14, rail); for (let i = 0; i <= k; i++) { const p = P(i / k); m.beam([p[0] + side[0] * walk * h, p[1] + side[1] * walk * h, p[2] + low - 0.3], Q(i / k, -0.3), 0.35, 0.35, mat); } });
    for (const t of legs) { const p = P(t), top = p[2] - 2.6; if (top - ground < 2) continue; const S = (s, k) => [p[0] + side[0] * s * (h + k), p[1] + side[1] * s * (h + k)]; m.core(() => m.beam([...S(0, 0), ground], [...S(0, 0), top + 1], w * 0.8, 1, mat)); for (const s of [-1, 1]) { m.detail(() => { m.beam([...S(s, 2.2 * Math.min(1, (top - ground) / 30)), ground], [...S(s, 0), top], 1.1, 1.1, mat); const [x, y] = S(s, 2.2 * Math.min(1, (top - ground) / 30)); m.box(x - 1.3, y - 1.3, ground - 0.2, x + 1.3, y + 1.3, ground + 0.8, MAT.foot); }); } const f = (top - ground), k = Math.max(1, Math.round(f / 16)); m.detail(() => { for (let i = 0; i < k; i++) { const w0 = 2.2 * Math.min(1, f / 30), q = (j) => w0 * (1 - j / k), z = (j) => ground + (f * j) / k; m.beam([...S(-1, q(i)), z(i) + 1], [...S(1, q(i + 1)), z(i + 1)], 0.4, 0.4, mat); m.beam([...S(1, q(i)), z(i) + 1], [...S(-1, q(i + 1)), z(i + 1)], 0.4, 0.4, mat); if (i) m.beam([...S(-1, q(i)), z(i)], [...S(1, q(i)), z(i)], 0.5, 0.5, mat); } }); }
    return m;
}

// ---------------------------------------------------------------- the guard
// Striped sentry box of boards with a pointed roof, open to +y. 110 / 260
export function sentryBox(m, x, y, z, { turn = 0, mat = STRIPES, roof = H.plate('gun:4.4') } = {}) {
    const a = 4.4, h = 18.4, w = 0.6;
    return H.stand(m, x, y, z, turn, () => {
        m.box(-a - 0.4, -a - 0.4, 0, a + 0.4, a + 0.4, 0.7, MAT.oak);
        m.box(-a, -a, 0.7, a, -a + w, h, mat, { front: MAT.darkwood }); for (const s of [-1, 1]) { const [p, q] = s < 0 ? [-a, -a + w] : [a - w, a]; m.box(p, -a + w, 0.7, q, a, h, mat, s < 0 ? { side: MAT.darkwood } : { back: MAT.darkwood }); m.box(s < 0 ? -a + w : 2.8, a - w, 0.7, s < 0 ? -2.8 : a - w, a, h, mat); }
        m.box(-2.8, a - w, 15.4, 2.8, a, h, mat);
        m.hip(-a, -a, a, a, h, 5.2, roof, 1); m.ball(0, 0, h + 5.6, 0.7, GILT, { n: 7, rows: 5 });
        m.detail(() => { m.box(-a - 0.2, -a - 0.2, h - 0.9, a + 0.2, a + 0.2, h - 0.1, MAT.trim); for (const s of [-1, 1]) m.poly([[s * (a + 0.09), -1.2, 10.4], [s * (a + 0.09), 1.2, 10.4], [s * (a + 0.09), 1.2, 13.4], [s * (a + 0.09), -1.2, 13.4]], [s, 0, 0], MAT.void); });
        m.fine(() => { m.box(-a + w, -a + w, 5, -1, -a + w + 2.4, 5.4, MAT.oak); m.box(a - w - 0.4, -1.6, 9, a - w, 0.6, 12, MAT.steel); });
    });
}
// Posts with chains around a monument: corners [x, y].
export function chains(m, points, z, { h = 5.4, sag = 1.6, closed = true } = {}) {
    for (const [x, y] of points) m.detail(() => m.round(0.7, (n) => m.lathe(x, y, [[1.1, z], [1.1, z + 0.5], [0.6, z + 0.8], [0.5, z + h - 1], [0.8, z + h - 0.5], [0.45, z + h]], MAT.iron, { n: Math.max(6, n), smooth: true })));
    const list = closed ? [...points, points[0]] : points;
    return m.detail(() => list.slice(1).forEach((b, i) => m.cable([...list[i], z + h - 1.1], [...b, z + h - 1.1], sag, 0.16, MAT.iron, { steps: 8, n: 4 })));
}
// Frame for the drill of soldiers, along x: a high beam with a climbing rope and a pair of rings, a bar beside it, sand below. 130 / 330
export function drillFrame(m, x, y, z, { turn = 0 } = {}) {
    return H.stand(m, x, y, z, turn, () => {
        const iron = H.plate('steel:4.2');
        for (const [q, h] of [[-9, 27], [2, 27], [11, 19]]) { H.post(m, q, 0, -0.2, h, 0.45, iron); m.detail(() => { for (const s of [-1, 1]) m.beam([q, s * 3.2, 0], [q, s * 0.3, 6], 0.4, 0.4, iron); }); }
        H.bar(m, [-9.6, 0, 26.6], [2.6, 0, 26.6], 0.42, iron); H.bar(m, [2, 0, 18.6], [11.4, 0, 18.6], 0.22, MAT.chrome);
        m.detail(() => { m.round(0.3, () => m.pipe([[-6.4, 0, 26.4], [-6.3, 0.1, 14], [-6.4, 0, 3]], 0.3, H.cloth('sand:4.6'), { n: 5 })); m.ball(-6.4, 0, 2.6, 0.55, H.cloth('sand:4'), { n: 6, rows: 4 }); for (const s of [-1.9, 0.1]) { m.rod([s, 0, 26.4], [s, 0, 14.6], 0.1, H.cloth('sand:5'), { n: 3 }); m.push().move(s, 0, 13.7).rotX(TAU / 4).torus(0, 0, 0, 0.9, 0.17, HANDLE, { n: 10, k: 4 }).pop(); } });
        m.box(-11, -4.4, -0.1, 13, 4.4, 0.3, H.earth('sand:4.6')); m.detail(() => H.ring(m, [-11, -4.4, 13, 4.4], -0.1, 0.8, 0.5, 0, MAT.oak, { inside: true }));
    });
}
// Weights on the ground: a barbell along x and two balls with handles.
export const weights = (m, x, y, z, { turn = 0 } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => { m.push().move(-6, 0, 1.6).rotY(TAU / 4); m.cyl(0, 0, 0, 12, 0.14, 0.14, MAT.steel, { n: 5 }); for (const [a, b, r] of [[0.8, 1.4, 1.6], [1.6, 2.1, 1.3], [10.6, 11.2, 1.6], [9.9, 10.4, 1.3]]) m.cyl(0, 0, a, b, r, r, MAT.iron, { n: 12 }); m.pop(); for (const [a, b] of [[-3, 3.2], [1.4, 3.6]]) { m.ball(a, b, 0.9, 0.95, MAT.iron, { n: 8, rows: 5 }); m.push().move(a, b, 1.9).rotX(TAU / 4).torus(0, 0, 0, 0.55, 0.15, MAT.iron, { n: 8, k: 4 }).pop(); } }));
// Dummy of straw on a post for the bayonet: looks along +y.
export const strawMan = (m, x, y, z, { turn = 0 } = {}) => H.stand(m, x, y, z, turn, () => { const sack = H.canvas('sand:4.4'); m.box(-0.4, -0.4, -0.2, 0.4, 0.4, 13.6, MAT.oak); m.box(-3.8, -0.3, 10, 3.8, 0.3, 10.7, MAT.oak); m.core(() => m.cyl(0, 0, 4.8, 14, 1.8, 1.3, sack, { n: 5 })); m.detail(() => { m.round(1.8, (n) => m.lathe(0, 0, [[0.6, 4.6], [1.7, 5.4], [1.9, 8], [1.7, 10.6], [0.7, 11.4]], sack, { n: Math.max(7, Math.min(n, 11)), smooth: true })); m.ball(0, 0, 13, 1.25, sack, { n: 8, rows: 5 }); }); m.detail(() => { m.push().move(0, 1.8, 8.2).rotX(-TAU / 4); m.cyl(0, 0, -0.4, 0.14, 1.1, 1.1, H.plate('white:5.4'), { n: 12, top: H.once('target', () => M.make((o, s, t, w, h) => { const r = Math.hypot(s - w / 2, t - h / 2) / (w / 2); M.set(o, r > 0.66 || r < 0.3 ? 'red:4.4' : 'white:5.6'); }, { kind: 'none' })) }); m.pop(); for (const q of [-3.9, 3.9]) m.cyl(q, 0, 9.6, 11, 0.5, 0.6, H.cloth('gold:4'), { n: 6 }); m.torus(0, 0, 6.6, 1.86, 0.16, H.cloth('wood:3'), { n: 10, k: 4 }); }); });
// ---------------------------------------------------------------- signs of the works
// Letters that stand free: what lies between them is a hole. mat = their surface, for example H.lamp('red').
const letters = (text, mat, flip) => H.onceOf(mat, `letters ${text} ${flip}`, () => { const w = H.writing(text, 'white:6', 'soot:0', { border: false }).plain; return M.make((o, s, t, wide, h, ...at) => { w.shade(o, flip ? wide - s : s, t, wide, h, ...at); if (o.tone > 3) mat.shade(o, s, t, wide, h, ...at); else o.index = 0; }, { kind: 'metal', surface: 'none', edge: 0, cut: true }); });
// Letters of a roof or a gate on a light frame, in the frame of a wall: x0..x1 along it, z0..z1 high, feet = height of what the posts stand on, roof = where the
// struts behind them end. They shine at night. 6 / 130 / 260
export function neon(m, x0, z0, x1, z1, text, { mat = H.lamp('red'), y = 0, feet = z0 - 1, roof = feet, iron = MAT.steelDark, lean = 3.4 } = {}) {
    const flip = H.mirrored(m), n = Math.max(2, Math.round((x1 - x0) / 11)), quad = (q) => [[x0, q, z0], [x1, q, z0], [x1, q, z1], [x0, q, z1]];
    m.texels(6, () => { m.poly(quad(y + 0.3), [0, 1, 0], letters(text, mat, flip)); m.poly(quad(y + 0.1), [0, -1, 0], letters(text, mat, !flip)); });
    return m.detail(() => {
        for (const z of [z0 + (z1 - z0) * 0.2, z0 + (z1 - z0) * 0.8]) m.box(x0 + 0.4, y - 0.3, z - 0.16, x1 - 0.4, y, z + 0.16, iron);
        for (let i = 0; i <= n; i++) { const x = x0 + 1 + ((x1 - x0 - 2) * i) / n; m.box(x - 0.2, y - 0.7, feet, x + 0.2, y - 0.3, z1 - 0.6, iron); if (lean && !(i & 1)) m.beam([x, y - 0.5, z1 - 1.6], [x, y - 0.5 - lean, roof], 0.3, 0.3, iron); }
    });
}
// Cogwheel on a wall, in its frame: x, z = middle, r = radius over the teeth. 24 / 120
export function cogwheel(m, x, z, r, { teeth = 12, y = 0, thick = 1, mat = MAT.steelDark, hole = 0.62, core = null } = {}) {
    const P = []; for (let i = 0; i < teeth; i++) for (const [a, q] of [[0.06, 0.84], [0.2, 1], [0.56, 1], [0.7, 0.84]]) { const w = (TAU * (i + a)) / teeth; P.push([x + r * q * Math.cos(w), z + r * q * Math.sin(w)]); }
    m.core(() => m.push().move(x, y + thick, z).rotX(TAU / 4).cyl(0, 0, 0, thick, r * 0.94, r * 0.94, mat, { n: 10, bottom: mat }).pop());
    return m.detail(() => { m.extrude('y', P, y, y + thick, mat); if (hole) m.extrude('y', circle(r * hole, 20).map(([a, b]) => [x + a, z + b]), y + thick - 0.05, y + thick + 0.08, core ?? MAT.void); });
}
// Square stack of brick with iron corners, ties every three metres and a corbelled head; w0, w1 = its width below and above. 30 / 150 / 260
export function squareStack(m, x, y, z0, z1, { w0 = 10, w1 = 7.6, mat = BRICK, trim = MAT.light, ties = Math.round((z1 - z0) / 12), band, point = 'chimney' } = {}) {
    const at = (z) => w0 + ((w1 - w0) * (z - z0)) / (z1 - z0), ring = (w, z) => [[x - w / 2, y - w / 2, z], [x + w / 2, y - w / 2, z], [x + w / 2, y + w / 2, z], [x - w / 2, y + w / 2, z]], top = m.damaged ? z1 - 11 : z1 - 5;
    m.texels(3, () => {
        const cuts = [z0, ...(band ?? []).flatMap(([a, b]) => [a, b]).filter((z) => z < top), top], mats = cuts.slice(1).map((z, i) => (band ?? []).find(([a, b]) => cuts[i] >= a - 0.1 && z <= b + 0.1)?.[2] ?? mat);
        m.loft(cuts.map((z) => ring(at(z), z)), mat, { crease: 1, mats: (i) => mats[i], end: MAT.void });
        if (m.damaged) m.detail(() => { const w = at(top); for (const [i, j, h] of [[-1, -1, 6.4], [1, -1, 3.2], [-1, 1, 4.4], [0, -1, 5], [-1, 0, 5.6]]) m.box(x + i * (w / 2 - 1) - 1 + (i ? 0 : -0.6), y + j * (w / 2 - 1) - 1 + (j ? 0 : -0.6), top - 0.1, x + i * (w / 2 - 1) + 1 + (i ? 0 : 0.6), y + j * (w / 2 - 1) + 1 + (j ? 0 : 0.6), top + h, mat); });
        else { m.box(x - w1 / 2 - 0.5, y - w1 / 2 - 0.5, z1 - 5, x + w1 / 2 + 0.5, y + w1 / 2 + 0.5, z1 - 3.6, mat); m.box(x - w1 / 2 - 1, y - w1 / 2 - 1, z1 - 3.6, x + w1 / 2 + 1, y + w1 / 2 + 1, z1 - 1.4, trim); H.ring(m, [x - w1 / 2 - 0.4, y - w1 / 2 - 0.4, x + w1 / 2 + 0.4, y + w1 / 2 + 0.4], z1 - 1.5, 1.5, 0, 1.4, mat); m.poly(ring(w1 - 1.4, z1 - 1.3), [0, 0, 1], MAT.void); }
    });
    m.detail(() => { for (let i = 1; i <= ties; i++) { const z = z0 + ((z1 - z0 - 6) * i) / (ties + 0.4), w = at(z) + 0.3; if (z < top - 1) m.box(x - w / 2, y - w / 2, z - 0.35, x + w / 2, y + w / 2, z + 0.35, MAT.steelDark, { skip: '-z' }); } });
    return point ? m.point(point, x, y, z1 + 0.4) : m;
}
// Turret of a tank without its tank, on two timbers or hanging: x, y, z = middle of its lower rim, turn = quarter turns of the gun (0 = +x). 60 / 300 / 520
export function spareTurret(m, x, y, z, { turn = 0, mat = H.cast('olive:4'), gun = 38, timbers = 0, star = true } = {}) {
    if (timbers) H.stand(m, x, y, z, turn, () => { for (const s of [-1, 1]) m.box(s * 6 - 1.2, -9.4, -timbers, s * 6 + 1.2, 9.4, 0.05, MAT.oak); });
    return H.stand(m, x, y, z, turn, () => {
        m.push().scale(1.12, 1, 1); m.level(() => m.lathe(0, 0, [[8.2, 0], [9.1, 1.6], [7.6, 4.8], [4, 7], [0, 7.5]], mat, { n: 10, smooth: true, bottom: MAT.void }), () => m.lathe(0, 0, [[8.2, 0], [8.9, 0.6], [9.2, 1.8], [8.8, 3.4], [7.4, 5.2], [5, 6.7], [2.4, 7.4], [0, 7.5]], mat, { n: 28, smooth: true, bottom: MAT.void })); m.pop();
        m.core(() => m.rod([8, 0, 3.4], [8 + gun, 0, 3.4], 0.9, mat, { n: 4 }));
        m.detail(() => {
            m.lathe(0, 0, [[7.4, -1.1], [7.4, 0.1]], MAT.steel, { n: 14, bottom: MAT.void }); m.push().move(8.6, 0, 3.4).rotY(TAU / 4);
            m.round(1.2, (n) => { m.lathe(0, 0, [[2.6, -2], [2.3, 0.8], [1.25, 2.2], [1.1, gun * 0.62], [1.45, gun * 0.62 + 0.3], [1.45, gun * 0.8], [0.98, gun * 0.8 + 0.3], [0.84, gun]], mat, { n: Math.max(8, n), top: MAT.void, bottom: null }); }); m.pop();
            m.cyl(-2.6, 3.2, 6.2, 7.6, 2.3, 2.2, mat, { n: 10 }); m.box(-4.2, -4.6, 5.6, -0.6, -1.4, 7.1, mat, { bevel: 0.5 }); for (const s of [-1, 1]) m.rod([-1, s * 8.2, 4.2], [3.4, s * 7.6, 4.2], 0.18, MAT.steelDark, { n: 5 });
            m.fine(() => { m.torus(-2.6, 3.2, 7.6, 1.6, 0.16, MAT.steelDark, { n: 16, k: 5 }); m.cyl(5, -3.4, 5.4, 6.9, 0.7, 0.7, mat, { n: 9 }); for (const [a, b, c] of [[-7, 0, 5.9], [5, 5.4, 5.5], [5, -5.4, 5.5]]) m.push().move(a, b, c).rotX(TAU / 4).torus(0, 0, 0, 0.5, 0.14, MAT.steelDark, { n: 10, k: 4 }).pop(); });
            if (star) for (const s of [-1, 1]) H.on(m, s > 0 ? 'S' : 'N', s * 8.5, -4, 1.4, () => H.star(m, 0, 1.4, 1.7, H.plate('white:5.8')));
        });
    });
}
// Old road wheels sunk into the ground and planted with flowers, in a row from (x, y) along +x. 60 / 40 each / 130 each
export const wheelBed = (m, x, y, z, { n = 4, r = 3.3, step = 7.4, rims = ['team:4.4', 'white:5.6'], turn = 0 } = {}) => H.stand(m, x, y, z, turn, () => { for (let i = 0; i < n; i++) { const a = i * step, d = H.dice(m, `bed ${i}`); m.core(() => m.cyl(a, 0, 0, 1.4, r, r, H.plate(rims[i % 2]), { n: 6, top: H.earth('sand:2.6') })); m.detail(() => { m.round(r, (k) => m.lathe(a, 0, [[r, -0.2], [r, 1.6], [r - 0.6, 1.6], [r - 0.7, 1]], H.plate(rims[i % 2]), { n: k, bottom: null, top: H.earth('sand:2.6') })); H.blossoms(m, a, 0, 0.9, r * 0.66, 2.2, ['red:4.6', 'gold:5.4', 'white:6', 'blossom:4.8'][i % 4], d); }); } });
// Pump for fuel: round shouldered column with dial and glass globe, hose on its hook. 24 / 160 / 260
export const fuelPump = (m, x, y, z, { turn = 0, mat = TEAM } = {}) => H.stand(m, x, y, z, turn, () => {
    m.box(-3.4, -2.6, -0.1, 3.4, 2.6, 1, MAT.kerb); m.core(() => m.box(-2.1, -1.4, 0.9, 2.1, 1.4, 13, mat));
    m.detail(() => {
        m.box(-2.1, -1.4, 0.9, 2.1, 1.4, 8.4, mat, { bevel: 0.35 }); m.extrude('y', [[-1.8, 8.3], [1.8, 8.3], [1.8, 11.4], [1.2, 12.6], [0, 13], [-1.2, 12.6], [-1.8, 11.4]], -1.2, 1.2, H.plate('cream:5.4'));
        m.push().move(0, 1.2, 10.6).rotX(-TAU / 4); m.round(1.4, (n) => m.cyl(0, 0, 0, 0.16, 1.4, 1.4, MAT.white, { n: Math.max(10, n) })); m.fine(() => { for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8; m.box(1.1 * Math.cos(a) - 0.08, 1.1 * Math.sin(a) - 0.08, 0.14, 1.1 * Math.cos(a) + 0.08, 1.1 * Math.sin(a) + 0.08, 0.2, MAT.black); } m.beam([0, 0, 0.24], [0.7, -0.7, 0.24], 0.12, 0.08, MAT.black); }); m.pop();
        H.post(m, 0, 0, 12.9, 13.6, 0.7, MAT.steelDark); m.round(1.5, (n) => m.ball(0, 0, 15, 1.5, H.lamp('white'), { n: Math.max(8, n), rows: 5 }));
        H.tube(m, [[2.1, 0, 7.6], [3.3, 0.2, 7.2], [3.8, 0.6, 4.4], [3.4, 1.2, 2], [2.7, 1.5, 2.4], [2.5, 1.4, 5.6]], 0.3, MAT.black); m.box(2.1, 1, 5.4, 2.9, 1.8, 7.4, MAT.steelDark, { bevel: 0.2 });
    });
});
const FACE = (seed) => H.once(`face ${seed}`, () => M.make((o, s, t, w, h) => { const x = (s - w / 2) / w, y = t / h, head = Math.hypot(x / 0.24, (y - 0.56) / 0.27) < 1; M.set(o, x * x + (y - 1.02) ** 2 < 0.13 && y > 0.7 ? ['wood:2.4', 'soot:3', 'gold:4.6', 'gun:4.6'][seed % 4] : head ? (Math.abs(y - 0.6) < 0.05 && Math.abs(Math.abs(x) - 0.1) < 0.035 ? 'soot:1.6' : y < 0.44 && Math.abs(x) < 0.08 && y > 0.39 ? 'red:3.6' : 'skin:4.8') : y < 0.32 && Math.abs(x) < 0.4 ? ['olive:4', 'teal:3.8', 'gun:4', 'brick:4'][(seed * 7) % 4] : 'cream:5.4'); }, { kind: 'none', surface: 'none', edge: 0 }));
// Board of honour on two posts, facing +y: title, portraits of the best, a small roof, asters below. 20 / 150 / 330
export const honourBoard = (m, x, y, z, { turn = 0, n = 5, text = 'BEST SHIFT' } = {}) => H.stand(m, x, y, z, turn, () => {
    const w = n * 3.9 + 1.6; for (const s of [-1, 1]) m.box(s * (w / 2 - 1) - 0.4, -0.7, -0.4, s * (w / 2 - 1) + 0.4, 0, 16.4, MAT.oak);
    m.box(-w / 2, -0.05, 5, w / 2, 0.5, 16, TEAM); m.detail(() => {
        H.sign(m, -w / 2 + 0.8, 12.6, w / 2 - 0.8, 15.6, text, { ink: 'gold:5.6', ground: 'team:3.4', y: 0.5, thick: 0.14 });
        m.extrude('x', [[-1.4, 16], [2, 16.4], [2, 16.9], [-1.4, 16.5]], -w / 2 - 0.8, w / 2 + 0.8, H.sheet('gun:4.4', 1, 2.4));
        for (let i = 0; i < n; i++) { const c = (i - (n - 1) / 2) * 3.9; m.texels(6, () => m.box(c - 1.45, 0.5, 7.2, c + 1.45, 0.72, 11.6, GILT, { front: FACE(i + 1) })); m.fine(() => m.box(c - 1.2, 0.5, 6, c + 1.2, 0.66, 6.8, MAT.white)); }
        const d = H.dice(m, 'asters'); m.box(-w / 2 + 0.6, 0.9, -0.3, w / 2 - 0.6, 3.6, 1, H.earth('sand:2.6')); for (let i = 0; i < 6; i++) H.blossoms(m, (i - 2.5) * (w / 6.6), 2.2, 0.9, 1.1, 2.6, i & 1 ? 'violet:5' : 'red:4.6', d);
    });
});
// Column with an arm that swings: hoist on a trolley, chain and hook. Part `name`, animation `name` when `swing` (radians) is given; a = angle of the arm. 60 / 260 / 420
export function jibCrane(m, x, y, z, { name = 'jib', h = 40, reach = 26, a = 0, swing = 0.35, seconds = 14, mat = H.plate('gold:4.6'), at = 0.72, low = 12 } = {}) {
    const now = m.now;
    m.box(x - 3, y - 3, z - 0.4, x + 3, y + 3, z + 1.6, COARSE); H.post(m, x, y, z + 1.5, z + h, 1.4, mat); m.detail(() => { for (let i = 0; i < 4; i++) { m.push().move(x, y, z + 1.6).rotZ((TAU * i) / 4); m.extrude('y', [[1.3, 0], [2.8, 0], [1.3, 4.4]], -0.15, 0.15, mat); m.pop(); } H.on(m, 'S', y + 0.7, x, z, () => H.switchbox(m, 0, 9, { w: 2.4, h: 3.4, d: 1.7 })); });
    m.part(name, { parent: m.parts[now].name, pivot: [x, y, z + h] });
    m.push().move(x, y, z + h).rotZ(a);
    H.girder(m, [-2.4, 0, 2], [reach, 0, 2], { w: 1.6, h: 2.8, mat }); m.cyl(0, 0, -0.05, 0.7, 2, 2, MAT.steelDark, { n: 9 }); H.post(m, 0, 0, 0.6, 8, 0.8, mat); H.bar(m, [0, 0, 7.6], [reach * 0.7, 0, 3.2], 0.3, MAT.steelDark); H.bar(m, [0, 0, 7.6], [-2.2, 0, 3.2], 0.3, MAT.steelDark);
    const q = reach * at; m.box(q - 1.7, -1, -1.8, q + 1.7, 1, 0.65, H.plate('gun:4')); m.rod([q, 0, -1.7], [q, 0, -h + low + 2.4], 0.16, MAT.steelDark, { n: 4 });
    m.detail(() => { m.box(q - 0.6, -0.5, -h + low + 1, q + 0.6, 0.5, -h + low + 2.8, mat, { bevel: 0.2 }); m.pipe([[q, 0, -h + low + 1], [q, 0, -h + low + 0.2], [q + 0.7, 0, -h + low - 0.5], [q + 0.1, 0, -h + low - 1.1], [q - 0.6, 0, -h + low - 0.6]], 0.22, MAT.steelDark, { n: 5 }); m.box(q - 2.2, -1.3, -1.2, q - 1.6, 1.3, 1.2, MAT.steelDark); });
    m.pop(); m.now = now;
    if (swing) m.anim(name, { kind: 'swing', part: name, axis: [0, 0, 1], angle: swing, seconds });
    return m;
}

// ---------------------------------------------------------------- the pause
const DOTS = (x, y, top) => M.make((o, s, t, w, h, X, Y, Z) => { const r = Math.hypot(X - x, Y - y), a = Math.atan2(Y - y, X - x), row = Math.floor(r / 2.9), n = Math.max(3, row * 4 + 3), u = M.mod((a / TAU) * n + row * 0.5, 1) - 0.5, v = r / 2.9 - row - 0.5; M.set(o, Math.hypot((u * TAU * (row + 0.5) * 2.9) / n, v * 2.9) < 0.85 ? 'white:6' : 'team:4.2'); }, { kind: 'metal', surface: 'sheet', gloss: 0.3, place: true });
// The red mushroom of sheet under which one may smoke: post, round roof with white dots, bench around it, a sunk barrel with sand.
export function mushroom(m, x, y, z, { r = 8.6, h = 18.4, seats = 4 } = {}) {
    const top = z + h + 4.4, red = H.once(`dots ${x} ${y}`, () => DOTS(x, y, top)), P = [[r, z + h - 0.6], [r - 0.1, z + h], [r * 0.6, z + h + 2.7], [r * 0.2, z + h + 4.2], [0, top]];
    m.core(() => { m.lathe(x, y, [[r, z + h - 0.4], [0, top]], red, { n: 8, bottom: MAT.white }); m.box(x - 0.7, y - 0.7, z, x + 0.7, y + 0.7, z + h, MAT.white); });
    return m.detail(() => {
        m.round(r, (n) => { m.lathe(x, y, P, red, { n: Math.max(12, n), open: true, bottom: null }); m.lathe(x, y, [[0.6, z + h + 1.6], [r - 0.2, z + h - 0.5]], MAT.white, { n: Math.max(12, n), open: true, bottom: null }); });
        H.post(m, x, y, z - 0.2, z + h + 2, 0.75, MAT.white); for (let i = 0; i < 4; i++) { const a = (TAU * (i + 0.5)) / 4; m.beam([x + 0.5 * Math.cos(a), y + 0.5 * Math.sin(a), z + h - 4], [x + r * 0.62 * Math.cos(a), y + r * 0.62 * Math.sin(a), z + h + 0.5], 0.4, 0.4, MAT.white); }
        for (let i = 0; i < seats; i++) { const a = (TAU * i) / seats + 0.4, at = (q, b) => [x + q * Math.cos(a + b), y + q * Math.sin(a + b)], w = TAU / seats / 2 - 0.06; m.prism([at(3, -w), at(5.4, -w), at(5.6, 0), at(5.4, w), at(3, w)], z + 3.1, z + 3.6, MAT.oak); for (const b of [-w * 0.7, w * 0.7]) { const [c, d] = at(4.1, b); m.box(c - 0.3, d - 0.3, z - 0.1, c + 0.3, d + 0.3, z + 3.2, MAT.oak); } }
    });
}
const CHESS = H.once('chess', () => M.make((o, s, t, w, h) => { const i = Math.floor((s / w) * 9 - 0.5), j = Math.floor((t / h) * 9 - 0.5); M.set(o, i < 0 || j < 0 || i > 7 || j > 7 ? 'wood:3' : (i + j) & 1 ? 'wood:2' : 'timber:6'); }, { kind: 'wood', surface: 'none', edge: 0 }));
// A game of chess that waits for the end of the shift: crate, board, two upturned boxes to sit on.
export const chess = (m, x, y, z, { turn = 0 } = {}) => H.stand(m, x, y, z, turn, () => m.detail(() => {
    m.box(-2.6, -2.6, 0, 2.6, 2.6, 5.4, MAT.board); m.texels(8, () => m.box(-1.9, -1.9, 5.3, 1.9, 1.9, 5.6, MAT.oak, { top: CHESS }));
    for (const s of [-1, 1]) m.box(-1.8, s * 5.6 - 1.7, 0, 1.8, s * 5.6 + 1.7, 3.4, MAT.oak);
    m.fine(() => { for (const [i, j, c] of [[0, 0, 0], [4, 0, 0], [6, 0, 0], [1, 1, 0], [3, 3, 0], [5, 2, 0], [6, 1, 0], [4, 7, 1], [7, 7, 1], [2, 6, 1], [4, 4, 1], [5, 5, 1], [0, 6, 1]]) { const [p, q] = [(i - 3.5) * 0.42, (j - 3.5) * 0.42], big = hash(i, j, 4) > 0.5; m.cyl(p, q, 5.6, 5.6 + (big ? 0.62 : 0.42), 0.15, big ? 0.07 : 0.1, c ? MAT.black : MAT.white, { n: 6 }); } m.cyl(2.2, 2.1, 5.4, 6.1, 0.24, 0.24, MAT.zinc, { n: 7 }); });
}));
// Hull of a tank on two trestles, before it gets turret and tracks: ring, open bay with the engine, road wheels on one side (+y) and bare arms on the other,
// its track lies ready on the floor. Front = +x, z = floor, 44 long. 90 / 560 / 1150
export function bareHull(m, x, y, z, { turn = 0, mat = H.plate('terracotta:3.6'), up = 2.4, laid = 17 } = {}) {
    const dark = H.plate('gun:3.4'), wheel = H.cast('olive:4.2'), rubber = H.rubber('ink:4.2');
    return H.stand(m, x, y, z, turn, () => {
        for (const a of [-13, 11]) m.box(a - 1.3, -9.6, -0.1, a + 1.3, 9.6, up + 3.7, MAT.oak);
        m.push().move(0, 0, up);
        m.extrude('y', [[-19, 3.6], [15, 3.6], [20.6, 8.9], [-21, 8.9], [-21, 5.4]], -7.4, 7.4, mat);
        m.extrude('y', [[-21.4, 8.8], [20.4, 8.8], [22, 9.7], [12.6, 13.4], [-17.6, 13.4], [-21.4, 11]], -12.4, 12.4, mat);
        m.detail(() => {
            m.round(7.6, (n) => m.lathe(2, 0, [[7.7, 13.3], [7.7, 14], [6.7, 14], [6.7, 13.5]], POLISHED, { n, open: true, bottom: null })); m.poly(circle(6.8, 16).map(([a, b]) => [2 + a, b, 13.52]), [0, 0, 1], MAT.void);
            // Open bay: two rows of cylinders with their exhaust pipes.
            m.poly([[-16.4, -5.6, 13.5], [-7.4, -5.6, 13.5], [-7.4, 5.6, 13.5], [-16.4, 5.6, 13.5]], [0, 0, 1], MAT.void); for (const s of [-1, 1]) { m.push().move(-12, s * 1.6, 13).rotX(-s * 0.5); m.box(-3.8, -1.2, -0.4, 3.8, 1.2, 1.8, H.cast('steel:4.2')); m.fine(() => { for (let i = 0; i < 6; i++) m.rod([-3.2 + i * 1.28, s * 1, 1], [-3.2 + i * 1.28, s * 2.3, 0.7], 0.3, MAT.rust, { n: 6 }); }); m.pop(); m.box(-16.6, s * 5.6 - 0.2, 13.3, -7.2, s * 5.6 + 0.2, 13.9, dark); }
            m.push().move(17.4, -4.4, 11.55).rotY(Math.atan2(3.7, 9.4)).box(-2, -1.9, -0.2, 2, 1.9, 0.5, mat, { bevel: 0.2 }).pop(); for (const s of [-1, 1]) m.box(21, s * 5 - 0.6, 8, 23, s * 5 + 0.6, 9.4, dark);
            const hub = (a, h, s, r, w, c, n) => { m.rod([a, s * 7, h], [a, s * (8.1 + w), h], 0.6, MAT.steel, { n: 5 }); m.push().move(a, s * 8.2, h).rotX(-s * TAU / 4); m.lathe(0, 0, [[r, 0], [r, w]], rubber, { n, bottom: null, top: rubber }); m.level(() => m.cyl(0, 0, w - 0.1, w + 0.16, r * 0.76, r * 0.76, c, { n: 7 }), () => m.lathe(0, 0, [[r * 0.8, w - 0.1], [r * 0.74, w + 0.14], [r * 0.34, w + 0.14], [r * 0.3, w + 0.7], [0, w + 0.8]], c, { n: Math.max(7, n - 4), open: true, bottom: null })); m.pop(); };
            m.round(3.1, (n) => { for (const a of [-13.4, -6.7, 0, 6.7, 13.4]) hub(a, 3.2, 1, 3.05, 3.4, wheel, n); hub(-19.2, 7.2, 1, 2.6, 3, POLISHED, n); hub(19, 6.6, 1, 2.2, 3, wheel, n); });
            for (const a of [-13.4, -6.7, 0, 6.7, 13.4]) { m.box(a - 0.6, -9.3, 2.8, a + 0.6, -7.2, 4.4, dark); m.rod([a, -8.4, 3.4], [a, -11, 3.4], 0.5, MAT.steel, { n: 6 }); }
        });
        m.pop();
        if (laid) m.detail(() => m.box(-20, laid - 2.4, 0, 18, laid + 2.4, 0.7, dark, { top: H.tread('gun:4') }));
    });
}
// Somebody welds here: for two fifths of `every` seconds a blue light flickers at (x, y, z) and sparks fall down to `floor`. Parts name, name0..2. 60 / 200
export function weld(m, name, x, y, z, { floor = z - 6, seconds = 0.3, every = 6.4, on = 0.42, offset = 0, r = 1.3 } = {}) {
    const now = m.now, parent = m.parts[now].name, [blue, hot] = [H.lamp('tesla'), H.lamp('hot')], parts = [`${name}Off`], tip = (part, up) => { m.now = now; m.part(part, { parent: up, casts: false }); };
    tip(name, parent); m.ball(x, y, z, 0.42, hot, { n: 6, rows: 4 }); m.anim(`${name}Shift`, { kind: 'blink', part: name, seconds: every, on, offset });
    tip(parts[0], name); m.ball(x, y, z + 0.5, 0.5, hot, { n: 6, rows: 4 });
    for (let k = 0; k < 3; k++) {
        tip(`${name}${k}`, name); parts.push(`${name}${k}`); m.ball(x, y, z, r * (0.62 + 0.2 * k), blue, { n: 7, rows: 5 });
        m.detail(() => { for (let i = 0; i < 7; i++) { const a = TAU * hash(k, i, 3), q = 2 + 4 * hash(k, i, 5), h = (z - floor) * (0.3 + 0.7 * hash(k, i, 7)); m.pipe([[x, y, z], [x + Math.cos(a) * q * 0.5, y + Math.sin(a) * q * 0.5, z + 0.8 - h * 0.2], [x + Math.cos(a) * q, y + Math.sin(a) * q, z - h]], 0.1, hot, { n: 3, r1: 0.04 }); } });
    }
    m.now = now;
    return m.anim(name, { kind: 'frames', parts, seconds });
}
// Drawing table with plans, lamp and stool; the draughtsman sits at -y and looks towards +y. 80 / 130
export const drafting = (m, x, y, z, { turn = 0 } = {}) => H.stand(m, x, y, z, turn, () => {
    m.push().move(0, 0, 7.2).rotX(0.55).box(-5.2, -3.4, -0.3, 5.2, 3.4, 0.2, MAT.oak).box(-4.4, -2.8, 0.2, 4, 2.8, 0.28, H.cloth('white:6.2')).box(-5, -0.7, 0.28, 5, -0.3, 0.5, MAT.brass).pop(); for (const s of [-4.4, 4]) { m.box(s, -0.4, 0, s + 0.4, 0.4, 7, MAT.oak); m.box(s, -2.6, 0, s + 0.4, 2.6, 0.4, MAT.oak); }
    m.rod([4.6, 2.4, 8.4], [4.2, 1.4, 12.4], 0.12, MAT.black, { n: 4 }); m.rod([4.2, 1.4, 12.4], [1.6, 0.2, 13], 0.12, MAT.black, { n: 4 }); m.cyl(1.4, 0.1, 12, 13.1, 1.1, 0.4, H.plate('teal:3.6'), { n: 8, bottom: H.lamp('warm') });
    m.cyl(-0.4, -6.4, 5, 5.5, 1.5, 1.5, MAT.oak, { n: 9 }); m.rod([-0.4, -6.4, 0], [-0.4, -6.4, 5], 0.24, MAT.steelDark, { n: 5 }); m.cyl(-0.4, -6.4, 0, 0.3, 1.5, 1.3, MAT.steelDark, { n: 8 });
});
export { H, M, MAT, TAU, TEAM, TEAMDARK, hash, noise3 };
