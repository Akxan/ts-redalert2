// Turns models of the finished packs and shapes drawn in a scene into triangles. Metres, y up, z towards the viewer.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPack } from '../../models/lib/container.mjs';
import { readList } from '../../models/lib/list.mjs';
import { ramps } from '../../models/lib/palette.mjs';
import { DEGREE } from './math.mjs';

const PACKS = resolve(dirname(fileURLToPath(import.meta.url)), '../../../public/res/models');
const METER = 51.2, STEP = 0.4 / METER;

/** Ramp and tone (0 dark to 7 light) per index of the master palette. Ramp 0 = hole, 254 = lamp, 255 = glow. */
export const RAMP_OF = new Uint8Array(256), TONE_OF = new Float32Array(256);
export const RAMP_NAMES = [''];
export const RAMP_ID = {};
for (const [name, r] of Object.entries(ramps)) {
    RAMP_ID[name] = RAMP_NAMES.push(name) - 1;
    for (let i = 0; i < r.count; i++) {
        RAMP_OF[r.first + i * r.step] = RAMP_ID[name];
        TONE_OF[r.first + i * r.step] = (i / (r.count - 1)) * 7;
    }
}
export const LAMP_RAMP = 254, GLOW_RAMP = 255;
RAMP_OF.fill(LAMP_RAMP, 240, 248);
RAMP_OF.fill(GLOW_RAMP, 248, 256);
TONE_OF.fill(7, 240, 256);

const packs = new Map();
function pack(name) {
    let p = packs.get(name);
    if (!p) {
        const { json, bin, picture } = readPack(PACKS, name), def = JSON.parse(json);
        const at = def.vertices * 16, raw = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
        const texels = new Uint8Array(picture.width * picture.height);
        for (let i = 0; i < texels.length; i++) {
            texels[i] = picture.data[i * 3];
        }
        p = { def, view: new DataView(raw), indices: def.vertices > 65535 ? new Uint32Array(raw, at, def.indices) : new Uint16Array(raw, at, def.indices), picture: { width: picture.width, height: picture.height, texels } };
        packs.set(name, p);
    }
    return p;
}
let list;
/** The pack that holds a model. @param from Source it comes from, only where two sources draw the same name */
function packOf(model, from) {
    list ??= readList(PACKS);
    const found = list.find((p) => (p.from ?? p.name) === from && p.models[model]) ?? list.find((p) => p.models[model]);
    if (!found) {
        throw new Error(`no pack holds ${model}`);
    }
    return found.name;
}

const mul = (a, b) => {
    const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
            for (let k = 0; k < 4; k++) {
                o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
            }
        }
    }
    return o;
};
const place = ([x, y, z, w], t) => [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, ...t, 1];
const turn = (axis, a) => [axis[0] * Math.sin(a / 2), axis[1] * Math.sin(a / 2), axis[2] * Math.sin(a / 2), Math.cos(a / 2)];

/**
 * A model of the game in one pose. `turn` = degrees per named part around the upright axis, `lift` = degrees around the
 * axis across (barrels go up), `slide` = metres per part along its own x axis, `stretch` = factors per part along its axes, `without`/`only` = names of parts.
 */
export function gameModel(name, { pack: from, state, core, clip, pose = 0, turn: turns = {}, lift = {}, slide = {}, stretch = {}, bend = {}, without, only, move } = {}) {
    const p = pack(packOf(name, from)), model = p.def.models[name], levels = (state ? model.states[state] : model.levels) ?? model.range;
    // Pictures are painted from near: with the finest things, if not told otherwise.
    const range = Array.isArray(levels) ? levels : core ? levels.core : levels.fine ?? levels.detail;
    const def = clip && (model.clips?.[clip] ?? p.def.rigs?.[model.rig]?.clips[clip]);
    if (clip && !def) {
        throw new Error(`${name} has no clip ${clip}`);
    }
    const frame = def?.frames[pose % def.frames.length], world = [], shown = model.parts.map(() => true);
    for (const a of Object.values(model.anims ?? {})) {
        if (a.kind === 'frames' || a.kind === 'tread') {
            a.parts.forEach((part, k) => { shown[part] = k === 0; });
        }
    }
    model.parts.forEach((part, i) => {
        let spin = frame ? frame.slice(3 + i * 4, 7 + i * 4) : [0, 0, 0, 1];
        const shift = part.pivot.map((v, k) => v + (frame && part.parent < 0 ? frame[k] : 0));
        if (bend[part.name]) {
            spin = [0, 0, 0, 1];
        }
        let own = place(spin, shift);
        if (turns[part.name] !== undefined) {
            own = mul(own, place(turn([0, 1, 0], turns[part.name] * DEGREE), [0, 0, 0]));
        }
        if (lift[part.name] !== undefined) {
            own = mul(own, place(turn([0, 0, 1], lift[part.name] * DEGREE), [0, 0, 0]));
        }
        if (slide[part.name] !== undefined) {
            own = mul(own, place([0, 0, 0, 1], [slide[part.name] * METER, 0, 0]));
        }
        if (bend[part.name]) {
            const [x = 0, y = 0, z = 0] = bend[part.name];
            own = mul(mul(mul(own, place(turn([0, 0, 1], z * DEGREE), [0, 0, 0])), place(turn([0, 1, 0], y * DEGREE), [0, 0, 0])), place(turn([1, 0, 0], x * DEGREE), [0, 0, 0]));
        }
        if (stretch[part.name]) {
            const [x, y, z] = stretch[part.name];
            own = mul(own, [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
        }
        world[i] = part.parent < 0 ? own : mul(world[part.parent], own);
        if (without?.includes(part.name) || (only && !only.includes(part.name))) {
            shown[i] = false;
        }
    });
    // Structures stand on the corner of their footprint: put their middle over the origin.
    const [w, d] = model.foundation ?? [0, 0], mx = move?.[0] ?? w * 2.5, mz = move?.[1] ?? d * 2.5;
    const count = range[1] / 3, positions = [], normals = [], uv = [];
    for (let t = 0; t < count; t++) {
        const first = p.indices[range[0] + t * 3] * 16;
        if (!shown[p.view.getUint8(first + 6)]) {
            continue;
        }
        for (let k = 0; k < 3; k++) {
            const o = p.indices[range[0] + t * 3 + k] * 16, m = world[p.view.getUint8(o + 6)];
            const x = p.view.getInt16(o, true) * 0.4, y = p.view.getInt16(o + 2, true) * 0.4, z = p.view.getInt16(o + 4, true) * 0.4;
            const nx = p.view.getInt8(o + 8) / 127, ny = p.view.getInt8(o + 9) / 127, nz = p.view.getInt8(o + 10) / 127;
            positions.push((m[0] * x + m[4] * y + m[8] * z + m[12]) / METER - mx, (m[1] * x + m[5] * y + m[9] * z + m[13]) / METER, (m[2] * x + m[6] * y + m[10] * z + m[14]) / METER - mz);
            const a = m[0] * nx + m[4] * ny + m[8] * nz, b = m[1] * nx + m[5] * ny + m[9] * nz, c = m[2] * nx + m[6] * ny + m[10] * nz, l = Math.hypot(a, b, c) || 1;
            normals.push(a / l, b / l, c / l);
            uv.push(p.view.getUint16(o + 12, true), p.view.getUint16(o + 14, true));
        }
    }
    const points = {};
    for (const [key, { part, at }] of Object.entries(model.points ?? {})) {
        const m = world[part];
        points[key] = at.map(([x, y, z]) => [(m[0] * x + m[4] * y + m[8] * z + m[12]) / METER - mx, (m[1] * x + m[5] * y + m[9] * z + m[13]) / METER, (m[2] * x + m[6] * y + m[10] * z + m[14]) / METER - mz]);
    }
    return { name, positions, normals, uv, picture: p.picture, points, texels: 16 };
}
/** One tone of a ramp, for `Shape`. */
export const paint = (name, tone, more) => ({ ramp: RAMP_ID[name], tone, ...more });
/** A person of the game, 1.88 m tall. */
export const PERSON_SCALE = 0.845;
export const person = (name, options) => gameModel(name, { clip: 'Ready', ...options });
export { METER, STEP };

/**
 * Shapes a scene draws itself. A paint is { ramp, tone } and, if wanted, color = light instead of the ramp, pattern(u, v, x, y, d) -> change of tone,
 * glow 0..1, light(u, v, x, y, d) -> [light, 0..1] where a window shines, thin 0..1 = cloth that lets light through, mirror = water.
 */
export class Shape {
    constructor(name = 'shape') {
        this.name = name;
        this.positions = [];
        this.normals = [];
        this.uv = [];
        this.paints = [];
        this.paint = [];
        this.points = {};
    }

    #id(paint) {
        const p = typeof paint === 'string' ? Shape.paint(paint) : paint;
        const i = this.paints.indexOf(p);
        return i < 0 ? this.paints.push(p) - 1 : i;
    }

    static #named = new Map();
    static paint(text) {
        let p = Shape.#named.get(text);
        if (!p) {
            const [name, tone = '5'] = text.split(':');
            p = { ramp: RAMP_ID[name], tone: Number(tone) };
            Shape.#named.set(text, p);
        }
        return p;
    }

    tri(a, b, c, paint, { n, na, nb, nc, ua = [0, 0], ub = [0, 0], uc = [0, 0] } = {}) {
        const flat = n ?? cross(sub(b, a), sub(c, a));
        const l = Math.hypot(...flat) || 1, f = flat.map((v) => v / l);
        this.positions.push(...a, ...b, ...c);
        this.normals.push(...(na ?? f), ...(nb ?? f), ...(nc ?? f));
        this.uv.push(...ua, ...ub, ...uc);
        this.paint.push(this.#id(paint));
    }

    /** Flat convex polygon, counter-clockwise from outside. */
    poly(points, paint, uv) {
        for (let i = 2; i < points.length; i++) {
            this.tri(points[0], points[i - 1], points[i], paint, uv && { ua: uv[0], ub: uv[i - 1], uc: uv[i] });
        }
        return this;
    }

    /** Box between two corners. `top`, `front`, `side` = other paints for these faces. */
    box([x0, y0, z0], [x1, y1, z1], paint, { top = paint, front = paint, side = paint, taper = 0 } = {}) {
        const t = taper, w = x1 - x0, h = y1 - y0, d = z1 - z0;
        const A = [x0, y0, z1], B = [x1, y0, z1], C = [x1, y0, z0], D = [x0, y0, z0];
        const E = [x0 + t, y1, z1 - t], F = [x1 - t, y1, z1 - t], G = [x1 - t, y1, z0 + t], H = [x0 + t, y1, z0 + t];
        const uv = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]];
        this.poly([A, B, F, E], front, uv(w, h)).poly([B, C, G, F], side, uv(d, h)).poly([C, D, H, G], front, uv(w, h)).poly([D, A, E, H], side, uv(d, h));
        return this.poly([E, F, G, H], top, uv(w, d)).poly([D, C, B, A], paint, uv(w, d));
    }

    /** Square bar from a to b. */
    beam(a, b, width, paint, height = width) {
        const along = unit(sub(b, a)), up = Math.abs(along[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], side = unit(cross(along, up)), top = cross(side, along);
        const s = side.map((v) => (v * width) / 2), t = top.map((v) => (v * height) / 2), l = Math.hypot(...sub(b, a));
        const ring = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => p.map((v, k) => v + s[k] * i + t[k] * j));
        const from = ring(a), to = ring(b);
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            this.poly([from[j], from[i], to[i], to[j]], paint, [[width, 0], [0, 0], [0, l], [width, l]]);
        }
        this.poly([from[0], from[1], from[2], from[3]], paint);
        return this.poly([to[3], to[2], to[1], to[0]], paint);
    }

    /** Turned around an upright axis: profile = [[radius, height], …] from the bottom up. */
    lathe([x, y, z], profile, paint, { sides = 16, soft = true, from = 0, to = Math.PI * 2, axis } = {}) {
        const at = ([r, h], a) => {
            const p = [Math.cos(a) * r, h, Math.sin(a) * r];
            const q = axis ? turnTo(p, axis) : p;
            return [x + q[0], y + q[1], z + q[2]];
        };
        const normal = (i, a) => {
            const [r0, h0] = profile[i], [r1, h1] = profile[i + 1], n = unit([Math.cos(a) * (h1 - h0), r0 - r1, Math.sin(a) * (h1 - h0)]);
            return axis ? turnTo(n, axis) : n;
        };
        for (let s = 0; s < sides; s++) {
            const a = from + ((to - from) * s) / sides, b = from + ((to - from) * (s + 1)) / sides, m = (a + b) / 2;
            for (let i = 0; i + 1 < profile.length; i++) {
                const p = at(profile[i], a), q = at(profile[i], b), P = at(profile[i + 1], a), Q = at(profile[i + 1], b);
                const na = normal(i, soft ? a : m), nb = normal(i, soft ? b : m), u0 = profile[i][0] * a, u1 = profile[i][0] * b;
                if (profile[i][0] > 1e-6) {
                    this.tri(q, p, P, paint, { na: nb, nb: na, nc: na, ua: [u1, profile[i][1]], ub: [u0, profile[i][1]], uc: [u0, profile[i + 1][1]] });
                }
                if (profile[i + 1][0] > 1e-6) {
                    this.tri(q, P, Q, paint, { na: nb, nb: na, nc: nb, ua: [u1, profile[i][1]], ub: [u0, profile[i + 1][1]], uc: [u1, profile[i + 1][1]] });
                }
            }
        }
        return this;
    }

    /** Any curved surface: at(u, v) -> [x, y, z] for u and v from 0 to 1, painted with `paint` or paint(u, v). */
    skin(at, across, along, paint) {
        const e = 0.002, normal = (u, v) => {
            const s = u > 0.5 ? -e : e, t = v > 0.5 ? -e : e, p = at(u, v), n = unit(cross(sub(at(u + s, v), p).map((k) => k * 1e4), sub(at(u, v + t), p).map((k) => k * 1e4)));
            return s * t < 0 ? n.map((k) => -k) : n;
        };
        for (let i = 0; i < across; i++) {
            for (let j = 0; j < along; j++) {
                const uv = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => [a / across, b / along]), p = uv.map(([u, v]) => at(u, v)), n = uv.map(([u, v]) => normal(u, v)), own = typeof paint === 'function' ? paint((i + 0.5) / across, (j + 0.5) / along) : paint;
                this.tri(p[0], p[1], p[2], own, { na: n[0], nb: n[1], nc: n[2], ua: uv[0], ub: uv[1], uc: uv[2] });
                this.tri(p[0], p[2], p[3], own, { na: n[0], nb: n[2], nc: n[3], ua: uv[0], ub: uv[2], uc: uv[3] });
            }
        }
        return this;
    }

    /** Round bar from a to b with a radius at each end. */
    limb(a, b, from, to, paint, sides = 10) {
        const axis = sub(b, a);
        return this.lathe(a, [[0, 0], [from, 0], [to, Math.hypot(...axis)], [0, Math.hypot(...axis)]], paint, { axis, sides });
    }

    /** Ground as a net of heights: height(x, z) and paint(x, y, z) per field. */
    ground(x0, x1, z0, z1, nx, nz, height, paint) {
        const px = (i) => x0 + ((x1 - x0) * i) / nx, pz = (j) => z0 + ((z1 - z0) * j) / nz;
        const at = (i, j) => [px(i), height(px(i), pz(j)), pz(j)];
        const n = (i, j) => {
            const e = 0.25, x = px(i), z = pz(j);
            return unit([height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)]);
        };
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
                const na = n(i, j), nb = n(i + 1, j), nc = n(i + 1, j + 1), nd = n(i, j + 1), p = typeof paint === 'function' ? paint((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2) : paint;
                const u = (q) => [q[0], q[2]];
                this.tri(d, c, b, p, { na: nd, nb: nc, nc: nb, ua: u(d), ub: u(c), uc: u(b) });
                this.tri(d, b, a, p, { na: nd, nb, nc: na, ua: u(d), ub: u(b), uc: u(a) });
            }
        }
        return this;
    }

    /** Everything drawn by `fn`, moved, turned (degrees around y) and scaled. */
    at([x, y, z], fn, { yaw = 0, scale = 1 } = {}) {
        const first = this.positions.length;
        fn(this);
        const c = Math.cos(yaw * DEGREE), s = Math.sin(yaw * DEGREE);
        for (let i = first; i < this.positions.length; i += 3) {
            const [a, b, d] = [this.positions[i] * scale, this.positions[i + 1] * scale, this.positions[i + 2] * scale];
            this.positions[i] = a * c + d * s + x;
            this.positions[i + 1] = b + y;
            this.positions[i + 2] = -a * s + d * c + z;
            const [p, q] = [this.normals[i], this.normals[i + 2]];
            this.normals[i] = p * c + q * s;
            this.normals[i + 2] = -p * s + q * c;
        }
        return this;
    }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
    const l = Math.hypot(...a) || 1;
    return a.map((v) => v / l);
};
/** Turns a vector so that the upright axis points along `axis`. */
function turnTo(p, axis) {
    const y = unit(axis), x = unit(cross(Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], y)), z = cross(x, y);
    return [0, 1, 2].map((i) => x[i] * p[0] + y[i] * p[1] + z[i] * p[2]);
}
