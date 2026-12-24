// Surface materials for _render.mjs. shade(o, s, t, w, h, X, Y, Z, seed) writes the colour under neutral light:
// s, t = position on the face in units (t runs up on walls), w, h = size of the face.
import { hex } from './colors.mjs';
import { clamp, fbm3, hash, noise3 } from './Model.mjs';

const set = (o, c, k = 1) => { o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; };
const blend = (o, c, a) => { o.r += (c[0] - o.r) * a; o.g += (c[1] - o.g) * a; o.b += (c[2] - o.b) * a; };
const mul = (o, k) => { o.r *= k; o.g *= k; o.b *= k; };
const mod = (a, b) => ((a % b) + b) % b;
const H = (a, b, s) => hash(a | 0, b | 0, s | 0);
const make = (shade, props = {}) => ({ shade, ...props });

// ---- plain surfaces
export const paint = (color, { grain = 0.1, gloss = 0 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z) => { set(o, c, 1 + (noise3(X * 0.9, Y * 0.9, Z * 0.9) - 0.5) * grain); o.gloss = gloss; });
};
// Cast concrete with joints; `px`, `py` = panel size.
export const concrete = (color = '#a39d90', { px = 20, py = 14, joint = 0.72, stain = 0.35 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const nx = Math.max(1, Math.round(w / px)), ny = Math.max(1, Math.round(h / py));
        const a = (s / Math.max(1e-6, w)) * nx, b = (t / Math.max(1e-6, h)) * ny;
        const i = Math.floor(a), j = Math.floor(b);
        let k = 0.97 + (H(i, j, seed) - 0.5) * 0.1 + (noise3(X * 0.8, Y * 0.8, Z * 0.8) - 0.5) * 0.12;
        const ds = Math.min(a - i, 1 - a + i) * (w / nx), dt = Math.min(b - j, 1 - b + j) * (h / ny);
        if ((nx > 1 && ds < 0.55) || (ny > 1 && dt < 0.55)) k *= joint;
        else if ((nx > 1 && ds < 1.3) || (ny > 1 && dt < 1.3)) k *= 1.05;
        set(o, c, k);
        const f = fbm3(X * 0.09, Y * 0.09, Z * 0.05 + 4, 3);
        if (f > 0.56) { const q = clamp((f - 0.56) * 5) * stain; o.r *= 1 - q * 0.5; o.g *= 1 - q * 0.56; o.b *= 1 - q * 0.62; }
    });
};
// Bolted plates.
export const steel = (color = '#7c8790', { px = 16, py = 12, rivets = true, gloss = 0.22, seam = 0.62 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const nx = Math.max(1, Math.round(w / px)), ny = Math.max(1, Math.round(h / py));
        const a = (s / Math.max(1e-6, w)) * nx, b = (t / Math.max(1e-6, h)) * ny;
        const i = Math.floor(a), j = Math.floor(b), pw = w / nx, ph = h / ny;
        const u = (a - i) * pw, v = (b - j) * ph;
        let k = 0.96 + (H(i, j, seed) - 0.5) * 0.14 + (noise3(X * 0.35, Y * 0.35, Z * 0.35) - 0.5) * 0.12;
        const e = Math.min(u, pw - u, v, ph - v);
        if (e < 0.5) k *= seam;
        else if (e < 1.1) k *= 1.1;
        if (rivets && pw > 7 && ph > 6) {
            const ru = Math.min(Math.abs(u - 2), Math.abs(pw - u - 2)), rv = Math.min(Math.abs(v - 2), Math.abs(ph - v - 2));
            if (ru < 0.65 && rv < 0.65) k *= 1.32;
        }
        set(o, c, k);
        o.gloss = gloss;
        const f = fbm3(X * 0.13 + 3, Y * 0.13, Z * 0.07, 3);
        if (f > 0.62) blend(o, [112, 66, 36], clamp((f - 0.62) * 5) * 0.4);
    });
};
// Ribbed sheet; ribs run up on walls (dir 0) or along s (dir 1).
export const ribbed = (color = '#8a8f8c', { pitch = 3.2, depth = 0.34, dir = 0, gloss = 0.12, sheet = 26 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const q = dir ? t : s, p = dir ? s : t;
        const f = mod(q, pitch) / pitch;
        let k = 1 + (f < 0.5 ? depth * 0.45 : -depth * 0.75) * (Math.abs(f - 0.25) < 0.25 || Math.abs(f - 0.75) < 0.25 ? 1 : 0);
        k *= 0.97 + (H(Math.floor(q / sheet), Math.floor(p / sheet), seed) - 0.5) * 0.12;
        if (mod(p, sheet) < 0.6) k *= 0.8;
        set(o, c, k);
        o.gloss = gloss;
        const r = fbm3(X * 0.1, Y * 0.1, Z * 0.05 + 9, 3);
        if (r > 0.6) blend(o, [118, 68, 36], clamp((r - 0.6) * 5) * 0.42);
    });
};
export const brick = (color = '#8a4632', { bw = 4.2, bh = 2, mortar = '#a89a88' } = {}) => {
    const c = hex(color), m = hex(mortar);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const j = Math.floor(t / bh), a = s + (j & 1) * bw * 0.5, i = Math.floor(a / bw);
        const u = mod(a, bw), v = mod(t, bh);
        set(o, c, 0.86 + H(i, j, seed) * 0.32);
        if (u < 0.45 || v < 0.42) blend(o, m, 0.4);
    });
};
export const planks = (color = '#7a5a3a', { pw = 3, dir = 0 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const q = dir ? t : s, p = dir ? s : t, i = Math.floor(q / pw);
        set(o, c, 0.84 + H(i, 0, seed) * 0.3 + (noise3(p * 0.25, i * 3.1, 1) - 0.5) * 0.2);
        if (mod(q, pw) < 0.5) mul(o, 0.62);
    });
};
// Flat roofs: felt or gravel with patches.
export const roof = (color = '#5c5a56', { patch = 22 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const k = 0.95 + (H(Math.floor(X / patch), Math.floor(Y / patch), seed) - 0.5) * 0.12 + (noise3(X * 1.3, Y * 1.3, 2) - 0.5) * 0.2;
        set(o, c, k);
        if (mod(X, patch) < 0.7 || mod(Y, patch) < 0.7) mul(o, 0.82);
    });
};
// Pitched roof tiles; courses run along s.
export const tiles = (color = '#8c3c28', { pitch = 3, tw = 3.4 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const j = Math.floor(t / pitch), a = s + (j & 1) * tw * 0.5, i = Math.floor(a / tw);
        const v = mod(t, pitch) / pitch, u = mod(a, tw) / tw;
        set(o, c, (0.88 + H(i, j, seed) * 0.26) * (v < 0.24 ? 0.66 : 0.92 + v * 0.18) * (u < 0.14 ? 0.86 : 1));
    });
};
// ---- house colour
export const house = ({ shade = 205, px = 16, py = 14, gloss = 0.16, seam = 0.6 } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const nx = Math.max(1, Math.round(w / px)), ny = Math.max(1, Math.round(h / py));
    const a = (s / Math.max(1e-6, w)) * nx, b = (t / Math.max(1e-6, h)) * ny, i = Math.floor(a), j = Math.floor(b);
    let k = 0.97 + (H(i, j, seed) - 0.5) * 0.08 + (noise3(X * 0.5, Y * 0.5, Z * 0.5) - 0.5) * 0.1;
    const e = Math.min(Math.min(a - i, 1 - a + i) * (w / nx), Math.min(b - j, 1 - b + j) * (h / ny));
    if (nx * ny > 1 && e < 0.55) k *= seam;
    else if (e < 1.2) k *= 1.08;
    o.r = o.g = o.b = shade * k;
    o.house = true;
    o.gloss = gloss;
});
// ---- glass and light
export const glass = (color = '#35506a', { px = 9, py = 8, frame = '#59636b', gloss = 0.7, lit = 0 } = {}) => {
    const c = hex(color), f = hex(frame);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const nx = Math.max(1, Math.round(w / px)), ny = Math.max(1, Math.round(h / py));
        const a = (s / w) * nx, b = (t / h) * ny, i = Math.floor(a), j = Math.floor(b);
        const e = Math.min(Math.min(a - i, 1 - a + i) * (w / nx), Math.min(b - j, 1 - b + j) * (h / ny));
        if (e < 0.55) { set(o, f); return; }
        // the sky mirrored: bright towards the top, a slanted streak
        const g = b - j, k = 0.62 + g * 0.72 + (H(i, j, seed) - 0.5) * 0.26 + (mod((s + t) * 0.09 + H(i, 3, seed), 1) < 0.16 ? 0.3 : 0);
        set(o, c, k);
        o.gloss = gloss;
        if (lit && H(i, j, seed + 5) < lit) { set(o, [252, 208, 120], 0.8 + g * 0.3); o.emit = 0.75; }
    }, { clean: true, snow: 0.2 });
};
export const light = (color = '#ffd880', emit = 1) => { const c = hex(color); return make((o) => { set(o, c); o.emit = emit; }, { clean: true, snow: 0, noShadow: true }); };
export const dark = (color = '#191817') => { const c = hex(color); return make((o, s, t, w, h, X, Y, Z) => set(o, c, 0.9 + noise3(X * 0.5, Y * 0.5, Z * 0.5) * 0.3), { clean: true }); };
// ---- details
export const hazard = ({ pitch = 7, a = '#d8a81c', b = '#1e1c1a' } = {}) => {
    const A = hex(a), B = hex(b);
    return make((o, s, t, w, h, X, Y, Z) => { set(o, mod(s + t, pitch) < pitch / 2 ? A : B, 0.92 + noise3(X, Y, Z) * 0.16); });
};
export const louvre = (color = '#5d666d', { pitch = 2.6, frame = 1.2 } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h) => {
        if (s < frame || t < frame || s > w - frame || t > h - frame) { set(o, c, 1.12); return; }
        const v = mod(t, pitch) / pitch;
        set(o, c, v < 0.42 ? 0.3 : 0.78 + v * 0.42);
    });
};
export const grille = (color = '#4a5056', { pitch = 2.4 } = {}) => {
    const c = hex(color);
    return make((o, s, t) => set(o, c, mod(s, pitch) < pitch * 0.42 || mod(t, pitch) < pitch * 0.42 ? 1.05 : 0.38));
};
// Walls with rows of windows. cols/rows count windows; ww, wh = share of the bay the window takes.
export const windows = (wall, { cols, rows, bw = 11, bh = 12, ww = 0.6, wh = 0.56, glass: g = '#2c3a48', frame = '#c8c0b0', sill = true, lit = 0.12, base = 0, door = -1 } = {}) => {
    const G = hex(g), F = hex(frame);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        wall.shade(o, s, t, w, h, X, Y, Z, seed);
        const nx = cols ?? Math.max(1, Math.round(w / bw)), ny = rows ?? Math.max(1, Math.round((h - base) / bh));
        if (t < base) return;
        const a = (s / w) * nx, b = ((t - base) / (h - base)) * ny, i = Math.floor(a), j = Math.floor(b);
        const pw = w / nx, ph = (h - base) / ny, u = (a - i - 0.5) * pw, v = (b - j - 0.5) * ph;
        const hw = (pw * ww) / 2, hh = (ph * wh) / 2;
        if (j === 0 && i === door) {
            if (Math.abs(u) < hw * 0.8 && v < hh) { set(o, [58, 40, 28], 0.8 + 0.3 * noise3(X, Y, Z)); if (Math.abs(u) > hw * 0.8 - 0.8) set(o, F, 0.8); }
            return;
        }
        if (Math.abs(u) > hw || Math.abs(v) > hh) {
            if (sill && Math.abs(u) < hw + 0.8 && v < -hh && v > -hh - 1.3) mul(o, 1.22);
            else if (Math.abs(u) < hw + 0.6 && v > hh && v < hh + 0.9) mul(o, 0.74);
            return;
        }
        if (hw - Math.abs(u) < 0.55 || hh - Math.abs(v) < 0.55 || (pw * ww > 5 && Math.abs(u) < 0.32)) { set(o, F, 0.92); o.gloss = 0; return; }
        o.house = false;
        const k = 0.6 + (v / hh) * 0.3 + (H(i, j, seed) - 0.5) * 0.35 + (mod(u + v + H(i, j, 2) * 6, 7) < 1.3 ? 0.3 : 0);
        set(o, G, k);
        o.gloss = 0.5;
        if (H(i, j, seed + 11) < lit) { set(o, [246, 200, 112], 0.82 + (v / hh) * 0.16); o.emit = 0.7; }
    });
};
// ---- combinations
// Horizontal bands on a wall: [[t0, t1, material], ...]; negative values count from the top.
export const bands = (base, list) => make((o, s, t, w, h, X, Y, Z, seed) => {
    for (const [a, b, m] of list) {
        const p = a < 0 ? h + a : a, q = b <= 0 ? h + b : b;
        if (t >= p && t < q) { m.shade(o, s, t - p, w, q - p, X, Y, Z, seed + 3); return; }
        if (Math.abs(t - p) < 0.5 || Math.abs(t - q) < 0.5) { base.shade(o, s, t, w, h, X, Y, Z, seed); mul(o, 0.6); return; }
    }
    base.shade(o, s, t, w, h, X, Y, Z, seed);
});
// Rectangular fields on a face: [[s0, t0, s1, t1, material], ...]; values in 0..1 are shares, others units.
export const fields = (base, list, { rim = 0.7 } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const U = (v, d) => (v >= 0 && v <= 1 ? v * d : v < 0 ? d + v : v);
    for (const [a, b, c, d, m] of list) {
        const s0 = U(a, w), t0 = U(b, h), s1 = U(c, w), t1 = U(d, h);
        if (s < s0 || s >= s1 || t < t0 || t >= t1) continue;
        m.shade(o, s - s0, t - t0, s1 - s0, t1 - t0, X, Y, Z, seed + 7);
        if (Math.min(s - s0, s1 - s, t - t0, t1 - t) < rim) mul(o, 0.55);
        return;
    }
    base.shade(o, s, t, w, h, X, Y, Z, seed);
});
// Ground slab with a kerb and wear; `mark(x, y, w, d)` may return a colour for painted lines.
export const apron = (color = '#77746d', { slab = 20, kerb = 2, mark } = {}) => {
    const c = hex(color);
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const e = Math.min(s, w - s, t, h - t);
        const i = Math.floor(X / slab), j = Math.floor(Y / slab);
        let k = 0.95 + (H(i, j, seed) - 0.5) * 0.12 + (noise3(X * 0.9, Y * 0.9, 0) - 0.5) * 0.14;
        if (mod(X, slab) < 0.7 || mod(Y, slab) < 0.7) k *= 0.74;
        const f = fbm3(X * 0.07, Y * 0.07, 11, 3);
        if (f > 0.55) k *= 1 - clamp((f - 0.55) * 4) * 0.34;
        set(o, c, k);
        const m = mark?.(s, t, w, h);
        if (m && noise3(X * 0.6, Y * 0.6, 8) > 0.26) blend(o, hex(m), 0.78);
        if (e < kerb) { set(o, c, 1.18); if (e > kerb - 0.7) mul(o, 0.6); }
    });
};
export { set };
