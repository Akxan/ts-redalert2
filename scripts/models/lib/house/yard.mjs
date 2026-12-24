// What stands around a house: ground, kerbs, paths, fences, plants; field works, crates, drums, canvas; benches, bins, letter boxes, signs.
import { LIT, M, MAT, SIZE, TAU, TEAM, TEAMCLOTH, bar, bookOf, breachIn, canvas, clamp, cloth, concrete, dice, earth, frame, gravel, hash, lamp, louvre, mesh, norm, on, once, onceOf, planks, plate, post, ring, sheetOf, stand, sub, tube, wood } from './base.mjs';
import { foliage } from '../leaves.mjs';
import { crown } from '../parts.mjs';
import { flagCloth, tattered, SACKS, bag, blossoms, bolts, sign, star, wallLamp, writing } from './small.mjs';

// ---------------------------------------------------------------- ground
// Concrete slab of a yard with a kerb around it: rect, z = its upper side; joints every `field` units. drift points at its sides are up to storeys().
export function yard(m, rect, z = 0.8, { mat = MAT.slab, kerb = MAT.kerb, field = 24, under = 1.6, holes = [] } = {}) {
    bookOf(m).yards.push([...rect, m.at3([0, 0, z])[2]]);
    const [x0, y0, x1, y1] = rect, w = 1.2, I = [x0 + w, y0 + w, x1 - w, y1 - w];
    const floor = field ? onceOf(mat, `yard ${field} ${x0 % field} ${y0 % field}`, () => M.make((o, s, t, ww, hh, X, Y, Z, seed) => { mat.shade(o, s, t, ww, hh, X, Y, Z, seed); if (M.mod(X - x0 + 0.1, field) < 0.25 || M.mod(Y - y0 + 0.1, field) < 0.25) { M.mul(o, 0.74); M.wear(o, 0.8); } }, { kind: 'masonry', surface: 'concrete', edge: 0.6 })) : mat;
    m.texels(2.5, () => sheetOf(m, I, holes.map(([a, b, c, d]) => ({ s0: a, t0: b, s1: c, t1: d })), (s, t) => [s, t, z], [0, 0, 1], floor));
    return ring(m, I, -under, z + under + 0.15, w, 0, kerb, { drop: 0.12, inside: false });
}
// Path of slabs from point to point [x, y], `wide` broad, z = height above the ground.
export function path(m, points, { wide = 9.6, z = 0.4, mat = MAT.kerb, slab = 4.8, seed = 1 } = {}) {
    points.slice(1).forEach((b, i) => {
        const a = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / slab)), k = Math.max(1, Math.round(wide / slab)), p = l / n, q = wide / k;
        stand(m, a[0], a[1], 0, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => m.level(() => m.box(0, -wide / 2, -0.4, l, wide / 2, z, mat), () => { for (let c = 0; c < n; c++) for (let r = 0; r < k; r++) { const h = hash(c, r, seed + i) * 0.1; m.box(c * p + 0.08, -wide / 2 + r * q + 0.08, -0.4, (c + 1) * p - 0.08, -wide / 2 + (r + 1) * q - 0.08, z - h, mat, { bevel: 0.08 }); } }));
    });
    return m;
}
export const manhole = (m, x, y, z, { r = 2.4 } = {}) => m.detail(() => { m.round(r, (n) => { m.cyl(x, y, z, z + 0.08, r + 0.5, r + 0.5, MAT.foot, { n }); m.cyl(x, y, z + 0.08, z + 0.16, r, r, once('manhole', () => M.grille('gun:3.6', { pitch: 0.8, bar: 0.3 })), { n }); }); });
export const gully = (m, x, y, z, { w = 3.6, l = 3.6 } = {}) => m.detail(() => { m.box(x - w / 2, y - l / 2, z, x + w / 2, y + l / 2, z + 0.1, MAT.iron, { top: louvre('gun:3.2', 0.6) }); });
// Painted lines and words on the ground are poly() with a colour; this is a rectangle just above the slab.
export const marking = (m, x0, y0, x1, y1, z, c = 'white:5.6') => m.detail(() => m.poly([[x0, y0, z + 0.08], [x1, y0, z + 0.08], [x1, y1, z + 0.08], [x0, y1, z + 0.08]], [0, 0, 1], once(`marking ${c}`, () => M.flat(c, { kind: 'masonry', surface: 'concrete', edge: 0 }))));

// ---------------------------------------------------------------- field works
// Wall of sandbags in bond along points [x, y], `rows` high, two bags thick from `deep` = 2. Every row is offset by half a bag.
export function sandbags(m, points, z, { rows = 6, deep = 1, closed = false, seed = 0, lean = 0.06 } = {}) {
    const P = closed ? [...points, points[0]] : points, L = 4.8, H = 1.12;
    P.slice(1).forEach((b, i) => {
        const a = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / L)), p = l / n;
        stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
            m.core(() => m.box(0, -1.2 * deep, 0, l, 1.2 * deep, rows * H, SACKS[0]));
            m.detail(() => { for (let r = 0; r < rows; r++) for (let k = 0; k < n + (r & 1 ? 1 : 0); k++) for (let d = 0; d < deep; d++) { const q = r & 1 ? k * p : (k + 0.5) * p, end = r & 1 && (k === 0 || k === n), h = hash(k + i * 31, r + d * 7, seed); if (end && !closed && r === rows - 1) continue; bag(m, clamp(q + (h - 0.5) * 0.3, end ? 1 : 0, end ? l - 1 : l), (d - (deep - 1) / 2) * 2.4 + (h - 0.5) * 0.2 - r * lean * (deep > 1 ? 0 : 0), r * H, (h - 0.5) * 0.12, { l: end && !closed ? p * 0.62 : p * 1.03, h: H + 0.12, mat: SACKS[Math.floor(h * 4) % 4] }); } });
        });
    });
    return m;
}
// Rolls of barbed wire along points at height z, r = radius of the coil; posts = pickets every 12 units.
export function barbedWire(m, points, z, { r = 2.2, pitch = 1.8, posts = true } = {}) {
    return m.detail(() => points.slice(1).forEach((b, i) => { const a = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        const coil = (k, n) => { const turns = Math.round(l / pitch), P = Array.from({ length: turns * k + 1 }, (_, j) => { const q = (j / k) * TAU; return [(j / k) * (l / turns), Math.cos(q) * r, r + Math.sin(q) * r]; }); m.pipe(P, 0.07, MAT.zinc, { n }); };
        if (posts) for (let x = 0; x <= l + 0.1; x += l / Math.max(1, Math.round(l / 12))) bar(m, [x, -r * 0.7, r * 0.5], [x, r * 0.7, r * 0.5], 0.12, MAT.steelDark);
        m.level(() => { for (const [y, q] of [[-r * 0.7, r * 0.5], [r * 0.7, r * 0.5], [0, r * 1.9]]) m.box(0, y - 0.08, q - 0.08, l, y + 0.08, q + 0.08, MAT.zinc); }, () => coil(9, 3));
        if (posts) for (let x = 0; x <= l + 0.1; x += l / Math.max(1, Math.round(l / 12))) bar(m, [x, 0, 0], [x, 0, r * 2.2], 0.16, MAT.steelDark);
    }); }));
}
// Crate 1.2 x 0.8 x 0.8 m with frame, boards, handles; text = stencil on its front.
export function crate(m, x, y, z, { w = 9.6, d = 6.4, h = 6.4, turn = 0, mat = planks('olive:4'), text, open = false } = {}) {
    return stand(m, x, y, z, turn, () => {
        m.box(-w / 2, -d / 2, 0.4, w / 2, d / 2, h, mat); m.detail(() => {
            for (const s of [-1, 1]) m.box(s * w * 0.36 - 0.4, -d / 2, 0, s * w * 0.36 + 0.4, d / 2, 0.4, MAT.oak);
            for (const q of [0.5, h - 1.3]) { m.box(-w / 2 - 0.16, -d / 2 - 0.16, q, w / 2 + 0.16, -d / 2, q + 0.8, mat); m.box(-w / 2 - 0.16, d / 2, q, w / 2 + 0.16, d / 2 + 0.16, q + 0.8, mat); for (const s of [-1, 1]) m.box(s > 0 ? w / 2 : -w / 2 - 0.16, -d / 2, q, s > 0 ? w / 2 + 0.16 : -w / 2, d / 2, q + 0.8, mat); }
            m.box(-w / 2 - 0.2, -d / 2 - 0.2, h, w / 2 + 0.2, d / 2 + 0.2, h + 0.35, mat);
            m.fine(() => { for (const s of [-1, 1]) { m.pipe([[s * (w / 2 + 0.2), -1, h * 0.62], [s * (w / 2 + 0.6), -0.8, h * 0.45], [s * (w / 2 + 0.6), 0.8, h * 0.45], [s * (w / 2 + 0.2), 1, h * 0.62]], 0.14, MAT.board, { n: 5 }); m.box(s * w * 0.3 - 0.3, d / 2 + 0.1, h - 1.6, s * w * 0.3 + 0.3, d / 2 + 0.36, h + 0.1, MAT.steelDark); } });
            if (text) sign(m, -w * 0.3, h * 0.36, w * 0.3, h * 0.62, text, { ink: 'white:5.4', ground: 'olive:4', thick: 0.1, y: d / 2 });
        });
    });
}
// Drum of 200 litres with ribs, bungs; lying = on its side.
export function drum(m, x, y, z, { c = 'olive:4', turn = 0, lying = false, open = false } = {}) {
    const [r, h] = SIZE.drum, mat = plate(c);
    return stand(m, x, y, z, turn, () => { if (lying) m.move(0, -h / 2, r).rotX(-TAU / 4); m.core(() => m.cyl(0, 0, 0, h, r, r, mat, { n: 7 })); m.detail(() => m.level(() => m.cyl(0, 0, 0, h, r, r, mat, { n: 11 }), () => { m.lathe(0, 0, [[r + 0.1, 0], [r, 0.3], [r, h * 0.31], [r + 0.16, h * 0.335], [r, h * 0.36], [r, h * 0.64], [r + 0.16, h * 0.665], [r, h * 0.69], [r, h - 0.3], [r + 0.1, h], [r - 0.3, h - 0.16]], mat, { n: 13, top: open ? MAT.void : mat }); if (!open) { m.cyl(r * 0.6, 0, h - 0.16, h + 0.1, 0.36, 0.36, MAT.zinc, { n: 7 }); m.cyl(-r * 0.6, 0.3, h - 0.16, h + 0.06, 0.24, 0.24, MAT.zinc, { n: 6 }); } })); });
}
export const pallet = (m, x, y, z = 0, { turn = 0, w = 9.6, d = 6.4 } = {}) => stand(m, x, y, z, turn, () => m.level(() => m.box(-w / 2, -d / 2, 0.2, w / 2, d / 2, 1.12, MAT.board), () => { for (const q of [-d / 2 + 0.4, 0, d / 2 - 0.4]) { for (const s of [-w / 2 + 0.6, 0, w / 2 - 0.6]) m.box(s - 0.6, q - 0.4, 0.18, s + 0.6, q + 0.4, 0.8, MAT.board); m.box(-w / 2, q - 0.4, 0, w / 2, q + 0.4, 0.18, MAT.board); } for (let i = 0; i < 7; i++) m.box(-w / 2 + (i * (w - 0.9)) / 6, -d / 2, 0.8, -w / 2 + (i * (w - 0.9)) / 6 + 0.9, d / 2, 1.12, MAT.board); }));
export const jerrycan = (m, x, y, z = 0, { turn = 0, c = 'olive:3.8' } = {}) => stand(m, x, y, z, turn, () => m.detail(() => { const mat = plate(c); m.box(-1.36, -0.68, 0, 1.36, 0.68, 3.3, mat, { bevel: 0.4 }); m.fine(() => { for (const q of [-0.35, 0, 0.35]) m.rod([-0.9, q, 3.7], [0.6, q, 3.7], 0.1, mat, { n: 4 }); m.box(-1, -0.45, 3.2, -0.8, 0.45, 3.8, mat); m.box(0.5, -0.45, 3.2, 0.7, 0.45, 3.8, mat); m.cyl(1, 0, 3.1, 3.7, 0.36, 0.36, MAT.black, { n: 7 }); for (const s of [-1, 1]) m.poly([[-0.9, s * 0.76, 0.6], [0.9, s * 0.76, 2.7], [0.6, s * 0.76, 2.8], [-1.1, s * 0.76, 0.9]], [0, s, 0], MAT.black); }); }));
export const gasBottle = (m, x, y, z = 0, { c = 'steel:4.8', h = 12 } = {}) => m.detail(() => { const r = 0.92; m.round(r, (n) => m.lathe(x, y, [[r, z], [r, z + h - 2], [r * 0.7, z + h - 1], [0.35, z + h - 0.6], [0.35, z + h - 0.2]], plate(c), { n: Math.max(7, n), smooth: true })); m.box(x - 0.2, y - 0.2, z + h - 0.2, x + 0.2, y + 0.2, z + h + 0.5, MAT.brass); });
// Flag on a pole of height h (up to 72 units) with rope, ball and concrete foot. Sets `flag`.
export function flagpole(m, x, y, z, { h = 72, w = 19, d = 12, mat = flagCloth(), pole = plate('white:6'), turn = 0 } = {}) {
    m.box(x - 2.2, y - 2.2, z - 0.4, x + 2.2, y + 2.2, z + 0.9, MAT.foot, { bevel: 0.3 });
    m.round(0.7, (n) => m.lathe(x, y, [[0.75, z + 0.9], [0.62, z + h * 0.4], [0.34, z + h]], pole, { n: Math.max(6, n) }));
    m.ball(x, y, z + h + 0.4, 0.6, MAT.brass, { n: 8, rows: 5 });
    m.detail(() => { m.box(x - 0.9, y - 0.9, z + 0.9, x + 0.9, y + 0.9, z + 1.7, MAT.steelDark); m.box(x - 0.2, y + 0.5, z + 9, x + 0.2, y + 0.9, z + 11, MAT.steelDark); });
    m.fine(() => { bolts(m, x, y, z + 0.9, 1.6, 4, { size: 0.5 }); for (const s of [0.5, 0.75]) m.rod([x, y + s, z + 10], [x, y + s * 0.96, z + h - 0.6], 0.05, cloth('white:5'), { n: 3 }); });
    stand(m, x, y, z + h - 1, turn, () => m.texels(5, () => m.move(0.45, 0, 0).flag(0, 0, 0, w, d, m.damaged ? tattered(mat) : mat, { depth: 1.3, waves: 1.1, steps: 8 })));
    return m.point('flag', x, y, z + h);
}
// Canvas on poles over a rectangle: posts with guys and pegs, a sagging roof, a valance. z = ground, h = height at the posts, ridge = rise in the middle.
export function awning(m, [x0, y0, x1, y1], z, { h = 18, ridge = 4, mat = canvas('olive:4.4'), posts = MAT.pine, guys = true, sag = 1, wall: walls = [] } = {}) {
    const near = m.damaged && bookOf(m).breaches[0], cu = near && near[0] > (x0 + x1) / 2 ? 1 : 0, cv = near && near[1] > (y0 + y1) / 2 ? 1 : 0, fall = (u, v) => (near ? h * 0.8 * Math.max(0, 1 - Math.abs(u - cu)) ** 1.6 * Math.max(0, 1 - Math.abs(v - cv)) ** 1.3 : 0);
    const n = 6, k = 4, at = (i, j) => { const u = i / n, v = j / k, r = 1 - Math.abs(v - 0.5) * 2; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z + h + ridge * r - sag * (4 * u * (1 - u)) * (0.4 + 0.6 * (1 - Math.abs(r - 0.5))) - (j === 0 || j === k ? 0 : 0.3) - fall(u, v)]; };
    const rows = Array.from({ length: k + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i, j)));
    m.skin(rows, mat, { closed: false, crease: 60 });
    m.detail(() => {
        for (const j of [0, k]) { const row = rows[j]; m.skin([row.map((p, i) => [p[0], p[1] + (j ? 0.1 : -0.1), p[2] - 2 - (i & 1 ? 0.5 : 0)]), row], mat, { closed: false, crease: 30 }); }
        for (const x of [x0 + 0.4, x1 - 0.4]) { for (const y of [y0 + 0.3, y1 - 0.3]) { const u = x > (x0 + x1) / 2 ? 1 : 0, v = y > (y0 + y1) / 2 ? 1 : 0; if (near && u === cu && v === cv) { m.rod([x, y, z + 0.3], [x + (u ? -9 : 9), y + (v ? -11 : 11), z + 0.3], 0.3, posts, { n: 5 }); post(m, x, y, z, z + h * 0.24, 0.3, posts); } else post(m, x, y, z, z + h + 0.4, 0.3, posts); } post(m, x, (y0 + y1) / 2, z, z + h + ridge + 0.6 - fall(x > (x0 + x1) / 2 ? 1 : 0, 0.5), 0.34, posts); }
        m.beam([x0 + 0.4, (y0 + y1) / 2, z + h + ridge - 0.4 - fall(0, 0.5)], [x1 - 0.4, (y0 + y1) / 2, z + h + ridge - 0.4 - fall(1, 0.5)], 0.5, 0.5, posts);
        if (guys) for (const [x, y, dx, dy] of [[x0, y0, -0.35, -1], [x1, y0, 0.35, -1], [x0, y1, -0.35, 1], [x1, y1, 0.35, 1]]) { if (near && x === (cu ? x1 : x0) && y === (cv ? y1 : y0)) continue; const g = typeof guys === 'number' ? guys : 5; m.rod([x, y, z + h], [x + dx * g, y + dy * g, z], 0.07, cloth('sand:5'), { n: 3 }); m.box(x + dx * g - 0.2, y + dy * g - 0.2, z, x + dx * g + 0.2, y + dy * g + 0.2, z + 0.8, posts); }
    });
    return m;
}
// Table with two benches as one frame, l along x. laid = plates, mugs, a pot and bread on it.
export function mess(m, x, y, z, { l = 14, turn = 0, mat = MAT.pine, laid = false } = {}) {
    const d = dice(m, `mess ${x} ${y}`), tin = plate('steel:5.2');
    const set = () => { m.detail(() => { m.round(1.1, (n) => m.lathe(0.4, 0, [[0.9, 6], [1.15, 6.2], [1.15, 7.5], [1.05, 7.6]], MAT.black, { n, top: canvas('brick:3.4') })); for (let q = -l / 2 + 1.7; q < l / 2 - 1; q += 3.4) for (const s of [-1, 1]) if (d.chance(0.8)) m.cyl(q + d(-0.3, 0.3), s * 1.75, 6, 6.2, 0.8, 0.95, tin, { n: 8 }); m.box(-2.6, -0.5, 6, -0.9, 0.45, 6.9, wood('gold:3.6'), { bevel: 0.3 }); }); m.fine(() => { for (let q = -l / 2 + 2.9; q < l / 2 - 0.8; q += 3.4) for (const s of [-1, 1]) if (d.chance(0.8)) { const a = d(-0.2, 0.2), y = s * 1.2; m.cyl(q + a, y, 6, 6.75, 0.3, 0.33, MAT.ceramic, { n: 7, top: M.paint('brick:2.4', {}) }); m.box(q + a + 0.28, y - 0.07, 6.2, q + a + 0.52, y + 0.07, 6.6, MAT.ceramic); } m.rod([1, 0.3, 7.4], [2.3, 0.9, 8.6], 0.09, MAT.zinc, { n: 4 }); }); };
    return stand(m, x, y, z, turn, () => { if (laid) set(); m.level(() => { m.box(-l / 2, -2.8, 5.6, l / 2, 2.8, 6, mat); for (const s of [-1, 1]) m.box(-l / 2, s * 5 - 1.2, 3.3, l / 2, s * 5 + 1.2, 3.7, mat); }, () => { for (let i = 0; i < 4; i++) m.box(-l / 2, -2.8 + i * 1.42, 5.6, l / 2, -2.8 + i * 1.42 + 1.32, 6, mat); for (const s of [-1, 1]) for (const q of [-1.2, 0.05]) m.box(-l / 2, s * 5 + q, 3.3, l / 2, s * 5 + q + 1.15, 3.7, mat); }); m.detail(() => { for (const s of [-1, 1]) { const q = s * (l / 2 - 2.4); for (const t of [-1, 1]) m.beam([q, t * 4.4, 0], [q, t * 1.2, 5.6], 0.7, 0.4, mat); m.box(q - 0.2, -5.6, 2.6, q + 0.2, 5.6, 3.3, mat); } }); });
}
// Field kitchen: stove on wheels with two kettles, flue, drawbar. l along x.
export function kitchen(m, x, y, z, { turn = 0, mat = plate('olive:3.8') } = {}) {
    return stand(m, x, y, z, turn, () => {
        m.box(-6, -3.4, 3.2, 6, 3.4, 8, mat, { bevel: 0.3 });
        m.detail(() => {
            for (const s of [-1, 1]) { m.push().move(1, s * 3.9, 2.6).rotX(-s * TAU / 4); m.round(2.6, (n) => { m.cyl(0, 0, -0.6, 0.6, 2.6, 2.6, MAT.rubber, { n }); m.cyl(0, 0, 0.6, 0.72, 1.4, 1.2, mat, { n }); }); m.pop(); }
            for (const q of [-3, 2.6]) { m.round(2.4, (n) => { m.lathe(q, 0, [[2.5, 8], [2.5, 8.8], [2.3, 9.1], [0.5, 9.7]], MAT.zinc, { n }); }); m.cyl(q, 0, 9.6, 10.2, 0.3, 0.3, MAT.black, { n: 6 }); }
            m.box(-4.4, 3.4, 4, -1.8, 3.56, 6.6, MAT.iron); m.box(0.8, 3.4, 4, 3.4, 3.56, 6.6, MAT.iron); m.box(-3.4, 3.56, 4.6, -2.8, 3.7, 5.2, lamp('amber'));
            post(m, 5, -2.2, 8, 23, 0.7, MAT.iron); m.lathe(5, -2.2, [[1.3, 23.4], [0.1, 24.4]], MAT.iron, { n: 8 }); m.box(4.8, -2.4, 22.8, 5.2, -2, 23.6, MAT.iron);
            m.beam([-6, 0, 3.8], [-12, 0, 2.6], 0.7, 0.7, mat); m.beam([-11.4, 0, 2.6], [-11.4, 0, 0], 0.5, 0.5, mat); m.box(5.4, 2.2, 0, 6, 2.8, 3.2, mat); m.box(5.4, -2.8, 0, 6, -2.2, 3.2, mat);
        });
        m.point('smoke', 5, -2.2, 25.6);
    });
}

// ---------------------------------------------------------------- fences
// Pales with gaps between them as one sheet, for fences below the fine level.
const pales = (mat, pitch, wide) => onceOf(mat, `pales ${pitch} ${wide}`, () => M.make((o, s, t, w, h, ...at) => { const a = Math.abs(M.mod(s, pitch) - pitch / 2); if (a > wide / 2 || t > h - Math.max(0, a - 0.05) * 1.1) { o.index = 0; return; } mat.shade(o, s, t, w, h, ...at); }, { cut: true, edge: 0, kind: 'wood' }));
// Fence along points [x, y]: picket (wooden, 1 m), mesh (wire, 2 m), bars (iron), boards. h = height.
export function fence(m, points, { kind = 'picket', h = { picket: 8, mesh: 16, bars: 12, boards: 14 }[kind], z = 0, mat = { picket: MAT.trim, mesh: MAT.galvanised, bars: MAT.iron, boards: MAT.board }[kind], every = 16, base = kind === 'bars' } = {}) {
    // Closed when it ends where it began: the first post is the last one too.
    const closed = points.length > 3 && points[0].every((v, k) => Math.abs(v - points[points.length - 1][k]) < 0.01);
    points.slice(1).forEach((b, i) => { const a = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
        const n = Math.max(1, Math.round(l / every)), last = i === points.length - 2 && !closed;
        if (base) m.box(0, -0.8, -0.4, l, 0.8, 1.6, MAT.kerb, { bevel: 0.2 });
        if (kind === 'mesh') { m.texels(4, () => m.poly([[0, 0, 0.3], [l, 0, 0.3], [l, 0, h - 0.6], [0, 0, h - 0.6]], [0, 1, 0], MAT.wire)); m.detail(() => { for (const q of [0.5, h - 0.6]) m.rod([0, 0, q], [l, 0, q], 0.12, mat, { n: 4 }); }); for (let j = 0; j <= n - (last ? 0 : 1); j++) { m.level(() => m.box((l * j) / n - 0.25, -0.25, 0, (l * j) / n + 0.25, 0.25, h, mat, { skip: '-z' }), () => m.cyl((l * j) / n, 0, 0, h, 0.28, 0.28, mat, { n: 7 })); m.detail(() => m.beam([(l * j) / n, 0, h - 0.1], [(l * j) / n, 1.6, h + 1.6], 0.2, 0.2, mat)); } m.fine(() => { for (const q of [0.4, 0.9, 1.4]) m.rod([0, q, h + q], [l, q, h + q], 0.06, MAT.zinc, { n: 3 }); }); return; }
        if (kind === 'boards') { m.level(() => m.box(0, -0.2, 0.4, l, 0.2, h, mat), () => { const k = Math.round(l / 1.9); for (let j = 0; j < k; j++) m.box((l * j) / k + 0.06, 0, 0.4, (l * (j + 1)) / k - 0.06, 0.24, h - hash(j, i, 3) * 0.4, mat); }); }
        else m.level(() => m.texels(4, () => m.poly([[0, 0.12, base ? 1.6 : 0.8], [l, 0.12, base ? 1.6 : 0.8], [l, 0.12, h], [0, 0.12, h]], [0, 1, 0], pales(mat, kind === 'bars' ? 1.2 : 1.6, kind === 'bars' ? 0.3 : 0.9))), () => { const k = Math.max(2, Math.round(l / (kind === 'bars' ? 1.2 : 1.6))); for (let j = 0; j < k; j++) { const x = ((j + 0.5) * l) / k; if (kind === 'bars') { m.rod([x, 0, 1.6], [x, 0, h], 0.13, mat, { n: 4 }); m.lathe(x, 0, [[0.13, h], [0.26, h + 0.2], [0.02, h + 0.9]], mat, { n: 4 }); } else m.extrude('y', [[x - 0.45, 0.8], [x + 0.45, 0.8], [x + 0.45, h - 0.5], [x, h], [x - 0.45, h - 0.5]], 0, 0.24, mat); } });
        m.detail(() => { for (const q of kind === 'boards' ? [2, h - 2] : [base ? 2.4 : 2, h - 1.8]) m.box(0, -0.32, q - 0.35, l, 0, q + 0.35, mat); });
        for (let j = 0; j <= n - (last ? 0 : 1); j++) { const pole = (bevel) => m.box((l * j) / n - 0.5, base ? -0.5 : -1.32, -0.3, (l * j) / n + 0.5, base ? 0.5 : -0.32, h + (base ? 0.8 : -0.2), mat, { bevel }); m.level(() => pole(0), () => pole(0.2)); }
    }); });
    return m;
}
// Garden gate between two posts, standing a little open. In the frame of stand(): from 0 to w along x.
export const gate = (m, x, y, turn = 0, { w = 8, h = 8, mat = MAT.trim, open = 0.5, z = 0 } = {}) => stand(m, x, y, z, turn, () => { for (const q of [-0.6, w + 0.6]) m.box(q - 0.7, -0.7, -0.4, q + 0.7, 0.7, h + 1.4, mat, { bevel: 0.3 }); m.push().rotZ(open); m.detail(() => { const n = Math.round(w / 1.6); for (let i = 0; i < n; i++) { const a = ((i + 0.5) * w) / n; m.box(a - 0.45, 0, 0.8, a + 0.45, 0.24, h - 0.4 + Math.sin((i / (n - 1)) * Math.PI) * 0.9, mat); } for (const q of [2, h - 1.8]) m.box(0, -0.3, q - 0.35, w, 0, q + 0.35, mat); m.beam([0.4, -0.15, 2], [w - 0.4, -0.15, h - 1.8], 0.6, 0.24, mat); }); m.core(() => m.box(0, 0, 0.8, w, 0.24, h, mat)); m.pop(); });

// ---------------------------------------------------------------- garden and street
const LEAF = (c) => foliage(c, { size: 0.8 });
// Clipped hedge between two points; or a round bush.
export function hedge(m, a, b, { wide = 4.8, h = 9.6, c = 'leaf:3.6', z = 0 } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => { m.sway(0.05); const w = wide / 2, n = Math.max(2, Math.round(l / 9)), ring = (x, k) => { const q = 0.92 + hash(Math.round(x * 3), 5, k) * 0.14; return [[x, -w * q, 0], [x, -w * 1.06 * q, h * 0.5], [x, -w * 0.8 * q, h * (0.92 + 0.06 * q)], [x, w * 0.8 * q, h * (0.92 + 0.06 * q)], [x, w * 1.06 * q, h * 0.5], [x, w * q, 0]]; }; m.loft(Array.from({ length: n + 1 }, (_, i) => ring((l * i) / n, 1)), LEAF(c), { crease: 70 }); m.sway(0); });
}
export function bush(m, x, y, { r = 4, h = r * 1.7, c = 'leaf:3.8', z = 0, seed = 1, flowers } = {}) {
    const mat = flowers ? foliage(c, { size: 0.8, blossom: flowers, share: 0.3 }) : LEAF(c), part = (px, py, pz, R, H, n) => m.push().move(px, py, pz).rotZ(hash(Math.round(px * 9), Math.round(py * 9), seed) * 6).lathe(0, 0, [[R * 0.55, 0], [R, H * 0.36], [R * 0.86, H * 0.7], [R * 0.4, H * 0.95], [0, H]], mat, { n, bottom: null, open: true, smooth: true }).pop();
    m.sway(0.12);
    m.lump([x, y, z + h * 0.45], [r * 1.2, r * 1.2, h * 0.7], () => m.level(() => part(x, y, z, r, h, 7), () => { part(x, y, z, r * 0.86, h, 9); for (let i = 0; i < 4; i++) { const a = (TAU * (i + hash(i, seed, 3))) / 4; part(x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a), z, r * 0.6, h * (0.55 + 0.25 * hash(i, seed, 4)), 7); } }));
    return m.sway(0);
}
// Tree with trunk, branches and a crown of leaves; h = height (36 to 96), r = radius of the crown, fruit = colour of apples or blossoms in it.
export function tree(m, x, y, { h = 60, r = 16, c = 'leaf:3.8', light = 'leaf:4.7', z = 0, seed = 2, bark = wood('wood:3'), fruit, share = 0.1, lumps = r < 9 ? 5 : r < 14 ? 7 : 10 } = {}) {
    const top = h * 0.36, mid = z + h - top, thick = clamp(h / 40, 0.7, 1.6);
    m.core(() => m.cyl(x, y, z - 0.4, mid, 1.6 * thick, 0.7 * thick, bark, { n: 5 }));
    m.detail(() => m.round(1.6 * thick, (n) => m.lathe(x, y, [[2.3 * thick, z - 0.4], [1.5 * thick, z + 1.6], [1.15 * thick, z + h * 0.32], [0.6 * thick, mid]], bark, { n: Math.max(5, Math.min(n, 9)), smooth: true })));
    m.detail(() => { for (let i = 0; i < 4; i++) { const a = (TAU * (i + hash(i, seed, 8) * 0.6)) / 4, q = z + h * (0.3 + 0.05 * i); m.rod([x, y, q], [x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a), q + h * 0.17], 0.5 * thick, bark, { n: 4, r1: 0.22 }); } });
    const more = fruit ? { blossom: fruit, share } : {}, leaf = foliage(c, { size: 1.1 }), shell = foliage(light, { size: 1.1, cover: 0.5, open: true, ...more });
    return crown(m, [x, y, mid], [r, r, top], { leaf, shell, lumps, thick: clamp(r * 0.12, 0.9, 1.6), size: 0.52, seed, wind: 0.3 });
}
// Bicycle, 14 long, along x; lean = it leans to -y (against a wall there).
export function bicycle(m, x, y, z = 0, { turn = 0, lean = 0.16, c = 'teal:3.6' } = {}) {
    return stand(m, x, y, z, turn, () => m.detail(() => {
        const mat = plate(c), R = 2.7, rod = (a, b, r = 0.14, q = mat) => m.rod([a[0], 0, a[1]], [b[0], 0, b[1]], r, q, { n: 4 }), A = [-4.3, R], B = [4.3, R], T = [-1.6, 6.6], P = [-0.6, 2.4], H = [3, 7.4], G = [3.3, 6.4];
        m.push().rotX(lean);
        for (const [q] of [A, B]) { m.push().move(q, 0, R).rotX(TAU / 4); m.level(() => m.torus(0, 0, 0, R - 0.15, 0.16, MAT.rubber, { n: 12, k: 3 }), () => m.torus(0, 0, 0, R - 0.15, 0.16, MAT.rubber, { n: 20, k: 4 })); m.cyl(0, 0, -0.3, 0.3, 0.22, 0.22, MAT.zinc, { n: 6 }); m.fine(() => { for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8; m.rod([0, 0, 0], [(R - 0.2) * Math.cos(a), (R - 0.2) * Math.sin(a), 0], 0.05, MAT.zinc, { n: 3 }); } }); m.pop(); }
        rod(A, P); rod(A, T); rod(P, T); rod(P, G); rod(T, G); rod(G, B); rod(G, H, 0.12); rod(T, [-1.75, 7.5], 0.12);
        m.box(-3, -0.55, 7.5, -0.6, 0.55, 7.95, MAT.black, { bevel: 0.2 }); m.rod([2.6, -2.1, 7.7], [3, 0, 7.5], 0.13, MAT.zinc, { n: 4 }); m.rod([3, 0, 7.5], [2.6, 2.1, 7.7], 0.13, MAT.zinc, { n: 4 });
        m.fine(() => { m.box(3.2, -0.4, 6.6, 3.7, 0.4, 7.3, MAT.chrome); m.box(-6.2, -0.7, 5.9, -2.4, 0.7, 6.1, MAT.zinc); m.push().move(-0.6, 0.3, 2.4).rotX(TAU / 4).torus(0, 0, 0, 0.8, 0.1, MAT.zinc, { n: 10, k: 3 }).pop(); for (const s of [-1, 1]) { m.rod([-0.6, 0, 2.4], [-0.6, s * 0.5, 2.4 - s * 1.4], 0.1, MAT.zinc, { n: 3 }); m.box(-0.85, s > 0 ? 0.42 : -1.2, 2.3 - s * 1.4, -0.35, s > 0 ? 1.2 : -0.42, 2.5 - s * 1.4, MAT.black); } });
        m.pop();
    }));
}
// Blanket or carpet that hangs out of a window to air, in the frame of the opening (as windowIn), x0 to x1.
export const blanket = (m, x0, x1, { long = 6, mat = cloth('olive:4.2') } = {}) => m.detail(() => { const row = (y, z, k) => Array.from({ length: 5 }, (_, i) => [x0 + ((x1 - x0) * i) / 4, y + (i & 1 ? k : -k), z]); m.skin([row(-0.5, 0.35, 0), row(0.85, 0.3, 0.05), row(1.1, -0.4, 0.1), row(1.05, -long, 0.22)], mat, { closed: false, crease: 50 }); });
// Row of whitewashed stones along points [x, y]: the pride of every barracks yard, the border of a bed. closed = all round.
export function stoneRow(m, points, z = 0, { r = 0.95, step = 2.5, mat = M.paint('white:5.4', { kind: 'masonry', surface: 'stone', edge: 0.4 }), closed = false } = {}) {
    const list = closed ? [...points, points[0]] : points, d = dice(m, `stones ${points[0]}`);
    return m.detail(() => list.slice(1).forEach((b, i) => { const a = list[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step)); for (let k = i || closed ? 1 : 0; k <= n; k++) { const q = r * d(0.8, 1.15); m.push().move(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, z - 0.1).rotZ(d(0, 6)).scale(1, d(0.75, 0.95), 1); m.level(() => m.lathe(0, 0, [[q * 0.9, 0], [q, q * 0.45], [q * 0.55, q * 0.95]], mat, { n: 5, smooth: true }), () => m.lathe(0, 0, [[q * 0.85, 0], [q, q * 0.35], [q * 0.82, q * 0.8], [q * 0.35, q * 1.02]], mat, { n: 8, smooth: true })); m.pop(); } }));
}
// Notice board on a wall or on two posts (posts = height of the ground below, in the frame of a wall or of stand()): sheets of paper under a small roof.
export const noticeBoard = (m, x, z, { w = 8, h = 6, posts } = {}) => m.detail(() => {
    m.box(x - w / 2, -0.1, z, x + w / 2, 0.4, z + h, MAT.oak); m.box(x - w / 2 - 0.4, -0.1, z + h, x + w / 2 + 0.4, 1.4, z + h + 0.4, MAT.oak); const d = dice(m, `notice ${x} ${z}`);
    for (const [a, b, c, e, k] of [[0.08, 0.5, 0.34, 0.92, 'white:6.2'], [0.4, 0.3, 0.62, 0.7, 'gold:5.4'], [0.68, 0.46, 0.92, 0.9, 'white:5.8'], [0.1, 0.12, 0.34, 0.42, 'team:4.6'], [0.67, 0.1, 0.9, 0.38, 'white:6.2']]) m.box(x - w / 2 + a * w, 0.4, z + b * h + d(-0.2, 0.2), x - w / 2 + c * w, 0.5, z + e * h, cloth(k));
    if (posts !== undefined) for (const s of [-1, 1]) m.box(x + s * (w / 2 - 0.5) - 0.35, -0.6, posts - 0.3, x + s * (w / 2 - 0.5) + 0.35, -0.1, z + h, MAT.oak);
});
// Bed of earth with a border and rows of plants: 'red:4.6' flowers, 'cabbage', 'beans' (on poles), 'herbs'.
export function bed(m, [x0, y0, x1, y1], rows = ['cabbage', 'red:4.6', 'beans'], { z = 0, border = MAT.oak, h = 1.2 } = {}) {
    const d = dice(m, `bed ${x0} ${y0}`); if (border) ring(m, [x0 + 0.4, y0 + 0.4, x1 - 0.4, y1 - 0.4], z - 0.4, h + 0.4, 0.4, 0, border, { inside: false });
    if (border) m.poly([[x0 + 0.4, y0 + 0.4, z + h - 0.2], [x1 - 0.4, y0 + 0.4, z + h - 0.2], [x1 - 0.4, y1 - 0.4, z + h - 0.2], [x0 + 0.4, y1 - 0.4, z + h - 0.2]], [0, 0, 1], MAT.earth); else m.box(x0, y0, z - 0.4, x1, y1, z + h - 0.2, MAT.earth);
    // After a hit some of the plants lie flat.
    return m.detail(() => rows.forEach((kind, i) => { const y = y0 + ((y1 - y0) * (i + 0.5)) / rows.length, q = z + h - 0.2, tall = kind === 'beans', p = kind === 'cabbage' ? 3 : 2.2, n = Math.max(1, Math.floor((x1 - x0 - 2) / p)); for (let k = 0; k < n; k++) { const x = x0 + 1 + ((k + 0.5) * (x1 - x0 - 2)) / n; if (m.damaged && hash(k, i, Math.round(x0)) < 0.35) continue; if (tall) { m.rod([x, y, q], [x, y, q + 9], 0.12, MAT.pine, { n: 3 }); blossoms(m, x, y, q, 0.9, d(6, 8.6), 'leaf:5', d); } else if (kind === 'cabbage') m.push().move(x, y, q).rotZ(d(0, 6)).lathe(0, 0, [[0.5, 0], [1.2, 0.7], [0.8, 1.3], [0, 1.5]], LEAF('field:5'), { n: 6, bottom: null, open: true, smooth: true }).pop(); else blossoms(m, x, y, q, 1, d(1.6, 2.6), kind === 'herbs' ? 'field:5.4' : kind, d); } }));
}
export const bench = (m, x, y, z = 0, { turn = 0, l = 14.4, mat = MAT.oak, iron = MAT.iron } = {}) => stand(m, x, y, z, turn, () => { m.detail(() => { for (const s of [-1, 1]) { const q = s * (l / 2 - 1.6); m.box(q - 0.25, -1.6, 0, q + 0.25, 1.6, 3.3, iron); m.beam([q, -1.4, 3.2], [q, -2.2, 6.8], 0.5, 0.4, iron); } }); m.level(() => { m.box(-l / 2, -1.7, 3.3, l / 2, 1.8, 3.6, mat); m.beam([-l / 2, -1.9, 5.7], [l / 2, -1.9, 5.7], 0.3, 2, mat); }, () => { for (const q of [-1.6, -0.4, 0.8]) m.box(-l / 2, q, 3.3, l / 2, q + 1, 3.6, mat); for (const q of [4.6, 6]) m.box(-l / 2, -1.9 - (q - 4.6) * 0.2, q, l / 2, -1.6 - (q - 4.6) * 0.2, q + 1, mat); }); });
export const bin = (m, x, y, z = 0, { turn = 0, c = 'field:3', wheels = true } = {}) => stand(m, x, y, z, turn, () => { const mat = plate(c, { kind: 'none', surface: 'none' }); const body = (low) => m.prism([[-2, -2.2], [2, -2.2], [2, 2.2], [-2, 2.2]], low, 7.6, mat, { taper: 1.16 }); m.level(() => body(0), () => body(wheels ? 0.6 : 0)); m.box(-2.5, -2.7, 7.6, 2.5, 2.9, 8.2, mat, { bevel: 0.25 }); m.fine(() => { m.rod([-2, -3, 7.4], [2, -3, 7.4], 0.2, mat, { n: 5 }); if (wheels) for (const s of [-1, 1]) { m.push().move(s * 1.8, -2.2, 0.9).rotY(TAU / 4); m.cyl(0, 0, -0.3, 0.3, 0.9, 0.9, MAT.rubber, { n: 9 }); m.pop(); } }); });
export const letterBox = (m, x, y, { z = 0, turn = 0, c = 'red:4.2', h = 9 } = {}) => stand(m, x, y, z, turn, () => { m.box(-0.4, -0.4, -0.4, 0.4, 0.4, h, MAT.oak); m.core(() => m.box(-1.5, -1.2, h, 1.5, 1.4, h + 2.6, plate(c))); m.detail(() => { m.box(-1.5, -1.2, h, 1.5, 1.4, h + 2.6, plate(c), { bevel: 0.3 }); m.box(-1, 1.4, h + 1.5, 1, 1.5, h + 1.8, MAT.black); m.box(-1.2, 1.4, h + 0.3, 1.2, 1.5, h + 1.2, plate(c)); m.box(1.5, 0, h + 1, 1.62, 0.3, h + 3.2, plate('gold:4.8')); }); });
export const hydrant = (m, x, y, z = 0, { c = 'red:4.2' } = {}) => { const mat = plate(c); m.core(() => m.lathe(x, y, [[1.1, z], [1.1, z + 5], [0.3, z + 6.4]], mat, { n: 5 })); return m.detail(() => { m.level(() => m.lathe(x, y, [[1.5, z], [1, z + 0.7], [1, z + 4.4], [1.25, z + 4.5], [0.3, z + 6.4]], mat, { n: 7 }), () => m.lathe(x, y, [[1.5, z], [1.5, z + 0.5], [1, z + 0.7], [1, z + 4.4], [1.25, z + 4.5], [1.2, z + 5], [0.6, z + 5.9], [0.3, z + 6.4]], mat, { n: 9 })); m.push().move(x, y, z + 3.4).rotX(TAU / 4).cyl(0, 0, -1.7, 1.7, 0.55, 0.55, mat, { n: 7 }).pop(); m.push().move(x, y, z + 3).rotY(TAU / 4).cyl(0, 0, 0, 1.8, 0.7, 0.7, mat, { n: 7 }).pop(); }); };
// Washing between two posts; laundry is moved by the wind.
export function washLine(m, a, b, { z = 0, h = 15, items = 5, poles = true } = {}) {
    const d = dice(m, `wash ${a}`), l = Math.hypot(b[0] - a[0], b[1] - a[1]), P = (t, q) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, q], u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    if (poles) for (const p of [a, b]) { m.box(p[0] - 0.4, p[1] - 0.4, z - 0.4, p[0] + 0.4, p[1] + 0.4, z + h, MAT.oak); m.detail(() => m.box(p[0] - u[1] * 2 - 0.3, p[1] - u[0] * 2 - 0.3, z + h - 1, p[0] + u[1] * 2 + 0.3, p[1] + u[0] * 2 + 0.3, z + h - 0.4, MAT.oak)); }
    return m.detail(() => { m.cable(P(0, z + h - 0.6), P(1, z + h - 0.6), 0.8, 0.06, cloth('white:5.4'), { n: 3 }); for (let i = 0; i < items; i++) { const w = Math.min(d(3, 5), (l / items) * 0.9) / l, t = (i + 0.5) / items - w / 2, top = z + h - 0.7 - 3.2 * t * (1 - t), hh = d(4, 8), before = m.wind; m.wind = (x, y, q) => clamp((top - q) / 14) * 0.9; m.skin([0, 1].map((k) => Array.from({ length: 4 }, (_, j) => { const p = P(t + (w * j) / 3, top - (1 - k) * hh); return [p[0] - u[1] * (j & 1 ? 0.2 : -0.2) * (1 - k), p[1] + u[0] * (j & 1 ? 0.2 : -0.2) * (1 - k), p[2]]; })), cloth(d.pick(['white:6', 'teal:4.6', 'red:4.6', 'gold:5', 'white:5.6'])), { closed: false, crease: 50 }); m.wind = before; } });
}
export const barrel = (m, x, y, z = 0, { r = 2.6, h = 8 } = {}) => { m.core(() => m.cyl(x, y, z, z + h, r * 0.94, r * 0.94, MAT.oak, { n: 6 })); m.detail(() => m.round(r, (n) => m.lathe(x, y, [[r * 0.86, z], [r, z + h * 0.5], [r * 0.86, z + h], [r * 0.76, z + h], [r * 0.76, z + h - 0.6]], MAT.oak, { n, smooth: true, top: M.dark('glass:2.6') }))); return m.detail(() => m.round(r, (n) => { for (const [q, k] of [[0.1, 0.9], [0.32, 0.98], [0.66, 0.98], [0.88, 0.9]]) m.cyl(x, y, z + h * q, z + h * q + 0.4, r * k + 0.12, r * k + 0.12, MAT.iron, { n }); })); };
// Stack of logs between two pairs of stakes, l along x. Below the fine level the ends of the logs are painted.
const logEnds = (r) => once(`logends ${r}`, () => M.make((o, s, t) => { const row = Math.floor(t / (r * 1.74)), u = M.mod(s + (row & 1) * r, r * 2) - r, v = t - row * r * 1.74 - r, q = Math.hypot(u, v) / r; M.set(o, q > 1 ? 'wood:1.6' : q > 0.84 ? 'wood:3.2' : 'timber:5', 1 + (M.H(s / (r * 2), row, 7) - 0.5) * 0.3); }, { kind: 'wood', surface: 'none', edge: 0 }));
export const logs = (m, x, y, z = 0, { turn = 0, l = 7, rows = 4, n = 7, r = 0.8 } = {}) => stand(m, x, y, z, turn, () => { const d = dice(m, `logs ${x}`), H = r * (2 + (rows - 1) * 1.74); m.with('until', 1, () => { m.box(-l / 2, -(n * r), 0, l / 2, n * r, H, MAT.oak, { skip: '-x +x' }); m.texels(5, () => { for (const s of [-1, 1]) m.poly([[s * l / 2, -(n * r), 0], [s * l / 2, n * r, 0], [s * l / 2, n * r, H], [s * l / 2, -(n * r), H]], [s, 0, 0], logEnds(r)); }); }); m.fine(() => { for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j & 1); i++) { const c = [(i - (n - 1 - (j & 1)) / 2) * r * 2, r + j * r * 1.74], R = r * d(0.93, 1.03); m.push().move(-l / 2 + d(-0.3, 0.3), c[0], c[1]).rotY(TAU / 4); m.cyl(0, 0, 0, l, R, R, wood('wood:3.2'), { n: 6, top: wood('timber:5'), bottom: wood('timber:5') }); m.pop(); } }); m.detail(() => { for (const a of [-l * 0.3, l * 0.3]) for (const s of [-1, 1]) m.box(a - 0.25, s * (n * r + 0.4) - 0.25, 0, a + 0.25, s * (n * r + 0.4) + 0.25, rows * r * 1.8 + 1, MAT.oak); }); });
// Sign on two posts, reading to +y of its frame; w x h = board, up = height of its lower edge.
export const signpost = (m, x, y, text, { z = 0, turn = 0, w = 10, h = 4, up = 9, ink, ground } = {}) => stand(m, x, y, z, turn, () => { for (const s of [-1, 1]) m.box(s * w * 0.36 - 0.25, -0.5, -0.4, s * w * 0.36 + 0.25, 0, up + h, MAT.steelDark); m.core(() => m.box(-w / 2, 0, up, w / 2, 0.3, up + h, MAT.steelDark)); sign(m, -w / 2, up, w / 2, up + h, text, { ink, ground }); });
