// Roofs: flat ones with parapet, upstand, drains, hatch and skylights; pitched ones with courses of tiles, battens and rafters below them, ridge caps,
// verges, gutters, downpipes, dormers and chimneys; sheets, vaults and saw teeth for industry.
import { above, FROST, LIT, M, MAT, PANE, SIDES, SIZE, TAU, bar, bookOf, breachIn, clamp, concrete, cross, dice, edgeOf, felt, frame, hash, inner, isTorn, lamp, lerp, louvre, norm, on, onWall, once, patch, plate, post, ragWithin, ring, scale, sheet, sheetOf, sideOf, spanOf, stand, sub, tile, toned, tornEdge, tube, wood } from './base.mjs';
import { foliage } from '../leaves.mjs';
import { turnBy } from '../math.mjs';
import { floor, wall, windowIn } from './walls.mjs';
import { bolts } from './small.mjs';

// ---------------------------------------------------------------- flat roofs
// Wall around a flat roof with its coping. rect = outer faces, z = roof, h = its height, gaps = sides without it.
export function parapet(m, rect, z, { h = SIZE.parapet, t = 2, mat = MAT.white, lining = mat, coping = MAT.light, gaps = [], out = 0.4 } = {}) {
    const sides = SIDES.filter((s) => !gaps.map(sideOf).includes(s));
    for (const side of sides) {
        const [a0, a1] = spanOf(side, rect);
        on(m, side, edgeOf(side, rect), 0, 0, () => {
            const P = (s, v) => [s, 0, v], Q = (s, v) => [s, -t, v], torn = breachIn(m, [a0, z, a1, z + h], P);
            sheetOf(m, [a0, z, a1, z + h], torn, P, [0, 1, 0], mat);
            m.texels(2, () => sheetOf(m, [a0 + t, z, a1 - t, z + h], torn, Q, [0, -1, 0], lining));
            torn.forEach((r) => m.detail(() => tornEdge(m, r, (s, v, k) => [s, -k * t, v], MAT.brickCore)));
        });
    }
    const [x0, y0, x1, y1] = rect, H = z + h, stones = () => {
        for (const side of sides) {
            const [a0, a1] = spanOf(side, rect), along = side[1] === 'y', from = along ? a0 - out : a0 + t + out, to = along ? a1 + out : a1 - t - out, n = Math.max(1, Math.round((to - from) / 8)), p = (to - from) / n;
            onWall(m, side, rect, 0, H, () => { for (let i = 0; i < n; i++) if (!isTorn(m, from + (i + 0.5) * p, -t / 2, 0, 0.6)) m.box(from + i * p + 0.03, -t - out, 0, from + (i + 1) * p - 0.03, out, 0.62, coping); });
        }
    };
    if (m.damaged) stones();
    else m.level(() => ring(m, rect, H, 0.62, out, t + out, coping, { gaps }), stones);
    return m;
}
// Flat roof over the rectangle of the walls; z = top of the last storey.
//   parapet = height (0 = only a raised edge), cover = felt or gravel, mat, lining, coping = materials of the parapet, gaps = sides against another wing
//   drains = [['S', 12], ...]: hopper and downpipe at that place of a side, down to `ground`; hatch = [x, y]; lightning = true: wire on the coping
export function flatRoof(m, rect, z, { parapet: h = SIZE.parapet, t = 2, cover = MAT.felt, mat = MAT.white, lining = mat, coping = MAT.light, gaps = [], drains = [], ground, hatch, lightning = true, holes = [] } = {}) {
    const [x0, y0, x1, y1] = rect, sides = SIDES.filter((s) => !gaps.map(sideOf).includes(s)), I = [x0 + (sides.includes('-x') ? t : 0), y0 + (sides.includes('-y') ? t : 0), x1 - (sides.includes('+x') ? t : 0), y1 - (sides.includes('+y') ? t : 0)];
    // The slab is there already when storeys() has drawn the rooms below.
    const slab = !bookOf(m).attics.some(([a, b, c, d, q]) => Math.abs(q - z) < 0.3 && a <= x0 + 3 && b <= y0 + 3 && c >= x1 - 3 && d >= y1 - 3);
    m.texels(1.5, () => floor(m, I, z, { mat: cover, holes, ...(slab ? {} : { t: 0.1, under: null, rebar: 0 }) }));
    if (h) parapet(m, rect, z, { h, t, mat, lining, coping, gaps });
    else ring(m, rect, z - 0.9, 1.9, 0.5, 1.4, coping, { gaps });
    // The felt is turned up at the walls, over a wedge.
    m.detail(() => { for (const side of sides) { const [a0, a1] = spanOf(side, I); on(m, side, edgeOf(side, I), 0, z, () => { if (!isTorn(m, (a0 + a1) / 2, 0, 0, 2)) { m.poly([[a0, -1, 0], [a1, -1, 0], [a1, -0.12, 0.9], [a0, -0.12, 0.9]], [0, -0.7, 0.7], cover); m.poly([[a0, -0.12, 0.9], [a1, -0.12, 0.9], [a1, -0.12, 2.4], [a0, -0.12, 2.4]], [0, -1, 0], cover); m.poly([[a0, -0.12, 2.4], [a1, -0.12, 2.4], [a1, 0, 2.5], [a0, 0, 2.5]], [0, -0.3, 1], MAT.zinc); } }); } });
    for (const [side, a, more] of drains) drain(m, side, rect, a, z, { t, ground, ...more });
    if (hatch) roofHatch(m, ...hatch, z);
    if (lightning && h) lightningWire(m, rect, z + h + 0.62, sides);
    return m;
}
// Outlet through the parapet with hopper and downpipe, and the grate on the roof.
export function drain(m, side, rect, a, z, { t = 2, ground, mat = MAT.zinc } = {}) {
    return onWall(m, side, rect, a, z, () => {
        m.detail(() => { m.box(-0.9, -t - 0.3, 0.1, 0.9, 0.5, 1.5, mat, { back: MAT.void }); m.loft([[[-0.5, 0.05, -2.6], [0.5, 0.05, -2.6], [0.5, 1, -2.6], [-0.5, 1, -2.6]], [[-1.3, 0.05, -1], [1.3, 0.05, -1], [1.3, 1.9, -1], [-1.3, 1.9, -1]], [[-1.3, 0.05, 0.3], [1.3, 0.05, 0.3], [1.3, 1.9, 0.3], [-1.3, 1.9, 0.3]]], mat, { crease: 1, end: MAT.void }); });
        m.fine(() => m.box(-1.2, -t - 1.6, 0, 1.2, -t - 0.1, 0.3, MAT.steelDark, { top: louvre('gun:3.4', 0.5) }));
        pipeDown(m, 0, -2.6, ground === undefined ? -above(m, [0, 2, 0]) : ground - z, { mat, from: 0.55 });
    });
}
// Rain pipe in the frame of a wall, at x, from height z1 down to z0; from = distance of its upper end from the wall (gutters reach out).
//   jog = [z, d]: below z the wall stands back by d (jetty), block = false: no stone below its end (it runs into a butt)
export function pipeDown(m, x, z1, z0, { from = 0.55, mat = MAT.zinc, r = SIZE.downpipe / 2, hang = false, jog, block = true } = {}) {
    const y = r + 0.25, bend = Math.max(0, from - y), low = m.damaged && hang ? z0 + (z1 - z0) * 0.45 : z0 + 1.3, back = (z) => (jog && z < jog[0] ? jog[1] : 0), Y = y - back(z0);
    m.detail(() => {
        tube(m, [...(bend > 0.2 ? [[x, from, z1], [x, from, z1 - 0.7], [x, y, z1 - 1 - bend * 0.8]] : [[x, y, z1]]), ...(jog && jog[0] - jog[1] > low ? [[x, y, jog[0]], [x, Y, jog[0] - jog[1]]] : []), [x, y - back(low), low], ...(low > z0 + 2 ? [] : [[x, Y + 1, z0 + 0.6]])], r, mat);
        if (low > z0 + 2) tube(m, [[x, y - back(low) + 0.2, low - 1], [x + 1.8, Y + 1.4, z0 + 0.5]], r, mat);
        for (let z = z1 - 3 - bend; z > z0 + 3; z -= SIZE.clip) if (z > low && !(jog && Math.abs(z - jog[0] + jog[1] / 2) < jog[1])) m.box(x - r - 0.16, -0.1 - back(z), z - 0.2, x + r + 0.16, y - back(z) + r + 0.12, z + 0.2, mat);
        m.fine(() => { if (block) m.box(x - 1.2, -0.1 - back(z0), z0, x + 1.2, 3 - back(z0), z0 + 0.35, MAT.foot); m.cyl(x, Y, z0 + 4.4, z0 + 7, r + 0.1, r + 0.1, MAT.iron, { n: 8 }); });
    });
    return m.point('spout', x, Y + 1.2, z0 + 0.6);
}
export function roofHatch(m, x, y, z, { size = 6.4, turn = 0, open = false } = {}) {
    return stand(m, x, y, z, turn, () => m.detail(() => {
        const s = size / 2; m.box(-s, -s, 0, s, s, 2.6, MAT.zinc); m.box(-s - 0.3, -s - 0.3, 2.6, s + 0.3, s + 0.3, 3.2, plate('steel:5'), { bevel: 0.2 });
        m.box(-0.8, s + 0.3, 2.2, 0.8, s + 0.6, 2.9, MAT.steelDark);
        for (const q of [-1.8, 1.8]) { bar(m, [q, -s - 1, 0], [q, -s - 1, 8], 0.18, MAT.steelDark); bar(m, [q, -s - 1, 8], [q, -s + 0.6, 8], 0.18, MAT.steelDark); bar(m, [q, -s + 0.6, 8], [q, -s + 0.6, 3.2], 0.18, MAT.steelDark); }
        m.fine(() => { for (const q of [-2, 1.4]) m.box(q, -s - 0.6, 2.3, q + 0.6, -s, 3.4, MAT.steelDark); m.box(-0.6, s - 0.8, 3.2, 0.6, s - 0.4, 3.6, MAT.steelDark); });
    }));
}
// Lightning conductor on the coping, with rods at the corners.
export function lightningWire(m, [x0, y0, x1, y1], z, sides = SIDES) {
    return m.fine(() => {
        const q = 1, C = [[x0 + q, y0 + q], [x1 - q, y0 + q], [x1 - q, y1 - q], [x0 + q, y1 - q]], names = ['-y', '+x', '+y', '-x'];
        C.forEach((a, i) => {
            const b = C[(i + 1) % 4]; if (!sides.includes(names[i]) || m.damaged) return;
            m.rod([...a, z + 0.45], [...b, z + 0.45], 0.06, MAT.galvanised, { n: 3 }); const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14));
            for (let k = 0; k < n; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; m.box(p[0] - 0.25, p[1] - 0.25, z, p[0] + 0.25, p[1] + 0.25, z + 0.4, MAT.steelDark); }
            m.rod([...a, z], [...a, z + 7], 0.08, MAT.galvanised, { n: 4, r1: 0.03 });
        });
    });
}
// kind = ridge (glass prism), dome, flat; w x d on a kerb.
export function skylight(m, x, y, z, w = 12, d = 8, { kind = 'ridge', lit = false, turn = 0 } = {}) {
    const g = lit ? LIT : once('skyglass', () => M.glass('glass:3.6', { px: 4, py: 5, frame: 'steel:5' }));
    return stand(m, x, y, z, turn, () => {
        m.box(-w / 2, -d / 2, 0, w / 2, d / 2, 1.8, MAT.zinc);
        if (kind === 'ridge') m.extrude('x', [[-d / 2 + 0.3, 1.8], [d / 2 - 0.3, 1.8], [0, 1.8 + d * 0.36]], -w / 2 + 0.3, w / 2 - 0.3, g, { end: MAT.zinc });
        else if (kind === 'dome') m.level(() => m.box(-w / 2 + 0.4, -d / 2 + 0.4, 1.8, w / 2 - 0.4, d / 2 - 0.4, 3.4, FROST, { bevel: 1.2 }), () => m.rounded(-w / 2 + 0.4, -d / 2 + 0.4, 1.8, w / 2 - 0.4, d / 2 - 0.4, 3.6, 2, FROST, { edge: 1.6, steps: 3 }));
        else m.extrude('x', [[-d / 2 + 0.2, 1.8], [d / 2 - 0.2, 1.8], [-d / 2 + 0.2, 3.4]], -w / 2 + 0.2, w / 2 - 0.2, g, { end: MAT.zinc });
        m.detail(() => { if (kind === 'ridge') m.box(-w / 2 + 0.1, -0.3, 1.8 + d * 0.36 - 0.25, w / 2 - 0.1, 0.3, 2.1 + d * 0.36, MAT.zinc); });
    });
}

// ---------------------------------------------------------------- pitched roofs
// One slope: eave from A to B, its upper edge from D to C (above A and B; the same point for a triangle). Tiles in courses at the fine level, battens
// and rafters show where a breach is.
export function slope(m, [A, B, C, D], { mat = MAT.tiles, course = SIZE.tile, step = 0.34, thick = 1.2, rafters = 6.4, flat = false } = {}) {
    const u = norm(sub(B, A)), L = Math.hypot(...sub(B, A)), n0 = norm(cross(u, sub(D, A))), n = n0[2] < 0 ? scale(n0, -1) : n0, v = norm(cross(n, u)), up = v[2] < 0 ? scale(v, -1) : v;
    const st = (p) => { const d = sub(p, A); return [d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * up[0] + d[1] * up[1] + d[2] * up[2]]; }, [sd, H] = st(D), [sc] = st(C), P = (s, t, k = 0) => [0, 1, 2].map((i) => A[i] + u[i] * s + up[i] * t + n[i] * k), box = Math.abs(sd) < 1e-6 && Math.abs(sc - L) < 1e-6;
    const outline = [[0, 0], [L, 0], [sc, H], [sd, H]].filter((p, i) => i < 3 || Math.abs(sc - sd) > 1e-6), rect = [Math.min(0, sd), 0, Math.max(L, sc), H], torn = breachIn(m, rect, (s, t) => P(s, t));
    const whole = () => (box || torn.length ? sheetOf(m, rect, torn, (s, t) => P(s, t), n, mat, box ? undefined : outline) : m.poly(outline.map(([s, t]) => P(s, t)), n, mat));
    const rows = () => {
        const k = Math.max(1, Math.round(H / course)), q = H / k, at = (t) => [(sd * t) / H, L + ((sc - L) * t) / H];
        for (let i = 0; i < k; i++) { const [a, b] = at(i * q), [c, d] = at((i + 1) * q), low = step, high = step * 0.12; if (d - c > 0.01 || b - a > 0.01) { m.poly([P(a, i * q, low), P(b, i * q, low), ...(d - c > 0.01 ? [P(d, (i + 1) * q, high), P(c, (i + 1) * q, high)] : [P(c, (i + 1) * q, high)])], n, mat); m.poly([P(a, i * q, 0), P(b, i * q, 0), P(b, i * q, low), P(a, i * q, low)], scale(up, -1), mat); } }
    };
    if (flat || m.damaged) whole(); else m.level(whole, rows);
    if (!flat && mat.surface === MAT.tiles.surface && H > course * 3) m.detail(() => used(m, { P, n, L, H, sd, sc, mat, course: H / Math.max(1, Math.round(H / course)), step }));
    if (torn.length) m.detail(() => {
        // Heights between which the slope reaches at the place s, places between which it reaches at the height t.
        const high = (s) => [s > L ? (H * (s - L)) / (sc - L) : s < 0 ? (H * s) / sd : 0, s < sd ? (H * s) / sd : s > sc ? (H * (L - s)) / (L - sc) : H], wide = (t) => [(sd * t) / H, L + ((sc - L) * t) / H];
        for (let s = rect[0] + rafters / 2; s < rect[2]; s += rafters) { const [a, b] = high(s); if (b - a > 2 && torn.some((r) => s > r.s0 - 1 && s < r.s1 + 1)) m.beam(P(s, a + 0.4, -thick - 0.5), P(s, b - 0.6, -thick - 0.5), 0.8, 1.2, MAT.pine); }
        for (const r of torn) {
            tornEdge(m, box ? r : ragWithin(r, outline), (s, t, k) => P(s, t, -k * 0.5), mat, { share: 0 });
            // Battens, some of them broken off, and tiles that have slid down.
            for (let t = Math.ceil(r.t0 / course) * course; t < r.t1; t += course) { const cut = hash(Math.round(t * 3), r.seed, 9), [a, b] = wide(t), from = Math.max(a + 0.2, r.s0 - 0.6), to = Math.min(b - 0.2, cut > 0.6 ? r.s0 + (r.s1 - r.s0) * cut * 0.6 : r.s1 + 0.6); if (to - from > Math.min(rafters, r.s1 - r.s0)) m.beam(P(from, t, -0.75), P(to, t, -0.75), 0.4, 0.3, MAT.pine); }
        }
    });
    return { P, L, H, n, up };
}
// What the years have left on a tiled slope: single tiles darker or new, one place that was repaired, moss on the lower courses of the sides without sun.
function used(m, { P, n, L, H, sd, sc, mat, course, step }) {
    const [x, y, z] = m.at3(P(0, 0)), d = dice(m, `roof ${[x, y, z].map(Math.round).join()}`), rows = Math.round(H / course), many = Math.round((H * (L + sc - sd)) / 2 / 55), taken = new Set();
    const put = (s, i, w, k, q) => {
        const cells = Array.from({ length: Math.round(w / 1.6) }, (_, c) => `${k} ${i} ${Math.round(s / 1.6) + c}`), t = i * course, [a, b] = [(sd * (t + course)) / H, L + ((sc - L) * (t + course)) / H];
        if (s < a + 0.4 || s + w > b - 0.4 || cells.some((c) => taken.has(c)) || isTorn(m, ...P(s + w / 2, t, 0), 3)) return;
        cells.forEach((c) => taken.add(c));
        m.poly([P(s, t + 0.05, step + k), P(s + w, t + 0.05, step + k), P(s + w, t + course, step * 0.12 + k), P(s, t + course, step * 0.12 + k)], n, q);
    };
    const s = Math.round((d(0.2, 0.7) * L) / 1.6) * 1.6, row = Math.floor(d(0.3, 0.6) * rows);
    for (let i = 0; i < 3; i++) put(s + (i & 1) * 1.6, row + i, d.pick([3.2, 4.8, 6.4]), 0.1, toned(mat, 0.9));
    for (let i = 0; i < many; i++) put(Math.round(d(0, L) / 1.6) * 1.6, Math.floor(d(0.5, rows - 1)), 1.6, 0.1, toned(mat, d.pick([-0.8, -0.8, 0.7, -1.2])));
    const dark = turnBy(m.frame, n);
    if (dark[1] < -0.3) for (let i = 0; i < Math.round(L / 14); i++) put((i + d(0, 0.35)) * 14, Math.floor(d(0, 2.4)), d(5, 9), 0.2, foliage('field:3.4', { size: 0.5, cover: 0.42, open: true }));
}
// Half-round caps along the ridge from a to b.
export function ridge(m, a, b, { mat = MAT.tiles, r = 0.95, cap = 3 } = {}) {
    if (m.damaged) {
        // What is left between the breaches, in one piece each.
        m.along(a, b, (l) => { const n = Math.max(1, Math.round(l / cap)), p = l / n; for (let i = 0, from = 0; i <= n; i++) if (i === n || isTorn(m, 0, 0, (i + 0.5) * p, 0.5)) { if (i > from) halfCap(m, from * p, i * p, r, r, 3, mat); from = i + 1; } });
        return m;
    }
    return m.level(() => m.along(a, b, (l) => halfCap(m, 0, l, r, r, 3, mat)), () => m.along(a, b, (l) => { const n = Math.max(1, Math.round(l / cap)), rows = Array.from({ length: n }, (_, i) => [capRow((i * l) / n, r, 5), capRow(((i + 1) * l) / n, r * 1.18, 5)]).flat(); m.skin(rows, mat, { closed: false, crease: 50 }); m.poly([...rows.at(-1)], [0, 0, 1], mat); m.poly([...rows[0]], [0, 0, -1], mat); }));
}
// In a frame along the ridge z is its direction; the frame of along() has y upwards.
const capRow = (z, r, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (-0.12 + (1.24 * i) / n) * Math.PI; return [r * Math.cos(a), r * Math.sin(a) * 0.9 - 0.15, z]; });
function halfCap(m, z0, z1, r0, r1, n, mat) {
    const row = (z, r) => capRow(z, r, n);
    m.skin([row(z0, r0), row(z1, r1)], mat, { closed: false, crease: 60 });
    m.poly([...row(z1, r1)], [0, 0, 1], mat); m.poly([...row(z0, r0)], [0, 0, -1], mat);
}
// Gutter in the frame of a wall: from x0 to x1, its upper edge at height z, hanging `y` in front of the wall. Sets `eave` and the pipe(s).
//   pipes = places of the downpipes, a number or [x, options of pipeDown], ground = height of the ground in this frame
export function gutter(m, x0, x1, y, z, { mat = MAT.zinc, pipes = [], ground, hang = false, jog } = {}) {
    const g = SIZE.gutter;
    m.detail(() => m.level(
        () => m.box(x0, y, z - g, x1, y + g, z, mat, { top: MAT.steelDark }),
        () => { m.extrude('x', [[y, z], [y, z - g * 0.62], [y + g * 0.24, z - g], [y + g * 0.8, z - g], [y + g * 1.05, z - g * 0.62], [y + g * 1.05, z], [y + g * 0.94, z], [y + g * 0.92, z - g * 0.6], [y + g * 0.74, z - g * 0.86], [y + g * 0.3, z - g * 0.86], [y + g * 0.13, z - g * 0.6], [y + g * 0.1, z]], x0, x1, mat); for (let x = x0 + 2; x < x1; x += 6.4) m.box(x - 0.12, y - 0.1, z - g - 0.08, x + 0.12, y + g * 1.12, z - g + 0.05, MAT.steelDark); m.box(x0, y + 0.1, z - g * 0.8, x0 + 0.1, y + g, z, mat); m.box(x1 - 0.1, y + 0.1, z - g * 0.8, x1, y + g, z, mat); },
    ));
    for (let x = x0 + 6; x < x1 - 2; x += 12) m.point('eave', x, y + g, z - g);
    for (const [x, more = {}] of pipes.map((p) => [p].flat())) pipeDown(m, x, z - g + 0.1, more.ground ?? ground ?? -above(m, [x, 2, 0]), { from: y + g / 2, mat, hang, jog, ...more });
    return m;
}
// Triangle of a gable wall in the frame of its wall, from a0 to a1, z up to z + h, with a window [w, h, sill] in its middle.
export function gableWall(m, a0, a1, z, h, { mat = MAT.white, window: win, t = SIZE.wall, windowStyle = {} } = {}) {
    const mid = (a0 + a1) / 2, half = (a1 - a0) / 2, hw = (q) => half * (1 - (q - z) / h), pieces = [], P = (list) => pieces.push(list);
    const hurt = m.damaged && [0.2, 0.5, 0.8].some((q) => [-0.5, 0, 0.5].some((s) => isTorn(m, mid + s * hw(z + h * q), 0, z + h * q, 1.5)));
    if (hurt) { const n = Math.ceil(h / 1.7), p = h / n; for (let i = 0; i < n; i++) { const w = hw(z + (i + 0.5) * p); for (let s = -w; s < w - 0.1; s += 3.4) if (!isTorn(m, mid + s + 1.7, 0, z + (i + 0.5) * p)) m.box(mid + s, -t, z + i * p, mid + Math.min(w, s + 3.4), 0, z + (i + 1) * p, mat); } return m; }
    if (!win) return m.poly([[a0, 0, z], [a1, 0, z], [mid, 0, z + h]], [0, 1, 0], mat);
    const [w, wh, sill] = win, z0 = z + sill, z1 = z0 + wh, l = mid - w / 2, r = mid + w / 2;
    m.core(() => m.poly([[a0, 0, z], [a1, 0, z], [mid, 0, z + h]], [0, 1, 0], mat));
    P([[a0, z], [a1, z], [mid + hw(z0), z0], [mid - hw(z0), z0]]); P([[mid - hw(z0), z0], [l, z0], [l, z1], [mid - hw(z1), z1]]); P([[r, z0], [mid + hw(z0), z0], [mid + hw(z1), z1], [r, z1]]); P([[mid - hw(z1), z1], [mid + hw(z1), z1], [mid, z + h]]);
    m.detail(() => {
        patch(m, pieces, (s, q) => [s, 0, q], [0, 1, 0], mat, [a0, z, a1 - a0, h]);
        for (const [A, B, k] of [[[l, z0], [r, z0], [0, 0, 1]], [[l, z1], [r, z1], [0, 0, -1]], [[l, z0], [l, z1], [1, 0, 0]], [[r, z0], [r, z1], [-1, 0, 0]]]) m.poly([[A[0], 0, A[1]], [B[0], 0, B[1]], [B[0], -t, B[1]], [A[0], -t, A[1]]], k, mat);
    });
    m.push().move(l, 0, z0); windowIn(m, w, wh, { bars: [2, 1], look: 'net', flat: true, ...windowStyle }); m.pop();
    m.fine(() => { m.poly([[a0 + 4, -9, z + 0.1], [a1 - 4, -9, z + 0.1], [a1 - 4, -0.1, z + 0.1], [a0 + 4, -0.1, z + 0.1]], [0, 0, 1], MAT.board); m.poly([[a0 + 4, -9, z], [a1 - 4, -9, z], [mid, -9, z + h * (1 - 4 / half)]], [0, 1, 0], MAT.board); });
    return m;
}
// Gable roof on walls. rect = outer faces, z = top of the walls, axis = direction of the ridge ('x' or 'y'), pitch in degrees or h = height of the ridge.
//   over = eaves (horizontal), end = verge, mat = tiles, wall = material of the gables, trim = verge boards, window = in the gables [w, h, sill],
//   pipes = { S: [x, ...], N: [...] } places of the downpipes per eave side (default: one near an end), ground = height of the ground
// Returns { ridge: height, h, slopes: { S: P(s, t), ... } }.
export function gable(m, rect, z, { axis = 'x', pitch = 42, h: H, over = 2.4, end = 1.6, mat = MAT.tiles, wall: skin = MAT.white, trim = MAT.trim, window: win, windowStyle, pipes = {}, ground, gutters = true, zinc = MAT.zinc, course, step, hang = false, jog, ends = ['a', 'b'] } = {}) {
    const [x0, y0, x1, y1] = rect, [a0, a1, b0, b1] = axis === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1], half = (b1 - b0) / 2, mid = (b0 + b1) / 2, h = H ?? half * Math.tan((pitch * Math.PI) / 180), k = h / half, lift = 1.3 * Math.hypot(1, k), at = (a, b, q) => (axis === 'x' ? [a, b, q] : [b, a, q]), top = z + h + lift, low = z + lift - over * k, out = {};
    const L = a0 - (ends.includes('a') ? end : 0), R = a1 + (ends.includes('b') ? end : 0);
    for (const s of [1, -1]) {
        const e = mid + s * (half + over), side = axis === 'x' ? (s > 0 ? '+y' : '-y') : s > 0 ? '+x' : '-x';
        out[side] = slope(m, [at(L, e, low), at(R, e, low), at(R, mid, top), at(L, mid, top)], { mat, course, step });
        // Boards along the eave and up the verge, the soffit behind them.
        on(m, side, mid + s * half, 0, 0, () => {
            m.detail(() => m.box(L + 0.1, over - 0.3, low - 1.3, R - 0.1, over, low - 0.05, trim)); m.poly([[L, 0, low - 1], [R, 0, low - 1], [R, over, low - 1], [L, over, low - 1]], [0, 0, -1], trim);
            if (gutters) gutter(m, L, R, over, low - 0.1, { mat: zinc, pipes: pipes[side] ?? pipes[{ '+y': 'S', '-y': 'N', '+x': 'E', '-x': 'W' }[side]] ?? [s > 0 ? a1 - 1.6 : a0 + 1.6], ground, hang, jog });
            else for (let a = L + 6; a < R; a += 12) m.point('eave', a, over, low);
        });
        for (const [a, d] of [[L, -1], [R, 1]]) {
            if (!ends.includes(d < 0 ? 'a' : 'b')) continue;
            const q = (t, drop) => at(a, e + (mid - e) * t, low + (top - low) * t - drop), w = (p) => at(a - d * 0.35, axis === 'x' ? p[1] : p[0], p[2]), A = q(0, 0), B = q(1, 0), C = q(1, 2.3), D = q(0, 2.3), n = at(d, 0, 0);
            m.poly([A, B, C, D], n, trim); m.poly([D, C, w(C), w(D)], at(0, 0, -1), trim);
            { const E = q(0, 1.1), F = q(1, 1.1), g = d < 0 ? a0 : a1, wall = (p) => at(g, axis === 'x' ? p[1] : p[0], p[2]); m.poly([E, F, wall(F), wall(E)], at(0, s * -k, -1), trim); }
            m.detail(() => { const up = (p, r) => { const c = [...p]; c[2] += r; return c; }; m.beam(up(q(0, 0), 0.3), up(q(1, 0), 0.3), 0.7, 0.7, mat); });
        }
    }
    ridge(m, at(L - 0.1, mid, top + 0.25), at(R + 0.1, mid, top + 0.25), { mat });
    // The board on which the rafters of a torn slope lean.
    if (m.damaged) m.detail(() => m.beam(at(a0, mid, top - 2.2), at(a1, mid, top - 2.2), 0.6, 1.8, MAT.pine));
    for (const [a, side, key] of [[a0, axis === 'x' ? '-x' : '-y', 'a'], [a1, axis === 'x' ? '+x' : '+y', 'b']]) {
        if (!ends.includes(key)) continue;
        on(m, side, a, 0, 0, () => gableWall(m, b0, b1, z, h, { mat: skin, window: win === undefined && h > 17 ? [6.4, 7.2, 4] : win, windowStyle }));
    }
    return { ridge: top, h, low, slopes: out, at: (s, a, t) => out[sideOf(s)].P(a, t) };
}
// Hipped roof, all four sides slope. The same options as gable().
export function hip(m, rect, z, { pitch = 38, h: H, over = 2.4, mat = MAT.tiles, trim = MAT.trim, pipes = {}, ground, zinc = MAT.zinc, course, step, hang = false, gutters = true } = {}) {
    const [x0, y0, x1, y1] = rect, w = x1 - x0, d = y1 - y0, half = Math.min(w, d) / 2, h = H ?? half * Math.tan((pitch * Math.PI) / 180), k = h / half, lift = 1.3 * Math.hypot(1, k), low = z + lift - over * k, top = z + h + lift, X0 = x0 - over, Y0 = y0 - over, X1 = x1 + over, Y1 = y1 + over, r = half + over;
    const A = w >= d ? [X0 + r, (Y0 + Y1) / 2, top] : [(X0 + X1) / 2, Y0 + r, top], B = w >= d ? [X1 - r, (Y0 + Y1) / 2, top] : [(X0 + X1) / 2, Y1 - r, top], c = [[X0, Y0, low], [X1, Y0, low], [X1, Y1, low], [X0, Y1, low]], o = { mat, course, step }, slopes = {};
    if (w >= d) { slopes['+y'] = slope(m, [c[3], c[2], B, A], o); slopes['-y'] = slope(m, [c[0], c[1], B, A], o); slopes['+x'] = slope(m, [c[1], c[2], B, B], o); slopes['-x'] = slope(m, [c[0], c[3], A, A], o); }
    else { slopes['+x'] = slope(m, [c[1], c[2], B, A], o); slopes['-x'] = slope(m, [c[0], c[3], B, A], o); slopes['+y'] = slope(m, [c[3], c[2], B, B], o); slopes['-y'] = slope(m, [c[0], c[1], A, A], o); }
    if (Math.hypot(A[0] - B[0], A[1] - B[1]) > 1) ridge(m, [A[0], A[1], top + 0.25], [B[0], B[1], top + 0.25], { mat });
    for (const [i, end] of w >= d ? [[0, A], [3, A], [1, B], [2, B]] : [[0, A], [1, A], [2, B], [3, B]]) ridge(m, [c[i][0], c[i][1], low + 0.3], [end[0], end[1], top + 0.2], { mat, r: 0.75 });
    for (const [side, a0, a1] of [['+y', X0, X1], ['-y', X0, X1], ['+x', Y0, Y1], ['-x', Y0, Y1]]) onWall(m, side, rect, 0, 0, () => {
        m.detail(() => m.box(a0 + 0.1, over - 0.3, low - 1.2, a1 - 0.1, over, low, trim)); m.poly([[a0, 0, low - 1], [a1, 0, low - 1], [a1, over, low - 1], [a0, over, low - 1]], [0, 0, -1], trim);
        if (!gutters) { for (let a = a0 + 6; a < a1; a += 12) m.point('eave', a, over, low); return; }
        gutter(m, a0, a1, over, low - 0.1, { mat: zinc, pipes: pipes[side] ?? pipes[{ '+y': 'S', '-y': 'N', '+x': 'E', '-x': 'W' }[side]] ?? (side === '+y' ? [a1 - over - 1.6] : side === '-y' ? [a0 + over + 1.6] : []), ground, hang });
    });
    return { ridge: top, h, low, slopes };
}
// Roof of one slope from the high wall to the low one; `down` = side to which the water runs. For sheds, porches, annexes.
export function shed(m, rect, z0, z1, down, { mat = sheet('steel:4.8'), over = 1.6, trim = MAT.steelDark, thick = 0.8, gutters = true, pipes, ground, tiles = false } = {}) {
    const side = sideOf(down), [a0, a1] = spanOf(side, rect), back = spanOf(side[1] === 'x' ? '+y' : '+x', rect), deep = back[1] - back[0], k = (z1 - z0) / deep;
    onWall(m, side, rect, 0, 0, () => {
        const A = [a0 - over, over, z0 - over * k + thick], B = [a1 + over, over, z0 - over * k + thick], C = [a1 + over, -deep, z1 + thick], D = [a0 - over, -deep, z1 + thick];
        slope(m, [A, B, C, D], { mat, flat: !tiles }); const low = (p) => [p[0], p[1], p[2] - thick];
        m.poly([A, B, low(B), low(A)], [0, 1, 0], trim); m.poly([B, C, low(C), low(B)], [1, 0, 0], trim); m.poly([A, D, low(D), low(A)], [-1, 0, 0], trim); m.poly([low(A), low(B), low(C), low(D)], [0, 0, -1], trim); m.poly([D, C, low(C), low(D)], [0, -1, 0], trim);
        if (gutters) gutter(m, a0 - over, a1 + over, over + 0.06, z0 - over * k + 0.6, { pipes: pipes ?? [a1 - 1.2], ground });
    });
    return m;
}
// Barrel roof of corrugated sheet over a rectangle; axis = direction of the barrel, h = rise.
export function vault(m, rect, z, { axis = 'x', h = 14, mat = sheet('steel:4.8', 1), over = 1, end = MAT.steelDark, n = 10, ribs = 16 } = {}) {
    const [x0, y0, x1, y1] = rect, [a0, a1, b0, b1] = axis === 'x' ? [x0, x1, y0 - over, y1 + over] : [y0, y1, x0 - over, x1 + over], mid = (b0 + b1) / 2, w = (b1 - b0) / 2, R = (w * w + h * h) / (2 * h), c = z + h - R, q = Math.asin(Math.min(1, w / R)), arc = (r) => Array.from({ length: n + 1 }, (_, i) => { const a = -q + (2 * q * i) / n; return [mid + r * Math.sin(a), c + r * Math.cos(a)]; });
    m.extrude(axis, [...arc(R), ...arc(R - 0.8).reverse()], a0 - over, a1 + over, mat, { crease: 40, end });
    m.detail(() => { for (let a = a0 + ribs; a < a1 - 4; a += ribs) m.extrude(axis, [...arc(R + 0.3), ...arc(R - 0.1).reverse()], a - 0.4, a + 0.4, end); });
    return m;
}
// Saw-tooth roof of a factory: n teeth along `axis`, glass to the side `light`.
export function sawtooth(m, rect, z, { n = 4, h = 9, axis = 'x', mat = sheet('steel:4.6'), glass, end = MAT.white, lit = true } = {}) {
    const [x0, y0, x1, y1] = rect, [a0, a1, b0, b1] = axis === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1], p = (a1 - a0) / n, g = glass ?? once('sawglass', () => M.glass('glass:3.4', { px: 4.8, py: 9, frame: 'steel:5', lit: 0.4 }));
    for (let i = 0; i < n; i++) {
        const a = a0 + i * p, o = [[a, z], [a + p, z], [a + p, z + 0.8], [a + 1.2, z + h], [a, z + h]];
        m.extrude(axis === 'x' ? 'y' : 'x', o, b0, b1, mat, { sides: [end, mat, mat, mat, g], end });
        m.detail(() => { for (let b = b0; b <= b1 + 0.01; b += (b1 - b0) / Math.max(2, Math.round((b1 - b0) / 14))) { const c = clamp(b, b0 + 0.3, b1 - 0.3); axis === 'x' ? m.box(a - 0.4, c - 0.3, z, a, c + 0.3, z + h + 0.3, MAT.steelDark) : m.box(c - 0.3, a - 0.4, z, c + 0.3, a, z + h + 0.3, MAT.steelDark); } });
    }
    return m;
}
// Chimney stack from z0 (in the roof) to z1, with corbels, crown, pots and lead flashing where it leaves the roof: roof = height, or (x, y) => height for a
// slope. Sets `chimney` at every pot.
export function chimney(m, x, y, z0, z1, { w = 6.4, d = 4.4, mat = MAT.brickWall, pots = 2, roof, crown = MAT.light } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2;
    m.texels(3, () => { m.box(x0, y0, z0, x1, y1, z1 - 3.4, mat); m.box(x0 - 0.3, y0 - 0.3, z1 - 3.4, x1 + 0.3, y1 + 0.3, z1 - 2.3, mat); m.box(x0 - 0.6, y0 - 0.6, z1 - 2.3, x1 + 0.6, y1 + 0.6, z1 - 0.8, mat); m.box(x0 - 0.9, y0 - 0.9, z1 - 0.8, x1 + 0.9, y1 + 0.9, z1, crown, { bevel: 0.3 }); });
    for (let i = 0; i < pots; i++) { const c = w >= d ? [x0 + (w * (i + 0.5)) / pots, y] : [x, y0 + (d * (i + 0.5)) / pots]; m.detail(() => m.round(0.9, (n) => m.lathe(...c, [[1, z1 - 0.1], [0.8, z1 + 0.4], [0.72, z1 + 2.2], [0.95, z1 + 2.5], [0.95, z1 + 2.9], [0.6, z1 + 2.9], [0.55, z1 + 1.6]], MAT.potClay, { n: Math.min(n, 9), top: MAT.void }))); m.point('chimney', ...c, z1 + 3.2); }
    if (typeof roof === 'function') m.detail(() => { const q = 0.16, c = [[x0 - q, y0 - q], [x1 + q, y0 - q], [x1 + q, y1 + q], [x0 - q, y1 + q]]; c.forEach((a, i) => { const b = c[(i + 1) % 4], za = roof(...a), zb = roof(...b); m.poly([[...a, za - 0.4], [...b, zb - 0.4], [...b, zb + 1.7], [...a, za + 1.7]], [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][i], MAT.zinc); }); });
    else if (roof !== undefined) m.detail(() => ring(m, [x0, y0, x1, y1], roof, 1.6, 0.35, 0.1, MAT.zinc, { drop: 0.9, inside: false }));
    return m;
}
MAT.brickWall = M.brick('brick:3.8', { kind: 'masonry' });
// Dormer on a slope, in a frame whose y points down the slope (out of the roof) and whose origin is the middle of its front wall at the floor of the
// opening: w x h of the front, `k` = slope of the main roof (rise per unit), wall and roof = materials.
export function dormer(m, { w = 12, h = 13, k = 0.9, wall: skin = MAT.white, roof = MAT.tiles, trim = MAT.trim, windowStyle = {}, flat = false } = {}) {
    const x = w / 2, rise = flat ? 1.5 : w * 0.42, deep = h / k, ridgeDeep = (h + rise) / k, [ww, wh, sill, t] = [w - 4, h - 4.4, 2.4, 0.8], q = ww / 2, P = (s, v) => [s, 0, v];
    m.core(() => m.poly([P(-x, 0), P(x, 0), P(x, h), P(-x, h)], [0, 1, 0], skin));
    m.detail(() => {
        sheetOf(m, [-x, 0, x, h], [{ s0: -q, t0: sill, s1: q, t1: sill + wh }], P, [0, 1, 0], skin);
        for (const [A, B, n] of [[[-q, sill], [q, sill], [0, 0, 1]], [[-q, sill + wh], [q, sill + wh], [0, 0, -1]], [[-q, sill], [-q, sill + wh], [1, 0, 0]], [[q, sill], [q, sill + wh], [-1, 0, 0]]]) m.poly([P(...A), P(...B), [B[0], -t, B[1]], [A[0], -t, A[1]]], n, skin);
    });
    // What one sees of the attic through the glass.
    inner(m, () => { const [a, b, y, l, r] = [sill - 0.4, sill + wh + 0.4, -5, -q - 0.4, q + 0.4]; m.poly([[l, y, a], [r, y, a], [r, y, b], [l, y, b]], [0, 1, 0], MAT.board); for (const [z, n] of [[a, 1], [b, -1]]) m.poly([[l, y, z], [r, y, z], [r, -t, z], [l, -t, z]], [0, 0, n], MAT.board); for (const [s, n] of [[l, 1], [r, -1]]) m.poly([[s, y, a], [s, -t, a], [s, -t, b], [s, y, b]], [n, 0, 0], MAT.board); });
    for (const s of [-1, 1]) m.poly([[s * x, 0, 0], [s * x, 0, h], [s * x, -deep, h]], [s, 0, 0], skin);
    if (flat) { m.poly([[-x - 1, 1.2, h], [x + 1, 1.2, h], [x + 1, -ridgeDeep, h + rise], [-x - 1, -ridgeDeep, h + rise]], [0, 0.1, 1], MAT.zinc); m.box(-x - 1, 1, h - 0.9, x + 1, 1.3, h + 0.1, trim); }
    else {
        m.poly([[-x, 0, h], [x, 0, h], [0, 0, h + rise]], [0, 1, 0], skin);
        for (const s of [-1, 1]) { slope(m, [[s * (x + 1.2), 1.2, h - (1.2 * rise) / x + 0.5], [s * (x + 1.2), -deep + (1.2 * rise) / x / k, h - (1.2 * rise) / x + 0.5], [0, -ridgeDeep, h + rise + 0.5], [0, 1.2, h + rise + 0.5]], { mat: roof, flat: true }); m.detail(() => m.beam([s * (x + 1.2), 1.1, h - (1.2 * rise) / x], [0, 1.1, h + rise], 1, 0.4, trim)); }
        ridge(m, [0, 1.3, h + rise + 0.7], [0, -ridgeDeep, h + rise + 0.7], { mat: roof, r: 0.7 });
    }
    m.push().move(-q, 0, sill); windowIn(m, ww, wh, { t, depth: 0.5, flat: true, head: 'trim', headMat: trim, look: 'net', ...windowStyle }); m.pop();
    return m.detail(() => { for (const s of [-1, 1]) m.box(s * x - 0.4, -0.3, 0, s * x + 0.4, 0.25, h, trim); });
}
// Window in a slope of gable()/hip(): roofWindow(m, roof.slopes['+y'], s, t, w, h), s along the eave and t up the slope from its corner.
export function roofWindow(m, { P, n, up }, s, t, w = 6.4, h = 9.6, { lit = false } = {}) {
    const q = (a, b, k) => P(s + a, t + b, k);
    const strip = (a0, b0, a1, b1, k0, k1, mat) => { m.poly([q(a0, b0, k1), q(a1, b0, k1), q(a1, b1, k1), q(a0, b1, k1)], n, mat); for (const [A, B, d] of [[[a0, b0], [a1, b0], scale(up, -1)], [[a0, b1], [a1, b1], up], [[a0, b0], [a0, b1], sub(q(0, 0, 0), q(1, 0, 0))], [[a1, b0], [a1, b1], sub(q(1, 0, 0), q(0, 0, 0))]]) m.poly([q(...A, k0), q(...B, k0), q(...B, k1), q(...A, k1)], d, mat); };
    return m.detail(() => { strip(-0.8, -1.4, w + 0.8, h + 0.8, 0, 0.45, MAT.zinc); strip(0, 0, w, h, 0.45, 0.95, MAT.steelDark); m.poly([q(0.5, 0.5, 0.98), q(w - 0.5, 0.5, 0.98), q(w - 0.5, h - 0.5, 0.98), q(0.5, h - 0.5, 0.98)], n, lit ? LIT : PANE); });
}
// Two bars on brackets that hold the snow back above an entrance: along a slope from s0 to s1 at the distance t from its eave.
export function snowGuard(m, { P, n }, s0, s1, t = 3, { mat = MAT.steelDark, every = 8 } = {}) {
    return m.detail(() => {
        for (const k of [1, 1.9]) bar(m, P(s0, t, k), P(s1, t, k), 0.13, mat);
        const many = Math.max(1, Math.round((s1 - s0 - 1) / every));
        for (let i = 0; i <= many; i++) { const s = s0 + 0.5 + ((s1 - s0 - 1) * i) / many; m.beam(P(s, t, 0.1), P(s, t, 2.2), 0.3, 0.3, mat); m.fine(() => m.beam(P(s, t, 0.4), P(s, t + 2.6, 0.4), 0.4, 0.14, mat)); }
    });
}
// Treads for the chimney sweep up a slope, from t0 to t1 at the place s.
export function roofSteps(m, { P, n, up }, s, t0, t1, { every = 3.6, wide = 3, mat = MAT.steelDark } = {}) {
    return m.detail(() => { for (let t = t0; t <= t1 + 0.01; t += every) { const at = (a, k) => { const p = P(s + a, t, 0.2); return [p[0], p[1], p[2] + k]; }, out = [n[0], n[1]], l = Math.hypot(...out) || 1, reach = (p, d) => [p[0] + (out[0] / l) * d, p[1] + (out[1] / l) * d, p[2]]; const [a, b] = [at(-wide / 2, 0.5), at(wide / 2, 0.5)]; m.poly([a, b, reach(b, 1.8), reach(a, 1.8)], [0, 0, 1], MAT.grating); for (const p of [a, b]) { m.beam(p, reach(p, 1.8), 0.16, 0.3, mat); m.beam(reach(p, 1.7), P(s + (p === a ? -wide / 2 : wide / 2), t - 1.4, 0.2), 0.12, 0.12, mat); } } });
}
