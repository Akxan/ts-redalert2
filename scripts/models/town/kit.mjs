// Building blocks for towns: walls with real windows, roofs, things on roofs and in gardens, cars, taken and ruined houses.
// Units as in lib/kit.mjs. A rectangle is always [x0, y0, x1, y1].
import { K, M, S, facing } from '../lib/kit.mjs';
import { Model, circle } from '../lib/Model.mjs';
import { TAU } from '../lib/math.mjs';
import { hash, seedOf } from '../lib/noise.mjs';

// ---------------------------------------------------------------- surfaces
const known = new Map();
const once = (key, make) => { if (!known.has(key)) known.set(key, make()); return known.get(key); };
export const wood = (c) => once(`wood ${c}`, () => M.paint(c, { kind: 'wood', grain: 0.12 }));
export const metal = (c, gloss) => once(`metal ${c}`, () => M.paint(c, { kind: 'metal', gloss }));
export const cloth = (c) => once(`cloth ${c}`, () => M.paint(c, { kind: 'none', edge: 0.4 }));
export const lime = (c) => once(`lime ${c}`, () => M.plaster(c));
export const stone = (c = 'stone:4.6', px = 9, py = 5) => once(`stone ${c} ${px} ${py}`, () => M.concrete(c, { px, py, ties: false, joint: 0.74, kind: 'masonry' }));
export const brick = (c = 'brick:4') => once(`brick ${c}`, () => M.brick(c, { kind: 'masonry' }));
export const clap = (c) => once(`clap ${c}`, () => M.planks(c, { pw: 2.4, dir: 1, nails: false, gap: 0.72, kind: 'wood' }));
export const boards = (c, pw = 3) => once(`boards ${c} ${pw}`, () => M.planks(c, { pw, kind: 'wood' }));
export const logs = (c = 'timber:3.4') => once(`logs ${c}`, () => M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const v = M.mod(t, 3); M.set(o, c, 0.9 + M.H(0, t / 3, seed) * 0.2); if (v < o.px) { M.mul(o, 0.55); M.wear(o, 0.7); } else if (v > 2) M.mul(o, 1.16);
}, { kind: 'wood', edge: 0.7 }));
export const tiles = (c = 'terracotta:4') => once(`tiles ${c}`, () => M.tiles(c, { kind: 'masonry', pitch: 3, tw: 3 }));
export const shingle = (c = 'wood:3.6') => once(`shingle ${c}`, () => M.tiles(c, { kind: 'wood', pitch: 3, tw: 2.5 }));
export const tin = (c = 'steel:4.8', pitch = 4) => once(`tin ${c} ${pitch}`, () => M.ribbed(c, { kind: 'metal', pitch, depth: 0.3 }));
export const thatch = M.make((o, s, t, w, h, X, Y, Z, seed) => { M.set(o, 'sand:3.8', 0.8 + M.H(s * 1.6, t / 5, seed) * 0.4); if (M.mod(t, 7) < 1) { M.mul(o, 0.66); M.wear(o, 0.6); } }, { kind: 'wood', edge: 0.5 });
export const stripes = (a, b, pitch = 3) => once(`stripes ${a} ${b} ${pitch}`, () => M.make((o, s) => M.set(o, M.mod(s, pitch * 2) < pitch ? a : b), { kind: 'none', edge: 0.4 }));
export const shutters = (c) => once(`shutters ${c}`, () => M.louvre(c, { pitch: 1.5, frame: 0.5, kind: 'wood' }));
export const panels = (c, pw = 5) => once(`panels ${c} ${pw}`, () => M.make((o, s, t, w, h) => {
    const n = Math.max(1, Math.round(w / pw)), u = M.mod(s, w / n), v = M.mod(t, 5), e = Math.min(u, w / n - u, v, 5 - v); M.set(o, c, e < 0.5 ? 1.1 : e < 1 ? 0.7 : 1); if (e < 0.5) M.wear(o, 0.6);
}, { kind: 'wood' }));
export const soil = M.make((o, s, t, w, h, X, Y, Z, seed) => M.set(o, 'soot:4', 0.9 + M.H(s * 1.2, t * 1.2, seed) * 0.4), { kind: 'none', edge: 0.4 });
export const TRIM = wood('white:6'), OAK = wood('wood:4'), DARKWOOD = wood('wood:2.6'), IRON = metal('gun:3'), PAVE = M.apron('stone:4.6', { slab: 10, kerb: 1.5, density: 1 }), FELT = M.roof('asphalt:4.2', { density: 1 });
export const leaf = M.leaves('leaf:4', { size: 1.3 }), leafDark = M.leaves('leaf:2.9', { size: 1.3 }), leafLight = M.leaves('field:5', { size: 1.3 });
export const bloom = (c, share = 0.5) => once(`bloom ${c} ${share}`, () => M.leaves('leaf:4.4', { size: 0.9, blossom: c, share }));
const BLOOMS = ['red:4.6', 'blossom:5', 'gold:5.4', 'white:6', 'violet:5'];
// Rows of signs that look like writing from afar.
export const script = (ink = 'white:6', ground = 'brick:3', { size = 2, kind = 'metal' } = {}) => once(`script ${ink} ${ground} ${size}`, () => M.make((o, s, t, w, h, X, Y, Z, seed) => {
    M.set(o, ground);
    const rim = Math.min(s, w - s, t, h - t), i = Math.floor((s - 1.5) / size), u = M.mod(s - 1.5, size), v = (t - h * 0.25) / (h * 0.5);
    if (rim < o.px) { M.mul(o, 1.3); return; }
    if (rim < 1.4 || v < 0 || v > 1 || u > size - 0.6 || M.H(i, 7, 3) < 0.14) return;
    if (u < 0.6 || M.H(i, Math.floor(v * 3), 5) > 0.42) M.set(o, ink);
}, { kind }));
export const lit = (c = 'warm') => once(`lit ${c}`, () => M.light(c));

const pane = (q, glow = 0) => M.make((o, s, t, w, h) => M.pane(o, 'glass:3', s, t, w, h, q, glow), { edge: 0 });
const curtain = (c) => M.make((o, s, t, w, h) => {
    M.pane(o, 'glass:2.4', s, t, w, h, 0.3); const e = Math.min(s, w - s); if (!o.broken && (e < w * (0.14 + 0.16 * (t / h)) || t > h - 1)) M.set(o, c, M.mod(s, 1) < 0.5 ? 1 : 0.86);
}, { edge: 0, kind: 'none' });
export const PANES = [pane(0.2), pane(0.62), pane(0.9), curtain('white:5.4'), curtain('orange:5')], GLOWING = pane(0.2, 0.3);
export const paneOf = (k, share = 0.24) => (k < share ? GLOWING : PANES[Math.floor(((k - share) / (1 - share)) * PANES.length) % PANES.length]);
// Shop window: lit, with things on a shelf.
export const goods = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    if (o.broken && M.H(s / 3, t / 3, seed) > 0.4) { M.set(o, 'soot:1'); return; }
    const i = Math.floor(s / 2.5), high = 1.5 + M.H(i, 1, seed) * h * 0.4;
    if (t < 0.6) M.set(o, 'wood:3');
    else if (t < high && M.mod(s, 2.5) > 0.5) M.set(o, ['red:4', 'gold:5', 'teal:5', 'white:5', 'leaf:4', 'blossom:4'][Math.floor(M.H(i, 2, seed) * 6)], 0.9);
    else if (o.broken) M.set(o, 'ink:5');
    else o.index = t > h - 2.4 ? M.LAMP.warm : M.LAMP.window;
}, { edge: 0, kind: 'none' });

// ---------------------------------------------------------------- places
// Points of one name lie on one part, wherever they are drawn from: lamps, chimneys and windows of several groups gather on the first.
export function place(m, name, x, y, z) { const now = m.now; m.now = m.points[name]?.part ?? now; Model.prototype.point.call(m, name, x, y, z); m.now = now; return m; }
const gathering = (m) => Object.assign(m, { point: (...a) => place(m, ...a) });
const lines = { '+x': (r) => r[2], '-x': (r) => r[0], '+y': (r) => r[3], '-y': (r) => r[1] };
// Frame of the wall of a rectangle: x along it (the coordinate of the map), y out of it.
export const wall = (m, side, rect, a, z, fn) => { const at = lines[side](rect); return facing(m, side, ...(side[1] === 'y' ? [a, at] : [at, a]), z, fn); };
export const spanOf = (side, [x0, y0, x1, y1]) => (side[1] === 'x' ? [y0, y1] : [x0, x1]);
const openings = new WeakMap(), entries = new WeakMap();
const remember = (all, m, spot) => { if (!all.has(m)) all.set(m, []); all.get(m).push(spot); };

// ---------------------------------------------------------------- walls
// Ledge all around a house. K.ledge is a whole slab; this is a ring, so the picture of the pack does not have to hold its hidden middle.
export function ledge(m, x0, y0, x1, y1, z, h, out, mat = S.concreteLight) {
    const e = Math.min(h, out) * 0.5, ring = (o, q) => [[x0 - o, y0 - o, q], [x1 + o, y0 - o, q], [x1 + o, y1 + o, q], [x0 - o, y1 + o, q]], rows = [ring(-1, z), ring(out, z), ring(out, z + h - e), ring(out - e, z + h), ring(-1, z + h)], N = [[0, -1], [1, 0], [0, 1], [-1, 0]], lean = [[0, -1], [1, 0], [1, 1], [0, 1]];
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) m.poly([rows[k][i], rows[k][(i + 1) % 4], rows[k + 1][(i + 1) % 4], rows[k + 1][i]], [N[i][0] * lean[k][0], N[i][1] * lean[k][0], lean[k][1]], mat);
    return m;
}
const STYLE = { w: 5.6, h: 7.4, sill: 4.2, frame: TRIM, bars: [2, 2], depth: 1.3, lit: 0.24, box: 0, door: wood('red:3.4'), doorFrame: TRIM, margin: 1.5, shop: goods, lamp: S.warm };
const KIND = { w: 'w', W: 'w', l: 'w', s: 's', b: 'b', v: 'v' };
// Walls of a house with real openings.
//   levels = heights of the storeys; surface = material, or one per storey
//   plan   = { '+x': ['w d w', 'w w w'], ... }: per side one text per storey from the ground up, one letter per bay:
//            w window, W wide window, l lit window, v tall window, s shop window, d door, D double door, g garage, b balcony, . nothing
//   style  = w h sill (size of a window) frame bars depth, lit (share of lit ones), shutter, lintel, box (share with flowers),
//            corner, band, foot (materials of corner boards, ledges between the storeys, base), door, top
export function storeys(m, rect, z0, levels, surface, plan, style = {}) {
    const st = { ...STYLE, ...style }, [x0, y0, x1, y1] = rect, of = (k) => (Array.isArray(surface) ? surface[Math.min(k, surface.length - 1)] : surface);
    let z = z0;
    levels.forEach((high, level) => {
        const mat = of(level), top = z + high, drawn = Object.keys(plan);
        m.box(x0, y0, z, x1, y1, top, mat, { skip: drawn.join(' '), top: st.top ?? FELT });
        drawn.forEach((side, n) => {
            const row = [...(plan[side][level] ?? plan[side][plan[side].length - 1]).replaceAll(' ', '')], [a0, a1] = spanOf(side, rect), slot = (a1 - a0 - st.margin * 2) / row.length, at = lines[side](rect), extras = [];
            let kind, from = a0, list = [];
            const flush = (to) => { K.facade(m, side, at, from, to, z, top, mat, list); from = to; list = []; };
            row.forEach((letter, i) => {
                const mid = a0 + st.margin + (i + 0.5) * slot, k = hash(i * 7 + level * 31, n * 13 + Math.round(a0), m.seed & 1023), own = KIND[letter];
                if (own && kind && own !== kind) flush(mid - slot / 2);
                if (own) {
                    kind = own;
                    const w = letter === 's' ? slot - 2 : letter === 'W' ? Math.min(slot - 2.4, st.w * 2) : letter === 'v' ? st.w * 0.9 : letter === 'b' ? 5 : Math.min(slot - 1.6, st.w), h = letter === 's' ? high - 4.4 : letter === 'v' ? high - 3.6 : letter === 'b' ? 9.6 : Math.min(st.h, high - st.sill - 1.4), low = letter === 's' ? 1.6 : letter === 'v' ? 2 : letter === 'b' ? 0.6 : st.sill;
                    const o = { a: mid - w / 2, z: z + low, w, h, depth: st.depth, frame: st.frame, fill: letter === 's' ? st.shop : letter === 'l' ? GLOWING : paneOf(k, st.lit), sill: false, bars: letter === 'W' || letter === 's' ? [Math.max(2, Math.round(w / 6)), letter === 's' ? 1 : st.bars[1]] : letter === 'v' ? [2, 3] : st.bars };
                    list.push(o);
                    if (letter !== 'b' && letter !== 's') remember(openings, m, { side, rect, a: o.a, z: o.z, w, h, level });
                    extras.push(() => dressWindow(m, side, rect, o, letter, st, k));
                }
                else if (letter === 'd' || letter === 'D' || letter === 'g') extras.push(() => entrance(m, side, rect, mid, z, letter, Math.min(slot - 2, 15), st, level));
            });
            flush(a1);
            extras.forEach((fn) => fn());
        });
        if (st.band && level) ledge(m, x0, y0, x1, y1, z - 0.7, 1.4, 0.7, st.band);
        z = top;
    });
    if (st.corner) for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) m.box(x - 0.9, y - 0.9, z0, x + 0.9, y + 0.9, z, st.corner);
    if (st.foot) ledge(m, x0, y0, x1, y1, z0, st.footHigh ?? 2, 0.7, st.foot);
    return z;
}
function dressWindow(m, side, rect, { a, z, w, h }, letter, st, k) {
    wall(m, side, rect, a, z, () => {
        if (letter !== 's' && letter !== 'b') m.detail(() => m.box(-0.6, 0, -0.8, w + 0.6, 0.7, 0, st.frame));
        if (st.shutter && letter !== 's' && letter !== 'b' && letter !== 'W') for (const x of [-w * 0.46 - 0.7, w + 0.7]) m.box(x, 0, -0.3, x + w * 0.46, 0.7, h + 0.3, st.shutter);
        if (st.lintel) m.box(-0.9, 0, h, w + 0.9, 0.8, h + 1.4, st.lintel);
        if (letter === 'b') balcony(m, -4, w + 4, st);
        if (st.box > ((k * 7.3) % 1) && letter !== 's' && letter !== 'b') flowerBox(m, 0, w, -0.8, k);
    });
}
export const flowerBox = (m, x0, x1, z, k = 0) => m.detail(() => {
    m.box(x0 - 0.2, 0.2, z - 1.5, x1 + 0.2, 2.2, z, OAK); m.box(x0 + 0.1, 0.4, z, x1 - 0.1, 2.3, z + 1.5, bloom(BLOOMS[Math.floor(k * 37) % BLOOMS.length]), { bevel: 0.5 });
});
function balcony(m, x0, x1, { rail = IRON, slab = S.concreteLight } = {}) {
    m.box(x0, 0, -1, x1, 5, 0, slab, { bevel: 0.3 });
    m.detail(() => { for (const x of [x0 + 1.4, x1 - 2.2]) m.extrude('x', [[0, -1], [3.4, -1], [0, -3.4]], x, x + 0.8, slab); });
    return K.rail(m, [[x0 + 0.3, 0.3], [x0 + 0.3, 4.7], [x1 - 0.3, 4.7], [x1 - 0.3, 0.3]], 0, 4, rail, { gap: 3 });
}
function entrance(m, side, rect, mid, z, letter, room, st, level) {
    const w = letter === 'g' ? Math.max(9, room) : letter === 'D' ? 9 : 5.4;
    wall(m, side, rect, mid - w / 2, z, () => {
        if (letter === 'g') { K.shutter(m, '+y', 0, 0, 0, w, 10.6, st.garage ?? metal('white:5'), { slat: 2.6, frame: st.doorFrame }); return; }
        if (level === 0) remember(entries, m, { side, rect, mid, z, w });
        K.door(m, '+y', 0, 0, 0, w, 10, st.door, { frame: st.doorFrame, lamp: st.lamp, step: level === 0 });
        if (letter === 'D') m.detail(() => m.box(w / 2 - 0.25, 0.3, 0, w / 2 + 0.25, 0.8, 10, st.doorFrame));
        if (st.canopy) canopy(m, -2.4, w + 2.4, 13, 5, st.canopy);
        m.detail(() => m.box(w / 2 - 1, 0.6, 5.8, w / 2 + 1, 0.7, 7.8, level === 0 ? GLOWING : PANES[0]));
    });
}
// Small roof over a door on two brackets, in the frame of a wall.
export function canopy(m, x0, x1, z, out, roof) {
    m.extrude('x', [[0, z], [out, z - 2.2], [out, z - 1.2], [0, z + 1.2]], x0, x1, roof, { sides: [OAK, TRIM, roof, roof], end: TRIM });
    return m.detail(() => { for (const x of [x0 + 0.6, x1 - 1.2]) m.beam([x + 0.3, 0.3, z - 4.4], [x + 0.3, out * 0.8, z - 1.9], 0.6, 0.6, TRIM); });
}
// Cloth awning over a shop window, in the frame of a wall.
export function awning(m, x0, x1, z, out = 7, mat = stripes('red:4', 'white:6'), drop = 3.2) {
    m.extrude('x', [[0, z], [0, z - 1], [out, z - drop - 1], [out, z - drop]], x0, x1, mat);
    m.box(x0, out - 0.3, z - drop - 2, x1, out, z - drop - 0.8, mat);
    return m.detail(() => { for (const x of [x0 + 0.4, x1 - 0.8]) m.beam([x, 0.2, z - drop - 2.6], [x, out - 0.4, z - drop - 1.2], 0.4, 0.4, IRON); });
}
// Board with writing on it, in the frame of a wall.
export const board = (m, x0, x1, z0, z1, mat = script(), thick = 0.8) => {
    m.box(x0, 0, z0, x1, thick, z1, IRON, { front: mat });
    return m.detail(() => { for (let x = x0 + 3; x < x1 - 1; x += 9) { m.beam([x, 0.4, z1], [x, 2.6, z1 + 1.4], 0.35, 0.35, IRON); m.box(x - 0.7, 2.2, z1 + 0.7, x + 0.7, 3.2, z1 + 1.5, IRON, { bottom: S.warm }); } });
};
// Porch along a wall, in its frame: deck, posts, sloped roof, railing, steps in front of x = door.
export function porch(m, x0, x1, { out = 10, deck = 2, high = 13, roof, door = (x0 + x1) / 2, posts = 4, mat = TRIM } = {}) {
    m.box(x0, 0, 0, x1, out, deck, boards('wood:4.6', 2.5));
    for (let i = 0; i < posts; i++) { const x = x0 + 0.9 + ((x1 - x0 - 1.8) * i) / (posts - 1); m.box(x - 0.8, out - 2, deck, x + 0.8, out - 0.4, high, mat); }
    m.extrude('x', [[0, high + 3.4], [out + 1.6, high], [out + 1.6, high + 1.4], [0, high + 4.8]], x0 - 1.6, x1 + 1.6, roof, { sides: [OAK, mat, roof, mat], end: mat });
    for (const [a, b] of [[x0 + 0.9, door - 4], [door + 4, x1 - 0.9]]) if (b - a > 3) K.rail(m, [[a, out - 1.2], [b, out - 1.2]], deck, 3.6, mat, { gap: 2.6 });
    for (const x of [x0 + 0.9, x1 - 0.9]) K.rail(m, [[x, 0.4], [x, out - 1.2]], deck, 3.6, mat, { gap: 2.6 });
    return K.stairs(m, door - 3.6, out, 0, deck, 7.2, '+y', S.concreteDark);
}
// Beams of a half-timbered wall, in the frame of a wall: uprights, rails and braces between z0 and z1.
export function beams(m, x0, x1, z0, z1, n, mat = DARKWOOD) {
    const step = (x1 - x0) / n, bar = (a, b) => m.beam(a, b, 1.3, 1.1, mat);
    for (const z of [z0 + 0.6, z1 - 0.6]) m.box(x0, 0, z - 0.6, x1, 0.6, z + 0.6, mat);
    for (let i = 0; i <= n; i++) m.box(x0 + i * step - (i ? (i === n ? 1.2 : 0.6) : 0), 0, z0 + 1.2, x0 + i * step + (i ? (i === n ? 0 : 0.6) : 1.2), 0.6, z1 - 1.2, mat);
    return m.detail(() => { bar([x0 + 1.2, 0.25, z0 + 1.6], [x0 + step * 0.6, 0.25, z1 - 1.6]); bar([x1 - 1.2, 0.25, z0 + 1.6], [x1 - step * 0.6, 0.25, z1 - 1.6]); });
}
// Alternating corner stones up the four corners.
export function quoins(m, [x0, y0, x1, y1], z0, z1, mat = S.concreteLight, high = 3) {
    return m.detail(() => { for (let i = 0, z = z0; z + high * 0.7 < z1; i++, z += high) for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
        const a = i & 1 ? 3.4 : 2, b = i & 1 ? 2 : 3.4; m.box(x === x0 ? x - 0.5 : x - a, y === y0 ? y - 0.5 : y - b, z, x === x0 ? x + a : x + 0.5, y === y0 ? y + b : y + 0.5, Math.min(z1, z + high - 0.4), mat);
    } });
}

// ---------------------------------------------------------------- roofs
// Gutter below an eave from a to b, with a pipe that bends back to the wall and runs down to z0. `out` = way from the wall to the gutter.
function drain(m, a, b, z0, out) {
    const pipe = metal('steel:4.4');
    K.gutter(m, a, b, pipe, 0.8);
    m.detail(() => {
        const at = (k, z) => [b[0] + (a[0] - b[0]) * 0.07 - out[0] * k, b[1] + (a[1] - b[1]) * 0.07 - out[1] * k, z];
        m.pipe([at(0, b[2] - 0.6), at(0.1, b[2] - 2), at(0.84, b[2] - 4), at(0.84, z0 + 1.6), at(0.4, z0 + 0.6)], 0.6, pipe, { n: 5 });
    });
}
// Gabled roof with boards along the edges, ridge tiles, gutters and rain pipes. attic = { w, h, z } puts a window into both gables.
export function gabled(m, [x0, y0, x1, y1], z, h, axis, { roof, wall: gable, trim = TRIM, over = 2.6, end = over, thick = 1.8, ridge = roof, attic, z0 = 0, gutters = true } = {}) {
    const along = axis === 'x', [a0, a1, b0, b1] = along ? [y0, y1, x0, x1] : [x0, x1, y0, y1], mid = (a0 + a1) / 2, lo = z - (over * h) / ((a1 - a0) / 2), P = (a, b, q) => (along ? [b, a, q] : [a, b, q]);
    m.extrude(axis, [[a0, z], [a1, z], [mid, z + h]], b0, b1, gable);
    m.extrude(axis, [[a0 - over, lo], [mid, z + h], [a1 + over, lo], [a1 + over, lo + thick], [mid, z + h + thick], [a0 - over, lo + thick]], b0 - end, b1 + end, roof, { sides: [OAK, OAK, trim, roof, roof, trim], end: trim });
    m.extrude(axis, [[mid - 1.5, z + h + thick - 1], [mid + 1.5, z + h + thick - 1], [mid, z + h + thick + 0.7]], b0 - end - 0.3, b1 + end + 0.3, ridge);
    if (attic) for (const side of along ? ['-x', '+x'] : ['-y', '+y']) K.window(m, side, ...P(mid - attic.w / 2, side[0] === '+' ? b1 : b0, z + attic.z), attic.w, attic.h, { frame: trim, pane: GLOWING, bars: [2, 1] });
    if (gutters) for (const [a, s] of [[a0, -1], [a1, 1]]) drain(m, P(a + s * (over + 0.5), b0 - end + 0.4, lo + thick), P(a + s * (over + 0.5), b1 + end - 0.4, lo + thick), z0, along ? [0, s * (over + 0.5), 0] : [s * (over + 0.5), 0, 0]);
    return m;
}
// Hipped roof with a fascia board, caps on the edges, gutters all around.
export function hipped(m, [x0, y0, x1, y1], z, h, { roof, trim = TRIM, over = 2.8, cap = roof, z0 = 0, gutters = true } = {}) {
    const X0 = x0 - over, Y0 = y0 - over, X1 = x1 + over, Y1 = y1 + over, r = Math.min(X1 - X0, Y1 - Y0) / 2, wide = X1 - X0 >= Y1 - Y0, top = z + 0.4 + h;
    m.box(X0, Y0, z - 1.2, X1, Y1, z + 0.4, trim, { bottom: OAK });
    m.hip(x0, y0, x1, y1, z + 0.4, h, roof, over);
    const A = [X0 + r, Y0 + r, top], B = wide ? [X1 - r, Y0 + r, top] : [X0 + r, Y1 - r, top];
    m.detail(() => { for (const [p, q] of [[[X0, Y0, z + 0.6], A], [[X1, Y0, z + 0.6], wide ? B : A], [[X1, Y1, z + 0.6], B], [[X0, Y1, z + 0.6], wide ? A : B]]) m.beam(p, q, 1.6, 0.9, cap); });
    if (Math.hypot(B[0] - A[0], B[1] - A[1]) > 1) m.beam(A, B, 1.8, 1.4, cap);
    if (gutters) for (const [a, b, o] of [[[X0, Y1 + 0.5, z + 0.5], [X1, Y1 + 0.5, z + 0.5], [0, over + 0.5, 0]], [[X1, Y0 - 0.5, z + 0.5], [X0, Y0 - 0.5, z + 0.5], [0, -over - 0.5, 0]]]) drain(m, a, b, z0, o);
    return m;
}
// Slanted walls around a rectangle, for mansards and the feet of towers.
export function slopes(m, [x0, y0, x1, y1], z0, z1, inset, mat) {
    const low = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], high = [[x0 + inset, y0 + inset], [x1 - inset, y0 + inset], [x1 - inset, y1 - inset], [x0 + inset, y1 - inset]], N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.poly([[...low[i], z0], [...low[j], z0], [...high[j], z1], [...high[i], z1]], [N[i][0] * (z1 - z0), N[i][1] * (z1 - z0), inset], mat); }
    return m;
}
// Mansard: steep slopes with dormers, a flat hip above. dormers = { '+x': 3, ... }
export function mansard(m, rect, z, h, { roof, trim = TRIM, inset = 5, dormers = {}, crown = 4, wall: front = TRIM, over = 1.6 } = {}) {
    const [x0, y0, x1, y1] = rect, out = [x0 - over, y0 - over, x1 + over, y1 + over], up = [out[0] + inset, out[1] + inset, out[2] - inset, out[3] - inset];
    m.box(out[0], out[1], z - 1.4, out[2], out[3], z + 0.4, trim, { bevel: 0.4 });
    slopes(m, out, z + 0.4, z + h, inset, roof);
    m.box(up[0] - 0.6, up[1] - 0.6, z + h - 0.4, up[2] + 0.6, up[3] + 0.6, z + h + 0.8, trim);
    m.hip(up[0], up[1], up[2], up[3], z + h + 0.8, crown, roof, 0);
    for (const [side, n] of Object.entries(dormers)) {
        const [a0, a1] = spanOf(side, rect), step = (a1 - a0) / n;
        for (let i = 0; i < n; i++) wall(m, side, rect, a0 + (i + 0.5) * step, z + 1.2, () => dormer(m, 5.6, 6.4, inset + 1.5, { roof, wall: front, trim, y: over - 1.6, k: hash(i, a0, 5) }));
    }
    return z + h + 0.8;
}
// Window with a roof of its own on a slope, in the frame of a wall; x = 0 is its middle, y = its front.
export function dormer(m, w, h, depth, { roof, wall: front, trim = TRIM, y = 0, k = 0.1, flat = false } = {}) {
    m.box(-w / 2, y - depth, 0, w / 2, y, h, front);
    K.window(m, '+y', -w / 2 + 0.9, y, 0.9, w - 1.8, h - 1.6, { frame: trim, pane: paneOf(k, 0.4), bars: [2, 2] });
    if (flat) return m.box(-w / 2 - 0.8, y - depth, h, w / 2 + 0.8, y + 1, h + 1, trim, { top: roof });
    return m.gable(-w / 2, y - depth, w / 2, y, h, w * 0.36, 'y', roof, front, 0.9, 1);
}
// Flat roof with cornice and parapet.
export function flatRoof(m, [x0, y0, x1, y1], z, { cap = S.concreteLight, out = 1.8, h = 3, cornice = true, teeth = 0, roof } = {}) {
    if (roof) m.box(x0, y0, z - 0.4, x1, y1, z + 0.1, roof);
    if (cornice) ledge(m, x0, y0, x1, y1, z - 3, 2.2, out, cap);
    if (teeth) m.detail(() => { for (const side of ['+x', '-x', '+y', '-y']) {
        const [a0, a1] = spanOf(side, [x0, y0, x1, y1]), n = Math.round((a1 - a0) / teeth);
        wall(m, side, [x0, y0, x1, y1], a0, z - 4.6, () => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) * (a1 - a0)) / n; m.box(a - 0.9, 0, 0, a + 0.9, out * 0.7, 1.7, cap); } });
    } });
    return K.parapet(m, x0 - 0.4, y0 - 0.4, x1 + 0.4, y1 + 0.4, z - 0.8, h, 1.5, cap);
}

// ---------------------------------------------------------------- things on roofs
// Brick chimney with a cap and pots; gives the point `chimney`.
export function stack(m, x, y, z0, z1, { w = 5, d = 4, mat = brick('brick:3.4'), pots = 2, smoke = true } = {}) {
    m.box(x, y, z0, x + w, y + d, z1, mat);
    m.box(x - 0.7, y - 0.7, z1 - 1.6, x + w + 0.7, y + d + 0.7, z1, S.concreteLight, { bevel: 0.4, top: S.concreteDark });
    for (let i = 0; i < pots; i++) { const px = x + (w * (i + 0.5)) / pots; m.lathe(px, y + d / 2, [[1, z1], [0.8, z1 + 2], [1.1, z1 + 2.4], [1.1, z1 + 2.8]], M.paint('terracotta:4', { kind: 'masonry' }), { n: 6, top: S.dark }); }
    return smoke ? place(m, 'chimney', x + w / 2, y + d / 2, z1 + 3) : m;
}
// Wooden water tank on legs.
export function waterTank(m, x, y, z, r = 6, h = 10, leg = 6) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam([x + a * r * 0.7, y + b * r * 0.7, z], [x + a * r * 0.62, y + b * r * 0.62, z + leg], 1, 1, S.steelDark);
    m.detail(() => {
        for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) m.beam([x + a * r * 0.7, y + b * r * 0.7, z + 0.6], [x + c * r * 0.62, y + d * r * 0.62, z + leg], 0.5, 0.5, S.steelDark);
        for (const q of [0.12, 0.42, 0.72]) m.lathe(x, y, [[r, z + leg + h * q], [r + 0.35, z + leg + h * q + 0.3], [r, z + leg + h * q + 0.7]], S.steelDark, { n: 12, open: true, bottom: null });
    });
    m.cyl(x, y, z + leg, z + leg + h, r, r * 0.95, boards('wood:3.8', 2), { n: 12, open: true });
    m.lathe(x, y, [[r + 1, z + leg + h - 0.4], [r * 0.5, z + leg + h + 3], [0, z + leg + h + 4.6]], shingle('wood:2.8'), { n: 12, open: true });
    return K.ladder(m, '+x', x + r * 0.95, y - 1.2, z, z + leg + h - 1, { w: 2.4, cage: false });
}
export function dish(m, x, y, z, yaw = 0.8, r = 2.6) {
    return m.detail(() => m.at(x, y, z, () => {
        m.rod([0, 0, 0], [0, 0, 3], 0.35, IRON, { n: 4 }); m.push().move(0, 0, 3.4).rotZ(yaw).rotY(1.05); m.lathe(0, 0, [[0, 0], [r * 0.7, 0.4], [r, 1.2]], metal('white:5'), { n: 8, smooth: true, open: true });
        m.lathe(0, 0, [[r, 1.2], [r * 0.6, 0.6], [0, 0.3]], metal('white:6'), { n: 8, smooth: true, open: true, bottom: null }); m.rod([0, 0, 0.3], [0, 0, 2.8], 0.25, IRON, { n: 3 }); m.pop();
    }));
}
export function television(m, x, y, z, h = 9) { return m.detail(() => {
    m.rod([x, y, z], [x, y, z + h], 0.45, IRON, { n: 4 }); m.beam([x - 3.4, y, z + h - 1], [x + 3.4, y, z + h - 1], 0.4, 0.4, IRON);
    for (const q of [-3, -1.4, 0.2, 1.8, 3.2]) m.beam([x + q, y - 2 + q * 0.2, z + h - 1], [x + q, y + 2 - q * 0.2, z + h - 1], 0.35, 0.35, IRON);
}); }
// Head of a staircase with a door.
export const stairHead = (m, x, y, z, w, d, h, mat, side = '+y') => {
    m.box(x, y, z, x + w, y + d, z + h, mat, { top: S.roofDark }); ledge(m, x, y, x + w, y + d, z + h - 0.6, 1.2, 0.6, S.concreteLight);
    return wall(m, side, [x, y, x + w, y + d], (side[1] === 'y' ? x + w / 2 : y + d / 2) - 2, z, () => K.door(m, '+y', 0, 0, 0, 4, 7.4, metal('steel:3.4'), { step: false }));
};
// Rope between two poles with washing on it.
export function laundry(m, a, b, z, h = 9, poles = true) {
    const way = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...way), d = way.map((v) => v / l), before = m.wind, colors = ['white:6', 'red:4.6', 'glass:5', 'white:6', 'gold:5', 'blossom:5', 'teal:6'];
    return m.detail(() => {
        if (poles) for (const p of [a, b]) m.rod([...p, z], [...p, z + h + 0.6], 0.45, OAK, { n: 4 });
        m.cable([...a, z + h], [...b, z + h], 0.8, 0.22, cloth('ink:6'), { steps: 4, n: 3 });
        const foot = m.at3([0, 0, z + h - 1])[2];
        m.sway((x, y, q) => Math.max(0, foot - q) * 0.08);
        for (let q = 2, i = 0; q < l - 4; i++) {
            const w = 2.4 + hash(i, l, 3) * 2.6, long = 3.4 + hash(i, l, 7) * 2.6, P = (u, v) => [a[0] + d[0] * u, a[1] + d[1] * u, z + h - 0.7 - v];
            m.poly([P(q, long), P(q + w, long), P(q + w, 0), P(q, 0)], [d[1], -d[0], 0], cloth(colors[(i * 3 + Math.round(l)) % colors.length])); q += w + 0.8;
        }
        m.sway(before);
    });
}

// ---------------------------------------------------------------- gardens and streets
export function bush(m, x, y, r = 3.4, { c, z = 0 } = {}) {
    const mat = c ? bloom(c, 0.34) : leaf, before = m.wind;
    m.sway(0.12);
    m.lump([x, y, z + r * 0.6], [r * 1.2, r * 1.2, r], () => { for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + x, k = r * (i ? 0.62 : 0.86); m.ball(x + Math.cos(a) * r * (i ? 0.6 : 0), y + Math.sin(a) * r * (i ? 0.6 : 0), z + k * 0.72, k, i === 1 ? leafDark : mat, { n: 7, rows: 4 });
    } });
    return m.sway(before);
}
export function hedge(m, x0, y0, x1, y1, h = 5.4) {
    m.box(x0, y0, 0, x1, y1, h, leafDark, { bevel: 1, top: leaf });
    return m.detail(() => {
        const long = x1 - x0 > y1 - y0, l = long ? x1 - x0 : y1 - y0, n = Math.max(1, Math.round(l / 7));
        for (let i = 0; i < n; i++) {
            const q = ((i + 0.5) * l) / n;
            m.push().move(long ? x0 + q : (x0 + x1) / 2, long ? (y0 + y1) / 2 : y0 + q, h - 0.8).scale(long ? 3 : (x1 - x0) * 0.6, long ? (y1 - y0) * 0.6 : 3, 1.7).ball(0, 0, 0, 1, i & 1 ? leafLight : leaf, { n: 7, rows: 4 }).pop();
        }
    });
}
// Tree for gardens: trunk and three lumps of leaves. c = colour of the blossom
export function smallTree(m, x, y, h = 20, r = 7, c) {
    const mat = c ? M.leaves('blossom:4', { size: 1.4, blossom: c, share: 0.6 }) : leaf, before = m.wind;
    m.rod([x, y, 0], [x + 0.6, y, h * 0.55], 1.1, DARKWOOD, { r1: 0.8, n: 6 });
    m.sway((a, b, z) => Math.max(0, z / h - 0.3) * 0.5);
    m.lump([x, y, h * 0.72], [r, r, h * 0.32], () => { for (const [a, b, q, k] of [[0, 0, 0.78, 0.86], [-0.5, 0.3, 0.62, 0.62], [0.52, 0.16, 0.6, 0.6], [0.02, -0.52, 0.66, 0.6]]) m.ball(x + a * r, y + b * r, h * q, r * k, mat, { n: 8, rows: 5 }); });
    return m.sway(before);
}
export function fence(m, pts, { mat = TRIM, h = 5, gap = 6.5, rails = 2 } = {}) {
    for (let i = 1; i < pts.length; i++) {
        const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]], l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(l / gap));
        for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; m.box(x - 0.75, y - 0.75, 0, x + 0.75, y + 0.75, h, mat, { bevel: 0.6 }); }
        for (let r = 0; r < rails; r++) { const z = h * (rails > 1 ? 0.34 + (0.42 * r) / (rails - 1) : 0.7); m.beam([ax, ay, z], [bx, by, z], 0.7, 1, mat); }
    }
    return m;
}
export const path = (m, x0, y0, x1, y1, mat = PAVE, h = 0.6) => m.box(x0, y0, 0, x1, y1, h, mat, { bevel: 0.2 });
// Kitchen garden: soil in a frame of boards, rows of cabbages, tomatoes on sticks and flowers.
export function garden(m, x0, y0, x1, y1, rows = ['cabbage', 'red', 'tomato']) {
    m.box(x0, y0, 0, x1, y1, 0.9, soil);
    for (const [a, b, c, d] of [[x0, y0, x1, y0 + 0.7], [x0, y1 - 0.7, x1, y1], [x0, y0, x0 + 0.7, y1], [x1 - 0.7, y0, x1, y1]]) m.box(a, b, 0, c, d, 1.4, OAK);
    const wide = x1 - x0 >= y1 - y0, l = (wide ? x1 - x0 : y1 - y0) - 3, w = ((wide ? y1 - y0 : x1 - x0) - 2) / rows.length;
    rows.forEach((kind, r) => {
        const q = (wide ? y0 : x0) + 1 + (r + 0.5) * w, P = (k) => (wide ? [x0 + 1.5 + k * l, q] : [q, y0 + 1.5 + k * l]), box = (a, b, z, half, mat) => {
            const [p, s] = [P(a), P(b)];
            m.box(Math.min(p[0], s[0]) - (wide ? 0 : half), Math.min(p[1], s[1]) - (wide ? half : 0), 0.9, Math.max(p[0], s[0]) + (wide ? 0 : half), Math.max(p[1], s[1]) + (wide ? half : 0), z, mat, { bevel: 0.5 });
        };
        if (kind === 'cabbage') m.detail(() => {
            const n = Math.round(l / 4); for (let i = 0; i < n; i++) { const [x, y] = P((i + 0.5) / n); m.ball(x, y, 1.6, Math.min(1.7, w * 0.42), i & 1 ? leafLight : leaf, { n: 6, rows: 3 }); }
        });
        else if (kind === 'tomato') {
            box(0.02, 0.98, 4.4, w * 0.26, bloom('red:4.6', 0.36)); m.detail(() => { for (let i = 0; i < 4; i++) { const [x, y] = P((i + 0.5) / 4); m.box(x - 0.25, y - 0.25, 0.9, x + 0.25, y + 0.25, 6, OAK); } });
        }
        else { box(0.02, 0.46, 2.2, w * 0.38, bloom(`${kind}:4.8`, 0.7)); box(0.54, 0.98, 2.2, w * 0.38, bloom(`${kind}:4.8`, 0.7)); }
    });
    return m;
}
const RINGS = M.make((o, s, t, w, h) => {
    const d = Math.hypot(s - w / 2, t - h / 2) / (Math.min(w, h) / 2); M.set(o, d > 0.82 ? 'wood:3' : Math.floor(d * 5) & 1 ? 'timber:5' : 'timber:6');
}, { edge: 0, kind: 'wood' }), BARK = M.planks('wood:3.8', { pw: 1.5, nails: false });
// Pile of logs lying along the x axis of the frame.
export function logPile(m, x, y, z = 0, yaw = 0, { l = 14, r = 2.2, rows = [3, 2, 1] } = {}) {
    m.push().move(x, y, z).rotZ(yaw);
    rows.forEach((n, j) => { for (let i = 0; i < n; i++) {
        const q = (i - (n - 1) / 2) * r * 2.04, up = r + j * r * 1.72, d = (hash(i, j, 3) - 0.5) * 2; m.push().move(d, q, up).rotY(TAU / 4).lathe(0, 0, [[r, -l / 2], [r, l / 2]], BARK, { n: 7, top: RINGS, bottom: RINGS }).pop();
    } });
    return m.pop();
}
export const pot = (m, x, y, z = 0, r = 1.6, c = 'red:4.6') => m.detail(() => {
    m.cyl(x, y, z, z + r * 1.4, r * 0.7, r, M.paint('terracotta:4', { kind: 'masonry' }), { n: 7 }); m.ball(x, y, z + r * 1.9, r * 1.1, bloom(c), { n: 6, rows: 3 });
});
export const tub = (m, x, y, z = 0, r = 3, { tree = false, c } = {}) => {
    m.cyl(x, y, z, z + 2.6, r, r * 0.92, S.concreteLight, { n: 8, top: soil }); return tree ? m.at(x, y, z + 2, () => smallTree(m, 0, 0, 13, 4.4)) : bush(m, x, y, r * 0.9, { c, z: z + 2 });
};
export function bench(m, x, y, z = 0, yaw = 0, l = 9) {
    m.push().move(x, y, z).rotZ(yaw);
    for (const [a, h] of [[-1.4, 3], [-0.3, 3], [0.8, 3]]) m.box(-l / 2, a, h - 0.6, l / 2, a + 0.9, h, OAK);
    for (const h of [4, 5.4]) m.beam([-l / 2, -1.9, h], [l / 2, -1.9, h], 0.4, 1, OAK);
    m.detail(() => { for (const s of [-1, 1]) { m.box(s * l * 0.36 - 0.4, -1.8, 0, s * l * 0.36 + 0.4, 1.6, 2.4, IRON); m.box(s * l * 0.36 - 0.4, -2.2, 0, s * l * 0.36 + 0.4, -1.6, 6, IRON); } });
    return m.pop();
}
export function bicycle(m, x, y, z = 0, yaw = 0, c = 'red:4') {
    return m.detail(() => {
        const spokes = once('spokes', () => M.make((o, s, t, w, h) => {
            const u = s - w / 2, v = t - h / 2, d = Math.hypot(u, v) / (w / 2); if (d > 1 || (d < 0.74 && Math.abs(u) > 0.3 && Math.abs(v) > 0.3)) o.index = 0; else M.set(o, d > 0.74 ? 'ink:4' : 'steel:5');
        }, { cut: true, edge: 0, kind: 'none' }));
        m.push().move(x, y, z).rotZ(yaw).rotX(-0.12);
        for (const a of [-3.4, 3.4]) m.poly([[a - 2.2, 0, 0], [a + 2.2, 0, 0], [a + 2.2, 0, 4.4], [a - 2.2, 0, 4.4]], [0, 1, 0], spokes);
        for (const [a, b] of [[[-3.4, 0, 2.2], [-1, 0, 5]], [[-1, 0, 5], [2.4, 0, 5.2]], [[2.4, 0, 5.4], [3.4, 0, 2.2]], [[-1, 0, 5], [0, 0, 1.8]], [[0, 0, 1.8], [2.4, 0, 5]]]) m.beam(a, b, 0.5, 0.5, metal(c));
        m.box(-2, -0.6, 5.6, -0.2, 0.6, 6.1, IRON); m.beam([2.6, -1.5, 6.4], [2.6, 1.5, 6.4], 0.4, 0.4, IRON);
        m.pop();
    });
}
export const letterBox = (m, x, y, side = '+y', c = 'red:4') => facing(m, side, x, y, 0, () => {
    m.box(-0.5, -0.5, 0, 0.5, 0.5, 5, OAK); m.box(-1.2, -2, 5, 1.2, 2, 6.6, metal(c)); m.extrude('y', [[-1.2, 6.6], [1.2, 6.6], [0.7, 7.5], [-0.7, 7.5]], -2, 2, metal(c));
    m.detail(() => m.box(1.2, -0.6, 6, 1.5, -0.2, 8.2, S.yellow));
});
export const bin = (m, x, y, z = 0, c = 'steel:4.6') => {
    m.lathe(x, y, [[1.6, z], [1.9, z + 4.2]], tin(c, 1.5), { n: 8, open: true }); return m.lathe(x, y, [[2.2, z + 4.2], [2, z + 4.9], [0.5, z + 5.4], [0, z + 5.4]], metal(c), { n: 8, open: true });
};
export function parasol(m, x, y, z = 0, c = 'red:4.4') {
    m.rod([x, y, z], [x, y, z + 12], 0.45, OAK, { n: 5 });
    m.lathe(x, y, [[7, z + 9.4], [7, z + 10], [0, z + 13.4]], once(`parasol ${c}`, () => M.make((o, s, t, w) => M.set(o, Math.floor((s / w) * 8) & 1 ? c : 'white:6'), { kind: 'none', edge: 0.4 })), { n: 8, open: true });
    m.lathe(x, y, [[0, z + 3.6], [2.6, z + 3.6], [2.6, z + 4.2]], TRIM, { n: 8 });
    return m.detail(() => { for (const a of [0.6, 2.7, 4.8]) {
        const p = [x + Math.cos(a) * 4.6, y + Math.sin(a) * 4.6]; m.box(p[0] - 1.1, p[1] - 1.1, z + 1.8, p[0] + 1.1, p[1] + 1.1, z + 2.4, OAK);
        for (const [u, v] of [[-0.8, -0.8], [0.8, -0.8], [0, 0.8]]) m.box(p[0] + u - 0.2, p[1] + v - 0.2, z, p[0] + u + 0.2, p[1] + v + 0.2, z + 1.8, OAK);
    } });
}
// Water butt that stands below a rain pipe.
export const butt = (m, x, y, z = 0, r = 2.4) => {
    m.lathe(x, y, [[r * 0.86, z], [r, z + 2.6], [r * 0.88, z + 5.6]], boards('wood:3.6', 1.5), { n: 8, top: M.paint('teal:4', { gloss: 0.7, kind: 'none' }) });
    return m.detail(() => { for (const q of [1, 4]) m.lathe(x, y, [[r * 0.94, z + q], [r + 0.3, z + q + 0.3], [r * 0.94, z + q + 0.7]], S.steelDark, { n: 8, open: true, bottom: null }); });
};
export function well(m, x, y) {
    m.lathe(x, y, [[5, 0], [5, 5], [3.8, 5], [3.8, 1.6]], stone('stone:4.4', 4, 2.5), { n: 10, open: true, bottom: null });
    m.poly(circle(x, y, 3.8, 10).map(([a, b]) => [a, b, 1.6]), [0, 0, 1], M.paint('teal:2', { gloss: 0.8 }));
    for (const s of [-1, 1]) m.box(x + s * 4.4 - 0.6, y - 0.6, 5, x + s * 4.4 + 0.6, y + 0.6, 13, OAK);
    m.gable(x - 5, y - 4, x + 5, y + 4, 13, 4, 'x', shingle(), OAK, 1, 0.9);
    return m.detail(() => { m.rod([x - 5, y, 9.4], [x + 5, y, 9.4], 0.8, OAK, { n: 6 }); m.rod([x, y, 9], [x, y, 6.4], 0.25, S.sack, { n: 3 }); m.cyl(x, y, 4.6, 6.6, 0.9, 1.2, S.steel, { n: 6 }); });
}

// ---------------------------------------------------------------- cars
const BLACK = metal('ink:5');
export const WINDSCREEN = M.make((o, s, t, w, h) => M.pane(o, 'glass:2.4', s, t, w, h, 0.5), { edge: 0 });
const SHAPES = {
    sedan: { l: 12, body: [[-12, 2.4], [12, 2.4], [12.4, 4.4], [11.4, 6.4], [4.8, 7.2], [-10.6, 7.2], [-12.4, 5.6]], cab: [[-9, 7.2], [5, 7.2], [1.4, 11.4], [-6.6, 11.4]], posts: [-3.4, 0.6] },
    van: { l: 13, body: [[-13, 2.6], [12.6, 2.6], [13, 4.6], [12, 7.4], [-13, 7.8]], cab: [[-12.6, 7.6], [11.4, 7.4], [6.6, 14.4], [-12.4, 14.4]], posts: [-7, -1, 4], solid: [-12.8, -1] },
    pickup: { l: 13, body: [[-13, 2.8], [12.6, 2.8], [13, 5], [12, 7.2], [5, 8], [-13, 8]], cab: [[-2.6, 8], [6, 8], [3, 12.4], [-2, 12.4]], posts: [0.6], bed: true },
};
// Parked car, nose to +x of the frame. 190, 90 of them detail
export function car(m, x, y, yaw, c = 'teal:4', kind = 'sedan', z = 0) {
    const q = SHAPES[kind], paint = metal(c, 0.4), W = 5.2, [p0, p1, p2, p3] = q.cab, r = 2.5;
    m.push().move(x, y, z).rotZ(yaw);
    m.extrude('y', q.body, -W, W, paint, { bevel: 0.8 });
    m.extrude('y', q.cab, -W + 0.7, W - 0.7, WINDSCREEN, { sides: [paint, WINDSCREEN, paint, WINDSCREEN] });
    m.box(p3[0] - 0.4, -W + 0.5, p2[1] - 0.3, p2[0] + 0.4, W - 0.5, p2[1] + 0.6, paint, { bevel: 0.3 });
    if (q.solid) m.box(q.solid[0], -W + 0.4, p0[1] - 0.2, q.solid[1], W - 0.4, p2[1] + 0.2, paint);
    if (q.bed) { m.box(-12, -W + 1.2, 6.4, -3, W - 1.2, 8.1, S.dark); m.box(-11, -3, 7, -6, 1, 10.4, OAK); }
    for (const a of [-q.l * 0.62, q.l * 0.62]) for (const s of [-1, 1]) m.oneSided(() => {
        m.push().move(a, s * (W - 1.1), r).rotX(-s * TAU / 4); m.lathe(0, 0, [[r, 0], [r, 1.5]], BLACK, { n: 8, bottom: null, top: S.hub }); m.pop();
    });
    m.detail(() => {
        for (const s of [-1, 1]) {
            m.box(q.l + 0.1, s * 3.4 - 0.9, 4.4, q.l + 0.7, s * 3.4 + 0.9, 5.8, S.lamp); m.box(-q.l - 0.5, s * 3.6 - 0.8, 4.8, -q.l + 0.2, s * 3.6 + 0.8, 6.2, metal('red:3.6'));
            for (const a of q.posts) m.box(a - 0.35, s * (W - 0.7) - 0.15, p0[1], a + 0.35, s * (W - 0.7) + 0.15, p2[1], paint);
            m.box(p1[0] - 1.4, s * (W - 0.3) - 0.5, p0[1] + 0.6, p1[0] - 0.4, s * (W - 0.3) + 0.5, p0[1] + 1.6, paint);
        }
        for (const s of [-1, 1]) m.box(s * q.l - 0.3, -W + 0.2, 2.2, s * q.l + 0.8 * s, W - 0.2, 3.6, metal('steel:5.4'));
    });
    return m.pop();
}

// ---------------------------------------------------------------- taken houses
const bag = M.paint('sand:4.8', { grain: 0.24, kind: 'none' });
function nest(m, { side, rect, a, z, w, h }) {
    wall(m, side, rect, a + w / 2, z, () => {
        const r = w / 2;
        m.box(-r, -0.2, 0, r, 0.12, h, S.dark);
        for (const [q, up] of [[-r * 0.94, 0.4], [0, 0.4], [r * 0.94, 0.4], [-r * 0.5, 2.3], [r * 0.5, 2.3]]) m.push().move(q, 1.3, up).scale(r * 0.62, 1.8, 1.3).ball(0, 0, 0, 1, bag, { n: 6, rows: 3 }).pop();
        m.beam([-r - 1, 0.6, h - 0.6], [r + 0.8, 0.6, h - 2.4], 0.6, 1.4, OAK);
        m.detail(() => { m.box(-r - 0.8, 0.2, h - 0.2, r + 0.8, 0.8, h + 1.1, OAK); m.rod([0.6, -0.4, 4.6], [0.6, 5, 4.3], 0.45, S.gun, { n: 5 }); });
    });
}
// Sandbags around a door, piled up from the ground to the height of the hips.
const barricade = (m, { side, rect, mid, z, w }) => wall(m, side, rect, mid, 0, () => {
    const r = w / 2 + 3.4, rows = Math.round((z + 5) / 1.8); K.sandbags(m, [[-r, 1.6], [-r, 7], [1 - r * 0.5, 9.4], [r * 0.5, 9.4]], 0, rows, bag); K.sandbags(m, [[r, 1.6], [r, 6]], 0, rows - 1, bag);
});
// Chooses the windows soldiers fire from: points `window` in every state; in the state `occupied` sandbags and boards in them and sandbags at the doors.
export function garrison(m, count) {
    const all = (openings.get(m) ?? []).filter((o) => o.w > 3.5), low = all.filter((o) => o.level < 3), list = low.length >= count ? low : all, picked = [];
    for (let i = 0; i < Math.min(count, list.length); i++) picked.push(list[Math.floor(((i + 0.5) * list.length) / Math.min(count, list.length))]);
    const now = m.now;
    m.now = 0;
    for (const o of picked) {
        wall(m, o.side, o.rect, o.a + o.w / 2, o.z + 3.6, () => place(m, 'window', 0, 2.4, 0));
        if (m.state === 'occupied') nest(m, o);
    }
    if (m.state === 'occupied') (entries.get(m) ?? []).slice(0, 2).forEach((o) => barricade(m, o));
    m.now = now;
    return m;
}

// ---------------------------------------------------------------- ruins
const LEFT = { wood: [boards('wood:3', 2), boards('timber:3', 2), 'wood:2.4', 'stone:4'], brick: [brick('brick:3.4'), lime('stone:5'), 'brick:3.6', 'stone:4.4'], stone: [stone('stone:5'), lime('cream:4.6'), 'stone:4.6', 'stone:3.4'], steel: [S.concrete, lime('stone:4.4'), 'stone:4', 'steel:3'] };
// What is left of a house of w x h cells: torn stumps of the walls, heaps, beams, a chimney or bent steel.
export function rubble(m, w, h, kind) {
    m.seed = seedOf(`ruin ${kind} ${w} ${h}`);
    const [outer, inner, a, b] = LEFT[kind], W = w * 40, H = h * 40, R = (i, k) => hash(i, k, m.seed & 1023), chunks = [a, b].map((c) => M.paint(c, { grain: 0.3, kind: 'masonry' })), burnt = M.paint('soot:2', { grain: 0.6, spread: 2, kind: 'none', edge: 0 }), beam = kind === 'steel' ? metal('steel:2.6') : M.paint('soot:4', { kind: 'wood', grain: 0.4 });
    m.prism(Array.from({ length: 14 }, (_, i) => {
        const q = (i / 14) * TAU, k = 0.86 + R(i, 1) * 0.2;
        return [W / 2 + Math.cos(q) * (W / 2 - 2) * Math.min(1, k * (1.1 - 0.12 * Math.cos(q * 4))), H / 2 + Math.sin(q) * (H / 2 - 2) * Math.min(1, k * (1.1 - 0.12 * Math.cos(q * 4)))];
    }), 0, 0.5, burnt);
    const stump = (axis, at, from, to, k) => {
        const n = Math.max(3, Math.round((to - from) / 7)), top = Array.from({ length: n * 2 }, (_, i) => {
            const q = from + ((to - from) * (i + (i & 1 ? 0.1 : -0.1) + 0.5)) / (n * 2), tall = R(k, i >> 1), broken = R(k + 9, i); return [q, Math.max(1.2, (tall > 0.72 ? 15 : tall > 0.36 ? 8 : 2.4) + (broken - 0.5) * 5)];
        });
        m.extrude(axis, [[from, 0], [to, 0], [to, top[top.length - 1][1]], ...top.slice().reverse(), [from, top[0][1]]], at - 1.3, at + 1.3, k & 1 ? outer : inner);
    };
    const e = 7;
    stump('y', e, e, W - e, 1); stump('y', H - e, e, W - e, 2); stump('x', e, e, H - e, 3); stump('x', W - e, e, H - e, 5);
    const heap = (x, y, r, high, k) => m.loft([[1, 0], [0.8, 0.45], [0.42, 0.86], [0.12, 1]].map(([f, up], j) => Array.from({ length: 9 }, (_, i) => {
        const q = (i / 9) * TAU, s = r * f * (0.8 + R(k * 31 + i, j) * 0.4); return [x + Math.cos(q) * s, y + Math.sin(q) * s, up * high * (0.86 + R(k + i, j + 5) * 0.28)];
    })), chunks[k & 1], { crease: 10 });
    const heaps = Array.from({ length: Math.max(1, Math.round(w * h * 0.8)) }, (_, i) => [W * (0.24 + 0.52 * R(i, 21)), H * (0.24 + 0.52 * R(i, 22)), 9 + R(i, 23) * 8, 4 + R(i, 24) * 6]);
    heaps.forEach((q, i) => heap(...q, i));
    const count = Math.min(90, w * h * 14);
    for (let i = 0; i < count; i++) {
        const [x, y, r, high] = heaps[i % heaps.length], q = R(i, 31) * TAU, d = Math.sqrt(R(i, 32)) * r * 1.5, s = 0.9 + R(i, 33) * 1.8, px = Math.min(W - 3, Math.max(3, x + Math.cos(q) * d)), py = Math.min(H - 3, Math.max(3, y + Math.sin(q) * d));
        m.with('small', i > count * 0.4, () => m.push().move(px, py, Math.max(0.3, high * (1 - d / (r * 1.1))) + s * 0.2).rotZ(q * 3).rotX((R(i, 34) - 0.5) * 1.4).box(-s, -s * 0.7, -s * 0.5, s, s * 0.7, s * 0.5, chunks[i % 5 ? i & 1 : 0]).pop());
    }
    for (let i = 0; i < w * h * 2 + 2; i++) {
        const x = 9 + R(i, 41) * (W - 18), y = 9 + R(i, 42) * (H - 18), q = R(i, 43) * TAU, l = 7 + R(i, 44) * 9;
        m.beam([x, y, 0.8], [Math.min(W - 3, Math.max(3, x + Math.cos(q) * l)), Math.min(H - 3, Math.max(3, y + Math.sin(q) * l)), 3 + R(i, 45) * 9], kind === 'steel' ? 1.1 : 1.7, 1.2, beam);
    }
    if (kind === 'wood' || kind === 'brick') { m.box(W * 0.3, H * 0.3, 0, W * 0.3 + 6, H * 0.3 + 5, 22, brick('brick:3')); m.box(W * 0.3, H * 0.3, 22, W * 0.3 + 3.4, H * 0.3 + 5, 26, brick('brick:3')); }
    else m.detail(() => { for (let i = 0; i < 5; i++) {
        const x = W * (0.2 + R(i, 51) * 0.6), y = H * (0.2 + R(i, 52) * 0.6); m.pipe([[x, y, 0], [x + 1, y, 9 + R(i, 53) * 6], [x + 4 * (R(i, 54) - 0.5) * 3, y + 3, 14 + R(i, 55) * 5]], 0.5, metal('wood:3'), { n: 4 });
    } });
    return place(m, 'fire', W * 0.5, H * 0.5, 6);
}

// ---------------------------------------------------------------- entries of a pack
// Structure of w x h cells. men = how many windows soldiers can fire from, ruin = what is left of it: wood, brick, stone or steel.
export const structure = (w, h, draw, { men = 0, ruin } = {}) => ({
    kind: 'building', foundation: [w, h], states: ['damaged', ...(men ? ['occupied'] : []), ...(ruin ? ['ruin'] : [])],
    build(m) {
        if (m.state === 'ruin') {
            const whole = new Model(m.name);
            draw(gathering(whole));
            Object.assign(m, { parts: whole.parts, anims: whole.anims, now: 0 });
            rubble(m, w, h, ruin);
            return;
        }
        draw(gathering(m));
        if (men) garrison(m, men);
        m.now = 0;
        for (const [x, y, z] of m.holes) place(m, 'fire', x, y, z);
    },
});
// Small thing, drawn around its middle: `prop` is a structure of the rules and begins at the corner of its w x h cells, `thing` is terrain or an overlay and stands around the origin.
export const prop = (draw, { w = 1, h = 1 } = {}) => ({ kind: 'building', foundation: [w, h], states: ['damaged'], build: (m) => draw(gathering(m).move(w * 20, h * 20, 0)) });
export const thing = (draw, kind = 'prop') => ({ kind, states: ['damaged'], build: (m) => draw(gathering(m)) });
// The models of a set whose names fit: a pack holds one picture of at most 4096 x 4096 texels.
export const named = (all, names) => Object.fromEntries(Object.entries(all).filter(([id]) => names.test(id)));
export { K, M, S, TAU, circle, facing, hash };
