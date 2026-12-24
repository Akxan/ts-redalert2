// Kit for vehicles in the scale of life: 1 m = 8 units, 1 cm = 0.08. Front = +X, right hand side = +Y, Z up.
// VEHICLES.md tells in which order a vehicle is built with it and what each function costs.
//
//   G.track(m, { x0: -24.8, x1: 24.4, y: 10.6, w: 4.6, h: 9, wheels: 5, r: 3.24 });   both belts with wheels, link by link
//   G.wheels(m, [{ x: 16, steer: true }, -8, -19], { y: 8.4, r: 4.6, w: 2.56 });       axles with tyres and springs
//   m.both(() => G.headlamp(m, 22, 8, 10));                                            small things, once per side
//   G.hatch(m, 2, -4, 19, 2.4, { name: 'hatch0' });                                    lid that opens over a real opening
//
// Every function chooses its levels by itself: `core` = the outline for shadows and weak devices, `detail` = what one sees from the
// height of a match, `fine` = bolts, welds, rounder curves for those who look from near. The numbers behind the comments are
// triangles core / detail / fine.
import * as M from './materials.mjs';
import { S } from './kit.mjs';
import { circle, roundRect } from './Model.mjs';
import { IN, OUT, boltRing, drawChain, lighter, paintOf, track } from './belt.mjs';
import { bore } from './bore.mjs';
import { TAU, add, axesMat, clamp, cross, det, dot, length, lerp, norm, scale, seg, segCoarse, sub } from './math.mjs';
import { hash, noise3 } from './noise.mjs';

const RIGHT = Math.PI / 2, { mod } = M;
const RING = { open: true, bottom: null };
/** Centimetres in units. */
export const cm = (v) => v * 0.08;
// Small things are closed or fixed to something, so that nobody looks at their back.
const small = (m, fn) => m.detail(() => m.oneSided(fn));
const tiny = (m, fn) => m.fine(() => m.oneSided(fn));
// Three versions of the same thing.
const lod = (m, far, near, fine) => { if (far) m.core(far); return m.detail(() => m.level(near, fine ?? near)); };
const sideOf = (s) => (s > 0 ? 'R' : 'L');
// Frame on a surface that faces `side`: X runs to the right for somebody who looks at it, Y up, Z out of it. On a deck ('top')
// X points forward, 'here' = the present frame is one already. Things for walls and for decks are drawn the same way.
const FACES = { here: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '+y': [[1, 0, 0], [0, 0, 1], [0, 1, 0]], '-y': [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], '+x': [[0, -1, 0], [0, 0, 1], [1, 0, 0]], '-x': [[0, 1, 0], [0, 0, 1], [-1, 0, 0]], top: [[1, 0, 0], [0, -1, 0], [0, 0, 1]] };
const onto = (m, side, x, y, z, fn) => {
    if (!FACES[side]) throw new Error(`a surface faces ${Object.keys(FACES).join(', ')}, not "${side}"`);
    m.push().mul(axesMat(...FACES[side], [x, y, z]));
    fn();
    return m.pop();
};
// Frame on a slanted plate: from a = [x, z] at its rear end to b = [x, z] at its front end, Z stands on the plate. fn(length)
const slope = (m, a, b, fn) => { m.push().move(a[0], 0, a[1]).rotY(Math.atan2(a[1] - b[1], b[0] - a[0])); fn(Math.hypot(b[0] - a[0], b[1] - a[1])); return m.pop(); };
/** Frame at p whose Z is the normal n; X points as far forward (or towards `ahead`) as it can. */
const upon = (m, p, n, fn, ahead = [1, 0, 0]) => { const z = norm(n), y = norm(cross(z, Math.abs(dot(z, norm(ahead))) > 0.99 ? [0, 0, 1] : ahead)), x = cross(y, z); m.push().mul(axesMat(x, y, z, p)); fn(); return m.pop(); };
/** The same for walls: Z is the normal n, X runs to the right for somebody who looks at it, Y up. Signs are painted in it with the side 'here'. */
const facing = (m, p, n, fn) => { const z = norm(n), x = norm(cross(z, [0, 0, 1])); m.push().mul(axesMat(x, cross(x, z), z, p)); fn(); return m.pop(); };
/** Place on a casting (the rings given to G.casting) at an angle (0 = front, PI / 2 = right) and a height: { p, n } = point and normal. */
const onCasting = (rings, angle, z, y = 0) => {
    const at = (a, h) => { let i = 0; while (i < rings.length - 2 && rings[i + 1][0] < h) i++; const [A, B] = [rings[i], rings[i + 1]], t = (h - A[0]) / (B[0] - A[0]), v = (k, d) => { const p = A[k] ?? d, q = B[k] ?? d; return p + (q - p) * t; }, c = Math.cos(a), s = Math.sin(a), e = 2 / v(4, 2.2); return [v(3, 0) + Math.sign(c) * Math.abs(c) ** e * v(1) * (c > 0 ? v(5, 1) : 1), y + Math.sign(s) * Math.abs(s) ** e * v(2), h]; };
    const p = at(angle, z), side = sub(at(angle + 0.02, z), at(angle - 0.02, z)), up = sub(at(angle, z + 0.05), at(angle, z - 0.05));
    return { p, n: norm(cross(side, up)) };
};
/** Rounds the corners of a way through points: k points between two of them. */
export function smooth(points, k = 3) {
    if (points.length < 3 || k < 2) return points;
    const at = (i) => points[clamp(i, 0, points.length - 1)], out = [];
    for (let i = 0; i + 1 < points.length; i++) {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        for (let j = 0; j < k; j++) { const t = j / k; out.push(b.map((v, q) => 0.5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
    }
    return [...out, points[points.length - 1]];
}

// ---------------------------------------------------------------- surfaces
// Loose stones about `size` across: to which one a place belongs. tone = 0..1 of its own, dark = the gap to its neighbour, lit = -1..1 across it, from the shaded to the lit side.
function chunk(X, Y, Z, size) {
    const p = [X / size, Y / size, Z / size], c = p.map(Math.floor);
    let near = 9, next = 9, at = null;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
        const g = [c[0] + i, c[1] + j, c[2] + k], q = (n) => hash(g[0] * 7 + n, g[1] * 5 + g[2] * 131, 11 + n), d = [0, 1, 2].map((n) => p[n] - g[n] - 0.15 - q(n) * 0.7), l = Math.hypot(...d);
        if (l < near) { next = near; near = l; at = { d, tone: q(3) }; } else if (l < next) next = l;
    }
    return { tone: at.tone, dark: next - near < 0.1, lit: clamp((at.d[2] * 0.9 - at.d[0] * 0.5 - at.d[1] * 0.6) * 1.8, -1, 1) };
}
const stripes = (a, b, pitch, share = 0.5, props = {}) => M.make((o, s, t) => M.set(o, mod(s + t, pitch) < pitch * share ? a : b), props);
Object.assign(S, {
    // Plain painted armour: seams and bolts are real here, nothing is painted on.
    armour: M.paint('cream:4.6'), armourDark: M.paint('cream:3.7'), castArmour: M.paint('cream:4.7', { surface: 'cast' }), team: M.paint('team:4.4'), teamDark: M.paint('team:3.4'),
    fitting: M.paint('steel:3', { surface: 'plate' }), iron: M.paint('gun:4', { surface: 'cast' }), bright: M.paint('steel:6', { surface: 'none' }), inside: M.paint('cream:2.9', { edge: 0.4 }), gloom: M.dark('ink:2.4'),
    hubCap: M.paint('cream:4.4', { surface: 'cast' }),
    weld: M.make((o, s, t) => M.set(o, mod(t, 0.5) < 0.24 ? 'steel:3.4' : 'steel:4.4'), { edge: 0.2, kind: 'metal', surface: 'none' }),
    canvas: M.cloth('sand:3.4', { fold: 0.07, pitch: 1.6, surface: 'canvas' }), canvasDark: M.cloth('sand:2.4', { fold: 0.07, pitch: 1.6, surface: 'canvas' }),
    strap: M.paint('wood:2.2', { kind: 'none', surface: 'leather' }), leather: M.paint('wood:2.8', { kind: 'none', surface: 'leather' }),
    hose: M.paint('ink:5', { edge: 0.5, kind: 'none', surface: 'rubber' }), brass: M.paint('gold:3.8', { kind: 'metal', surface: 'none' }),
    cable: stripes('steel:5.4', 'steel:3.2', 0.36, 0.55, { edge: 0.2, kind: 'metal', surface: 'none' }),
    coil: M.make((o, s, t) => M.set(o, mod(t + s * 0.2, 0.4) < 0.2 ? 'steel:6' : 'ink:3'), { edge: 0, kind: 'metal', surface: 'none' }),
    brake: M.paint('gun:4.4', { surface: 'none' }), shovel: M.paint('steel:4', { surface: 'none' }), handle: M.paint('timber:3.8', { kind: 'wood', surface: 'none' }),
    can: M.paint('olive:3.8'), rolled: M.make((o, s, t, w, h) => { const x = s - w / 2, y = t - h / 2; M.set(o, 'sand:3.4', mod(Math.hypot(x, y) + (Math.atan2(y, x) / TAU) * 0.4, 0.4) < 0.18 ? 0.62 : 1); }, { edge: 0.3, kind: 'none', surface: 'canvas' }),
    grate: M.make((o, s, t) => M.set(o, mod(s, 0.5) < 0.2 || mod(t, 0.5) < 0.2 ? 'gun:3' : 'ink:2'), { edge: 0, kind: 'metal', surface: 'none' }),
    shield: M.make((o, s, t) => { const gap = mod(s + (mod(t, 1.2) < 0.6 ? 0.3 : 0), 0.6) < 0.26 && mod(t, 0.6) < 0.4; M.set(o, gap ? 'ink:3' : 'steel:4.2'); }, { edge: 0.6, kind: 'metal', surface: 'none' }),
    jacket: M.make((o, s, t) => M.set(o, mod(t, 0.42) < 0.2 ? 'gun:2.6' : 'gun:4.6'), { edge: 0.4, kind: 'metal', surface: 'none' }),
    // A pick: brass coloured shank, polished tip of hard metal. The drum: the rock has drawn bright lines around it, dust of ore sits in the corners of the vanes.
    pick: M.make((o, s, t, w, h) => M.set(o, t > h * 0.52 ? 'steel:6.4' : 'gold:4.2'), { edge: 0.4, kind: 'metal', surface: 'none' }), holder: M.paint('steel:4.6', { edge: 0.7, surface: 'cast' }), pickTip: M.paint('steel:6.4', { edge: 0.6, surface: 'none' }),
    spiral: M.make((o, s, t) => { const line = Math.floor(t * 5), scratch = noise3(s * 0.22, line * 1.7, 3) + hash(line, 4, 1) * 0.2; M.set(o, scratch > 0.78 ? 'steel:5' : scratch > 0.62 ? 'steel:4' : noise3(s * 0.7, t * 0.7, 9) > 0.66 ? 'gold:3' : 'steel:3'); }, { edge: 0.6, kind: 'metal', surface: 'none' }),
    vane: M.paint('steel:4.8', { edge: 1, surface: 'cast' }),
    conveyor: M.make((o, s) => M.set(o, mod(s, 0.8) < 0.2 ? 'ink:4' : 'ink:6'), { edge: 0, kind: 'none', surface: 'rubber' }),
    ore: M.make((o, s, t, w, h, X, Y, Z) => { const { tone, dark, lit } = chunk(X, Y, Z, 1.15); M.set(o, dark ? 'gold:2' : tone > 0.93 ? 'gold:6.2' : `gold:${(3.3 + tone * 1.5 + lit * 1.3).toFixed(1)}`); }, { edge: 0.5, kind: 'none', surface: 'none' }),
    skirt: M.paint('ink:6', { grain: 0.2, edge: 0.4, kind: 'none', surface: 'rubber' }),
    cage: M.make((o, s, t, w, h) => { const x = s - w / 2, y = t - h / 2, r = Math.hypot(x, y); if (mod(r, 0.8) < 0.2 || Math.abs(x) < 0.12 || Math.abs(y) < 0.12) M.set(o, 'steel:4.4'); else o.index = 0; }, { cut: true, edge: 0, surface: 'none' }),
    blade: M.paint('gun:4', { edge: 0.7, surface: 'none' }),
    // Lamps: the bulb glows, the reflector around it catches the sky, ribs in the glass.
    lens: M.make((o, s, t, w, h) => { const x = (s / w - 0.5) * 2, y = (t / h - 0.5) * 2, q = Math.hypot(x, y); if (q < 0.42) o.index = M.GLOW.head; else M.set(o, q < 0.62 ? 'white:6.4' : 'glass:5.4', (y > 0 ? 0.92 : 1.12) * (mod(s, 0.32) < 0.13 ? 0.86 : 1)); }, { edge: 0, casts: false, surface: 'glass' }),
    lensRed: M.make((o, s, t, w, h) => { if (Math.hypot(s / w - 0.5, t / h - 0.5) < 0.22) o.index = M.GLOW.tail; else M.set(o, 'red:4.6'); }, { edge: 0, casts: false, surface: 'glass' }),
    lensAmber: M.paint('orange:5', { edge: 0, kind: 'none', surface: 'glass' }),
    optic: M.make((o, s, t, w, h) => M.set(o, t / h > 0.72 ? 'glass:4.6' : s / w < 0.3 ? 'glass:3.4' : 'glass:1.8'), { edge: 0, surface: 'glass' }),
    tread: M.make((o, s, t, w, h) => { const v = mod(t, h / 5), u = mod(s + (Math.floor(t / (h / 5)) & 1) * 0.4, 0.8); M.set(o, v < 0.2 || u < 0.2 ? 'ink:3' : 'ink:5.6'); }, { edge: 0.2, kind: 'none', surface: 'rubber' }),
    gauge: M.make((o, s, t, w, h) => { const u = mod(s, 0.7) / 0.7 - 0.5, v = mod(t, 0.7) / 0.7 - 0.5, q = Math.hypot(u, v); M.set(o, q < 0.12 ? 'red:5' : q < 0.36 ? 'white:5' : q < 0.44 ? 'steel:6' : 'ink:4'); }, { edge: 0, kind: 'metal', surface: 'none' }),
});

// ---------------------------------------------------------------- letters and signs
// 5 x 7 dots, one number per column, the lowest bit on top.
const FONT = Object.fromEntries('0 3e5149453e|1 00427f4000|2 4261514946|3 2141454b31|4 1814127f10|5 2745454539|6 3c4a494930|7 0171090503|8 3649494936|9 064949291e|A 7e1111117e|B 7f49494936|C 3e41414122|D 7f4141221c|E 7f49494941|F 7f09090901|G 3e4149497a|H 7f0808087f|I 00417f4100|J 2040413f01|K 7f08142241|L 7f40404040|M 7f020c027f|N 7f0408107f|O 3e4141413e|P 7f09090906|Q 3e4151215e|R 7f09192946|S 4649494931|T 01017f0101|U 3f4040403f|V 1f2040201f|W 3f4038403f|X 6314081463|Y 0708700807|Z 6151494543|- 0008080800|. 0060600000|/ 2010080402'.split('|').map((v) => [v[0], v.slice(2).match(/../g).map((h) => parseInt(h, 16))]));
FONT[' '] = [0, 0, 0, 0, 0];
/** Is there paint at (u, v)? A letter is 3 wide and 5 high and starts every 4; v runs down from the top. */
const letter = (text, u, v) => { const i = clamp(Math.floor(u / 4), 0, text.length - 1), c = Math.floor(((u - i * 4) / 3) * 5), r = Math.floor((v / 5) * 7); return c >= 0 && c < 5 && r >= 0 && r < 7 && (FONT[text[i]][c] >> r) & 1; };
// Signs in the square from -1 to 1. A point lies in a star if it is inside of at least four of the five lines it is made of.
const SHAPES = {
    star: (x, y) => [0, 1, 2, 3, 4].filter((k) => x * Math.sin((k * TAU) / 5 + Math.PI) + y * Math.cos((k * TAU) / 5 + Math.PI) < 0.32).length >= 4,
    triangle: (x, y) => y > -0.8 && Math.abs(x) < (0.9 - y) * 0.55,
    bars: (x) => mod(x + 1, 0.8) < 0.45,
    ring: (x, y) => Math.abs(Math.hypot(x, y) - 0.72) < 0.24,
    cross: (x, y) => Math.max(Math.abs(x), Math.abs(y)) < 0.95 && Math.min(Math.abs(x), Math.abs(y)) < 0.26,
    plane: (x, y) => (Math.abs(x) < 0.15 && Math.abs(y) < 0.95) || (Math.abs(x) < 0.95 && Math.abs(y - 0.16 + Math.abs(x) * 0.3) < 0.2) || (Math.abs(x) < 0.4 && Math.abs(y + 0.74) < 0.13),
    eye: (x, y) => { const lid = 0.68 * (1 - x * x); return Math.abs(y) < lid && (Math.abs(y) > lid - 0.24 || Math.hypot(x, y) < 0.32); },
};

// ---------------------------------------------------------------- outlines and shells
// Outline of a hatch or an opening, grown by d: r = radius, or [length, width] for one with round corners.
const planOf = (r, n) => (Array.isArray(r) ? (d) => roundRect(-r[0] / 2 - d, -r[1] / 2 - d, r[0] / 2 + d, r[1] / 2 + d, Math.max(0.12, Math.min(...r) * 0.22 + d), Math.max(1, Math.round(n / 6))) : (d) => circle(0, 0, r + d, n, 0));
// Wall through [growth, height] pairs: upwards = outside, over the top and down again = inside.
const shell = (m, plan, rows, mat, opt = {}) => m.skin(rows.map(([d, z]) => plan(d).map(([x, y]) => [x, y, z])), mat, { crease: 40, ...opt });
const lid = (m, plan, d, z, mat, up = 1) => m.poly(plan(d).map(([x, y]) => [x, y, z]), [0, 0, up], mat);
// Superellipse: e = 2 is an ellipse, 4 almost a box.
/** Flat round lid of radius r at the height z that looks up (or down: up = -1). n - 2 */
const flatLid = (m, r, n, z, mat, up = 1, x = 0, y = 0) => m.poly(circle(x, y, r, n, 0).map(([a, b]) => [a, b, z]), [0, 0, up], mat);
const oval = (cx, cy, a, b, e, n, z, front = 1) => Array.from({ length: n }, (_, i) => { const t = (TAU * i) / n, c = Math.cos(t), s = Math.sin(t), k = 2 / e; return [cx + Math.sign(c) * Math.abs(c) ** k * a * (c > 0 ? front : 1), cy + Math.sign(s) * Math.abs(s) ** k * b, z]; });

export const G = {
    // ================================================================ running gear with belts
    /**
     * Both belts with sprocket, idler, road wheels on swing arms and return rollers.
     *   x0..x1, h        space the belts fill: length and height; y, w = middle and width of the right hand belt
     *   wheels, r        road wheels per side, or a list of their x from the front, and their radius with the tyre; below 1.8 they are the steel rollers of a crawler
     *   sprocket         end with the drive wheel, 'rear' or 'front'; teeth; idle = radius of the idler; lift = [sprocket, idler]: how far they hang below h
     *   returns, carry   rollers for the upper run and their radius; 0 = it lies on the road wheels
     *   disc, dish       colour of the wheels ('cream:4'); 'ribs', 'holes', 'dish' or 'flat'
     *   covered          a fender lies above: the upper run is not drawn from above
     *   skirted          [x0, x1] = where skirts hang before it too: the upper run and its rollers are drawn plainly there
     *   horns            guide horns per link: 1, 2, or 0 where wheels and skirts hide them
     *   lost, shed, fallen   for wrecks: belts that are gone (['L']), wheels without rubber (['L', 'R2']), wheels that are gone (['L2']) or lie on the ground
     *                    ({ L2: [x, y] }); all parts stay, so a belt that came off can be drawn with G.chain into the part trackL0
     * Parts trackL0… (belt), wheelL0…, armL0…, idlerL, sprocketL, rollerL0…; animations trackL, wheelsL, drivesL, rollersL, the same with R.
     * Returns { p, drive, other, road, … }: length of a link, circles { x, z, r } of the sprocket, the idler and the road wheels. 340 / 4600 / 12500 for five
     * wheels per side
     */
    track: (m, o) => track(m, o),
    /** Links along a way [[x, z], ...] at y = a..b, outside = left of the way: a belt that came off, a spare piece. 0 / 12 / 40 per link */
    chain: (m, points, a, b, o) => drawChain(m, points, a, b, o),
    // Spare links on a wall or a deck, w along Y, held by a bar with bolts. 0 / 12 / 40 each
    spareLinks(m, side, x, y, z, n = 3, { w = 4.6, pitch = 1.2, holder = true } = {}) {
        return small(m, () => onto(m, side, x, y, z, () => {
            drawChain(m, [[0, IN + 0.05], [n * pitch, IN + 0.05]], 0, w, { pitch, horns: 0 });
            if (!holder) return;
            for (const q of [0.24, 0.76]) { m.box(-0.35, w * q - 0.16, 0, n * pitch + 0.35, w * q + 0.16, IN + OUT + 0.18, S.fitting, { bevel: 0.06 }); tiny(m, () => { for (const u of [-0.12, n * pitch + 0.12]) m.lathe(u, w * q, [[0.13, IN + OUT + 0.18], [0.1, IN + OUT + 0.32]], S.bright, { n: 6, bottom: null }); }); }
        }));
    },

    // ================================================================ wheels with tyres
    /**
     * Wheel in its own frame: axis Z, outside +Z; lies flat as a spare wheel. r, w = radius and width of the tyre: lorry 4.6 x 2.56, car 2.52 x 1.6.
     * lugs = blocks of a cross-country tyre, 0 = road profile; rim = share of the radius; nuts; dish 'holes', 'spokes', 'cover', 'flat'; twin = second
     * tyre behind it. 40 / 170 / 560
     */
    tyre(m, r = 4.6, w = 2.56, { n, lugs = r > 3.4 ? 14 : 0, rim = 0.56, disc = 'cream:4', nuts = r > 3.4 ? 8 : 5, dish = 'holes', twin = false } = {}) {
        const a = w / 2, q = r * rim, paint = paintOf(disc), light = paintOf(lighter(disc, 0.8)), dark = paintOf(lighter(disc, -1)), floor = lugs ? r - 0.2 : r, deep = a - Math.min(1.1, w * 0.36), bulge = Math.min(0.12, w * 0.05);
        m.oneSided(() => {
            m.core(() => { m.lathe(0, 0, [[r, -a * 0.8], [r, a * 0.7], [q, a], [0, a * 0.5]], S.tyreFloor, { n: 8, ...RING, bands: [S.tyreFloor, S.tyreWall, paint] }); flatLid(m, r, 8, -a * 0.8, S.tyreFloor, -1); });
            m.detail(() => m.level(() => {
                m.lathe(0, 0, [[r * 0.88, -a], [floor, -a * 0.82], [floor, a * 0.82], [r * 0.93, a], [q, a * 0.9]], S.tyreWall, { n: n ?? 12, ...RING, bands: [S.tyreFloor, lugs ? S.tyreFloor : S.tread, S.tyreFloor, S.tyreWall] });
                m.lathe(0, 0, [[q, a * 0.9], [q * 0.88, a * 0.8], [q * 0.42, deep], [q * 0.3, a * 0.72], [0, a * 0.78]], paint, { n: 10, ...RING, bands: [light, dark, paint, light] });
            }, () => {
                const k = n ?? Math.min(20, seg(r) + 1);
                m.lathe(0, 0, [[r * 0.88, -a], [floor, -a * 0.8], [floor, a * 0.8], [r * 0.955, a * 0.97], [r * 0.8, a + bulge], [q + 0.06, a * 0.93]], S.tyreWall, { n: k, ...RING, smooth: true, bands: [S.tyreFloor, lugs ? S.tyreFloor : S.tread, S.tyreFloor, S.tyreWall, S.tyreWall] });
                m.lathe(0, 0, [[q + 0.04, a * 0.98], [q - 0.12, a * 0.97], [q - 0.18, a * 0.7], [q * 0.82, deep + 0.08], [q * 0.46, deep]], paint, { n: k, ...RING, bands: [light, dark, dark, paint] });
                m.lathe(0, 0, [[q * 0.46, deep], [q * 0.42, a * 0.66], [q * 0.24, a * 0.74], [q * 0.2, a * 0.92]], paint, { n: 10, open: false, bottom: null, top: light, bands: [paint, paint, light] });
                boltRing(m, q * 0.6, deep, nuts, Math.max(0.1, r * 0.035), S.bright, 0.2);
                if (dish !== 'flat') for (let i = 0; i < nuts; i++) { const t = ((i + 0.5) * TAU) / nuts + 0.2; m.push().rotZ(t).move(q * 0.76, 0, 0); flatLid(m, q * 0.085, 6, deep + 0.07, S.gloom); m.pop(); }
                // The valve
                m.rod([q * 0.8, 0, a * 0.7], [q * 0.74, 0, a * 0.95], 0.05, S.brass, { n: 4 });
            }));
            if (lugs) m.detail(() => m.level(() => lugsOf(m, r, a, floor, Math.round(lugs * 0.6), false), () => lugsOf(m, r, a, floor, lugs, true)));
            // The second tyre, and between the two the ring that holds them apart
            const rear = twin ? -w * 1.5 : -a;
            m.detail(() => m.level(() => { if (twin) m.lathe(0, 0, twinOf(r, w, a), S.tyreFloor, { n: 12, ...RING }); flatLid(m, r * 0.88, 12, rear, S.tyreFloor, -1); }, () => { const k = n ?? Math.min(20, seg(r) + 1); if (twin) m.lathe(0, 0, twinOf(r, w, a), S.tyreFloor, { n: k, ...RING }); flatLid(m, r * 0.88, k, rear, S.tyreFloor, -1); }));
        });
        return m;
    },
    /**
     * Axles with tyres on both sides, the front one first: list of x or { x, steer, twin }; y = middle of a tyre.
     * Parts wheelL0…, wheelR0…, for steered axles steerL, steerR (the second one steerL1 …); animations wheelsL, wheelsR. A vehicle that has belts too
     * gives its tyres another `name`: 'tyre' makes tyreL0… and tyresL. spring: true = leaf springs, 'coil', false; axle: false = none (cars with covered
     * bottoms); drive = [x, z] where the drive shaft starts. 160 / 700 / 1700 per axle with springs
     */
    wheels(m, list, { y, r = 4.6, w = 2.56, spring = true, axle = true, drive, name = 'wheel', ...tyre } = {}) {
        const home = m.now, own = m.real ? null : m.parts[home].name, axles = list.map((q) => (typeof q === 'number' ? { x: q } : q));
        m.both((s) => {
            const side = sideOf(s);
            let steering = 0;
            const names = axles.map(({ x, steer, twin }, i) => {
                let on = own;
                if (steer) { m.now = home; on = `steer${side}${steering++ || ''}`; m.part(on, { parent: own, pivot: [x, y - w / 2 - 0.4, r] }); }
                m.now = home;
                m.part(`${name}${side}${i}`, { parent: on, pivot: [x, y, r] });
                m.push().move(x, y, r).rotX(-RIGHT);
                G.tyre(m, r, w, { ...tyre, twin });
                m.pop();
                return `${name}${side}${i}`;
            });
            m.anim(`${name}s${side}`, { kind: 'wheel', parts: names, radius: r });
        });
        m.now = home;
        if (!axle && !spring) return m;
        if (m.real) m.part('axles', { parent: null });
        for (const { x, steer, twin } of axles) {
            const inner = y - w * (twin ? 1.55 : 0.55);
            if (axle) G.axle(m, x, r, inner, { steer, r: r * 0.09 });
            if (spring) m.both(() => (spring === 'coil' ? G.coilSpring(m, [x, inner - 1.2, r + 0.4], [x, inner - 1.2, r + 3.2], 0.5) : G.leafSpring(m, x, Math.min(inner - 0.7, y * 0.62), r + 0.5, r * 1.15)));
        }
        if (drive) { let from = [drive[0], 0, drive[1]]; for (const { x, steer } of axles) if (!steer) { G.driveShaft(m, from, [x + 0.9, 0, r]); from = [x - 0.9, 0, r]; } }
        m.now = home;
        return m;
    },
    // Axle beam with differential, brake drums and, if it steers, a track rod. 0 / 60 / 200
    axle(m, x, z, y, { steer = false, r = 0.4, mat = S.iron } = {}) {
        return small(m, () => m.level(() => { m.rod([x, -y, z], [x, y, z], r, mat, { n: 5, ...RING }); m.ball(x, 0, z, r * 2.6, mat, { n: 7, rows: 4 }); }, () => {
            m.push().move(x, 0, z).rotX(-RIGHT);
            m.lathe(0, 0, [[r, -y], [r, -r * 5], [r * 1.5, -r * 3.4], [r * 2.7, -r * 1.5], [r * 2.9, 0], [r * 2.7, r * 1.5], [r * 1.5, r * 3.4], [r, r * 5], [r, y]], mat, { n: 10, ...RING, smooth: true });
            for (const k of [-1, 1]) m.lathe(0, 0, [[r * 1.4, k * y - 0.9], [r * 4, k * y - 0.8], [r * 4, k * y - 0.1], [r * 1.4, k * y]], S.fitting, { n: 12, ...RING });
            m.pop();
            m.push().move(x + r * 2.2, 0, z).rotY(RIGHT).lathe(0, 0, [[r * 2.2, 0], [r * 2, 0.25], [r * 0.9, 0.5]], mat, { n: 9, bottom: null }).pop();
            if (steer) { m.rod([x - 1.6, -y + 0.6, z - 0.1], [x - 1.6, y - 0.6, z - 0.1], 0.13, S.bright, { n: 5 }); for (const k of [-1, 1]) m.rod([x, k * (y - 0.5), z], [x - 1.7, k * (y - 0.6), z - 0.1], 0.16, mat, { n: 4 }); }
        }));
    },
    // Leaf spring along X with its middle over the axle, shackles and U-bolts; l = half its length. 0 / 34 / 110
    leafSpring(m, x, y, z, l = 5, { leaves = 5, w = 0.7, mat = S.fitting } = {}) {
        const arc = (u, k) => z + k * 0.16 + (u / l) ** 2 * 0.9;
        return small(m, () => m.level(() => { for (const s of [-1, 1]) m.beam([x, y, z + 0.4], [x + s * l, y, z + 1.3], w, 0.5, mat); }, () => {
            for (let k = 0; k < leaves; k++) { const reach = l * (1 - ((leaves - 1 - k) * 0.72) / leaves), P = (t, q) => { const u = -reach + 2 * reach * t; return [x + u, arc(u, k) + q]; }; m.extrude('y', [...[0, 0.33, 0.67, 1].map((t) => P(t, 0)), ...[1, 0.67, 0.33, 0].map((t) => P(t, 0.13))], y - w / 2, y + w / 2, k & 1 ? S.fitting : mat); }
            for (const s of [-1, 1]) { m.push().move(x + s * l, y - w / 2 - 0.06, arc(l, leaves - 1) + 0.1).rotX(-RIGHT).cyl(0, 0, 0, w + 0.12, 0.2, 0.2, S.iron, { n: 7 }).pop(); m.box(x + s * l - 0.12, y - w / 2 - 0.1, arc(l, leaves - 1), x + s * l + 0.12, y + w / 2 + 0.1, arc(l, leaves - 1) + 1.1, mat); }
            for (const u of [-0.4, 0.4]) m.pipe([[x + u, y - w / 2 - 0.08, z - 0.5], [x + u, y - w / 2 - 0.08, z + 1], [x + u, y + w / 2 + 0.08, z + 1], [x + u, y + w / 2 + 0.08, z - 0.5]], 0.08, S.bright, { n: 4, open: true });
        }));
    },
    // Coil spring with a damper inside from a to b. 0 / 40 / 150
    coilSpring(m, a, b, r = 0.45, { turns = 5, mat = S.fitting } = {}) {
        return small(m, () => m.along(a, b, (l) => m.level(() => m.cyl(0, 0, 0, l, r * 0.8, r * 0.8, S.jacket, { n: 6 }), () => {
            const n = turns * 7;
            m.pipe(Array.from({ length: n + 1 }, (_, i) => { const t = (i / 7) * TAU; return [r * Math.cos(t), r * Math.sin(t), 0.12 + ((l - 0.24) * i) / n]; }), r * 0.17, mat, { n: 3, open: true });
            m.cyl(0, 0, 0, l, r * 0.42, r * 0.42, S.iron, { n: 7 });
        })));
    },
    // Shaft with joints at both ends. 0 / 22 / 80
    driveShaft(m, a, b, r = 0.26, mat = S.iron) {
        return small(m, () => m.level(() => m.rod(a, b, r, mat, { n: 5, ...RING }), () => { m.along(a, b, (l) => { m.lathe(0, 0, [[r * 0.6, 0.5], [r, 0.8], [r, l - 0.8], [r * 0.6, l - 0.5]], mat, { n: 8, ...RING }); for (const [z, k] of [[0, 1], [l, -1]]) { m.cyl(0, 0, z, z + 0.2 * k, r * 1.7, r * 1.7, S.fitting, { n: 8 }); m.box(-r * 0.4, -r * 1.3, z + 0.2 * k, r * 0.4, r * 1.3, z + 0.75 * k, S.bright); } }); }));
    },
    // Arched mud guard over a wheel. from, to = angles from the front (0) over the top (PI / 2) to the rear; edge = rolled rim. 24 / 50 / 130
    arch(m, x, z, r, y0, y1, mat = S.cream, { from = 0.1, to = Math.PI - 0.1, t = 0.16, n = 6, edge = true } = {}) {
        const line = (q, k) => Array.from({ length: k + 1 }, (_, i) => { const a = from + ((to - from) * i) / k; return [x + q * Math.cos(a), z + q * Math.sin(a)]; }), draw = (k) => m.extrude('y', [...line(r + t, k), ...line(r, k).reverse()], y0, y1, mat, { crease: 40 });
        lod(m, () => draw(4), () => draw(n), () => draw(n * 2));
        if (edge) tiny(m, () => m.pipe(line(r + t * 0.5, n * 2).map(([a, b]) => [a, y1, b]), t * 0.8, mat, { n: 4 }));
        return m;
    },
    // Rubber flap behind a wheel, hanging from z, with its clamp and bolts. 0 / 18 / 40
    mudFlap(m, x, y, z, w = 4, h = 4, mat = S.tyreFloor) { return small(m, () => { m.box(x - 0.07, y - w / 2, z - h, x + 0.07, y + w / 2, z, mat); m.box(x - 0.17, y - w / 2 - 0.06, z - 0.42, x + 0.17, y + w / 2 + 0.06, z + 0.02, S.fitting); G.studs(m, [x - 0.17, y - w / 2 + 0.3, z - 0.2], [x - 0.17, y + w / 2 - 0.3, z - 0.2], 3, [-1, 0, 0], 0.11); }); },

    // ================================================================ hull (one side, use m.both)
    /**
     * Sheet above a belt: 4 mm thick with pressed ribs, rolled edge, flaps with hinges at both ends and brackets towards the hull. front, rear = length of the
     * flaps (0 = none), drop = how far they slope down, lip = height of the outer edge. 24 / 120 / 330
     */
    fender(m, { x0, x1, y0, y1, z, t = 0.14, front = 3, rear = 2.4, drop = 1.4, lip = 0.5, brackets = 5, ribs = 7, mat = S.armour }) {
        const over = [...(rear ? [[x0 - rear, z - drop]] : []), [x0, z], [x1, z], ...(front ? [[x1 + front, z - drop]] : [])];
        const sheet = (k) => m.extrude('y', [...over, ...over.map(([x, q]) => [x, q - k]).reverse()], y0, y1, mat);
        m.core(() => sheet(0.3));
        return m.detail(() => {
            sheet(t);
            m.oneSided(() => {
                if (lip) for (let i = 0; i + 1 < over.length; i++) { const [[a, p], [b, q]] = [over[i], over[i + 1]]; m.poly([[a, y1 + 0.04, p + 0.09], [b, y1 + 0.04, q + 0.09], [b, y1 + 0.04, q - lip], [a, y1 + 0.04, p - lip]], [0, 1, 0], mat); m.poly([[a, y1 - 0.1, p], [b, y1 - 0.1, q], [b, y1 + 0.04, q + 0.09], [a, y1 + 0.04, p + 0.09]], [0, -0.5, 1], mat); m.poly([[a, y1 - 0.1, p - t], [b, y1 - 0.1, q - t], [b, y1 - 0.1, q - lip], [a, y1 - 0.1, p - lip]], [0, -1, 0], mat); m.poly([[a, y1 - 0.1, p - lip], [b, y1 - 0.1, q - lip], [b, y1 + 0.04, q - lip], [a, y1 + 0.04, p - lip]], [0, 0, -1], mat); }
                for (let i = 0; i < brackets; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / brackets; m.extrude('x', [[y0, z - 0.07], [y0 + (y1 - y0) * 0.54, z - 0.07], [y0, z + 1.1]], x - 0.06, x + 0.06, mat); }
            });
            tiny(m, () => {
                for (let i = 0; i < ribs; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / ribs + 0.6; m.extrude('y', [[x - 0.22, z - 0.03], [x - 0.08, z + 0.11], [x + 0.08, z + 0.11], [x + 0.22, z - 0.03]], y0 + 0.3, y1 - 0.3, mat); }
                for (const x of [x0, x1]) { m.rod([x, y0 + 0.1, z + 0.05], [x, y1 - 0.1, z + 0.05], 0.12, S.fitting, { n: 5 }); for (const q of [0.2, 0.5, 0.8]) m.box(x - 0.32, lerp([y0], [y1], q)[0] - 0.22, z - 0.02, x + 0.32, lerp([y0], [y1], q)[0] + 0.22, z + 0.1, S.fitting); }
            });
        });
    },
    /**
     * Side skirt of single plates with cut corners, hinges, bolts and a stiffening rib; mats take turns. lost(i) = the plate i is gone, bent(i) = angle by
     * which it hangs askew. 4 / 40 / 110 per plate
     */
    skirt(m, { x0, x1, y, z0, z1, t = 0.2, plates = 5, gap = 0.12, cut = 0.7, hinges = true, mats = [S.armour, S.team], lost = () => false, bent = () => 0 }) {
        const w = (x1 - x0) / plates;
        for (let i = 0; i < plates; i++) {
            if (lost(i)) continue;
            const a = x0 + i * w + gap / 2, b = x0 + (i + 1) * w - gap / 2, from = i === 0 ? cut * 2 : cut * 0.4, to = i === plates - 1 ? cut * 2 : cut * 0.4, mat = mats[i % mats.length], edge = [[a, z1], [a, z0 + from], [a + from, z0], [b - to, z0], [b, z0 + to], [b, z1]], k = bent(i);
            m.push();
            if (k) m.move((a + b) / 2, y, z1).rotX(k).rotY(k * 0.4).move(-(a + b) / 2, -y, -z1);
            m.core(() => m.poly(edge.map(([x, z]) => [x, y + t, z]), [0, 1, 0], mat));
            m.detail(() => {
                m.level(() => m.extrude('y', edge, y, y + t, mat), () => m.extrude('y', edge, y, y + t, mat, { bevel: 0.06 }));
                if (!hinges) return;
                m.oneSided(() => { for (const q of [0.22, 0.78]) { const x = a + (b - a) * q; m.level(() => m.poly([[x - 0.4, y + t + 0.12, z1 - 0.9], [x + 0.4, y + t + 0.12, z1 - 0.9], [x + 0.4, y + t + 0.12, z1 + 0.1], [x - 0.4, y + t + 0.12, z1 + 0.1]], [0, 1, 0], S.fitting), () => m.box(x - 0.4, y + t - 0.02, z1 - 0.9, x + 0.4, y + t + 0.12, z1 + 0.1, S.fitting)); m.fine(() => { m.rod([x - 0.45, y + t + 0.08, z1 + 0.1], [x + 0.45, y + t + 0.08, z1 + 0.1], 0.13, S.fitting, { n: 5, ...RING }); G.bolts(m, [-0.22, 0.22].map((u) => [x + u, y + t + 0.12, z1 - 0.55]), [0, 1, 0], 0.12); }); } });
                if (t < 0.5) tiny(m, () => m.box(a + 0.5, y + t - 0.02, (z0 + z1) / 2 - 0.12, b - 0.5, y + t + 0.09, (z0 + z1) / 2 + 0.12, mat, { bevel: 0.05 }));
            });
            m.pop();
        }
        return m;
    },
    // Bolt heads from a to b on a surface with the normal n: 3 cm = 0.13, flanges 5 cm = 0.2. 0 / 0 / 5 each, from r = 0.3 on they show at detail
    studs(m, a, b, count, n = [0, 0, 1], r = 0.13, mat = S.bright) { return G.bolts(m, Array.from({ length: count }, (_, i) => lerp(a, b, count > 1 ? i / (count - 1) : 0.5)), n, r, mat); },
    // The same at a list of places.
    bolts(m, list, n = [0, 0, 1], r = 0.13, mat = S.bright) { const N = norm(n); return (r >= 0.3 ? small : tiny)(m, () => { for (const p of list) m.along(p, add(p, scale(N, r * 0.8)), (l) => (r < 0.18 ? m.lathe(0, 0, [[r, 0], [0, l]], mat, { n: 5, ...RING }) : m.lathe(0, 0, [[r, 0], [r * 0.86, l]], mat, { n: 6, bottom: null }))); }); },
    // Ring of bolts around (x, y, z) in the present frame, on a surface that looks along Z. 0 / 0 / 13 each
    boltRing(m, x, y, z, R, n = 8, r = 0.13, mat = S.bright, first = 0) { return tiny(m, () => { m.push().move(x, y, z); boltRing(m, R, 0, n, r, mat, first); m.pop(); }); },
    // Bead of a weld from a to b, or along points. 0 / 0 / 6 per piece
    weld(m, a, b, r = 0.09) { return tiny(m, () => m.rod(a, b, r, S.weld, { n: 3, ...RING })); },
    seam(m, points, r = 0.09, mat = S.weld) { return tiny(m, () => m.pipe(points, r, mat, { n: 3, open: true })); },
    // Plate with slanted edges on top of another one, welded or bolted on. 10 / 18 / 18 and 5 per bolt
    plate(m, x0, y0, z0, x1, y1, z1, mat = S.armour, { bevel = 0.14, weld = false, bolts = 0, ...opt } = {}) {
        m.core(() => m.box(x0, y0, z0, x1, y1, z1, mat, opt)).detail(() => m.box(x0, y0, z0, x1, y1, z1, mat, { bevel, ...opt }));
        if (weld) G.seam(m, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z0]]);
        if (bolts) for (const y of [y0 + bevel + 0.3, y1 - bevel - 0.3]) G.studs(m, [x0 + bevel + 0.35, y, z1], [x1 - bevel - 0.35, y, z1], bolts);
        return m;
    },
    /**
     * Casting: a smooth body through rings [z, half length, half width, middle x, exponent of its outline (2 = ellipse, 4 = almost a box), longer front], bottom
     * to top. For turrets, mantlets, transmission covers. top = material of the flat roof, open = none, finish = 'plate' for a ground and polished one. 2 x rings x 10 / 18 / 30
     */
    casting(m, rings, mat = S.castArmour, { top, open = false, n = 30, crease = 50, y = 0, finish = 'cast' } = {}) {
        const draw = (k, list) => m.oneSided(() => { const rows = list.map(([z, a, b, x = 0, e = 2.2, f = 1]) => oval(x, y, a, b, e, k, z, f)); m.surface(finish, () => m.skin(rows, mat, { crease })); if (!open) m.poly(rows[rows.length - 1], [0, 0, 1], top ?? mat); });
        const few = rings.filter((_, i) => i === 0 || i === rings.length - 1 || i % 2 === 0);
        return lod(m, () => draw(10, few), () => draw(Math.round(n * 0.6), few), () => draw(n, rings));
    },

    // ================================================================ hatches and optics
    /**
     * Hatch: coaming with a sealing face, lid that bulges, hinges with springs, handle and lock. r = radius (2.4 = 60 cm across) or [length, width] with round
     * corners. With a `name` ('hatch0' …) the lid is a part that opens around its hinge at the rear, over a real opening in what was drawn before on this
     * part: painted walls, `inside` = 'ladder', 'seat', 'none', `deep` units down, or 'room': the source draws the room itself, the edge of the opening is `deep` thick (0); the point `hatch` is set. Without a name the lid is closed for good.
     * yaw = where the hinge does not lie; angle = how far it opens; swing = it turns away sideways around its left hinge and stays flat, below a turret;
     * ajar = angle at which it stands open already (states), gone = no lid. 34 / 429 / 881
     */
    hatch(m, x, y, z, r = 2.4, { yaw = 0, name, mat = S.armour, rim = mat, angle = 1.9, ajar = 0, swing = false, inside = 'seat', deep = inside === 'room' ? 0 : 8, blocks = 0, handle = true, gone = false, point = Boolean(name), look = 'hatch' } = {}) {
        if (blocks) return G.cupola(m, x, y, z, r, { yaw, name, mat, rim, angle, ajar, inside, deep, blocks, gone, point });
        const box = Array.isArray(r), l = box ? r[0] / 2 : r, wide = box ? r[1] / 2 : r, near = planOf(r, box ? 18 : seg(l) + 4), far = planOf(r, box ? 6 : 12), h = 0.32, hinge = swing ? [-l - 0.42, -wide * 0.42, h] : [-l - 0.42, 0, h];
        m.push().move(x, y, z).rotZ(yaw);
        m.core(() => { const p = planOf(r, 8); shell(m, p, [[0.2, 0], [0.12, h + 0.3]], mat); lid(m, p, 0.12, h + 0.3, mat); });
        if (name) {
            m.detail(() => bore(m, far(-0.12), -0.8, 0.6));
            // From afar a dark shaft is enough. Damaged models have no level for near: through an edge of its own thickness one looks into the room.
            const isRoom = inside === 'room', open = isRoom && deep > 0 && m.damaged;
            small(m, () => m.level(() => well(m, far, isRoom && !open ? 8 : deep, open ? inside : 'none', l, wide), () => well(m, near, deep, inside, l, wide, h, far)));
        }
        small(m, () => {
            m.level(() => shell(m, far, [[0.34, -0.05], [0.28, h - 0.08], [-0.12, h - 0.06]], rim), () => shell(m, near, [[0.4, -0.05], [0.24, h - 0.1], [0.16, h - 0.02], [-0.02, h - 0.02], [-0.12, h - 0.14]], rim));
            // Bearings of the hinge on the deck
            for (const s of [-1, 1]) m.extrude('y', [[-l - 0.75, -0.05], [-l - 0.12, -0.05], [-l - 0.2, h + 0.2], [-l - 0.66, h + 0.2]], s * wide * 0.42 - 0.2, s * wide * 0.42 + 0.2, rim);
            m.fine(() => { G.weld(m, [-l - 0.75, -wide * 0.42 - 0.2, 0.02], [-l - 0.75, wide * 0.42 + 0.2, 0.02]); coil(m, [-l - 0.42, -wide * 0.42 + 0.24, h], [-l - 0.42, wide * 0.42 - 0.24, h], 0.16); });
        });
        if (point) m.point(look, 0, 0, h);
        const home = m.now;
        if (name) m.part(name, { parent: m.parts[home].name, pivot: hinge, open: { axis: swing ? [0, 0, 1] : [0, 1, 0], angle: -Math.max(0.05, angle - ajar) } });
        if (ajar) m.move(...hinge)[swing ? 'rotZ' : 'rotY'](-ajar).move(...scale(hinge, -1));
        // A lid that turns away flat must pass above the coaming
        if (swing) m.move(0, 0, 0.05);
        if (!gone) small(m, () => {
            m.level(() => { shell(m, far, [[0.1, h - 0.02], [0.13, h + 0.24], [-l * 0.2, h + 0.36]], mat, { crease: 30 }); lid(m, far, -l * 0.2, h + 0.36, mat); lid(m, far, 0.1, h - 0.02, S.inside, -1); }, () => {
                shell(m, near, [[-0.06, h - 0.02], [0.14, h + 0.02], [0.15, h + 0.2], [0.04, h + 0.3], [-l * 0.46, h + 0.42]], mat, { crease: 24 });
                lid(m, near, -l * 0.46, h + 0.42, mat); lid(m, near, -0.06, h - 0.02, S.inside, -1);
                if (!swing) { shell(m, far, [[-l * 0.32, h - 0.2], [-l * 0.24, h - 0.02]], S.leather); lid(m, far, -l * 0.32, h - 0.2, S.leather, -1); }
                // Lock in the middle, stop and catch in front
                m.lathe(l * 0.12, 0, [[0.42, h + 0.4], [0.34, h + 0.52], [0.13, h + 0.58]], rim, { n: 7, bottom: null }); m.box(l - 0.3, -0.22, h + 0.24, l + 0.34, 0.22, h + 0.36, rim);
            });
            for (const s of [-1, 1]) m.extrude('y', [[-l - 0.6, h - (swing ? 0 : 0.1)], [-l - 0.42, h + 0.2], [-l * 0.5, h + 0.5], [-l * 0.42, h + 0.36], [-l - 0.2, h - 0.05]], s * wide * 0.42 - 0.13, s * wide * 0.42 + 0.13, rim);
            if (handle) { G.handle(m, [l * 0.45, -wide * 0.32, h + 0.34], [l * 0.45, wide * 0.32, h + 0.34], [0, 0, 0.5], S.fitting, 0.1); if (!swing) m.fine(() => G.handle(m, [l * 0.3, -wide * 0.3, h - 0.1], [l * 0.3, wide * 0.3, h - 0.1], [0, 0, -0.5], S.bright, 0.08)); }
        });
        m.now = home;
        return m.pop();
    },
    /**
     * Cupola of the commander: collar with `blocks` periscopes around it, turning ring with a rail, lid that opens to the front. r = radius of the lid.
     * Options as for hatch. 40 / 420 / 1000
     */
    cupola(m, x, y, z, r = 2.4, { yaw = 0, name, mat = S.armour, rim = mat, angle = 1.75, ajar = 0, inside = 'seat', deep = inside === 'room' ? 0 : 8, blocks = 5, from = -1.1, to = 1.1, h = 1.15, gone = false, point = Boolean(name) } = {}) {
        const R = r + 0.72, n = seg(R) + 3;
        m.push().move(x, y, z).rotZ(yaw);
        m.core(() => m.cyl(0, 0, -0.1, h + 0.5, R, r, mat, { n: 9 }));
        if (name) { m.detail(() => bore(m, circle(0, 0, r - 0.1, 12, 0), -0.8, 0.8)); small(m, () => m.level(() => well(m, planOf(r, 10), deep, inside === 'room' ? inside : 'none', r, r, h), () => well(m, planOf(r, n), deep, inside, r, r, h, planOf(r, 10)))); }
        small(m, () => {
            m.level(() => m.lathe(0, 0, [[R + 0.2, -0.05], [R, h * 0.72], [r + 0.34, h], [r - 0.12, h]], mat, { n: 13, ...RING }), () => {
                m.lathe(0, 0, [[R + 0.3, -0.05], [R + 0.26, 0.12], [R + 0.04, 0.2], [R, h * 0.7], [r + 0.4, h - 0.02], [r + 0.08, h + 0.02], [r - 0.12, h - 0.12]], mat, { n, ...RING });
                boltRing(m, R + 0.17, 0.14, 12, 0.12);
            });
            for (let i = 0; i < blocks; i++) { const a = blocks === 1 ? (from + to) / 2 : from + ((to - from) * i) / (blocks - 1); m.push().rotZ(a).move(R - 0.42, 0, h * 0.34); optic(m, 1.25, 0.86, 0.62, rim); m.pop(); }
        });
        if (point) m.point('hatch', 0, 0, h);
        m.pop();
        const home = m.now;
        m.push().move(x, y, z).rotZ(yaw + Math.PI);
        if (name) m.part(name, { parent: m.parts[home].name, pivot: [-r - 0.3, 0, h + 0.1], open: { axis: [0, 1, 0], angle: -Math.max(0.05, angle - ajar) } });
        if (ajar) m.move(-r - 0.3, 0, h + 0.1).rotY(-ajar).move(r + 0.3, 0, -h - 0.1);
        if (!gone) small(m, () => {
            const p = planOf(r, n), f = planOf(r, 12);
            m.level(() => { shell(m, f, [[0.1, h], [0.12, h + 0.26], [-r * 0.3, h + 0.42]], mat, { crease: 30 }); lid(m, f, -r * 0.3, h + 0.42, mat); lid(m, f, 0.1, h, S.inside, -1); }, () => {
                shell(m, p, [[-0.06, h], [0.12, h + 0.04], [0.13, h + 0.2], [0.02, h + 0.3], [-r * 0.56, h + 0.5]], mat, { crease: 24 }); lid(m, p, -r * 0.56, h + 0.5, mat); lid(m, p, -0.06, h, S.inside, -1); shell(m, f, [[-r * 0.32, h - 0.2], [-r * 0.24, h + 0.02]], S.leather); lid(m, f, -r * 0.32, h - 0.2, S.leather, -1);
            });
            for (const s of [-1, 1]) m.extrude('y', [[-r - 0.55, h - 0.08], [-r - 0.4, h + 0.3], [-r * 0.45, h + 0.56], [-r * 0.4, h + 0.42], [-r - 0.05, h]], s * r * 0.34 - 0.13, s * r * 0.34 + 0.13, rim);
            G.handle(m, [r * 0.5, -r * 0.3, h + 0.36], [r * 0.5, r * 0.3, h + 0.36], [0, 0, 0.45], S.fitting, 0.1);
        });
        m.now = home;
        return m.pop();
    },
    // Grab handle from a to b, 3 cm thick, standing off a deck by `up`. 0 / 18 / 40
    handle(m, a, b, up = [0, 0, 0.6], mat = S.fitting, r = 0.11) { const t = [a, add(a, up), add(b, up), b], c = scale(sub(b, a), 0.12); return small(m, () => m.level(() => m.pipe(t, r, mat, { n: 3, open: true }), () => m.pipe([a, add(a, scale(up, 0.7)), add(add(a, up), c), add(sub(b, c), up), add(b, scale(up, 0.7)), b], r, mat, { n: 5, open: true }))); },
    // Rail along points on posts. 0 / 6 per piece / 12
    handrail(m, points, { r = 0.12, posts = 2, up = [0, 0, -0.7], mat = S.fitting } = {}) { return small(m, () => { m.level(() => m.pipe(points, r, mat, { n: 3, open: true }), () => m.pipe(points, r, mat, { n: 6 })); const at = (t) => { const q = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(q)); return lerp(points[i], points[i + 1], q - i); }; for (let i = 0; i < posts; i++) { const p = at(posts > 1 ? i / (posts - 1) : 0.5); m.rod(p, add(p, up), r * 0.9, mat, { n: 3, ...RING }); } }); },
    // Foot step: bent bar on a wall. 0 / 18 / 50
    step(m, side, x, y, z, w = 2, d = 0.9, mat = S.fitting) { return small(m, () => onto(m, side, x, y, z, () => { m.pipe([[-w / 2, 0.5, 0], [-w / 2, 0, d], [w / 2, 0, d], [w / 2, 0.5, 0]], 0.13, mat, { n: 4, open: true }); tiny(m, () => { for (const s of [-1, 1]) m.box((s * w) / 2 - 0.24, 0.2, 0, (s * w) / 2 + 0.24, 0.8, 0.08, mat); }); })); },
    // Lifting eye on a surface with the normal n: bent bar with feet. 0 / 24 / 70
    eye(m, x, y, z, n = [0, 0, 1], r = 0.45, mat = S.fitting) { return small(m, () => upon(m, [x, y, z], n, () => { const bow = (k) => Array.from({ length: k + 1 }, (_, i) => { const a = (Math.PI * i) / k; return [r * Math.cos(a), 0, 0.12 + r * 1.15 * Math.sin(a)]; }); m.level(() => m.pipe(bow(2), r * 0.28, mat, { n: 3, open: true }), () => { m.pipe(bow(4), r * 0.28, mat, { n: 3, open: true }); for (const s of [-1, 1]) m.lathe(s * r, 0, [[r * 0.52, -0.05], [r * 0.28, 0.16]], S.weld, { n: 5, ...RING }); }); })); },
    // Periscope that looks along yaw, 16 x 10 x 8 cm with hood and guard. 0 / 14 / 40
    periscope(m, x, y, z, yaw = 0, k = 1) { return small(m, () => { m.push().move(x, y, z).rotZ(yaw).scale(k); optic(m, 1.3, 0.8, 0.7, S.fitting); m.pop(); }); },
    // Sight with an armoured head and shutters, w x d x h. 10 / 26 / 90
    sight(m, x, y, z, { yaw = 0, w = 1.9, d = 1.7, h = 1.5, mat = S.armour, windows = 1 } = {}) {
        m.push().move(x, y, z).rotZ(yaw);
        m.core(() => m.box(-d / 2, -w / 2, -0.1, d / 2, w / 2, h, mat));
        small(m, () => {
            m.extrude('y', [[-d / 2, -0.1], [d / 2, -0.1], [d / 2, h * 0.94], [d * 0.36, h], [-d * 0.3, h], [-d / 2, h * 0.7]], -w / 2, w / 2, mat, { bevel: 0.1 });
            for (let i = 0; i < windows; i++) { const u = ((i + 0.5) / windows - 0.5) * w * 0.84, q = (w * 0.34) / windows; m.push().move(d / 2, u, h * 0.52).mul(axesMat([0, 1, 0], [0, 0, 1], [1, 0, 0])); m.lathe(0, 0, [[q * 1.3, 0], [q * 1.25, 0.16], [q, 0.16], [q, 0.02]], S.fitting, { n: 8, ...RING }); m.poly(circle(0, 0, q, 8).map(([a, b]) => [a, b, 0.03]), [0, 0, 1], S.optic); m.pop(); }
            tiny(m, () => { m.box(d / 2 - 0.1, -w / 2 - 0.05, h * 0.95, d / 2 + 0.45, w / 2 + 0.05, h * 1.04, mat, { bevel: 0.04 }); m.rod([d / 2 + 0.1, w / 2 + 0.06, h * 0.2], [d / 2 + 0.1, w / 2 + 0.06, h * 0.86], 0.1, S.fitting, { n: 5 }); for (const s of [-1, 1]) for (const u of [-0.3, 0.3]) m.lathe(u * d, s * w * 0.36, [[0.12, h], [0.08, h + 0.09]], S.bright, { n: 5, bottom: null }); });
        });
        return m.pop();
    },
    // Vision block or gun port with a hood in a wall. 0 / 24 / 44
    visionBlock(m, side, x, y, z, w = 1.6, h = 0.6) { return small(m, () => onto(m, side, x, y, z, () => { m.box(-w / 2 - 0.16, -h / 2 - 0.16, -0.05, w / 2 + 0.16, h / 2 + 0.16, 0.18, S.fitting, { bevel: 0.05 }); m.poly([[-w / 2, -h / 2, 0.24], [w / 2, -h / 2, 0.24], [w / 2, h / 2, 0.24], [-w / 2, h / 2, 0.24]], [0, 0, 1], S.optic); m.box(-w / 2 - 0.2, h / 2 + 0.06, 0, w / 2 + 0.2, h / 2 + 0.18, 0.5, S.fitting); })); },

    // ================================================================ lamps
    /**
     * Head lamp 19 cm across: bowl, rim, glass with ribs over a bulb that glows, bracket, wire, guard of bent bars; the point `lamp` is set. broken = the glass is
     * gone; cover = blackout hood with slits; it stands on a plate 1.9 r below its middle. point: false = a search light that does not count as lamp. 24 / 151 / 362
     */
    headlamp(m, x, y, z, r = 0.8, { side = '+x', guard = true, mat = S.fitting, broken = false, cover = false, point = true } = {}) {
        return onto(m, side, x, y, z, () => {
            m.oneSided(() => m.core(() => { m.lathe(0, 0, [[r * 0.5, -r], [r * 1.05, 0]], mat, { n: 7, open: true }); flatLid(m, r * 1.05, 7, 0, S.lens); }));
            small(m, () => {
                const glassy = (n, q) => m.texels(9, () => m.poly(circle(0, 0, r * 0.94, n).map(([a, b]) => [a, b, q]), [0, 0, 1], broken ? S.gloom : S.lens));
                m.level(() => { m.lathe(0, 0, [[r * 0.5, -r * 1.1], [r * 1.1, 0.02], [r * 0.94, 0.12]], mat, { n: 8, ...RING, bottom: mat, bands: [mat, S.bright] }); if (cover) hood(m, r, 8, mat); else glassy(8, 0.08); }, () => {
                    const n = seg(r) + 3;
                    m.lathe(0, 0, [[r * 0.24, -r * 1.22], [r * 0.74, -r * 0.92], [r * 0.97, -r * 0.4], [r, -0.04]], mat, { n, ...RING, bottom: mat, smooth: true });
                    m.lathe(0, 0, [[r * 0.97, -0.14], [r * 1.12, 0.05], [r * 0.93, 0.1]], S.bright, { n, ...RING });
                    if (cover) hood(m, r, n, mat); else if (broken) { m.lathe(0, 0, [[r * 0.93, 0.04], [r * 0.7, -r * 0.5], [r * 0.2, -r * 0.8]], S.bright, { n, bottom: null, top: S.gloom }); } else glassy(n, 0.08);
                    m.rod([0, -r * 0.6, -r * 0.9], [0, -r * 1.7, -r * 1.5], 0.07, S.hose, { n: 4, ...RING });
                });
                m[guard ? 'fine' : 'detail'](() => m.box(-r * 0.22, -r * 1.75, -r * 0.7, r * 0.22, -r * 0.8, -r * 0.35, mat));
                // Foot plate, and hoops that stand on it, run in front of the glass and come down again behind the bowl
                m.box(-r * 0.85, -r * 1.9, -r * 1.5, r * 0.85, -r * 1.72, guard ? r * 0.72 : -r * 0.1, mat);
                if (guard) m.level(() => m.pipe([[0, -r * 1.75, r * 0.6], [0, r * 0.5, r * 0.66], [0, r * 1.3, r * 0.1], [0, r * 1.1, -r * 0.9], [0, -r * 1.75, -r * 1.36]], 0.1, mat, { n: 3, open: true }), () => { for (const u of [-0.62, 0.62]) { const hoop = [[u * r, -r * 1.75, r * 0.6], [u * r, r * 0.5, r * 0.66], [u * r, r * 1.3, r * 0.1], [u * r, r * 1.1, -r * 0.9], [u * r, -r * 1.75, -r * 1.36]]; m.pipe([hoop[0], ...smooth(hoop.slice(1, 4), 2), hoop[4]], 0.1, mat, { n: 3, open: true }); } });
                if (guard) tiny(m, () => { m.rod([-r * 0.62, r * 0.3, r * 0.67], [r * 0.62, r * 0.3, r * 0.67], 0.08, mat, { n: 4 }); m.rod([-r * 0.62, r * 1.22, -r * 0.3], [r * 0.62, r * 1.22, -r * 0.3], 0.08, mat, { n: 4 }); });
            });
            if (point) m.point('lamp', 0, 0, 0.3);
        });
    },
    // Tail lamp with a hood on a wall: red glass, amber glass. 8 / 26 / 60
    tailLamp(m, x, y, z, { side = '-x', w = 1.5, h = 0.8 } = {}) {
        return onto(m, side, x, y, z, () => {
            m.core(() => m.box(-w / 2, -h / 2, -0.05, w / 2, h / 2, 0.3, S.tail));
            small(m, () => { m.box(-w / 2, -h / 2, -0.05, w / 2, h / 2, 0.22, S.fitting, { bevel: 0.06 }); m.texels(8, () => { m.poly([[-w * 0.44, -h * 0.4, 0.31], [w * 0.1, -h * 0.4, 0.31], [w * 0.1, h * 0.4, 0.31], [-w * 0.44, h * 0.4, 0.31]], [0, 0, 1], S.lensRed); m.poly([[w * 0.16, -h * 0.4, 0.31], [w * 0.44, -h * 0.4, 0.31], [w * 0.44, h * 0.4, 0.31], [w * 0.16, h * 0.4, 0.31]], [0, 0, 1], S.lensAmber); }); m.box(-w / 2 - 0.08, h / 2, -0.02, w / 2 + 0.08, h / 2 + 0.09, 0.46, S.fitting); });
            G.bolts(m, [[-w * 0.4, h * 0.42, 0.22], [w * 0.4, -h * 0.42, 0.22]], [0, 0, 1], 0.07);
        });
    },
    // Warning lamp on a foot that flashes; `name` = its part and animation. 25 / 80 / 160
    beacon(m, x, y, z, r = 0.7, { name = 'beacon', light: colour = 'flame', seconds = 1.1, glass = 'orange:4' } = {}) {
        const home = m.now, pane = M.paint(glass, { kind: 'none', gloss: 1, surface: 'glass' }), dome = (k, mat, n) => m.lathe(x, y, [[r * k, z + 0.42], [r * k, z + 0.42 + r * 0.9], [r * 0.7 * k, z + 0.42 + r * 1.5], [0, z + 0.42 + r * (1.4 + k * 0.4)]], mat, { n, ...RING, smooth: true });
        small(m, () => m.level(() => m.lathe(x, y, [[r * 1.3, z - 0.02], [r * 1.1, z + 0.42]], S.fitting, { n: 7, bottom: null }), () => m.lathe(x, y, [[r * 1.3, z - 0.02], [r * 1.25, z + 0.24], [r * 1.05, z + 0.42]], S.fitting, { n: seg(r) + 2, bottom: null })));
        lod(m, () => dome(1, pane, 5), () => dome(1, pane, 7), () => dome(1, pane, seg(r) + 2));
        m.part(name, { parent: m.parts[home].name });
        small(m, () => dome(1.05, M.light(colour), 9));
        m.now = home;
        m.anim(name, { kind: 'blink', part: name, seconds, on: 0.5 });
        return m;
    },

    // ================================================================ engine
    /**
     * Exhaust pipe along points: hollow end, clamps, perforated heat shield around its longest piece; the point `exhaust` is set.
     * r = 0.6 (15 cm across). 40 / 130 / 330
     */
    exhaust(m, points, r = 0.6, { mat = S.iron, shield = true, clamps = shield, flap = false } = {}) {
        const b = points.at(-1), way = points.slice(1).map((p, i) => [points[i], p, length(sub(p, points[i]))]), [p, q, l] = way.reduce((x, y) => (y[2] > x[2] ? y : x)), t = Math.max(0.08, r * 0.16);
        const bent = points.length > 2 ? smooth(points, 2) : points, near = seg(r) + 3;
        // The open end: a collar and the dark wall inside, no longer than the last piece of the pipe
        const mouth = (line, deep, rows, n) => { const [a, c] = line.slice(-2), last = length(sub(c, a)); m.along(sub(c, scale(norm(sub(c, a)), Math.min(r * deep, last))), c, (k) => m.lathe(0, 0, rows(k), S.gloom, { n, bottom: null, bands: [...rows(k).slice(2).map(() => mat), S.gloom], top: S.gloom })); };
        m.oneSided(() => lod(m, () => m.pipe(points, r, mat, { n: 5 }), () => { m.pipe(points, r, mat, { n: 7, open: true }); mouth(points, 1, (k) => [[r + 0.06, k - 0.25], [r + 0.06, k], [r - t, k], [r - t, 0]], 7); }, () => { m.pipe(bent, r, mat, { n: near, open: true }); mouth(bent, 2.4, (k) => [[r, k - 0.3], [r + 0.08, k - 0.26], [r + 0.08, k], [r - t, k], [r - t, 0]], near); }));
        small(m, () => {
            if (shield && l > r * 4) m.along(lerp(p, q, 0.14), lerp(p, q, 0.86), (k) => { m.level(() => m.lathe(0, 0, [[r, 0], [r + 0.24, 0.3], [r + 0.24, k - 0.3], [r, k]], S.shield, { n: 6, ...RING }), () => m.lathe(0, 0, [[r + 0.16, 0], [r + 0.26, 0.06], [r + 0.26, k - 0.06], [r + 0.16, k]], S.shield, { n: seg(r) + 5, ...RING })); if (clamps) m.fine(() => { for (const u of [k * 0.12, k * 0.88]) { m.lathe(0, 0, [[r + 0.33, u - 0.13], [r + 0.33, u + 0.13]], S.bright, { n: seg(r) + 5, ...RING }); m.box(r + 0.3, -0.12, u - 0.12, r + 0.62, 0.12, u + 0.12, S.fitting); } }); });
            if (flap) m.push().move(...b).rotY(-0.5).lathe(0, 0, [[r + 0.1, 0.05], [r, 0.16]], S.fitting, { n: 8 }).pop();
        });
        return m.point('exhaust', ...b);
    },
    /**
     * Air intake in a deck: frame, slats at an angle over a dark room cut into the deck. across = direction the slats lie in ('x' or 'y'), pitch = distance of the slats, h =
     * height of the frame, mesh = wire on top, deep = depth of the room. 10 / 60 / 200
     */
    engineGrille(m, x0, y0, x1, y1, z, { across = 'x', pitch = 0.9, h = 0.3, mat = S.fitting, frame = mat, mesh = false, deep = 1.6, bars = 0 } = {}) {
        const w = x1 - x0, d = y1 - y0, plan = (k) => [[x0 - k, y0 - k], [x1 + k, y0 - k], [x1 + k, y1 + k], [x0 - k, y1 + k]], at = (u, v, k) => (across === 'x' ? [v ? x1 : x0, u, z + k] : [u, v ? y1 : y0, z + k]);
        m.core(() => m.box(x0, y0, z - 0.1, x1, y1, z + h, frame, { top: S.grate }));
        m.detail(() => bore(m, plan(-0.02), -0.8 + z, 0.8 + z));
        return small(m, () => {
            const n = Math.max(2, Math.round((across === 'x' ? d : w) / pitch)), p = across === 'x' ? y0 : x0, step = (across === 'x' ? d : w) / n;
            shell(m, plan, [[0.32, z - 0.05], [0.28, z + h], [0, z + h], [0, z - deep]], frame, { crease: 5, mats: (r) => (r === 2 ? S.gloom : frame) });
            m.poly(plan(0).map(([a, b]) => [a, b, z - deep]), [0, 0, 1], S.gloom);
            for (let i = 0; i < n; i++) {
                const u = p + step * (i + 0.18), e = step * 0.72, lean = (k, q) => [at(u + k, 0, q), at(u + k, 1, q)], out = across === 'x' ? [0, 1, 0] : [1, 0, 0];
                const [A, B] = lean(0, h * 0.8), [C, D] = lean(e, -0.5);
                m.level(() => { m.poly([A, B, D, C], add([0, 0, 1], scale(out, 0.9)), mat); m.poly([A, B, D, C], add([0, 0, -1], scale(out, -0.9)), mat); }, () => {
                    const [E, F] = lean(-0.09, h * 0.72), [I, J] = lean(e - 0.09, -0.58);
                    m.poly([A, B, D, C], add([0, 0, 1], scale(out, 0.9)), mat); m.poly([E, F, J, I], add([0, 0, -1], scale(out, -0.9)), mat); m.poly([A, B, F, E], [0, 0, 1], S.bright);
                });
            }
            tiny(m, () => { for (let i = 0; i < bars; i++) { const t = (i + 1) / (bars + 1); across === 'x' ? m.box(x0 + w * t - 0.1, y0, z + h * 0.7, x0 + w * t + 0.1, y1, z + h + 0.05, frame) : m.box(x0, y0 + d * t - 0.1, z + h * 0.7, x1, y0 + d * t + 0.1, z + h + 0.05, frame); } for (const [a, b] of plan(0.15)) m.lathe(a, b, [[0.13, z + h], [0.09, z + h + 0.1]], S.bright, { n: 5, bottom: null }); });
            if (mesh) m.poly(plan(0.05).map(([a, b]) => [a, b, z + h + 0.06]), [0, 0, 1], S.mesh);
        });
    },
    // Round fan below a grille in a deck: ring, bars, blades in a dark well. 14 / 110 / 260
    fanGrille(m, x, y, z, r = 2.6, { blades = 7, h = 0.3, mat = S.fitting, deep = 1.4, rings = 3 } = {}) {
        m.core(() => m.cyl(x, y, z - 0.1, z + h, r + 0.3, r + 0.2, mat, { n: 8, top: S.grate }));
        m.push().move(x, y, z);
        m.detail(() => bore(m, circle(0, 0, r - 0.05, 14, 0), -0.8, 0.8));
        small(m, () => {
            const n = seg(r) + 4;
            const ring = (k) => { m.lathe(0, 0, [[r + 0.36, -0.05], [r + 0.3, h], [r, h], [r, -deep]], mat, { n: k, ...RING, bands: [mat, mat, S.gloom] }); flatLid(m, r, k, -deep, S.gloom); };
            m.level(() => ring(r > 2.4 ? 12 : 10), () => { ring(n); m.lathe(0, 0, [[r * 0.24, -0.8], [r * 0.2, -0.3], [0, -0.2]], mat, { n: 8, ...RING }); });
            for (const a of [0, RIGHT]) m.push().rotZ(a + 0.4).box(-r, -0.09, h - 0.2, r, 0.09, h, mat).pop();
            m.fine(() => { for (let k = 1; k < rings; k++) m.lathe(0, 0, [[(r * k) / rings + 0.08, h - 0.04], [(r * k) / rings - 0.08, h - 0.02]], mat, { n: 14, ...RING }); boltRing(m, r + 0.16, h, 10, 0.11); });
        });
        // Blades are seen from both sides
        m.detail(() => { for (let i = 0; i < blades; i++) m.push().rotZ((i * TAU) / blades).poly([[r * 0.2, -r * 0.08, -0.5], [r * 0.95, -r * 0.24, -0.35], [r * 0.95, r * 0.2, -0.8], [r * 0.2, r * 0.08, -0.7]], [0, 0.4, 1], S.iron).pop(); });
        return m.pop();
    },

    // ================================================================ things carried along
    // Tools in clamps on a wall or a deck ('top'), lying along X: shovel, axe, pick, bar, sledge, jack, saw, extinguisher. 0 / 34 / 90 each
    tools(m, side, x, y, z, list = ['shovel', 'axe', 'bar'], { gap = 1.15, clamps = true } = {}) {
        const stick = (l, r = 0.14, x0 = 0) => m.level(() => m.box(x0, -r, 0.12, l, r, 0.12 + 2 * r, S.handle), () => { m.push().move(x0, 0, 0.12 + r).rotY(RIGHT).lathe(0, 0, [[r * 0.8, 0], [r * 1.15, 0.2], [r * 0.9, (l - x0) * 0.5], [r * 1.05, l - x0]], S.handle, { n: 7, smooth: true }).pop(); });
        const DRAW = {
            shovel() { stick(6.2); m.level(() => m.prism([[6, -0.3], [6.5, -0.86], [8.4, -0.6], [8.4, 0.6], [6.5, 0.86], [6, 0.3]], 0.1, 0.28, S.shovel), () => m.prism([[6, -0.2], [6.5, -0.86], [8, -0.8], [8.8, 0], [8, 0.8], [6.5, 0.86], [6, 0.2]], 0.1, 0.28, S.shovel, { bevel: 0.05 })); m.box(-0.35, -0.5, 0.1, 0, 0.5, 0.38, S.handle); m.fine(() => m.push().move(5, 0, 0.27).rotY(RIGHT).lathe(0, 0, [[0.2, 0], [0.22, 1.1], [0.1, 1.6]], S.shovel, { n: 7 }).pop()); },
            axe() { stick(6.6); m.prism([[5.3, -0.5], [6.4, -0.5], [6.5, 0.4], [6.9, 1.2], [4.9, 1.2], [5.2, 0.4]], 0.12, 0.42, S.shovel); },
            pick() { stick(7); m.prism([[6.1, -2.2], [6.45, -1.2], [6.7, 0], [6.45, 1.2], [6.1, 2.2], [6.05, 1.2], [6.1, 0], [6.05, -1.2]], 0.12, 0.42, S.shovel); },
            bar() { m.level(() => m.box(-0.3, -0.12, 0.1, 9.6, 0.12, 0.34, S.fitting), () => m.push().move(-0.3, 0, 0.24).rotY(RIGHT).cyl(0, 0, 0, 9.9, 0.13, 0.13, S.fitting, { n: 6 }).pop()); m.box(9.4, -0.16, 0.12, 9.8, 0.5, 0.34, S.fitting); },
            sledge() { stick(6.6); m.box(5.6, -0.8, 0.04, 6.5, 0.8, 0.86, S.shovel, { bevel: 0.14 }); },
            jack() { m.box(0, -0.7, 0, 2, 0.7, 1.4, S.fitting, { bevel: 0.16 }); m.rod([2, 0, 0.7], [4.2, 0, 0.7], 0.42, S.iron, { n: 7, ...RING }); m.rod([4.2, 0, 0.7], [4.9, 0, 0.7], 0.28, S.bright, { n: 6, ...RING }); m.box(4.8, -0.6, 0.15, 5.1, 0.6, 1.3, S.fitting); },
            saw() { m.prism([[0, -0.4], [6.4, -0.55], [6.4, 0.35], [0, 0.4]], 0.1, 0.18, S.shovel); for (const u of [-0.4, 6.4]) m.box(u, -0.6, 0.08, u + 0.4, 0.4, 0.4, S.handle); },
            extinguisher() { m.push().move(0, 0, 0.62).rotY(RIGHT).lathe(0, 0, [[0.4, 0], [0.56, 0.14], [0.56, 3.6], [0.4, 4], [0.16, 4.2], [0.16, 4.6]], S.redPaint, { n: 8 }).pop(); m.box(4.4, -0.1, 0.5, 4.9, 0.6, 0.8, S.iron); },
        };
        return small(m, () => onto(m, side, x, y, z, () => {
            list.forEach((name, i) => { if (!DRAW[name]) throw new Error(`unknown tool "${name}": ${Object.keys(DRAW).join(', ')}`); m.push().move(0, i * gap, 0); DRAW[name](); if (clamps) for (const u of [1.3, 4.6]) m.fine(() => { m.box(u, -0.3, 0, u + 0.26, 0.34, 0.46, S.fitting); }); m.pop(); });
        }));
    },
    // Tow hook with latch on a base plate; shackle = an eye with a shackle instead. 0 / 40 / 120
    towHook(m, x, y, z, { side = '+x', mat = S.fitting, shackle = false } = {}) {
        return small(m, () => onto(m, side, x, y, z, () => {
            m.box(-0.55, -0.9, -0.05, 0.55, 0.9, 0.16, mat);
            G.bolts(m, [[-0.36, -0.7, 0.16], [0.36, -0.7, 0.16], [-0.36, 0.7, 0.16], [0.36, 0.7, 0.16]], [0, 0, 1], 0.12);
            if (shackle) { for (const s of [-1, 1]) m.box(s * 0.3 - 0.1, -0.4, 0.1, s * 0.3 + 0.1, 0.4, 0.9, mat); m.fine(() => m.rod([-0.55, 0, 0.6], [0.55, 0, 0.6], 0.14, S.bright, { n: 6 })); m.level(() => m.pipe([[-0.5, 0, 0.6], [-0.45, -1, 1], [0.45, -1, 1], [0.5, 0, 0.6]], 0.17, mat, { n: 3, open: true }), () => m.pipe(smooth([[-0.5, 0, 0.6], [-0.56, -0.6, 0.85], [0, -1.15, 1.05], [0.56, -0.6, 0.85], [0.5, 0, 0.6]], 2), 0.17, mat, { n: 4, open: true })); return; }
            const hook = (k) => [...Array.from({ length: k + 1 }, (_, i) => { const a = -2.2 + (4 * i) / k; return [0.62 * Math.cos(a) * 1.05 + 0.75, 0.62 * Math.sin(a) + 0.02]; }), ...Array.from({ length: k + 1 }, (_, i) => { const a = 1.5 - (3.4 * i) / k; return [0.27 * Math.cos(a) + 0.78, 0.27 * Math.sin(a) + 0.02]; }), [0.1, -0.55]];
            m.push().mul(axesMat([0, 0, 1], [0, 1, 0], [1, 0, 0], [0, 0, 0]));
            m.level(() => m.extrude('z', hook(2), -0.2, 0.2, mat), () => m.extrude('z', hook(4), -0.2, 0.2, mat, { crease: 40 }));
            m.pop();
            tiny(m, () => m.beam([0, 0.55, 0.4], [0, 0.3, 1.2], 0.18, 0.08, S.bright));
        }));
    },
    // Steel rope along points (28 mm = 0.11), an eye with a sleeve at each end, clamps. 0 / 8 / 36 per piece, eyes 40 / 120
    towCable(m, points, { r = 0.12, eyes = true, mat = S.cable, clamps = 0 } = {}) {
        return small(m, () => {
            m.level(() => m.pipe(points, r, mat, { n: 3, open: true }), () => m.pipe(smooth(points, 2), r, mat, { n: 5, open: true }));
            if (eyes) m.fine(() => { for (const [a, b] of [[points[1], points[0]], points.slice(-2)]) { const d = norm(sub(b, a)); m.push().mul(axesMat(d, norm(cross([0, 0, 1], d)), norm(cross(d, cross([0, 0, 1], d))), b)); m.torus(0.66, 0, 0, 0.44, 0.14, S.fitting, { n: 8, k: 3 }); m.push().rotY(RIGHT).lathe(0, 0, [[r, -0.9], [r * 1.9, -0.8], [r * 1.9, 0.1], [r, 0.24]], S.bright, { n: 6, ...RING }).pop(); m.pop(); } });
            m.fine(() => { for (let i = 0; i < clamps; i++) { const t = ((i + 0.5) / clamps) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(t)), p = lerp(points[k], points[k + 1], t - k), d = norm(sub(points[k + 1], points[k])); m.push().mul(axesMat(d, norm(cross([0, 0, 1], d)), norm(cross(d, cross([0, 0, 1], d))), p)).box(-0.18, -r - 0.24, -r - 0.05, 0.18, r + 0.24, r + 0.07, S.fitting).pop(); } });
        });
    },
    /** Fuel drum from a to b (58 x 88 cm: r = 2.32, 7 long): rolled hoops, sunk lids with bungs, straps. 40 / 130 / 480 */
    fuelDrum(m, a, b, r = 2.32, { mat = S.team, straps = 2, strap = S.fitting, n } = {}) {
        return m.along(a, b, (l) => {
            m.core(() => m.cyl(0, 0, 0, l, r, r, mat, { n: 8 }));
            const lids = (k) => { for (const [z, s] of [[0.14, -1], [l - 0.14, 1]]) m.poly(circle(0, 0, r * 0.93, k, 0).map(([x, y]) => [x, y, z]), [0, 0, s], mat); };
            small(m, () => m.level(() => { m.lathe(0, 0, [[r * 0.93, 0.14], [r, 0], [r, l], [r * 0.93, l - 0.14]], mat, { n: 10, ...RING }); lids(10); }, () => {
                const k = n ?? seg(r) + 1;
                m.lathe(0, 0, [[r * 0.93, 0.14], [r * 0.95, 0], [r + 0.04, 0.03], [r - 0.03, 0.22], [r - 0.03, l - 0.22], [r + 0.04, l - 0.03], [r * 0.95, l], [r * 0.93, l - 0.14]], mat, { n: k, ...RING });
                lids(k);
                for (const t of [0.34, 0.66]) m.lathe(0, 0, [[r - 0.03, l * t - 0.2], [r + 0.1, l * t], [r - 0.03, l * t + 0.2]], mat, { n: k, ...RING });
                for (const [z, s] of [[0.14, -1], [l - 0.14, 1]]) { flatStud(m, r * 0.6, 0, z, 0.24, s); flatStud(m, -r * 0.62, 0.3, z, 0.14, s); }
            }));
            small(m, () => { for (let i = 0; i < straps; i++) { const q = straps > 1 ? l * (0.17 + (0.66 * i) / (straps - 1)) : l / 2; m.level(() => m.lathe(0, 0, [[r + 0.05, q - 0.25], [r + 0.05, q + 0.25]], strap, { n: 10, ...RING }), () => m.lathe(0, 0, [[r + 0.09, q - 0.25], [r + 0.09, q + 0.25]], strap, { n: seg(r) + 2, ...RING })); m.fine(() => m.box(r + 0.04, -0.2, q - 0.18, r + 0.34, 0.2, q + 0.18, S.bright)); } });
        });
    },
    // Can of 20 litres, 35 x 17 x 47 cm: pressed cross on both sides, three handles, cap; strap = held by one. 10 / 40 / 130
    jerrycan(m, x, y, z, yaw = 0, mat = S.can, { strap = true } = {}) {
        m.push().move(x, y, z).rotZ(yaw);
        m.core(() => m.box(-1.4, -0.66, 0, 1.4, 0.66, 3.5, mat));
        small(m, () => {
            m.level(() => m.box(-1.4, -0.66, 0, 1.4, 0.66, 3.3, mat, { bevel: 0.3 }), () => { m.box(-1.4, -0.66, 0, 1.4, 0.66, 3.3, mat, { bevel: 0.24 }); for (const s of [-1, 1]) for (const k of [-1, 1]) m.beam([-0.95, s * 0.66, 1.65 - k * 1.05], [0.95, s * 0.66, 1.65 + k * 1.05], 0.09, 0.2, mat); m.push().move(0.98, 0, 3.2).rotY(0.5).cyl(0, 0, 0, 0.5, 0.3, 0.3, S.fitting, { n: 8 }).pop(); });
            for (const q of [-0.42, 0, 0.42]) m.level(() => q || m.box(-1, -0.45, 3.25, 0.4, 0.45, 3.76, mat), () => m.pipe([[-1, q, 3.2], [-0.9, q, 3.66], [0.3, q, 3.66], [0.42, q, 3.2]], 0.1, mat, { n: 3, open: true }));
            if (strap) m.level(() => {}, () => { m.box(-1.46, -0.72, 1.4, 1.46, 0.72, 1.74, S.strap); m.box(0.2, 0.68, 1.32, 0.7, 0.8, 1.82, S.bright); });
        });
        return m.pop();
    },
    // Box for tools with overlapping lids, hinges, latches and pressed ribs; its front looks to `side`. 10 / 50 / 170 for one lid
    stowage(m, x0, y0, z0, x1, y1, z1, { side = '+y', mat = S.armour, lids = 1, ribs = true, handles = false, ajar = [] } = {}) {
        const long = side[1] === 'y', out = side[0] === '+', w = long ? x1 - x0 : y1 - y0, h = z1 - z0, lip = Math.min(0.5, h * 0.24);
        m.core(() => m.box(x0, y0, z0, x1, y1, z1, mat));
        return small(m, () => {
            m.box(x0, y0, z0, x1, y1, z1 - 0.1, mat, { bevel: 0.05 });
            // A lid that stands open turns around its upper rear edge; below it the box is dark
            const hinge = long ? [0, out ? y0 : y1, z1 - lip] : [out ? x0 : x1, 0, z1 - lip];
            for (let i = 0; i < lids; i++) {
                const turn = ajar[i] ?? 0;
                m.push();
                if (turn) { const g = (w * i) / lids + 0.3, e = (w * (i + 1)) / lids - 0.3; long ? m.poly([[x0 + g, y0 + 0.3, z1 - 0.07], [x0 + e, y0 + 0.3, z1 - 0.07], [x0 + e, y1 - 0.3, z1 - 0.07], [x0 + g, y1 - 0.3, z1 - 0.07]], [0, 0, 1], S.gloom) : m.poly([[x0 + 0.3, y0 + g, z1 - 0.07], [x1 - 0.3, y0 + g, z1 - 0.07], [x1 - 0.3, y0 + e, z1 - 0.07], [x0 + 0.3, y0 + e, z1 - 0.07]], [0, 0, 1], S.gloom); m.move(...hinge)[long ? 'rotX' : 'rotY'](turn * (long === out ? 1 : -1)).move(...scale(hinge, -1)); }
                const a = (w * i) / lids + (i ? 0.04 : -0.1), b = (w * (i + 1)) / lids + (i < lids - 1 ? -0.04 : 0.1); long ? m.box(x0 + a, y0 - 0.1, z1 - lip, x0 + b, y1 + 0.1, z1, mat, { bevel: 0.1 }) : m.box(x0 - 0.1, y0 + a, z1 - lip, x1 + 0.1, y0 + b, z1, mat, { bevel: 0.1 }); if (ribs) m.fine(() => { const [u0, u1] = [a + 0.6, b - 0.6], n = 2; for (let k = 0; k < n; k++) { const q = (k + 0.5) / n; long ? m.extrude('x', bead(y0 + (y1 - y0) * q, z1), x0 + u0, x0 + u1, mat) : m.extrude('y', bead(x0 + (x1 - x0) * q, z1), y0 + u0, y0 + u1, mat); } });
                m.pop();
            }
            onto(m, side, long ? (x0 + x1) / 2 : out ? x1 : x0, long ? (out ? y1 : y0) : (y0 + y1) / 2, z1 - lip, () => {
                for (let i = 0; i < lids * 2; i++) { const u = (w * (i + 0.5)) / (lids * 2) - w / 2, sag = Math.min(0.75, (h - lip) * 0.8); m.fine(() => { m.box(u - 0.17, -sag, 0, u + 0.17, 0.26, 0.17, S.fitting); m.box(u - 0.28, -sag - 0.12, 0, u + 0.28, -sag + 0.12, 0.12, S.fitting); m.rod([u - 0.2, 0.2, 0.17], [u + 0.2, 0.2, 0.17], 0.08, S.bright, { n: 4, open: true }); }); }
                if (ribs && h > 1.6) tiny(m, () => { const n = Math.max(2, Math.round(w / 2.6)); for (let i = 0; i < n; i++) { const u = (w * (i + 0.5)) / n - w / 2 + 0.55; if (Math.abs(mod(u / (w / (lids * 2)), 1) - 0.5) > 0.12) m.box(u - 0.09, lip - h + 0.2, 0, u + 0.09, -0.25, 0.08, mat); } });
                if (handles) G.handle(m, [-0.6, -(h - lip) * 0.6, 0.02], [0.6, -(h - lip) * 0.6, 0.02], [0, -0.1, 0.3], S.fitting, 0.08);
            });
        });
    },
    // Rolled tarpaulin or bedroll from a to b with buckled straps. 30 / 80 / 200
    tarpaulin(m, a, b, r = 0.9, { straps = 3, mat = S.canvas } = {}) {
        return m.along(a, b, (l) => {
            const roll = (n, k) => m.lathe(0, 0, Array.from({ length: k + 1 }, (_, i) => { const t = i / k; return [r * (i === 0 || i === k ? 0.9 : 1 + 0.05 * Math.sin(t * 17 + l)), l * t]; }), mat, { n, top: S.rolled, bottom: S.rolled, smooth: true });
            m.oneSided(() => lod(m, () => roll(6, 1), () => roll(8, 2), () => roll(12, 6)));
            m.detail(() => { for (let i = 0; i < straps; i++) { const q = (l * (i + 0.5)) / straps; m.level(() => m.lathe(0, 0, [[r * 1.04 + 0.05, q - 0.2], [r * 1.04 + 0.05, q + 0.2]], S.strap, { n: 8, ...RING }), () => m.lathe(0, 0, [[r * 1.04 + 0.05, q - 0.2], [r * 1.04 + 0.05, q + 0.2]], S.strap, { n: 12, ...RING })); m.fine(() => m.box(r * 0.98, -0.24, q - 0.26, r * 1.05 + 0.12, 0.24, q + 0.26, S.bright)); } });
        });
    },
    // Crate of planks with corner irons. 10 / 40 / 100
    woodenBox(m, x0, y0, z0, x1, y1, z1, { mat = S.handle, irons = S.fitting } = {}) { m.core(() => m.box(x0, y0, z0, x1, y1, z1, mat)); return small(m, () => { m.box(x0, y0, z0, x1, y1, z1, mat, { bevel: 0.06 }); for (const q of [0.16, 0.84]) { const x = x0 + (x1 - x0) * q; m.box(x - 0.16, y0 - 0.06, z0 + 0.02, x + 0.16, y1 + 0.06, z1 + 0.06, irons); } m.fine(() => { for (const y of [y0, y1]) { const s = y === y0 ? -1 : 1; m.box(x0 + 0.1, y - 0.05, (z0 + z1) / 2 - 0.03, x1 - 0.1, y + 0.05, (z0 + z1) / 2 + 0.03, S.gloom); m.box((x0 + x1) / 2 - 0.25, y - 0.12, z1 - 0.9, (x0 + x1) / 2 + 0.25, y + 0.12, z1 - 0.2, S.bright); G.handle(m, [(x0 + x1) / 2 - 0.5, y + s * 0.05, (z0 + z1) / 2 - 0.4], [(x0 + x1) / 2 + 0.5, y + s * 0.05, (z0 + z1) / 2 - 0.4], [0, s * 0.3, -0.1], S.fitting, 0.07); } }); }); },
    // Whip aerial 2.4 m high on an insulator with a spring, sways in the wind. 0 / 40 / 110
    aerial(m, x, y, z, h = 19, { lean = 0.04, mat = S.black, base = S.fitting } = {}) {
        const foot = m.at3([x, y, z])[2], before = m.wind, at = (t) => [x - lean * h * t * t, y, z + 1.5 + (h - 1.5) * t];
        return small(m, () => {
            m.level(() => m.lathe(x, y, [[0.5, z - 0.05], [0.42, z + 0.4], [0.2, z + 0.5], [0.2, z + 1.5]], base, { n: 6, bottom: null }), () => { m.lathe(x, y, [[0.56, z - 0.05], [0.52, z + 0.18], [0.34, z + 0.26], [0.36, z + 0.62], [0.16, z + 0.76]], base, { n: 8, bottom: null }); coil(m, [x, y, z + 0.7], [x, y, z + 1.4], 0.2); boltRing2(m, x, y, z + 0.16, 0.47, 6, 0.08); });
            m.sway((a, b, c) => clamp((c - foot) / h) ** 2 * 0.5);
            // Thicker than in life: below a pixel at the zoom of a match it would fall apart into strokes that hang in the air
            for (let i = 0; i < 4; i++) m.rod(at(i / 4), at((i + 1) / 4), 0.17 - i * 0.01, mat, { n: 4, r1: 0.17 - (i + 1) * 0.01, ...RING });
            m.sway(before);
        });
    },

    // ================================================================ weapons
    /** Bank of n smoke launchers (9 x 25 cm) in a fan on a bracket; yaw = middle of the fan, caps = rubber covers. 0 / 30 / 90 each */
    smokeLaunchers(m, x, y, z, { n = 4, yaw = 0.6, spread = 0.7, up = 0.6, r = 0.38, l = 2, mat = S.fitting, caps = true, rows = 1 } = {}) {
        return small(m, () => {
            const per = Math.ceil(n / rows);
            m.push().move(x, y, z).rotZ(yaw).box(-0.4, (-per * r * 2.3) / 2, -0.5, 0.3, (per * r * 2.3) / 2, -0.1 + (rows - 1) * r * 2, mat, { bevel: 0.08 }).pop();
            for (let i = 0; i < n; i++) {
                const c = i % per, row = Math.floor(i / per), k = (c / Math.max(1, per - 1) - 0.5) * spread, off = (c - (per - 1) / 2) * r * 2.4, a = [x - Math.sin(yaw) * off, y + Math.cos(yaw) * off, z + row * r * 2.3], d = [Math.cos(yaw + k) * Math.cos(up), Math.sin(yaw + k) * Math.cos(up), Math.sin(up)];
                m.along(a, add(a, scale(d, l)), () => m.level(() => m.lathe(0, 0, [[r, -0.2], [r, l]], mat, { n: 5, top: caps ? S.tyreFloor : S.gloom }), () => { m.lathe(0, 0, caps ? [[r * 0.8, -0.3], [r, 0.1], [r, l]] : [[r * 0.7, -0.35], [r * 1.12, 0.1], [r, 0.4], [r, l], [r * 0.82, l], [r * 0.82, l - 0.6]], mat, { n: 8, ...RING, bottom: mat }); if (caps) m.lathe(0, 0, [[r * 1.07, l - 0.24], [r * 1.05, l + 0.06], [0, l + 0.14]], S.tyreFloor, { n: 8, ...RING }); else flatLid(m, r * 0.82, 8, l - 0.6, S.gloom); }));
            }
        });
    },
    /**
     * Machine gun on a pintle; l = length: 12.8 for 12.7 mm, 9 for 7.62 mm. Receiver with cover, cooling ribs, sights, muzzle, spade grips, box with a belt of cartridges.
     * ring = radius of the ring around a hatch on which it runs, on an arm long enough that the lid opens behind its grips; 0 = pintle only.
     * ammo = side of the box (1 right, -1 left, 0 none). 0 / 224 / 780
     */
    machineGun(m, x, y, z, { ring = 2.8, yaw = 0, up = 0.05, l = 12.8, mat = S.iron, high = 1.1, ammo = 1, shield = 0, arm = ring ? (3.5 * l) / 12.8 : 0 } = {}) {
        const k = l / 12.8;
        return small(m, () => {
            if (ring) m.round(ring, (n) => m.lathe(x, y, [[ring + 0.3, z - 0.02], [ring + 0.28, z + 0.24], [ring - 0.04, z + 0.24], [ring - 0.06, z - 0.02]], S.fitting, { n: n + 4, ...RING }));
            m.push().move(x, y, z).rotZ(yaw).move(ring + 0.12 + arm, 0, 0);
            if (arm) m.prism([[-arm - 0.2, -1.1], [-arm + 0.3, -1.1], [0.1, -0.4], [0.1, 0.4], [-arm + 0.3, 1.1], [-arm - 0.2, 1.1]], 0.12, 0.42, S.fitting);
            m.box(-0.45, -0.42, 0.1, 0.45, 0.42, 0.5, S.fitting);
            m.level(() => m.box(-0.2, -0.2, 0.5, 0.2, 0.2, high + 0.3, S.fitting), () => { m.lathe(0, 0, [[0.36, 0.5], [0.22, 0.62], [0.2, high]], S.fitting, { n: 9, ...RING }); for (const s of [-1, 1]) m.prism([[-0.5, s * 0.62 - 0.09], [0.6, s * 0.62 - 0.09], [0.6, s * 0.62 + 0.09], [-0.5, s * 0.62 + 0.09]], high - 0.1, high + 0.9, S.fitting, { taper: 0.8 }); m.rod([0, -0.74, high + 0.55], [0, 0.74, high + 0.55], 0.14, S.bright, { n: 7 }); });
            m.box(-0.6, -0.62, high - 0.15, 0.7, 0.62, high + 0.02, S.fitting);
            m.move(0, 0, high + 0.55).rotY(-up).scale(k);
            m.level(() => {
                m.box(-3, -0.44, -0.5, 1.6, 0.44, 0.6, mat); m.rod([1.6, 0, 0.1], [4.2, 0, 0.1], 0.3, S.jacket, { n: 6, ...RING }); m.rod([4, 0, 0.1], [8.6, 0, 0.1], 0.18, mat, { n: 5 }); m.rod([8.4, 0, 0.1], [9.4, 0, 0.1], 0.3, mat, { n: 6, top: S.gloom });
                for (const s of [-1, 1]) m.box(-3.8, s * 0.42 - 0.12, -0.14, -2.9, s * 0.42 + 0.12, 0.16, S.handle);
            }, () => {
                m.box(-3, -0.42, -0.5, 1.5, 0.42, 0.36, mat, { bevel: 0.05 }); m.extrude('y', [[-2.2, 0.36], [1.5, 0.36], [1.5, 0.5], [1.1, 0.62], [-1.9, 0.62], [-2.2, 0.5]], -0.4, 0.4, mat, { bevel: 0.05 });
                m.push().move(1.5, 0, 0.1).rotY(RIGHT);
                const ribs = [[0.34, 0], [0.34, 0.3]]; for (let i = 0; i < 5; i++) ribs.push([0.18, 0.4 + i * 0.48], [0.34, 0.58 + i * 0.48]); ribs.push([0.19, 2.72]);
                m.lathe(0, 0, ribs, mat, { n: 6, ...RING }); m.lathe(0, 0, [[0.2, 2.7], [0.17, 7], [0.4, 7.8], [0.4, 8], [0.12, 8], [0.12, 7.6]], mat, { n: 7, bottom: null, top: S.gloom });
                m.pop();
                m.rod([1.5, 0, -0.26], [4.4, 0, -0.26], 0.13, mat, { n: 6 }); m.box(4.2, -0.2, -0.4, 4.6, 0.2, 0.24, mat);
                m.box(6.6, -0.05, 0.24, 6.75, 0.05, 0.86, mat); m.box(-1.6, -0.24, 0.62, -1.4, 0.24, 1.05, mat);
                m.box(-3.14, -0.5, -0.56, -2.96, 0.5, 0.42, S.fitting, { bevel: 0.04 }); for (const s of [-1, 1]) { m.rod([-3.75, s * 0.42, -0.42], [-3.75, s * 0.42, 0.66], 0.15, S.handle, { n: 7 }); for (const q of [-0.4, 0.62]) m.rod([-3.1, s * 0.42, q], [-3.8, s * 0.42, q], 0.07, S.bright, { n: 4 }); }
                m.rod([-0.6, -0.42, 0.1], [-0.6, -0.8, 0.1], 0.1, S.bright, { n: 5 });
            });
            if (ammo) {
                m.box(-1.5, ammo * 0.85, -1.55, 0.8, ammo * 2, 0.02, S.can, { bevel: 0.1 });
                m.level(() => m.box(-0.8, ammo * 0.42, 0.1, 0.2, ammo * 1.4, 0.36, S.brass), () => { for (let i = 0; i < 6; i++) { const t = i / 5, v = ammo * (0.45 + t * 1), h = 0.22 + Math.sin(t * 2.6) * 0.26 - t * 0.2; m.push().move(-0.9, v, h).rotY(RIGHT).lathe(0, 0, [[0.14, 0], [0.14, 1], [0, 1.5]], S.brass, { n: 3, ...RING, bottom: S.brass, bands: [S.brass, S.bright] }).pop(); } m.box(-1.56, ammo * 0.8, -0.2, 0.86, ammo * 2.05, 0.06, S.can); m.box(-0.6, ammo * 2, -1, -0.1, ammo * 2.1, -0.2, S.fitting); });
            }
            if (shield) for (const s of [-1, 1]) m.extrude('x', [[s * 0.55, -0.9], [s * shield, -0.7], [s * shield, 1.5], [s * shield * 0.75, 2], [s * 0.55, 2]], 1.7, 1.86, S.armour, { bevel: 0.04 });
            m.pop();
        });
    },
    /**
     * Shield of the gun: casting with a rounded front, collar, bolts, sight and coaxial gun beside it. Drawn into the part `barrel`; x = its front, w, h, d = size. canvas = cover of cloth
     * towards the turret, `canvas` units deep. 40 / 130 / 330
     */
    mantlet(m, x, y, z, { w = 6.4, h = 4.4, d = 2.6, r = 1.04, mat = S.castArmour, coax = true, sight = true, canvas = 0 } = {}) {
        m.push().move(x, y, z).mul(axesMat([0, 1, 0], [0, 0, 1], [1, 0, 0]));
        const ring = (q, k, n) => oval(0, 0, (w / 2) * k, (h / 2) * k, 3.2, n, q), body = (n, rows) => { m.skin(rows.map(([q, k]) => ring(q, k, n)), mat, { crease: 55 }); m.poly(ring(rows.at(-1)[0], rows.at(-1)[1], n), [0, 0, 1], mat); };
        lod(m, () => body(8, [[-d, 0.96], [-d * 0.3, 1], [0, 0.66]]), () => body(14, [[-d, 0.94], [-d * 0.45, 1], [-d * 0.12, 0.86], [0, 0.6]]), () => body(26, [[-d, 0.9], [-d * 0.7, 0.98], [-d * 0.42, 1], [-d * 0.18, 0.92], [-d * 0.05, 0.78], [0, 0.6]]));
        small(m, () => m.round(r, (n) => m.lathe(0, 0, [[r + 0.62, -0.05], [r + 0.56, 0.22], [r + 0.34, 0.36], [r + 0.3, 0.9], [r, 1]], mat, { n: n + 6, ...RING })));
        tiny(m, () => boltRing(m, r + 0.46, 0.27, 10, 0.12));
        m.pop();
        if (coax) G.coaxGun(m, x - d * 0.2, y + w * 0.36, z + 0.1);
        if (sight) small(m, () => m.push().move(x - d * 0.16, y - w * 0.37, z + h * 0.12).rotY(RIGHT).lathe(0, 0, [[0.5, -0.3], [0.46, 0.4], [0.34, 0.4], [0.34, 0.1]], mat, { n: 9, bottom: null, top: S.optic }).pop());
        return canvas ? G.gaiter(m, x - d * 0.9, x - d - canvas, y, z, w * 0.98, h * 0.98) : m;
    },
    // Cover of folded cloth around the root of a gun, from x0 (front) back to x1. 0 / 60 / 200
    gaiter(m, x0, x1, y, z, w, h, { folds = 3, grow = 1.12, mat = S.canvas } = {}) {
        return small(m, () => { const draw = (n, k) => m.skin(Array.from({ length: k * folds + 1 }, (_, i) => { const t = i / (k * folds), out = 1 + (grow - 1) * t + (i % k === 0 ? 0 : 0.05); return oval(0, 0, (w / 2) * out, (h / 2) * out, 3, n, 0).map(([a, b]) => [x0 + (x1 - x0) * t, y + a, z + b]); }), mat, { crease: 70, flip: x1 < x0 }); m.level(() => draw(10, 1), () => draw(18, 2)); });
    },
    coaxGun(m, x, y, z, l = 1.6, mat = S.iron) { return small(m, () => m.push().move(x, y, z).rotY(RIGHT) && m.level(() => m.lathe(0, 0, [[0.3, -0.2], [0.3, l * 0.5], [0.16, l * 0.5], [0.16, l]], mat, { n: 6, bottom: null, top: S.gloom }), () => m.lathe(0, 0, [[0.42, -0.3], [0.38, 0.15], [0.26, 0.2], [0.26, l * 0.55], [0.15, l * 0.6], [0.15, l], [0.09, l], [0.09, l - 0.3]], mat, { n: 9, bottom: null, top: S.gloom })) && m.pop()); },
    /**
     * Gun along +X from the mantlet at x0 to its muzzle at x1. r = radius at the muzzle (125 mm: 0.64 with the bore 0.5), root = at the mantlet. sleeve = share of the length with a thermal
     * sleeve in pieces with straps; evacuator = its place as a share of the length, 0 = none; brake = 'double', 'flash', 'ring' or 'none'. The bore is real. With recoil = true all of it is the
     * part `tube`, which the game pushes back when it fires. Gives the point `muzzle`. 40 / 200 / 640
     */
    gunBarrel(m, x0, x1, y, z, r = 0.64, { root = r * 1.5, sleeve = 0, evacuator = 0.5, brake = 'none', mat = S.armour, tip = S.iron, recoil = false, n, bore: hollow = r * 0.76, tube = 'tube' } = {}) {
        const l = x1 - x0, home = m.now, thick = (t) => root + (r - root) * Math.min(1, t * 1.25), e = l * evacuator, long = Math.min(5.6, l * 0.22);
        if (recoil) m.part(tube, { parent: m.parts[home].name, pivot: [x0, y, z] });
        m.push().move(x0, y, z).rotY(RIGHT);
        const end = brake === 'double' ? 3.2 : brake === 'flash' ? 2 : 1, wide = r * 1.62;
        const muzzle = { double: [[r, l - end - 0.2], [wide, l - end], [wide, l - end + 1.1], [r * 1.1, l - end + 1.2], [r * 1.1, l - end + 1.8], [wide, l - end + 1.9], [wide, l - 0.12], [wide * 0.92, l]], flash: [[r, l - end], [wide * 0.8, l - end + 0.2], [wide, l - 0.1], [wide * 0.94, l]], ring: [[r, l - end], [r * 1.24, l - end + 0.06], [r * 1.24, l - 0.08], [r * 1.16, l]], none: [[r, l - end], [r * 1.05, l - end + 0.05], [r * 1.05, l - 0.1], [r * 0.95, l]] }[brake];
        const plain = brake === 'double' ? [[r, l - end - 0.2], [wide, l - end], [wide, l - end + 1.1], [r * 1.1, l - end + 1.5], [wide, l - end + 1.9], [wide, l]] : muzzle;
        m.core(() => m.lathe(0, 0, [[root, 0], [r, l * 0.8], [r, l]], mat, { n: 7, top: S.gloom }));
        small(m, () => m.level(() => {
            m.lathe(0, 0, [[root, -0.4], [thick(0.4), l * 0.4], [r, l * 0.8], [r, l - end + 0.05]], mat, { n: 10, ...RING });
            m.lathe(0, 0, [...plain, [hollow, l], [hollow, l - 1.4]], tip, { n: 8, bottom: null, top: S.gloom });
            if (evacuator) m.lathe(0, 0, [[thick(evacuator) * 0.98, e - 0.5], [thick(evacuator) + 0.42, e + 0.1], [thick(evacuator) + 0.42, e + long], [thick(evacuator) * 0.94, e + long + 0.6]], mat, { n: 9, ...RING });
        }, () => {
            const k = n ?? Math.max(12, seg(root) + 1), at = (t) => [thick(t), l * t];
            m.lathe(0, 0, [[root, -0.5], at(0.4), at(0.8), [r, l - end + 0.05]], mat, { n: k, ...RING, smooth: true });
            m.lathe(0, 0, [...muzzle, [hollow, l], [hollow, l - 3]], tip, { n: k, bottom: null, top: S.gloom, bands: [...muzzle.map(() => tip), S.gloom] });
            if (evacuator) { const q = thick(evacuator); m.lathe(0, 0, [[q, e - 0.6], [q + 0.42, e], [q + 0.46, e + long * 0.5], [q + 0.42, e + long], [q * 0.95, e + long + 0.6]], mat, { n: k, ...RING, smooth: true }); }
            if (sleeve) { const parts = Math.max(1, Math.round((l * sleeve) / 5.5)); for (let i = 0; i < parts; i++) { const a = 0.6 + (l * sleeve * i) / parts, b = 0.6 + (l * sleeve * (i + 1)) / parts - 0.25, ra = thick(a / l) + 0.14, rb = thick(b / l) + 0.14; m.lathe(0, 0, [[ra - 0.14, a], [ra, a + 0.02], [rb, b - 0.02], [rb - 0.14, b]], mat, { n: k, ...RING }); for (const t of [0.14, 0.86]) { const q = ra + (rb - ra) * t, u = a + (b - a) * t; m.lathe(0, 0, [[q + 0.07, u - 0.15], [q + 0.07, u + 0.15]], S.fitting, { n: k, ...RING }); m.box(q + 0.02, -0.16, u - 0.13, q + 0.26, 0.16, u + 0.13, S.bright); } } }
        }));
        m.pop();
        m.point('muzzle', x1, y, z);
        m.now = home;
        return m;
    },
    // Crutch that holds a gun on the march, on a deck. 0 / 40 / 90
    travelLock(m, x, y, z, { h = 3, r = 0.8, down = true, mat = S.fitting } = {}) { return small(m, () => { m.push().move(x, y, z); if (down) m.rotY(-1.45); for (const s of [-1, 1]) m.beam([0, s * 1.3, 0.1], [0, s * 0.5, h - r * 0.6], 0.34, 0.24, mat); m.pipe(Array.from({ length: 6 }, (_, i) => { const a = Math.PI + (Math.PI * i) / 5; return [0, r * Math.cos(a), h + r * Math.sin(a) + 0.3]; }), 0.2, mat, { n: 4 }); m.pop(); for (const s of [-1, 1]) m.box(x - 0.3, y + s * 1.3 - 0.25, z - 0.05, x + 0.3, y + s * 1.3 + 0.25, z + 0.4, mat, { bevel: 0.06 }); }); },

    // ================================================================ signs
    /**
     * Text or a sign painted on a wall or a deck ('top'): shape = star, triangle, bars, ring, cross, eye, plane; or text (0-9, A-Z, - . /). size = height in units. Never
     * mirrored, on neither side. edge = colour of an outline. On curved or slanted surfaces: side 'here' in a frame of `facing`; bend = radius of the
     * tube it goes around, whose axis is the line of the writing. 0 / 2 / 2, bent 4 / 8
     */
    marking(m, side, x, y, z, size = 4, { shape = 'star', text, color = 'white:6', edge, lift = 0.05, bend } = {}) {
        const k = size / 5, w = text ? (text.length * 4 - 1) * k : size, missing = [...(text ?? '')].find((c) => !FONT[c]);
        if (missing) throw new Error(`no letter "${missing}": ${Object.keys(FONT).join('')}`);
        let flip = false;
        const at = (u, t) => (text ? u >= 0 && u < w && t >= 0 && t < size && letter(text, u / k, 5 - t / k) : SHAPES[shape]((u / size) * 2 - 1, (t / size) * 2 - 1));
        const mat = M.make((o, s, t) => { const u = flip ? w - s : s; if (at(u, t)) M.set(o, color); else if (edge && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(u + a * o.px * 1.2, t + b * o.px * 1.2))) M.set(o, edge); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', surface: 'none' });
        // A bent one stands off the facets below it, so its back may be seen.
        return (bend ? m.detail.bind(m) : (fn) => small(m, fn))(() => onto(m, side, x, y, z, () => {
            flip = det(m.frame) > 0;
            const round = (n) => m.skin(Array.from({ length: n + 1 }, (_, i) => { const a = ((i / n - 0.5) * size) / bend, r = bend + lift; return [-w / 2, w / 2].map((u) => [u, r * Math.sin(a), r * Math.cos(a) - bend]); }), mat, { closed: false, size: [w, size] });
            m.texels(Math.min(16, Math.max(8, 26 / size)), () => (bend ? m.level(() => round(2), () => round(4)) : m.poly([[-w / 2, -size / 2, lift], [w / 2, -size / 2, lift], [w / 2, size / 2, lift], [-w / 2, size / 2, lift]], [0, 0, 1], mat, [[0, 0], [w, 0], [w, size], [0, size]], [w, size])));
        }));
    },
    // Number plate, screwed on; car 52 x 11 cm: h = 0.7. 0 / 12 / 32
    numberPlate(m, side, x, y, z, text = '3X17', { h = 0.8, color = 'ink:4', mat = S.white } = {}) { const w = ((text.length * 4 - 1) * h) / 5; small(m, () => onto(m, side, x, y, z, () => { m.box(-w / 2 - 0.24, -h / 2 - 0.18, 0, w / 2 + 0.24, h / 2 + 0.18, 0.09, mat, { bevel: 0.03 }); G.bolts(m, [[-w / 2 - 0.12, 0, 0.09], [w / 2 + 0.12, 0, 0.09]], [0, 0, 1], 0.07); })); return onto(m, side, x, y, z, () => m.push().mul(axesMat(...FACES.top, [0, 0, 0.09])) && G.marking(m, 'top', 0, 0, 0, h, { text, color, lift: 0.08 }).pop()); },

    // ================================================================ hydraulics
    // Cylinder with collar, chrome rod, eyes with pins and two hose fittings; share = how much of it is rod. 12 / 70 / 200
    piston(m, a, b, r = 0.5, { share = 0.42, mat = S.fitting } = {}) {
        const c = lerp(a, b, 1 - share);
        m.core(() => m.rod(a, b, r * 0.9, mat, { n: 5 }));
        return small(m, () => {
            m.level(() => { m.rod(a, c, r, mat, { n: 7 }); m.rod(c, b, r * 0.5, S.bright, { n: 5, ...RING }); }, () => {
                const n = seg(r) + 4;
                m.along(a, c, (l) => { m.lathe(0, 0, [[r * 0.7, 0.1], [r, 0.2], [r, l - 0.5], [r * 1.16, l - 0.45], [r * 1.16, l], [r * 0.7, l + 0.08]], mat, { n, ...RING }); for (const u of [0.55, l - 0.8]) { m.rod([r * 0.8, 0, u], [r * 1.5, 0, u], r * 0.24, S.brass, { n: 6 }); } boltRing(m, r * 0.95, l, 6, r * 0.13); });
                m.along(c, b, (l) => m.lathe(0, 0, [[r * 0.52, 0], [r * 0.52, l]], S.bright, { n, ...RING }));
            });
            for (const p of [a, b]) m.round(r, (n) => m.ball(...p, r * 0.95, S.iron, { n: n + 1, rows: 4 }));
        });
    },
    // Hose or cable along points; fittings = brass ends. 0 / 8 / 30 per piece
    hose(m, points, r = 0.16, mat = S.hose, { fittings = false } = {}) { return small(m, () => { m.level(() => m.pipe(points, r, mat, { n: 4, open: true }), () => { m.pipe(smooth(points, points.length > 3 ? 2 : 3), r, mat, { n: 5, open: true }); if (fittings) for (const [a, b] of [[points[0], points[1]], [points.at(-1), points.at(-2)]]) m.along(a, b, () => m.lathe(0, 0, [[r * 1.7, 0], [r * 1.7, r * 2.4], [r * 1.3, r * 3]], S.brass, { n: 6, bottom: null })); }); }); },

    // ================================================================ cabs and bodies
    // Seat of a driver or of a crew: x, y = its middle, z = height of the floor; looks along yaw. 0 / 40 / 90
    seat(m, x, y, z, { yaw = 0, mat = S.leather, w = 3.6, back = 4.4 } = {}) {
        return small(m, () => { m.push().move(x, y, z).rotZ(yaw); m.box(-1.2, -1, 0, 1.2, 1, 2.4, S.fitting); m.level(() => { m.box(-2, -w / 2, 2.4, 1.8, w / 2, 3.4, mat, { bevel: 0.3 }); m.box(-2.7, -w / 2, 3, -1.9, w / 2, 3 + back, mat, { bevel: 0.2 }); }, () => { m.rounded(-2, -w / 2, 2.4, 1.8, w / 2, 3.4, 0.5, mat, { edge: 0.36 }); m.push().move(-2, 0, 3).rotY(-0.16); m.rounded(-0.8, -w / 2, 0, 0, w / 2, back, 0.38, mat, { edge: 0.36 }); m.pop(); }); m.pop(); });
    },
    // Steering wheel leaning back on its column. 0 / 60 / 140
    steeringWheel(m, x, y, z, { r = 1.7, lean = 0.6, mat = S.black } = {}) { return small(m, () => { m.push().move(x, y, z).rotY(-lean); m.level(() => m.torus(0, 0, 0, r, 0.14, mat, { n: 9, k: 3 }), () => m.torus(0, 0, 0, r, 0.13, mat, { n: 18, k: 6 })); for (const a of [0, TAU / 3, (2 * TAU) / 3]) m.push().rotZ(a).box(0, -0.14, -0.06, r, 0.14, 0.06, mat).pop(); m.lathe(0, 0, [[0.2, -2.4], [0.2, -0.1], [0.42, -0.06], [0.36, 0.12]], mat, { n: 7 }); m.pop(); }); },
    // Panel with gauges and switches that looks along yaw. 0 / 14 / 30
    dashboard(m, x, y, z, { yaw = Math.PI, w = 5, h = 1.6, mat = S.fitting } = {}) { return small(m, () => { m.push().move(x, y, z).rotZ(yaw).rotY(-0.3); m.box(-0.8, -w / 2, 0, 0, w / 2, h, mat, { bevel: 0.08 }); m.texels(9, () => m.poly([[0.08, -w * 0.44, h * 0.2], [0.08, w * 0.44, h * 0.2], [0.08, w * 0.44, h * 0.8], [0.08, -w * 0.44, h * 0.8]], [1, 0, 0], S.gauge)); m.fine(() => { for (let i = 0; i < 4; i++) m.rod([0, -w * 0.36 + i * w * 0.24, h * 0.1], [0.24, -w * 0.36 + i * w * 0.24, h * 0.1], 0.07, i & 1 ? S.redPaint : S.bright, { n: 5 }); }); m.pop(); }); },
    // Lever with a knob. 0 / 14 / 40
    lever(m, x, y, z, h = 2.2, { lean = 0.2, mat = S.fitting, knob = S.black } = {}) { const top = [x + Math.sin(lean) * h, y, z + Math.cos(lean) * h]; return small(m, () => { m.rod([x, y, z], top, 0.1, mat, { n: 4, ...RING }); m.round(0.3, (n) => m.ball(...top, 0.26, knob, { n, rows: 4 })); }); },
    // Mirror on an arm; s = side it sticks out to. 0 / 30 / 70
    mirror(m, x, y, z, { s = 1, reach = 1.6, w = 1.5, h = 2.4, mat = S.black } = {}) { return small(m, () => { m.level(() => m.beam([x, y - s * 0.1, z], [x + 0.2, y + s * reach, z], 0.16, 0.2, S.fitting), () => m.pipe([[x, y, z - 0.9], [x + 0.2, y + s * reach, z - 0.6], [x + 0.2, y + s * reach, z + 0.8], [x, y, z + 1]], 0.09, S.fitting, { n: 4, open: true })); m.push().move(x + 0.2, y + s * (reach + w * 0.4), z).rotZ(-s * 0.25); m.box(-0.18, -w / 2, -h / 2, 0.2, w / 2, h / 2, mat, { bevel: 0.1, back: S.optic }); m.pop(); }); },
    // Wiper on a wind screen that looks to `side`. 0 / 0 / 20
    wiper(m, side, x, y, z, l = 2.6, a = 0.7) { return tiny(m, () => onto(m, side, x, y, z, () => { const e = [Math.sin(a) * l, Math.cos(a) * l, 0.12]; m.rod([0, 0, 0.12], e, 0.06, S.black, { n: 4 }); m.beam(add(e, [-Math.cos(a) * 0.2, -l * 0.5, 0]), add(e, [Math.cos(a) * 0.2, l * 0.28, 0]), 0.12, 0.08, S.tyreFloor); m.lathe(0, 0, [[0.16, 0], [0.12, 0.16]], S.fitting, { n: 6 }); })); },
    // Ladder on a wall that looks to `side`: w wide, from the height z up by h. 0 / 40 / 90
    ladder(m, side, x, y, z, w = 2.6, h = 8, { pitch = 2.2, off = 0.8, mat = S.fitting } = {}) { return small(m, () => onto(m, side, x, y, z, () => { for (const s of [-1, 1]) m.pipe([[(s * w) / 2, 0, 0], [(s * w) / 2, 0.1, off], [(s * w) / 2, h - 0.1, off], [(s * w) / 2, h, 0]], 0.13, mat, { n: 4, open: true }); for (let v = 0.8; v < h - 0.3; v += pitch) m.level(() => m.box(-w / 2, v - 0.08, off - 0.1, w / 2, v + 0.08, off + 0.1, mat), () => m.rod([-w / 2, v, off], [w / 2, v, off], 0.12, mat, { n: 6, ...RING })); })); },
    /** Door on a wall that looks to `side` ('+y', '-y'): x0..x1, z0..z1, part `name` with its hinge in front, handle, seam, window [z0, z1] or none. 10 / 40 / 110 */
    door(m, side, x0, x1, z0, z1, y, { name = 'doorR', t = 0.3, mat = S.armour, window, angle = 1.2, handle = true, glass = S.glass } = {}) {
        const s = side[0] === '+' ? 1 : -1, home = m.now;
        if (name) m.part(name, { parent: m.parts[home].name, pivot: [x1, y, (z0 + z1) / 2], open: { axis: [0, 0, 1], angle: -angle * s } });
        const a = y - s * t, b = y + s * 0.03, top = window ? window[0] : z1;
        m.core(() => m.box(x0, a, z0, x1, b, z1, mat));
        small(m, () => {
            m.box(x0 + 0.06, a, z0 + 0.06, x1 - 0.06, b, top, mat, { bevel: 0.05 });
            if (window) { for (const [p, q, r, u] of [[x0 + 0.06, top, x0 + 0.4, z1 - 0.06], [x1 - 0.4, top, x1 - 0.06, z1 - 0.06], [x0 + 0.4, window[1], x1 - 0.4, z1 - 0.06]]) m.box(p, a, q, r, b, u, mat); for (const k of [s, -s]) m.poly([[x0 + 0.4, y - s * 0.12, top], [x1 - 0.4, y - s * 0.12, top], [x1 - 0.4, y - s * 0.12, window[1]], [x0 + 0.4, y - s * 0.12, window[1]]], [0, k, 0], glass); }
            if (handle) { m.box(x0 + 0.4, b - 0.02, top - 0.9, x0 + 1.5, b + s * 0.05, top - 0.5, S.gloom); G.handle(m, [x0 + 0.5, b, top - 0.7], [x0 + 1.4, b, top - 0.7], [0, s * 0.2, 0], S.bright, 0.07); }
            tiny(m, () => { for (const q of [0.2, 0.8]) m.rod([x1 - 0.02, b, z0 + (top - z0) * q - 0.3], [x1 - 0.02, b, z0 + (top - z0) * q + 0.3], 0.13, S.fitting, { n: 6 }); });
        });
        m.now = home;
        return m;
    },

    // ================================================================ mining
    /**
     * Drum with helical vanes and picks in holders that turns around Y; `name` = its part and animation. r = radius over the picks, starts = vanes. The two halves carry the ore to the
     * middle. 40 / 200 + 3 per pick / 700 + 12 per pick
     */
    cuttingDrum(m, { x, z, y0, y1, r = 4.4, picks = 88, starts = 4, turns = 0.9, name = 'cutter', turnsPerSecond = 0.8, mat = S.spiral, tooth = S.pick }) {
        const home = m.now, k = r * 0.64, vane = r * 0.8, l = y1 - y0, mid = l / 2;
        m.part(name, { parent: m.parts[home].name, pivot: [x, (y0 + y1) / 2, z] });
        m.push().move(x, y0, z).rotX(-RIGHT);
        m.core(() => m.cyl(0, 0, 0, l, r * 0.86, r * 0.86, mat, { n: 9 }));
        const turn = (v, i) => (i * TAU) / starts + (Math.abs(v - mid) / mid) * turns * Math.PI, at = (q, a, v) => [q * Math.cos(a), q * Math.sin(a), v];
        small(m, () => {
            m.level(() => m.cyl(0, 0, 0, l, k, k, mat, { n: 10 }), () => m.lathe(0, 0, [[k * 0.92, 0], [k, 0.2], [k, l - 0.2], [k * 0.92, l]], mat, { n: 17 }));
            // Vanes: a sheet standing on the drum that winds from both ends to the middle
            for (let i = 0; i < starts; i++) for (const half of [0, 1]) {
                const strip = (n, cut) => m.skin(cut.map(([q, e]) => Array.from({ length: n + 1 }, (_, j) => { const v = half ? mid + ((mid - 0.2) * j) / n : 0.2 + ((mid - 0.2) * j) / n; return at(q, turn(v, i), v + e * 1.2); })), S.vane, { closed: false, crease: 50 });
                m.with('bare', false, () => m.level(() => strip(5, [[k - 0.1, 0], [vane, 0]]), () => strip(10, [[k - 0.1, -0.16], [vane, -0.13], [vane, 0.13], [k - 0.1, 0.16]])));
            }
            for (let i = 0; i < picks; i++) {
                const row = Math.floor(i / (starts * 2)), of = Math.ceil(picks / (starts * 2)), half = Math.floor(i / starts) % 2, v = mid + (half ? 1 : -1) * (0.4 + ((mid - 0.9) * (row + (i % starts) / starts)) / (of - 1 / starts)), a = turn(v, i % starts), lean = v < 0.9 ? -0.5 : v > l - 0.9 ? 0.5 : 0;
                const foot = at(vane - 0.3, a, v), knee = at(r * 0.88, a + 0.06, v + lean * 0.3), tip = at(r, a + 0.2, v + lean);
                m.level(() => m.along(foot, tip, (h) => m.lathe(0, 0, [[0.42, 0], [0, h]], tooth, { n: 3, ...RING })), () => { m.along(foot, knee, (h) => m.lathe(0, 0, [[0.52, -0.1], [0.4, h]], S.holder, { n: 4, ...RING })); m.along(knee, tip, (h) => m.lathe(0, 0, [[0.36, -0.3], [0, h]], tooth, { n: 4, ...RING })); });
            }
            m.fine(() => { for (const [v, s] of [[0, -1], [l, 1]]) m.lathe(0, 0, s > 0 ? [[k * 0.7, v], [k * 0.66, v + 0.2], [k * 0.3, v + 0.24]] : [[k * 0.3, v - 0.24], [k * 0.66, v - 0.2], [k * 0.7, v]], S.iron, { n: 10 }); });
        });
        m.pop();
        m.now = home;
        m.anim(name, { kind: 'spin', part: name, axis: [0, 1, 0], turnsPerSecond });
        return m;
    },
    /**
     * Belt conveyor in a trough from a to b (its middle line), w wide: rollers, cleats that carry lumps of ore, guards. The parts `name`0… take turns as the belt runs.
     * 20 / 14 per unit of its length / 60
     */
    conveyor(m, a, b, w = 6, { name = 'conveyor', frames = 3, pitch = 3, side = 0.9, mat = S.fitting, ore = true, seconds = 0.6 } = {}) {
        const home = m.now, l = length(sub(b, a)), names = [];
        const frame = (fn) => { m.push().mul(axesMat(scale(sub(b, a), 1 / l), norm(cross([0, 0, 1], sub(b, a))), norm(cross(sub(b, a), cross([0, 0, 1], sub(b, a)))), a)); fn(); return m.pop(); };
        frame(() => {
            m.box(0, -w / 2 - 0.14, -0.7, l, w / 2 + 0.14, -0.16, mat, { top: S.conveyor });
            for (const s of [-1, 1]) m.box(0, s * (w / 2 + 0.12) - 0.1, -0.8, l, s * (w / 2 + 0.12) + 0.1, side, mat);
            small(m, () => {
                for (const s of [-1, 1]) { m.box(-0.1, s * (w / 2 + 0.2) - 0.24, side - 0.05, l + 0.1, s * (w / 2 + 0.2) + 0.24, side + 0.1, mat, { bevel: 0.05 }); const posts = (step) => { for (let u = 1; u < l; u += step) m.box(u - 0.09, s * (w / 2 + 0.32) - 0.14, -0.8, u + 0.09, s * (w / 2 + 0.32) + 0.14, side, mat); }; m.level(() => posts(6), () => posts(2.4)); }
                for (const u of [0, l]) m.round(0.5, (n) => m.push().move(u, -w / 2 + 0.05, -0.42).rotX(-RIGHT).cyl(0, 0, 0, w - 0.1, 0.5, 0.5, S.iron, { n: n + 3 }).pop());
                m.fine(() => { for (let u = 1.6; u < l - 1; u += 2.4) for (const s of [-1, 1]) m.push().move(u, s * (w / 2 + 0.3), -0.36).rotX(-RIGHT * s).lathe(0, 0, [[0.26, 0], [0, 0.2]], S.bright, { n: 6, ...RING }).pop(); });
            });
        });
        for (let k = 0; k < frames; k++) {
            m.now = home;
            m.part(`${name}${k}`, { parent: m.parts[home].name });
            names.push(`${name}${k}`);
            small(m, () => frame(() => {
                for (let u = (k / frames) * pitch, i = 0; u < l - 0.4; u += pitch, i++) {
                    for (const s of [-1, 1]) m.poly([[u + s * 0.14, -w / 2 + 0.12, -0.16], [u + s * 0.14, w / 2 - 0.12, -0.16], [u, w / 2 - 0.12, 0.42], [u, -w / 2 + 0.12, 0.42]], [s, 0, 0.3], S.tyreLug);
                    if (ore) for (const [j, q] of [i % 2 ? -0.3 : 0.2, i % 2 ? 0.14 : -0.12, i % 2 ? 0.34 : -0.36].entries()) { const lump = (flat) => G.nugget(m, u + 0.5 + hash(i, j, 3) * 1.4, q * w, flat === true ? -0.16 : 0, 0.55 + hash(i, j, 7) * 0.5, i * 7 + j, S.ore, flat); m.level(() => j < 1 && lump(true), () => lump(j < 2 ? 'plain' : true)); }
                }
            }));
        }
        m.now = home;
        m.anim(name, { kind: 'frames', parts: names, seconds });
        return m;
    },
    // Lump of ore that lies on something. 0 / 12 / 36, flat ones 4
    nugget(m, x, y, z, r = 1, seed = 0, mat = S.ore, flat = false) {
        const q = (k) => 0.72 + hash(seed, k, 5) * 0.56;
        m.push().move(x, y, z).rotZ(seed * 2.1).rotX((hash(seed, 9, 1) - 0.5) * 0.8);
        const plain = () => m.lathe(0, 0, [[r * q(1), -r * 0.4], [r * 0.95, r * 0.25], [0, r * 0.85 * q(2)]], mat, { n: 4, ...RING });
        if (flat === 'plain') plain();
        else if (flat) m.lathe(0, 0, [[r * q(1), 0], [0, r * q(2)]], mat, { n: 4, ...RING });
        else m.level(plain, () => {
            const ring = (z, k, i) => Array.from({ length: 6 }, (_, j) => { const a = (TAU * (j + hash(seed, i * 7 + j, 3) * 0.5)) / 6, d = r * k * (0.8 + hash(seed, i * 11 + j, 4) * 0.4); return [d * Math.cos(a), d * Math.sin(a), z * r]; });
            m.skin([ring(-0.5, 0.7, 0), ring(-0.1, 1.02, 1), ring(0.42, 0.8, 2)], mat, { crease: 5 }); m.poly(ring(0.42, 0.8, 2), [0, 0, 1], mat);
        });
        return m.pop();
    },
    /**
     * Heap of ore in a bin whose inside is x0..x1, y0..y1: becomes the part `load`, drawn full. The animation `load` moves it `deep` down and back: the game takes the step that fits what
     * is in the bin instead of the time. 84 / 84 + 4 per lump / 400 + 28 per lump
     */
    heap(m, x0, y0, x1, y1, z, { deep = 7, high = 3, lumps = 40, mat = S.ore, seed = 1, size = 0.9 } = {}) {
        const home = m.now, w = x1 - x0, d = y1 - y0;
        const top = (u, v) => high * (1 - (2 * u - 1) ** 2) ** 0.7 * (1 - (2 * v - 1) ** 2) ** 0.7 + (noise3(u * w * 0.4, v * d * 0.4, seed) - 0.5) * 1.3 * Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v) + 0.2);
        const field = (n, k) => m.skin(Array.from({ length: k + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => [x0 + (w * i) / n, y0 + (d * j) / k, z + top(i / n, j / k)])), mat, { closed: false, crease: 5 });
        m.part('load', { parent: m.parts[home].name, pivot: [(x0 + x1) / 2, (y0 + y1) / 2, z] });
        m.oneSided(() => lod(m, () => field(5, 4), () => field(7, 6), () => field(13, 11)));
        small(m, () => { for (let i = 0; i < lumps; i++) { const u = 0.06 + hash(i, 1, seed) * 0.88, v = 0.06 + hash(i, 2, seed) * 0.88; const lump = (flat) => G.nugget(m, x0 + w * u, y0 + d * v, z + top(u, v) + (flat ? -0.15 : 0.1), size * (0.5 + hash(i, 3, seed) * 0.8), i + seed * 31, mat, flat); m.level(() => i % 3 && lump(true), () => lump(i % 3 ? 'plain' : false)); } });
        m.now = home;
        m.anim('load', { kind: 'slide', part: 'load', way: [0, 0, -deep], seconds: 20 });
        return m;
    },

    // ================================================================ hover craft, fans, rotors, legs
    // Air cushion around an outline [[x, y], ...]: bulging segments with folds between them, a seam with bolts at the top. 12 / 12 / 40 per segment
    hoverSkirt(m, outline, z0, z1, { segment = 3.4, bulge = 0.9, mat = S.skirt } = {}) {
        const area = outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0), list = area > 0 ? outline : [...outline].reverse(), h = z1 - z0;
        const draw = (folds, rows) => {
            const cols = [];
            list.forEach((p, i) => { const q = list[(i + 1) % list.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / segment)), out = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; for (let k = 0; k < n; k++) for (const [t, b] of folds) cols.push({ at: lerp(p, q, (k + t) / n), out, b: b * bulge }); });
            m.oneSided(() => m.skin(rows.map(([t, k, base]) => cols.map(({ at, out, b }) => [at[0] + out[0] * (base + b * k), at[1] + out[1] * (base + b * k), z0 + h * t])), mat, { crease: 36 }));
        };
        m.level(() => draw([[0, 0], [0.25, 0.85], [0.75, 0.85]], [[0, 0.35, -0.9], [0.4, 1, 0.3], [1, 0.2, 0]]), () => draw([[0, 0], [0.1, 0.6], [0.3, 0.95], [0.5, 1.06], [0.7, 0.95], [0.9, 0.6]], [[0, 0.3, -0.9], [0.2, 0.75, -0.2], [0.45, 1, 0.3], [0.75, 0.8, 0.25], [1, 0.2, 0]]));
        return small(m, () => list.forEach((p, i) => { const q = list[(i + 1) % list.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); m.beam([...p, z1], [...q, z1], 0.4, 0.34, S.fitting); G.studs(m, [...lerp(p, q, 0.04), z1 + 0.17], [...lerp(p, q, 0.96), z1 + 0.17], Math.round(l / 1.6)); }));
    },
    // Fan in a duct with a cage of wire on both sides. side = where it blows ('-x', 'top' …). The blades are the part and animation `name`. 60 / 170 / 480
    fan(m, side, x, y, z, r = 6, { name = 'fan', blades = 5, deep = 3, mat = S.team, turnsPerSecond = 3, cage = true, struts = 4 } = {}) {
        const home = m.now;
        return onto(m, side, x, y, z, () => {
            const inner = r - 0.4, a = deep / 2, duct = (n) => m.lathe(0, 0, [[inner, -a], [r - 0.1, -a - 0.1], [r, -a + 0.1], [r, a - 0.1], [r - 0.1, a + 0.1], [inner, a], [inner, -a]], mat, { n, ...RING });
            m.oneSided(() => lod(m, () => m.lathe(0, 0, [[r, -a], [r, a], [inner, a], [inner, -a]], mat, { n: 9, ...RING }), () => duct(16), () => duct(30)));
            small(m, () => {
                for (let i = 0; i < struts; i++) m.push().rotZ((i * TAU) / struts + 0.4).box(0, -0.13, a - 0.7, inner, 0.13, a - 0.3, S.fitting).pop();
                m.round(r * 0.2, (n) => m.lathe(0, 0, [[r * 0.18, -a * 0.6], [r * 0.18, a - 0.4], [r * 0.1, a - 0.1]], S.fitting, { n: n + 3 }));
                m.fine(() => { for (const q of [-a * 0.7, a * 0.7]) m.lathe(0, 0, [[r, q - 0.14], [r + 0.12, q - 0.1], [r + 0.12, q + 0.1], [r, q + 0.14]], mat, { n: 30, ...RING }); });
            });
            if (cage) m.detail(() => { for (const s of [-1, 1]) m.poly(circle(0, 0, inner + 0.2, 16).map(([p, q]) => [p, q, s * (a + 0.02)]), [0, 0, s], S.cage); });
            m.part(name, { parent: m.parts[home].name, pivot: [0, 0, 0] });
            for (let i = 0; i < blades; i++) m.push().rotZ((i * TAU) / blades).poly([[r * 0.14, -r * 0.1, 0.25], [inner - 0.2, -r * 0.24, 0.6], [inner - 0.2, r * 0.16, -0.6], [r * 0.14, r * 0.1, -0.25]], [0, 0.5, 1], S.fitting).pop();
            m.now = home;
            m.anim(name, { kind: 'spin', part: name, axis: FACES[side][2], turnsPerSecond });
        });
    },
    // Rotor of a helicopter around Z (tail rotors: draw it in a frame turned by rotX): the part and animation `name` with head, grips, pitch rods and swash plate, and on it the part `name`Blades
    // with the blades and their painted tips. At full speed the game hides the blades and draws what the eye sees of them instead: `blades` of the animation says where they are.
    // 90 / 300 / 520 for four blades
    rotor(m, x, y, z, r = 26, { name = 'rotor', blades = 4, chord = 2.2, droop = 1, tip = S.yellow, mat = S.blade, turnsPerSecond = 4.3 } = {}) {
        const home = m.now, f = m.frame, axis = [f[2], f[6], f[10]], first = 0.3, a = r * 0.16, b = r * 0.94;
        const around = (fn) => { for (let i = 0; i < blades; i++) { m.push().rotZ((i * TAU) / blades + first); fn(); m.pop(); } };
        m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
        m.push().move(x, y, z);
        m.round(r * 0.05, (n) => m.lathe(0, 0, [[r * 0.03, -2.4], [r * 0.03, -0.6], [r * 0.06, -0.4], [r * 0.06, 0.5], [r * 0.02, 1]], S.fitting, { n: n + 2 }));
        around(() => small(m, () => { m.box(r * 0.04, -0.5, -0.24, a + 0.6, 0.5, 0.36, S.fitting, { bevel: 0.1 }); m.rod([r * 0.09, 0.8, 0], [r * 0.055, 0.7, -2], 0.13, S.bright, { n: 4, ...RING }); m.fine(() => { m.rod([a * 0.4, -0.7, 0.05], [a * 0.4, 0.7, 0.05], 0.18, S.bright, { n: 6 }); G.bolts(m, [[a * 0.8, -0.24, 0.36], [a * 0.8, 0.24, 0.36], [a, -0.24, 0.36], [a, 0.24, 0.36]], [0, 0, 1], 0.12); }); }));
        small(m, () => m.round(r * 0.07, (n) => m.cyl(0, 0, -2.4, -2, r * 0.06, r * 0.06, S.bright, { n })));
        m.pop();
        m.part(`${name}Blades`, { parent: name, pivot: [x, y, z] });
        m.push().move(x, y, z);
        around(() => {
            const at = (u, v, h) => [u, v, h - droop * (u / r) ** 2], cuts = [a, (a + b) / 2, b, r];
            for (let i = 0; i < 3; i++) { const [p, q] = [cuts[i], cuts[i + 1]], face = i === 2 ? tip : mat; m.poly([at(p, -chord / 2, 0.24), at(q, -chord / 2, 0.24), at(q, chord / 2, 0.08), at(p, chord / 2, 0.08)], [0, 0.12, 1], face); m.poly([at(p, -chord / 2, 0), at(q, -chord / 2, 0), at(q, chord / 2, 0.02), at(p, chord / 2, 0.02)], [0, 0, -1], face); m.poly([at(p, -chord / 2, 0), at(q, -chord / 2, 0), at(q, -chord / 2, 0.24), at(p, -chord / 2, 0.24)], [0, -1, 0], S.bright); }
        });
        m.pop();
        m.now = home;
        const c = Math.cos(first), s = Math.sin(first);
        m.anim(name, { kind: 'spin', part: name, axis, turnsPerSecond, blades: { part: `${name}Blades`, count: blades, from: [f[0] * c + f[1] * s, f[4] * c + f[5] * s, f[8] * c + f[9] * s], radius: r, width: chord, root: 0.16, tip: 0.9 } });
        return m;
    },
    // Leg of a walking machine with three joints: parts `name` (from the hip), `name`Shin (from the knee), `name`Foot (from the ankle). Armoured plates, pistons, hoses, claws. hip, knee, ankle = [x, y, z].
    // 170 / 420 / 900
    walkerLeg(m, name, hip, knee, ankle, { r = 1.6, claws = 3, mat = S.armour, plate = S.team } = {}) {
        const home = m.now, joint = (p, q) => small(m, () => m.push().move(...p).rotX(-RIGHT) && m.round(q, (n) => m.lathe(0, 0, [[q * 0.9, -q], [q, -q * 0.9], [q, q * 0.9], [q * 0.86, q], [q * 0.6, q * 1.05], [q * 0.5, q * 1.2]], S.fitting, { n: n + 2 })) && boltRing2(m, 0, 0, q * 1.02, q * 0.74, 8, 0.12) && m.pop());
        const bone = (a, b, wide, cover) => m.along(a, b, (l) => {
            small(m, () => m.box(-wide * 0.45, -wide * 0.45, 0, wide * 0.45, wide * 0.45, l, S.iron, { bevel: 0.1 }));
            const rings = (k) => [[0.12, 1], [0.3, 1.35], [0.8, 1.1], [0.9, 0.8]].map(([t, q]) => [[-1, -0.7], [1, -0.7], [1.15, 0], [1, 0.7], [-1, 0.7], [-1.15, 0]].map(([u, v]) => [u * wide * q * k, v * wide * q * k, l * t]));
            m.loft(rings(0.75), cover, { crease: 1 });
            tiny(m, () => { for (const t of [0.34, 0.76]) for (const u of [-0.5, 0.5]) for (const s of [-1, 1]) m.rod([u * wide, s * wide * 0.6, l * t], [u * wide, s * wide * 0.72, l * t], 0.15, S.bright, { n: 6 }); });
        });
        const start = (id, parent, p) => { m.now = home; m.part(id, { parent, pivot: p }); };
        start(name, m.parts[home].name, hip);
        joint(hip, r * 1.25); bone(hip, knee, r * 1.7, mat);
        const out = norm([hip[0] - ankle[0] || 1, 0, 0]);
        G.piston(m, add(lerp(hip, knee, 0.2), scale(out, r * 1.7)), add(knee, scale(out, r * 1.2)), r * 0.34);
        G.hose(m, [add(hip, [0, r * 1.2, 0]), add(lerp(hip, knee, 0.4), [0, r * 1.8, r * 0.6]), add(knee, [0, r * 1.2, 0])], 0.16);
        start(`${name}Shin`, name, knee);
        joint(knee, r * 1.05); bone(knee, ankle, r * 1.4, plate);
        G.piston(m, add(lerp(knee, ankle, 0.15), scale(out, -r * 1.3)), add(lerp(knee, ankle, 0.86), scale(out, -r * 1.05)), r * 0.3);
        start(`${name}Foot`, `${name}Shin`, ankle);
        joint(ankle, r * 0.85);
        m.round(r * 1.5, (n) => m.lathe(ankle[0], ankle[1], [[r * 1.4, 0.3], [r * 1.5, 0.7], [r * 0.9, Math.max(1.6, ankle[2])]], S.fitting, { n }));
        for (let i = 0; i < claws; i++) m.push().move(ankle[0], ankle[1], 0).rotZ(((i - (claws - 1) / 2) * TAU) / (claws + 0.6)).extrude('y', [[r, 0.2], [r * 3, 0], [r * 3.4, 0.5], [r * 2.2, 1.7], [r * 0.8, 2.2]], -r * 0.42, r * 0.42, S.iron, { bevel: 0.14 }).pop();
        m.now = home;
        return m;
    },
};
S.redPaint = M.paint('red:4');

// ---------------------------------------------------------------- pieces used above
// Pressed bead on a sheet, as an outline across it.
const bead = (u, z, w = 0.26, h = 0.1) => [[u - w, z - 0.02], [u - w * 0.45, z + h], [u + w * 0.45, z + h], [u + w, z - 0.02]];
// Bung on a lid that looks up (s = 1) or down. 18
const flatStud = (m, x, y, z, r, s) => { m.push().move(x, y, z); if (s < 0) m.rotX(Math.PI); m.lathe(0, 0, [[r, 0], [r * 0.9, 0.12]], S.bright, { n: 7, bottom: null }); m.pop(); };
const twinOf = (r, w, a) => [[r * 0.88, -w * 1.5], [r, -w * 1.42], [r, -w * 0.7], [r * 0.88, -w * 0.6], [r * 0.6, -w * 0.6], [r * 0.6, -a], [r * 0.88, -a]];
// Blocks of a cross-country tyre, slanted so that the tread has a direction. 6 / 8 each
function lugsOf(m, r, a, floor, n, rich) {
    const at = (q, z, k) => [q * Math.cos(k), q * Math.sin(k), z], step = TAU / n, foot = floor * Math.cos(step / 4) - 0.06;
    for (let i = 0; i < n; i++) for (const s of rich ? [-1, 1] : [1]) {
        const k = (i + (s > 0 ? 0 : 0.5)) * step, wide = step * 0.26, turn = step * 0.5, z1 = s * a * 0.93, z0 = rich ? s * 0.06 : -a * 0.7;
        const top = [at(r, z1, k - wide), at(r, z1, k + wide), at(r, z0, k + wide + turn), at(r, z0, k - wide + turn)], low = [at(foot, z1, k - wide), at(foot, z1, k + wide), at(foot, z0, k + wide + turn), at(foot, z0, k - wide + turn)], mid = at(1, 0, k + turn / 2);
        m.poly(top, mid, S.tyreLug);
        m.poly([top[0], top[1], low[1], low[0]], [mid[0] * 0.3, mid[1] * 0.3, s], S.tyreLug);
        m.poly([top[2], top[3], low[3], low[2]], [mid[0] * 0.3, mid[1] * 0.3, -s], S.tyreLug);
        m.poly([top[1], top[2], low[2], low[1]], at(1, 0, k + turn / 2 + RIGHT), S.tyreLug);
        m.poly([top[3], top[0], low[0], low[3]], at(1, 0, k + turn / 2 - RIGHT), S.tyreLug);
    }
}
// Small coil spring: its turns are painted. 12
const coil = (m, a, b, r) => m.along(a, b, (l) => m.lathe(0, 0, [[r, 0], [r, l]], S.coil, { n: 6, bottom: null }));
const boltRing2 = (m, x, y, z, R, n, r) => { tiny(m, () => { m.push().move(x, y, z); boltRing(m, R, 0, n, r, S.bright); m.pop(); }); return m; };
// Head of a periscope in the frame of its foot: looks along +X; w wide, d deep, h high. 14 / 34
function optic(m, w, d, h, mat) {
    m.level(() => m.box(-d / 2, -w / 2, -0.05, d / 2, w / 2, h, mat, { side: S.optic }), () => {
        m.extrude('y', [[-d / 2, 0], [d * 0.36, 0], [d * 0.36, h * 0.84], [d * 0.6, h * 0.9], [d * 0.6, h], [-d * 0.3, h], [-d / 2, h * 0.8]], -w / 2, w / 2, mat);
        m.texels(8, () => m.poly([[d * 0.37, -w * 0.4, h * 0.16], [d * 0.37, w * 0.4, h * 0.16], [d * 0.37, w * 0.4, h * 0.78], [d * 0.37, -w * 0.4, h * 0.78]], [1, 0, 0], S.optic));
    });
}
// Hood with slits over a lamp.
function hood(m, r, n, mat) { m.lathe(0, 0, [[r * 0.98, 0.1], [r * 0.96, 0.4], [0, 0.52]], mat, { n, ...RING }); for (const q of [-0.34, 0, 0.34]) m.box(-r * 0.62, q * r - 0.06, 0.4, r * 0.62, q * r + 0.06, 0.56, S.optic); }
// Inside of a hatch: collar, painted walls that sink into the dark, ladder or seat. l, wide = half its size
function well(m, plan, deep, inside, l, wide, top = 0.32, below = plan) {
    if (inside === 'room') { if (deep) shell(m, plan, [[-0.12, top - 0.1], [-0.12, -deep]], S.inside); return; }
    shell(m, plan, [[-0.12, top - 0.1], [-0.12, -0.9]], S.inside);
    shell(m, below, [[-0.12, -0.9], [0.4, -deep]], S.gloom);
    lid(m, below, 0.4, -deep, S.gloom);
    if (inside === 'ladder') { for (const s of [-1, 1]) m.box(-l + 0.1, s * wide * 0.42 - 0.08, -deep, -l + 0.3, s * wide * 0.42 + 0.08, -0.4, S.bright); for (let z = -1.6; z > -deep + 0.4; z -= 1.8) m.box(-l + 0.1, -wide * 0.42, z - 0.08, -l + 0.34, wide * 0.42, z + 0.08, S.bright, { skip: ['+y', '-y', '-x'] }); }
    if (inside === 'seat') { m.box(-l * 0.5, -wide * 0.52, -deep * 0.74, l * 0.6, wide * 0.52, -deep * 0.74 + 0.7, S.leather, { skip: ['-x'] }); m.box(-l, -wide * 0.52, -deep * 0.74 + 0.4, -l * 0.5, wide * 0.52, -1.6, S.leather, { skip: ['-x'] }); m.fine(() => m.box(l * 0.62, -wide * 0.7, -2.6, l * 0.9, -wide * 0.2, -1.4, S.fitting)); }
}

export { G as default, FACES, IN, M, OUT, S, bore, facing, letter, lighter, lod, onCasting, onto, oval, paintOf, segCoarse, shell, slope, small, tiny, upon };
