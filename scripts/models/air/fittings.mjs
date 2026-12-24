// Small things on the skin of aircraft. Places are given as [point, normal], as Hull.line() and Wing.line() return them, or by a frame that stands on the skin.
import { M, lod, small, tiny, upon } from '../lib/gear.mjs';
import { TAU, add, lerp, scale } from '../lib/math.mjs';
import { RIGHT, RING, S } from './kit.mjs';

S.disc = M.paint('steel:4.6', { surface: 'none' });
const GLOW = { red: S.tail, green: M.light('acid'), white: S.head, amber: M.light('flame') };
/** Position lamp under a cap of glass: red on the left, green on the right, white behind. 0 / 28 / 60 */
export const navLamp = (m, [p, n], colour, r = 0.32) => small(m, () => upon(m, p, n, () => m.level(() => m.lathe(0, 0, [[r * 1.25, 0], [r, r * 0.7], [0, r * 1.5]], GLOW[colour], { n: 6, ...RING }), () => { m.lathe(0, 0, [[r * 1.4, -0.04], [r * 1.2, r * 0.42]], S.alloy, { n: 8, ...RING }); m.lathe(0, 0, [[r * 1.15, r * 0.3], [r * 0.85, r * 1.1], [0, r * 1.6]], GLOW[colour], { n: 8, smooth: true, ...RING }); })));
/** Aerial like a small fin, l long at its foot and h high, swept back. 0 / 12 / 30 */
export const fin = (m, [p, n], l = 1.8, h = 1.8, mat = S.panelBlack, w = 0.16) => small(m, () => upon(m, p, n, () => { const ring = (x0, x1, t, z) => [[x0, 0, z], [x0 + (x1 - x0) * 0.6, -t, z], [x1, 0, z], [x0 + (x1 - x0) * 0.6, t, z]]; m.loft([ring(-l / 2, l / 2, w, -0.05), ring(-l * 0.75, -l * 0.1, w * 0.6, h)], mat, { crease: 40 }); tiny(m, () => m.box(-l / 2 - 0.15, -w - 0.12, -0.02, l / 2 + 0.15, w + 0.12, 0.07, S.alloy)); }));
/** Whip that sways, h high. 0 / 14 / 40 */
export const whip = (m, [p, n], h = 9, lean = 0.2) => small(m, () => upon(m, p, n, () => { m.round(0.3, (k) => m.lathe(0, 0, [[0.4, 0], [0.32, 0.5], [0.12, 0.8]], S.black, { n: k, ...RING })); const foot = m.at3([0, 0, 0]), before = m.wind; m.sway((x, y, z) => Math.min(1, Math.max(0, Math.hypot(x - foot[0], y - foot[1], z - foot[2]) / h) ** 1.6 * 0.4)); m.pipe([[0, 0, 0.6], [-h * lean * 0.3, 0, h * 0.5], [-h * lean, 0, h]], 0.08, S.black, { n: 3, r1: 0.04, open: true }); m.sway(before); }));
/** Wire along the skin on short posts through some places. 0 / 6 / 14 per piece */
export const railAerial = (m, places, up = 0.9, r = 0.1, mat = S.alloy) => small(m, () => { const top = places.map(([p, n]) => add(p, scale(n, up))); m.level(() => m.pipe(top, r, mat, { n: 3, open: true }), () => m.pipe(top, r, mat, { n: 5 })); places.forEach(([p], i) => m.rod(p, top[i], r * 0.9, mat, { n: 4, ...RING })); });
/** Handle that lies in the skin: dark hollow with a bar, along X of the frame. 0 / 8 / 24 */
export const recessedStep = (m, [p, n], w = 1.7, h = 0.9) => small(m, () => upon(m, p, n, () => { m.box(-w / 2, -h / 2, -0.4, w / 2, h / 2, 0.04, S.cavity); tiny(m, () => { for (const v of [-1, 1]) m.box(-w / 2 - 0.12, v * h * 0.55 - 0.06, 0, w / 2 + 0.12, v * h * 0.55 + 0.06, 0.1, S.alloy); m.box(-w / 2, -0.1, 0.02, w / 2, 0.1, 0.16, S.alloy); }); }));
/** Round cap of a tank with a slot, its ring of screws. 0 / 10 / 60 */
export const fuelCap = (m, [p, n], r = 0.62, mat = S.redPaint) => small(m, () => upon(m, p, n, () => { m.round(r, (k) => m.lathe(0, 0, [[r, -0.4], [r * 0.92, 0.1], [r * 0.3, 0.13]], mat, { n: k + 1, bottom: null })); tiny(m, () => { m.box(-r * 0.6, -0.08, 0.1, r * 0.6, 0.08, 0.2, S.alloy); for (let i = 0; i < 6; i++) m.push().rotZ((i * Math.PI) / 3).lathe(r * 1.28, 0, [[0.08, 0], [0, 0.07]], S.alloy, { n: 4, ...RING }).pop(); }); }));
/** Tube that measures the speed of the air, along a way. 0 / 10 / 30 */
export const pitot = (m, points, r = 0.13) => small(m, () => { m.level(() => m.pipe(points, r, S.alloy, { n: 4 }), () => m.pipe(points, r, S.alloy, { n: 7 })); tiny(m, () => m.rod(lerp(points.at(-2), points.at(-1), 0.75), points.at(-1), r * 1.02, S.hot, { n: 7 })); });
/** Wicks at a rear edge that let the static electricity go, at some places, pointing back. 0 / 0 / 6 each */
export const wicks = (m, places, l = 1.1) => tiny(m, () => { for (const p of places) m.rod([p[0] + 0.1, p[1], p[2]], [p[0] - l, p[1], p[2] - 0.05], 0.08, S.black, { n: 3, r1: 0.06 }); });
/** Lamp that looks along +X of the frame turned down by `down`: landing light in a bowl on a short arm; sets the point `lamp` if asked. 0 / 50 / 130 */
export const landingLamp = (m, [x, y, z], { r = 0.9, down = 0.35, arm = 0.8, point = true, broken = false } = {}) => {
    small(m, () => {
        m.rod([x - 0.3, y, z + r + arm], [x - 0.3, y, z + r * 0.4], 0.26, S.fitting, { n: 6 });
        m.push().move(x, y, z).rotY(RIGHT + down);
        m.round(r, (n) => { m.lathe(0, 0, [[r * 0.35, -r * 1.1], [r * 0.85, -r * 0.6], [r, 0.1], [r, r * 0.35], [r * 0.88, r * 0.35], [r * 0.8, r * 0.1]], S.fitting, { n, ...RING, bottom: S.fitting }); if (!broken) m.texels(9, () => m.poly(Array.from({ length: n }, (_, i) => { const a = (Math.PI * 2 * i) / n; return [r * 0.86 * Math.cos(a), r * 0.86 * Math.sin(a), r * 0.24]; }), [0, 0, 1], S.lens)); });
        m.pop();
    });
    return point ? m.point('lamp', x + r * 0.6, y, z) : m;
};
/** Wheel with a smooth tyre that turns around Y: its middle at (x, y, r), w = half its width, n = facets from near, nuts on its disc. 28 / 72 / 190 */
export const smallTyre = (m, [x, y, r], w, { z = r, disc = S.disc, n = 14, nuts = 0 } = {}) => {
    m.push().move(x, y, z).rotX(-RIGHT);
    m.oneSided(() => lod(m, () => m.lathe(0, 0, [[r, -w], [r, w]], S.tyreFloor, { n: 6 }), () => m.lathe(0, 0, [[r * 0.6, -w * 0.8], [r * 0.92, -w], [r, 0], [r * 0.92, w], [r * 0.6, w * 0.8]], S.tyreFloor, { n: 9, bands: [S.tyreWall, S.tyreFloor, S.tyreFloor, S.tyreWall], top: disc, bottom: disc }), () => {
        m.lathe(0, 0, [[r * 0.62, -w * 0.9], [r * 0.9, -w], [r, -w * 0.45], [r, w * 0.45], [r * 0.9, w], [r * 0.62, w * 0.9]], S.tyreFloor, { n, bands: [S.tyreWall, S.tyreFloor, S.tyreFloor, S.tyreFloor, S.tyreWall], ...RING });
        for (const s of [-1, 1]) {
            m.push().scale(1, 1, s);
            m.lathe(0, 0, s > 0 ? [[r * 0.62, w * 0.9], [r * 0.52, w * 0.5], [r * 0.26, w * 0.6], [r * 0.2, w * 1.05]] : [[r * 0.62, w * 0.9], [r * 0.5, w * 0.5]], disc, { n: n - 4, bottom: null });
            if (s > 0) for (let i = 0; i < nuts; i++) { const a = (TAU * i) / nuts; m.lathe(r * 0.4 * Math.cos(a), r * 0.4 * Math.sin(a), [[r * 0.055, w * 0.5], [r * 0.05, w * 0.72]], S.alloy, { n: 4, bottom: null }); }
            m.pop();
        }
    }));
    return m.pop();
};
