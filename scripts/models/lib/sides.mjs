// Finds out by rays which side of every triangle can ever be seen:
//   nobody sees it        -> it is left out
//   only its back is seen -> it is turned round
//   both are seen         -> an open sheet, it is drawn twice
// Parts that move or rise on their own hide only themselves; what stands still together hides each other.
// Every level of a model is looked at by itself: what a detail hides has to be there for those who do not see the detail.
import { Bvh } from './bvh.mjs';
import { TAU, add, clamp, cross, dot, length, norm, rotZ, scale, sub, turnBy } from './math.mjs';
import { LEVELS } from './Model.mjs';

const TOGGLED = new Set(['frames', 'blink', 'tread']);
const RAD = Math.PI / 180;
// Heights of the eye above the horizon. The camera looks down by 30 degrees, but vehicles tilt on slopes, their wrecks roll
// over, ships heel and aircraft bank.
const EYES = { still: [14, 30, 52, 78], tilting: [-24, 0, 14, 30, 52, 78], rolling: [-78, -52, -24, 0, 14, 30, 52, 78], flying: [-52, -24, 0, 14, 30, 52, 78], free: [-78, -52, -24, 0, 24, 52, 78] };
const DIRECTIONS = Object.fromEntries(Object.entries(EYES).map(([name, list]) => [name, list.flatMap((up) => {
    const n = Math.abs(up) > 60 ? 6 : 16;
    return Array.from({ length: n }, (_, i) => { const a = (TAU * (i + 0.25)) / n; return [Math.cos(a) * Math.cos(up * RAD), Math.sin(a) * Math.cos(up * RAD), Math.sin(up * RAD)]; });
})]));
export const eyesOf = (kind) => ({ aircraft: 'flying', projectile: 'free', person: 'free', animal: 'free', vehicle: 'rolling', ship: 'tilting' })[kind] ?? 'still';

export const isDrawn = (f, level) => f.level <= level && level <= f.until;
// The levels at which a model looks different, the nearest first. Each stands for itself and for the nearer ones that look the same.
export function levelsOf(model) {
    const out = [];
    for (let level = LEVELS.length - 1; level >= 0; level--) if (!out.length || model.faces.some((f) => isDrawn(f, level) !== isDrawn(f, out[out.length - 1]))) out.push(level);
    return out;
}
// The nearest of these levels at which a face is drawn.
export const nearestOf = (levels, f) => levels.find((level) => isDrawn(f, level)) ?? -1;

// Triangles of some faces as numbers for the tree, with a way back to the face.
export function soup(faces, use = () => true) {
    const pos = [], from = [];
    for (const f of faces) f.tris.forEach((tri, k) => { if (use(f, k)) { for (const c of tri) pos.push(...f.pts[c]); from.push([f, k]); } });
    return { pos: Float64Array.from(pos), from };
}
// How the parts depend on each other: `moves` on its own, `shown` all the time, `home` = the part it stands still with.
export function partsOf(model) {
    const at = new Map(model.parts.map((p, i) => [p.name, i])), list = model.parts.map((p) => ({ moves: p.moves, shown: true, driven: false }));
    for (const [name, def] of model.anims) for (const part of def.parts ?? [def.part]) {
        const i = at.get(part);
        if (i === undefined) throw new Error(`${model.name}: animation "${name}" uses the part "${part}", which does not exist`);
        if (TOGGLED.has(def.kind)) list[i].shown = false;
        else { list[i].moves = true; list[i].driven = def.kind !== 'wheel'; }
    }
    model.parts.forEach((p, i) => { const on = p.parent === null ? -1 : at.get(p.parent); list[i].home = on < 0 || list[i].moves || p.rise !== undefined ? i : list[on].home; });
    return list;
}
// Orders the corners of every triangle so that they run counter-clockwise around its normals.
export function windUp(model) {
    for (const f of model.faces) f.tris = f.tris.map((tri) => {
        const [a, b, c] = tri, g = cross(sub(f.pts[b], f.pts[a]), sub(f.pts[c], f.pts[a]));
        return dot(g, add(add(f.nrm[a], f.nrm[b]), f.nrm[c])) < 0 ? [a, c, b] : tri;
    });
}
export const normalOf = (f, k) => { const [a, b, c] = f.tris[k]; return norm(cross(sub(f.pts[b], f.pts[a]), sub(f.pts[c], f.pts[a]))); };

// Casts a ray that passes through what `open` calls torn away; bvh.hit tells what it met.
function castThrough(bvh, open, o, d, far) {
    for (let done = 0; ; done += 0.01) {
        done += bvh.cast(o[0] + d[0] * done, o[1] + d[1] * done, o[2] + d[2] * done, ...d, far - done);
        if (bvh.hit < 0 || !open?.(add(o, scale(d, done)))) return;
    }
}
// The points on the triangles miss what only a narrow gap shows. So the model at rest is looked at once more, ray by ray,
// and every side that is met first is drawn. A ray can slip between two triangles that share an edge: what it meets then counts
// only if a ray close beside it meets the same. From near one looks through panes into rooms, there the rays are twice as dense.
const BESIDE = [[0.05, 0.02], [-0.02, 0.05], [-0.05, -0.02], [0.02, -0.05]];
function lookAgain(model, level, parts, solid, directions, open) {
    const late = new Set(model.anims.flatMap(([, def]) => (TOGGLED.has(def.kind) ? (def.parts ?? []).slice(1) : [])));
    for (const { name, parent } of model.parts) if (late.has(parent)) late.add(name);
    const { pos, from } = soup(model.faces.filter((f) => isDrawn(f, level) && !late.has(model.parts[f.part].name)), solid), bvh = new Bvh(pos);
    if (!from.length) return;
    const [x0, y0, z0, x1, y1, z1] = bvh.box, middle = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], reach = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1, step = clamp(reach / 45, 0.3, level === LEVELS.length - 1 ? 0.7 : 1.4), met = new Uint8Array(from.length * 2);
    // Which triangle a ray meets, times two, plus one if it meets the back; -1 if it meets nothing or only grazes it.
    const meet = (o, d) => {
        castThrough(bvh, open, o, d, reach * 3);
        const towards = bvh.hit < 0 ? 0 : dot(normalOf(...from[bvh.hit]), d);
        return Math.abs(towards) > 0.03 ? bvh.hit * 2 + (towards > 0 ? 1 : 0) : -1;
    };
    for (const eye of directions) {
        const d = turnBy(rotZ(0.13), scale(eye, -1)), right = norm(cross(d, [0, 0, 1])), up = cross(right, d), start = add(middle, scale(d, -reach * 1.1)), at = (i, j) => add(start, add(scale(right, i), scale(up, j)));
        for (let j = -reach; j < reach; j += step) for (let i = -reach; i < reach; i += step) {
            const side = meet(at(i, j), d);
            if (side >= 0 && !met[side] && BESIDE.some(([x, y]) => meet(at(i + x, j + y), d) === side)) met[side] = 1;
        }
    }
    from.forEach(([f, k], t) => { f.seen[level][k] |= met[t * 2] | (f.single ? 0 : met[t * 2 + 1] * 2); });
}

// Sets f.side per triangle: 0 = left out, 1 = front, 2 = back, 3 = both, and the same per level in f.seen[level].
// Returns what was put right. open(p) = the damaged state is torn open at this point.
export function findSides(model, kind, open, levels = levelsOf(model)) {
    const parts = partsOf(model), solid = (f, k) => !model.materials[f.mats[k]].cut, trees = new Map(), report = { hidden: 0, turned: 0, doubled: 0 };
    const tree = (level, i) => {
        const { home, shown } = parts[i], key = `${level} ${shown ? home : `${home}+${i}`}`;
        if (!trees.has(key)) trees.set(key, new Bvh(soup(model.faces.filter((f) => isDrawn(f, level) && (f.part === i || (parts[f.part].home === home && parts[f.part].shown))), solid).pos));
        return trees.get(key);
    };
    const free = (bvh, o, d) => {
        if (open) castThrough(bvh, open, o, d, 1e4);
        else bvh.cast(...o, ...d, 1e4, true);
        return bvh.hit < 0;
    };
    let last = 0;
    const seen = (bvh, directions, points, n) => {
        for (const p of points) {
            const o = add(p, scale(n, 0.02));
            for (let i = 0; i < directions.length; i++) {
                const now = (last + i) % directions.length, d = directions[now];
                if (dot(d, n) >= 0.03 && free(bvh, o, d)) { last = now; return true; }
            }
        }
        return false;
    };
    for (const f of model.faces) {
        const still = eyesOf(kind), directions = DIRECTIONS[still === 'still' && parts[f.part].moves ? 'tilting' : still], drawn = levels.filter((level) => isDrawn(f, level));
        f.seen = Object.fromEntries(drawn.map((level) => [level, new Uint8Array(f.tris.length)]));
        f.tris.forEach((tri, k) => {
            const P = tri.map((c) => f.pts[c]), g = cross(sub(P[1], P[0]), sub(P[2], P[0])), area = length(g) / 2;
            if (area < 1e-5) return;
            const n = normalOf(f, k), m = clamp(Math.ceil(Math.sqrt(area) / 3), 2, 6), points = [];
            for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) { const u = (i + 1 / 3) / m, v = (j + 1 / 3) / m; points.push(add(scale(P[0], 1 - u - v), add(scale(P[1], u), scale(P[2], v)))); }
            // The back of a sheet shows at every level or at none; that costs the most rays and is only looked for once.
            const back = !f.single && drawn.length > 0 && seen(tree(drawn[0], f.part), directions, points, scale(n, -1)) ? 2 : 0;
            for (const level of drawn) f.seen[level][k] = (seen(tree(level, f.part), directions, points, n) ? 1 : 0) | back;
        });
    }
    for (const level of levels) lookAgain(model, level, parts, solid, DIRECTIONS[eyesOf(kind)], open);
    for (const f of model.faces) {
        f.side = f.tris.map((_, k) => Object.values(f.seen).reduce((all, list) => all | list[k], 0));
        for (const side of f.side) if (side !== 1) report[['hidden', '', 'turned', 'doubled'][side]]++;
    }
    return report;
}
