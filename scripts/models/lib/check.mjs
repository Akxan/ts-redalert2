// Looks at the models of a finished pack the way the renderer does and tells what is wrong with them.
import { Bvh } from './bvh.mjs';
import { inspect } from './inspect.mjs';
import { TAU, axisToWorld } from './math.mjs';
import { KINDS, SURFACES } from './Model.mjs';
import { budgetOf } from './sizes.mjs';

const UNIT = 6.4, STEP = 0.4;
// Triangles of older models: at least, at most, at most in `core`.
const BUDGET = {
    building: [3000, 9000, 3500], vehicle: [3000, 7000, 1500], ship: [3000, 9000, 2800], aircraft: [2500, 7000, 2400], person: [450, 900, 900], animal: [300, 900, 900],
    tree: [250, 800, 250], prop: [20, 400, 400], wall: [20, 600, 400], overlay: [20, 600, 400], projectile: [12, 1500, 500], bridge: [200, 4000, 2500],
};
const VIEWS = 12, PITCH = Math.PI / 6, LOW_PITCH = Math.PI / 15;

function decode(p, index) {
    const data = new DataView(p.bin.buffer, p.bin.byteOffset, p.bin.byteLength), start = index.vertices * 16, wide = index.vertices > 65535;
    return {
        corner: (i) => (wide ? data.getUint32(start + i * 4, true) : data.getUint16(start + i * 2, true)) * 16,
        position: (v) => [0, 2, 4].map((o) => data.getInt16(v + o, true) * STEP),
        normal: (v) => [8, 9, 10].map((o) => data.getInt8(v + o) / 127),
        texel: (v) => [data.getUint16(v + 12, true), data.getUint16(v + 14, true)],
        part: (v) => data.getUint8(v + 6),
        kind: (v) => data.getUint8(v + 7) & 7,
        surface: (v) => data.getUint8(v + 7) >> 3,
    };
}
// Where every part stands: { at, turn }. At rest, but a state of a rig in the first pose of the clip that has its name (deployed → Deployed).
const turnedBy = ([x, y, z, w], [a, b, c]) => { const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; };
const after = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z];
const placed = ({ at, turn }, v) => (turn ? turnedBy(turn, v) : v).map((c, a) => c + at[a]);
function standOf({ parts, rig }, rigs, state) {
    const frame = state === 'normal' ? null : rigs?.[rig]?.clips[state[0].toUpperCase() + state.slice(1)]?.frames[0], out = [];
    parts.forEach(({ parent, pivot }, i) => {
        const own = frame?.slice(3 + i * 4, 7 + i * 4), base = out[parent];
        out.push(base ? { at: placed(base, pivot), turn: own && after(base.turn, own) } : { at: pivot.map((v, a) => v + (frame?.[a] ?? 0)), turn: own });
    });
    return out;
}
// Every triangle of a range with its corners in world units.
function trianglesOf(read, [first, count], origins, lines) {
    return Array.from({ length: count / 3 }, (_, t) => {
        const corners = [0, 1, 2].map((k) => read.corner(first + t * 3 + k)), part = read.part(corners[0]);
        return { part, line: lines?.[first / 3 + t], kind: read.kind(corners[0]), surface: read.surface(corners[0]), normals: corners.map((v) => (origins[part].turn ? turnedBy(origins[part].turn, read.normal(v)) : read.normal(v))), texels: corners.map(read.texel), points: corners.map((v) => placed(origins[part], read.position(v))) };
    });
}
const facing = ([a, b, c]) => {
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const place = (p) => [p[0], p[2], p[1]].map((v) => Math.round((v / UNIT) * 10) / 10).join(', ');

// Open sheets are in the pack twice, once per side. Here they become one triangle that may be seen from both.
function joined(triangles) {
    const known = new Map();
    for (const t of triangles) {
        const key = t.points.map((q) => q.map((v) => v.toFixed(1)).join()).sort().join(' '), twin = known.get(key);
        if (twin && dot(facing(twin.points), facing(t.points)) < 0) twin.both = true;
        else if (!twin) known.set(key, t);
    }
    return [...known.values()];
}
// Calls `use` for every texel whose middle lies in the triangle.
function eachTexel([a, b, c], use) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) return;
    const side = (p, q, x, y) => ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area;
    for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y < Math.max(a[1], b[1], c[1]); y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x < Math.max(a[0], b[0], c[0]); x++) {
        if (side(b, c, x + 0.5, y + 0.5) >= 0 && side(c, a, x + 0.5, y + 0.5) >= 0 && side(a, b, x + 0.5, y + 0.5) >= 0) use(x, y);
    }
}
// Rays from all sides through every unit of the model. The first thing one meets must be the front of a triangle:
// where it is the back, the renderer (which draws fronts only) shows a hole.
function lookThrough(triangles, picture, [x0, y0, z0, x1, y1, z1], passes) {
    const tree = new Bvh(Float64Array.from(triangles.flatMap((t) => t.points.flat()))), middle = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], reach = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + UNIT;
    const isHole = (t, p) => {
        const [a, b, c] = t.points, n = facing(t.points), nn = dot(n, n), from = (q) => q.map((v, i) => v - p[i]);
        const share = (q, r) => { const [u, w] = [from(q), from(r)]; return dot([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], n) / nn; };
        const k = [share(b, c), share(c, a), share(a, b)], [x, y] = [0, 1].map((i) => Math.floor(t.texels.reduce((sum, q, j) => sum + q[i] * k[j], 0)));
        return picture.data[(Math.min(y, picture.height - 1) * picture.width + Math.min(x, picture.width - 1)) * 3] === 0;
    };
    const wrong = new Map();
    let rays = 0;
    for (const pitch of [PITCH, LOW_PITCH]) for (let view = 0; view < VIEWS; view++) {
        const yaw = (TAU * (view + 0.3)) / VIEWS, d = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
        const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [d[1] * right[2] - d[2] * right[1], d[2] * right[0] - d[0] * right[2], d[0] * right[1] - d[1] * right[0]];
        for (let j = -reach; j < reach; j += UNIT) for (let i = -reach; i < reach; i += UNIT) {
            let o = middle.map((m, a) => m + right[a] * i + up[a] * j - d[a] * reach * 1.1), far = reach * 3;
            for (let tries = 0; tries < 24; tries++) {
                const way = tree.cast(...o, ...d, far);
                if (tree.hit < 0) break;
                const t = triangles[tree.hit], p = o.map((v, a) => v + d[a] * way), front = t.both || dot(facing(t.points), d) < 0;
                if (isHole(t, p) || (!front && passes(t))) { o = p.map((v, a) => v + d[a] * 0.01); far -= way; continue; }
                rays++;
                if (!front) { if (!wrong.has(t.part)) wrong.set(t.part, []); wrong.get(t.part).push({ at: p, t }); }
                break;
            }
        }
    }
    return { rays, wrong };
}

// Ranges of a state by level. Older packs have one list per state, and in the first one a shorter piece for `core`.
export function levelsIn(def, state) {
    if (state !== 'normal') return Array.isArray(def.states[state]) ? { detail: def.states[state] } : def.states[state];
    return def.levels ?? { detail: def.range, core: [def.range[0], def.core ?? def.range[1]] };
}
function budgetFaults(name, def, state, { core, detail, fine }) {
    const count = (range) => (range?.[1] ?? 0) / 3, faults = [];
    if (!def.real) {
        const [least, most, small] = BUDGET[def.kind];
        if (count(detail) < least || count(detail) > most) faults.push(`${count(detail)} triangles, expected are ${least} to ${most}`);
        if (state === 'normal' && count(core) > small) faults.push(`${count(core)} triangles without the small things, allowed are ${small}: put more into m.detail()`);
        return faults;
    }
    const [small, least, most, near] = budgetOf(name, def, state);
    if (count(core) > small) faults.push(`core: ${count(core)} triangles, allowed are ${small}: put more into m.detail()`);
    if (count(detail) > most || (state === 'normal' && count(detail) < least)) faults.push(`detail: ${count(detail)} triangles, expected are ${least} to ${most}${count(detail) > most ? ': put more into m.fine()' : ''}`);
    if (count(fine) > near) faults.push(`fine: ${count(fine)} triangles, allowed are ${near}`);
    return faults;
}

// One level of a model in the units and axes of the sources, for inspect().
function meshOf(read, [first, count], origins, lines) {
    const pos = new Float64Array(count * 3), part = new Uint8Array(count / 3);
    for (let t = 0; t < count / 3; t++) for (let k = 0; k < 3; k++) {
        const v = read.corner(first + t * 3 + k), p = read.part(v), [x, y, z] = placed(origins[p], read.position(v));
        part[t] = p;
        pos[t * 9 + k * 3] = x / UNIT;
        pos[t * 9 + k * 3 + 1] = z / UNIT;
        pos[t * 9 + k * 3 + 2] = y / UNIT;
    }
    return { pos, part, line: (t) => lines?.[first / 3 + t] };
}
// The geometry with the faces nobody sees is known at rest only.
function posed(whole, origins, rest) {
    if (!whole || !origins[0].turn) return whole;
    const pos = Float64Array.from(whole.pos);
    for (let i = 0; i < pos.length; i += 3) {
        const part = whole.part[Math.floor(i / 9)], [x, y, z] = placed(origins[part], [pos[i], pos[i + 2], pos[i + 1]].map((v, a) => v * UNIT - rest[part].at[a]));
        pos.set([x / UNIT, z / UNIT, y / UNIT], i);
    }
    return { ...whole, pos };
}
function shapeOf(name, def, state, levels, read, origins, lines, whole) {
    const units = ([x, y, z]) => [x / UNIT, z / UNIT, y / UNIT], at = (part, place) => units(placed(origins[part], place)), meshes = Object.fromEntries(Object.entries(levels).map(([level, range]) => [level, meshOf(read, range, origins, lines)]));
    if (meshes.core && levels.core.join() === levels.detail.join()) meshes.core = meshes.detail;
    return {
        name, kind: def.kind, state, foundation: def.foundation, levels: meshes, whole: whole && { ...whole, line: (t) => whole.lines[t] }, anims: Object.values(def.anims ?? {}),
        parts: def.parts.map((p, i) => ({ name: p.name, parent: p.parent, at: units(origins[i].at), open: p.open && (p.open.way ? { way: units(p.open.way) } : { axis: axisToWorld(p.open.axis), angle: p.open.angle }) })),
        points: Object.fromEntries(Object.entries(def.points ?? {}).map(([id, { part, parts, at: list }]) => [id, list.map((p, i) => ({ part: parts?.[i] ?? part, at: at(parts?.[i] ?? part, p) }))])),
    };
}

// The outline of everything but guns, rotors and what is carried.
function boxWithout(all, parts) {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const t of all) if (!t.part || !/^(barrel|tube|rotor|prop|load)/i.test(parts[t.part].name)) grow(box, t.points);
    return box;
}
const grow = (box, points) => { for (const q of points) for (let a = 0; a < 3; a++) { box[a] = Math.min(box[a], q[a]); box[a + 3] = Math.max(box[a + 3], q[a]); } };
const lineOf = (t) => (t.line ? ` (${t.line})` : '');

function checkState(p, index, name, def, state, read, { lines, wholes } = {}) {
    const origins = standOf(def, index.rigs, state), parts = def.parts, levels = levelsIn(def, state), faults = budgetFaults(name, def, state, levels), hints = [], title = state === 'normal' ? name : `${name} ${state}`;
    const all = trianglesOf(read, levels.fine ?? levels.detail, origins, lines), late = new Set(Object.values(def.anims ?? {}).filter((a) => a.kind === 'frames' || a.kind === 'tread').flatMap((a) => a.parts.slice(1)));
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], used = new Uint8Array(index.atlas[0] * index.atlas[1]), steps = new Float64Array(16);
    let texels = 0;
    const look = (triangles, use) => { for (const t of triangles) eachTexel(t.texels, (x, y) => { const i = y * index.atlas[0] + x; if (!p.picture.data[i * 3]) t.ragged = true; else use?.(i); }); };
    look(all, (i) => { if (!used[i]) { used[i] = 1; texels++; } steps[p.picture.data[i * 3 + 1] >> 4]++; });
    for (const t of all) grow(box, t.points);
    // Slivers may turn over when their corners are rounded, nobody sees them.
    const flipped = joined(all).filter((t) => { const f = facing(t.points); return Math.hypot(...f) > 2 && t.normals.every((n) => dot(n, f) < 0); });
    if (flipped.length) faults.push(`${flipped.length} flipped faces, the first in part ${parts[flipped[0].part].name} at ${place(flipped[0].points[0])}${lineOf(flipped[0])}`);
    // Every level has to be closed by itself: what is seen from afar has no fine things that hide a hole.
    const shown = Object.entries(levels).filter(([level], i, list) => level === 'fine' || (def.real || level === 'detail') && list.findIndex(([, range]) => range.join() === levels[level].join()) === i);
    for (const [level, range] of shown) {
        const seen = range === levels.fine || (!levels.fine && level === 'detail') ? all : trianglesOf(read, range, origins, lines);
        if (seen !== all) look(seen);
        // The far side of ragged leaves may stay invisible, it only makes the outline looser.
        const { rays, wrong } = lookThrough(joined(seen.filter((t) => !late.has(t.part))), p.picture, box, (t) => t.kind === KINDS.none && t.ragged);
        // Torn walls have ragged rims through which a speck of the inside may always show, and so has a room behind clear panes.
        // On small things a handful of rays is nothing but the joint of two shells.
        const isClear = level === 'fine' && seen.some((t) => t.ragged && t.surface === SURFACES.glass), few = Math.max(5, rays / (state !== 'normal' ? 200 : isClear ? 1000 : 2000));
        for (const spots of wrong.values()) if (spots.length > few) {
            const { at, t } = spots[spots.length >> 1];
            faults.push(`open${shown.length > 1 ? ` at the level ${level}` : ''}: ${((spots.length * 100) / rays).toFixed(2)} % of the view shows the inside of part ${parts[t.part].name}, e.g. at ${place(at)}${lineOf(t)}`);
        }
    }
    // The parts of a rig are the same for all its models: who carries nothing leaves the weapon empty.
    // A belt seen as one band from afar has a part of its own that holds nothing but the core.
    const filled = new Set([...all, ...(levels.core ? trianglesOf(read, levels.core, origins, lines) : [])].map((t) => t.part)), needed = new Set([...parts.map((q) => q.parent), ...Object.values(def.points ?? {}).flatMap((q) => q.parts ?? [q.part])]);
    parts.forEach((part, i) => { if (state === 'normal' && !def.rig && !filled.has(i) && !needed.has(i)) faults.push(`part ${part.name} has no geometry`); });
    // The core and what is seen from afar may reach further than what is seen from near.
    const outer = [...box];
    for (const range of new Set(Object.values(levels))) if (range !== (levels.fine ?? levels.detail)) for (const t of trianglesOf(read, range, origins, lines)) grow(outer, t.points);
    if (state === 'normal' && outer.some((v, a) => Math.abs(v - def.bounds[a]) > 1)) faults.push(`bounds are ${def.bounds.join(', ')}, measured are ${outer.map((v) => v.toFixed(1)).join(', ')}`);
    // A turret turns and may reach over the ground of its structure.
    const reaching = new Set(), rim = UNIT * 3, [w, h] = (def.foundation ?? []).map((n) => n * 256);
    parts.forEach((part, i) => { if (part.name === 'turret' || reaching.has(part.parent)) reaching.add(i); });
    const out = w && all.find((t) => !reaching.has(t.part) && t.points.some(([x, , z]) => x < -rim || z < -rim || x > w + rim || z > h + rim));
    if (out) faults.push(`stands out of its ground of ${def.foundation.join(' x ')} cells at ${place(out.points.find(([x, , z]) => x < -rim || z < -rim || x > w + rim || z > h + rim))}${lineOf(out)}`);
    let size;
    if (def.real) {
        const found = inspect(shapeOf(name, def, state, levels, read, origins, lines, posed(wholes?.[name]?.[state], origins, standOf(def, null, 'normal'))));
        size = found.size;
        faults.push(...found.faults);
        hints.push(...found.hints);
    }
    const metres = (b) => [0, 2, 1].map((a) => ((b[a + 3] - b[a]) / UNIT / 8).toFixed(2)).join(' x '), total = steps.subarray(1).reduce((sum, v) => sum + v, 0), body = size ?? `${metres(boxWithout(all, parts))} m`;
    return [
        `${title} (${def.kind}): ${metres(box)} m (length x width x height)${body === `${metres(box)} m` ? '' : `, without guns, rotors${def.real ? ' and aerials' : ''} ${body}`}; ${Object.entries(levels).map(([level, [, n]]) => `${level} ${n / 3}`).join(', ')} triangles, ${parts.length} parts, ${texels} texels`,
        ...(total && !def.real ? [`  order of wear, share of the surface per step 1 to 15 in %: ${Array.from(steps.subarray(1), (v) => ((v * 100) / total).toFixed(1)).join(' ')}`] : []),
        ...faults.map((f) => `  ! ${f}`), ...hints.map((f) => `  ? ${f}`),
    ];
}

// Lines that begin with ! are faults, those with ? are hints: things that may be right.
// built: what buildPack() or buildModels() returned with a trace, if the pack is that new. It knows the line of the source every
// triangle comes from and the faces that nobody sees.
export function check(p, only, built) {
    const index = JSON.parse(p.json), read = decode(p, index);
    return Object.entries(index.models).flatMap(([name, def]) => (only && !only.includes(name) ? [] : ['normal', ...Object.keys(def.states ?? {})].flatMap((state) => checkState(p, index, name, def, state, read, built))));
}
