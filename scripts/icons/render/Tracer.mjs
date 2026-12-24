import { Bvh } from './Bvh.mjs';
import { DEGREE, clamp, cross, normalize, smooth, toLinear } from './math.mjs';

const FAR = 1e7;
/** What a pixel shows, see `Film.kind`. */
export const SKY = 0;
export const STAGE = 1;
export const HERO = 2;
export const EFFECT = 3;

/** Everything the tracer measures per pixel, developed into a picture afterwards. */
class Film {
    constructor(width, height) {
        const n = width * height;
        this.width = width;
        this.height = height;
        /** Light that is final: sun, highlights, sky, haze. */
        this.direct = new Float32Array(n * 3);
        /** Light from all around, still without the colour of the surface. */
        this.ambient = new Float32Array(n * 3);
        this.albedo = new Float32Array(n * 3);
        /** Light of lamps, fire and bolts, which also blooms. */
        this.glow = new Float32Array(n * 3);
        this.hero = new Float32Array(n);
        this.kind = new Uint8Array(n);
        this.normal = new Float32Array(n * 3);
        this.point = new Float32Array(n * 3);
        this.depth = new Float32Array(n);
        this.surface = new Int32Array(n);
    }
}

export class Camera {
    /**
     * Looks at the model from `yaw` (degrees, 0 = from +x, 90 = from +y) and `pitch` (degrees above the ground).
     * `fit` = [left, top, right, bottom], share of the picture the points have to fill, from the upper left corner.
     */
    constructor(points, { yaw = 35, pitch = 14, fov = 30, roll = 0, fit = [0.06, 0.06, 0.94, 0.86], aspect = 1.25, zoom = 1, shift = [0, 0] }) {
        const a = yaw * DEGREE, b = pitch * DEGREE;
        const back = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
        let right = normalize(cross([0, 0, 1], back));
        let up = cross(back, right);
        const c = Math.cos(roll * DEGREE), s = Math.sin(roll * DEGREE);
        [right, up] = [right.map((v, i) => v * c + up[i] * s), up.map((v, i) => v * c - right[i] * s)];
        this.forward = back.map((v) => -v);
        this.right = right;
        this.up = up;
        this.yaw = yaw;
        this.halfHeight = Math.tan((fov / 2) * DEGREE);
        this.halfWidth = this.halfHeight * aspect;
        const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < points.length; i++) {
            low[i % 3] = Math.min(low[i % 3], points[i]);
            high[i % 3] = Math.max(high[i % 3], points[i]);
        }
        const target = low.map((v, i) => (v + high[i]) / 2);
        const size = Math.hypot(...high.map((v, i) => v - low[i]));
        const share = [fit[2] - fit[0], fit[3] - fit[1]];
        let near = size * 0.3, far = size * 60;
        let box;
        for (let i = 0; i < 40; i++) {
            const middle = Math.sqrt(near * far);
            this.eye = target.map((v, k) => v + back[k] * middle);
            box = this.#outline(points);
            const fits = box && (box[2] - box[0]) / 2 <= share[0] && (box[3] - box[1]) / 2 <= share[1];
            if (fits) {
                far = middle;
            }
            else {
                near = middle;
            }
        }
        this.eye = target.map((v, k) => v + back[k] * far * (1 / zoom));
        box = this.#outline(points);
        this.size = size;
        // Moves the picture on the film, so the perspective stays that of the middle.
        this.shiftX = (box[0] + box[2]) / 2 - (fit[0] + fit[2] - 1) - shift[0] * 2;
        this.shiftY = (box[1] + box[3]) / 2 - (1 - fit[1] - fit[3]) - shift[1] * 2;
    }

    /** Position on the film, -1..1 from left to right and from bottom to top, and the distance. */
    project(point) {
        const d = [point[0] - this.eye[0], point[1] - this.eye[1], point[2] - this.eye[2]];
        const depth = d[0] * this.forward[0] + d[1] * this.forward[1] + d[2] * this.forward[2];
        const x = (d[0] * this.right[0] + d[1] * this.right[1] + d[2] * this.right[2]) / depth / this.halfWidth;
        const y = (d[0] * this.up[0] + d[1] * this.up[1] + d[2] * this.up[2]) / depth / this.halfHeight;
        return [x - (this.shiftX ?? 0), y - (this.shiftY ?? 0), depth];
    }

    #outline(points) {
        const box = [Infinity, Infinity, -Infinity, -Infinity];
        this.shiftX = 0;
        this.shiftY = 0;
        for (let i = 0; i < points.length; i += 3) {
            const [x, y, depth] = this.project([points[i], points[i + 1], points[i + 2]]);
            if (depth <= 0) {
                return undefined;
            }
            box[0] = Math.min(box[0], x);
            box[1] = Math.min(box[1], y);
            box[2] = Math.max(box[2], x);
            box[3] = Math.max(box[3], y);
        }
        return box;
    }
}

/** Even points in a square that do not repeat (R2 sequence). */
const spread = (i, seed) => {
    const x = 0.5 + 0.7548776662466927 * i + seed;
    const y = 0.5 + 0.5698402909980532 * i + seed * 1.7;
    return [x - Math.floor(x), y - Math.floor(y)];
};

/** Draws an `IconScene`: sun with shadow, light from the sky and from neighbouring surfaces, reflections. */
export class Tracer {
    constructor(scene) {
        this.scene = scene;
        const layers = scene.layers.filter((layer) => layer.model.mat.length);
        const count = layers.reduce((sum, layer) => sum + layer.model.mat.length, 0);
        const positions = new Float32Array(count * 9);
        this.normals = new Float32Array(count * 9);
        this.uvs = new Float32Array(count * 6);
        this.sizes = new Float32Array(count * 2);
        this.materialOf = new Int32Array(count);
        this.kindOf = new Uint8Array(count);
        this.materials = [];
        this.seeds = [];
        const ghosts = new Uint8Array(count);
        let at = 0;
        for (const { model, kind } of layers) {
            const first = this.materials.length;
            positions.set(model.pos, at * 9);
            this.normals.set(model.nrm, at * 9);
            this.uvs.set(model.uv, at * 6);
            this.sizes.set(model.size, at * 2);
            for (let i = 0; i < model.mat.length; i++) {
                this.materialOf[at + i] = first + model.mat[i];
                this.kindOf[at + i] = kind;
                ghosts[at + i] = model.mats[model.mat[i]].noShadow ? 1 : 0;
            }
            model.mats.forEach((material, i) => {
                this.materials.push(material);
                this.seeds.push(model.seed + i * 131);
            });
            at += model.mat.length;
        }
        this.positions = positions;
        this.bvh = new Bvh(positions, ghosts);
        /** Mean colour of every triangle, filled when light bounces off it for the first time. */
        this.tones = new Float32Array(count * 3).fill(-1);
        this.paint = { r: 0, g: 0, b: 0, house: false, gloss: 0, emit: 0, mirror: 0, nx: 0, ny: 0, nz: 0, footprint: 0 };
        this.color = new Float32Array(3);
    }

    render(width, height, samples, rays) {
        const film = new Film(width, height);
        const { scene, bvh, paint, color } = this;
        const { camera, light, sky } = scene;
        const { eye, forward, right, up, halfWidth, halfHeight, shiftX, shiftY } = camera;
        const sun = light.direction, sunColor = light.sun, rim = light.rim, rimColor = light.rimColor;
        const pixel = (halfHeight * 2) / height;
        const sunRight = normalize(cross(Math.abs(sun[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], sun)), sunUp = cross(sun, sunRight);
        const seen = [0, 0, 0];
        const share = 1 / samples;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = y * width + x, q = p * 3;
                const seed = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) / 4294967296;
                let heroes = 0;
                for (let s = 0; s < samples; s++) {
                    const [jx, jy] = s === 0 ? [0.5, 0.5] : spread(s, seed);
                    const fx = ((((x + jx) / width) * 2 - 1) + shiftX) * halfWidth, fy = ((1 - ((y + jy) / height) * 2) + shiftY) * halfHeight;
                    let dx = forward[0] + right[0] * fx + up[0] * fy, dy = forward[1] + right[1] * fx + up[1] * fy, dz = forward[2] + right[2] * fx + up[2] * fy;
                    const stretch = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
                    dx *= stretch;
                    dy *= stretch;
                    dz *= stretch;
                    if (!bvh.hit(eye[0], eye[1], eye[2], dx, dy, dz, FAR)) {
                        sky.color(dx, dy, dz, seen);
                        for (let c = 0; c < 3; c++) {
                            film.direct[q + c] += seen[c] * share;
                        }
                        if (s === 0) {
                            film.depth[p] = FAR;
                        }
                        continue;
                    }
                    const { t, triangle } = bvh;
                    const px = eye[0] + dx * t, py = eye[1] + dy * t, pz = eye[2] + dz * t;
                    this.#shade(triangle, bvh.u, bvh.v, px, py, pz, dx, dy, dz, t * pixel);
                    const nx = paint.nx, ny = paint.ny, nz = paint.nz;
                    const kind = this.kindOf[triangle];
                    if (kind !== STAGE) {
                        heroes++;
                    }
                    if (s === 0) {
                        film.kind[p] = kind;
                        film.depth[p] = t;
                        film.surface[p] = this.materialOf[triangle];
                        film.normal[q] = nx;
                        film.normal[q + 1] = ny;
                        film.normal[q + 2] = nz;
                        film.point[q] = px;
                        film.point[q + 1] = py;
                        film.point[q + 2] = pz;
                    }
                    const [r0, r1] = spread(s, seed * 3.1 + 0.37);
                    const lift = 0.02 + t * 1e-4;
                    // Leaves let light through, the rays start on the side of the sun.
                    const through = this.leaf && this.gx * sun[0] + this.gy * sun[1] + this.gz * sun[2] < 0 ? -lift : lift;
                    const ox = px + this.gx * through, oy = py + this.gy * through, oz = pz + this.gz * through;
                    // Sun, a small disc: shadows get softer with the distance.
                    let facing = nx * sun[0] + ny * sun[1] + nz * sun[2];
                    let lit = 0;
                    if (facing > 0 && (this.leaf || this.gx * sun[0] + this.gy * sun[1] + this.gz * sun[2] > 0)) {
                        const radius = Math.sqrt(r0) * light.size, turn = r1 * 6.2831853;
                        const a = Math.cos(turn) * radius, b = Math.sin(turn) * radius;
                        if (!bvh.blocked(ox, oy, oz, sun[0] + sunRight[0] * a + sunUp[0] * b, sun[1] + sunRight[1] * a + sunUp[1] * b, sun[2] + sunRight[2] * a + sunUp[2] * b, FAR)) {
                            lit = 1;
                        }
                    }
                    // Light in clear steps, softened a little.
                    facing = facing > 0 ? facing * 0.6 + 0.4 * (smooth(0.02, 0.1, facing) * 0.34 + smooth(0.34, 0.44, facing) * 0.3 + smooth(0.68, 0.78, facing) * 0.36) : 0;
                    const edge = nx * rim[0] + ny * rim[1] + nz * rim[2];
                    const back = edge > 0 ? edge * edge : 0;
                    const haze = scene.haze(t, pz);
                    const clear = (1 - haze) * share;
                    const glare = paint.gloss > 0 && lit ? this.#highlight(dx, dy, dz, sun, paint.gloss) : 0;
                    const lamps = this.#lamps(ox, oy, oz, nx, ny, nz);
                    for (let c = 0; c < 3; c++) {
                        film.direct[q + c] += (color[c] * (sunColor[c] * facing * lit + rimColor[c] * back + lamps[c]) + sunColor[c] * glare) * (1 - paint.emit) * clear + scene.hazeColor[c] * haze * share;
                        film.albedo[q + c] += color[c] * (1 - paint.emit) * clear;
                        film.glow[q + c] += color[c] * paint.emit * light.lamp * clear;
                    }
                    if (paint.mirror > 0) {
                        this.#mirror(ox, oy, oz, dx, dy, dz, nx, ny, nz, seen);
                        for (let c = 0; c < 3; c++) {
                            film.direct[q + c] += seen[c] * clear;
                        }
                    }
                    if (paint.emit < 1) {
                        this.#around(film.ambient, q, ox, oy, oz, nx, ny, nz, rays, s, samples, seed);
                    }
                }
                film.hero[p] = heroes * share;
            }
        }
        return film;
    }

    /** Colour and normal of a surface, written to `paint` and `color`. */
    #shade(triangle, u, v, x, y, z, dx, dy, dz, footprint) {
        const { positions: P, normals: N, uvs: U, sizes, paint: o, color } = this;
        const n = triangle * 9, k = triangle * 6, w = 1 - u - v;
        let nx = w * N[n] + u * N[n + 3] + v * N[n + 6], ny = w * N[n + 1] + u * N[n + 4] + v * N[n + 7], nz = w * N[n + 2] + u * N[n + 5] + v * N[n + 8];
        let l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        nx *= l;
        ny *= l;
        nz *= l;
        const ax = P[n + 3] - P[n], ay = P[n + 4] - P[n + 1], az = P[n + 5] - P[n + 2], bx = P[n + 6] - P[n], by = P[n + 7] - P[n + 1], bz = P[n + 8] - P[n + 2];
        let gx = ay * bz - az * by, gy = az * bx - ax * bz, gz = ax * by - ay * bx;
        l = 1 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1);
        if (gx * dx + gy * dy + gz * dz > 0) {
            l = -l;
        }
        gx *= l;
        gy *= l;
        gz *= l;
        const m = this.materialOf[triangle], material = this.materials[m];
        // Towards the viewer, whatever the order of the corners. Leaves are lit like the ground they grow on.
        if (nx * gx + ny * gy + nz * gz < 0 && !material.leaf) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
        }
        this.gx = gx;
        this.gy = gy;
        this.gz = gz;
        this.leaf = material.leaf;
        o.house = false;
        o.gloss = 0;
        o.emit = 0;
        o.mirror = 0;
        o.nx = nx;
        o.ny = ny;
        o.nz = nz;
        o.footprint = footprint;
        material.shade(o, w * U[k] + u * U[k + 2] + v * U[k + 4], w * U[k + 1] + u * U[k + 3] + v * U[k + 5], sizes[triangle * 2], sizes[triangle * 2 + 1], x, y, z, this.seeds[m]);
        if (o.house) {
            const team = this.scene.team, b = o.r / 205;
            const deep = clamp(1 - b), high = clamp(b - 1);
            const tone = b * b;
            color[0] = (team.color[0] * (1 - deep) + team.dark[0] * deep) * tone * (1 - high) + team.light[0] * high;
            color[1] = (team.color[1] * (1 - deep) + team.dark[1] * deep) * tone * (1 - high) + team.light[1] * high;
            color[2] = (team.color[2] * (1 - deep) + team.dark[2] * deep) * tone * (1 - high) + team.light[2] * high;
        }
        else {
            color[0] = toLinear(o.r);
            color[1] = toLinear(o.g);
            color[2] = toLinear(o.b);
        }
        if (o.gloss > 0.5 && !o.mirror) {
            o.mirror = (o.gloss - 0.4) * 0.6;
        }
    }

    #highlight(dx, dy, dz, sun, gloss) {
        const { nx, ny, nz } = this.paint;
        const hx = sun[0] - dx, hy = sun[1] - dy, hz = sun[2] - dz;
        const e = (nx * hx + ny * hy + nz * hz) / Math.sqrt(hx * hx + hy * hy + hz * hz);
        return e > 0 ? e ** (24 + gloss * 60) * gloss * 1.6 : 0;
    }

    /** Point lights: muzzle flashes, fires, coils. */
    #lamps(x, y, z, nx, ny, nz) {
        const sum = [0, 0, 0];
        for (const lamp of this.scene.lamps) {
            let dx = lamp.at[0] - x, dy = lamp.at[1] - y, dz = lamp.at[2] - z;
            const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (far > lamp.reach) {
                continue;
            }
            dx /= far;
            dy /= far;
            dz /= far;
            const facing = nx * dx + ny * dy + nz * dz;
            if (facing <= 0 || this.bvh.blocked(x, y, z, dx, dy, dz, far - lamp.radius)) {
                continue;
            }
            const near = 1 - far / lamp.reach;
            const k = (facing * near * near) / (0.15 + (far / lamp.reach) * 2);
            sum[0] += lamp.color[0] * k;
            sum[1] += lamp.color[1] * k;
            sum[2] += lamp.color[2] * k;
        }
        return sum;
    }

    #mirror(x, y, z, dx, dy, dz, nx, ny, nz, out) {
        const mirror = this.paint.mirror;
        const c = dx * nx + dy * ny + dz * nz;
        let rx = dx - 2 * c * nx, ry = dy - 2 * c * ny, rz = dz - 2 * c * nz;
        if (rx * this.gx + ry * this.gy + rz * this.gz < 0.01) {
            rx += this.gx * 0.1;
            ry += this.gy * 0.1;
            rz += this.gz * 0.1;
        }
        const strength = mirror + (1 - mirror) * (1 - Math.min(1, -c)) ** 5 * Math.min(1, mirror * 4);
        if (this.bvh.hit(x, y, z, rx, ry, rz, FAR)) {
            this.#bounce(this.bvh.triangle, out);
        }
        else {
            this.scene.sky.color(rx, ry, rz, out);
        }
        out[0] *= strength;
        out[1] *= strength;
        out[2] *= strength;
    }

    /** Light from the whole half space above a surface. */
    #around(film, q, x, y, z, nx, ny, nz, rays, sample, samples, seed) {
        const { bvh, scene } = this;
        const got = [0, 0, 0], out = [0, 0, 0];
        // Any two directions across the normal.
        let ax = nz > 0.8 || nz < -0.8 ? 1 : 0, ay = 0, az = ax ? 0 : 1;
        let bx = ay * nz - az * ny, by = az * nx - ax * nz, bz = ax * ny - ay * nx;
        const l = 1 / Math.sqrt(bx * bx + by * by + bz * bz);
        bx *= l;
        by *= l;
        bz *= l;
        ax = ny * bz - nz * by;
        ay = nz * bx - nx * bz;
        az = nx * by - ny * bx;
        const reach = scene.shadeReach;
        for (let i = 0; i < rays; i++) {
            const [r0, r1] = spread(sample * rays + i, seed * 7.7 + 0.11);
            const radius = Math.sqrt(r0), turn = r1 * 6.2831853, h = Math.sqrt(1 - r0);
            const c = Math.cos(turn) * radius, s = Math.sin(turn) * radius;
            const dx = ax * c + bx * s + nx * h, dy = ay * c + by * s + ny * h, dz = az * c + bz * s + nz * h;
            if (!this.leaf && dx * this.gx + dy * this.gy + dz * this.gz <= 0) {
                continue;
            }
            if (bvh.hit(x, y, z, dx, dy, dz, reach)) {
                this.#bounce(bvh.triangle, out);
            }
            else {
                scene.sky.light(dx, dy, dz, out);
            }
            got[0] += out[0];
            got[1] += out[1];
            got[2] += out[2];
        }
        const k = 1 / (rays * samples);
        film[q] += got[0] * k;
        film[q + 1] += got[1] * k;
        film[q + 2] += got[2] * k;
    }

    /** What a surface sends back, roughly: its mean colour under half shade. */
    #bounce(triangle, out) {
        const { tones, normals: N, scene } = this;
        const k = triangle * 3;
        if (tones[k] < 0) {
            const P = this.positions, n = triangle * 9;
            const { nx, ny, nz, gloss, emit, mirror, house, footprint, r, g, b } = this.paint;
            const kept = [this.gx, this.gy, this.gz, ...this.color], leaf = this.leaf;
            this.#shade(triangle, 1 / 3, 1 / 3, (P[n] + P[n + 3] + P[n + 6]) / 3, (P[n + 1] + P[n + 4] + P[n + 7]) / 3, (P[n + 2] + P[n + 5] + P[n + 8]) / 3, 0, 0, -1, 10);
            const glow = 1 + this.paint.emit * 5;
            tones[k] = this.color[0] * glow;
            tones[k + 1] = this.color[1] * glow;
            tones[k + 2] = this.color[2] * glow;
            Object.assign(this.paint, { nx, ny, nz, gloss, emit, mirror, house, footprint, r, g, b });
            [this.gx, this.gy, this.gz] = kept;
            this.leaf = leaf;
            this.color.set(kept.slice(3));
        }
        const { light } = scene, sun = light.direction, n = triangle * 9;
        const facing = Math.abs(N[n] * sun[0] + N[n + 1] * sun[1] + N[n + 2] * sun[2]) * 0.35;
        for (let c = 0; c < 3; c++) {
            out[c] = tones[k + c] * (light.sun[c] * facing + light.ambient[c] * 0.5);
        }
    }
}
