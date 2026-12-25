const hash = (x, y, z) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const sm = (t) => t * t * (3 - 2 * t);
// Value noise 0..1
export const noise3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
    const a = hash(xi, yi, zi), b = hash(xi + 1, yi, zi), c = hash(xi, yi + 1, zi), d = hash(xi + 1, yi + 1, zi);
    const e = hash(xi, yi, zi + 1), f = hash(xi + 1, yi, zi + 1), g = hash(xi, yi + 1, zi + 1), h = hash(xi + 1, yi + 1, zi + 1);
    const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u;
    const m = p + (q - p) * v, n = r + (s - r) * v;
    return m + (n - m) * w;
};
export const fbm3 = (x, y, z, o = 3) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += noise3(x, y, z) * a; t += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3; } return s / t; };
export { hash };
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ease = (t) => sm(clamp(t));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

let seedCount = 1;
export class Model {
    constructor(seed = 'm') {
        this.seed = [...String(seed)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
        this.pos = []; // 9 per triangle
        this.nrm = []; // 9 per triangle
        this.uv = []; // 6 per triangle
        this.size = []; // 2 per triangle: width and height of the face the triangle belongs to
        this.mat = [];
        this.grp = [];
        this.lay = [];
        this.mats = [];
        this.groups = [{ name: 'base', at: 0, z1: 0 }];
        this.g = 0;
        this.l = 0;
        this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
        this.stack = [];
        this.holes = [];
        this.id = seedCount++;
    }
    // ---- state
    group(name, at = 0) { this.groups.push({ name, at, z1: 0 }); this.g = this.groups.length - 1; return this; }
    layer(n) { this.l = n; return this; }
    push() { this.stack.push(this.m.slice()); return this; }
    pop() { this.m = this.stack.pop(); return this; }
    mul(b) {
        const a = this.m, o = new Array(12);
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
        }
        this.m = o;
        return this;
    }
    move(x, y, z = 0) { return this.mul([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); }
    rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
    rotX(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }
    rotY(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
    scale(x, y = x, z = x) { return this.mul([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); }
    at(x, y, z, fn) { this.push().move(x, y, z); fn(this); return this.pop(); }
    tf(p) { const m = this.m; return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]]; }
    // Good enough for rotations and mild scaling.
    tn(n) { const m = this.m; return norm([m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[4] * n[0] + m[5] * n[1] + m[6] * n[2], m[8] * n[0] + m[9] * n[1] + m[10] * n[2]]); }
    matId(mat) {
        let i = this.mats.indexOf(mat);
        if (i < 0) { i = this.mats.length; this.mats.push(mat); }
        return i;
    }
    // ---- raw triangles; p, n in local space
    tri(a, b, c, na, nb, nc, ua, ub, uc, w, h, mat) {
        const A = this.tf(a), B = this.tf(b), C = this.tf(c);
        this.pos.push(...A, ...B, ...C);
        this.nrm.push(...this.tn(na), ...this.tn(nb), ...this.tn(nc));
        this.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
        this.size.push(w, h);
        this.mat.push(this.matId(mat));
        this.grp.push(this.g);
        this.lay.push(this.l);
        const G = this.groups[this.g];
        G.z1 = Math.max(G.z1, A[2], B[2], C[2]);
    }
    // Flat polygon (convex). uv = [[s, t], ...] in units, size = [w, h] of the whole face.
    poly(pts, n, mat, uv, size) {
        const N = n ?? norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
        let UV = uv, S = size;
        if (!UV) {
            // horizontal: s, t = X, Y; otherwise s along the wall, t up along the slope
            const flat = Math.abs(N[2]) > 0.999;
            const a = flat ? [1, 0, 0] : norm([Math.abs(N[1]) > Math.abs(N[0]) ? Math.abs(N[1]) : -Math.abs(N[1]) * Math.sign(N[0] * N[1] || 1), Math.abs(N[1]) > Math.abs(N[0]) ? -N[0] * Math.sign(N[1]) : -Math.abs(N[0]), 0]);
            const b = flat ? [0, 1, 0] : norm(cross(N, a));
            if (b[2] < 0) { b[0] = -b[0]; b[1] = -b[1]; b[2] = -b[2]; }
            const s = pts.map((p) => p[0] * a[0] + p[1] * a[1] + p[2] * a[2]), t = pts.map((p) => p[0] * b[0] + p[1] * b[1] + p[2] * b[2]);
            const s0 = Math.min(...s), t0 = Math.min(...t);
            UV = pts.map((_, i) => [s[i] - s0, t[i] - t0]);
            S = [Math.max(...s) - s0, Math.max(...t) - t0];
        }
        for (let i = 2; i < pts.length; i++) this.tri(pts[0], pts[i - 1], pts[i], N, N, N, UV[0], UV[i - 1], UV[i], S[0], S[1], mat);
    }
    // ---- primitives
    // Axis aligned box. opt: top, front (+Y face, lower left), side (+X face, lower right), bevel, open (no top)
    box(x0, y0, z0, x1, y1, z1, mat, opt = {}) {
        if (x1 < x0) [x0, x1] = [x1, x0];
        if (y1 < y0) [y0, y1] = [y1, y0];
        const b = Math.min(opt.bevel ?? 0, (x1 - x0) / 2.1, (y1 - y0) / 2.1, z1 - z0);
        const zt = z1 - b, w = x1 - x0, d = y1 - y0, h = z1 - z0;
        const wall = (p, q, n, m, len) => this.poly([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], zt], [p[0], p[1], zt]], n, m, [[0, 0], [len, 0], [len, zt - z0], [0, zt - z0]], [len, h]);
        wall([x0, y1], [x1, y1], [0, 1, 0], opt.front ?? mat, w);
        wall([x1, y1], [x1, y0], [1, 0, 0], opt.side ?? opt.front ?? mat, d);
        wall([x1, y0], [x0, y0], [0, -1, 0], opt.back ?? mat, w);
        wall([x0, y0], [x0, y1], [-1, 0, 0], opt.back ?? mat, d);
        const top = opt.top ?? mat;
        if (!opt.open) this.poly([[x0 + b, y0 + b, z1], [x1 - b, y0 + b, z1], [x1 - b, y1 - b, z1], [x0 + b, y1 - b, z1]], [0, 0, 1], top, [[b, b], [w - b, b], [w - b, d - b], [b, d - b]], [w, d]);
        this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], mat, [[0, 0], [w, 0], [w, d], [0, d]], [w, d]);
        if (b > 0) {
            const e = opt.edge ?? top, s = Math.SQRT1_2;
            const rim = (p, q, P, Q, n, len) => this.poly([[p[0], p[1], zt], [q[0], q[1], zt], [Q[0], Q[1], z1], [P[0], P[1], z1]], n, e, [[0, 0], [len, 0], [len - b, b], [b, b]], [len, b]);
            rim([x0, y1], [x1, y1], [x0 + b, y1 - b], [x1 - b, y1 - b], [0, s, s], w);
            rim([x1, y1], [x1, y0], [x1 - b, y1 - b], [x1 - b, y0 + b], [s, 0, s], d);
            rim([x1, y0], [x0, y0], [x1 - b, y0 + b], [x0 + b, y0 + b], [0, -s, s], w);
            rim([x0, y0], [x0, y1], [x0 + b, y0 + b], [x0 + b, y1 - b], [-s, 0, s], d);
        }
        return this;
    }
    // Upright prism over a convex outline [[x, y], ...]; taper shrinks the top around the centre.
    prism(pts, z0, z1, mat, opt = {}) {
        const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        const k = opt.taper ?? 1, ox = opt.ox ?? 0, oy = opt.oy ?? 0;
        const up = pts.map(([x, y]) => [cx + (x - cx) * k + ox, cy + (y - cy) * k + oy, z1]);
        const n = pts.length;
        for (let i = 0; i < n; i++) {
            const p = pts[i], q = pts[(i + 1) % n], P = up[i], Q = up[(i + 1) % n];
            let N = norm(cross(sub([q[0], q[1], z0], [p[0], p[1], z0]), sub(P, [p[0], p[1], z0])));
            const mx = (p[0] + q[0]) / 2 - cx, my = (p[1] + q[1]) / 2 - cy;
            if (N[0] * mx + N[1] * my < 0) N = N.map((v) => -v);
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]), lt = Math.hypot(Q[0] - P[0], Q[1] - P[1]), h = Math.hypot(z1 - z0, Math.hypot((p[0] + q[0] - P[0] - Q[0]) / 2, (p[1] + q[1] - P[1] - Q[1]) / 2));
            // s runs left to right as seen from outside on the screen
            const flip = (q[0] - p[0]) - (q[1] - p[1]) < 0;
            const uv = [[0, 0], [len, 0], [len - (len - lt) / 2, h], [(len - lt) / 2, h]];
            const faceMat = opt.sides ? opt.sides[i % opt.sides.length] ?? mat : mat;
            this.poly([[p[0], p[1], z0], [q[0], q[1], z0], Q, P], N, faceMat, flip ? uv.map(([a, b]) => [len - a, b]) : uv, [len, h]);
        }
        if (!opt.open) this.poly(up, [0, 0, 1], opt.top ?? mat);
        this.poly(pts.map(([x, y]) => [x, y, z0]), [0, 0, -1], mat);
        return this;
    }
    // Round solid from a profile [[r, z], ...] bottom to top. Smooth sideways; opt.smooth also blends along the profile.
    lathe(x, y, profile, mat, opt = {}) {
        const n = opt.n ?? 20, a0 = opt.from ?? 0, a1 = opt.to ?? Math.PI * 2;
        const P = profile.map(([r, z]) => [r, z]);
        const segN = [];
        for (let i = 1; i < P.length; i++) {
            const dr = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], l = Math.hypot(dr, dz) || 1;
            segN.push([dz / l, -dr / l]);
        }
        const vn = P.map((_, i) => { const a = segN[Math.max(0, i - 1)], b = segN[Math.min(segN.length - 1, i)]; const s = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; });
        let t = 0;
        const R = Math.max(...P.map((p) => p[0]));
        const len = R * (a1 - a0), high = P.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0);
        for (let i = 1; i < P.length; i++) {
            const [r0, z0] = P[i - 1], [r1, z1] = P[i];
            const dl = Math.hypot(r1 - r0, z1 - z0);
            const n0 = opt.smooth ? vn[i - 1] : segN[i - 1], n1 = opt.smooth ? vn[i] : segN[i - 1];
            const M = opt.bands?.[i - 1] ?? mat;
            for (let k = 0; k < n; k++) {
                const a = a0 + ((a1 - a0) * k) / n, b = a0 + ((a1 - a0) * (k + 1)) / n;
                const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
                const p = [x + r0 * ca, y + r0 * sa, z0], q = [x + r0 * cb, y + r0 * sb, z0], Q = [x + r1 * cb, y + r1 * sb, z1], S = [x + r1 * ca, y + r1 * sa, z1];
                const u0 = (len * k) / n, u1 = (len * (k + 1)) / n;
                const np = [n0[0] * ca, n0[0] * sa, n0[1]], nq = [n0[0] * cb, n0[0] * sb, n0[1]], nQ = [n1[0] * cb, n1[0] * sb, n1[1]], nS = [n1[0] * ca, n1[0] * sa, n1[1]];
                if (r0 > 0.001) this.tri(p, q, Q, np, nq, nQ, [u0, t], [u1, t], [u1, t + dl], len, high, M);
                if (r1 > 0.001) this.tri(p, Q, S, np, nQ, nS, [u0, t], [u1, t + dl], [u0, t + dl], len, high, M);
            }
            t += dl;
        }
        const cap = (r, z, up, M) => { if (r > 0.01) this.poly(Array.from({ length: n }, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [x + r * Math.cos(a), y + r * Math.sin(a), z]; }), [0, 0, up], M); };
        if (!opt.open) cap(P[P.length - 1][0], P[P.length - 1][1], 1, opt.top ?? mat);
        cap(P[0][0], P[0][1], -1, mat);
        return this;
    }
    cyl(x, y, z0, z1, r0, r1, mat, opt) { return this.lathe(x, y, [[r0, z0], [r1, z1]], mat, opt); }
    dome(x, y, z, r, h, mat, opt = {}) {
        const k = opt.rows ?? 7;
        return this.lathe(x, y, Array.from({ length: k + 1 }, (_, i) => { const a = (Math.PI / 2) * (i / k); return [r * Math.cos(a), z + h * Math.sin(a)]; }), mat, { smooth: true, open: true, ...opt });
    }
    ball(x, y, z, r, mat, opt = {}) {
        const k = opt.rows ?? 10;
        return this.lathe(x, y, Array.from({ length: k + 1 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * (i / k); return [r * Math.cos(a), z + r * (opt.flat ?? 1) * Math.sin(a)]; }), mat, { smooth: true, open: true, ...opt });
    }
    // Round bar between two points, optionally tapered.
    rod(a, b, r, mat, opt = {}) {
        const d = sub(b, a), l = Math.hypot(...d);
        if (l < 1e-6) return this;
        const z = d.map((v) => v / l);
        const x = norm(Math.abs(z[2]) < 0.9 ? cross([0, 0, 1], z) : cross([1, 0, 0], z)), y = cross(z, x);
        this.push().mul([x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]]);
        this.lathe(0, 0, [[r, 0], [opt.r1 ?? r, l]], mat, { n: opt.n ?? 8, ...opt });
        return this.pop();
    }
    pipe(points, r, mat, opt = {}) {
        for (let i = 1; i < points.length; i++) this.rod(points[i - 1], points[i], r, mat, { n: 10, ...opt });
        for (let i = 1; i < points.length - 1; i++) this.ball(points[i][0], points[i][1], points[i][2], r * 1.02, mat, { n: 10, rows: 6 });
        return this;
    }
    // Square bar, w wide and h high in its own frame.
    beam(a, b, w, h, mat) {
        const d = sub(b, a), l = Math.hypot(...d);
        if (l < 1e-6) return this;
        const z = d.map((v) => v / l);
        const x = norm(Math.abs(z[2]) < 0.95 ? cross([0, 0, 1], z) : [1, 0, 0]), y = cross(z, x);
        this.push().mul([x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]]);
        this.box(-w / 2, -h / 2, 0, w / 2, h / 2, l, mat);
        return this.pop();
    }
    // Solid made by sliding an outline along an axis. axis 'x': outline = [[y, z], ...]; axis 'y': [[x, z], ...]
    extrude(axis, outline, from, to, mat, opt = {}) {
        const P = (p, v) => (axis === 'x' ? [v, p[0], p[1]] : [p[0], v, p[1]]);
        const ca = outline.reduce((a, p) => a + p[0], 0) / outline.length, cz = outline.reduce((a, p) => a + p[1], 0) / outline.length;
        const n = outline.length, len = Math.abs(to - from);
        for (let i = 0; i < n; i++) {
            const p = outline[i], q = outline[(i + 1) % n];
            const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
            if (l < 1e-6) continue;
            let na = dz / l, nz = -dx / l;
            if (na * ((p[0] + q[0]) / 2 - ca) + nz * ((p[1] + q[1]) / 2 - cz) < 0) { na = -na; nz = -nz; }
            const N = axis === 'x' ? [0, na, nz] : [na, 0, nz];
            const M = opt.sides?.[i] ?? mat;
            const up = q[1] >= p[1];
            const lo = up ? p : q, hi = up ? q : p;
            this.poly([P(lo, from), P(lo, to), P(hi, to), P(hi, from)], N, M, [[0, 0], [len, 0], [len, l], [0, l]], [len, l]);
        }
        const wide = Math.max(...outline.map((p) => p[0])) - Math.min(...outline.map((p) => p[0])), a0 = Math.min(...outline.map((p) => p[0]));
        const high = Math.max(...outline.map((p) => p[1])) - Math.min(...outline.map((p) => p[1])), z0 = Math.min(...outline.map((p) => p[1]));
        const end = opt.end ?? mat;
        for (const [v, s] of [[from, Math.sign(from - to)], [to, Math.sign(to - from)]]) this.poly(outline.map((p) => P(p, v)), axis === 'x' ? [s, 0, 0] : [0, s, 0], end, outline.map((p) => [axis === 'x' ? wide - (p[0] - a0) : p[0] - a0, p[1] - z0]), [wide, high]);
        return this;
    }
    // Gable roof over a rectangle. axis = direction of the ridge.
    gable(x0, y0, x1, y1, z, h, axis, roof, wall, over = 1.5) {
        const [a0, a1, b0, b1] = axis === 'x' ? [y0, y1, x0, x1] : [x0, x1, y0, y1];
        const mid = (a0 + a1) / 2, k = h / ((a1 - a0) / 2);
        const t = 1.4;
        this.extrude(axis, [[a0, z], [a1, z], [mid, z + h]], b0, b1, wall);
        const lo = z - over * k;
        this.extrude(axis, [[a0 - over, lo], [mid, z + h], [mid, z + h + t], [a0 - over, lo + t]], b0 - over, b1 + over, roof);
        this.extrude(axis, [[a1 + over, lo], [a1 + over, lo + t], [mid, z + h + t], [mid, z + h]], b0 - over, b1 + over, roof);
        return this;
    }
    // Hipped roof.
    hip(x0, y0, x1, y1, z, h, roof, over = 1.5) {
        x0 -= over; y0 -= over; x1 += over; y1 += over;
        const w = x1 - x0, d = y1 - y0, r = Math.min(w, d) / 2;
        const A = w >= d ? [x0 + r, y0 + r, z + h] : [x0 + r, y0 + r, z + h], B = w >= d ? [x1 - r, y0 + r, z + h] : [x0 + r, y1 - r, z + h];
        const p = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
        const face = (pts) => { let N = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); if (N[2] < 0) N = N.map((v) => -v); this.poly(pts, N, roof); };
        if (w >= d) { face([p[3], p[2], B, A]); face([p[0], p[1], B, A]); face([p[1], p[2], B]); face([p[3], p[0], A]); }
        else { face([p[1], p[2], B, A]); face([p[0], p[3], B, A]); face([p[2], p[3], B]); face([p[0], p[1], A]); }
        this.poly(p, [0, 0, -1], roof);
        return this;
    }
    // Lattice mast from (x, y, z0) to z1, legs `s0` apart at the foot and `s1` at the top.
    mast(x, y, z0, z1, s0, s1, mat, { r = 0.7, bays = 5 } = {}) {
        const c = (i, t) => { const s = (s0 + (s1 - s0) * t) / 2; return [x + (i === 0 || i === 3 ? -s : s), y + (i < 2 ? -s : s), z0 + (z1 - z0) * t]; };
        for (let i = 0; i < 4; i++) {
            this.beam(c(i, 0), c(i, 1), r * 2, r * 2, mat);
            for (let b = 0; b < bays; b++) {
                const j = (i + 1) % 4;
                this.beam(c(i, b / bays), c(j, (b + 1) / bays), r, r, mat);
                this.beam(c(i, (b + 1) / bays), c(j, (b + 1) / bays), r, r, mat);
            }
        }
        return this;
    }
    hole(x, y, z, r) { this.holes.push([x, y, z, r]); return this; }
    // Remember the current state and go back to it, to draw many frames over the same base.
    mark() { return { n: this.mat.length, g: this.g, l: this.l, groups: this.groups.length }; }
    reset(k) {
        this.pos.length = k.n * 9; this.nrm.length = k.n * 9; this.uv.length = k.n * 6; this.size.length = k.n * 2;
        this.mat.length = this.grp.length = this.lay.length = k.n;
        this.g = k.g; this.l = k.l; this.groups.length = k.groups;
        return this;
    }
}

