// What the Allied and the civil vehicles share: paints, states, turrets, and the fittings of lib/gear.mjs as they wear them.
// Front = +X, right hand side = +Y.
//
// Points: muzzle, missile, exhaust, lamp, hatch (the crew gets out there), smoke, fire, tow, dust, wake.
// Animations the game has to set itself, they do not simply run:
//   turretNo   frames: the turret an infantry fighting vehicle wears, how far the prism is charged
//   load       slide: how much of the ore is gone
// Parts with a pivot and no animation, for the game to move: ramp, crane, jib, legs, spade, bin, door.
import { G, M, S, onto, slope } from '../lib/gear.mjs';
import { K } from '../lib/kit.mjs';
import { circle } from '../lib/Model.mjs';
import { TAU, add, cross, dot, length, lerp, moveMat, mulMat, norm, normalBy, pointBy, rotX, rotY, scale, sub } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';

export { G, K, M, S, TAU, add, circle, hash, lerp, noise3, onto, scale, slope };
export const RIGHT = Math.PI / 2;
export const RING = { open: true, bottom: null };

// ---------------------------------------------------------------- paints
export const HULL = M.steel('white:4.2', { px: 12, py: 9, seam: 0.56 });
export const PLAIN = M.steel('white:4.6', { px: 40, py: 40, rivets: false });
export const GREY = M.steel('steel:4.4', { px: 11, py: 8, seam: 0.66 });
export const DARK = M.steel('steel:3', { px: 10, py: 8 });
export const BELLY = M.steel('gun:3.4', { px: 12, py: 12 });
export const TEAM = M.house({ px: 99, py: 99 });
export const BLACK = M.paint('ink:5', { kind: 'metal' });
export const PANE = M.glass('glass:3.4', { px: 60, py: 60, frame: null });
export const COPPER = M.paint('copper:4.6', { kind: 'metal', edge: 0.9 });

// ---------------------------------------------------------------- shapes
export const row = (n, from, to) => Array.from({ length: n }, (_, i) => (n > 1 ? from + ((to - from) * i) / (n - 1) : (from + to) / 2));
// Closed outline from its right half, front to back: [[x, y], ...]
const sym = (half) => [...half, ...[...half].reverse().map(([x, y]) => [x, -y])];
// Body of flat plates between levels: [[z, right half of the outline], ...]; mats(level, side) may choose the plates.
export const plates = (m, levels, mat, opt = {}) => m.loft(levels.map(([z, half]) => sym(half).map(([x, y]) => [x, y, z])), mat, { crease: 1, ...opt });
// Slab across the vehicle: side view [[x, z], ...], half its width, one material per edge.
export const slab = (m, outline, w, mat, sides, opt = {}) => m.extrude('y', outline, -w, w, mat, { sides, ...opt });
// Round thing along x from its profile [[x, r], ...], rear end first.
export const turned = (m, y, z, profile, mat, { n = 10, ...opt } = {}) => m.push().move(0, y, z).rotY(RIGHT).lathe(0, 0, profile.map(([x, r]) => [r, x]), mat, { n, ...opt }).pop();
const middleOf = (corners) => scale(corners.reduce(add), 1 / corners.length);
// Normal of a flat facet, away from the middle of what stands around the origin.
const outward = (corners) => { const n = norm(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]))); return dot(n, sub(middleOf(corners), [0, 0, 4])) < 0 ? scale(n, -1) : n; };
// Plate of armour in front of a flat facet, whose corners run around it. The plate is `inset` smaller, stands `gap` away and is
// t thick. bolts = how many along its first and its third edge.
export function armour(m, corners, mat, { inset = 0.5, gap = 0.3, t = 0.8, bevel = 0.35, bolts = 0 } = {}) {
    const middle = middleOf(corners), n = outward(corners);
    const ring = (by, off) => corners.map((p) => { const d = sub(middle, p); return add(add(p, scale(d, (by * 1.35) / length(d))), scale(n, off)); });
    m.loft([ring(inset, 0), ring(inset, gap + t - bevel), ring(inset + bevel, gap + t)], mat, { crease: 1 });
    if (!bolts) return m;
    const [a, b, c, d] = ring(inset + bevel + 0.5, gap + t);
    G.studs(m, lerp(a, b, 0.06), lerp(a, b, 0.94), bolts, n);
    return G.studs(m, lerp(d, c, 0.06), lerp(d, c, 0.94), bolts, n);
}
// Draws upon a flat facet: its middle, `off` in front of it, becomes the origin, z points outward, x stays level, y runs downhill.
export function onFacet(m, corners, off, fn) {
    const n = outward(corners);
    m.push().move(...add(middleOf(corners), scale(n, off))).rotZ(Math.atan2(n[1], n[0])).rotY(Math.acos(n[2])).rotZ(-RIGHT);
    fn(m);
    return m.pop();
}
// Side plate of its own, closed on all sides because one looks behind it: two corners cut off below, hinges above.
export function apron(m, x0, x1, y, z0, z1, mat, { t = 0.7, cut = 1.1 } = {}) {
    m.extrude('y', [[x0, z1], [x0, z0 + cut], [x0 + cut, z0], [x1 - cut, z0], [x1, z0 + cut], [x1, z1]], y, y + t, mat);
    return m.detail(() => { for (const x of [x0 + (x1 - x0) * 0.22, x1 - (x1 - x0) * 0.22]) m.box(x - 0.55, y - 0.7, z1 - 0.9, x + 0.55, y + t + 0.35, z1 + 0.35, S.steelDark); });
}
// Flat pane on a facet; with a negative `off` on a wall that faces the middle of the vehicle, such as the back of a cab.
export const pane = (m, corners, mat = PANE, off = 0.06) => { const n = scale(outward(corners), Math.sign(off)); return m.oneSided(() => m.poly(corners.map((p) => add(p, scale(n, Math.abs(off)))), n, mat)); };

// ---------------------------------------------------------------- states
export const isHit = (m) => m.state !== 'normal';
export const isWreck = (m) => m.state === 'wreck';
// Paint burnt away: soot, bare and scaled steel, lamps out, glass gone.
const burnt = new Map();
const charred = (mat) => {
    if (!burnt.has(mat)) burnt.set(mat, M.make((o, s, t, w, h, X, Y, Z, seed) => {
        mat.shade(o, s, t, w, h, X, Y, Z, seed);
        if (o.index === 0) return;
        const dim = o.index > 0 || o.ramp?.name === 'glass' ? -1.4 : (o.tone - 4) * 0.4, n = noise3(X * 0.28 + 5, Y * 0.28, Z * 0.28), q = noise3(X * 0.7, Y * 0.7 + 9, Z * 0.7);
        M.set(o, n > 0.68 ? 'brick:1.5' : n > 0.46 ? 'asphalt:2' : 'soot:3.2');
        o.tone += dim + (q > 0.62 ? 0.7 : 0);
    }, { kind: 'metal', edge: 0.7, density: 1, cut: mat.cut }));
    return burnt.get(mat);
};
// A wreck has sunk into the ground and leans to one side. Pivots stay where they are, nothing turns any more.
function settle(m) {
    const lie = [moveMat(0, 0, -0.5), rotX(m.seed & 1 ? 0.04 : -0.04), rotY(m.seed & 2 ? 0.025 : -0.025)].reduce(mulMat);
    for (const f of m.faces) { f.pts = f.pts.map((p) => pointBy(lie, p)); f.nrm = f.nrm.map((n) => normalBy(lie, n)); }
    m.materials = m.materials.map(charred);
}
export const vehicle = (build) => ({ kind: 'vehicle', states: ['damaged', 'wreck'], build(m) { build(m); if (isWreck(m)) settle(m); } });
// Loose things: the first to go when a vehicle is hit badly.
export const loose = (m, fn) => { if (!isHit(m)) m.detail(fn); return m; };
// What a fire leaves nothing of.
export const soft = (m, fn) => { if (!isWreck(m)) m.detail(fn); return m; };

// ---------------------------------------------------------------- turrets
// Draws a turret around the middle of its ring. In a wreck it has jumped off and lies askew.
export function turret(m, pivot, fn, { name = 'turret' } = {}) {
    const now = m.now;
    m.part(name, { pivot });
    m.push().move(...pivot);
    if (isWreck(m)) m.move(-1.4, 1, -0.4).rotZ(0.5).rotX(0.17).rotY(0.12);
    fn(m);
    m.pop();
    m.now = now;
    return m;
}
// Piece of the current part that moves by itself around its pivot. droop = how far it hangs down in a wreck.
export function moving(m, name, pivot, fn, { droop = 0 } = {}) {
    const now = m.now;
    m.part(name, { parent: m.parts[now].name, pivot });
    m.push();
    if (isWreck(m)) m.move(...pivot).rotY(droop).move(...scale(pivot, -1));
    fn(m);
    m.pop();
    m.now = now;
    return m;
}
export const barrel = (m, pivot, fn) => moving(m, 'barrel', pivot, fn, { droop: 0.1 });

// ---------------------------------------------------------------- running gear with the places where dust rises
export function tracks(m, spec) {
    G.track(m, { disc: 'steel:4.4', ...spec });
    return m.both(() => m.point('dust', spec.x0 + 1, spec.y, 0.5));
}
export function axles(m, list, spec) {
    G.wheels(m, list, { disc: 'steel:5', ...spec });
    return m.both(() => m.point('dust', Math.min(...list.map((q) => q.x ?? q)) - spec.r, spec.y, 0.5));
}

// ---------------------------------------------------------------- undersides, for whoever sees a vehicle on its roof
// Floor of a hull between a and b = [x, z], w = half its width: housings of the torsion bars, lids with bolts, escape hatch, plugs.
export const belly = (m, a, b, w) => slope(m, a, b, (l) => m.detail(() => {
    m.push().rotX(Math.PI);
    for (const x of row(5, l * 0.1, l * 0.94)) m.box(x - 0.5, -w, -0.1, x + 0.5, w, 0.35, DARK);
    for (const [from, to] of [[0.14, 0.27], [0.35, 0.48]]) {
        m.box(l * from, -w * 0.62, -0.1, l * to, w * 0.62, 0.35, GREY, { bevel: 0.15 });
        for (const y of [-w * 0.45, w * 0.45]) G.studs(m, [l * from + 0.6, y, 0.35], [l * to - 0.6, y, 0.35], 2);
    }
    m.cyl(l * 0.835, w * 0.36, -0.1, 0.5, 1.7, 1.7, GREY, { n: 10 }).box(l * 0.835 - 0.9, w * 0.36 - 0.25, 0.4, l * 0.835 + 0.9, w * 0.36 + 0.25, 0.8, S.pipe);
    for (const y of [-w * 0.5, w * 0.1]) m.cyl(l * 0.6, y, -0.1, 0.45, 0.6, 0.6, S.steel, { n: 6 });
    m.pop();
}));
// Inner side of the skirt of a hover craft along its outline.
export const lining = (m, outline, z0, z1) => m.detail(() => {
    const list = outline.map(([x, y]) => [x, y, z0]), middle = middleOf(list), up = [0, 0, z1 - z0];
    const inner = list.map((p) => p.map((v, k) => v - Math.sign(v - middle[k]) * Math.min(1.5, Math.abs(v - middle[k]))));
    m.oneSided(() => inner.forEach((p, i) => {
        const q = inner[(i + 1) % inner.length], n = norm(cross(sub(q, p), up));
        m.poly([p, q, add(q, up), add(p, up)], dot(n, sub(middle, p)) < 0 ? scale(n, -1) : n, S.dark);
    }));
});
// Mouth of a blower in the floor of a hover craft.
export const blower = (m, x, y, z, r) => m.detail(() => {
    m.push().move(x, y, z).rotX(Math.PI).lathe(0, 0, [[r, -0.1], [r, 0.6], [r * 0.84, 0.6], [r * 0.8, 0]], S.steel, { n: 10, ...RING });
    for (let i = 0; i < 3; i++) m.push().rotZ((i * TAU) / 6).beam([-r * 0.86, 0, 0.3], [r * 0.86, 0, 0.3], 0.5, 0.5, S.steelDark).pop();
    m.pop();
});

// ---------------------------------------------------------------- fittings
export const lamps = (m, x, y, z, r = 1, opt) => m.both(() => G.headlamp(m, x, y, z, r, opt));
export const tails = (m, x, y, z, w = 1.8, h = 1.1) => m.both(() => G.tailLamp(m, x, y, z, { w, h }));
// Round hatch, blown open when the vehicle is hit. crew = somebody gets out here.
export function hatch(m, x, y, z, r = 2.2, { crew = false, mat = GREY, ...opt } = {}) {
    if (crew) m.point('hatch', x, y, z + 1);
    if (!isHit(m)) return G.hatch(m, x, y, z, r, { mat, ...opt });
    return m.detail(() => {
        m.lathe(x, y, [[r + 0.5, z], [r + 0.4, z + 0.8], [r, z + 0.8], [r, z + 0.1]], S.steelDark, { n: 10, ...RING });
        m.poly(circle(x, y, r, 10).map(([a, b]) => [a, b, z + 0.12]), [0, 0, 1], S.dark);
        m.push().move(x - r - 0.3, y, z + 0.8).rotY(-1.95).cyl(r, 0, -0.35, 0.35, r, r * 0.94, mat, { n: 10 }).pop();
    });
}
// Fan of n periscopes on a circle of radius r around (x, y).
export const periscopes = (m, x, y, z, n = 3, r = 2.6, k = 0.8) => loose(m, () => { for (const a of row(n, -0.4 * (n - 1), 0.4 * (n - 1))) G.periscope(m, x + Math.cos(a) * r, y + Math.sin(a) * r, z, a, k); });
// Tray of rails with a grated floor; what lies in it is drawn by fill.
export function rack(m, x0, y0, x1, y1, z, h, fill, mat = S.pipeDark) {
    return soft(m, () => {
        m.box(x0, y0, z - 0.3, x1, y1, z, S.grate, { front: mat, side: mat, back: mat });
        for (const x of [x0, x1]) for (const y of [y0, y1]) m.box(x - 0.22, y - 0.22, z, x + 0.22, y + 0.22, z + h, mat);
        for (const y of [y0 * 0.34 + y1 * 0.66, y0 * 0.66 + y1 * 0.34]) m.box(x0 - 0.22, y - 0.22, z, x0 + 0.22, y + 0.22, z + h, mat);
        for (const q of [h * 0.5, h]) { m.beam([x0, y0, z + q], [x0, y1, z + q], 0.44, 0.44, mat); for (const y of [y0, y1]) m.beam([x0, y, z + q], [x1, y, z + q], 0.44, 0.44, mat); }
        fill?.(m);
    });
}
// Sight of the gunner: armoured box with a window in front and a lid folded up.
export const sight = (m, x, y, z, w = 3, h = 2.2, d = 3, mat = GREY) => { m.box(x - d, y - w / 2, z, x, y + w / 2, z + h, mat, { bevel: 0.4 }); return loose(m, () => { pane(m, [[x, y - w / 2 + 0.4, z + 0.4], [x, y + w / 2 - 0.4, z + 0.4], [x, y + w / 2 - 0.4, z + h - 0.6], [x, y - w / 2 + 0.4, z + h - 0.6]], S.glassDark); m.box(x - 0.4, y - w / 2 - 0.2, z + h - 0.1, x + 1, y + w / 2 + 0.2, z + h + 0.25, mat); }); };
// Mirror on a bent arm beside a cab.
export const mirror = (m, x, y, z, h = 2.6) => loose(m, () => { m.pipe([[x, y, z], [x + 0.5, y + 1.3, z + 0.3], [x + 0.5, y + 1.3, z + h]], 0.2, BLACK, { n: 4, open: true }); m.box(x + 0.3, y + 0.7, z + 0.3, x + 0.8, y + 1.9, z + h, BLACK, { back: S.chrome, bevel: 0.2 }); });
// Aerial of the kit, but slimmer.
export const aerial = (m, x, y, z, h) => soft(m, () => { m.push().move(x, y, z).scale(0.6, 0.6, 1); G.aerial(m, 0, 0, 0, h, { lean: 0.18 }); m.pop(); });
// Thin aerial of a civil car, leaning back.
export const whip = (m, x, y, z, h = 5) => soft(m, () => { m.cyl(x, y, z - 0.2, z + 0.5, 0.38, 0.28, BLACK, { n: 5, bottom: null }); m.rod([x, y, z + 0.3], [x - h * 0.3, y, z + h], 0.15, BLACK, { n: 3 }); });
// Two pipes bent from the bumper over the lamps, with cross bars.
export const bullBar = (m, x, w, z0, z1, mat = S.pipeDark, r = 0.35) => soft(m, () => { m.pipe([[x - 0.8, -w, z0], [x, -w, z0 + 1], [x, -w * 0.86, z1], [x, w * 0.86, z1], [x, w, z0 + 1], [x - 0.8, w, z0]], r, mat, { n: 5 }); for (const y of [-w * 0.4, w * 0.4]) m.rod([x, y, z0], [x, y, z1], r * 0.9, mat, { n: 4 }); m.rod([x, -w * 0.94, (z0 + z1) / 2], [x, w * 0.94, (z0 + z1) / 2], r * 0.8, mat, { n: 4 }); });
// Coils around the axis x: thick rings [x, r] with gaps between them.
export const coils = (m, y, z, list, { wide = 0.9, thick = 0.5, mat = COPPER, n = 10 } = {}) => m.detail(() => { for (const [x, r] of list) turned(m, y, z, [[x - wide / 2, r], [x - wide / 4, r + thick], [x + wide / 4, r + thick], [x + wide / 2, r]], mat, { n, ...RING }); });
// Name painted on a wall.
export const label = (m, side, x, y, z, text, size = 2.4, color = 'steel:2.4') => G.marking(m, side, x, y, z, size, { text, color });
