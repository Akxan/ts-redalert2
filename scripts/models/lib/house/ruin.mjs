// What is left: heaps of rubble, broken slabs, burnt beams, the state `ruin`, the finish of every structure.
import { Model } from '../Model.mjs';
import { M, MAT, SIZE, TAU, above, bookOf, brick, clamp, dice, hash, noise3, on } from './base.mjs';
import { garrison } from './walls.mjs';

const MIX = { masonry: [MAT.slab, MAT.white, brick('brick:4'), brick('brick:3.4')], wood: [MAT.oak, MAT.darkwood, MAT.white, brick('brick:3.8')], steel: [MAT.steelDark, MAT.slab, MAT.zinc, MAT.foot] };
// Heap of rubble around (x, y): r = radius, h = height, kind = masonry wood steel; bars and beams stick out of it.
export function rubble(m, x, y, { z = 0, r = 9, h = 3.4, kind = 'masonry', mats = MIX[kind], n = Math.round(r * 2.2), beams = 3, seed = 0 } = {}) {
    const d = dice(m, `rubble ${x} ${y} ${seed}`), k = r < 8 ? 7 : 9, core = M.paint('stone:3.6', { kind: 'masonry', surface: 'gravel', grain: 0.5 });
    const reach = (i) => r * (0.78 + 0.4 * hash(i % k, Math.round(x * 3), 3)), rise = (i) => 0.8 + 0.4 * hash(i % k, 7, Math.round(y)), ring = (q, f) => Array.from({ length: k }, (_, i) => { const a = (TAU * i) / k, R = f * reach(i); return [x + R * Math.cos(a), y + R * Math.sin(a), z + q * rise(i)]; });
    m.skin([ring(-0.3, 1).map((p) => [p[0], p[1], z - 0.3]), ring(h * 0.45, 0.72), ring(h * 0.85, 0.36), Array.from({ length: k }, () => [x, y, z + h])], core, { crease: 40 });
    // Height of the heap at the angle a and the distance q, on which the single pieces lie.
    const heap = (a, q) => { const u = (a / TAU) * k, i = Math.floor(u), between = (f) => f(i) + (f(i + 1) - f(i)) * (u - i), t = 1 - q / (0.96 * between(reach)), up = between(rise); return h * (t < 0 ? 0 : t < 0.28 ? t * 1.6 * up : t < 0.64 ? (0.45 + (t - 0.28) * 1.1) * up : 0.85 * up + (1 - 0.85 * up) * (t - 0.64) / 0.36); };
    return m.detail(() => {
        for (let i = 0; i < n; i++) { const a = d(0, TAU), q = Math.sqrt(d()) * r * 1.1, s = d(0.7, 2.6), Z = z + heap(a, q) - s * 0.2; m.push().move(x + q * Math.cos(a), y + q * Math.sin(a), Math.max(z, Z)).rotZ(d(0, 6)).rotX(d(-0.5, 0.5)).rotY(d(-0.4, 0.4)); m.box(-s * d(0.7, 1.2), -s * 0.6, -s * 0.2, s, s * 0.6, s * d(0.4, 0.8), d.pick(mats)); m.pop(); }
        for (let i = 0; i < beams; i++) { const a = d(0, TAU), l = r * d(0.7, 1.3); m.push().move(x + r * 0.3 * Math.cos(a), y + r * 0.3 * Math.sin(a), z + h * 0.4).rotZ(a).rotY(-d(0.15, 0.6)); if (kind === 'steel') { m.box(0, -0.6, -0.5, l, 0.6, -0.3, MAT.rust); m.box(0, -0.12, -0.3, l, 0.12, 0.5, MAT.rust); m.box(0, -0.6, 0.5, l, 0.6, 0.7, MAT.rust); } else m.box(0, -0.5, -0.6, l, 0.5, 0.6, i & 1 ? MAT.darkwood : MAT.oak); m.pop(); }
    });
}
// What a shell has thrown out of a wall, single pieces around (x, y) on the ground: bricks, tiles, splinters of beams, the more the nearer.
export function debris(m, x, y, { z = 0, r = 12, n = 12, mats = [brick('brick:4'), brick('brick:3.4'), MAT.tiles, MAT.oak], seed = 0 } = {}) {
    const d = dice(m, `debris ${x} ${y} ${seed}`);
    return m.detail(() => { for (let i = 0; i < n; i++) {
        const a = d(0, TAU), q = d() ** 0.8 * r, mat = d.pick(mats), [l, w, h] = mat === MAT.oak ? [d(1.6, 3.4), 0.4, 0.4] : mat === MAT.tiles ? [1.2, 0.9, 0.16] : [d(0.6, 0.95), 0.46, 0.5], [X, Y] = [x + q * Math.cos(a), y + q * Math.sin(a)];
        m.push().move(X, Y, z - above(m, [X, Y, z])).rotZ(d(0, TAU)).rotX(d(-0.12, 0.12)); m.box(-l, -w, -0.1, l, w, h * d(0.8, 1.1), mat); m.pop();
    } });
}
// Torn and bent sheets that lie around (x, y), size = their length: from walls of sheet metal, hoods, tanks.
export function scraps(m, x, y, { z = 0, r = 10, n = 4, mat = MAT.zinc, size = 4.6, seed = 0 } = {}) {
    const d = dice(m, `scraps ${x} ${y} ${seed}`);
    return m.detail(() => { for (let i = 0; i < n; i++) {
        const a = d(0, TAU), q = Math.sqrt(d()) * r, X = x + q * Math.cos(a), Y = y + q * Math.sin(a), l = size * d(0.6, 1.2), w = l * d(0.3, 0.45), lift = d(0.4, 1.6);
        m.push().move(X, Y, z - above(m, [X, Y, z]) + 0.14).rotZ(d(0, TAU)); m.skin([[-0.5, 0.3], [-0.1, 0], [0.5, lift]].map(([u, h]) => [-1, 1].map((v) => [u * l, v * w * d(0.7, 1), h])), mat, { closed: false, crease: 60, flip: true }); m.pop();
    } });
}
// State `ruin` of a house: its base with stumps of the outer walls of uneven height, floor, heaps, the chimney. rect and z as in storeys().
export function ruins(m, rect, z, { mat = MAT.white, core = MAT.brickCore, kind = 'masonry', high = 16, t = SIZE.wall, foot = MAT.foot, heaps = 3 } = {}) {
    const [x0, y0, x1, y1] = rect, d = dice(m, `ruins ${rect}`);
    m.box(x0 - 0.4, y0 - 0.4, -2.4, x1 + 0.4, y1 + 0.4, z, foot, { top: M.paint('stone:3.2', { kind: 'masonry', surface: 'concrete', grain: 0.4 }) });
    for (const [side, at, a0, a1] of [['+y', y1, x0, x1], ['-y', y0, x0, x1], ['+x', x1, y0 + t, y1 - t], ['-x', x0, y0 + t, y1 - t]]) on(m, side, at, 0, z, () => {
        // Highest at the corners, with a ragged edge; of timber walls some studs still stand.
        const n = Math.max(3, Math.round((a1 - a0) / 3.6)), p = (a1 - a0) / n, tall = (s, i) => Math.max(0.8, high * (0.12 + 0.88 * (Math.abs(s - 0.5) * 2) ** 2.2) * (0.55 + 0.75 * hash(i, Math.round(at), 4))), edge = [];
        for (let i = 0; i < n; i++) { const q = tall((i + 0.5) / n, i); edge.push([a0 + i * p, q * (0.8 + 0.4 * hash(i, 5, Math.round(at)))], [a0 + (i + 0.45 + 0.4 * hash(i, 6, Math.round(at))) * p, q]); }
        m.extrude('y', [[a0, 0], [a1, 0], [a1, tall(1, n)], ...edge.reverse()], -t, 0, core, { end: mat });
        if (kind === 'wood') m.detail(() => { for (let i = 1; i < n; i += 2) if (hash(i, 8, Math.round(at)) > 0.35) m.box(a0 + i * p - 0.6, -t + 0.4, -0.1, a0 + i * p + 0.6, -0.4, Math.min(high * 1.1, tall(i / n, i) + 2 + 5 * hash(i, 9, Math.round(at))), MAT.darkwood); });
    });
    for (let i = 0; i < heaps; i++) rubble(m, x0 + (x1 - x0) * d(0.25, 0.75), y0 + (y1 - y0) * d(0.25, 0.75), { z, r: d(0.2, 0.32) * Math.min(x1 - x0, y1 - y0), h: d(3, 6), kind, seed: i });
    m.point('fire', (x0 + x1) / 2, (y0 + y1) / 2, z + 5).point('smoke', x0 + (x1 - x0) * 0.3, (y0 + y1) / 2, z + 6);
    return m;
}
// Soot around the breaches, laid over all materials of the finished model.
export function burnt(m) {
    const spots = bookOf(m).scorched;
    if (!(m.damaged || m.state === 'ruin') || !spots.length || m.sooted) return m;
    m.sooted = true;
    m.materials = m.materials.map((mat) => ({ ...mat, shade(o, ...a) {
        mat.shade(o, ...a);
        if (o.index >= 0) return;
        let k = 0;
        for (const [x, y, z, r, reach] of spots) { const up = o.z > z ? 0.72 : 1.15, q = Math.hypot(o.x - x, o.y - y, (o.z - z) * up) / r; k = Math.max(k, 1 - (q - 0.75) / reach); }
        if (k <= 0) return;
        const n = noise3(o.x * 0.22, o.y * 0.22, o.z * 0.14), s = clamp(k * 1.25 - 0.55 + (n - 0.5) * 1.1);
        if (s > 0.62) M.set(o, 'soot:2.6', 0.8 + n * 0.5); else o.tone -= s * 3.6;
    } }));
    return m;
}
// Where no breach() has set it, the fire of the damaged state burns at two windows.
function fireAtWindows(m) {
    const f = (m.points.fire = { at: [], parts: [] });
    for (const { at, parts } of ['portS', 'portE', 'portW', 'portN'].flatMap((id) => m.points[id] ?? []).slice(0, 2)) { f.at.push(at[0]); f.parts.push(parts[0]); }
}
// Definition of a structure to the scale of life: cells wide and deep, the source, and what every one needs at its end: garrison, fire, soot.
//   garrison = false when the source has drawn it or nobody can go in, { doors: false } where bags beside the doors would stand in something
//   ruin = (m) => ..., what is left when it has fallen: adds the state `ruin`, which keeps the parts of the whole one
export function structure(w, h, build, { states = ['damaged'], garrison: men = true, ruin, ...more } = {}) {
    const whole = (m) => { build(m); if (men) garrison(m, men === true ? {} : men); return m; };
    return {
        kind: 'building', foundation: [w, h], real: true, states: ruin ? [...states, 'ruin'] : states, ...more,
        build(m) {
            if (m.state === 'ruin') { const { parts, anims } = whole(new Model(m.name, 'normal', { real: true })); Object.assign(m, { parts, anims, now: 0, home: 0 }); ruin(m); burnt(m); return; }
            whole(m);
            if (states.includes('damaged') && !m.points.fire) fireAtWindows(m);
            burnt(m);
        },
    };
}
