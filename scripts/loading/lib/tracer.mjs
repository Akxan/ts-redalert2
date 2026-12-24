// Measures what every pixel of the picture shows. No colours here: they are chosen by hand-made rules in develop.mjs.
import { RAMP_OF, TONE_OF } from './meshes.mjs';
import { hash, noise2 } from './math.mjs';

/** Numbers per pixel and layer. */
export const F = { object: 0, surface: 1, tone: 2, u: 3, v: 4, nx: 5, ny: 6, nz: 7, depth: 8, key: 9, sky: 10, lamp: 11, cover: 15, skyX: 16, skyY: 17, x: 18, y: 19 };
export const STRIDE = 20;
/** Layer 0 = the surface that owns the pixel, 1 = the one behind its edge, 2 = what is mirrored in it. */
export const LAYERS = 3;

const GOLDEN = [0.7548776662466927, 0.5698402909980532];

/** The texel at a place, its corners rounded where two neighbours agree: enlarged pictures keep clean lines instead of blocks. */
function round(texels, across, u, v) {
    const x = u | 0, y = v | 0, i = y * across + x, me = texels[i], a = v - y < 0.5 ? texels[i - across] : texels[i + across], b = u - x < 0.5 ? texels[i - 1] : texels[i + 1];
    if (a !== b || a === me || a === undefined || b === undefined) {
        return me;
    }
    const c = v - y < 0.5 ? texels[i + across] : texels[i - across], d = u - x < 0.5 ? texels[i + 1] : texels[i - 1];
    return a !== c && b !== d && a ? a : me;
}

/** Everything the threads need, as plain arrays in shared memory. */
export class Stage {
    constructor({ width, height, camera, sun, lamps = [], samples, rays, meshes, instances, tree, film, plane }) {
        Object.assign(this, { width, height, camera, sun, lamps, samples, rays, meshes, instances, tree, film, plane });
        this.stack = new Int32Array(96);
        this.outer = new Int32Array(64);
        this.found = { t: 0, instance: -1, triangle: -1, u: 0, v: 0 };
        this.local = new Float64Array(6);
        const n = samples * samples;
        this.hits = Array.from({ length: n }, () => ({ instance: -1, triangle: 0, u: 0, v: 0, t: 0, surface: 0, tone: 0, index: 0, tu: 0, tv: 0, dx: 0, dy: 0 }));
        this.seed = 1;
    }

    random() {
        this.seed = (this.seed + 0x6d2b79f5) | 0;
        let t = Math.imul(this.seed ^ (this.seed >>> 15), this.seed | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    /** Nearest hit along a ray, or for `any` whether something is in the way. The `eye` sees no plane in front of the one that is measured, a `mirror` nothing that is too fine for it. */
    cast(ox, oy, oz, dx, dy, dz, far, any, eye, mirror) {
        const { bounds, child, item } = this.tree, { instances, outer, found } = this;
        const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
        found.t = far;
        found.instance = -1;
        let top = 0, node = 0;
        for (;;) {
            const n = node * 6;
            const ax = (bounds[n] - ox) * ix, bx = (bounds[n + 3] - ox) * ix, ay = (bounds[n + 1] - oy) * iy, by = (bounds[n + 4] - oy) * iy, az = (bounds[n + 2] - oz) * iz, bz = (bounds[n + 5] - oz) * iz;
            const near = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)), away = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
            if (near <= away && away >= 0 && near < found.t) {
                const i = item[node];
                if (i < 0) {
                    outer[top++] = child[node];
                    node++;
                    continue;
                }
                const thing = instances[i];
                if (any ? thing.casts : !thing.hidden && !(eye && thing.plane > this.plane) && !(mirror && thing.dull)) {
                    const m = thing.inverse, mesh = this.meshes[thing.mesh];
                    const lx = m[0] * ox + m[1] * oy + m[2] * oz + m[3], ly = m[4] * ox + m[5] * oy + m[6] * oz + m[7], lz = m[8] * ox + m[9] * oy + m[10] * oz + m[11];
                    const ex = m[0] * dx + m[1] * dy + m[2] * dz, ey = m[4] * dx + m[5] * dy + m[6] * dz, ez = m[8] * dx + m[9] * dy + m[10] * dz;
                    if (this.#walk(mesh, lx, ly, lz, ex, ey, ez, any)) {
                        found.instance = i;
                        if (any) {
                            return true;
                        }
                    }
                }
            }
            if (!top) {
                return found.instance >= 0;
            }
            node = outer[--top];
        }
    }

    #walk(mesh, ox, oy, oz, dx, dy, dz, any) {
        const { bounds, first, size, axis, data, order, uv, texels, across } = mesh, { stack, found } = this;
        const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
        let best = found.t, hit = false, top = 0, node = 0;
        for (;;) {
            const n = node * 6;
            let t0 = (bounds[n] - ox) * ix, t1 = (bounds[n + 3] - ox) * ix;
            let near = t0 < t1 ? t0 : t1, away = t0 < t1 ? t1 : t0;
            t0 = (bounds[n + 1] - oy) * iy;
            t1 = (bounds[n + 4] - oy) * iy;
            if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
            if (t0 > near) near = t0;
            if (t1 < away) away = t1;
            t0 = (bounds[n + 2] - oz) * iz;
            t1 = (bounds[n + 5] - oz) * iz;
            if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
            if (t0 > near) near = t0;
            if (t1 < away) away = t1;
            if (near <= away * 1.00001 + 1e-5 && away >= 0 && near < best) {
                const count = size[node];
                if (!count) {
                    const a = axis[node], back = (a === 0 ? dx : a === 1 ? dy : dz) < 0;
                    stack[top++] = back ? node + 1 : first[node];
                    node = back ? first[node] : node + 1;
                    continue;
                }
                for (let i = first[node], end = i + count; i < end; i++) {
                    const d = i * 9;
                    const ax = data[d + 3], ay = data[d + 4], az = data[d + 5], bx = data[d + 6], by = data[d + 7], bz = data[d + 8];
                    const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx;
                    const det = ax * px + ay * py + az * pz;
                    if (det > -1e-14 && det < 1e-14) continue;
                    const f = 1 / det, sx = ox - data[d], sy = oy - data[d + 1], sz = oz - data[d + 2];
                    const u = (sx * px + sy * py + sz * pz) * f;
                    if (u < -1e-6 || u > 1.000001) continue;
                    const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax;
                    const v = (dx * qx + dy * qy + dz * qz) * f;
                    if (v < -1e-6 || u + v > 1.000001) continue;
                    const t = (bx * qx + by * qy + bz * qz) * f;
                    if (t <= 1e-4 || t >= best) continue;
                    if (texels) {
                        const o = order[i] * 6, w = 1 - u - v;
                        if (texels[(uv[o + 1] * w + uv[o + 3] * u + uv[o + 5] * v | 0) * across + (uv[o] * w + uv[o + 2] * u + uv[o + 4] * v | 0)] === 0) continue;
                    }
                    best = t;
                    hit = true;
                    found.t = t;
                    found.triangle = order[i];
                    found.u = u;
                    found.v = v;
                    if (any) return true;
                }
            }
            if (!top) return hit;
            node = stack[--top];
        }
    }

    /** What lies at the hit: surface = ramp (models) or paint (shapes), its tone, its place. */
    #describe(hit) {
        const thing = this.instances[hit.instance], mesh = this.meshes[thing.mesh], o = hit.triangle * 6, w = 1 - hit.u - hit.v;
        hit.tu = mesh.uv[o] * w + mesh.uv[o + 2] * hit.u + mesh.uv[o + 4] * hit.v;
        hit.tv = mesh.uv[o + 1] * w + mesh.uv[o + 3] * hit.u + mesh.uv[o + 5] * hit.v;
        if (mesh.texels) {
            const index = thing.fine ? round(mesh.texels, mesh.across, hit.tu, hit.tv) : mesh.texels[(hit.tv | 0) * mesh.across + (hit.tu | 0)];
            hit.index = index;
            hit.surface = RAMP_OF[index] >= 254 ? index + 1000 : RAMP_OF[index];
            hit.tone = TONE_OF[index];
        }
        else {
            hit.surface = mesh.paint[hit.triangle];
            hit.tone = 0;
            hit.index = 0;
        }
    }

    #normal(hit, out) {
        const thing = this.instances[hit.instance], mesh = this.meshes[thing.mesh], o = hit.triangle * 9, w = 1 - hit.u - hit.v, N = mesh.normals, m = thing.matrix;
        const x = N[o] * w + N[o + 3] * hit.u + N[o + 6] * hit.v, y = N[o + 1] * w + N[o + 4] * hit.u + N[o + 7] * hit.v, z = N[o + 2] * w + N[o + 5] * hit.u + N[o + 8] * hit.v;
        const a = m[0] * x + m[1] * y + m[2] * z, b = m[4] * x + m[5] * y + m[6] * z, c = m[8] * x + m[9] * y + m[10] * z, l = Math.hypot(a, b, c) || 1;
        out[0] = a / l;
        out[1] = b / l;
        out[2] = c / l;
    }

    /** Light at a point: sun, open sky and the lamps of every channel, added to `sum`. */
    #lit(px, py, pz, n, reach, sum) {
        const { sun, rays, lamps } = this;
        const e = 0.004 + reach * 0.0012, ox = px + n[0] * e, oy = py + n[1] * e, oz = pz + n[2] * e;
        const facing = n[0] * sun.to[0] + n[1] * sun.to[1] + n[2] * sun.to[2];
        if (facing > 0) {
            const a = this.random() * 6.2832, r = Math.sqrt(this.random()) * sun.soft;
            const dx = sun.to[0] + (sun.side[0] * Math.cos(a) + sun.up[0] * Math.sin(a)) * r, dy = sun.to[1] + (sun.side[1] * Math.cos(a) + sun.up[1] * Math.sin(a)) * r, dz = sun.to[2] + (sun.side[2] * Math.cos(a) + sun.up[2] * Math.sin(a)) * r;
            if (!this.cast(ox, oy, oz, dx, dy, dz, 1e5, true)) {
                sum[0] += facing;
            }
        }
        // Tangent frame for rays over the half ball, more of them near the normal.
        const s = n[2] >= 0 ? 1 : -1, a = -1 / (s + n[2]), b = n[0] * n[1] * a;
        const tx = 1 + s * n[0] * n[0] * a, ty = s * b, tz = -s * n[0], bx = b, by = s + n[1] * n[1] * a, bz = -n[1];
        let open = 0;
        for (let i = 0; i < rays; i++) {
            const w = (i + this.random()) / rays, r = Math.sqrt(w), f = this.random() * 6.2832, x = Math.cos(f) * r, y = Math.sin(f) * r, z = Math.sqrt(1 - w);
            const dx = tx * x + bx * y + n[0] * z, dy = ty * x + by * y + n[1] * z, dz = tz * x + bz * y + n[2] * z;
            if (this.cast(ox, oy, oz, dx, dy, dz, reach, false)) {
                const k = this.found.t / reach;
                open += k * k;
            }
            else {
                open += 1;
            }
        }
        sum[1] += open / rays;
        for (const lamp of lamps) {
            const dx = lamp.at[0] - px, dy = lamp.at[1] - py, dz = lamp.at[2] - pz, d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > lamp.reach * lamp.reach) {
                continue;
            }
            const d = Math.sqrt(d2), facing2 = (n[0] * dx + n[1] * dy + n[2] * dz) / d + (lamp.wrap ?? 0);
            if (facing2 <= 0) {
                continue;
            }
            const edge = 1 - d2 / (lamp.reach * lamp.reach), power = (lamp.power * edge * edge * facing2 / (1 + (lamp.wrap ?? 0))) / (1 + d2 / (lamp.near * lamp.near));
            if (power < 0.004) {
                continue;
            }
            const j = lamp.size ?? 0.2, qx = dx + (this.random() - 0.5) * j, qy = dy + (this.random() - 0.5) * j, qz = dz + (this.random() - 0.5) * j;
            if (lamp.shadow === false || !this.cast(ox, oy, oz, qx, qy, qz, 0.96, true)) {
                sum[2 + lamp.channel] += power;
            }
        }
    }

    pixel(x, y) {
        const { camera, samples, hits, found, film, instances, width } = this, count = samples * samples, f = camera.focus;
        this.seed = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) | 0;
        const groups = [];
        let open = 0;
        for (let s = 0; s < count; s++) {
            const jx = ((s % samples) + 0.5 + (hash(x, y, s) - 0.5) * 0.7) / samples, jy = (Math.floor(s / samples) + 0.5 + (hash(x, y, s + 99) - 0.5) * 0.7) / samples;
            const dx = (x + jx - camera.x) / f, dy = (camera.horizon - (y + jy)) / f, hit = hits[s];
            hit.instance = -1;
            if (!this.cast(camera.side ?? 0, camera.eye, 0, dx, dy, -1, 1e6, false, true) || instances[found.instance].plane !== this.plane) {
                open++;
                continue;
            }
            hit.instance = found.instance;
            hit.triangle = found.triangle;
            hit.u = found.u;
            hit.v = found.v;
            hit.t = found.t;
            hit.dx = dx;
            hit.dy = dy;
            this.#describe(hit);
            const key = hit.instance * 4096 + hit.surface;
            let group = groups.find((g) => g.key === key);
            if (!group) {
                const thing = instances[hit.instance];
                groups.push(group = { key, weight: 0, members: [], each: thing.weight * (hit.surface >= 1000 ? 1.7 : 1) });
            }
            group.members.push(s);
            group.weight += group.each;
        }
        if (open) {
            groups.push({ key: -1, weight: open, members: [], cover: open / count });
        }
        // Surfaces of one object stand together against another object or the sky.
        groups.sort((a, b) => b.weight - a.weight);
        const at = (y * width + x) * STRIDE * LAYERS;
        film.fill(0, at, at + STRIDE * LAYERS);
        const [first, second] = groups;
        this.#record(first, at, x, y, count, true);
        if (second) {
            this.#record(second, at + STRIDE, x, y, count, false);
        }
    }

    #record(group, at, x, y, count, main) {
        const { film, hits, camera } = this;
        film[at + F.skyX] = x;
        film[at + F.skyY] = y;
        if (group.key < 0) {
            film[at + F.object] = 0;
            film[at + F.cover] = group.cover;
            film[at + F.depth] = 1e6;
            return;
        }
        const { members } = group, middle = hits[members[members.length >> 1]], thing = this.instances[middle.instance], mesh = this.meshes[thing.mesh];
        const n = [0, 0, 0], all = [0, 0, 0], sum = [0, 0, 0, 0, 0, 0];
        let depth = 0, tone = 0;
        for (const s of members) {
            depth += hits[s].t;
            tone += hits[s].tone;
        }
        depth /= members.length;
        tone /= members.length;
        if (mesh.texels && (depth / camera.focus) * (16 / thing.scale) < 1.7) {
            // Close enough to see single texels: the most common one wins, so that seams stay crisp.
            const votes = new Map();
            for (const s of members) {
                const t = hits[s].tone;
                votes.set(t, (votes.get(t) ?? 0) + 1 + Math.abs(t - tone) * 0.16);
            }
            tone = [...votes].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
        }
        const lights = main ? Math.min(members.length, Math.max(2, this.samples)) : Math.min(members.length, 2);
        for (let i = 0; i < lights; i++) {
            const hit = hits[members[Math.floor(((i + 0.5) / lights) * members.length)]];
            this.#normal(hit, n);
            const { dx, dy } = hit;
            if (n[0] * dx + n[1] * dy - n[2] > 0.02) {
                n[0] = -n[0];
                n[1] = -n[1];
                n[2] = -n[2];
            }
            all[0] += n[0];
            all[1] += n[1];
            all[2] += n[2];
            this.#lit((camera.side ?? 0) + dx * hit.t, camera.eye + dy * hit.t, -hit.t, n, thing.reach, sum);
        }
        const l = Math.hypot(...all) || 1;
        film[at + F.object] = middle.instance + 1;
        film[at + F.surface] = middle.surface;
        film[at + F.tone] = tone;
        film[at + F.u] = middle.tu;
        film[at + F.v] = middle.tv;
        film[at + F.nx] = all[0] / l;
        film[at + F.ny] = all[1] / l;
        film[at + F.nz] = all[2] / l;
        film[at + F.depth] = depth;
        film[at + F.key] = sum[0] / lights;
        film[at + F.sky] = sum[1] / lights;
        for (let i = 0; i < 4; i++) {
            film[at + F.lamp + i] = sum[2 + i] / lights;
        }
        film[at + F.cover] = members.length / count;
        const px = (camera.side ?? 0) + middle.dx * middle.t, py = camera.eye + middle.dy * middle.t;
        film[at + F.x] = px;
        film[at + F.y] = py;
        if (main && !mesh.texels && mesh.mirror?.[middle.surface]) {
            this.#mirror(at, x, y, px, py, -middle.t, mesh.mirror[middle.surface]);
        }
    }

    /** Follows the ray that the rippled water throws back. */
    #mirror(at, x, y, px, py, pz, { ripple, long, wide }) {
        const { film, camera, found } = this, to = at + STRIDE * 2;
        // Long level dashes, as rippled water looks from far away.
        const length = long * (1.2 - Math.min(0.9, -pz / wide)), bend = noise2(x / 90, y / 9, 11) * 3, h = noise2(x / length, y * 0.62 + bend, 3) * 0.75 + noise2(x / length * 2.3, y * 0.9 + bend, 8) * 0.4;
        const nx = noise2(x / length * 0.7, y * 0.4, 5) * ripple * 0.25, nz = h * ripple, l = Math.hypot(nx, 1, nz), n = [nx / l, 1 / l, nz / l];
        const dx = (x + 0.5 - camera.x) / camera.focus, dy = (camera.horizon - (y + 0.5)) / camera.focus, k = 2 * (n[0] * dx + n[1] * dy - n[2]);
        const rx = dx - n[0] * k, ry = Math.max(0.0015, dy - n[1] * k), rz = -1 - n[2] * k;
        film[at + F.nx] = n[0];
        film[at + F.ny] = n[1];
        film[at + F.nz] = n[2];
        film[to + F.skyX] = camera.x + (rx / Math.max(0.05, -rz)) * camera.focus;
        film[to + F.skyY] = camera.horizon - (ry / Math.max(0.05, -rz)) * camera.focus;
        film[to + F.cover] = 1;
        if (!this.cast(px, py + 0.02, pz, rx, ry, rz, 1e6, false, false, true)) {
            film[to + F.depth] = 1e6;
            return;
        }
        const hit = { ...found, tu: 0, tv: 0, surface: 0, tone: 0, index: 0 }, thing = this.instances[hit.instance], sum = [0, 0, 0, 0, 0, 0], m = [0, 0, 0];
        this.#describe(hit);
        this.#normal(hit, m);
        if (m[0] * rx + m[1] * ry + m[2] * rz > 0) {
            m[0] = -m[0];
            m[1] = -m[1];
            m[2] = -m[2];
        }
        const times = 5;
        for (let i = 0; i < times; i++) {
            this.#lit(px + rx * hit.t, py + ry * hit.t, pz + rz * hit.t, m, thing.reach, sum);
        }
        film[to + F.object] = hit.instance + 1;
        film[to + F.surface] = hit.surface;
        film[to + F.tone] = hit.tone;
        film[to + F.u] = hit.tu;
        film[to + F.v] = hit.tv;
        film[to + F.nx] = m[0];
        film[to + F.ny] = m[1];
        film[to + F.nz] = m[2];
        film[to + F.depth] = -pz + hit.t;
        film[to + F.key] = sum[0] / times;
        film[to + F.sky] = sum[1] / times;
        for (let i = 0; i < 4; i++) {
            film[to + F.lamp + i] = sum[2 + i] / times;
        }
        film[to + F.x] = px + rx * hit.t;
        film[to + F.y] = py + ry * hit.t;
    }
}
