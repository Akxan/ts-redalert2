// Tree of boxes over triangles: how far does a ray get?
const BINS = 12;
const area = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
const nothing = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
const include = (b, c, at) => { for (let a = 0; a < 3; a++) { if (c[at + a] < b[a]) b[a] = c[at + a]; if (c[at + 3 + a] > b[a + 3]) b[a + 3] = c[at + 3 + a]; } };

export class Bvh {
    // pos: 9 numbers per triangle
    constructor(pos) {
        const n = pos.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), box = [], link = [], count = [], axes = [], own = new Float64Array(n * 6);
        const node = () => { box.push(0, 0, 0, 0, 0, 0); link.push(0); axes.push(0); return count.push(0) - 1; };
        for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const [p, q, r] = [pos[i * 9 + a], pos[i * 9 + 3 + a], pos[i * 9 + 6 + a]]; own[i * 6 + a] = Math.min(p, q, r); own[i * 6 + 3 + a] = Math.max(p, q, r); }
        const middle = (t, a) => own[t * 6 + a] + own[t * 6 + 3 + a];
        const todo = [[node(), 0, n]];
        while (n && todo.length) {
            const [id, from, to] = todo.pop(), whole = nothing(), low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
            for (let i = from; i < to; i++) { include(whole, own, order[i] * 6); for (let a = 0; a < 3; a++) { const v = middle(order[i], a); if (v < low[a]) low[a] = v; if (v > high[a]) high[a] = v; } }
            for (let a = 0; a < 6; a++) box[id * 6 + a] = whole[a] + (a < 3 ? -1e-4 : 1e-4);
            const bin = (t, a) => Math.min(BINS - 1, Math.floor(((middle(t, a) - low[a]) * BINS) / (high[a] - low[a])));
            // The cut that leaves the smallest boxes with the fewest triangles.
            let best = area(whole) * (to - from), axis = -1, cut = 0;
            if (to - from > 2) for (let a = 0; a < 3; a++) {
                if (high[a] - low[a] < 1e-9) continue;
                const boxes = Array.from({ length: BINS }, nothing), many = new Array(BINS).fill(0), right = [];
                for (let i = from; i < to; i++) { const b = bin(order[i], a); many[b]++; include(boxes[b], own, order[i] * 6); }
                for (let b = BINS - 1, all = nothing(), m = 0; b > 0; b--) { include(all, boxes[b], 0); m += many[b]; right[b] = area(all) * m; }
                for (let b = 1, all = nothing(), m = 0; b < BINS; b++) { include(all, boxes[b - 1], 0); m += many[b - 1]; const cost = area(all) * m + right[b]; if (m && m < to - from && cost < best) { best = cost; axis = a; cut = b; } }
            }
            if (axis < 0) { link[id] = from; count[id] = to - from; continue; }
            const part = Array.from(order.subarray(from, to)), first = part.filter((t) => bin(t, axis) < cut), half = from + first.length;
            order.set([...first, ...part.filter((t) => bin(t, axis) >= cut)], from);
            const left = node(), right = node();
            link[id] = left;
            axes[id] = axis;
            todo.push([left, from, half], [right, half, to]);
        }
        this.empty = n === 0;
        this.box = Float64Array.from(box);
        this.link = Uint32Array.from(link); // first child, or first triangle for leaves
        this.count = Uint32Array.from(count); // 0 = inner node
        this.axes = Uint8Array.from(axes);
        this.order = order;
        // Per triangle in the order of the leaves: corner, then the edges that leave it.
        this.tri = new Float64Array(n * 9);
        order.forEach((t, i) => { for (let a = 0; a < 3; a++) { const v = pos[t * 9 + a]; this.tri[i * 9 + a] = v; this.tri[i * 9 + 3 + a] = pos[t * 9 + 3 + a] - v; this.tri[i * 9 + 6 + a] = pos[t * 9 + 6 + a] - v; } });
        this.stack = new Uint32Array(128);
    }
    // Calls use(number) for every triangle that may lie closer than `off` to the box [x0, y0, z0, x1, y1, z1]; true ends the search.
    near(b, off, use) {
        if (this.empty) return;
        const { box, link, count, order, stack } = this;
        let top = 1;
        stack[0] = 0;
        while (top) {
            const id = stack[--top], k = id * 6;
            if (box[k] > b[3] + off || box[k + 3] < b[0] - off || box[k + 1] > b[4] + off || box[k + 4] < b[1] - off || box[k + 2] > b[5] + off || box[k + 5] < b[2] - off) continue;
            const n = count[id], at = link[id];
            if (!n) { stack[top++] = at; stack[top++] = at + 1; }
            else for (let i = at; i < at + n; i++) if (use(order[i])) return;
        }
    }
    // Distance to the nearest triangle, `far` when there is none before it. `hit` is its number, or -1.
    // any = the first triangle found will do: enough to know that something is in the way.
    cast(ox, oy, oz, dx, dy, dz, far, any = false) {
        this.hit = -1;
        if (this.empty) return far;
        const { box, link, count, axes, tri, order, stack } = this, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
        let top = 1, best = far;
        stack[0] = 0;
        while (top) {
            const id = stack[--top], k = id * 6;
            const x0 = (box[k] - ox) * ix, x1 = (box[k + 3] - ox) * ix, y0 = (box[k + 1] - oy) * iy, y1 = (box[k + 4] - oy) * iy, z0 = (box[k + 2] - oz) * iz, z1 = (box[k + 5] - oz) * iz;
            let near = x0 < x1 ? x0 : x1, exit = x0 < x1 ? x1 : x0;
            const yn = y0 < y1 ? y0 : y1, yx = y0 < y1 ? y1 : y0, zn = z0 < z1 ? z0 : z1, zx = z0 < z1 ? z1 : z0;
            if (yn > near) near = yn;
            if (zn > near) near = zn;
            if (yx < exit) exit = yx;
            if (zx < exit) exit = zx;
            if (exit < 0 || near > exit || near > best) continue;
            const n = count[id], at = link[id];
            if (!n) {
                // The half that lies nearer comes first and shortens the ray for the other one.
                const a = axes[id], ahead = (a === 0 ? dx : a === 1 ? dy : dz) >= 0;
                stack[top++] = ahead ? at + 1 : at;
                stack[top++] = ahead ? at : at + 1;
                continue;
            }
            for (let i = at; i < at + n; i++) {
                const t = i * 9, ex = tri[t + 3], ey = tri[t + 4], ez = tri[t + 5], fx = tri[t + 6], fy = tri[t + 7], fz = tri[t + 8];
                const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
                if (det > -1e-9 && det < 1e-9) continue;
                const inv = 1 / det, sx = ox - tri[t], sy = oy - tri[t + 1], sz = oz - tri[t + 2], u = (sx * px + sy * py + sz * pz) * inv;
                if (u < -1e-6 || u > 1.000001) continue;
                const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) * inv;
                if (v < -1e-6 || u + v > 1.000001) continue;
                const d = (fx * qx + fy * qy + fz * qz) * inv;
                if (d > 1e-4 && d < best) { best = d; this.hit = order[i]; if (any) return best; }
            }
        }
        return best;
    }
}
