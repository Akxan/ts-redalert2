import { noise3 } from './Model.mjs';

const { abs, hypot, max, min, sqrt } = Math;
const BLOCK = 8;
/** Union that rounds the seam between two shapes over a width of `k`. */
const melt = (a, b, k) => {
    if (k <= 0) {
        return min(a, b);
    }
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - h * h * k * 0.25;
};

/**
 * Bodies made of simple shapes that melt into each other. They are described by their distance to a point and turned
 * into a net of triangles; which material a point has is asked again when it is drawn, so borders between colours
 * are sharp however coarse the net is. Materials get the coordinates of the frame the shape was made in.
 */
export class Sculpt {
    constructor() {
        this.shapes = [];
        this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
        this.stack = [];
    }

    push() {
        this.stack.push(this.m);
        return this;
    }

    pop() {
        this.m = this.stack.pop();
        return this;
    }

    #mul(b) {
        const a = this.m, o = new Array(12);
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
                o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
            }
        }
        this.m = o;
        return this;
    }

    move(x, y, z) {
        return this.#mul([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
    }

    rotX(a) {
        const c = Math.cos(a), s = Math.sin(a);
        return this.#mul([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]);
    }

    rotY(a) {
        const c = Math.cos(a), s = Math.sin(a);
        return this.#mul([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]);
    }

    rotZ(a) {
        const c = Math.cos(a), s = Math.sin(a);
        return this.#mul([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]);
    }

    /** Frame with x along `dir`, z as close to `up` as possible. */
    aim([ax, ay, az], dir, up = [0, 0, 1]) {
        const l = hypot(...dir), x = dir.map((v) => v / l);
        let y = [up[1] * x[2] - up[2] * x[1], up[2] * x[0] - up[0] * x[2], up[0] * x[1] - up[1] * x[0]];
        const n = hypot(...y) || 1;
        y = y.map((v) => v / n);
        const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
        return this.#mul([x[0], y[0], z[0], ax, x[1], y[1], z[1], ay, x[2], y[2], z[2], az]);
    }

    /** Point of the present frame in the frame of the whole sculpture. */
    out([x, y, z]) {
        const { m } = this;
        return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
    }

    /**
     * `distance(x, y, z)` in the present frame, `reach` = radius around `center` that holds the shape.
     * `k` = how softly it melts into what is there, `cut` takes it away instead, `wrinkle` = [depth, scale] of folds.
     */
    add(distance, center, reach, material, { k = 0.6, cut = false, wrinkle } = {}) {
        const { m } = this, c = this.out(center);
        const local = [m[0], m[4], m[8], -(m[0] * m[3] + m[4] * m[7] + m[8] * m[11]), m[1], m[5], m[9], -(m[1] * m[3] + m[5] * m[7] + m[9] * m[11]), m[2], m[6], m[10], -(m[2] * m[3] + m[6] * m[7] + m[10] * m[11])];
        const f = wrinkle ? (x, y, z) => distance(x, y, z) + (noise3(x * wrinkle[1], y * wrinkle[1], z * wrinkle[1] * 1.7) - 0.5) * wrinkle[0] : distance;
        this.shapes.push({ f, local, center: c, reach: reach + (wrinkle?.[0] ?? 0), material, k, cut });
        return this;
    }

    ball(center, radius, material, options) {
        const [cx, cy, cz] = center, [a, b, c] = Array.isArray(radius) ? radius : [radius, radius, radius];
        if (a === b && b === c) {
            return this.add((x, y, z) => hypot(x - cx, y - cy, z - cz) - a, center, a, material, options);
        }
        const least = min(a, b, c);
        return this.add((x, y, z) => {
            const X = x - cx, Y = y - cy, Z = z - cz, q = hypot(X / a, Y / b, Z / c);
            const g = hypot(X / (a * a), Y / (b * b), Z / (c * c));
            return g < 1e-6 ? -least : (q * (q - 1)) / g;
        }, center, max(a, b, c), material, options);
    }

    /** Round bar from `a` to `b` with a radius at each end. */
    limb(a, b, ra, rb, material, options) {
        const d = b.map((v, i) => v - a[i]), l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-6;
        return this.add((x, y, z) => {
            const X = x - a[0], Y = y - a[1], Z = z - a[2], t = min(1, max(0, (X * d[0] + Y * d[1] + Z * d[2]) / l2));
            return hypot(X - d[0] * t, Y - d[1] * t, Z - d[2] * t) - ra + (ra - rb) * t;
        }, a.map((v, i) => (v + b[i]) / 2), sqrt(l2) / 2 + max(ra, rb), material, options);
    }

    /** Bars through points [x, y, z, radius]. */
    path(points, material, options) {
        for (let i = 1; i < points.length; i++) {
            this.limb(points[i - 1].slice(0, 3), points[i].slice(0, 3), points[i - 1][3], points[i][3], material, i > 1 ? { ...options, k: max(options?.k ?? 0.6, points[i][3] * 0.6) } : options);
        }
        return this;
    }

    /** Box with rounded edges; `half` = half its size. */
    box(center, half, round, material, options) {
        const [cx, cy, cz] = center, [a, b, c] = half.map((v) => max(0.01, v - round));
        return this.add((x, y, z) => {
            const X = abs(x - cx) - a, Y = abs(y - cy) - b, Z = abs(z - cz) - c;
            return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - round;
        }, center, hypot(...half), material, options);
    }

    /** Ring around the z axis of the present frame, `flat` presses it down. */
    ring(center, radius, thick, material, { squash = 1, ...options } = {}) {
        const [cx, cy, cz] = center;
        return this.add((x, y, z) => {
            const q = hypot(x - cx, (y - cy) / squash);
            return hypot(q - radius, z - cz) - thick;
        }, center, radius * max(1, squash) + thick, material, options);
    }

    #value(list, x, y, z) {
        let d = 1e3;
        for (const s of list) {
            const v = this.#distance(s, x, y, z);
            if (s.cut) {
                d = -melt(-d, v, s.k);
            }
            else {
                d = melt(d, v, s.k);
            }
        }
        return d;
    }

    #distance(s, x, y, z) {
        const q = s.local;
        return s.f(q[0] * x + q[1] * y + q[2] * z + q[3], q[4] * x + q[5] * y + q[6] * z + q[7], q[8] * x + q[9] * y + q[10] * z + q[11]);
    }

    /** Adds the surface to the model `m`, `step` = size of the net. */
    mesh(m, step = 0.2) {
        const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
        for (const s of this.shapes) {
            if (!s.cut) {
                for (let i = 0; i < 3; i++) {
                    low[i] = min(low[i], s.center[i] - s.reach - step * 2);
                    high[i] = max(high[i], s.center[i] + s.reach + step * 2);
                }
            }
        }
        const blocks = low.map((v, i) => Math.ceil((high[i] - v) / step / BLOCK) + 1), size = blocks.map((n) => n * BLOCK + 1);
        const field = new Float32Array(size[0] * size[1] * size[2]).fill(9);
        const at = (i, j, k) => (k * size[1] + j) * size[0] + i;
        const near = new Map(), half = BLOCK * step * 0.5, diagonal = half * sqrt(3);
        const key = (a, b, c) => (c * blocks[1] + b) * blocks[0] + a;
        for (let c = 0; c < blocks[2]; c++) {
            for (let b = 0; b < blocks[1]; b++) {
                for (let a = 0; a < blocks[0]; a++) {
                    const x = low[0] + a * BLOCK * step + half, y = low[1] + b * BLOCK * step + half, z = low[2] + c * BLOCK * step + half;
                    const list = this.shapes.filter((s) => hypot(x - s.center[0], y - s.center[1], z - s.center[2]) < s.reach + diagonal + s.k + 0.3);
                    if (!list.some((s) => !s.cut)) {
                        continue;
                    }
                    if (abs(this.#value(list, x, y, z)) > diagonal * 1.6 + 0.5) {
                        // Far inside: mark it as solid, so that no wall appears between blocks.
                        if (this.#value(list, x, y, z) < 0) {
                            for (let k = 0; k <= BLOCK; k++) {
                                for (let j = 0; j <= BLOCK; j++) {
                                    field.fill(-9, at(a * BLOCK, b * BLOCK + j, c * BLOCK + k), at(a * BLOCK, b * BLOCK + j, c * BLOCK + k) + BLOCK + 1);
                                }
                            }
                        }
                        continue;
                    }
                    near.set(key(a, b, c), list);
                }
            }
        }
        for (const [id, list] of near) {
            const a = id % blocks[0], b = Math.floor(id / blocks[0]) % blocks[1], c = Math.floor(id / blocks[0] / blocks[1]);
            for (let k = 0; k <= BLOCK; k++) {
                for (let j = 0; j <= BLOCK; j++) {
                    for (let i = 0; i <= BLOCK; i++) {
                        const I = a * BLOCK + i, J = b * BLOCK + j, K = c * BLOCK + k;
                        field[at(I, J, K)] = this.#value(list, low[0] + I * step, low[1] + J * step, low[2] + K * step);
                    }
                }
            }
        }
        this.#net(m, { field, size, at, low, step, near, blocks, key });
        return m;
    }

    /** One corner in every cell that the surface crosses, joined across the edges of the grid. */
    #net(m, { field, size, at, low, step, near, blocks, key }) {
        const material = this.#look(m, { low, step, near, blocks, key });
        const corner = new Int32Array(field.length).fill(-1), points = [], normals = [];
        const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
        const v = new Float32Array(8);
        for (const [id, list] of near) {
            const a = (id % blocks[0]) * BLOCK, b = (Math.floor(id / blocks[0]) % blocks[1]) * BLOCK, c = Math.floor(id / blocks[0] / blocks[1]) * BLOCK;
            for (let k = c; k < c + BLOCK; k++) {
                for (let j = b; j < b + BLOCK; j++) {
                    for (let i = a; i < a + BLOCK; i++) {
                        let inside = 0;
                        for (let q = 0; q < 8; q++) {
                            v[q] = field[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
                            inside += v[q] < 0 ? 1 : 0;
                        }
                        if (!inside || inside === 8) {
                            continue;
                        }
                        let x = 0, y = 0, z = 0, n = 0;
                        for (const [p, q] of EDGES) {
                            if (v[p] < 0 !== v[q] < 0) {
                                const t = v[p] / (v[p] - v[q]);
                                x += (p & 1) + ((q & 1) - (p & 1)) * t;
                                y += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
                                z += (p >> 2) + ((q >> 2) - (p >> 2)) * t;
                                n++;
                            }
                        }
                        const point = [low[0] + (i + x / n) * step, low[1] + (j + y / n) * step, low[2] + (k + z / n) * step];
                        corner[at(i, j, k)] = points.length;
                        normals.push(this.#normal(list, point, step * 0.6));
                        points.push(point);
                    }
                }
            }
        }
        const quad = (a, b, c, d, inside) => {
            if (a < 0 || b < 0 || c < 0 || d < 0) {
                return;
            }
            const q = inside ? [a, b, c, d] : [d, c, b, a];
            const put = (r, s, t) => m.tri(points[r], points[s], points[t], normals[r], normals[s], normals[t], [0, 0], [0, 0], [0, 0], 99, 99, material);
            put(q[0], q[1], q[2]);
            put(q[0], q[2], q[3]);
        };
        for (const id of near.keys()) {
            const a = (id % blocks[0]) * BLOCK, b = (Math.floor(id / blocks[0]) % blocks[1]) * BLOCK, c = Math.floor(id / blocks[0] / blocks[1]) * BLOCK;
            for (let k = max(1, c); k < c + BLOCK; k++) {
                for (let j = max(1, b); j < b + BLOCK; j++) {
                    for (let i = max(1, a); i < a + BLOCK; i++) {
                        const p = field[at(i, j, k)] < 0;
                        if (p !== field[at(i + 1, j, k)] < 0) {
                            quad(corner[at(i, j - 1, k - 1)], corner[at(i, j, k - 1)], corner[at(i, j, k)], corner[at(i, j - 1, k)], p);
                        }
                        if (p !== field[at(i, j + 1, k)] < 0) {
                            quad(corner[at(i - 1, j, k - 1)], corner[at(i - 1, j, k)], corner[at(i, j, k)], corner[at(i, j, k - 1)], p);
                        }
                        if (p !== field[at(i, j, k + 1)] < 0) {
                            quad(corner[at(i - 1, j - 1, k)], corner[at(i, j - 1, k)], corner[at(i, j, k)], corner[at(i - 1, j, k)], p);
                        }
                    }
                }
            }
        }
    }

    #normal(list, [x, y, z], e) {
        const a = this.#value(list, x + e, y - e, z - e), b = this.#value(list, x - e, y - e, z + e), c = this.#value(list, x - e, y + e, z - e), d = this.#value(list, x + e, y + e, z + e);
        const n = [a - b - c + d, -a - b + c + d, -a + b - c + d], l = hypot(...n) || 1;
        return n.map((v) => v / l);
    }

    /** Material that finds out which shape lies at the point. */
    #look(m, { low, step, near, blocks, key }) {
        const t = m.m, d = t[0] * (t[5] * t[10] - t[6] * t[9]) - t[1] * (t[4] * t[10] - t[6] * t[8]) + t[2] * (t[4] * t[9] - t[5] * t[8]);
        const inverse = [
            (t[5] * t[10] - t[6] * t[9]) / d, (t[2] * t[9] - t[1] * t[10]) / d, (t[1] * t[6] - t[2] * t[5]) / d,
            (t[6] * t[8] - t[4] * t[10]) / d, (t[0] * t[10] - t[2] * t[8]) / d, (t[2] * t[4] - t[0] * t[6]) / d,
            (t[4] * t[9] - t[5] * t[8]) / d, (t[1] * t[8] - t[0] * t[9]) / d, (t[0] * t[5] - t[1] * t[4]) / d,
        ];
        const shapes = this.shapes.filter((s) => !s.cut);
        return { clean: true, shade: (o, s, u, w, h, X, Y, Z, seed) => {
            const a = X - t[3], b = Y - t[7], c = Z - t[11];
            const x = inverse[0] * a + inverse[1] * b + inverse[2] * c, y = inverse[3] * a + inverse[4] * b + inverse[5] * c, z = inverse[6] * a + inverse[7] * b + inverse[8] * c;
            const list = near.get(key(...[x, y, z].map((v, i) => Math.floor((v - low[i]) / step / BLOCK)))) ?? shapes;
            // The shape that ends here; where something was cut away, the one that was cut.
            let best = 1e9, shape, deepest = 1e9, inner = shapes[0];
            for (const q of list) {
                if (!q.cut) {
                    const v = this.#distance(q, x, y, z);
                    if (v > -0.09 && v <= best) {
                        best = v;
                        shape = q;
                    }
                    if (v < deepest) {
                        deepest = v;
                        inner = q;
                    }
                }
            }
            if (!shape || (deepest < -0.09 && best > 0.12)) {
                shape = inner;
            }
            const q = shape.local;
            shape.material.shade(o, 0, 0, 99, 99, q[0] * x + q[1] * y + q[2] * z + q[3], q[4] * x + q[5] * y + q[6] * z + q[7], q[8] * x + q[9] * y + q[10] * z + q[11], seed);
        } };
    }
}
