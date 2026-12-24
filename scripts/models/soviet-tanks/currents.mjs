// What the machines share that work with currents and fields: windings, porcelain, polished metal, cables, tubes, sparks. Units of 12.5 cm.
import { G, M, S, small } from '../lib/gear.mjs';
import { dot, lerp, norm, scale, sub } from '../lib/math.mjs';

export const TESLA = M.light('tesla'), RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
/** Turns of varnished copper wire side by side, along the way of a turned body. */
export const WINDING = M.make((o, s, t) => { const p = Math.max(0.5, o.px * 3), v = M.mod(t, p) / p; M.set(o, v < 0.32 ? 'copper:1.6' : v < 0.66 ? 'terracotta:6' : 'terracotta:4.2'); }, { edge: 0, kind: 'metal', gloss: 1, surface: 'none' });
export const COPPER = M.paint('terracotta:4.8', { kind: 'metal', gloss: 1, surface: 'none' }), BRASS = M.paint('gold:4.4', { kind: 'metal', gloss: 1, surface: 'none' });
export const PORCELAIN = M.paint('brick:3', { kind: 'masonry', gloss: 1, edge: 0.9, surface: 'none' });
const SHEDS = M.make((o, s, t) => M.set(o, M.mod(t, 0.8) < 0.3 ? 'brick:1.4' : 'brick:3.6'), { kind: 'masonry', gloss: 1, edge: 0, surface: 'none' });
/** Slip rings: copper, porcelain, copper between two rings of steel; t runs up. */
export const SLIP_RINGS = M.make((o, s, t, w, h) => { const q = t / h; M.set(o, q < 0.12 || q > 0.88 ? 'steel:3' : q < 0.42 || q > 0.58 ? (M.mod(q, 0.3) < 0.05 ? 'copper:2.4' : 'terracotta:5') : 'brick:2.2'); }, { edge: 0, kind: 'metal', gloss: 1, surface: 'none' });
// Glass bulb: silvered at both ends, between them the glow of the gas.
const BULB = M.make((o, s, t, w, h) => { const q = t / h; if (q > 0.24 && q < 0.72) o.index = M.GLOW.tesla; else M.set(o, q < 0.24 ? 'glass:4.4' : 'steel:6.2'); }, { edge: 0, casts: false, surface: 'glass' });
const COLD = M.make((o, s, t, w, h) => M.set(o, t / h > 0.72 ? 'steel:5' : 'glass:2.4'), { edge: 0, surface: 'glass' });
/** Polished metal shows sky, horizon and ground in bands. up(X, Y, Z) = how far the surface looks up there, -1 to 1. */
export const polished = (up) => M.make((o, s, t, w, h, X, Y, Z) => { const u = up(X, Y, Z); M.set(o, u > 0.62 ? 'white:5.6' : u > 0.2 ? 'glass:5.2' : u > 0.06 ? 'steel:5.6' : u > -0.12 ? 'steel:1.4' : u > -0.5 ? 'steel:3.4' : 'sand:3.8'); }, { edge: 0, kind: 'metal', gloss: 1, surface: 'none', place: true });
/** The same for a ring of radius R around the axis through c. */
export const polishedRing = (c, axis, R) => polished((...p) => { const d = sub(p, c), u = dot(d, axis), out = norm(sub(d, scale(axis, u))); return norm(sub(d, scale(out, R)))[2]; });

/** Insulator of porcelain with sheds from a to b, a brass bolt at its end. 12 / 24 / 110 */
export function insulator(m, a, b, r = 0.9, sheds = 5) {
    m.core(() => m.rod(a, b, r * 0.8, PORCELAIN, { n: 4 }));
    return small(m, () => m.along(a, b, (l) => m.level(() => m.lathe(0, 0, [[r * 0.9, 0], [r * 0.7, l - 0.3], [r * 0.3, l + 0.3]], SHEDS, { n: 6, bottom: null, top: BRASS, bands: [SHEDS, BRASS] }), () => {
        const step = (l - 0.5) / sheds, rows = [[r * 0.7, 0]];
        for (let i = 0; i < sheds; i++) rows.push([r * (1.05 - i * 0.05), 0.1 + i * step], [r * 0.5, i < sheds - 1 ? 0.1 + (i + 0.75) * step : l - 0.35]);
        m.lathe(0, 0, rows, PORCELAIN, { n: 9, ...RING });
        m.lathe(0, 0, [[r * 0.62, l - 0.5], [r * 0.58, l - 0.1], [r * 0.24, l - 0.05], [r * 0.24, l + 0.35]], BRASS, { n: 7, bottom: null });
    })));
}
/** Thick black cable for high voltage with a cable shoe at both ends. */
export function feeder(m, points, r = 0.28) {
    G.hose(m, points, r, S.black);
    return m.fine(() => { for (const [a, b] of [[points[0], points[1]], [points.at(-1), points.at(-2)]]) m.oneSided(() => m.rod(a, lerp(a, b, 0.18), r * 1.35, BRASS, { n: 6 })); });
}
/** Vacuum tube on its socket: r = radius, h = height of the glass. dead = without its glow. 0 / 32 / 90 */
export function tube(m, x, y, z, r = 0.9, h = 3, { dead = false } = {}) {
    return small(m, () => m.round(r, (n) => {
        m.lathe(x, y, [[r * 1.15, z - 0.05], [r * 1.1, z + 0.5], [r * 0.7, z + 0.55]], PORCELAIN, { n, ...RING });
        m.lathe(x, y, [[r * 0.8, z + 0.5], [r, z + 0.9], [r, z + h * 0.66], [r * 0.6, z + h * 0.92], [0.2, z + h]], dead ? COLD : BULB, { n, bottom: null, top: BRASS, smooth: true });
    }));
}
/** Sparks: `count` pictures of a bent bolt from from(k) to to(k), shown one after the other. Parts and animation `name`. */
export function sparks(m, name, count, from, to, { r = 0.15, wild = 1, seconds = 0.5, mat = TESLA } = {}) {
    const home = m.now, parts = [];
    for (let k = 0; k < count; k++) {
        m.now = home;
        m.part(`${name}${k}`, { parent: m.parts[home].name, casts: false });
        parts.push(`${name}${k}`);
        const a = from(k), b = to(k), at = (t, i) => a.map((v, j) => v + (b[j] - v) * t + (t % 1 ? Math.sin(k * 5.3 + i * 2.9 + j * 4.1) * wild : 0));
        small(m, () => m.pipe([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), r, mat, { n: 3, open: true }));
    }
    m.now = home;
    return m.anim(name, { kind: 'frames', parts, seconds });
}
