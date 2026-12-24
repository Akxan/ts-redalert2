// What a fight leaves of a vehicle in the scale of life: `damaged` still drives and fires, `wreck` is burnt out.
//
//   HTNK: vehicle(rhino, { wreck: { body: { at: [0, 0, -1.6], turn: [-0.15, 0.01, 0] }, turret: { at: [-1.6, 2, 0.7], turn: [0.16, 0.07, 0.5] } } })
//
// What is torn, bent, open or gone is drawn by the source itself, where m.damaged (both states) or m.state === 'wreck' says so, with
// breach(), scar() and bent(). vehicle() does what all have in common: fire takes paint, lamps, cloth, wood and rubber, and the parts lie as
// `wreck` tells. All states have the same parts in the same order, with the same pivots.
import * as M from './materials.mjs';
import { FACES, S, upon } from './gear.mjs';
import { IDENTITY, TAU, add, axesMat, clamp, moveMat, mulMat, normalBy, pointBy, rotX, rotY, rotZ, scale } from './math.mjs';
import { hash, noise3 } from './noise.mjs';

/**
 * Steel after the fire. Here it only gets its light and shade, and the darker the more soot: around and above the openings the flames came out of.
 * Scale, rust and the colours of the heat come from the renderer (kind `burnt`). openings = [[x, y, z, reach], ...]. The returned function changes a
 * surface; faces of the same surface go on sharing it.
 */
export function burnt(openings = []) {
    const known = new Map();
    const soot = (X, Y, Z) => openings.reduce((most, [x, y, z, r]) => { const up = Z - z, d = Math.hypot(X - x, Y - y, up > 0 ? up * 0.55 : up * 1.2) / r; return Math.max(most, 1.25 - d); }, 0);
    const change = (mat) => M.make((o, s, t, w, h, X, Y, Z, seed) => {
        mat.shade(o, s, t, w, h, X, Y, Z, seed);
        if (o.index === 0) return;
        const relief = o.index < 0 ? clamp(o.tone - 4, -2, 2) * 0.3 : -0.4;
        M.set(o, 'soot:6');
        o.tone += relief - clamp(soot(X, Y, Z)) * 4.6;
    }, { kind: 'burnt', edge: 1, cut: mat.cut, casts: mat.casts, surface: 'cast' });
    return (mat) => known.get(mat) ?? known.set(mat, change(mat)).get(mat);
}

// Ore does not burn, only soot settles on it.
const sootyOre = M.make((o, s, t, w, h, X, Y, Z, seed) => { S.ore.shade(o, s, t, w, h, X, Y, Z, seed); const soot = noise3(X * 0.4, Y * 0.4, Z * 0.4); if (soot > 0.62) M.set(o, 'soot:3'); else o.tone -= 0.5 + soot; }, { edge: 0.5, kind: 'none', surface: 'none' });

// What looks different after a fire than burnt plates: ore, dark openings that stay dark, windows without a pane.
const lasting = () => new Map([[S.ore, sootyOre], [S.gloom, S.gloom], ...('shards' in S ? [[S.shards, S.gloom]] : [])]); // only the kit of the cabs knows panes that break

/** Things that burn up: cloth, wood, straps, hoses, cables, rubber. */
const burns = () => [S.hose, S.black, S.strap, S.canvas, S.canvasDark, S.handle, S.rolled, S.leather, S.tyreFloor, S.can];
// lies[part] = { at: shift, turn: angles around X, Y and Z through its pivot }; parts that hang on it go with it. null = it is gone.
function burnOut(m, lies) {
    const sparks = m.anims.flatMap(([name, a]) => (name !== 'turretNo' && a.kind === 'frames' || a.kind === 'blink' ? [a.parts ?? a.part].flat() : [])), ways = new Map([[null, IDENTITY]]), lost = burns();
    for (const { name, parent, pivot } of m.parts) {
        const { at = [0, 0, 0], turn = [0, 0, 0] } = lies[name] ?? {};
        ways.set(name, [ways.get(parent), moveMat(...pivot), moveMat(...at), rotZ(turn[2]), rotX(turn[0]), rotY(turn[1]), moveMat(...scale(pivot, -1))].reduce(mulMat));
    }
    const partOf = (f) => m.parts[f.part].name;
    m.faces = m.faces.filter((f) => lies[partOf(f)] !== null && !sparks.includes(partOf(f)) && !(f.small && lost.includes(m.materials[f.mats[0]])));
    for (const f of m.faces) { const way = ways.get(partOf(f)); f.pts = f.pts.map((p) => pointBy(way, p)); f.nrm = f.nrm.map((n) => normalBy(way, n)); }
    m.holes = m.holes.map(([x, y, z, r, room, on = 'body', closed]) => [...pointBy(ways.get(on), [x, y, z]), r, room, on, closed]);
    const { at = [], parts: on = [] } = m.points.hatch ?? {}, hatches = at.map((p, i) => [...pointBy(ways.get(m.parts[on[i]].name), p), 7]), grilles = [['smoke', 8], ['fire', 6]].flatMap(([name, reach]) => (m.points[name]?.at ?? []).map((p) => [...pointBy(ways.get('body') ?? IDENTITY, p), reach]));
    const kept = lasting(), fire = burnt([...hatches, ...grilles, ...m.holes.map(([x, y, z, r]) => [x, y, z, r * 2.6])]);
    m.materials = m.materials.map((mat) => kept.get(mat) ?? fire(mat));
}

/** A vehicle in its three states. build(m) draws it, wreck = how the parts lie once it has burnt out; everything else goes into the pack. */
export const vehicle = (build, { wreck = {}, ...def } = {}) => ({
    kind: 'vehicle', real: true, states: ['damaged', 'wreck'], ...def,
    build(m) { build(m); if (m.state === 'wreck') burnOut(m, wreck); },
});

/**
 * Hole that a shell has torn into the part that is drawn now: r = its radius, p, n = place and normal (or n = '+y', 'top' …). Its edge is ragged, behind it is
 * a burnt hollow, around it stand tongues of the sheet or the armour. sink = how far the mouth of the hollow lies below the place, more on strongly curved things.
 * Nothing in the normal state. 27
 */
export function breach(m, p, n, r = 1.6, { shards = 5, mat = S.bright, thick = 1, seed = 1, sink = 0.1, deep = r * 0.95 } = {}) {
    if (!m.damaged) return m;
    m.holes.push([...m.at3(p), r, false, m.parts[m.now].name, true]);
    const normal = typeof n === 'string' ? FACES[n][2] : n;
    return upon(m, p, normal, () => {
        const first = m.faces.length;
        m.texels(2, () => m.oneSided(() => m.lathe(0, 0, [[r * 1.02, -sink], [r * 0.85, -deep * 0.7], [0, -deep]], S.hollow, { n: 7, open: true, bottom: null })));
        // The hole is cut into everything but the room behind it
        for (const f of m.faces.slice(first)) f.room = true;
        for (let i = 0; i < shards; i++) {
            const q = (k) => hash(i, k, seed), a = (TAU * (i + q(1) * 0.7)) / shards, wide = (0.7 + q(2) * 0.5) / shards * 3, foot = r * 0.8, tip = r * (0.86 + q(3) * 0.3), up = r * (0.24 + q(4) * 0.4) * thick;
            const at = (k, b, z) => [k * Math.cos(b), k * Math.sin(b), z];
            m.detail(() => m.poly([at(foot, a - wide, -0.06), at(foot, a + wide, -0.06), at(tip, a + wide * (q(5) - 0.5), up)], [Math.cos(a) * -0.7, Math.sin(a) * -0.7, 0.7], mat));
        }
    });
}
/** Groove of a shell that glanced off, l long, turned by a, in a wall or a deck (side as for G.marking). Nothing in the normal state. 2 */
export function scar(m, side, x, y, z, l = 2.6, a = 0.4, w = l * 0.36) {
    if (!m.damaged) return m;
    return m.push().move(x, y, z).mul(axesMat(...FACES[side], [0, 0, 0])).rotZ(a).texels(9, () => m.oneSided(() => m.poly([[-l / 2, -w / 2, 0.05], [l / 2, -w / 2, 0.05], [l / 2, w / 2, 0.05], [-l / 2, w / 2, 0.05]], [0, 0, 1], S.scar, [[0, 0], [l, 0], [l, w], [0, w]], [l, w]))).pop();
}
S.hollow = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'soot:1', 0.7 + noise3(X * 0.6, Y * 0.6, Z * 0.6) * 0.7), { edge: 0, kind: 'none', surface: 'none' });
S.scar = M.make((o, s, t, w, h, X, Y, Z) => {
    const u = (s / w) * 2 - 1, v = (t / h) * 2 - 1, q = Math.hypot(u, v / (0.55 + 0.45 * (1 - Math.abs(u)))) + (noise3(X * 1.9, Y * 1.9, Z * 1.9) - 0.5) * 0.5;
    if (q > 0.95) { o.index = 0; return; }
    M.set(o, q < 0.42 ? (v > 0 ? 'steel:6.4' : 'steel:4.6') : q < 0.62 ? 'gun:2.6' : 'soot:3');
}, { cut: true, edge: 0, kind: 'metal', surface: 'none' });
/** What fn draws is bent by heat or by a blow: every point moves by up to `by` units, neighbours alike. size = how far apart the bends lie. */
export function bent(m, by, fn, { size = 6, seed = 1 } = {}) {
    const first = m.faces.length;
    fn();
    if (by) for (const f of m.faces.slice(first)) f.pts = f.pts.map((p) => add(p, [0.35, 0.6, 1].map((k, i) => (noise3(p[0] / size + i * 7.3 + seed * 3.1, p[1] / size, p[2] / size) - 0.5) * 2 * k * by)));
    return m;
}
/**
 * Torn end of a sheet that is bent up (or down): it starts at x with its edges y0 and y1 at the height z, runs `long` towards `way` (1 or -1) along X and
 * ends `rise` = [at y0, at y1] higher, with a ragged edge. 0 / 12 / 12
 */
export function tongue(m, x, way, y0, y1, z, long, rise, mat, { t = 0.12, seed = 1 } = {}) {
    const rows = [0, 1, 2].map((i) => [0, 0.34, 0.68, 1].map((v, j) => { const u = i / 2, reach = i === 2 ? 0.62 + hash(j, seed, 3) * 0.5 : u; return [x + way * long * reach * (1 - 0.12 * u), y0 + (y1 - y0) * v, z + (rise[0] + (rise[1] - rise[0]) * v) * reach * reach]; }));
    return m.detail(() => { for (const [k, up] of [[0, 1], [-t, -1]]) m.oneSided(() => m.skin(rows.map((r) => r.map(([a, b, c]) => [a, b, c + k])), mat, { closed: false, crease: 60, flip: way * (y1 > y0 ? 1 : -1) * up > 0 })); });
}
