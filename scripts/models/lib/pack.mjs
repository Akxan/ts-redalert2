// Puts baked models together: one picture, one block of vertices and indices, one JSON (section 5 of the design).
import { UNIT, axisToWorld, toWorld } from './math.mjs';
import { LEVELS, SURFACES } from './Model.mjs';
import { fitting } from './materials.mjs';

const GUTTER = 2, GRID = 4;
export const round3 = (v) => { const r = Math.round(v * 1000) / 1000; return r === 0 ? 0 : r; };
const near = (list) => list.map(round3);

// Pictures that look alike share their texels: same size, hardly any texel more than one tone apart, about the same sky
// above and the same order of wear.
class Shelf {
    constructor() { this.bySize = new Map(); this.list = []; }
    place(p) {
        const key = `${p.W}x${p.H}`, others = this.bySize.get(key) ?? [];
        const same = others.find((q) => alike(q, p));
        if (same) return same;
        const picture = { W: p.W, H: p.H, index: p.index, G: p.G, id: this.list.length };
        others.push(picture);
        this.bySize.set(key, others);
        this.list.push(picture);
        return picture;
    }
}
const familyOf = (i) => (i < 9 ? 0 : i < 16 ? 1 : i < 32 ? 2 : i < 240 ? i >> 3 : i + 1000);
function alike(a, b) {
    const n = a.index.length, few = n * 0.03;
    let far = 0, tones = 0, sky = 0, wear = 0;
    for (let i = 0; i < n; i++) {
        const p = a.index[i], q = b.index[i];
        if (p !== q) {
            if (familyOf(p) !== familyOf(q)) return false;
            const d = Math.abs(p - q) * (p >= 16 && p < 32 ? 0.5 : 1);
            tones += d;
            if (d > 1 && ++far > few) return false;
        }
        sky += Math.abs((a.G[i] & 15) - (b.G[i] & 15));
        wear += Math.abs((a.G[i] >> 4) - (b.G[i] >> 4));
    }
    return tones <= n * 0.3 && sky <= n * 2.2 && wear <= n * (n > 40 ? 1.7 : 2.6);
}
// Skyline packing on a grid of four texels, highest pictures first: so a texel of the second smaller level belongs to one picture alone.
function arrange(list) {
    const boxes = list.map((p) => ({ p, w: Math.ceil((p.W + 2 * GUTTER) / GRID), h: Math.ceil((p.H + 2 * GUTTER) / GRID) })).sort((a, b) => b.h - a.h || b.w - a.w || a.p.id - b.p.id);
    const area = boxes.reduce((sum, b) => sum + b.w * b.h, 0), widest = Math.max(...boxes.map((b) => b.w), 16);
    let width = 16;
    while (width < widest || width * width < area) width *= 2;
    const sky = [{ x: 0, y: 0, w: width }];
    let height = 0;
    for (const b of boxes) {
        let best = null;
        for (let i = 0; i < sky.length; i++) {
            if (sky[i].x + b.w > width) break;
            let y = 0, left = b.w, waste = 0;
            for (let j = i; left > 0; j++) { if (sky[j].y > y) { waste += (sky[j].y - y) * (b.w - left); y = sky[j].y; } else waste += (y - sky[j].y) * Math.min(left, sky[j].w); left -= sky[j].w; }
            if (!best || y < best.y || (y === best.y && waste < best.waste)) best = { i, y, waste };
        }
        const x = sky[best.i].x;
        Object.assign(b.p, { x: x * GRID + GUTTER, y: best.y * GRID + GUTTER, wide: b.w * GRID - GUTTER, high: b.h * GRID - GUTTER });
        height = Math.max(height, best.y + b.h);
        sky.splice(best.i, 0, { x, y: best.y + b.h, w: b.w });
        for (let j = best.i + 1, end = x + b.w; j < sky.length;) {
            if (sky[j].x >= end) break;
            const cut = end - sky[j].x;
            if (sky[j].w <= cut) sky.splice(j, 1);
            else { sky[j].x += cut; sky[j].w -= cut; }
        }
        for (let j = Math.max(1, best.i); j < Math.min(sky.length, best.i + 2); j++) if (sky[j].y === sky[j - 1].y) { sky[j - 1].w += sky[j].w; sky.splice(j--, 1); }
    }
    const W = width * GRID, H = height * GRID;
    if (H > 4096 || W > 4096) throw new Error(`the picture would be ${W} x ${H}, at most 4096 x 4096 is allowed: split the pack or use fewer texels (m.texels, S.slab)`);
    const rgb = new Uint8Array(W * H * 3);
    for (const p of list) for (let y = -GUTTER; y < p.high; y++) for (let x = -GUTTER; x < p.wide; x++) {
        const from = Math.min(p.H - 1, Math.max(0, y)) * p.W + Math.min(p.W - 1, Math.max(0, x)), to = ((p.y + y) * W + p.x + x) * 3;
        rgb[to] = p.index[from];
        rgb[to + 1] = p.G[from];
    }
    return { W, H, rgb };
}

const animOf = (def, at) => {
    // Belts come ready made: world units, axes of the world.
    if (def.kind === 'belt') {
        if (def.moves?.length !== def.parts.length) throw new Error(`a belt of ${def.parts.length} parts needs as many moves, not ${def.moves?.length}`);
        return { kind: 'belt', parts: def.parts.map(at), way: round3(def.way), moves: def.moves.map(([x, y, z, angle]) => [round3(x), round3(y), round3(z), Math.round(angle * 1e5) / 1e5 || 0]) };
    }
    const { part, parts, axis, way, blades, ...rest } = def, out = { kind: rest.kind };
    if (parts) out.parts = parts.map(at);
    if (part !== undefined) out.part = at(part);
    if (axis) out.axis = near(axisToWorld(axis));
    if (Array.isArray(way)) out.way = near(toWorld(way).map((v) => v * UNIT));
    else if (way !== undefined) out.way = round3(way * UNIT);
    if (blades) out.blades = { ...blades, part: at(blades.part), from: near(toWorld(blades.from)), radius: round3(blades.radius * UNIT), width: round3(blades.width * UNIT) };
    for (const [key, value] of Object.entries(rest)) if (key !== 'kind') out[key] = typeof value === 'number' ? round3(key === 'radius' ? value * UNIT : value) : value;
    return out;
};

// Older models paint these courses themselves.
const PAINTED = new Set(['sheet', 'brick', 'tile', 'planks'].map((name) => SURFACES[name]));
const surfaceOn = (model, f, material, kind) => {
    const surface = f.surface ?? fitting(kind, material.surface);
    return !model.real && PAINTED.has(surface) ? SURFACES.none : surface;
};
const openingOf = ({ axis, angle, way }) => (way ? { way: near(toWorld(way).map((v) => v * UNIT)) } : { axis: near(axisToWorld(axis)), angle: round3(angle) });

// models: [{ name, def, shapes: { normal, damaged, ... } }], every shape = { model, pictures, levels } from bake().
// same: [[name, name of the model it looks like], ...]; from: name of the source, for a pack of one model
export function packModels(models, rigs, same = [], from) {
    const shelf = new Shelf(), vertices = new Map(), bytes = [], indices = [], json = { version: 1, ...(from && { from }), atlas: [0, 0], pictureLevels: 3, vertices: 0, indices: 0, models: {} }, lines = [];
    for (const { shapes } of models) for (const { pictures } of Object.values(shapes)) for (const p of pictures) p.at = shelf.place(p);
    const atlas = arrange(shelf.list), view = new DataView(new ArrayBuffer(16)), key = new Uint32Array(view.buffer);
    const vertex = (f, c, k, sign, p, part, pivot) => {
        const n = toWorld(f.nrm[c]).map((v) => Math.max(-127, Math.min(127, Math.round(v * 127 * sign)))), at = toWorld(f.pts[c].map((v, i) => Math.round((v - pivot[i]) * 16)));
        if (at.some((v) => v < -32768 || v > 32767)) throw new Error('a corner lies more than 2048 units from the pivot of its part');
        at.forEach((v, i) => view.setInt16(i * 2, v, true));
        view.setUint8(6, part);
        view.setUint8(7, k);
        n.forEach((v, i) => view.setInt8(8 + i, v));
        view.setUint8(11, Math.round(f.sway[c] * 255));
        view.setUint16(12, p.at.x + p.x[c], true);
        view.setUint16(14, p.at.y + p.y[c], true);
        const id = `${key[0]},${key[1]},${key[2]},${key[3]}`;
        let i = vertices.get(id);
        if (i === undefined) { vertices.set(id, (i = vertices.size)); bytes.push(new Uint8Array(view.buffer.slice(0))); }
        return i;
    };
    // Every level is a range of indices. Two neighbouring ones share what they have in common: first what only the detail level
    // shows, then what both show, then what only the fine level shows. The core is small and has a list of its own.
    const write = ({ model, pictures, levels }) => {
        const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], lists = Array.from({ length: 8 }, () => []), from = Array.from({ length: 8 }, () => []), alike = LEVELS.map((_, level) => levels.filter((l) => l >= level).pop());
        for (const p of pictures) {
            const { f } = p, pivot = model.parts[f.part].place;
            f.tris.forEach(([a, b, c], k) => {
                if (!f.side[k]) return;
                const material = model.materials[f.mats[k]], kind = f.kind ?? material.kind ?? 0;
                // The axes Y and Z change places, which mirrors: the corners go the other way round.
                for (const [list, sign, on] of [[[a, c, b], 1, 1], [[a, b, c], f.thin ? 1 : -1, 2]]) {
                    const at = alike.reduce((bits, level, i) => ((f.seen[level]?.[k] ?? 0) & on ? bits | (1 << i) : bits), 0);
                    if (!at) continue;
                    const v = list.map((q) => vertex(f, q, kind | (surfaceOn(model, f, material, kind) << 3), sign, p, f.part, pivot));
                    if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) { lists[at].push(...v); from[at].push(f.line); }
                }
                for (const q of [a, b, c]) toWorld(f.pts[q]).forEach((v, i) => { box[i] = Math.min(box[i], v * UNIT); box[i + 3] = Math.max(box[i + 3], v * UNIT); });
            });
        }
        const put = (...which) => { const first = indices.length; for (const i of which) { for (const v of lists[i]) indices.push(v); lines.push(...from[i]); } return [first, indices.length - first]; };
        const [core, detail, fine] = [1, 2, 4], both = detail | fine, first = put(detail, detail | core), shared = put(both, both | core), last = put(fine, fine | core), out = {};
        out.detail = [first[0], first[1] + shared[1]];
        out.core = [detail, both, core, core | fine].some((i) => lists[i].length) ? put(core, core | detail, core | fine, core | both) : out.detail;
        if (first[1] || last[1]) out.fine = [shared[0], shared[1] + last[1]];
        return { levels: out, box: out.detail[1] ? near(box) : [0, 0, 0, 0, 0, 0] };
    };
    for (const { name, def, shapes } of models) {
        const { normal, ...states } = shapes, { model, texels } = normal, numbers = new Map(model.parts.map((p, i) => [p.name, i])), at = (part) => numbers.get(part);
        if (model.parts.length > 254) throw new Error(`${name}: ${model.parts.length} parts, at most 254 are allowed`);
        for (const { model: m } of Object.values(shapes)) m.parts.forEach((p, i) => { p.place = p.pivot; p.on = p.parent === null ? -1 : m.parts.findIndex((q) => q.name === p.parent); if (p.on >= i) throw new Error(`${name}: part "${p.name}" comes before its parent`); });
        const body = write(normal), out = { kind: def.kind, ...(def.real && { real: true }), ...(def.budget && { budget: def.budget }), ...(texels && { texels: round3(texels) }), range: body.levels.detail, levels: body.levels };
        for (const [state, shape] of Object.entries(states)) {
            const names = shape.model.parts.map((p) => p.name).join();
            if (names !== model.parts.map((p) => p.name).join()) throw new Error(`${name}: the state "${state}" has other parts (${names}) than the model itself`);
            (out.states ??= {})[state] = write(shape).levels;
        }
        out.bounds = body.box;
        if (def.foundation) out.foundation = def.foundation;
        out.parts = model.parts.map((p) => {
            const from = p.on < 0 ? [0, 0, 0] : model.parts[p.on].place, part = { name: p.name, parent: p.on, pivot: near(toWorld(p.place.map((v, i) => (v - from[i]) * UNIT))) };
            if (p.rise !== undefined) part.rise = round3(p.rise);
            if (p.open) part.open = openingOf(p.open);
            return part;
        });
        const points = Object.entries(model.points), anims = model.anims;
        if (points.length) out.points = Object.fromEntries(points.map(([id, { parts: on, at: list }]) => [id, {
            part: on[0], ...(on.some((part) => part !== on[0]) && { parts: on }), at: list.map((p, i) => near(toWorld(p.map((v, axis) => (v - model.parts[on[i]].place[axis]) * UNIT)))),
        }]));
        if (anims.length) out.anims = Object.fromEntries(anims.map(([id, d]) => [id, animOf(d, at)]));
        if (def.rig) {
            const rig = rigs?.[def.rig];
            if (!rig) throw new Error(`${name}: there is no rig "${def.rig}" in this pack`);
            if (rig.parts.join() !== model.parts.map((p) => p.name).join()) throw new Error(`${name}: its parts (${[...numbers.keys()]}) are not those of the rig "${def.rig}" (${rig.parts})`);
            out.rig = def.rig;
        }
        if (def.clips) out.clips = def.clips;
        json.models[name] = out;
    }
    for (const [name, like] of same) json.models[name] = json.models[like];
    if (rigs && Object.keys(rigs).length) json.rigs = rigs;
    json.atlas = [atlas.W, atlas.H];
    json.vertices = vertices.size;
    json.indices = indices.length;
    const wide = vertices.size > 65535, bin = Buffer.alloc(vertices.size * 16 + indices.length * (wide ? 4 : 2));
    bytes.forEach((b, i) => bin.set(b, i * 16));
    indices.forEach((v, i) => (wide ? bin.writeUInt32LE(v, vertices.size * 16 + i * 4) : bin.writeUInt16LE(v, vertices.size * 16 + i * 2)));
    // lines: where in the sources every triangle comes from, if the models were built with a trace.
    return { json: JSON.stringify(json), bin, picture: { width: atlas.W, height: atlas.H, data: atlas.rgb }, pictures: shelf.list.length, lines: lines.some(Boolean) ? lines : undefined };
}
