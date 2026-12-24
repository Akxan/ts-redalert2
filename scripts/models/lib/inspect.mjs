// Looks at the shapes of a model to the scale of life the way an engineer would: does it hold together, does it stand, do its
// doors open, are its places where they belong? Units (8 = one metre), Z up, everything as in the sources.
import { Bvh } from './bvh.mjs';
import { TAU, add, clamp, cross, dot, length, moveMat, mulMat, norm, pointBy, rotY, rotZ, scale, sub } from './math.mjs';
import { SIZES, slack } from './sizes.mjs';

// Things that are nearer than this touch each other.
const TOUCH = 0.3;
const METRE = 8;
const say = (v) => String(Math.round(v * 100) / 100);
const metres = (v) => `${(v / METRE).toFixed(2)} m`;
const spot = (p) => `${p.map((v) => String(Math.round(v * 10) / 10)).join(', ')}`;

// ---------------------------------------------------------------- triangles
// A mesh holds the triangles of one level: pos (9 numbers each), part and the line of the source each came from.
const corner = (pos, t, k) => [pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], pos[t * 9 + k * 3 + 2]];
const cornersOf = (pos, t) => [corner(pos, t, 0), corner(pos, t, 1), corner(pos, t, 2)];
const facing = ([a, b, c]) => cross(sub(b, a), sub(c, a));
const emptyBox = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
const include = (box, p) => { for (let i = 0; i < 3; i++) { if (p[i] < box[i]) box[i] = p[i]; if (p[i] > box[i + 3]) box[i + 3] = p[i]; } return box; };
const boxOf = (points) => points.reduce(include, emptyBox());
const sizeOf = (b) => [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
const middleOf = (b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
export function pick(mesh, use) {
    const list = [];
    for (let t = 0; t < mesh.part.length; t++) if (use(mesh.part[t], t)) list.push(t);
    const pos = new Float64Array(list.length * 9);
    list.forEach((t, i) => pos.set(mesh.pos.subarray(t * 9, t * 9 + 9), i * 9));
    return { pos, part: Uint8Array.from(list, (t) => mesh.part[t]), line: (i) => mesh.line(list[i]) };
}
// The mesh with some of its parts moved: moves = Map(number of the part -> matrix).
function moved(mesh, moves) {
    const pos = Float64Array.from(mesh.pos);
    for (let t = 0; t < mesh.part.length; t++) {
        const m = moves.get(mesh.part[t]);
        if (m) for (let k = 0; k < 3; k++) pos.set(pointBy(m, corner(mesh.pos, t, k)), t * 9 + k * 3);
    }
    return { ...mesh, pos };
}

// Nearest points of two stretches; writes to `out`: distance and the place in the middle.
function between(p, q, r, s, out) {
    const d1 = sub(q, p), d2 = sub(s, r), w = sub(p, r), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, w);
    let u = 0, v = 0;
    if (a <= 1e-12 && e <= 1e-12) { /* two points */ }
    else if (a <= 1e-12) v = clamp(f / e);
    else {
        const c = dot(d1, w);
        if (e <= 1e-12) u = clamp(-c / a);
        else {
            const b = dot(d1, d2), den = a * e - b * b;
            if (den > 1e-12) u = clamp((b * f - c * e) / den);
            v = (b * u + f) / e;
            if (v < 0) { v = 0; u = clamp(-c / a); }
            else if (v > 1) { v = 1; u = clamp((b - c) / a); }
        }
    }
    const x = add(p, scale(d1, u)), y = add(r, scale(d2, v)), far = length(sub(x, y));
    if (far < out.far) { out.far = far; out.at = scale(add(x, y), 0.5); }
}
// The same for a point above or below a triangle.
function above(p, [a, b, c], out) {
    const n = facing([a, b, c]), nn = dot(n, n);
    if (nn < 1e-12) return;
    const off = dot(sub(p, a), n) / nn, q = sub(p, scale(n, off));
    if (dot(cross(sub(b, a), sub(q, a)), n) < 0 || dot(cross(sub(c, b), sub(q, b)), n) < 0 || dot(cross(sub(a, c), sub(q, c)), n) < 0) return;
    const far = Math.abs(off) * Math.sqrt(nn);
    if (far < out.far) { out.far = far; out.at = scale(add(p, q), 0.5); }
}
// Does the stretch from p to q pass through the triangle?
function pierces(p, q, [a, b, c]) {
    const n = facing([a, b, c]), up = dot(sub(p, a), n), down = dot(sub(q, a), n);
    if (up * down >= 0) return null;
    const x = add(p, scale(sub(q, p), up / (up - down)));
    return dot(cross(sub(b, a), sub(x, a)), n) < 0 || dot(cross(sub(c, b), sub(x, b)), n) < 0 || dot(cross(sub(a, c), sub(x, c)), n) < 0 ? null : x;
}
function crossing(A, B) {
    for (let i = 0; i < 3; i++) {
        const x = pierces(A[i], A[(i + 1) % 3], B) ?? pierces(B[i], B[(i + 1) % 3], A);
        if (x) return x;
    }
    return null;
}
// How far two triangles are apart, and where.
export function gapOf(A, B) {
    const at = crossing(A, B);
    if (at) return { far: 0, at };
    const out = { far: Infinity, at: null };
    for (const p of A) above(p, B, out);
    for (const p of B) above(p, A, out);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) between(A[i], A[(i + 1) % 3], B[j], B[(j + 1) % 3], out);
    return out;
}

// ---------------------------------------------------------------- bodies and what holds them
class Groups {
    constructor(n) { this.up = Uint32Array.from({ length: n }, (_, i) => i); }
    find(i) { const { up } = this; while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }
    join(a, b) { const [p, q] = [this.find(a), this.find(b)]; if (p !== q) this.up[Math.max(p, q)] = Math.min(p, q); }
}
// Triangles that share corners are one body.
function bodiesOf(mesh) {
    const n = mesh.part.length, groups = new Groups(n), first = new Map();
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
        const [x, y, z] = corner(mesh.pos, t, k).map((v) => Math.round(v * 16) + 65536), key = (x * 131072 + y) * 131072 + z, other = first.get(key);
        if (other === undefined) first.set(key, t);
        else groups.join(t, other);
    }
    return groups;
}
// Lists the triangles of every group.
function listOf(groups, n) {
    const out = new Map();
    for (let t = 0; t < n; t++) { const g = groups.find(t); if (!out.has(g)) out.set(g, []); out.get(g).push(t); }
    return out;
}
// Joins what touches.
function holdTogether(mesh, groups, tree) {
    const { pos, part } = mesh;
    for (let t = 0; t < part.length; t++) {
        const A = cornersOf(pos, t);
        tree.near(boxOf(A), TOUCH, (q) => { if (q > t && groups.find(q) !== groups.find(t) && gapOf(A, cornersOf(pos, q)).far <= TOUCH) groups.join(t, q); });
    }
    return groups;
}
// How far a group of triangles is from everything else, looked for up to `most`.
function farFrom(mesh, tree, group, groups, most = 12) {
    let far = most;
    for (const t of group.length > 400 ? group.filter((_, i) => i % Math.ceil(group.length / 400) === 0) : group) {
        const A = cornersOf(mesh.pos, t), own = groups.find(t);
        tree.near(boxOf(A), far, (q) => { if (groups.find(q) !== own) far = Math.min(far, gapOf(A, cornersOf(mesh.pos, q)).far); });
    }
    return far;
}
const boxOfList = (mesh, list) => { const box = emptyBox(); for (const t of list) for (let k = 0; k < 3; k++) include(box, corner(mesh.pos, t, k)); return box; };
// The line of the source most of the triangles come from.
function lineOf(mesh, list) {
    const many = new Map();
    for (const t of list) { const line = mesh.line(t); if (line) many.set(line, (many.get(line) ?? 0) + 1); }
    return [...many].sort((a, b) => b[1] - a[1])[0]?.[0];
}
const from = (line) => (line ? ` (${line})` : '');

function findFloating({ whole: { mesh, tree }, parts, stands }, out) {
    const { part } = mesh, bodies = bodiesOf(mesh), groups = holdTogether(mesh, bodies, tree), islands = [...listOf(groups, part.length).values()].map((list) => ({ list, box: boxOfList(mesh, list) }));
    const grounded = ({ box }) => stands && box[2] <= TOUCH, largest = islands.reduce((a, b) => (b.list.length > a.list.length ? b : a)), holds = islands.some(grounded);
    const loose = islands.filter((island) => !grounded(island) && (holds || island !== largest)), lines = new Map();
    for (const island of loose) {
        const line = lineOf(mesh, island.list), key = line ?? parts[part[island.list[0]]].name;
        if (!lines.has(key)) lines.set(key, { line, all: [] });
        lines.get(key).all.push(island);
    }
    const found = [...lines.values()].sort((a, b) => b.all.length - a.all.length);
    for (const { line, all } of found.slice(0, 16)) {
        const { list, box } = all.reduce((a, b) => (length(sizeOf(b.box)) > length(sizeOf(a.box)) ? b : a)), far = farFrom(mesh, tree, list, groups);
        out.faults.push(`floating: ${all.length > 1 ? `${all.length} pieces, the largest` : 'a piece'} ${sizeOf(box).map(say).join(' x ')} units at ${spot(middleOf(box))} in part ${parts[part[list[0]]].name}${from(line)}, ${far < 12 ? `${say(far)} units from the next thing` : 'far from everything'}`);
    }
    if (found.length > 16) out.faults.push(`floating: ${found.slice(16).reduce((sum, { all }) => sum + all.length, 0)} more pieces from ${found.length - 16} more lines`);
}

// Long things that are held at one end only, or hang. Nobody can tell by numbers whether that is wrong: hints.
const FREE = /barrel|tube|rotor|prop|blade|aerial|gun|rocket|boom|arm|spark|flag/i;
function findLoneEnds({ whole: { mesh, tree }, parts, stands }, out) {
    const { pos, part } = mesh, groups = bodiesOf(mesh), found = [];
    for (const [id, list] of listOf(groups, part.length)) {
        if (list.length > 600 || FREE.test(parts[part[list[0]]].name)) continue;
        const box = boxOfList(mesh, list), size = sizeOf(box);
        if (length(size) < 9) continue;
        // The way from the two corners that are farthest apart is good enough as an axis.
        const points = list.flatMap((t) => cornersOf(pos, t)), farthest = (p) => points.reduce((a, b) => (length(sub(b, p)) > length(sub(a, p)) ? b : a)), a = farthest(points[0]), b = farthest(a), long = length(sub(b, a)), axis = norm(sub(b, a));
        const wide = Math.max(...points.map((p) => { const q = sub(p, a); return length(sub(q, scale(axis, dot(q, axis)))); }));
        if (long < 9 || long < wide * 6) continue;
        let first = Infinity, last = -Infinity;
        for (const t of list) {
            const A = cornersOf(pos, t);
            tree.near(boxOf(A), TOUCH, (q) => { if (groups.find(q) === id) return; const { far, at } = gapOf(A, cornersOf(pos, q)); if (far <= TOUCH) { const s = dot(sub(at, a), axis); first = Math.min(first, s); last = Math.max(last, s); } });
        }
        if (stands) for (const p of [a, b]) if (p[2] <= TOUCH) { const s = dot(sub(p, a), axis); first = Math.min(first, s); last = Math.max(last, s); }
        if (first > last) continue;
        const [free, end] = first > long - last ? [first, a] : [long - last, b], line = lineOf(mesh, list), upright = Math.abs(axis[2]) > 0.8, low = end[2] === Math.min(a[2], b[2]);
        const wrong = upright ? (low ? free > 6 && 'hangs, its lower end is free for' : free > 48 && 'stands without guys above, free for') : free > Math.max(10, long * 0.6) && 'is held at one end only, free for';
        if (wrong) found.push({ line, text: `${wrong} ${metres(free)}: ${metres(long)} long, its end at ${spot(end)} in part ${parts[part[list[0]]].name}` });
    }
    const lines = new Map(found.map((f) => [f.line ?? f.text, f]));
    for (const { line, text } of [...lines.values()].slice(0, 8)) out.hints.push(`${text}${from(line)}`);
}

// ---------------------------------------------------------------- how large, how low
function measure({ mesh, tree, name, kind, state, parts, stands, foundation }, out) {
    const { pos, part } = mesh, all = boxOfList(mesh, Array.from(part, (_, t) => t));
    if (stands && Math.min(all[2]) > 0.15) out.faults.push(`its lowest point is ${say(all[2])} units above the ground`);
    const deep = foundation || ['building', 'bridge', 'wall', 'tree'].includes(kind) ? -3 : -0.15;
    if (kind !== 'ship' && kind !== 'aircraft' && kind !== 'projectile' && state !== 'wreck') {
        const buried = [];
        for (let t = 0; t < part.length; t++) if (cornersOf(pos, t).some((p) => p[2] < deep)) buried.push(t);
        if (buried.length) { const box = boxOfList(mesh, buried); out.faults.push(`${buried.length} triangles lie below the ground, down to ${say(box[2])} units, e.g. at ${spot(middleOf(box))} in part ${parts[part[buried[0]]].name}${from(lineOf(mesh, buried))}`); }
    }
    const thin = new Set();
    for (const list of listOf(bodiesOf(mesh), part.length).values()) { const [x, y, z] = sizeOf(boxOfList(mesh, list)); if (z > 6 && x < 1.6 && y < 1.6) list.forEach((t) => thin.add(t)); }
    const hull = boxOfList(mesh, Array.from(part, (_, t) => t).filter((t) => !thin.has(t) && !/^(barrel|tube|rotor|prop|crane|boom|arm|load|gear|flame|spark)/i.test(parts[part[t]].name)));
    const gun = Math.max(0, all[3] - hull[3]);
    out.size = `${sizeOf(hull).map((v) => (v / METRE).toFixed(2)).join(' x ')} m${gun > 1 ? `, gun +${(gun / METRE).toFixed(2)}` : ''}`;
    const wanted = SIZES[name];
    if (!wanted || state !== 'normal') return;
    sizeOf(hull).forEach((v, axis) => {
        const life = wanted.size[axis] * METRE;
        if (life && Math.abs(v - life) > life * slack(kind, axis)) out.faults.push(`${['length', 'width', 'height'][axis]} ${metres(v)}, in life ${metres(life)}`);
    });
    if (wanted.gun && Math.abs(gun - wanted.gun * METRE) > 4) out.faults.push(`the gun reaches ${metres(gun)} beyond the hull, in life ${metres(wanted.gun * METRE)}`);
}

// ---------------------------------------------------------------- doors, hatches, gates
const LEAF = /^(door|hatch|gate|lid|trunk|ramp)\w*$/i;
const openMatrix = ({ at, open }) => {
    if (open.way) return moveMat(...open.way);
    const [x, y, z] = norm(open.axis), c = Math.cos(open.angle), s = Math.sin(open.angle), k = 1 - c;
    return mulMat(mulMat(moveMat(...at), [c + x * x * k, x * y * k - z * s, x * z * k + y * s, 0, y * x * k + z * s, c + y * y * k, y * z * k - x * s, 0, z * x * k - y * s, z * y * k + x * s, c + z * z * k, 0]), moveMat(...scale(at, -1)));
};
function checkLeaves({ mesh, kind, parts, anims, state }, out) {
    if (state !== 'normal') return;
    const slides = new Set(anims.filter((a) => a.kind === 'slide' || a.kind === 'swing').map((a) => a.part));
    parts.forEach((part, i) => {
        if (!LEAF.test(part.name)) return;
        if (!part.open) { if (!slides.has(i)) out[/\d|[LR]$/.test(part.name) ? 'faults' : 'hints'].push(`part ${part.name} does not say how it opens: m.part('${part.name}', { pivot, open: { axis, angle } })`); return; }
        const own = pick(mesh, (p) => p === i);
        if (!own.part.length) return;
        const points = Array.from(own.part, (_, t) => cornersOf(own.pos, t)).flat(), box = boxOf(points);
        if (part.open.axis) {
            // All of the leaf lies on one side of the hinge.
            const axis = norm(part.open.axis), flat = points.map((p) => { const q = sub(p, part.at); return sub(q, scale(axis, dot(q, axis))); }), way = norm(flat.reduce((a, b) => (length(b) > length(a) + 0.01 ? b : a))), along = flat.map((p) => dot(p, way)), ahead = Math.max(...along), behind = -Math.min(...along), off = Math.min(...flat.map(length));
            if (behind > ahead * 0.15 + 0.4) out.faults.push(`the pivot of part ${part.name} is not at its edge: ${say(behind)} units of it lie behind the hinge, ${say(ahead)} before it`);
            else if (off > 1.2) out.faults.push(`the hinge of part ${part.name} is ${say(off)} units away from it`);
        }
        if (kind === 'building' && /^door\d+b?$/.test(part.name)) {
            const [x, y, z] = sizeOf(box), wide = Math.max(x, y);
            if (z < 15 || z > 19.5 || wide < 5.6 || wide > 9.4) out.faults.push(`the leaf ${part.name} is ${metres(z)} high and ${metres(wide)} wide, a door is 2.10 m x 0.95 m`);
            if (box[2] - part.at[2] < -0.5 || part.at[2] - box[2] > 1.2) out.hints.push(`the pivot of ${part.name} is not at the lower end of its hinge`);
        }
        // Opened it must not stand in a wall or in the hull, apart from what is next to the hinge.
        const swung = moved(own, new Map([[i, openMatrix(part)]])), rest = pick(mesh, (p) => p !== i && !/^(garrison|pane)/i.test(parts[p].name)), tree = new Bvh(rest.pos), met = [];
        for (let t = 0; t < swung.part.length; t++) {
            const A = cornersOf(swung.pos, t);
            tree.near(boxOf(A), 0, (q) => { const x = crossing(A, cornersOf(rest.pos, q)); if (x && (part.open.way || length(sub(sub(x, part.at), scale(norm(part.open.axis), dot(sub(x, part.at), norm(part.open.axis))))) > 1.6)) met.push([x, q]); });
        }
        if (met.length > 2) out.hints.push(`part ${part.name}, opened, runs into part ${parts[rest.part[met[0][1]]].name} at ${spot(met[0][0])}${from(rest.line(met[0][1]))}`);
    });
}

// ---------------------------------------------------------------- turret and gun
const under = (parts, name) => { const set = new Set(); parts.forEach((p, i) => { if (name.test(p.name) || set.has(p.parent)) set.add(i); }); return set; };
function checkSweep(all, out) {
    if (all.state !== 'normal' || all.kind === 'aircraft') return;
    // Turrets that take turns are never there together
    const turns = all.anims.filter((a) => a.kind === 'frames').map((a) => a.parts.map((p) => all.parts[p].name)).find((names) => names.includes('turret')) ?? ['turret'];
    for (const name of turns) sweep(all, name, name.replace('turret', 'barrel'), new RegExp(`^(${turns.filter((other) => other !== name).join('|') || '-'})$`), out);
}
function sweep({ coarse, parts }, name, gun, absent, out) {
    const ring = parts.findIndex((p) => p.name === name), trunnion = parts.findIndex((p) => p.name === gun), away = under(parts, absent);
    if (ring < 0) return;
    const turret = under(parts, new RegExp(`^${name}$`)), guns = under(parts, /^barrel\d*$/), fixed = pick(coarse, (p) => !turret.has(p) && !away.has(p) && !/^(hatch|garrison|door|aerial)/i.test(parts[p].name)), turning = pick(coarse, (p) => turret.has(p) && !/^hatch/i.test(parts[p].name)), tree = new Bvh(fixed.pos);
    if (!fixed.part.length || !turning.part.length) return;
    const [cx, cy] = parts[ring].at, spin = (a) => mulMat(mulMat(moveMat(cx, cy, 0), rotZ(a)), moveMat(-cx, -cy, 0)), met = new Map();
    const meet = (matrix, use) => {
        for (let t = 0; t < turning.part.length; t++) {
            const m = matrix(turning.part[t]), A = cornersOf(turning.pos, t).map((p) => pointBy(m, p));
            tree.near(boxOf(A), 0, (q) => { const x = crossing(A, cornersOf(fixed.pos, q)); if (x) use(x, t, q); });
        }
    };
    // The ring of the turret stands in the hull: what already touches at rest is meant to.
    let radius = 0;
    meet(() => moveMat(0, 0, 0), (x) => { radius = Math.max(radius, Math.hypot(x[0] - cx, x[1] - cy)); });
    for (let step = 0; step < 24; step++) {
        const a = (TAU * step) / 24, turn = spin(a), lift = trunnion < 0 ? null : (e) => mulMat(turn, mulMat(mulMat(moveMat(...parts[trunnion].at), rotY((-e * Math.PI) / 180)), moveMat(...scale(parts[trunnion].at, -1))));
        for (const [e, what] of trunnion < 0 ? [[0, 'turret']] : [[0, 'turret'], [step > 6 && step < 18 ? -4 : -5, 'gun']]) {
            const raised = lift?.(e);
            meet((p) => (raised && guns.has(p) ? raised : turn), (x, t, q) => {
                const isGun = guns.has(turning.part[t]);
                if (isGun !== (what === 'gun') || Math.hypot(x[0] - cx, x[1] - cy) < radius + 0.6) return;
                const key = `${what} ${fixed.line(q) ?? parts[fixed.part[q]].name}`;
                if (!met.has(key)) met.set(key, { what, e, angles: new Set(), x, line: fixed.line(q), part: parts[fixed.part[q]].name });
                met.get(key).angles.add(step * 15);
            });
        }
    }
    for (const { what, e, angles, x, line, part } of [...met.values()].slice(0, 6)) out.faults.push(`turning, the ${what} of ${name}${what === 'gun' && e ? ` (${e} degrees)` : ''} runs into part ${part} at ${spot(x)}${from(line)}, at ${[...angles].slice(0, 6).join(', ')}${angles.size > 6 ? ' ...' : ''} degrees`);
}

// ---------------------------------------------------------------- places
const SIDES = { E: [1, 0, 0], W: [-1, 0, 0], S: [0, 1, 0], N: [0, -1, 0] };
// Places on a thing, and those a little above it. All others may lie in the open.
const ON = { lamp: 2, window: 2, exhaust: 2, tow: 2, beacon: 2, flag: 2, spout: 2, eave: 2, chimney: 4, vent: 4, steam: 4 };
function checkPlaces({ mesh, tree, kind, state, parts, points }, out) {
    if (state !== 'normal') return;
    const partNo = (name) => parts.findIndex((p) => p.name === name), boxOfPart = (i) => boxOf(Array.from(mesh.part, (p, t) => (p === i ? cornersOf(mesh.pos, t) : [])).flat());
    const inside = (p, b, grow) => p.every((v, i) => v > b[i] - grow && v < b[i + 3] + grow), number = (name) => points[name]?.length ?? 0;
    const nearest = (p, most) => { let far = most; tree.near([...p, ...p], most, (q) => { far = Math.min(far, gapOf([p, p, p], cornersOf(mesh.pos, q)).far); }); return far; };
    for (const [name, list] of Object.entries(points)) list.forEach(({ at }, i) => {
        const far = ON[name] ? nearest(at, 9) : 0;
        if (far > ON[name]) out.faults.push(`point ${name} ${i} at ${spot(at)} is ${far < 9 ? `${say(far)} units` : 'far'} from anything`);
    });
    // The bore: the ring of corners at the very end of the gun.
    if (kind !== 'person' && kind !== 'animal') (points.muzzle ?? []).forEach(({ at, part }, i) => {
        // Of two barrels side by side each has the corners that lie nearer to its own muzzle.
        const off0 = (p, { at: [, b, c] }) => Math.hypot(p[1] - b, p[2] - c), twins = points.muzzle.filter((q) => q.part === part), corners = Array.from(mesh.part, (p, t) => (p === part || parts[p].parent === part ? cornersOf(mesh.pos, t) : [])).flat().filter((p) => Math.abs(p[0] - at[0]) < 6 && off0(p, { at }) < 2.4 && twins.every((q) => off0(p, { at }) <= off0(p, q)));
        if (!corners.length) { out.faults.push(`point muzzle ${i} at ${spot(at)} is not at the end of a gun in part ${parts[part].name}`); return; }
        const end = Math.max(...corners.map((p) => p[0])), ring = [...new Map(corners.filter((p) => p[0] > end - 0.15).map((p) => [spot(p), p])).values()], box = boxOf(ring), [, y, z] = middleOf(box), off = Math.hypot(y - at[1], z - at[2]);
        if (off > 0.4) out.faults.push(`point muzzle ${i} is ${say(off)} units off the axis of the bore, which ends at ${spot([end, y, z])}`);
        if (Math.abs(at[0] - end) > 1.5) out.faults.push(`point muzzle ${i} is ${say(Math.abs(at[0] - end))} units ${at[0] > end ? 'before' : 'behind'} the end of the bore at ${spot([end, y, z])}`);
    });
    // Hatches: one place per lid, in the same order, over an opening one can climb into.
    const lids = parts.flatMap((p, i) => (/^hatch\d+$/.test(p.name) ? [[Number(p.name.slice(5)), i]] : [])).sort((a, b) => a[0] - b[0]);
    if (lids.length && number('hatch') !== lids.length) out.faults.push(`${lids.length} hatches, but ${number('hatch')} places in the point hatch`);
    if (lids.length === number('hatch') && lids.length) {
        const open = pick(mesh, (p) => !/^hatch\d+$/.test(parts[p].name)), hollow = new Bvh(open.pos);
        lids.forEach(([n, i], k) => {
            const { at } = points.hatch[k], box = boxOfPart(i);
            if (!(at[0] > box[0] - 1 && at[0] < box[3] + 1 && at[1] > box[1] - 1 && at[1] < box[4] + 1 && Math.abs(at[2] - box[2]) < 3)) out.faults.push(`point hatch ${k} at ${spot(at)} is not below the lid hatch${n} at ${spot(middleOf(box))}`);
            else if (hollow.cast(at[0], at[1], at[2] + 0.6, 0, 0, -1, 40) < 5) out.faults.push(`there is no opening below the lid hatch${n}: only ${metres(hollow.cast(at[0], at[1], at[2] + 0.6, 0, 0, -1, 40))} deep`);
        });
    }
    if (kind === 'building') checkHouse({ mesh, parts, points, partNo, boxOfPart, inside, number }, out);
}
function checkHouse({ mesh, parts, points, partNo, boxOfPart, inside, number }, out) {
    // Ports: in a window, with the pane that breaks, and a free view.
    const clear = pick(mesh, (p) => !/^(pane|garrison|door)/i.test(parts[p].name)), room = new Bvh(clear.pos);
    let ports = 0;
    for (const [side, way] of Object.entries(SIDES)) (points[`port${side}`] ?? []).forEach(({ at }, i) => {
        ports++;
        const pane = partNo(`pane${side}${i}`), what = `port${side} ${i} at ${spot(at)}`;
        if (pane < 0) out.faults.push(`${what} has no pane: part pane${side}${i}`);
        else if (!inside(at, boxOfPart(pane), 1.6)) out.faults.push(`${what} does not lie in its window, pane${side}${i} is at ${spot(middleOf(boxOfPart(pane)))}`);
        const free = room.cast(...add(at, scale(way, 0.4)), ...way, 60);
        if (free < 24) out.faults.push(`${what} looks at something after ${metres(free)}: at ${spot(add(at, scale(way, free)))}${from(clear.line(room.hit))}`);
    });
    const panes = parts.filter((p) => /^pane[EWSN]\d+$/.test(p.name)).length;
    if (panes !== ports) out.faults.push(`${panes} panes for ${ports} ports`);
    if (ports && (ports < 4 || ports > 10)) out.faults.push(`${ports} ports, expected are 4 to 10`);
    if (ports && partNo('garrison') < 0) out.faults.push('ports, but no part garrison (sandbags and boards that show when somebody is inside)');
    // Doors: a way that leads in from the ground, over the threshold, into a room.
    const doors = parts.filter((p) => /^door\d+$/.test(p.name)).map((p) => Number(p.name.slice(4))).sort((a, b) => a - b);
    if (doors.some((n, i) => n !== i)) out.faults.push(`doors are numbered ${doors.join(', ')}, expected are 0 to ${doors.length - 1}`);
    if (doors.length !== number('door')) out.faults.push(`${doors.length} doors, but ${number('door')} places in the point door`);
    for (const n of doors) {
        const way = points[`way${n}`]?.map((p) => p.at);
        if (way?.length !== 4) { out.faults.push(`point way${n} needs four places: outside on the ground, before the leaf, on the threshold, 1.6 m inside`); continue; }
        const [outside, , sill, end] = way, leaf = boxOfPart(partNo(`door${n}`)), other = partNo(`door${n}b`);
        if (other >= 0) boxOfPart(other).forEach((v, i) => { leaf[i] = i < 3 ? Math.min(leaf[i], v) : Math.max(leaf[i], v); });
        if (Math.abs(outside[2]) > 0.8) out.faults.push(`way${n} begins ${say(outside[2])} units above the ground`);
        if (!inside(sill, leaf, 2)) out.faults.push(`the third place of way${n} at ${spot(sill)} is not on the threshold of door${n} at ${spot([...middleOf(leaf).slice(0, 2), leaf[2]])}`);
        if (points.door?.[n] && length(sub(points.door[n].at, sill)) > 2) out.faults.push(`point door ${n} at ${spot(points.door[n].at)} is not the threshold of way${n} at ${spot(sill)}`);
        const deep = Math.hypot(end[0] - sill[0], end[1] - sill[1]);
        if (deep < 10) out.faults.push(`way${n} ends only ${metres(deep)} behind the threshold, 1.6 m are needed`);
        const floor = room.cast(end[0], end[1], end[2] + 2, 0, 0, -1, 30) - 2, high = room.cast(end[0], end[1], end[2] + 2, 0, 0, 1, 80) + 2;
        if (floor > 1) out.faults.push(`way${n}: there is no floor below its end at ${spot(end)}`);
        if (high < 17) out.faults.push(`way${n}: the room behind door${n} is only ${metres(high)} high`);
        // A person walks upright: nothing in the way at the height of the hips and the head.
        for (let i = 0; i < 3; i++) for (const lift of [7, 13.6]) {
            const a = add(way[i], [0, 0, lift]), b = add(way[i + 1], [0, 0, lift]), far = length(sub(b, a));
            if (far < 0.1) continue;
            const met = room.cast(...a, ...norm(sub(b, a)), far);
            if (met < far - 0.1) { out.faults.push(`way${n} is blocked at ${spot(add(a, scale(norm(sub(b, a)), met)))}${from(clear.line(room.hit))}`); i = 3; break; }
        }
    }
}

// ---------------------------------------------------------------- shadows and flicker
// Fills the outline of a mesh as seen along `eye` into a grid.
function outlineOf(mesh, right, up, grid) {
    const { u0, v0, w, h, cell } = grid, mask = new Uint8Array(w * h);
    for (let t = 0; t < mesh.part.length; t++) {
        const [a, b, c] = cornersOf(mesh.pos, t).map((p) => [(dot(p, right) - u0) / cell, (dot(p, up) - v0) / cell]), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.abs(area) < 1e-9) continue;
        const side = (p, q, x, y) => ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
        for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y < Math.min(h, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x < Math.min(w, Math.max(a[0], b[0], c[0])); x++) {
            if (!mask[y * w + x] && side(b, c, x + 0.5, y + 0.5) >= 0 && side(c, a, x + 0.5, y + 0.5) >= 0 && side(a, b, x + 0.5, y + 0.5) >= 0) mask[y * w + x] = 1;
        }
    }
    return mask;
}
function grown(mask, { w, h }, r) {
    const across = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) if (mask[y * w + k]) { across[y * w + x] = 1; break; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (across[k * w + x]) { out[y * w + x] = 1; break; }
    return out;
}
// The shadow is thrown by the core: its outline must be that of the whole model, but for thin things.
function checkOutline({ levels, state }, out) {
    const { core, detail } = levels;
    if (state !== 'normal' || !core || core === detail) return;
    const box = boxOfList(detail, Array.from(detail.part, (_, t) => t)), reach = length(sizeOf(box)) / 2 + 2, cell = clamp(reach / 90, 0.35, 1), slackAt = Math.ceil(1.2 / cell);
    let worst = null;
    for (const [yaw, pitch] of [[0.7, 0.75], [2.3, 0.75], [4.1, 0.5]]) {
        const eye = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], right = norm(cross([0, 0, 1], eye)), up = cross(eye, right), m = middleOf(box), grid = { u0: dot(m, right) - reach, v0: dot(m, up) - reach, w: Math.ceil((2 * reach) / cell), h: Math.ceil((2 * reach) / cell), cell };
        const whole = outlineOf(detail, right, up, grid), plain = outlineOf(core, right, up, grid), near = grown(plain, grid, slackAt), wide = grown(whole, grid, slackAt), area = whole.reduce((a, b) => a + b, 0);
        for (const [what, a, b] of [['misses', whole, near], ['adds', plain, wide]]) {
            let n = 0, x = 0, y = 0;
            for (let i = 0; i < a.length; i++) if (a[i] && !b[i]) { n++; x += i % grid.w; y += Math.floor(i / grid.w); }
            const share = n / Math.max(1, area);
            if (share > 0.03 && (!worst || share > worst.share)) worst = { share, what, at: add(add(scale(right, grid.u0 + (x / n + 0.5) * cell), scale(up, grid.v0 + (y / n + 0.5) * cell)), scale(eye, dot(m, eye))) };
        }
    }
    if (worst) out.faults.push(`the outline of the core ${worst.what} ${Math.round(worst.share * 100)} % of the whole model, around ${spot(worst.at)}: it throws the shadow`);
}
// Two surfaces in one plane that look the same way fight for every pixel.
function findFlicker({ mesh, parts, state }, out) {
    // Through the holes of a damaged model one sees much that is covered otherwise.
    if (state !== 'normal') return;
    const planes = new Map(), found = new Map();
    for (let t = 0; t < mesh.part.length; t++) {
        const A = cornersOf(mesh.pos, t), n = facing(A), l = length(n);
        if (l < 0.2) continue;
        const m = scale(n, 1 / l), off = dot(m, A[0]), key = `${m.map((v) => Math.round(v * 200)).join()} ${Math.round(off * 32)}`;
        if (!planes.has(key)) planes.set(key, []);
        planes.get(key).push({ t, A, m });
    }
    for (const list of planes.values()) {
        if (list.length < 2) continue;
        const { m } = list[0], a = norm(Math.abs(m[2]) < 0.9 ? cross([0, 0, 1], m) : cross([1, 0, 0], m)), b = cross(m, a);
        for (const q of list) { q.P = q.A.map((p) => [dot(p, a), dot(p, b)]); q.x0 = Math.min(...q.P.map((p) => p[0])); q.x1 = Math.max(...q.P.map((p) => p[0])); q.y0 = Math.min(...q.P.map((p) => p[1])); q.y1 = Math.max(...q.P.map((p) => p[1])); }
        list.sort((p, q) => p.x0 - q.x0);
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].x0 < list[i].x1 - 0.05; j++) {
            const p = list[i], q = list[j];
            if (q.y0 > p.y1 - 0.05 || q.y1 < p.y0 + 0.05) continue;
            const area = overlap(p.P, q.P);
            if (area < 0.3) continue;
            const names = [mesh.line(p.t) ?? parts[mesh.part[p.t]].name, mesh.line(q.t) ?? parts[mesh.part[q.t]].name].sort(), key = names.join(' and '), one = found.get(key) ?? { area: 0, at: middleOf(boxOf(q.A)) };
            one.area += area;
            found.set(key, one);
        }
    }
    const all = [...found].sort((p, q) => q[1].area - p[1].area);
    for (const [names, { area, at }] of all.slice(0, 8)) out.faults.push(`two surfaces lie in one plane and will flicker: ${names}, ${say(area)} square units, e.g. at ${spot(at)}`);
    if (all.length > 8) out.faults.push(`${all.length - 8} more pairs of lines draw surfaces in one plane`);
}
// Area two triangles have in common.
function overlap(P, Q) {
    const turn = (T) => ((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) < 0 ? [T[0], T[2], T[1]] : T);
    let poly = turn(P);
    const clip = turn(Q);
    for (let i = 0; i < 3 && poly.length; i++) {
        const [a, b] = [clip[i], clip[(i + 1) % 3]], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        poly = poly.flatMap((p, k) => { const q = poly[(k + 1) % poly.length], s = side(p), r = side(q), x = s * r < 0 ? [[p[0] + ((q[0] - p[0]) * s) / (s - r), p[1] + ((q[1] - p[1]) * s) / (s - r)]] : []; return s >= 0 ? [p, ...x] : x; });
    }
    return poly.length < 3 ? 0 : Math.abs(poly.reduce((sum, p, i) => { const q = poly[(i + 1) % poly.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
}

// shape: { name, kind, state, foundation, parts: [{ name, parent, at, open }], points: { name: [{ at, part }] }, anims, levels: { core, detail, fine }, whole }
// whole: the nearest level with the faces that nobody sees and the pack leaves out, if they are known.
// Returns { faults, hints, size }.
export function inspect(shape) {
    const { kind, parts, anims, levels } = shape, out = { faults: [], hints: [], size: '' };
    // Of parts that show one after the other only the first is there.
    const late = new Set(anims.filter((a) => a.kind === 'frames' || a.kind === 'tread').flatMap((a) => a.parts.slice(1)));
    parts.forEach((p, i) => { if (late.has(p.parent)) late.add(i); });
    const shown = Object.fromEntries(Object.entries(levels).map(([level, mesh]) => [level, pick(mesh, (p) => !late.has(p))])), mesh = shown.fine ?? shown.detail;
    const tree = new Bvh(mesh.pos), full = shape.whole && pick(shape.whole, (p) => !late.has(p));
    const all = { ...shape, levels: shown, mesh, coarse: shown.detail, tree, whole: full ? { mesh: full, tree: new Bvh(full.pos) } : { mesh, tree }, stands: !['projectile', 'ship'].includes(kind) };
    findFloating(all, out);
    findLoneEnds(all, out);
    measure(all, out);
    checkLeaves(all, out);
    checkSweep(all, out);
    checkPlaces(all, out);
    checkOutline(all, out);
    findFlicker(all, out);
    return out;
}
