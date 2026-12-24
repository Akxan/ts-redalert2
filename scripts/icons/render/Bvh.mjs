const BINS = 12;
const LEAF = 4;
const EPSILON = 1e-7;

/** Bounding volume hierarchy over a list of triangles (9 numbers each). Holds the result of the last `hit`. */
export class Bvh {
    /** `ghosts[i]` = 1: triangle i lets light pass (lamps, glass of light beams), `blocked` ignores it. */
    constructor(positions, ghosts) {
        const count = positions.length / 9;
        this.count = count;
        this.t = 0;
        this.triangle = -1;
        this.u = 0;
        this.v = 0;
        this.ghosts = ghosts;
        const low = new Float32Array(count * 3);
        const high = new Float32Array(count * 3);
        const order = new Int32Array(count);
        for (let i = 0; i < count; i++) {
            order[i] = i;
            for (let a = 0; a < 3; a++) {
                const p = positions[i * 9 + a], q = positions[i * 9 + 3 + a], r = positions[i * 9 + 6 + a];
                low[i * 3 + a] = Math.min(p, q, r);
                high[i * 3 + a] = Math.max(p, q, r);
            }
        }
        this.bounds = new Float32Array(Math.max(1, count * 2) * 6);
        /** Leaf: first triangle and count. Inner node: index of the right child and 0, the left child follows its parent. */
        this.first = new Int32Array(Math.max(1, count * 2));
        this.size = new Int32Array(Math.max(1, count * 2));
        this.axis = new Uint8Array(Math.max(1, count * 2));
        this.nodes = 0;
        if (count > 0) {
            this.#build(order, low, high);
        }
        this.order = order;
        // Corner and two edges per triangle, in the order of the leaves.
        this.data = new Float32Array(count * 9);
        for (let i = 0; i < count; i++) {
            const s = order[i] * 9;
            for (let a = 0; a < 3; a++) {
                this.data[i * 9 + a] = positions[s + a];
                this.data[i * 9 + 3 + a] = positions[s + 3 + a] - positions[s + a];
                this.data[i * 9 + 6 + a] = positions[s + 6 + a] - positions[s + a];
            }
        }
        this.stack = new Int32Array(128);
    }

    #build(order, low, high) {
        const { bounds, first, size, axis } = this;
        const jobs = [[0, order.length, -1]];
        const binLow = new Float64Array(BINS * 3), binHigh = new Float64Array(BINS * 3), binCount = new Int32Array(BINS);
        const costs = new Float64Array(BINS);
        while (jobs.length) {
            const [start, end, parent] = jobs.pop();
            const node = this.nodes++;
            if (parent >= 0) {
                first[parent] = node;
            }
            const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
            const middle = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
            for (let i = start; i < end; i++) {
                const t = order[i] * 3;
                for (let a = 0; a < 3; a++) {
                    box[a] = Math.min(box[a], low[t + a]);
                    box[3 + a] = Math.max(box[3 + a], high[t + a]);
                    const c = (low[t + a] + high[t + a]) / 2;
                    middle[a] = Math.min(middle[a], c);
                    middle[3 + a] = Math.max(middle[3 + a], c);
                }
            }
            bounds.set(box, node * 6);
            let split = -1;
            let splitAxis = 0;
            if (end - start > LEAF) {
                let best = Infinity;
                for (let a = 0; a < 3; a++) {
                    const span = middle[3 + a] - middle[a];
                    if (span < EPSILON) {
                        continue;
                    }
                    const scale = BINS / span;
                    binCount.fill(0);
                    binLow.fill(Infinity);
                    binHigh.fill(-Infinity);
                    for (let i = start; i < end; i++) {
                        const t = order[i] * 3;
                        const b = Math.min(BINS - 1, Math.floor(((low[t + a] + high[t + a]) / 2 - middle[a]) * scale));
                        binCount[b]++;
                        for (let k = 0; k < 3; k++) {
                            binLow[b * 3 + k] = Math.min(binLow[b * 3 + k], low[t + k]);
                            binHigh[b * 3 + k] = Math.max(binHigh[b * 3 + k], high[t + k]);
                        }
                    }
                    costs.fill(0);
                    for (const forward of [true, false]) {
                        const l = [Infinity, Infinity, Infinity], h = [-Infinity, -Infinity, -Infinity];
                        let n = 0;
                        for (let i = 0; i < BINS - 1; i++) {
                            const b = forward ? i : BINS - 1 - i;
                            n += binCount[b];
                            for (let k = 0; k < 3; k++) {
                                l[k] = Math.min(l[k], binLow[b * 3 + k]);
                                h[k] = Math.max(h[k], binHigh[b * 3 + k]);
                            }
                            const x = Math.max(0, h[0] - l[0]), y = Math.max(0, h[1] - l[1]), z = Math.max(0, h[2] - l[2]);
                            costs[forward ? b : b - 1] += n ? n * (x * y + y * z + z * x) : 0;
                        }
                    }
                    for (let b = 0; b < BINS - 1; b++) {
                        if (costs[b] < best) {
                            best = costs[b];
                            split = middle[a] + ((b + 1) * span) / BINS;
                            splitAxis = a;
                        }
                    }
                }
                if (best < Infinity) {
                    let i = start, j = end - 1;
                    while (i <= j) {
                        const t = order[i] * 3 + splitAxis;
                        if ((low[t] + high[t]) / 2 < split) {
                            i++;
                        }
                        else {
                            const swap = order[i];
                            order[i] = order[j];
                            order[j--] = swap;
                        }
                    }
                    split = i > start && i < end ? i : (start + end) >> 1;
                }
                else {
                    split = -1;
                }
            }
            if (split < 0) {
                first[node] = start;
                size[node] = end - start;
                continue;
            }
            axis[node] = splitAxis;
            // The left half is built next, so it gets the following number.
            jobs.push([split, end, node], [start, split, -1]);
        }
    }

    hit(ox, oy, oz, dx, dy, dz, far) {
        return this.#walk(ox, oy, oz, dx, dy, dz, far, false);
    }

    blocked(ox, oy, oz, dx, dy, dz, far) {
        return this.#walk(ox, oy, oz, dx, dy, dz, far, true);
    }

    #walk(ox, oy, oz, dx, dy, dz, far, any) {
        const { bounds, first, size, axis, data, order, stack, ghosts } = this;
        if (!this.nodes) {
            return false;
        }
        const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
        let best = far, found = -1, top = 0, node = 0;
        for (;;) {
            const n = node * 6;
            let t0 = (bounds[n] - ox) * ix, t1 = (bounds[n + 3] - ox) * ix;
            let near = t0 < t1 ? t0 : t1, away = t0 < t1 ? t1 : t0;
            t0 = (bounds[n + 1] - oy) * iy;
            t1 = (bounds[n + 4] - oy) * iy;
            if (t0 > t1) {
                const s = t0;
                t0 = t1;
                t1 = s;
            }
            if (t0 > near) {
                near = t0;
            }
            if (t1 < away) {
                away = t1;
            }
            t0 = (bounds[n + 2] - oz) * iz;
            t1 = (bounds[n + 5] - oz) * iz;
            if (t0 > t1) {
                const s = t0;
                t0 = t1;
                t1 = s;
            }
            if (t0 > near) {
                near = t0;
            }
            if (t1 < away) {
                away = t1;
            }
            if (near <= away * 1.00001 + 1e-5 && away >= 0 && near < best) {
                const count = size[node];
                if (!count) {
                    const a = axis[node];
                    const back = (a === 0 ? dx : a === 1 ? dy : dz) < 0;
                    stack[top++] = back ? node + 1 : first[node];
                    node = back ? first[node] : node + 1;
                    continue;
                }
                for (let i = first[node], end = i + count; i < end; i++) {
                    const d = i * 9;
                    const ax = data[d + 3], ay = data[d + 4], az = data[d + 5], bx = data[d + 6], by = data[d + 7], bz = data[d + 8];
                    const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx;
                    const det = ax * px + ay * py + az * pz;
                    if (det > -1e-12 && det < 1e-12) {
                        continue;
                    }
                    const f = 1 / det;
                    const sx = ox - data[d], sy = oy - data[d + 1], sz = oz - data[d + 2];
                    const u = (sx * px + sy * py + sz * pz) * f;
                    if (u < -1e-6 || u > 1.000001) {
                        continue;
                    }
                    const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax;
                    const v = (dx * qx + dy * qy + dz * qz) * f;
                    if (v < -1e-6 || u + v > 1.000001) {
                        continue;
                    }
                    const t = (bx * qx + by * qy + bz * qz) * f;
                    if (t <= 1e-4 || t >= best) {
                        continue;
                    }
                    if (any) {
                        if (ghosts[order[i]]) {
                            continue;
                        }
                        return true;
                    }
                    best = t;
                    found = i;
                    this.u = u;
                    this.v = v;
                }
            }
            if (!top) {
                break;
            }
            node = stack[--top];
        }
        if (found < 0) {
            return false;
        }
        this.t = best;
        this.triangle = order[found];
        return true;
    }
}
