// Steel: columns, girders, trusses, bracing, platforms with grating, stairs, ladders with cage, frame halls.
import { M, MAT, SIDES, barred, SIZE, TAU, add, bar, cross, edgeOf, length, mesh, bookOf, norm, on, onWall, onceOf, post, ring, scale, sheet, sheetOf, sideOf, spanOf, stand, sub, tube } from './base.mjs';
import { bolts } from './small.mjs';
import { railing, wall } from './walls.mjs';

// I-section between two points: w = width of the flanges, h = height, standing on edge (or turned by `turn`). A plain bar on weak devices.
export function girder(m, a, b, { w = 1.6, h = 2.4, mat = MAT.steel, thick = 0.24, turn = 0 } = {}) {
    return m.along(a, b, (l) => {
        if (turn) m.rotZ(turn);
        m.core(() => m.box(-w / 2, -h / 2, 0, w / 2, h / 2, l, mat));
        m.detail(() => { m.box(-w / 2, h / 2 - thick, 0, w / 2, h / 2, l, mat); m.box(-w / 2, -h / 2, 0, w / 2, -h / 2 + thick, l, mat); m.box(-thick / 2, -h / 2 + thick, 0, thick / 2, h / 2 - thick, l, mat, { skip: '+y -y' }); });
    });
}
// Column from z0 to z1 with foot plate, bolts and head. kind = 'i', 'pipe' or 'box'; foot = height of a concrete block under it.
export function column(m, x, y, z0, z1, { size = 2.4, kind = 'i', mat = MAT.steel, foot = 0, head = true, axis = 'x' } = {}) {
    const s = size / 2;
    if (foot) m.box(x - s * 1.8, y - s * 1.8, z0, x + s * 1.8, y + s * 1.8, z0 + foot, MAT.foot, { bevel: 0.2 });
    const z = z0 + foot;
    if (kind === 'pipe') post(m, x, y, z, z1, s * 0.8, mat);
    else if (kind === 'box') m.box(x - s, y - s, z, x + s, y + s, z1, mat);
    else girder(m, [x, y, z], [x, y, z1], { w: size, h: size, mat, thick: 0.26, turn: axis === 'x' ? 0 : TAU / 4 });
    m.detail(() => { m.box(x - s * 1.45, y - s * 1.45, z, x + s * 1.45, y + s * 1.45, z + 0.24, mat); if (head) m.box(x - s * 1.25, y - s * 1.25, z1 - 0.24, x + s * 1.25, y + s * 1.25, z1 + 0.08, mat); });
    m.fine(() => { for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.cyl(x + i * s * 1.18, y + j * s * 1.18, z + 0.24, z + 0.62, 0.18, 0.18, MAT.zinc, { n: 5, bottom: null }); if (kind === 'i') for (const j of [1, -1]) m.extrude('x', [[y + j * s, z + 0.24], [y + j * s * 1.4, z + 0.24], [y + j * s, z + 1.6]], x - 0.1, x + 0.1, mat); });
    return m;
}
// Lattice girder between two points at the level of its upper chord, h high, with n fields, gusset plates and round or square bars.
export function truss(m, a, b, { h = 5, n = Math.max(2, Math.round(length(sub(b, a)) / (h * 1.1))), mat = MAT.steel, bow = 0, chord = 0.8 } = {}) {
    const way = sub(b, a), at = (t, low) => { const p = add(a, scale(way, t)); return [p[0], p[1], p[2] + (low ? -h : bow * 4 * t * (1 - t))]; };
    m.core(() => { for (let i = 0; i < n; i++) { m.beam(at(i / n), at((i + 1) / n), chord, chord, mat); } m.beam(at(0, 1), at(1, 1), chord, chord, mat); });
    return m.detail(() => {
        for (let i = 0; i < n; i++) {
            if (bow) m.beam(at(i / n), at((i + 1) / n), chord, chord, mat);
            const p = i & 1 ? [at(i / n), at((i + 1) / n, 1)] : [at(i / n, 1), at((i + 1) / n)];
            m.beam(...p, chord * 0.55, chord * 0.55, mat); m.beam(at((i + 1) / n, 1), at((i + 1) / n), chord * 0.5, chord * 0.5, mat);
        }
        if (!bow) m.beam(at(0), at(1), chord, chord, mat);
        m.beam(at(0, 1), at(1, 1), chord, chord, mat); m.beam(at(0, 1), at(0), chord * 0.8, chord * 0.8, mat);
        m.fine(() => { const u = norm([way[0], way[1], 0]), v = [-u[1], u[0], 0]; for (let i = 0; i <= n; i++) for (const low of [0, 1]) { const p = at(i / n, low), q = [[-1.1, low ? 0 : -1.4], [1.1, low ? 0 : -1.4], [0.8, low ? 1.4 : 0], [-0.8, low ? 1.4 : 0]]; for (const s of [1, -1]) m.poly(q.map(([c, d]) => [p[0] + u[0] * c + v[0] * s * chord * 0.6, p[1] + u[1] * c + v[1] * s * chord * 0.6, p[2] + d]), scale(v, s), mat); } });
    });
}
// Upright lattice mast on four legs from (x, y, z0) to z1, s0 and s1 = its width at the foot and at the top, bays = fields one above the other. Below the
// fine level the bars between the legs are painted on sheets with holes.
const zigzag = (mat) => onceOf(mat, 'lattice', () => M.make((o, s, t, w, h, ...at) => { const q = M.mod(s, h * 2), z = q < h ? q : 2 * h - q; if (Math.abs(t - z) < o.px * 0.8 || M.mod(s, h) < o.px) mat.shade(o, s, t, w, h, ...at); else o.index = 0; }, { cut: true, edge: 0, casts: false, kind: mat.kind, surface: 'none' }));
export function lattice(m, x, y, z0, z1, s0, s1, { mat = MAT.steel, r = 0.34, bays = Math.max(2, Math.round((z1 - z0) / ((s0 + s1) * 0.55))) } = {}) {
    const c = (i, t) => { const s = (s0 + (s1 - s0) * t) / 2; return [x + (i === 0 || i === 3 ? -s : s), y + (i < 2 ? -s : s), z0 + (z1 - z0) * t]; }, thin = (a, b, k) => m.rod(a, b, k, mat, { n: 4, open: true, bottom: null });
    for (let i = 0; i < 4; i++) m.beam(c(i, 0), c(i, 1), r * 2, r * 2, mat);
    m.detail(() => m.level(() => { const h = (s0 + s1) / 2, L = h * bays; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, a = (c(i, 0)[0] + c(j, 0)[0]) / 2 - x, b = (c(i, 0)[1] + c(j, 0)[1]) / 2 - y; m.texels(4, () => m.poly([c(i, 0), c(j, 0), c(j, 1), c(i, 1)], [a, b, 0], zigzag(mat), [[0, 0], [0, h], [L, h], [L, 0]], [L, h])); } }, () => { for (let i = 0; i < 4; i++) for (let b = 0; b < bays; b++) { const j = (i + 1) % 4, up = b & 1; thin(c(up ? j : i, b / bays), c(up ? i : j, (b + 1) / bays), r * 0.55); thin(c(i, (b + 1) / bays), c(j, (b + 1) / bays), r * 0.55); } }));
    return m;
}
// Crossed ties in a field between two columns, with plates at the ends and a turnbuckle: a and b = lower corners, h = height.
export const brace = (m, a, b, h, { mat = MAT.steelDark, r = 0.22 } = {}) => m.detail(() => { const up = (p) => [p[0], p[1], p[2] + h]; bar(m, a, up(b), r, mat); bar(m, b, up(a), r, mat); m.fine(() => { for (const [p, q] of [[a, up(b)], [b, up(a)]]) { const c = add(p, scale(sub(q, p), 0.3)), d = add(p, scale(sub(q, p), 0.38)); m.rod(c, d, r * 2.2, mat, { n: 6 }); } }); });

// Platform of grating on beams. rect, z = its upper side; legs = [[x, y], ...] columns down to `ground`, or 'corners'; consoles = side that hangs on a wall;
// rails = sides with a railing, gaps = [{ side, a, w }] openings in it.
export function platform(m, [x0, y0, x1, y1], z, { legs = 'corners', ground = 0, rails = SIDES, gaps = [], mat = MAT.steel, rail = MAT.steelDark, plate: solid, foot = 1.2, size = 1.6, consoles } = {}) {
    const deck = solid ?? MAT.grating, long = x1 - x0 >= y1 - y0;
    m.core(() => m.box(x0, y0, z - 1.4, x1, y1, z, solid ?? mat));
    m.detail(() => {
        m.texels(4, () => solid ? m.box(x0, y0, z - 0.2, x1, y1, z, solid) : m.poly([[x0 + 0.24, y0 + 0.24, z], [x1 - 0.24, y0 + 0.24, z], [x1 - 0.24, y1 - 0.24, z], [x0 + 0.24, y1 - 0.24, z]], [0, 0, 1], deck));
        for (const y of [y0 + 0.12, y1 - 0.12]) m.box(x0, y - 0.12, z - 1.8, x1, y + 0.12, z, mat);
        for (const x of [x0 + 0.12, x1 - 0.12]) m.box(x - 0.12, y0 + 0.24, z - 1.8, x + 0.12, y1 - 0.24, z, mat);
        const n = Math.max(1, Math.floor((long ? x1 - x0 : y1 - y0) / 7));
        for (let i = 1; i < n; i++) long ? m.box(x0 + ((x1 - x0) * i) / n - 0.1, y0, z - 1.4, x0 + ((x1 - x0) * i) / n + 0.1, y1, z - 0.14, mat) : m.box(x0, y0 + ((y1 - y0) * i) / n - 0.1, z - 1.4, x1, y0 + ((y1 - y0) * i) / n + 0.1, z - 0.14, mat);
    });
    if (consoles) for (const s of [].concat(consoles)) { const side = sideOf(s), [a0, a1] = spanOf(side, [x0, y0, x1, y1]), deep = side[1] === 'x' ? x1 - x0 : y1 - y0; on(m, side, edgeOf({ '+x': '-x', '-x': '+x', '+y': '-y', '-y': '+y' }[side], [x0, y0, x1, y1]), 0, 0, () => m.detail(() => { for (const a of [a0 + 1, (a0 + a1) / 2, a1 - 1].slice(0, a1 - a0 > 20 ? 3 : 2)) { const x = a1 - a0 > 20 ? a : a === a0 + 1 ? a : a1 - 1; m.beam([x, 0.2, z - 7], [x, deep * 0.85, z - 1.6], 0.7, 0.7, mat); m.box(x - 0.6, 0, z - 8.2, x + 0.6, 0.34, z - 1.4, mat); } })); }
    if (legs) for (const [x, y] of legs === 'corners' ? [[x0 + 1.4, y0 + 1.4], [x1 - 1.4, y0 + 1.4], [x0 + 1.4, y1 - 1.4], [x1 - 1.4, y1 - 1.4]] : legs) column(m, x, y, ground, z - 1.4, { size, mat, foot });
    for (const r of rails) {
        const side = sideOf(r), [a0, a1] = spanOf(side, [x0, y0, x1, y1]), at = edgeOf(side, [x0, y0, x1, y1]), cut = gaps.filter((g) => sideOf(g.side) === side).map((g) => [g.a, g.a + g.w]).sort((p, q) => p[0] - q[0]);
        let from = a0 + 0.2;
        for (const [p, q] of [...cut, [a1 - 0.2, 0]]) { if (p - from > 0.8) { const k = at - (side[0] === '+' ? 0.2 : -0.2), pt = (a) => (side[1] === 'x' ? [k, a] : [a, k]); const near = side[1] === 'x', held = (s, corner) => near && corner && rails.some((q) => sideOf(q) === s) && !gaps.some((g) => sideOf(g.side) === s && (side === '+x' ? g.a + g.w > x1 - 0.5 : g.a < x0 + 0.5)); railing(m, [pt(from), pt(p)], z, { mat: rail, skip: [held('-y', from < a0 + 0.3), held('+y', p > a1 - 0.3)] }); } from = q; }
    }
    return m;
}
// Steel stairs from (x, y, z0) up to z1, going to +y of the frame (turn = quarter turns): stringers, gratings, railings on `rails` ('lr'), posts under
// flights higher than 3 m. Returns its length.
export function stairs(m, x, y, z0, z1, { wide = 8, turn = 0, mat = MAT.steel, rail = MAT.steelDark, rails = 'lr', tread = MAT.grating, foot = true, concrete = false } = {}) {
    const high = z1 - z0, n = Math.max(1, Math.round(high / SIZE.rise)), rise = high / n, run = SIZE.run, L = n * run;
    stand(m, x, y, z0, turn, () => {
        const w = wide / 2;
        if (concrete) { const c = concrete === true ? MAT.light : concrete; for (let i = 0; i < n; i++) m.box(-w, i * run, 0, w, L, (i + 1) * rise, c); }
        else {
            for (const s of [-1, 1]) m.extrude('x', [[-0.4, 0], [1.6, 0], [L, high - 1.6], [L, high], [L - 0.6, high], [-0.4, 1.2]], s * w - 0.12, s * w + 0.12, mat);
            m.core(() => m.poly([[-w, 0, rise], [w, 0, rise], [w, L, high], [-w, L, high]], [0, -high, L], mat));
            m.detail(() => { for (let i = 0; i < n; i++) { const z = (i + 1) * rise; m.level(() => m.box(-w + 0.12, i * run - 0.1, z - 0.3, w - 0.12, (i + 1) * run + 0.1, z, tread === MAT.grating ? mat : tread, { skip: '-x +x -z' }), () => { m.texels(4, () => m.poly([[-w + 0.12, i * run, z], [w - 0.12, i * run, z], [w - 0.12, (i + 1) * run, z], [-w + 0.12, (i + 1) * run, z]], [0, 0, 1], tread)); m.box(-w + 0.12, i * run - 0.12, z - 0.36, w - 0.12, i * run, z, mat, { skip: '-x +x' }); m.box(-w + 0.12, (i + 1) * run, z - 0.3, w - 0.12, (i + 1) * run + 0.1, z, mat, { skip: '-x +x' }); }); } });
            if (high > 24) { const y = L * 0.55, z = high * 0.55; for (const s of [-1, 1]) column(m, s * w, y, 0, z - 0.55, { size: 1.1, mat, kind: 'box', foot: 1 }); }
            if (foot) m.box(-w - 0.8, -0.8, 0, w + 0.8, 1.6, 0.3, MAT.foot);
        }
        for (const k of rails) { const s = k === 'l' ? -w + 0.1 : w - 0.1; railing(m, [[s, 0.3, rise * 0.3], [s, L, high]], 0, { mat: rail, foot: false }); }
    });
    return L;
}
// The same stairs leading up to a wall, a platform or an edge that faces `side` and lies at `at`: they end there at the height z1, a = their middle along it.
// Returns how far their foot stands away.
export function stairsUp(m, side, at, a, z0, z1, opt = {}) {
    const s = sideOf(side), L = Math.max(1, Math.round((z1 - z0) / SIZE.rise)) * SIZE.run + 0.14, [x, y, turn] = { '+y': [a, at + L, 2], '-y': [a, at - L, 0], '+x': [at + L, a, 1], '-x': [at - L, a, 3] }[s];
    stairs(m, x, y, z0, z1, { ...opt, turn });
    return L;
}
// Ladder in the frame of a wall at x, from z0 up to z1, `off` in front of the wall; sticks out 1.1 m above the upper edge, with a cage from 2.5 m on.
export function ladder(m, side, at, a, z0, z1, { off = 1.8, mat = MAT.galvanised, cage = z1 - z0 > 26, over = SIZE.rail + 0.4, wide = 3.6 } = {}) {
    return on(m, side, at, a, 0, () => {
        const w = wide / 2, top = z1 + over;
        m.core(() => m.box(-w, off - 0.2, z0, w, off + 0.2, z1, mat));
        m.detail(() => {
            for (const s of [-w, w]) { m.box(s - 0.12, off - 0.3, z0, s + 0.12, off + 0.3, top, mat); if (over) { bar(m, [s, off, top], [s, -1.4, top], 0.16, mat); } for (let z = z0 + 4; z < z1; z += 16) m.box(s - 0.1, 0, z - 0.2, s + 0.1, off, z + 0.2, mat); }
            // Below the fine level rungs and cage are painted on sheets with holes.
            m.level(() => m.texels(4, () => m.poly([[-w, off, z0 + SIZE.rung], [w, off, z0 + SIZE.rung], [w, off, z1 + 0.2], [-w, off, z1 + 0.2]], [0, 1, 0], barred())), () => { for (let z = z0 + SIZE.rung; z < z1 + 0.4; z += SIZE.rung) m.rod([-w, off, z], [w, off, z], 0.12, mat, { n: 3, open: true, bottom: null }); });
            if (cage) {
                const R = 2.8, arc = (z, k) => Array.from({ length: k + 1 }, (_, i) => { const q = (i / k) * Math.PI; return [-Math.cos(q) * R * 0.86, off + Math.sin(q) * R * 1.55, z]; }), hoop = (z, k) => [[-w, off, z], ...arc(z, k), [w, off, z]], from = z0 + 20;
                m.level(() => m.texels(4, () => m.skin([hoop(from, 4), hoop(top, 4)], barred('steel:5.4', 7.2, 2.6), { closed: false })), () => {
                    for (let z = from; z <= top + 0.1; z += 7.2) m.skin([hoop(z, 8), hoop(Math.min(z + 0.4, top + 0.1), 8)], mat, { closed: false });
                    for (let i = 1; i < 8; i++) { const p = arc(0, 8)[i]; m.rod([p[0], p[1], from], [p[0], p[1], top], 0.13, mat, { n: 4, open: true, bottom: null }); }
                });
            }
        });
        m.fine(() => { for (const s of [-w, w]) for (let z = z0 + 4; z < z1; z += 16) m.box(s - 0.5, 0, z - 0.7, s + 0.5, 0.16, z + 0.7, mat); });
    });
}
// Hall of steel frames: columns and rafters every `bay`, purlins, crossed ties, walls of sheet on a concrete base with the openings of `holes` per side
// (as in wall()), gable roof of sheet. rect = outer faces, z = floor, h = height of the eaves, rise = height of the ridge above them, axis = ridge.
export function hall(m, rect, z, h, { floor: ground = MAT.slab, foot = MAT.foot, axis = 'x', rise = 10, bay = 20, skin = sheet('steel:5'), roof = sheet('steel:4.2'), base = 4.8, holes = {}, open = [], mat = MAT.steel, inside = true } = {}) {
    const [x0, y0, x1, y1] = rect, [a0, a1, b0, b1] = axis === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1], n = Math.max(1, Math.round((a1 - a0) / bay)), mid = (b0 + b1) / 2, at = (a, b, q) => (axis === 'x' ? [a, b, q] : [b, a, q]), top = z + h, t = 1.2;
    const isOpen = (s) => open.map(sideOf).includes(s);
    bookOf(m).halls.push([...rect, z]);
    if (foot) ring(m, rect, -2.4, z + 2.4, 0.4, 0.4, foot, { drop: 0.3, inside: false });
    if (ground) m.texels(1.5, () => m.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], ground));
    for (const side of SIDES) {
        if (isOpen(side)) continue;
        const [p, q] = spanOf(side, rect), cut = (holes[side] ?? holes[{ '+x': 'E', '-x': 'W', '+y': 'S', '-y': 'N' }[side]] ?? []).map((o) => ({ ...o, flush: Boolean(ground) && o.z < z + 0.05 })), face = edgeOf(side, rect);
        if (base) wall(m, side, face, p, q, z, z + base, { mat: MAT.slab, holes: cut.filter((o) => o.z < z + base - 0.01), t: 2, lining: MAT.slab });
        wall(m, side, face, p, q, z + base, top, { mat: skin, holes: cut.filter((o) => o.z + o.h > z + base + 0.01), t, lining: skin });
        if ((side[1] === 'x') === (axis === 'x')) on(m, side, face, 0, 0, () => { m.poly([[b0, 0, top], [b1, 0, top], [mid, 0, top + rise]], [0, 1, 0], skin); });
    }
    const inner = inside ? (fn) => m.detail(fn) : (fn) => m.fine(fn);
    inner(() => {
        for (let i = 0; i <= n; i++) {
            const a = a0 + 1.8 + ((a1 - a0 - 3.6) * i) / n;
            for (const [b, s] of [[b0 + 2.6, 1], [b1 - 2.6, -1]]) { column(m, ...at(a, b, 0).slice(0, 2), z, top, { size: 2, mat, axis: axis === 'x' ? 'x' : 'y' }); girder(m, at(a, b, top - 0.6), at(a, mid, top + rise - 1.8), { w: 1.4, h: 2, mat }); m.beam(at(a, b, top - 4), at(a, b + s * 4, top - 0.2), 0.7, 0.7, mat); }
            if (i < n) { const c = a0 + 1.8 + ((a1 - a0 - 3.6) * (i + 1)) / n; for (const k of [0.15, 0.5, 0.85]) for (const s of [1, -1]) { const b = s > 0 ? b0 + 2 + (mid - b0 - 2) * k : b1 - 2 - (b1 - 2 - mid) * k; m.beam(at(a, b, top + rise * k - 0.4), at(c, b, top + rise * k - 0.4), 0.5, 0.8, mat); } if (i === 0 || i === n - 1) for (const b of [b0 + 2.6, b1 - 2.6]) if (!isOpen(axis === 'x' ? (b < mid ? '-y' : '+y') : b < mid ? '-x' : '+x')) brace(m, at(a, b + (b < mid ? -0.9 : 0.9), z + 1), at(c, b + (b < mid ? -0.9 : 0.9), z + 1), h - 3); }
        }
    });
    const k = rise / (mid - b0), o = 1.6;
    for (const s of [1, -1]) { const e = s > 0 ? b1 + o : b0 - o, E = at(a0 - 1, e, top - o * k + 0.4), F = at(a1 + 1, e, top - o * k + 0.4), G = at(a1 + 1, mid, top + rise + 0.4), H = at(a0 - 1, mid, top + rise + 0.4), n0 = axis === 'x' ? [0, s * k, 1] : [s * k, 0, 1]; m.poly([E, F, G, H], n0, roof); const d = (p) => [p[0], p[1], p[2] - 0.7]; m.poly([E, F, d(F), d(E)], axis === 'x' ? [0, s, 0] : [s, 0, 0], mat); for (const [P, Q, v] of [[E, H, -1], [F, G, 1]]) m.poly([P, Q, d(Q), d(P)], at(v, 0, 0), mat); m.poly([d(E), d(F), d(G), d(H)], scale(n0, -1), roof); for (let a = a0 + 6; a < a1; a += 12) m.point('eave', ...at(a, e, top - o * k)); }
    return m.detail(() => m.beam(at(a0 - 1.1, mid, top + rise + 0.5), at(a1 + 1.1, mid, top + rise + 0.5), 2, 0.5, MAT.zinc));
}
