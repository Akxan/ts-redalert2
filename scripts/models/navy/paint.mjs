// What ships are painted with and made of. Signs, bands and fields are laid over the plates by their place (coat), so that they run on over everything they cover.
import { G, M, S, letter } from '../lib/gear.mjs';
import { TAU } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';

const { abs, cos, floor, hypot, min, sin } = Math, { mod } = M;

const inStar = (x, y) => [0, 1, 2, 3, 4].filter((k) => x * sin((k * TAU) / 5 + Math.PI) + y * cos((k * TAU) / 5 + Math.PI) < 0.32).length >= 4;
// Does a sign cover this place? u runs to the right and v up for who looks at it.
function covers({ on = 'y', x = 0, at = 0, size = 8, turn = 0, skew = 0, from = -1e9, to = 1e9, side, text, star, ring, disc, bar }, X, Y, Z) {
    const s = Y < 0 ? -1 : 1, deep = on === 'z' ? Z : on === 'x' ? X : abs(Y);
    if ((side && side !== s) || deep < from || deep > to) return false;
    let [u, v] = on === 'y' ? [s * (X - x), Z - at] : on === 'x' ? [x < 0 ? Y : -Y, Z - at] : [Y - at, X - x];
    for (let i = 0; i < turn; i++) [u, v] = [v, -u];
    if (bar) return abs(u - skew * v * s) < bar[0] / 2 && abs(v) < bar[1] / 2;
    if (star) return inStar((u * 2) / size, (v * 2) / size);
    if (disc) return hypot(u, v) < size / 2;
    if (ring) return hypot(u, v) < size / 2 && hypot(u, v) > size / 2 - ring;
    const k = size / 5, wide = (text.length * 4 - 1) * k, a = u + wide / 2, b = v + size / 2;
    return a >= 0 && a < wide && b >= 0 && b < size && letter(text, a / k, 5 - b / k);
}
/**
 * Paint by the place on the ship. ground(X, Y, Z) = colour there, Y with its sign. Signs lie on top of it, the last one wins:
 *   on     'y' on the sides (x, at = its middle: length and height), 'z' on a deck (x, at = length and breadth, its upper edge towards the bow), 'x' on the transom (at = height)
 *   what   text, star, disc, ring: width of its line, bar: [width, height]; size = height; color; skew = slant of a bar; turn = quarter turns; side: 1 right, -1 left only
 *   from, to   between which heights ('z'), half breadths ('y') or lengths ('x') it lies
 * rust = [[x, z, r], ...]: places of the sides where water runs off and rust starts.
 */
export const coat = (ground, signs = [], { rust = [], ...props } = {}) => M.make((o) => {
    const A = o.x, B = o.y, C = o.z, sign = signs.findLast((k) => covers(k, A, B, C));
    M.set(o, sign?.color ?? ground(A, B, C));
    for (const [x, z, r] of rust) if (hypot(A - x, C - z) < r) M.wear(o, 1);
}, { edge: 0.8, kind: 'metal', surface: 'plate', place: true, ...props });
/** Letters or numbers with a shadow, as two signs. */
export const shaded = (sign, shade = 'ink:4', d = sign.size * 0.075) => [{ ...sign, x: sign.x + (sign.on === 'z' ? -d : 0), at: sign.at + (sign.on === 'z' ? d : -d), color: shade, shadow: true }, sign];

const rope = (a, b, pitch = 0.5) => M.make((o, s, t) => M.set(o, mod(t + s * 0.8, pitch) < pitch * 0.55 ? a : b), { edge: 0.2, kind: 'none', surface: 'none' });
const radial = (fn, props) => M.make((o, s, t, w, h) => fn(o, hypot(s / w - 0.5, t / h - 0.5) * 2, s / w - 0.5, t / h - 0.5), props);
// Plain paint: noise would leave blotches on large plates.
const even = (c, props) => M.paint(c, { grain: 0, ...props });
export const N = {
    // Plates
    plate: (c, props) => even(c, { kind: 'metal', surface: 'plate', ...props }), cast: (c, props) => even(c, { kind: 'metal', surface: 'cast', ...props }),
    team: even('team:4.4', { surface: 'plate' }), teamDark: even('team:3.2', { surface: 'plate' }), teamCloth: M.cloth('team:4.4', { fold: 0.12, pitch: 5, surface: 'canvas' }), jack: M.make((o, s, t, w, h) => M.set(o, abs(t / h - 0.5) < 0.17 || abs(s / w - 0.34) < 0.11 ? 'white:6' : 'team:4.2'), { edge: 0, kind: 'none', surface: 'canvas' }),
    white: even('white:5.8', { surface: 'plate' }), dark: even('gun:3.4', { kind: 'metal', surface: 'plate' }), black: even('ink:4', { kind: 'metal', surface: 'none' }), bare: even('steel:5.8', { surface: 'none' }), iron: even('gun:4', { surface: 'cast' }),
    bronze: even('gold:3.6', { kind: 'metal', surface: 'cast' }), brass: even('gold:4.6', { kind: 'metal', surface: 'none', gloss: 0.5 }), red: even('red:4', { kind: 'metal', surface: 'plate' }), yellow: even('gold:5', { kind: 'metal', surface: 'none' }), orange: even('orange:4.8', { kind: 'none', surface: 'none' }),
    below: even('red:2.8', { kind: 'metal', surface: 'plate' }), gloom: M.dark('ink:2.2'), hollow: M.dark('ink:1.2'), inside: even('white:4.8', { edge: 0.4, surface: 'plate' }), soot: even('soot:3', { edge: 0.4, kind: 'metal', surface: 'cast' }),
    // Cordage and cloth
    rope: rope('sand:5', 'sand:3.4'), blueRope: rope('teal:4.4', 'teal:3'), wire: rope('steel:5.2', 'steel:3.2', 0.3), canvas: M.cloth('sand:4', { fold: 0.07, pitch: 1.6, surface: 'canvas' }), cover: M.cloth('white:5', { fold: 0.08, pitch: 2, surface: 'canvas' }), rubber: even('ink:5', { kind: 'none', surface: 'rubber', edge: 0.5 }),
    fender: even('ink:4', { kind: 'none', surface: 'rubber', edge: 0.6 }), wood: M.planks('timber:4.4', { pw: 1.2, gap: 0.7, nails: false, kind: 'wood', surface: 'none' }), plastic: (c) => even(c, { kind: 'none', surface: 'none', edge: 0.6 }),
    // Chain seen from the side: links with holes, one across the other. Lies on two strips that cross each other.
    chain: M.make((o, s, t, w, h) => { const q = mod(t, 1.5) / 1.5, u = abs(s / w - 0.5) * 2, long = q < 0.62, v = abs(long ? q / 0.62 - 0.5 : (q - 0.62) / 0.38 - 0.5) * 2; if (long ? hypot(u * 0.92, v ** 2) > 1 || (u < 0.42 && v < 0.66) : u > 0.3) { o.index = 0; return; } M.set(o, u > 0.6 ? 'steel:4.8' : 'steel:3.2'); }, { cut: true, edge: 0.2, kind: 'metal', surface: 'none' }),
    net: M.make((o, s, t) => { const a = mod(s + t, 1.1), b = mod(s - t, 1.1); if (a < 0.3 || b < 0.3) M.set(o, 'steel:5'); else o.index = 0; }, { cut: true, edge: 0, kind: 'none', surface: 'none' }),
    grating: M.mesh('steel:4', { pitch: 0.8, py: 1.6, kind: 'metal' }), lattice: M.make((o, s, t) => { const a = mod(s, 1.3), b = mod(t, 0.7); if (a < 0.24 || b < 0.26) M.set(o, 'steel:5.6'); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', surface: 'none' }),
    // Porthole from afar: ring, glass with the sky in it
    port: radial((o, r, x, y) => { if (r > 0.98) o.index = 0; else if (r > 0.7) M.set(o, y > 0 ? 'steel:6.4' : 'steel:4.8'); else M.set(o, x + y * 1.4 > 0.12 && x + y * 1.4 < 0.34 ? 'glass:5' : 'glass:2.2'); }, { cut: true, edge: 0, surface: 'glass' }),
    portLit: radial((o, r, x, y) => { if (r > 0.98) o.index = 0; else if (r > 0.7) M.set(o, y > 0 ? 'steel:6.4' : 'steel:4.8'); else o.index = M.LAMP.window; }, { cut: true, edge: 0, surface: 'glass' }),
    // Windows from afar: black frame, the sky in the glass; with a lamp behind it; broken
    pane: M.make((o, s, t, w, h, X, Y, Z, seed) => { if (min(s, t, w - s, h - t) < 0.36) M.set(o, 'ink:5'); else M.pane(o, 'glass:2.8', s, t, w, h, M.H(seed, 3, 1)); }, { edge: 0, surface: 'glass' }),
    paneLit: M.make((o, s, t, w, h) => { if (min(s, t, w - s, h - t) < 0.36) M.set(o, 'ink:5'); else o.index = M.LAMP.window; }, { edge: 0, surface: 'glass' }),
    paneBroken: M.make((o, s, t, w, h, X, Y, Z, seed) => { const a = min(s, w - s, t, h - t), jag = 0.7 + M.H(floor((s + t * 0.6) / 0.7), floor((t - s * 0.6) / 0.9), seed) * 1.6; M.set(o, a < 0.36 ? 'ink:5' : a < jag ? 'glass:4.6' : 'ink:1.4'); }, { edge: 0, surface: 'none' }),
    hazard: M.hazard('gold:5', 'ink:5'), shutters: M.make((o, s, t) => M.set(o, mod(t, 0.9) < 0.2 ? 'steel:3' : mod(t, 0.9) > 0.7 ? 'steel:6' : 'steel:5'), { edge: 0, kind: 'metal', surface: 'none' }),
    sock: M.make((o, s, t) => M.set(o, mod(t, 5) < 2.5 ? 'orange:5' : 'white:6'), { edge: 0, kind: 'none', surface: 'canvas' }),
    // Signal flags of our own: halves, stripes, a cross
    flagBlue: M.make((o, s, t, w) => M.set(o, s < w / 2 ? 'glass:3.4' : 'white:6'), { edge: 0, kind: 'none', surface: 'canvas' }), flagYellow: M.make((o, s, t, w, h) => M.set(o, abs(t / h - 0.5) < 0.18 ? 'ink:5' : 'gold:5.4'), { edge: 0, kind: 'none', surface: 'canvas' }), flagCross: M.make((o, s, t, w, h) => M.set(o, abs(abs(s / w - 0.5) - abs(t / h - 0.5)) < 0.12 ? 'red:4.6' : 'white:6'), { edge: 0, kind: 'none', surface: 'canvas' }),
    // Tools on their hooks: spanners, hammers, a saw, with their outlines
    toolBoard: M.make((o, s, t, w, h) => { const i = floor(s / 2), x = mod(s, 2) - 1, y = t / h, k = i % 4; M.set(o, 'timber:4.6'); if (y < 0.2 || y > 0.86) return; if (k === 0 ? abs(x) < 0.22 || (hypot(x, (y - 0.78) * h) < 0.62 && y < 0.82) : k === 1 ? abs(x) < 0.16 || (y > 0.7 && abs(x) < 0.8) : k === 2 ? abs(x) < 0.5 - y * 0.4 : hypot(x, (y - 0.5) * h * 0.4) < 0.7 && hypot(x, (y - 0.5) * h * 0.4) > 0.4) M.set(o, k === 1 && y < 0.7 ? 'wood:3' : 'steel:5.6'); }, { edge: 0.3, kind: 'wood', surface: 'none' }),
    hoopBoard: M.make((o, s, t, w, h) => { const x = abs(s - w / 2), y = t - 0.6; M.set(o, min(s, t, w - s, h - t) < 0.35 || (x < 2.2 && y > 0.9 && y < 4.4 && !(x < 1.8 && y > 1.3 && y < 4)) ? 'red:4.6' : 'white:6'); }, { edge: 0, kind: 'wood', surface: 'none' }),
    // End of a passage with its lamp on: pipes under the ceiling, a red box, a door
    litRoom: M.make((o, s, t, w, h) => { const u = s / w, v = t / h; if (v < 0.03 || abs(u - 0.5) > 0.47) M.set(o, 'sand:3.6'); else if (v > 0.82 && v < 0.94 && mod(v, 0.05) < 0.028) M.set(o, 'sand:3'); else if (u > 0.24 && u < 0.66 && v > 0.08 && v < 0.74) M.set(o, u < 0.28 || u > 0.62 || v > 0.7 ? 'sand:3' : hypot((u - 0.36) * w, (v - 0.4) * h) < 0.5 ? 'steel:5' : 'cream:5'); else if (u > 0.72 && v > 0.36 && v < 0.6 && u < 0.92) M.set(o, 'red:4.6'); else o.index = M.LAMP.window; }, { edge: 0, casts: false, surface: 'none' }),
    // Reel full of hose, coil of rope seen from its end
    hoseEnd: radial((o, r) => { if (r > 1) o.index = 0; else M.set(o, r > 0.92 || r < 0.24 ? 'red:4.6' : mod(r * 6, 1) < 0.3 ? 'cream:3.4' : 'cream:5'); }, { cut: true, edge: 0, surface: 'none' }),
    slats: M.make((o, s, t) => M.set(o, mod(t, 1.1) < 0.34 ? 'ink:3' : mod(t, 1.1) > 0.9 ? 'steel:6.2' : 'steel:4.8'), { edge: 0, kind: 'metal', surface: 'none' }),
    shutter: M.make((o, s, t) => M.set(o, mod(t, 0.5) < 0.16 ? 'ink:4' : 'steel:6'), { edge: 0, kind: 'metal', surface: 'none' }),
    chart: M.make((o, s, t, w, h) => { const land = noise3(s * 0.7 + 3, t * 0.7, 2) > 0.56; M.set(o, land ? 'sand:5' : 'glass:6.2'); if (mod(s, 1) < 0.12 || mod(t, 1) < 0.12) M.mul(o, 0.9); if (abs(s - w * 0.3 - t * 0.6) < 0.08) M.set(o, 'red:4.4'); }, { edge: 0, kind: 'none', surface: 'none' }),
    scope: radial((o, r, x, y) => { if (r > 0.96) { M.set(o, 'ink:4'); return; } const sweep = mod(Math.atan2(y, x) / TAU, 1); o.index = sweep < 0.16 || mod(r * 3, 1) < 0.1 ? M.GLOW.acid : -1; if (o.index < 0) M.set(o, 'conifer:1.6'); }, { edge: 0, kind: 'none', surface: 'glass' }),
    screen: M.make((o, s, t, w, h) => { const i = floor(s / 0.24), j = floor(t / 0.24); if (s < 0.14 || t < 0.14 || w - s < 0.14 || h - t < 0.14) M.set(o, 'ink:4'); else if (M.H(i >> 1, j, 5) < 0.3) o.index = M.H(i, j, 7) < 0.7 ? M.GLOW.acid : M.GLOW.flame; else M.set(o, 'ink:2.4'); }, { edge: 0, kind: 'none', surface: 'glass' }),
};
/** Lens of a lamp with its colour, and the lamps a ship shows at night. */
export const LAMPS = { red: S.lensRed, white: S.lens, green: M.make((o, s, t, w, h) => { if (hypot(s / w - 0.5, t / h - 0.5) < 0.22) o.index = M.GLOW.acid; else M.set(o, 'leaf:4.6'); }, { edge: 0, casts: false, surface: 'glass' }) };
/** Pads of rough paint on a deck, the rest of it is smooth: [[x0, y0, x1, y1], ...] for one side, both get them. */
export const padsOf = (list) => (X, Y) => { const y = abs(Y); return list.some(([a, b, c, d]) => X > a && X < c && y > b && y < d && !(X < a + 1 && y < b + 1) && !(X > c - 1 && y > d - 1) && !(X < a + 1 && y > d - 1) && !(X > c - 1 && y < b + 1)); };
export { G, M, S };
