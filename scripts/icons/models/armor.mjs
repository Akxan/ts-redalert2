// Parts for machines seen from close by. +x = front, +y = left, z = up, a medium tank is about 64 units long.
import { hex } from './colors.mjs';
import { clamp, fbm3, hash, noise3 } from './Model.mjs';

const TAU = Math.PI * 2;
const MUD = hex('#7c6242');

/** Painted plates with seams, bolts, worn rims and mud towards the ground. */
export const plate = (color, { px = 15, py = 11, seam = 0.55, gloss = 0.22, bolts = true, mud = 1, house = false } = {}) => {
    const base = house ? undefined : hex(color);
    return { clean: true, shade(o, s, t, w, h, x, y, z, seed) {
        const nx = px ? Math.max(1, Math.round(w / px)) : 1, ny = py ? Math.max(1, Math.round(h / py)) : 1;
        const a = (s / Math.max(1e-6, w)) * nx, b = (t / Math.max(1e-6, h)) * ny;
        const i = Math.floor(a), j = Math.floor(b), pw = w / nx, ph = h / ny;
        const u = (a - i) * pw, v = (b - j) * ph;
        const e = Math.min(nx > 1 ? Math.min(u, pw - u) : 99, ny > 1 ? Math.min(v, ph - v) : 99);
        let k = 0.96 + (hash(i, j, seed) - 0.5) * 0.07 + (noise3(x * 0.22, y * 0.22, z * 0.22) - 0.5) * 0.12;
        const rim = Math.min(s, w - s, t, h - t);
        if (e < 0.42) {
            k *= seam;
        }
        else if (e < 0.95 || (rim < 0.5 && noise3(x * 0.9, y * 0.9, z * 0.9) > 0.45)) {
            k *= 1.13;
        }
        if (bolts && pw > 6 && ph > 5 && w > 6 && h > 5) {
            const bu = Math.min(Math.abs(u - 1.7), Math.abs(pw - u - 1.7)), bv = Math.min(Math.abs(v - 1.7), Math.abs(ph - v - 1.7));
            if (bu < 0.45 && bv < 0.45) {
                k *= 0.72;
            }
        }
        if (house) {
            o.r = o.g = o.b = 205 * k;
            o.house = true;
        }
        else {
            o.r = base[0] * k;
            o.g = base[1] * k;
            o.b = base[2] * k;
        }
        o.gloss = gloss;
        if (mud) {
            const q = clamp((11 - z) / 11) * 0.75 + (fbm3(x * 0.16, y * 0.16, z * 0.2, 2) - 0.5) * 0.9;
            if (q > 0.42) {
                const c = clamp((q - 0.42) * 3) * 0.62 * mud;
                if (o.house) {
                    o.r = o.g = o.b = o.r * (1 - c * 0.45);
                }
                else {
                    o.r += (MUD[0] - o.r) * c;
                    o.g += (MUD[1] - o.g) * c;
                    o.b += (MUD[2] - o.b) * c;
                }
            }
        }
    } };
};
export const team = (options) => plate(undefined, { house: true, gloss: 0.3, ...options });
export const paint = (color, gloss = 0.2) => plate(color, { px: 0, py: 0, bolts: false, gloss, mud: 0 });
export const metal = (color, gloss = 0.42) => {
    const c = hex(color);
    return { clean: true, shade(o, s, t, w, h, x, y, z) {
        const k = 0.94 + (noise3(x * 0.5, y * 0.5, z * 0.5) - 0.5) * 0.16;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
        o.gloss = gloss;
    } };
};
export const glow = (color, emit = 1) => {
    const c = hex(color);
    return { clean: true, noShadow: true, shade(o) {
        [o.r, o.g, o.b] = c;
        o.emit = emit;
    } };
};
/** Window that mirrors the sky, with a slanted streak. */
const pane = (color = '#1d3658') => {
    const c = hex(color);
    return { clean: true, shade(o, s, t, w, h) {
        const f = (s / Math.max(1, w) + (t / Math.max(1, h)) * 0.6) % 1, k = 0.8 + (t / Math.max(1, h)) * 0.7 + (f > 0.2 && f < 0.36 ? 0.9 : 0);
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
        o.gloss = 0.5;
        o.mirror = 0.22;
    } };
};
const slats = (color = '#4c5160', pitch = 1.7, across = false) => {
    const c = hex(color);
    return { clean: true, shade(o, s, t) {
        const v = ((across ? s : t) % pitch) / pitch, k = v < 0.45 ? 0.28 : 0.8 + v * 0.5;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
    } };
};
const stripes = (a = '#f2b61c', b = '#26222a', pitch = 5) => {
    const A = hex(a), B = hex(b);
    return { clean: true, shade(o, s, t, w, h, x, y, z) {
        const c = (((s + t) % pitch) + pitch) % pitch < pitch / 2 ? A : B, k = 0.92 + noise3(x * 0.7, y * 0.7, z * 0.7) * 0.14;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
    } };
};
const canvas = (color = '#8a845a') => {
    const c = hex(color);
    return { clean: true, shade(o, s, t, w, h, x, y, z) {
        const k = 0.72 + noise3(x * 0.55, y * 0.55, z * 0.55) * 0.5;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
    } };
};

/** Crystal: clear facets from deep to light, shines by itself. */
export const crystal = (deep, bright, emit = 0.35) => {
    const a = hex(deep), b = hex(bright);
    return { clean: true, shade(o, s, t, w, h, x, y, z) {
        const f = noise3(x * 0.35 + o.nx * 3, y * 0.35 + o.ny * 3, z * 0.35 + o.nz * 3), k = f > 0.62 ? 1 : f > 0.48 ? 0.62 : f > 0.36 ? 0.3 : 0;
        o.r = a[0] + (b[0] - a[0]) * k;
        o.g = a[1] + (b[1] - a[1]) * k;
        o.b = a[2] + (b[2] - a[2]) * k;
        o.gloss = 0.7;
        o.mirror = 0.25;
        o.emit = emit * (0.4 + k);
    } };
};
/** Blotches of three colours with hard borders. */
const camouflage = (colors, size = 0.09) => {
    const list = colors.map(hex);
    return { clean: true, shade(o, s, t, w, h, x, y, z) {
        const f = fbm3(x * size, y * size, z * size * 1.4, 2), c = list[f < 0.42 ? 0 : f < 0.55 ? 1 : 2];
        const rim = Math.min(s, w - s, t, h - t), k = (rim < 0.5 ? 1.14 : 1) * (0.95 + noise3(x * 0.7, y * 0.7, z * 0.7) * 0.1);
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
        o.gloss = 0.15;
    } };
};

export const T = {
    cream: plate('#ddd4ba'), creamPlain: plate('#ddd4ba', { px: 0, py: 0 }), warm: plate('#b3a992'), warmPlain: plate('#b3a992', { px: 0, py: 0 }), grey: plate('#8b8b8a'), greyPlain: plate('#8b8b8a', { px: 0, py: 0 }),
    dark: plate('#5a5f6c'), darkPlain: plate('#5a5f6c', { px: 0, py: 0 }), sovietBody: plate('#a89c84'), sovietPlain: plate('#a89c84', { px: 0, py: 0 }), white: plate('#ece8da', { mud: 0 }), whitePlain: plate('#ece8da', { px: 0, py: 0, mud: 0 }),
    olive: plate('#7c7a54'), olivePlain: plate('#7c7a54', { px: 0, py: 0 }), sand: plate('#c8a870'),
    team: team(), teamPlain: team({ px: 0, py: 0 }), teamClean: team({ px: 0, py: 0, mud: 0, bolts: false }),
    gun: metal('#444c62'), gunLight: metal('#6a7288'), steel: metal('#9aa2ac'), chrome: metal('#d4dade', 0.72), black: metal('#23242e', 0.25), copper: metal('#c87838', 0.5), brass: metal('#d8aa48', 0.5),
    track: metal('#333950', 0.5), cleat: metal('#525a74', 0.55), rubber: metal('#262a3a', 0.2), rim: metal('#8d8f98', 0.35), inside: paint('#1b1c26', 0),
    glass: pane(), glassCyan: pane('#2c6a88'), slats: slats(), slatsWarm: slats('#8a8272'), slatsAcross: slats('#4c5160', 1.7, true), hazard: stripes(), camo: camouflage(['#5f7440', '#8f9a58', '#d2cba4']), craneYellow: plate('#ecae24', { px: 0, py: 0, bolts: false }), crystal: crystal('#2a6cc0', '#c4f4ff'), radiant: glow('#9cff3a', 0.75), crystalCore: crystal('#7cc8ff', '#ffffff', 0.8), canvas: canvas(), wood: canvas('#8a6238'), rust: metal('#8c5a3a', 0.15),
    lamp: glow('#fff4cc', 0.8), red: glow('#ff3a24', 0.75), amber: glow('#ffb020', 0.8), green: glow('#5cff6c', 0.8), cyan: glow('#6ce8ff', 0.9), blue: glow('#5aa8ff', 0.9), violet: glow('#c070ff', 0.9),
};

/** Box with all edges bevelled by `c`. `side` = faces towards ±y, `front` = +x, `back` = -x. */
export function block(m, x0, y0, z0, x1, y1, z1, mat, { c = 0.7, top = mat, side = mat, front = mat, back = front, edge = mat } = {}) {
    if (x1 < x0) {
        [x0, x1] = [x1, x0];
    }
    if (y1 < y0) {
        [y0, y1] = [y1, y0];
    }
    c = Math.min(c, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2);
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1];
    const s = Math.SQRT1_2, r = 1 / Math.sqrt(3);
    const L = (v, i) => v[i] + (i ? -c : c);
    m.poly([[L(X, 0), L(Y, 0), z1], [L(X, 1), L(Y, 0), z1], [L(X, 1), L(Y, 1), z1], [L(X, 0), L(Y, 1), z1]], [0, 0, 1], top);
    m.poly([[L(X, 0), L(Y, 0), z0], [L(X, 1), L(Y, 0), z0], [L(X, 1), L(Y, 1), z0], [L(X, 0), L(Y, 1), z0]], [0, 0, -1], side);
    for (const i of [0, 1]) {
        const d = i ? 1 : -1;
        m.poly([[X[i], L(Y, 0), L(Z, 0)], [X[i], L(Y, 1), L(Z, 0)], [X[i], L(Y, 1), L(Z, 1)], [X[i], L(Y, 0), L(Z, 1)]], [d, 0, 0], i ? front : back);
        m.poly([[L(X, 0), Y[i], L(Z, 0)], [L(X, 1), Y[i], L(Z, 0)], [L(X, 1), Y[i], L(Z, 1)], [L(X, 0), Y[i], L(Z, 1)]], [0, d, 0], side);
        for (const j of [0, 1]) {
            const e = j ? 1 : -1;
            m.poly([[X[i], L(Y, 0), L(Z, j)], [X[i], L(Y, 1), L(Z, j)], [L(X, i), L(Y, 1), Z[j]], [L(X, i), L(Y, 0), Z[j]]], [d * s, 0, e * s], edge);
            m.poly([[L(X, 0), Y[i], L(Z, j)], [L(X, 1), Y[i], L(Z, j)], [L(X, 1), L(Y, i), Z[j]], [L(X, 0), L(Y, i), Z[j]]], [0, d * s, e * s], edge);
            m.poly([[X[i], L(Y, j), L(Z, 0)], [X[i], L(Y, j), L(Z, 1)], [L(X, i), Y[j], L(Z, 1)], [L(X, i), Y[j], L(Z, 0)]], [d * s, e * s, 0], edge);
            for (const k of [0, 1]) {
                m.poly([[X[i], L(Y, j), L(Z, k)], [L(X, i), Y[j], L(Z, k)], [L(X, i), L(Y, j), Z[k]]], [d * r, e * r, (k ? 1 : -1) * r], edge);
            }
        }
    }
    return m;
}
const shrink = (points, c) => {
    // Convex outline moved inwards by c.
    const n = points.length, cx = points.reduce((a, p) => a + p[0], 0) / n, cy = points.reduce((a, p) => a + p[1], 0) / n;
    const lines = points.map((p, i) => {
        const q = points[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
        let nx = dy / l, ny = -dx / l;
        if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) {
            nx = -nx;
            ny = -ny;
        }
        return [nx, ny, nx * p[0] + ny * p[1] - c];
    });
    return points.map((p, i) => {
        const a = lines[(i + n - 1) % n], b = lines[i], d = a[0] * b[1] - a[1] * b[0];
        return Math.abs(d) < 1e-4 ? [p[0] - b[0] * c, p[1] - b[1] * c] : [(a[2] * b[1] - a[1] * b[2]) / d, (a[0] * b[2] - a[2] * b[0]) / d];
    });
};
/** Side view [[x, z], ...] (convex) as a solid between y0 and y1, rims bevelled by c. `sides[i]` = material of the face after point i. */
export function slab(m, outline, y0, y1, mat, { c = 0.8, sides = [], end = mat, edge = mat } = {}) {
    const inner = shrink(outline, c), n = outline.length;
    const cx = outline.reduce((a, p) => a + p[0], 0) / n, cz = outline.reduce((a, p) => a + p[1], 0) / n;
    for (let i = 0; i < n; i++) {
        const p = outline[i], q = outline[(i + 1) % n], P = inner[i], Q = inner[(i + 1) % n];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 1e-6) {
            continue;
        }
        let nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
        if (nx * (p[0] - cx) + nz * (p[1] - cz) < 0) {
            nx = -nx;
            nz = -nz;
        }
        const wide = y1 - y0 - 2 * c;
        m.poly([[p[0], y0 + c, p[1]], [p[0], y1 - c, p[1]], [q[0], y1 - c, q[1]], [q[0], y0 + c, q[1]]], [nx, 0, nz], sides[i] ?? mat, [[0, 0], [wide, 0], [wide, l], [0, l]], [wide, l]);
        for (const s of [-1, 1]) {
            const y = s > 0 ? y1 : y0;
            m.poly([[p[0], y - s * c, p[1]], [q[0], y - s * c, q[1]], [Q[0], y, Q[1]], [P[0], y, P[1]]], [nx * 0.7, s * 0.7, nz * 0.7], edge);
        }
    }
    m.poly(inner.map(([x, z]) => [x, y1, z]), [0, 1, 0], end);
    m.poly(inner.map(([x, z]) => [x, y0, z]), [0, -1, 0], end);
    return m;
}
/** Upright solid over a convex outline [[x, y], ...]: leaning walls, bevelled rim. */
export function tower(m, outline, z0, z1, mat, { taper = 0.85, c = 0.8, ox = 0, top = mat, edge = mat, sides = [] } = {}) {
    const n = outline.length, cx = outline.reduce((a, p) => a + p[0], 0) / n, cy = outline.reduce((a, p) => a + p[1], 0) / n;
    const rim = outline.map(([x, y]) => [cx + (x - cx) * taper + ox, cy + (y - cy) * taper]), inner = shrink(rim, c);
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, p = outline[i], q = outline[j], P = rim[i], Q = rim[j];
        const a = [q[0] - p[0], q[1] - p[1], 0], b = [P[0] - p[0], P[1] - p[1], z1 - c - z0];
        let N = [a[1] * b[2], -a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = Math.hypot(...N) || 1;
        N = N.map((v) => v / l);
        if (N[0] * ((p[0] + q[0]) / 2 - cx) + N[1] * ((p[1] + q[1]) / 2 - cy) < 0) {
            N = N.map((v) => -v);
        }
        m.poly([[...p, z0], [...q, z0], [...Q, z1 - c], [...P, z1 - c]], N, sides[i] ?? mat);
        m.poly([[...P, z1 - c], [...Q, z1 - c], [...inner[j], z1], [...inner[i], z1]], [N[0] * 0.6, N[1] * 0.6, 0.75], edge);
    }
    m.poly(inner.map(([x, y]) => [x, y, z1]), [0, 0, 1], top);
    m.poly(outline.map(([x, y]) => [x, y, z0]), [0, 0, -1], mat);
    return m;
}

export function wheel(m, x, y, z, r, w, { rim = T.rim, tyre = T.rubber, bolts = 6, dish = 0.62 } = {}) {
    const s = y < 0 ? -1 : 1;
    m.push().move(x, y, z).rotX((-s * Math.PI) / 2);
    m.lathe(0, 0, [[r * 0.8, -w / 2], [r * 0.96, -w * 0.42], [r, -w * 0.25], [r, w * 0.25], [r * 0.96, w * 0.42], [r * 0.8, w / 2], [r * dish, w / 2]], tyre, { n: 22, open: true });
    m.lathe(0, 0, [[r * dish + 0.1, w / 2 - 0.1], [r * dish, w * 0.38], [r * 0.34, w * 0.3], [r * 0.3, w * 0.56], [r * 0.18, w * 0.62], [0.02, w * 0.62]], rim, { n: 22, open: true });
    for (let i = 0; i < bolts; i++) {
        const a = (i / bolts) * TAU;
        m.cyl(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, w * 0.3, w * 0.42, r * 0.07, r * 0.07, T.black, { n: 6 });
    }
    return m.pop();
}
/** Track of one side: links laid around the wheels. `y` = middle, `w` = width of the band. */
export function track(m, { x0, x1, y, w = 9, high = 15, road = 5, r = 4.6, rise = 5.5, sprocket = r, rollers = true, link = 2.7, rim = T.rim } = {}) {
    const t = 1.1, s = y < 0 ? -1 : 1;
    const front = [x1 - sprocket - t, high - sprocket - t], back = [x0 + sprocket + t, high - sprocket - t];
    const first = x0 + rise + r, last = x1 - rise - r;
    const circles = [[...front, sprocket], [...back, sprocket], [first, r + t, r], [last, r + t, r]];
    const cloud = circles.flatMap(([cx, cz, cr]) => Array.from({ length: 28 }, (_, i) => [cx + Math.cos((i / 28) * TAU) * (cr + t / 2), cz + Math.sin((i / 28) * TAU) * (cr + t / 2)]));
    const loop = hullOf(cloud);
    const length = loop.reduce((a, p, i) => a + Math.hypot(loop[(i + 1) % loop.length][0] - p[0], loop[(i + 1) % loop.length][1] - p[1]), 0);
    const n = Math.round(length / link), step = length / n;
    let i = 0, done = 0;
    for (let k = 0; k < n; k++) {
        const want = (k + 0.5) * step;
        for (;;) {
            const p = loop[i % loop.length], q = loop[(i + 1) % loop.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
            if (done + l >= want) {
                const f = (want - done) / l;
                const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
                m.push().move(p[0] + (q[0] - p[0]) * f, y, p[1] + (q[1] - p[1]) * f).rotY(-a);
                // The loop runs against the clock, so outside is -z of the link.
                m.box(-step * 0.42, -w / 2, -t / 2, step * 0.42, w / 2, t / 2, T.track);
                m.box(-step * 0.2, -w / 2 + 0.3, -t * 1.05, step * 0.16, w / 2 - 0.3, -t / 2, T.cleat);
                m.box(-step * 0.5, s * (w / 2 - 1.1), -t * 0.4, step * 0.5, s * (w / 2 + 0.25), t * 0.4, T.cleat);
                m.pop();
                break;
            }
            done += l;
            i++;
        }
    }
    const face = y + s * (w / 2 - 2.2);
    for (let k = 0; k < road; k++) {
        const x = first + ((last - first) * k) / Math.max(1, road - 1);
        wheel(m, x, face, r + t, r, w * 0.55, { rim });
        if (rollers && k > 0 && k < road - 1 && high > r * 2 + 6) {
            wheel(m, x + (last - first) / road / 2 - r * 0.4, face, high - t * 2 - 1.5, 1.6, w * 0.4, { rim, bolts: 0 });
        }
    }
    for (const [cx, cz] of [front, back]) {
        wheel(m, cx, face, cz, sprocket * 0.96, w * 0.5, { rim, tyre: rim, bolts: 8 });
    }
    m.box(first, y - s * w * 0.45, r * 0.8, last, y + s * w * 0.1, high - 3, T.inside);
    return m;
}
function hullOf(points) {
    const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => {
        const out = [];
        for (const q of list) {
            while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (q[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (q[0] - out.at(-2)[0]) <= 0) {
                out.pop();
            }
            out.push(q);
        }
        out.pop();
        return out;
    };
    return [...half(p), ...half(p.reverse())];
}

/** Gun barrel along +x from (x, y, z). Returns the muzzle. */
export function gun(m, x, y, z, length, r, { mat = T.gun, light = T.gunLight, sleeve = 0.34, evacuator = 0.56, brake = true, pitch = 0, n = 16 } = {}) {
    m.push().move(x, y, z).rotY(Math.PI / 2 - pitch);
    m.lathe(0, 0, [[r * 1.5, 0], [r * 1.5, length * sleeve * 0.55], [r * 1.22, length * sleeve * 0.62], [r * 1.18, length * sleeve], [r, length * (sleeve + 0.03)], [r * 0.92, length]], mat, { n, open: true });
    if (evacuator) {
        m.lathe(0, 0, [[r, length * (evacuator - 0.07)], [r * 1.45, length * (evacuator - 0.05)], [r * 1.45, length * (evacuator + 0.05)], [r, length * (evacuator + 0.07)]], light, { n, open: true });
    }
    if (brake) {
        m.lathe(0, 0, [[r, length - r * 3.4], [r * 1.55, length - r * 3.1], [r * 1.55, length - r * 2.1], [r * 1.12, length - r * 2], [r * 1.12, length - r * 1.5], [r * 1.6, length - r * 1.4], [r * 1.6, length], [r * 0.75, length], [r * 0.7, length - r * 2]], light, { n, open: true });
    }
    else {
        m.lathe(0, 0, [[r, length - r * 1.6], [r * 1.25, length - r * 1.5], [r * 1.25, length], [r * 0.72, length], [r * 0.7, length - r * 2]], light, { n, open: true });
    }
    m.cyl(0, 0, length - r * 2.2, length - r * 2.1, r * 0.72, r * 0.72, T.inside, { n });
    m.pop();
    return [x + Math.cos(pitch) * length, y, z + Math.sin(pitch) * length];
}
export function hatch(m, x, y, z, r = 3.4, mat = T.warmPlain) {
    m.lathe(x, y, [[r * 1.18, z], [r * 1.18, z + 0.8], [r, z + 1], [r, z + 1.5], [r * 0.82, z + 2]], mat, { n: 18 });
    m.box(x - r * 0.5, y - 0.35, z + 2, x + r * 0.5, y + 0.35, z + 2.5, T.gun);
    for (const a of [0.7, 2, 3.4]) {
        m.push().move(x, y, z).rotZ(a);
        m.box(r * 0.95, -0.9, 0.8, r * 1.4, 0.9, 2.3, T.glass);
        m.pop();
    }
    return m;
}
/** Machine gun on a roof, pointing to +x. */
export function machineGun(m, x, y, z, { k = 1, yaw = 0, pitch = 0.05 } = {}) {
    m.push().move(x, y, z).rotZ(yaw).scale(k, k, k);
    m.rod([0, 0, 0], [0, 0, 3.4], 0.6, T.gun);
    m.push().move(0, 0, 4).rotY(-pitch);
    m.box(-4, -0.8, -0.8, 3, 0.8, 1, T.gun);
    m.box(-2, 0.8, -1.4, 1.4, 2.6, 0.8, T.olivePlain);
    m.rod([3, 0, 0.2], [11, 0, 0.2], 0.5, T.gunLight, { n: 8 });
    m.rod([3, 0, 0.2], [7, 0, 0.2], 0.85, T.gun, { n: 8 });
    m.pop().pop();
    return m;
}
/** Parts on this layer do not count when the camera fits a subject into the picture. */
export const LOOSE = 9;
export function aerial(m, x, y, z, h, { lean = 0.1, tip = T.red } = {}) {
    const layer = m.l;
    m.cyl(x, y, z, z + 1.6, 1, 0.7, T.black, { n: 8 });
    m.layer(LOOSE);
    m.rod([x, y, z + 1], [x - lean * h, y, z + h], 0.34, T.black, { r1: 0.18, n: 6 });
    m.ball(x - lean * h, y, z + h, 0.7, tip, { n: 8, rows: 5 });
    return m.layer(layer);
}
/** Head lamp with a guard, facing +x. */
export function lamp(m, x, y, z, r = 1.4, light = T.lamp) {
    m.push().move(x, y, z).rotY(Math.PI / 2);
    m.lathe(0, 0, [[r * 0.6, -r * 1.2], [r * 1.15, -r * 0.4], [r * 1.15, r * 0.3]], T.gun, { n: 12, open: true });
    m.lathe(0, 0, [[r, r * 0.1], [r * 0.7, r * 0.5], [0.02, r * 0.62]], light, { n: 12, open: true, smooth: true });
    return m.pop();
}
/** Fuel drum lying along y (or x) with bands. */
export function drum(m, x, y, z, r, l, { mat = T.teamPlain, along = 'y', band = T.gun } = {}) {
    m.push().move(x, y, z);
    if (along === 'y') {
        m.rotX(Math.PI / 2);
    }
    else {
        m.rotY(Math.PI / 2);
    }
    m.lathe(0, 0, [[0.02, -l / 2], [r * 0.7, -l / 2], [r * 0.95, -l * 0.46], [r, -l * 0.4], [r, l * 0.4], [r * 0.95, l * 0.46], [r * 0.7, l / 2], [0.02, l / 2]], mat, { n: 20, open: true });
    for (const k of [-0.25, 0.25]) {
        m.lathe(0, 0, [[r, l * k - 0.5], [r + 0.3, l * k - 0.4], [r + 0.3, l * k + 0.4], [r, l * k + 0.5]], band, { n: 20, open: true });
    }
    return m.pop();
}
export function exhaust(m, x, y, z, { h = 5, r = 1.2, back = 0.6 } = {}) {
    m.pipe([[x, y, z], [x, y, z + h], [x - back * 3, y, z + h + 1.6]], r, T.rust, { n: 10 });
    return m;
}
/** Five pointed star standing on a wall that faces +y or -y (`side`), or lying on a roof (`side` = 0). */
export function star(m, x, y, z, r, mat, side = 0, tilt = 0) {
    m.push().move(x, y, z);
    if (side) {
        m.rotX((-side * Math.PI) / 2).rotZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    m.rotY(tilt);
    const p = Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5, q = i & 1 ? r * 0.4 : r;
        return [q * Math.cos(a), q * Math.sin(a), 0];
    });
    for (let i = 0; i < 10; i++) {
        m.poly([[0, 0, 0.35], p[i], p[(i + 1) % 10]], [0, 0, 1], mat);
    }
    return m.pop();
}
export function disc(m, x, y, z, r, mat, side = 0) {
    m.push().move(x, y, z);
    if (side) {
        m.rotX((-side * Math.PI) / 2);
    }
    m.cyl(0, 0, -0.1, 0.15, r, r, mat, { n: 24 });
    return m.pop();
}
/** Runs a drawing twice, mirrored: fn(1) and fn(-1). */
export const both = (fn) => {
    fn(1);
    fn(-1);
};
export { TAU };
