// Paints the pictures of a model: material, shade in corners and near the ground, worn edges, the order of wear and
// the open sky above every spot. No sunlight: the camera and the light are free.
import { Bvh } from './bvh.mjs';
import { burn, isOpen, openHoles } from './damage.mjs';
import { TAU, add, clamp, cross, dot, length, norm, scale, sub } from './math.mjs';
import { hash, noise3 } from './noise.mjs';
import { indexOf } from './palette.mjs';
import { findSides, isDrawn, levelsOf, nearestOf, normalOf, partsOf, soup, windUp } from './sides.mjs';

// density = texels per unit; real = the same for models to the scale of life, whole and damaged;
// reach = how far things shade each other (units), depth = tones a covered corner loses, zone = size of the areas that
// weather sooner or later than others, fold = both sides wear alike.
const STYLE = {
    building: { density: 2, real: [2.5, 2], reach: 13, depth: 2.7, zone: 22, ground: true },
    vehicle: { density: 3, real: [5, 3], reach: 6, depth: 2.7, zone: 10, ground: true, fold: true },
    ship: { density: 3, real: [3, 2], reach: 8, depth: 2.7, zone: 16, fold: true },
    aircraft: { density: 3, real: [5, 3], reach: 6, depth: 2.4, zone: 12, fold: true },
    person: { density: 3, real: [5, 3], reach: 2.4, depth: 2.2, zone: 4, fold: true },
    animal: { density: 3, real: [5, 3], reach: 2.4, depth: 2.2, zone: 5, fold: true },
    tree: { density: 2, real: [3, 2], reach: 9, depth: 2.6, zone: 14, ground: true },
    prop: { density: 2, real: [4, 3], reach: 6, depth: 2.5, zone: 9, ground: true },
    wall: { density: 2, real: [3, 2], reach: 8, depth: 2.6, zone: 14, ground: true },
    overlay: { density: 2, real: [3, 2], reach: 6, depth: 2.4, zone: 12, ground: true },
    projectile: { density: 3, real: [5, 3], reach: 3, depth: 2, zone: 5 },
    bridge: { density: 2, real: [2, 1.5], reach: 12, depth: 2.6, zone: 20 },
};
// Nobody looks at ruins and wrecks from so near that the finest things show. People have none: those who dig in are as good as before.
const isWhole = (model, kind) => model.state === 'normal' || kind === 'person';
// Texels per unit of a model, and how much of what its source asks for single surfaces is left in this state.
function densityOf(model, kind, texels) {
    const { density, real } = STYLE[kind];
    if (!model.real) return { density: texels ?? density, share: 1 };
    const share = isWhole(model, kind) ? 1 : real[1] / real[0];
    return { density: (texels ?? real[0]) * share, share };
}
export const KIND_NAMES = Object.keys(STYLE);
const BY_RAMP = Object.fromEntries([
    ...['steel', 'gun', 'copper', 'cream', 'white', 'olive', 'red', 'orange', 'gold', 'team'].map((r) => [r, 1]),
    ...['stone', 'sand', 'brick', 'terracotta', 'asphalt'].map((r) => [r, 2]), ['wood', 3], ['timber', 3],
]);
const CONCAVE = 1, UPPER = 2, LOWER = 3, SIDE = 4, RIM = 5;
//                    -     concave upper  lower  side   rim of a top
const EDGE_TONE = [0, -1.3, 0.95, -0.5, 0.5, 0.95], EDGE_WEAR = [0, 0.9, 0.75, 1, 0.42, 0.55];

const RAYS = Array.from({ length: 22 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 22), a = i * 2.39996323; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
const UPWARD = [[0, 0, 1], ...Array.from({ length: 4 }, (_, i) => [Math.cos(i * TAU / 4 + 0.4) * 0.5, Math.sin(i * TAU / 4 + 0.4) * 0.5, 0.866]), ...Array.from({ length: 5 }, (_, i) => [Math.cos(i * TAU / 5) * 0.8, Math.sin(i * TAU / 5) * 0.8, 0.6])];

// ---- where the corners of a face lie in its picture, in whole texels
function layout(f, d) {
    const whole = (n) => (n >= 8 ? 2 * Math.round(n / 2) : Math.max(1, Math.round(n)));
    if (f.steps) {
        const lines = (list) => { const out = [0]; for (let i = 1; i < list.length; i++) out.push(list[i] - list[i - 1] < 1e-6 ? out[i - 1] : Math.max(out[i - 1] + 1, Math.round(list[i] * d))); return out; };
        const { s, t } = f.steps, widest = Math.max(...s.slice(1).map((v, i) => v - s[i])) * d;
        // Facets narrower than a texel all show the same column.
        const X = widest < 1 ? s.map((_, i) => i & 1) : lines(s), Y = lines(t), xOf = new Map(s.map((v, i) => [v, X[i]])), yOf = new Map(t.map((v, i) => [v, Y[i]]));
        return { W: Math.max(...X), H: Y[Y.length - 1], x: f.uv.map((p) => xOf.get(p[0])), y: f.uv.map((p) => yOf.get(p[1])), s0: 0, t0: 0 };
    }
    const side = (k) => {
        const list = f.uv.map((p) => p[k]), from = Math.min(...list), range = Math.max(...list) - from, n = whole(range * d);
        return [n, list.map((v) => (range > 1e-9 ? Math.round(((v - from) / range) * n) : 0)), Math.round(from * d) / d];
    };
    const [W, x, s0] = side(0), [H, y, t0] = side(1);
    return { W, H, x, y, s0, t0 };
}
// Which triangle covers which texel, and where that texel lies on the model.
function raster(f, L) {
    const { W, H, x, y } = L, tri = new Int32Array(W * H).fill(-1), pos = new Float32Array(W * H * 3);
    const put = (at, k, a, b, c, u, v, w) => { tri[at] = k; for (let i = 0; i < 3; i++) pos[at * 3 + i] = f.pts[a][i] * u + f.pts[b][i] * v + f.pts[c][i] * w; };
    let any = false;
    f.tris.forEach(([a, b, c], k) => {
        const area = (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);
        if (!f.side[k] || !area) return;
        const x0 = Math.min(x[a], x[b], x[c]), x1 = Math.max(x[a], x[b], x[c]), y0 = Math.min(y[a], y[b], y[c]), y1 = Math.max(y[a], y[b], y[c]);
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
            const px = i + 0.5, py = j + 0.5, at = j * W + i;
            const u = ((x[b] - px) * (y[c] - py) - (y[b] - py) * (x[c] - px)) / area, v = ((x[c] - px) * (y[a] - py) - (y[c] - py) * (x[a] - px)) / area, w = 1 - u - v;
            if (u < -1e-6 || v < -1e-6 || w < -1e-6 || tri[at] >= 0) continue;
            put(at, k, a, b, c, u, v, w);
            any = true;
        }
    });
    if (!any) { const k = f.side.findIndex(Boolean); tri.fill(k); for (let at = 0; at < W * H; at++) { put(at, k, ...f.tris[k], 1 / 3, 1 / 3, 1 / 3); tri[at] = k; } }
    return { tri, pos };
}

class Painter {
    constructor(model, kind, texels, levels) {
        this.model = model;
        this.style = STYLE[kind];
        Object.assign(this, densityOf(model, kind, texels));
        this.parts = partsOf(model);
        const casts = model.parts.map((p, i) => p.casts ?? (this.parts[i].shown && !this.parts[i].driven && !/^(barrel|.*rotor|load|arm|fore|thigh|shin|leg|hand|foot|gun|weapon)/i.test(p.name)));
        const solid = (f, k) => { const m = model.materials[f.mats[k]]; return !m.cut && m.casts !== false; };
        // Every spot is shaded by what is there at the nearest level at which it can be seen.
        this.levels = levels;
        this.scenes = new Map(this.levels.filter((level) => model.faces.some((f) => nearestOf(this.levels, f) === level)).map((level) => {
            const faces = model.faces.filter((f) => isDrawn(f, level));
            return [level, { all: new Bvh(soup(faces.filter((f) => casts[f.part]), solid).pos), own: model.parts.map((_, i) => (casts[i] ? null : new Bvh(soup(faces.filter((f) => f.part === i), solid).pos))) }];
        }));
        this.mark = { ramp: null, tone: 0, index: -1, wear: 0, px: 0.5, broken: model.damaged, real: model.real, x: 0, y: 0, z: 0 };
    }
    cast(part, p, d, far, any) {
        const { scene } = this, own = scene.own[part], a = scene.all.cast(p[0], p[1], p[2], d[0], d[1], d[2], far, any);
        return own ? own.cast(p[0], p[1], p[2], d[0], d[1], d[2], a, any) : a;
    }
    // Share of the light from all around that is kept away from a spot, 0..1
    cover(part, p, n) {
        const { reach, ground } = this.style, t = norm(Math.abs(n[2]) < 0.9 ? cross([0, 0, 1], n) : cross([1, 0, 0], n)), b = cross(n, t), from = add(p, scale(n, 0.07));
        let sum = 0;
        for (const r of RAYS) {
            const d = [t[0] * r[0] + b[0] * r[1] + n[0] * r[2], t[1] * r[0] + b[1] * r[1] + n[1] * r[2], t[2] * r[0] + b[2] * r[1] + n[2] * r[2]];
            let far = this.cast(part, from, d, reach);
            if (ground && d[2] < 0) far = Math.min(far, Math.max(0, from[2]) / -d[2]);
            if (far < reach) sum += 1 - (far / reach) ** 1.4;
        }
        return sum / RAYS.length;
    }
    sky(part, p, n) {
        const from = add(p, scale(n, 0.5));
        from[2] += 0.05;
        let sum = 0;
        for (const d of UPWARD) if (this.cast(part, from, d, 400, true) === 400) sum++;
        return sum / UPWARD.length;
    }
    // Shade and sky on a coarse grid, smoothed and spread over all texels: calm areas instead of noise.
    light(f, L, d) {
        const { W, H, tri, pos } = L, c = Math.max(1, Math.round(d * (W * H > 5000 * d ? 1.5 : 1))), nx = Math.ceil(W / c), ny = Math.ceil(H / c);
        const cover = new Float32Array(nx * ny).fill(-1), sky = new Float32Array(nx * ny);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            let at = -1, best = 1e9;
            for (let y = j * c; y < Math.min(H, j * c + c); y++) for (let x = i * c; x < Math.min(W, i * c + c); x++) {
                const q = Math.abs(x + 0.5 - (i + 0.5) * c) + Math.abs(y + 0.5 - (j + 0.5) * c);
                if (tri[y * W + x] >= 0 && q < best) { best = q; at = y * W + x; }
            }
            if (at < 0) continue;
            const p = [pos[at * 3], pos[at * 3 + 1], pos[at * 3 + 2]], n = L.normals[tri[at]];
            cover[j * nx + i] = this.cover(f.part, p, n);
            sky[j * nx + i] = this.sky(f.part, p, n);
        }
        const smooth = (list) => {
            const out = new Float32Array(nx * ny);
            for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
                let sum = 0, total = 0;
                for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
                    const x = i + u, y = j + v;
                    if (x < 0 || y < 0 || x >= nx || y >= ny || cover[y * nx + x] < 0) continue;
                    const k = (2 - Math.abs(u)) * (2 - Math.abs(v));
                    sum += list[y * nx + x] * k; total += k;
                }
                out[j * nx + i] = total ? sum / total : 0;
            }
            return out;
        };
        const A = smooth(cover), B = smooth(sky), outA = new Float32Array(W * H), outB = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const u = clamp((x + 0.5) / c - 0.5, 0, nx - 1), v = clamp((y + 0.5) / c - 0.5, 0, ny - 1), i = Math.min(nx - 1, Math.floor(u)), j = Math.min(ny - 1, Math.floor(v)), i1 = Math.min(nx - 1, i + 1), j1 = Math.min(ny - 1, j + 1), a = u - i, b = v - j;
            const mix = (Q) => (Q[j * nx + i] * (1 - a) + Q[j * nx + i1] * a) * (1 - b) + (Q[j1 * nx + i] * (1 - a) + Q[j1 * nx + i1] * a) * b;
            outA[y * W + x] = mix(A);
            outB[y * W + x] = mix(B);
        }
        return { cover: outA, sky: outB };
    }
    // Finds the outer edges and creases of a face and tells for every texel beside them what kind of edge it is.
    edges(f, L) {
        const { W, H, x, y, tri } = L, out = new Uint8Array(W * H), by = new Map(), key = (p) => p.map((v) => Math.round(v * 64)).join();
        f.tris.forEach((t, k) => {
            if (f.side[k]) for (let e = 0; e < 3; e++) {
                const a = t[e], b = t[(e + 1) % 3], p = key(f.pts[a]), q = key(f.pts[b]);
                if (p === q) continue;
                const id = p < q ? `${p}|${q}` : `${q}|${p}`;
                if (!by.has(id)) by.set(id, []);
                by.get(id).push({ k, a, b, c: t[(e + 2) % 3], start: p });
            }
        });
        for (const list of by.values()) for (const one of list) {
            const other = list.find((q) => q.k !== one.k), n = L.normals[one.k], A = f.pts[one.a], B = f.pts[one.b], C = f.pts[one.c], way = sub(B, A), len = length(way);
            const mine = f.nrm[one.a], theirs = other && f.nrm[other.start === one.start ? other.a : other.b];
            if (other && dot(mine, theirs) > 0.82) continue;
            const e = norm(cross(way, n)), wall = Math.abs(n[2]) < 0.64;
            if (dot(e, sub(C, A)) > 0) for (let i = 0; i < 3; i++) e[i] = -e[i];
            const free = wall ? (e[2] > 0.6 ? UPPER : e[2] < -0.6 ? LOWER : SIDE) : n[2] > 0 ? RIM : 0;
            const steps = clamp(Math.round(len / 2), 1, 40), kinds = [], back = scale(n, -1);
            for (let i = 0; i < steps; i++) {
                // Another face goes on in the same plane: no edge at all.
                if (!other && this.cast(f.part, add(add(A, scale(way, (i + 0.5) / steps)), add(scale(e, 0.07), scale(n, 0.1))), back, 0.13) < 0.13) { kinds.push(0); continue; }
                const p = add(add(A, scale(way, (i + 0.5) / steps)), sub(scale(n, 0.12), scale(e, 0.05)));
                const met = other ? dot(sub(f.pts[other.c], A), n) > 1e-3 : (this.style.ground && wall && free === LOWER && p[2] < 0.4) || this.cast(f.part, p, e, Math.min(0.9, this.style.reach / 6)) < Math.min(0.9, this.style.reach / 6);
                kinds.push(met ? CONCAVE : free);
            }
            const dx = x[one.b] - x[one.a], dy = y[one.b] - y[one.a], m = Math.max(Math.abs(dx), Math.abs(dy));
            if (!m) continue;
            const l = Math.hypot(dx, dy), side = Math.sign(dx * (y[one.c] - y[one.a]) - dy * (x[one.c] - x[one.a])) || 1, ix = (-dy / l) * side * 0.5, iy = (dx / l) * side * 0.5;
            for (let i = 0; i < m; i++) {
                const q = (i + 0.5) / m, at = Math.floor(y[one.a] + dy * q + iy) * W + Math.floor(x[one.a] + dx * q + ix), kind = kinds[Math.floor(q * steps)];
                if (tri[at] >= 0 && kind && (out[at] === 0 || kind === CONCAVE)) out[at] = kind;
            }
        }
        return out;
    }
    paint(f) {
        const { model, style, mark: o, share } = this, d = f.density ? f.density * share : Math.max(...f.mats.map((i) => (model.materials[i].density ? model.materials[i].density * share : this.density))), L = layout(f, d), { W, H } = L, N = W * H;
        this.scene = this.scenes.get(nearestOf(this.levels, f));
        Object.assign(L, raster(f, L));
        L.normals = f.tris.map((_, k) => normalOf(f, k));
        const { tri, pos } = L, { cover, sky } = this.light(f, L, d), edge = this.edges(f, L), px = 1 / d;
        const whole = Math.abs(f.size[0] * d - W) <= 1.5 && Math.abs(f.size[1] * d - H) <= 1.5, w = whole ? W * px : Math.round(f.size[0] * d) * px, h = whole ? H * px : Math.round(f.size[1] * d) * px;
        // Small faces look the same everywhere, so that they can share their texels; big ones and materials with `place` take their
        // pattern from the place.
        const small = W * H < 26 * d * 26 * d && Math.min(W, H) < 14 * d && !f.mats.some((i) => model.materials[i].place);
        const out = { f, W, H, d, x: L.x, y: L.y, index: new Uint8Array(N), G: new Uint8Array(N), score: new Float32Array(N), group: new Uint8Array(N), tri };
        const source = new Float32Array(N), high = style.fold ? 8 : 24;
        o.px = px;
        for (let y = 0, at = 0; y < H; y++) for (let x = 0; x < W; x++, at++) {
            if (tri[at] < 0) continue;
            const m = model.materials[f.mats[tri[at]]], s = L.s0 + (x + 0.5) * px, t = L.t0 + (y + 0.5) * px, X = pos[at * 3], Y = pos[at * 3 + 1], Z = pos[at * 3 + 2];
            o.index = -1; o.wear = 0; o.ramp = null; o.tone = 0; o.x = X; o.y = Y; o.z = Z;
            if (small) m.shade(o, s, t, w, h, s, t, 0, model.seed);
            else m.shade(o, s, t, w, h, X, style.fold ? Math.abs(Y) : Y, Z, model.seed);
            if (model.damaged && !f.room) burn(o, model.holes);
            const kind = f.kind ?? m.kind ?? 0;
            if (o.index >= 0) { out.index[at] = o.index; continue; }
            if (!o.ramp || Number.isNaN(o.tone)) throw new Error(`a material painted ${o.ramp ? 'a tone that is no number' : 'nothing'}, shade() needs M.set(o, colour) or o.index`);
            const e = edge[at], shine = m.edge ?? 1, shade = clamp((cover[at] - 0.05) / 0.62) ** 0.85 * style.depth;
            out.index[at] = indexOf(o.ramp, clamp(o.tone - shade + (e === CONCAVE ? EDGE_TONE[e] * Math.min(1, shine + 0.4) : EDGE_TONE[e] * shine), 0.4, 7));
            const made = kind || BY_RAMP[o.ramp.name] || 4;
            out.group[at] = made === 4 ? 2 : 1;
            const low = made === 2 ? 0.34 * (1 - clamp(Z / high)) : 0.14 * (1 - clamp(Z / (high * 0.5)));
            const [a, b, c] = small ? [s + model.seed % 7, t, 3] : [X, style.fold ? Math.abs(Y) : Y, Z], { zone } = style, at3 = (size, from) => noise3(a / size + from, b / size, c / size);
            // Seams and edges give way bit by bit, not all along at once.
            const weak = clamp(at3(zone * 0.3, 11) * 1.5 - 0.25);
            source[at] = made === 4 ? o.wear * 0.5 : Math.max(o.wear * (0.5 + 0.6 * weak), EDGE_WEAR[e] * (0.66 + 0.4 * weak));
            out.score[at] = low + 0.24 * cover[at] + 0.42 * (at3(zone, 0) - 0.5) + 0.2 * (at3(zone * 0.24, 40) - 0.5) + 0.12 * (at3(zone * 0.11, 70) - 0.5);
        }
        this.spread(f, L, out, source, d);
        for (let at = 0; at < N; at++) out.G[at] = Math.round(clamp(sky[at]) * 15);
        return out;
    }
    // Weather starts at the sources, creeps from there into the plates in patches and runs down the walls in streaks.
    spread(f, L, out, source, d) {
        const { W, H, tri, pos } = L, N = W * H, S = Float32Array.from(source), cost = new Float32Array(N), DIAGONAL = 1.4;
        for (let at = 0; at < N; at++) cost[at] = (0.09 + 0.26 * noise3(pos[at * 3] / 2.6 + 9, pos[at * 3 + 1] / 2.6, pos[at * 3 + 2] / 2.6) ** 1.5) * (2 / d);
        const from = (at, q, k) => { if (S[q] - cost[at] * k > S[at]) S[at] = S[q] - cost[at] * k; };
        for (let round = 0; round < 2; round++) {
            for (let y = 0, at = 0; y < H; y++) for (let x = 0; x < W; x++, at++) { if (x) from(at, at - 1, 1); if (y) { from(at, at - W, 1); if (x) from(at, at - W - 1, DIAGONAL); if (x < W - 1) from(at, at - W + 1, DIAGONAL); } }
            for (let y = H - 1, at = N - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, at--) { if (x < W - 1) from(at, at + 1, 1); if (y < H - 1) { from(at, at + W, 1); if (x < W - 1) from(at, at + W + 1, DIAGONAL); if (x) from(at, at + W - 1, DIAGONAL); } }
        }
        const fall = this.falls(f, L);
        for (let y = 0, at = 0; y < H; y++) for (let x = 0; x < W; x++, at++) {
            if (source[at] < 0.46 || tri[at] < 0 || !fall[tri[at]]) continue;
            // Streaks stand in groups.
            const [X, Y, Z] = [pos[at * 3], pos[at * 3 + 1], pos[at * 3 + 2]], col = Math.round(X * d) + Math.round(Y * d) * 57;
            if (hash(col, Math.round(Z / 3), 5) > 1.5 * noise3(X / 7, Y / 7, Z / 9 + 5) - 0.32) continue;
            const long = d * (2 + 13 * hash(col, 9, 2) ** 1.8), wide = hash(col, 3, 8) > 0.6;
            let u = x + 0.5, v = y + 0.5;
            for (let k = 1; k < long; k++) {
                const way = fall[tri[Math.floor(v) * W + Math.floor(u)]];
                if (!way) break;
                u += way[0]; v += way[1];
                if (u < 0 || v < 0 || u >= W || v >= H) break;
                const to = Math.floor(v) * W + Math.floor(u), value = source[at] * (1 - 0.4 * (k / long));
                if (tri[to] < 0) break;
                if (value > S[to]) S[to] = value;
                const beside = way[0] === 0 ? to + 1 : to + W;
                if (wide && k < long * 0.6 && (way[0] === 0 ? u + 1 < W : v + 1 < H) && value * 0.92 > S[beside]) S[beside] = value * 0.92;
            }
        }
        for (let at = 0; at < N; at++) out.score[at] += S[at];
    }
    // Per triangle the step in texels that leads down, null where nothing runs off.
    falls(f, L) {
        const { x, y } = L;
        return f.tris.map(([a, b, c], k) => {
            const n = L.normals[k], x1 = x[b] - x[a], y1 = y[b] - y[a], x2 = x[c] - x[a], y2 = y[c] - y[a], det = x1 * y2 - x2 * y1;
            if (!det || Math.abs(n[2]) > 0.9) return null;
            const p = sub(f.pts[b], f.pts[a]), q = sub(f.pts[c], f.pts[a]), dx = p.map((v, i) => (v * y2 - q[i] * y1) / det), dy = p.map((v, i) => (q[i] * x1 - v * x2) / det);
            const gx = -dx[2] / (dot(dx, dx) || 1), gy = -dy[2] / (dot(dy, dy) || 1), m = Math.max(Math.abs(gx), Math.abs(gy));
            return m < 1e-6 ? null : [Math.abs(gx) < m * 0.02 ? 0 : gx / m, Math.abs(gy) < m * 0.02 ? 0 : gy / m];
        });
    }
}
// The scores of all pictures of a model become 15 steps, each holding the same share of the surface.
function rank(pictures) {
    const BINS = 8192, bin = (v) => clamp(Math.floor(((v + 0.6) / 2.4) * BINS), 0, BINS - 1);
    for (const group of [1, 2]) {
        const count = new Float64Array(BINS);
        let total = 0;
        for (const p of pictures) for (let i = 0; i < p.score.length; i++) if (p.group[i] === group) { count[bin(p.score[i])] += 1 / (p.d * p.d); total += 1 / (p.d * p.d); }
        const step = new Uint8Array(BINS);
        for (let i = BINS - 1, above = 0; i >= 0; i--) { step[i] = 15 - Math.min(14, Math.floor((above + count[i] / 2) / total * 15)); above += count[i]; }
        for (const p of pictures) for (let i = 0; i < p.score.length; i++) if (p.group[i] === group) p.G[i] |= step[bin(p.score[i])] << 4;
    }
}
// Texels no triangle covers repeat the nearest covered one.
function fill({ W, H, tri, index, G }) {
    let edge = [];
    const done = Uint8Array.from(tri, (v) => (v >= 0 ? 1 : 0));
    for (let at = 0; at < W * H; at++) if (done[at]) edge.push(at);
    while (edge.length && edge.length < W * H) {
        const next = [];
        for (const at of edge) {
            const x = at % W;
            for (const q of [x ? at - 1 : -1, x < W - 1 ? at + 1 : -1, at - W, at + W]) if (q >= 0 && q < W * H && !done[q]) { done[q] = 1; index[q] = index[at]; G[q] = G[at]; next.push(q); }
        }
        edge = next;
    }
}
// Triangles seen from behind are turned round for good; they need corners of their own.
function turn(f) {
    f.tris.forEach((tri, k) => {
        if (f.side[k] !== 2) return;
        const first = f.pts.length;
        for (const c of tri) { f.pts.push(f.pts[c]); f.nrm.push(f.thin ? f.nrm[c] : scale(f.nrm[c], -1)); f.uv.push(f.uv[c]); f.sway.push(f.sway[c]); }
        f.tris[k] = [first, first + 2, first + 1];
        f.side[k] = 1;
        for (const list of Object.values(f.seen)) if (list[k]) list[k] = 1;
    });
}

// Paints all faces of a finished Model. Returns the pictures and what the exporter put right.
export function bake(model, kind, { texels } = {}) {
    if (!isWhole(model, kind)) {
        model.faces = model.faces.filter((f) => isDrawn(f, 1) || isDrawn(f, 0));
        for (const f of model.faces) if (isDrawn(f, 1)) f.until = 2;
    }
    windUp(model);
    if (model.damaged) openHoles(model);
    windUp(model);
    const levels = levelsOf(model), whole = model.trace && wholeOf(model, levels[0]), report = findSides(model, kind, model.damaged ? (p) => isOpen(model.holes, p) : undefined, levels);
    model.faces = model.faces.filter((f) => f.side.some(Boolean));
    model.faces.forEach(turn);
    const painter = new Painter(model, kind, texels, levels);
    const pictures = model.faces.map((f) => {
        try { return painter.paint(f); }
        catch (e) { throw new Error(`${model.name}, part "${model.parts[f.part].name}": ${e.message}`, { cause: e }); }
    });
    rank(pictures);
    pictures.forEach(fill);
    return { pictures: pictures.filter((p) => p.index.some(Boolean)), levels, texels: painter.density, report, whole };
}
// The nearest level with everything that nobody sees: what carries a thing is often the face between the two.
function wholeOf(model, level) {
    const { pos, from } = soup(model.faces.filter((f) => isDrawn(f, level)));
    return { pos, part: Uint8Array.from(from, ([f]) => f.part), lines: from.map(([f]) => f.line) };
}
