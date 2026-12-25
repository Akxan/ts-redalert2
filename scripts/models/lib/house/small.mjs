// Small things that many structures need: sandbags, flowers, lamps on walls, signs with writing.
import { M, MAT, TAU, bar, bookOf, canvas, clamp, dice, hash, lamp, mirrored, noise3, on, once, plate, post, stand } from './base.mjs';
import { foliage } from '../leaves.mjs';

export const SACK = canvas('sand:4.4'), SACKS = [canvas('sand:4.4'), canvas('sand:4'), canvas('sand:4.8'), canvas('stone:4.6')];
// Sandbag lying at (x, y, z), 60 x 30 x 15 cm, its length along x turned by `yaw` radians. Rounder from near.
export function bag(m, x, y, z, yaw = 0, { l = 4.8, w = 2.4, h = 1.2, mat } = {}) {
    const q = mat ?? SACKS[Math.floor(hash(Math.round(x * 7), Math.round(y * 7), Math.round(z * 7)) * SACKS.length)], ring = (k, v, n) => (n === 4 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * (l / 2 - (1 - k) * 0.9), (b * w * k) / 2, v]) : [[-1, -0.5], [-0.82, -1], [0.82, -1], [1, -0.5], [1, 0.5], [0.82, 1], [-0.82, 1], [-1, 0.5]].map(([a, b]) => [a * (l / 2 - (1 - k) * 0.9), (b * w * k) / 2, v]));
    m.push().move(x, y, z).rotZ(yaw);
    m.level(() => m.loft([ring(0.96, 0, 4), ring(0.8, h, 4)], q, { crease: 100 }), () => m.loft([ring(0.84, 0, 8), ring(1, h * 0.45, 8), ring(0.68, h, 8)], q, { crease: 70 }));
    return m.pop();
}
// Tuft of flowers or herbs.
export function blossoms(m, x, y, z, r, h, colour, d) {
    const mat = foliage('leaf:4.2', { size: 0.6, blossom: colour, share: 0.72 }), k = d ? d(0.8, 1.2) : 1, a = d ? d(0, 6) : 0;
    m.push().move(x, y, z).rotZ(a);
    const low = h > 3 ? 0.05 : r * 0.38;
    m.level(() => m.lathe(0, 0, [[low, 0], [r * k, h * 0.55], [0.05, h * k]], mat, { n: 4, bottom: null, open: true, smooth: true }), () => m.lathe(0, 0, [[low, 0], [r * k, h * 0.4], [r * 0.8 * k, h * 0.8], [0.05, h * k]], mat, { n: 6, bottom: null, open: true, smooth: true }));
    return m.pop();
}
// Bulkhead lamp in the frame of a wall, at (x, z): body, glass, hood, guard. Sets the point `lamp`.
export function wallLamp(m, x, z, { colour = 'warm', reach = 0, size = 1 } = {}) {
    const s = size, y = reach;
    m.detail(() => {
        if (reach) { m.box(x - 0.5, -0.1, z - 0.4, x + 0.5, 0.2, z + 0.8, MAT.steelDark); bar(m, [x, 0.1, z + 0.4], [x, reach + 0.6, z + 0.8], 0.16, MAT.steelDark); m.lathe(x, y + 0.6, [[1.1 * s, z - 0.5], [0.9 * s, z + 0.2], [0.3, z + 0.9]], MAT.steelDark, { n: 7, bottom: null }); m.lathe(x, y + 0.6, [[0.2, z - 0.9], [0.62 * s, z - 0.5], [0.62 * s, z - 0.1]], lamp(colour), { n: 5, bottom: null, open: true }); }
        else { m.box(x - 0.9 * s, -0.1, z - 0.6 * s, x + 0.9 * s, 0.4, z + 0.6 * s, MAT.steelDark); m.box(x - 0.7 * s, 0.4, z - 0.45 * s, x + 0.7 * s, 0.85, z + 0.45 * s, lamp(colour), { bevel: 0.15 }); m.extrude('x', [[-0.1, z + 0.6 * s], [1.3, z + 0.5 * s], [1.3, z + 0.64 * s], [-0.1, z + 0.95 * s]], x - 1.1 * s, x + 1.1 * s, MAT.steelDark); }
    });
    m.fine(() => { if (!reach) { for (const q of [-0.4, 0, 0.4]) m.box(x + q * s - 0.05, 0.4, z - 0.6 * s, x + q * s + 0.05, 0.98, z + 0.6 * s, MAT.steelDark); m.rod([x, 0.12, z + 0.9 * s], [x, 0.12, z + 3.4], 0.1, MAT.steelDark, { n: 4 }); } });
    return m.point('lamp', x, y + 2, z - 0.6);
}

// ---------------------------------------------------------------- writing
// Letters of 4 x 5 texels, enough for short signs.
const FONT = Object.fromEntries('A 0110 1001 1111 1001 1001|B 1110 1001 1110 1001 1110|C 0111 1000 1000 1000 0111|D 1110 1001 1001 1001 1110|E 1111 1000 1110 1000 1111|F 1111 1000 1110 1000 1000|G 0111 1000 1011 1001 0111|H 1001 1001 1111 1001 1001|I 111 010 010 010 111|J 0011 0001 0001 1001 0110|K 1001 1010 1100 1010 1001|L 1000 1000 1000 1000 1111|M 10001 11011 10101 10001 10001|N 1001 1101 1011 1001 1001|O 0110 1001 1001 1001 0110|P 1110 1001 1110 1000 1000|Q 0110 1001 1001 1011 0111|R 1110 1001 1110 1010 1001|S 0111 1000 0110 0001 1110|T 111 010 010 010 010|U 1001 1001 1001 1001 0110|V 101 101 101 101 010|W 10001 10001 10101 11011 10001|X 101 101 010 101 101|Y 101 101 010 010 010|Z 1111 0010 0100 1000 1111|0 0110 1001 1001 1001 0110|1 010 110 010 010 111|2 1110 0001 0110 1000 1111|3 1110 0001 0110 0001 1110|4 1010 1010 1111 0010 0010|5 1111 1000 1110 0001 1110|6 0110 1000 1110 1001 0110|7 1111 0001 0010 0100 0100|8 0110 1001 0110 1001 0110|9 0110 1001 0111 0001 0110|- 000 000 111 000 000|. 0 0 0 0 1|! 1 1 1 0 1|+ 000 010 111 010 000|/ 001 001 010 100 100|> 1000 0110 0001 0110 1000|< 0001 0110 1000 0110 0001|* 00100 11111 01110 11011 10001|  00 00 00 00 00'.split('|').map((s) => [s[0], s.slice(2).split(' ')]));
const widthOf = (text) => [...text].reduce((sum, c) => sum + FONT[c][0].length + 1, -1);
// Material that shows lines of text ('MESS' or 'KEEP|OUT'), as large as the face allows. * is a star. ink and ground = 'ramp:tone'.
export const writing = (text, ink = 'white:6', ground = 'gun:3', { border = true } = {}) => {
    const rows = text.toUpperCase().split('|').map((r) => [...r]);
    for (const c of rows.flat()) if (!FONT[c]) throw new Error(`there is no letter "${c}" for signs: ${Object.keys(FONT).join('')}`);
    const wide = Math.max(...rows.map((r) => widthOf(r.join('')))), high = rows.length * 6 - 1;
    const make = (flip) => once(`writing ${text} ${ink} ${ground} ${border} ${flip}`, () => M.make((o, s, t, w, h) => {
        M.set(o, ground);
        const u = flip ? w - s : s, edge = Math.min(s, w - s, t, h - t);
        if (border && edge < 0.3) { M.set(o, ink); return; }
        const p = Math.min((w - 1.6) / wide, (h - 1.4) / high), j = Math.floor((h / 2 + (high * p) / 2 - t) / p), row = rows[Math.floor(j / 6)];
        if (!row || j < 0 || j % 6 === 5) return;
        let k = Math.floor((u - w / 2 + (widthOf(row.join('')) * p) / 2) / p);
        for (const c of row) { const g = FONT[c][j % 6]; if (k < 0) return; if (k < g.length) { if (g[k] === '1') M.set(o, ink); return; } k -= g.length + 1; }
    }, { kind: 'metal', surface: 'none', edge: 0.3 }));
    return { plain: make(false), flipped: make(true) };
};
// Board with writing in the frame of a wall: x0 z0 x1 z1 on the wall. It reads the right way round on every side.
export function sign(m, x0, z0, x1, z1, text, { ink = 'white:6', ground = 'gun:3', thick = 0.3, y = 0, lit = false } = {}) {
    const w = writing(text, ink, ground), front = mirrored(m) ? w.flipped : w.plain;
    m.texels(6, () => m.detail(() => m.box(x0, y, z0, x1, y + thick, z1, MAT.steelDark, { front })));
    m.fine(() => { for (const x of [x0 + 0.5, x1 - 0.7]) for (const z of [z0 + 0.4, z1 - 0.6]) m.box(x, y + thick, z, x + 0.2, y + thick + 0.08, z + 0.2, MAT.zinc); });
    if (lit) for (let x = x0 + 2; x < x1; x += 8) m.detail(() => { bar(m, [x, y, z1 + 0.4], [x, y + 2.4, z1 + 1.6], 0.14, MAT.steelDark); m.box(x - 0.7, y + 2, z1 + 1.1, x + 0.7, y + 2.8, z1 + 1.7, MAT.steelDark, { bottom: lamp('white') }); });
    return m;
}
// Five-pointed star, r = radius, flat on a wall at (x, z).
export function star(m, x, z, r, mat, { y = 0, thick = 0.25 } = {}) {
    const pts = Array.from({ length: 10 }, (_, i) => { const a = (TAU * i) / 10 + TAU / 4, q = i & 1 ? r * 0.4 : r; return [x + q * Math.cos(a), z + q * Math.sin(a)]; });
    return m.extrude('y', pts, y, y + thick, mat);
}
// Cloth of a flag with a star in the middle of its field.
export const flagCloth = (field = 'team:4.2', ink = 'white:5.8') => once(`flag ${field} ${ink}`, () => {
    const base = canvas(field), C = Math.cos(TAU / 10) * 0.4, K = Math.sin(TAU / 10) * 0.4;
    return M.make((o, s, t, w, h, ...at) => {
        base.shade(o, s, t, w, h, ...at);
        const x = s - w * 0.46, y = t - h / 2, R = Math.min(w, h) * 0.36, r = Math.hypot(x, y) / R;
        if (r > 1) return;
        const q = Math.abs(M.mod(Math.atan2(y, x) - TAU / 4 + TAU / 10, TAU / 5) - TAU / 10);
        if ((C - 1) * r * Math.sin(q) - K * (r * Math.cos(q) - 1) > 0) M.set(o, ink, o.tone);
    }, { kind: 'none', surface: 'canvas', edge: 0.4 });
});
// The same cloth after a hit: its free end in rags, holes in it.
const rags = new WeakMap();
export function tattered(mat) {
    if (!rags.has(mat)) rags.set(mat, M.make((o, s, t, w, h, ...at) => {
        mat.shade(o, s, t, w, h, ...at);
        const edge = w * (0.5 + 0.2 * noise3(t * 0.5, 3.1, 0) + 0.24 * noise3(t * 1.3, 7.7, 0)), q = noise3(s * 0.34, t * 0.34, 5);
        if (s > edge || q > 0.79) o.index = 0; else if (s > edge - 0.7 || q > 0.75) M.set(o, 'soot:3', 1);
    }, { kind: 'none', surface: 'canvas', edge: 0.2, cut: true }));
    return rags.get(mat);
}
// Star in a disc painted on a floor, a roof or a yard at height z: what a pilot sees from above.
export function roundel(m, x, y, z, r, { ink = plate('white:5.6'), ground = plate('team:4.2'), rim = ink, turn = 0 } = {}) {
    const at = (q, a, h) => [x + q * Math.cos(a + turn), y + q * Math.sin(a + turn), z + h], n = 24;
    return m.texels(2.5, () => { for (let i = 0; i < n; i++) { const a = (TAU * i) / n, b = (TAU * (i + 1)) / n; m.poly([at(r * 0.88, a, 0.1), at(r * 0.88, b, 0.1), at(r, b, 0.1), at(r, a, 0.1)], [0, 0, 1], rim); m.poly([at(0, a, 0.1), at(r * 0.88, a, 0.1), at(r * 0.88, b, 0.1)], [0, 0, 1], ground); } for (let i = 0; i < 5; i++) { const a = (TAU * i) / 5 - TAU / 4; for (const s of [-1, 1]) m.poly([at(0, a, 0.2), at(r * 0.72, a, 0.2), at(r * 0.28, a + (s * TAU) / 10, 0.2)], [0, 0, 1], ink); } });
}
// Ring of bolts around (x, y) at height z.
export const bolts = (m, x, y, z, r, n, { size = 0.24, high = 0.2, mat = MAT.zinc } = {}) => m.fine(() => { for (let i = 0; i < n; i++) { const a = (TAU * (i + 0.5)) / n; m.cyl(x + r * Math.cos(a), y + r * Math.sin(a), z, z + high, size / 2, size / 2, mat, { n: 5, bottom: null }); } });
// Fire extinguisher on a wall, with its board.
export const extinguisher = (m, x, z = 7) => m.detail(() => {
    m.box(x - 1.2, 0, z - 1, x + 1.2, 0.12, z + 7, plate('white:6')); m.round(0.7, (n) => m.lathe(x, 1, [[0.62, z], [0.7, z + 0.2], [0.7, z + 4], [0.3, z + 4.8]], plate('red:4.2'), { n: Math.min(n, 9) })); m.box(x - 0.2, 0.7, z + 4.8, x + 0.2, 1.8, z + 5.4, MAT.black);
    m.fine(() => m.pipe([[x + 0.2, 1, z + 5], [x + 1, 1.3, z + 4.6], [x + 0.9, 1.4, z + 1.4]], 0.12, MAT.rubber, { n: 5 }));
});
