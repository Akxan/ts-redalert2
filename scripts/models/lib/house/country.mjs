// Houses of the country: half-timbering, jetties, climbing plants, sundial; what stands in their gardens.
import { M, MAT, TAU, canvas, clamp, cloth, dice, hash, isTorn, noise3, onWall, once, plate, post, ring, sideOf, spanOf, stand, wood } from './base.mjs';
import { foliage } from '../leaves.mjs';
import { blossoms } from './small.mjs';

MAT.beam = wood('wood:3.1');
// ---------------------------------------------------------------- timber
// Straight timber in the frame of a wall from (x0, z0) to (x1, z1), its front at y = out.
const lean = (m, x0, z0, x1, z1, wide, out, mat) => { const l = Math.hypot(x1 - x0, z1 - z0); m.push().move(x0, 0, z0).rotY(-Math.atan2(z1 - z0, x1 - x0)); m.box(0, -0.1, -wide / 2, l, out, wide / 2, mat, { skip: '-y -x +x' }); return m.pop(); };
// Half-timbering on one storey of storeys(): sill and plate, posts at the corners and beside every opening, rails, braces, wooden pegs. Torn like the walls.
//   house = what storeys() has returned, level = its storey, sides = 'S E N W'; out = how proud sill and plate are, wide = width of the posts
//   field = widest field without a post; pattern = 'cross' 'brace' 'plain' for the fields without a window, or a function (side, x) that says it for the
//   field around x ('rise' 'fall' = one brace up or down along x, 'free' = no timber in it); under = 'cross' 'post' 'plain', the same for the fields below the windows
export function timbers(m, house, level = 0, { mat = MAT.beam, out = 0.6, wide = 1.4, sides = 'S E N W', field = 13, pattern = 'brace', under = 'cross' } = {}) {
    const z0 = house.z0 + house.levels.slice(0, level).reduce((a, b) => a + b, 0), z1 = z0 + house.levels[level], thick = 1.7, rail = wide * 0.8, named = (p, ...at) => (typeof p === 'function' ? p(...at) ?? 'plain' : p);
    const into = 0.3;
    for (const side of sides.split(' ').map(sideOf)) onWall(m, side, house.rect, 0, 0, () => {
        // Each kind of timber lies a little behind the one that carries it, and its ends run into that. The timbers of the long sides reach around the
        // corners of the house, those of the others end behind them.
        const long = side[1] === 'y', [SILL, POST, RAIL, BRACE] = [0, 0.1, 0.2, 0.3].map((d) => out - d - (long ? 0 : 0.1)), past = (y) => (long ? y : -0.2), DEEP = long ? 0.5 : 0.1;
        const [a0, a1] = spanOf(side, house.rect), holes = house.openings.filter((o) => o.side === side && o.level === level).sort((p, q) => p.a - q.a), sill = holes.find((o) => 'wWlp'.includes(o.letter))?.z ?? z0 + 7.2;
        // A timber along x or z with its front at y, in one piece or in what the breach has left of it.
        const timber = (x0, q0, x1, q1, y, deep = 0.1) => {
            const flat = x1 - x0 > q1 - q0, l = flat ? x1 - x0 : q1 - q0, n = m.damaged ? Math.max(1, Math.round(l / 2.2)) : 1, gone = (i) => i >= n || (m.damaged && isTorn(m, flat ? x0 + (l * (i + 0.5)) / n : (x0 + x1) / 2, 0, flat ? (q0 + q1) / 2 : q0 + (l * (i + 0.5)) / n, hash(i, Math.round(x0 * 7), 5) - 0.4));
            for (let i = 0, from = null; i <= n; i++) {
                if (!gone(i)) { from ??= i; continue; }
                if (from === null) continue;
                const [u0, v0, u1, v1] = flat ? [x0 + (l * from) / n, q0, x0 + (l * i) / n, q1] : [x0, q0 + (l * from) / n, x1, q0 + (l * i) / n];
                m.box(u0, -deep, v0, u1, y, v1, mat, { skip: '-y' });
                from = null;
            }
        };
        const whole = (...at) => at.every(([x, z]) => !isTorn(m, x, 0, z, 0.6)), beam = (x0, q0, x1, q1, y = BRACE) => { if (whole([x0, q0], [(x0 + x1) / 2, (q0 + q1) / 2], [x1, q1])) lean(m, x0, q0, x1, q1, rail, y, mat); };
        const cross = (x0, q0, x1, q1) => { beam(x0 - into, q0 - into, x1 + into, q1 + into); beam(x0 - into, q1 + into, x1 + into, q0 - into, BRACE - 0.1); };
        // Sill, which doors interrupt, and plate.
        let from = a0 - past(SILL);
        for (const o of [...holes.filter((q) => q.z < z0 + thick), { a: a1 + past(SILL), w: 0 }]) { if (o.a - from > 0.4) timber(from, z0 - 0.3, o.a, z0 + thick, SILL, DEEP); from = o.a + o.w; }
        timber(a0 - past(SILL), z1 - thick, a1 + past(SILL), z1, SILL, DEEP);
        // Posts: where two windows are close they share one.
        const raw = [[a0 - past(POST), a0 + wide], ...holes.flatMap((o) => [[o.a - wide, o.a - 0.1], [o.a + o.w + 0.1, o.a + o.w + wide]]), [a1 - wide, a1 + past(POST)]].sort((p, q) => p[0] - q[0]), posts = [];
        for (const [a, b] of raw) { const last = posts.at(-1); if (last && a < last[1] + 0.8) last[1] = Math.max(last[1], b); else posts.push([a, b]); }
        for (let i = 0; i + 1 < posts.length; i++) {
            const [x0, x1] = [posts[i][1], posts[i + 1][0]], g = x1 - x0, k = Math.ceil((g + wide) / (field + wide));
            if (k > 1 && !holes.some((o) => o.a > x0 - 0.5 && o.a < x1)) { const p = (g + wide) / k; posts.splice(i + 1, 0, ...Array.from({ length: k - 1 }, (_, j) => [x0 + (j + 1) * p - wide, x0 + (j + 1) * p])); i += k - 1; }
        }
        for (const [i, [a, b]] of posts.entries()) { const post = (deep) => timber(a, z0 + thick - into, b, z1 - thick + into, POST, deep); if (i && i + 1 < posts.length) m.detail(() => post(0.1)); else post(DEEP); }
        m.detail(() => {
            for (let i = 0; i + 1 < posts.length; i++) {
                const [x0, x1] = [posts[i][1], posts[i + 1][0]], g = x1 - x0, mid = (x0 + x1) / 2, o = holes.find((q) => q.a > x0 - 0.5 && q.a < x1), low = z0 + thick, high = z1 - thick, along = (z) => timber(x0 - into, z, x1 + into, z + rail, RAIL);
                if (g < 0.8) continue;
                if (o) {
                    const top = o.z - rail - 0.1, p = named(under, side, mid);
                    if (o.z - low > 2.4) { along(top); if (top - low > 1.6) { if (p === 'cross') cross(x0, low, x1, top); else if (p === 'post') timber(mid - rail / 2, low - into, mid + rail / 2, top + into, BRACE); } }
                    if (high - o.z - o.h > 1.4) along(o.z + o.h + 0.1);
                    continue;
                }
                const p = g < 3 ? 'plain' : named(pattern, side, mid);
                if (p === 'free') continue;
                along(sill - rail - 0.1);
                if (p === 'cross') { cross(x0, sill, x1, high); if (sill - rail - low > 1.7) cross(x0, low, x1, sill - rail - 0.1); }
                else if (p !== 'plain') { const left = p === 'brace' ? i * 2 < posts.length - 1 : p === 'fall'; beam(left ? x1 + into : x0 - into, low - into, left ? x0 - into : x1 + into, high - (high - low) * 0.2); }
            }
        });
        if (!m.damaged) m.fine(() => { for (const [a, b] of posts) for (const z of [z0 + 0.8, z0 + thick + 0.9, z1 - thick - 0.9, z1 - 0.8]) { const on = z > z0 + thick && z < z1 - thick, y = (on ? POST : SILL) + 0.1, x = clamp((a + b) / 2, a0 + 0.8, a1 - 0.8) + (on ? 0.3 : -0.3); if (!holes.some((o) => x > o.a && x < o.a + o.w && z < o.z + o.h && z > o.z)) m.poly([[x - 0.17, y, z - 0.17], [x + 0.17, y, z - 0.17], [x + 0.17, y, z + 0.17], [x - 0.17, y, z + 0.17]], [0, 1, 0], MAT.board); } });
    });
    return m;
}
// Overhang of an upper storey: rect = walls below, z = floor above, over = how far the upper walls stand out. Joist ends and a board below them.
export function jetty(m, rect, z, over = 1.6, { mat = MAT.beam, sides = 'S N', every = 5.6 } = {}) {
    ring(m, rect, z - 0.9, 0.7, over - 0.1, 0.3, mat);
    return m.detail(() => { for (const side of sides.split(' ')) { const [a0, a1] = spanOf(side, rect), n = Math.max(2, Math.round((a1 - a0 - 2) / every)); onWall(m, side, rect, 0, z, () => { for (let i = 0; i <= n; i++) { const x = a0 + 1 + ((a1 - a0 - 2) * i) / n; if (!isTorn(m, x, 0, -1)) m.extrude('x', [[-0.1, -0.8], [over - 0.2, -0.8], [over - 0.2, -1.5], [over - 0.8, -2.4], [-0.1, -2.4]], x - 0.7, x + 0.7, mat); } }); } });
}
// Sundial painted on a wall that faces south, r = radius, with its rod.
export function sundial(m, x, z, r = 3, { ink = MAT.beam, ground = once('sundial', () => M.paint('cream:5.6', { kind: 'masonry', surface: 'plaster', edge: 0 })) } = {}) {
    const at = (q, a, y) => [x + q * Math.cos(a), y, z + q * Math.sin(a)], n = 10, from = -Math.PI - 0.1, to = 0.1;
    return m.detail(() => m.texels(5, () => {
        for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n; m.poly([[x, 0.1, z], at(r, a, 0.1), at(r, b, 0.1)], [0, 1, 0], ground); m.poly([at(r, a, 0.1), at(r * 1.1, a, 0.1), at(r * 1.1, b, 0.1), at(r, b, 0.1)], [0, 1, 0], ink); }
        for (let i = 0; i <= 12; i++) { const a = -Math.PI + (Math.PI * i) / 12, w = i % 3 ? 0.05 : 0.09, c = Math.sin(a) * w, s = Math.cos(a) * w, p = at(r * (i % 3 ? 0.72 : 0.56), a, 0.2), q = at(r * 0.94, a, 0.2); m.poly([[p[0] - c, 0.2, p[2] + s], [p[0] + c, 0.2, p[2] - s], [q[0] + c, 0.2, q[2] - s], [q[0] - c, 0.2, q[2] + s]], [0, 1, 0], ink); }
        m.rod([x, 0, z + 0.2], [x, r * 0.5, z - r * 0.4], 0.12, MAT.iron, { n: 4, r1: 0.05 });
    }));
}

// ---------------------------------------------------------------- plants
// Climbing plant in the frame of a wall: it grows from (x, z0) about h high and covers a strip w wide, every shoot has its own height.
//   flowers = 'ramp:tone', trellis = laths behind it, holes = rectangles [x0, z0, x1, z1] that it leaves free (windows)
export function ivy(m, x, z0, { w = 14, h = 26, c = 'leaf:4.2', flowers, trellis = false, holes = [], seed = 1 } = {}) {
    const more = { size: 0.8, blossom: flowers, share: 0.3 }, mat = foliage(c, more), rim = foliage(c, { ...more, cover: 0.5, open: true });
    const cols = Math.max(3, Math.round(w / 2.4)), p = w / cols, step = 2.6, n = (a, b, s) => noise3(a * 0.37 + 5, b * 0.37, seed * 7 + s), high = Array.from({ length: cols }, (_, j) => h * (0.42 + 0.58 * Math.sin(((j + 0.5) / cols) * Math.PI) ** 0.7) * (0.72 + 0.5 * hash(j, seed, 3)));
    if (trellis) m.detail(() => { for (let i = 0; i <= 4; i++) m.box(x - w * 0.36 + w * 0.18 * i - 0.15, -0.1, z0, x - w * 0.36 + w * 0.18 * i + 0.15, 0.25, z0 + h * 0.86, MAT.board, { skip: '-y' }); for (let z = z0 + 3; z < z0 + h * 0.86; z += 4) m.box(x - w * 0.4, 0.2, z - 0.15, x + w * 0.4, 0.4, z + 0.15, MAT.board); });
    const free = (X, Z) => !holes.some(([a, b, c0, d]) => X > a - 0.4 && X < c0 + 0.4 && Z > b - 0.4 && Z < d + 0.4) && !isTorn(m, X, 0, Z, 1.4), there = (j, i) => j >= 0 && j < cols && (i + 0.4) * step < high[j] && free(x - w / 2 + (j + 0.5) * p, z0 + (i + 0.5) * step);
    const at = (j, i) => { const inside = there(j, i) && there(j - 1, i) && there(j, i - 1) && there(j - 1, i - 1); return [x - w / 2 + j * p + (n(j * 3, i * 3, 2) - 0.5) * 1.4, i === 0 ? 0.5 : inside ? 0.6 + n(j * 2.4, i * 2.4, 4) * 1.4 : 0.14, z0 + i * step + (i ? (n(j, i * 3, 3) - 0.5) * 1.5 : -0.2)]; };
    m.detail(() => { m.pipe([[x, 0.4, z0 - 0.3], [x + 0.4, 0.3, z0 + h * 0.2]], 0.3, wood('wood:3'), { n: 4, r1: 0.14 }); });
    m.sway(0.04);
    for (let j = 0; j < cols; j++) for (let i = 0; (i + 0.4) * step < high[j]; i++) if (there(j, i)) m.skin([[at(j, i), at(j + 1, i)], [at(j, i + 1), at(j + 1, i + 1)]], there(j - 1, i) && there(j + 1, i) && there(j, i + 1) ? mat : rim, { closed: false, crease: 70, flip: false });
    return m.sway(0);
}
// Clay pot with a plant: 'red:4.6' flowers of that colour, 'bush' = clipped ball, 'herbs'.
export const pot = (m, x, y, z = 0, { r = 1.5, plant = 'red:4.6', c = 'terracotta:4.4' } = {}) => m.detail(() => {
    const clay = once(`pot ${c}`, () => M.paint(c, { kind: 'masonry', surface: 'none', edge: 0.7 })), h = r * 1.5, leaf = foliage('leaf:3.8', { size: 0.6 });
    m.level(() => m.cyl(x, y, z, z + h, r * 0.7, r * 1.05, clay, { n: 6, top: MAT.earth }), () => m.lathe(x, y, [[r * 0.66, z], [r * 0.94, z + h * 0.8], [r * 1.08, z + h * 0.8], [r * 1.08, z + h], [r * 0.92, z + h]], clay, { n: 11, top: MAT.earth }));
    m.sway(0.05);
    if (plant === 'bush') { m.rod([x, y, z + h], [x, y, z + h + r], 0.18, MAT.oak, { n: 4 }); m.level(() => m.ball(x, y, z + h + r * 1.7, r * 1.25, leaf, { n: 6, rows: 3 }), () => m.ball(x, y, z + h + r * 1.7, r * 1.25, leaf, { n: 11, rows: 6 })); }
    else blossoms(m, x, y, z + h - 0.1, r * 1.15, r * 1.7, plant === 'herbs' ? 'field:5.4' : plant, dice(m, `pot ${x} ${y}`));
    m.sway(0);
});
// Clump of sunflowers, n of them around (x, y).
export function sunflowers(m, x, y, z = 0, { n = 5, h = 15, r = 3 } = {}) {
    const d = dice(m, `sun ${x} ${y}`), leaf = foliage('field:4.4', { size: 0.9, cover: 0.7 });
    m.sway(0.5);
    m.detail(() => { for (let i = 0; i < n; i++) {
        const a = d(0, TAU), q = r * Math.sqrt(d()), X = x + q * Math.cos(a), Y = y + q * Math.sin(a), H = h * d(0.75, 1.1), top = [X + 0.3, Y + 0.6, z + H];
        m.rod([X, Y, z - 0.2], top, 0.16, wood('field:3.6'), { n: 4 });
        for (const k of [0.35, 0.55, 0.72]) { const b = d(0, TAU), L = d(1.4, 2.2); m.sheer(() => m.poly([[X, Y, z + H * k], [X + L * Math.cos(b - 0.35), Y + L * Math.sin(b - 0.35), z + H * k + 0.5], [X + L * 1.5 * Math.cos(b), Y + L * 1.5 * Math.sin(b), z + H * k - 0.3], [X + L * Math.cos(b + 0.35), Y + L * Math.sin(b + 0.35), z + H * k + 0.5]], [0, 0, 1], leaf)); }
        m.push().move(...top).rotX(-TAU / 4 + 0.35).rotZ(d(-0.4, 0.4)); m.level(() => m.cyl(0, 0, 0, 0.25, 1.5, 1.2, M.paint('gold:5.4', { edge: 0 }), { n: 7, top: wood('wood:2.6') }), () => { m.lathe(0, 0, [[0.7, 0], [1.6, 0.35], [0.75, 0.4]], M.paint('gold:5.4', { edge: 0.5 }), { n: 11 }); m.cyl(0, 0, 0.3, 0.5, 0.8, 0.7, wood('wood:2.6'), { n: 9 }); }); m.pop();
    } });
    return m.sway(0);
}

// ---------------------------------------------------------------- garden
// Round table with chairs and a parasol. colours = two cloths of the parasol, null = none; chairs = their places in quarter turns.
export function gardenTable(m, x, y, z = 0, { r = 3.2, colours = ['red:4.4', 'white:6'], chairs = [0.6, 2.7], mat = plate('white:5.8'), h = 19 } = {}) {
    m.detail(() => { m.round(r, (n) => m.cyl(x, y, z + 5.5, z + 5.9, r, r, mat, { n })); post(m, x, y, z, z + 5.5, 0.3, mat); m.round(1.6, (n) => m.cyl(x, y, z, z + 0.4, 1.7, 1.5, mat, { n: Math.min(n, 10) })); });
    m.core(() => m.cyl(x, y, z, z + 5.9, r * 0.4, r, mat, { n: 6 }));
    m.fine(() => { m.lathe(x + 1.2, y + 0.8, [[0.5, z + 5.9], [0.75, z + 6.5], [0.4, z + 7.2], [0.5, z + 7.5]], MAT.ceramic, { n: 8 }); for (const [a, b] of [[-1.4, 0.8], [0.3, -1.6]]) { m.cyl(x + a, y + b, z + 5.9, z + 6, 0.65, 0.7, MAT.ceramic, { n: 8 }); m.cyl(x + a, y + b, z + 6, z + 6.6, 0.3, 0.36, MAT.ceramic, { n: 7 }); } });
    for (const q of chairs) stand(m, x, y, z, q, () => m.detail(() => { m.move(0, r + 1.6, 0); m.box(-1.6, -1.5, 3.3, 1.6, 1.5, 3.7, mat); for (const s of [-1.35, 1.35]) { m.rod([s, -1.3, 0], [s, -1.3, 3.4], 0.16, mat, { n: 4 }); m.rod([s, 1.7, 0], [s, 1.3, 7.4], 0.16, mat, { n: 4 }); } for (const k of [5, 6.2, 7.2]) m.box(-1.5, 1.25, k - 0.3, 1.5, 1.45, k + 0.3, mat); }));
    if (!colours) return m;
    const n = 8, R = r * 2, cloths = colours.map((c) => canvas(c)), rib = (k, q, Z) => { const a = (TAU * k) / n; return [x + q * Math.cos(a), y + q * Math.sin(a), Z]; };
    post(m, x, y, z + 5.9, z + h + 2.6, 0.26, wood('timber:4.6'));
    m.sway(0.1);
    const cover = (rows) => { for (let k = 0; k < n; k++) m.skin(rows.map(([q, Z]) => [rib(k, q, z + h + Z), rib(k + 1, q, z + h + Z)]), cloths[k % cloths.length], { closed: false, crease: 30 }); };
    m.core(() => cover([[R, -1.2], [0.05, 2.4]])); m.detail(() => cover([[R, -1.2], [R, 0], [R * 0.5, 1.7], [0.05, 2.4]]));
    m.sway(0);
    return m.fine(() => { for (let k = 0; k < n; k++) m.rod(rib(k, R * 0.96, z + h - 0.1), rib(k, 0.2, z + h - 2.4), 0.07, MAT.zinc, { n: 3 }); m.ball(x, y, z + h + 2.7, 0.35, MAT.brass, { n: 6, rows: 4 }); });
}
// Barrow with one wheel, its handles to -y; load = material of a heap in it.
export const wheelbarrow = (m, x, y, z = 0, { turn = 0, c = 'field:3.4', load = MAT.earth } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    m.loft([[[-1.6, -2, 2.6], [1.6, -2, 2.6], [1.3, 1.6, 2.6], [-1.3, 1.6, 2.6]], [[-2.4, -3, 5], [2.4, -3, 5], [1.9, 3.4, 5], [-1.9, 3.4, 5]]], plate(c), { crease: 1, end: load ?? MAT.void });
    if (load) m.skin([[[-2.2, -2.8, 4.9], [2.2, -2.8, 4.9]], [[-1.4, -1.2, 6.2], [1.5, -1, 6.1]], [[-1.2, 1, 6.3], [1.1, 1.2, 6]], [[-1.8, 3.2, 4.9], [1.8, 3.2, 4.9]]].map((r) => [[r[0][0] - 0, r[0][1], 4.9], ...r, [r[1][0], r[1][1], 4.9]]), load, { closed: false, crease: 60 });
    m.push().move(0, 4.4, 1.7).rotY(TAU / 4); m.round(1.7, (n) => { m.cyl(0, 0, -0.35, 0.35, 1.7, 1.7, MAT.rubber, { n }); m.cyl(0, 0, -0.42, 0.42, 0.8, 0.8, plate(c), { n: 8 }); }); m.pop();
    for (const s of [-1, 1]) { m.rod([s * 0.6, 4.4, 1.7], [s * 1.8, -2, 2.9], 0.2, MAT.oak, { n: 5 }); m.rod([s * 1.8, -2, 2.9], [s * 2, -6.4, 4.6], 0.22, MAT.oak, { n: 5 }); m.pipe([[s * 1.8, -1.6, 2.8], [s * 1.9, -2.4, 0.1], [s * 1.9, -3.4, 0.1], [s * 1.9, -3, 3]], 0.16, MAT.iron, { n: 4 }); }
}));
// Kennel with its opening to +y, bowl in front.
export const kennel = (m, x, y, z = 0, { turn = 0, wall = MAT.board, roof = canvas('red:3.6') } = {}) => stand(m, x, y, z, turn, () => {
    m.box(-3, -4, 0.3, 3, 3.6, 5, wall, { bottom: null }); m.extrude('y', [[-3, 5], [3, 5], [0, 7.6]], -4, 3.6, wall);
    for (const s of [-1, 1]) m.extrude('y', [[0, 7.7], [s * 3.9, 4.4], [s * 3.9, 4.8], [0, 8.2]], -4.5, 4.2, roof);
    m.detail(() => { m.poly([[-1.4, 3.7, 0.5], [1.4, 3.7, 0.5], [1.4, 3.7, 3.4], [0.8, 3.7, 4.4], [-0.8, 3.7, 4.4], [-1.4, 3.7, 3.4]], [0, 1, 0], MAT.void); m.box(-1.3, 3.5, 5.2, 1.3, 3.8, 6.1, wood('white:5.6')); m.round(1, (n) => m.lathe(2.2, 6.2, [[1, 0], [0.8, 0.7], [0.65, 0.7], [0.5, 0.2]], plate('steel:5'), { n: Math.min(n, 9) })); for (const s of [-2.6, 2.6]) for (const t of [-3.6, 3.2]) m.box(s - 0.3, t - 0.3, 0, s + 0.3, t + 0.3, 0.3, MAT.oak); });
});
// Swing between two trestles, along x.
export const swing = (m, x, y, z = 0, { turn = 0, w = 11, h = 17, mat = MAT.oak } = {}) => stand(m, x, y, z, turn, () => {
    m.beam([-w / 2 - 0.8, 0, z + h], [w / 2 + 0.8, 0, z + h], 0.8, 0.8, mat); for (const s of [-1, 1]) for (const t of [-1, 1]) m.beam([s * w / 2, t * 4.4, 0], [s * w / 2, 0, h], 0.7, 0.7, mat);
    m.detail(() => { for (const s of [-1, 1]) m.beam([s * w / 2, -2.6, h * 0.4], [s * w / 2, 2.6, h * 0.4], 0.5, 0.5, mat); const before = m.wind; m.wind = (px, py, pz) => clamp(1 - pz / h) * 0.7; for (const s of [-1.6, 1.6]) m.rod([s, 0, h], [s, 0.6, 4], 0.09, cloth('sand:4.6'), { n: 4 }); m.box(-2.1, -0.3, 3.7, 2.1, 1.5, 4.05, wood('red:4.2')); m.wind = before; });
});
// Draw well: ring of stones, roof on two posts, windlass and bucket.
export function well(m, x, y, z = 0, { r = 5, roof = MAT.tiles } = {}) {
    m.round(r, (n) => m.lathe(x, y, [[r, z - 1], [r, z + 6.4], [r + 0.4, z + 6.4], [r + 0.4, z + 7.2], [r - 1.6, z + 7.2], [r - 1.6, z + 2]], once('well', () => M.paint('stone:4.4', { kind: 'masonry', surface: 'stone' })), { n: Math.max(9, n), top: M.dark('glass:2.4') }));
    for (const s of [-1, 1]) { m.box(x + s * (r - 0.8) - 0.5, y - 0.5, z + 7, x + s * (r - 0.8) + 0.5, y + 0.5, z + 19, MAT.oak); m.extrude('x', [[y, z + 22], [y + s * (r + 1.4), z + 17.4], [y + s * (r + 1.4), z + 18.2], [y, z + 23]], x - r - 1.2, x + r + 1.2, roof, { end: MAT.trim }); }
    return m.detail(() => { m.rod([x - r + 1, y, z + 12], [x + r + 1.4, y, z + 12], 0.6, MAT.oak, { n: 7 }); m.pipe([[x + r + 1.4, y, z + 12], [x + r + 1.4, y, z + 9.8], [x + r + 2.6, y, z + 9.8]], 0.2, MAT.iron, { n: 5 }); m.rod([x, y, z + 11.6], [x, y, z + 9.6], 0.1, cloth('sand:4.6'), { n: 3 }); m.lathe(x, y, [[0.9, z + 7.4], [1.2, z + 9.2], [1.05, z + 9.2]], MAT.oak, { n: 9, top: MAT.void }); });
}
// Glass frame over young plants, its lids lean to +y.
export const coldFrame = (m, x, y, z = 0, { turn = 0, w = 14, d = 7 } = {}) => stand(m, x, y, z, turn, () => {
    m.extrude('x', [[-d / 2, 0], [d / 2, 0], [d / 2, 2.4], [-d / 2, 4]], -w / 2, w / 2, MAT.board, { sides: [MAT.earth, MAT.board, once('frameglass', () => M.glass('glass:4.4', { px: 4.6, py: 6.6, frame: 'white:5.6' })), MAT.board] });
});
// Tools that lean on a wall, in its frame: spade, rake, broom.
export const tools = (m, x, z = 0, { kinds = ['spade', 'rake', 'broom'] } = {}) => m.detail(() => kinds.forEach((kind, i) => {
    const X = x + i * 2.4, top = [X + 0.3, 0.25, z + 11.4], foot = [X, 1.9, z + 0.4]; m.rod(foot, top, 0.17, wood('timber:4.4'), { n: 5 });
    if (kind === 'spade') { m.poly([[X - 0.9, 2, z + 3], [X + 0.9, 2, z + 3], [X + 0.8, 2.3, z + 0.6], [X, 2.4, z], [X - 0.8, 2.3, z + 0.6]], [0, 1, 0.1], plate('steel:4.4')); m.box(X - 0.3, 0.05, z + 11.2, X + 0.9, 0.45, z + 11.6, wood('timber:4.4')); }
    else if (kind === 'rake') { m.box(X - 1.6, 1.8, z + 0.3, X + 1.6, 2.1, z + 0.7, MAT.iron); m.fine(() => { for (let q = -1.5; q <= 1.5; q += 0.5) m.box(X + q - 0.07, 1.9, z, X + q + 0.07, 2.7, z + 0.4, MAT.iron); }); }
    else m.box(X - 1.2, 1.3, z, X + 1.2, 2.3, z + 2, cloth('gold:4.2'), { bevel: 0.2 });
}));
// Cat that has curled up to sleep.
export const cat = (m, x, y, z, { turn = 0, c = 'orange:4.2' } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    const fur = once(`cat ${c}`, () => M.paint(c, { kind: 'none', surface: 'fur', grain: 0.2, edge: 0 }));
    m.push().scale(1, 0.78, 1).lathe(0, 0, [[0.9, 0], [1.5, 0.5], [1.3, 1.1], [0.6, 1.5], [0, 1.55]], fur, { n: 10, smooth: true }).pop(); m.ball(1.1, 0.5, 0.75, 0.62, fur, { n: 8, rows: 5 });
    m.fine(() => { for (const s of [-1, 1]) m.lathe(1.15 + s * 0.28, 0.35, [[0.2, 1.2], [0.02, 1.62]], fur, { n: 4 }); m.pipe([[-1.2, 0.1, 0.3], [-0.9, 1.1, 0.3], [0.3, 1.35, 0.35], [1, 1.2, 0.35]], 0.2, fur, { n: 6, r1: 0.1 }); });
}));
// Bird that sits there, its feet at (x, y, z), looking to +x of its frame: a pigeon, a sparrow (size 0.5), a gull (1.3, 'white:6').
export const bird = (m, x, y, z, { turn = 0, c = 'steel:4', size = 1 } = {}) => stand(m, x, y, z, turn, () => m.detail(() => {
    m.scale(size); const coat = cloth(c), neck = cloth('teal:3.4');
    m.push().move(0, 0, 1.15).rotY(-0.42).scale(1.5, 0.8, 0.85); m.level(() => m.ball(0, 0, 0, 0.72, coat, { n: 5, rows: 3 }), () => m.ball(0, 0, 0, 0.72, coat, { n: 8, rows: 5 })); m.pop();
    m.level(() => m.ball(0.95, 0, 2.05, 0.4, neck, { n: 4, rows: 3 }), () => { m.ball(0.95, 0, 2.1, 0.38, neck, { n: 7, rows: 4 }); m.rod([0.62, 0, 1.5], [0.92, 0, 2], 0.36, neck, { n: 7, r1: 0.3 }); m.rod([1.25, 0, 2.05], [1.62, 0, 1.98], 0.1, plate('gold:4'), { n: 4, r1: 0.02 }); for (const s of [-1, 1]) m.rod([0.05, s * 0.25, 0], [0.05, s * 0.25, 0.7], 0.07, plate('red:4'), { n: 3 }); });
    m.poly([[-0.7, -0.35, 1], [-0.7, 0.35, 1], [-2, 0.42, 0.55], [-2, -0.42, 0.55]], [0, 0, 1], coat);
}));
// Weather vane with a cock on a ridge or a tower, h = height of its rod. It looks to -x.
export const vane = (m, x, y, z, { h = 9, mat = plate('gold:4') } = {}) => m.detail(() => {
    m.rod([x, y, z - 0.4], [x, y, z + h], 0.16, MAT.iron, { n: 5 }); m.ball(x, y, z + h * 0.45, 0.42, mat, { n: 7, rows: 4 });
    for (const [a, b] of [[1, 0], [0, 1]]) m.rod([x - a * 1.7, y - b * 1.7, z + h * 0.62], [x + a * 1.7, y + b * 1.7, z + h * 0.62], 0.08, MAT.iron, { n: 3 });
    const cock = [[-2.9, 2.5], [-2.2, 2.7], [-2, 3.3], [-1.6, 2.9], [-1.3, 3.3], [-1, 2.8], [-0.6, 2], [0.3, 1.7], [0.9, 2.3], [1.1, 3.4], [1.9, 4], [2.9, 3.6], [3.3, 2.5], [2.6, 2.9], [2.3, 2.3], [3, 1.6], [2.2, 1.6], [1.4, 0.8], [0.7, 0.2], [0.3, 0], [0.3, -0.6], [-0.2, -0.6], [-0.2, 0], [-0.9, 0.2], [-1.6, 0.9], [-1.8, 1.7], [-2.1, 1.7], [-2.1, 2.3]];
    m.extrude('y', cock.map(([a, b]) => [x + a, z + h + 0.4 + b]), y - 0.12, y + 0.12, mat); m.box(x - 2.8, y - 0.12, z + h - 0.4, x + 2.8, y + 0.12, z + h, MAT.iron); m.extrude('y', [[x - 2.8, z + h - 0.9], [x - 2.8, z + h + 0.5], [x - 4, z + h - 0.2]], y - 0.12, y + 0.12, MAT.iron);
});
