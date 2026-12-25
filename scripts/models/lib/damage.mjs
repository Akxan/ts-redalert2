// The damaged state: walls are torn open around the holes of a model, with soot around them and a burnt inside behind.
import { Bvh } from './bvh.mjs';
import { make, set } from './materials.mjs';
import { IDENTITY, TAU, add, dot, scale } from './math.mjs';
import { noise3 } from './noise.mjs';
import { normalOf, soup } from './sides.mjs';

const CUT = 0.74, RAGGED = 0.36;
const WAYS = [[1, 0, 0.08], [-1, 0.05, 0.06], [0.04, 1, 0.07], [0.03, -1, 0.05], [0.06, 0.05, 1], [0.7, 0.6, 0.4], [-0.6, -0.7, 0.4]];

// Distance to the nearest hole in shares of its radius, ragged by noise. Below CUT there is nothing left.
export function wound(holes, x, y, z) {
    let near = 9;
    for (const [hx, hy, hz, r] of holes) {
        const d = Math.hypot(x - hx, y - hy, z - hz) / r;
        if (d < near) near = d;
    }
    return near < 2 ? near + (noise3(x * 0.42, y * 0.42, z * 0.42) - 0.5) * RAGGED : near;
}
export const isOpen = (holes, p) => wound(holes, ...p) < CUT;
export function burn(o, holes) {
    const d = wound(holes, o.x, o.y, o.z);
    if (d < CUT) o.index = 0;
    else if (o.index > 0 && o.index < 248 && d < 1.3) set(o, 'soot:2');
    else if (o.index < 0 && d < 0.82) o.tone += 1;
    else if (o.index < 0 && d < 1.16) set(o, 'soot:3', 0.8 + d * 0.3);
    else if (o.index < 0 && d < 1.7) o.tone -= (1.7 - d) * 2.4;
}
// The walls around the holes get a burnt inner side, which shows on the far side of thin things such as chimneys.
function lineWalls(model) {
    const lining = make((o) => set(o, 'soot:1', 0.7 + noise3(o.x * 0.3, o.y * 0.3, o.z * 0.3) * 0.7), { edge: 0, kind: 'none' });
    // Holes with a closed hollow of their own (their last entry) show no far side.
    const near = (f) => (tri) => model.holes.some(([x, y, z, r, , , closed]) => !closed && [x, y, z].every((c, a) => { const v = tri.map((i) => f.pts[i][a]); return Math.min(...v) - r * 1.6 < c && Math.max(...v) + r * 1.6 > c; }));
    for (const f of [...model.faces]) {
        const tris = f.small || f.room || model.materials[f.mats[0]].cut ? [] : f.tris.filter(near(f));
        if (!tris.length) continue;
        model.now = f.part;
        model.face({ ...f, pts: f.pts.map((p, i) => add(p, scale(f.nrm[i], -0.15))), nrm: f.nrm.map((n) => scale(n, -1)), tris, mat: lining, mats: undefined });
        // As near as the wall itself: the uncut deck of the core must not close a hatch or a grille of the other levels.
        Object.assign(model.faces[model.faces.length - 1], { single: true, density: 1, level: f.level, until: f.until });
    }
}
// A burnt room behind every hole: the inner side of a ball, cut off where it would stick out of the walls.
export function openHoles(model) {
    if (!model.holes.length) return;
    model.frame = IDENTITY;
    const { pos, from } = soup(model.faces, (f, k) => !model.materials[f.mats[k]].cut), bvh = new Bvh(pos);
    const inside = (x, y, z) => WAYS.filter((d) => { bvh.cast(x, y, z, ...d, 1e3); return bvh.hit >= 0 && dot(normalOf(...from[bvh.hit]), d) > 0; }).length > WAYS.length / 2;
    const room = make((o) => {
        if (!inside(o.x, o.y, o.z)) { o.index = 0; return; }
        const floor = ((o.z % 14) + 14) % 14 < 1.6, n = noise3(o.x * 0.3, o.y * 0.3, o.z * 0.3);
        set(o, floor ? 'stone:1.6' : 'soot:1', floor ? 0.8 + n * 0.5 : 0.7 + n * 0.7);
    }, { cut: true, edge: 0, kind: 'none' });
    for (const [x, y, z, r, isDark] of model.holes) {
        if (!isDark) continue;
        let part = 0, best = 1e9;
        for (const f of model.faces) for (const p of f.pts) { const d = Math.hypot(p[0] - x, p[1] - y, p[2] - z); if (d < best) { best = d; part = f.part; } }
        const [rows, n] = r < 5 ? [5, 8] : [7, 12], R = r * 0.96, first = model.faces.length;
        const ring = (i) => { const a = TAU * (i / rows / 2 - 0.25); return Array.from({ length: n }, (_, k) => { const b = (TAU * k) / n; return [x + R * Math.cos(a) * Math.cos(b), y + R * Math.cos(a) * Math.sin(b), z + R * Math.sin(a)]; }); };
        model.now = part;
        model.skin(Array.from({ length: rows + 1 }, (_, i) => ring(i)), room, { crease: 80, flip: true });
        for (const f of model.faces.slice(first)) f.single = f.room = true;
    }
    lineWalls(model);
}
