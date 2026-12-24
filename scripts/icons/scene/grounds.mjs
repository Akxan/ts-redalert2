import { hex } from '../models/colors.mjs';
import { fbm3, hash, noise3 } from '../models/Model.mjs';
import { clamp, smooth } from '../render/math.mjs';

const put = (o, c, k = 1) => {
    o.r = c[0] * k;
    o.g = c[1] * k;
    o.b = c[2] * k;
};
const blend = (o, c, a) => {
    o.r += (c[0] - o.r) * a;
    o.g += (c[1] - o.g) * a;
    o.b += (c[2] - o.b) * a;
};
const mod = (a, b) => ((a % b) + b) % b;
/** Fine pattern fades to its mean where a pixel covers more than one mark of it. */
const detail = (o, size) => clamp(1.6 - (o.footprint / size) * 1.3);
const pick = (tones, v) => tones[clamp(Math.floor(v * tones.length), 0, tones.length - 1)];

export const GRASS = ['#466233', '#59783e', '#66863b', '#718e47', '#7d9d48', '#8caa4a', '#9eb54f', '#b5c865'].map(hex);
export const DRY = ['#6e6236', '#86783e', '#9c8a46', '#ae9a4e', '#bcaa5a', '#cbb968', '#d8c87a'].map(hex);

/**
 * Ground in patches of a few clear tones.
 * `bare(x, y)` 0..1 = trodden down to the soil, `flowers` = share of meadow with blossoms, `unit` = size of the marks.
 */
export const meadow = ({ tones = GRASS, soil = '#8a6c48', flowers = 0.35, unit = 1, bare } = {}) => {
    const earth = hex(soil);
    const blossoms = ['#fff6e0', '#ffd84a', '#ff9ab8', '#f4f0ff'].map(hex);
    return { clean: true, shade(o, s, t, w, h, x, y) {
        const X = x / unit, Y = y / unit;
        const large = fbm3(X * 0.022, Y * 0.022, 3, 3), small = noise3(X * 0.16, Y * 0.16, 5);
        const blades = noise3(X * 1.1, Y * 0.42, 7) - 0.5;
        const v = clamp((large - 0.32) * 1.7 + (small - 0.5) * 0.42 + blades * 0.5 * detail(o, 1.6 * unit));
        put(o, pick(tones, v));
        if (flowers) {
            const cell = 3.4, i = Math.floor(X / cell), j = Math.floor(Y / cell);
            const bed = noise3(X * 0.045 + 11, Y * 0.045, 2);
            if (bed > 1 - flowers && hash(i, j, 21) < 0.42) {
                const d = Math.hypot(mod(X, cell) - 0.9 - hash(i, j, 1) * 1.6, mod(Y, cell) - 0.9 - hash(i, j, 2) * 1.6);
                if (d < 0.62) {
                    blend(o, blossoms[Math.floor(noise3(X * 0.05, Y * 0.05, 9) * 3.99)], detail(o, 1.1 * unit));
                }
            }
        }
        const worn = bare ? bare(x, y) + (noise3(X * 0.3, Y * 0.3, 4) - 0.5) * 0.5 : 0;
        if (worn > 0.42) {
            put(o, earth, 0.8 + noise3(X * 0.5, Y * 0.5, 6) * 0.4);
            if (worn < 0.52) {
                blend(o, tones[0], 0.5);
            }
        }
    } };
};

export const sand = ({ tones = ['#a07a48', '#b88e54', '#caa062', '#d8b070', '#e4c284', '#f0d49a'], unit = 1 } = {}) => {
    const list = tones.map(hex);
    return { clean: true, shade(o, s, t, w, h, x, y) {
        const X = x / unit, Y = y / unit;
        const large = fbm3(X * 0.02, Y * 0.02, 5, 3), ripple = Math.sin(X * 0.5 + Y * 0.22 + noise3(X * 0.08, Y * 0.08, 2) * 7) * 0.5;
        put(o, pick(list, clamp((large - 0.3) * 1.5 + ripple * 0.22 * detail(o, 6 * unit) + (noise3(X * 0.9, Y * 0.9, 3) - 0.5) * 0.2)));
    } };
};

export const snowfield = ({ unit = 1, bare } = {}) => {
    const list = ['#93abc6', '#aec4da', '#c8d9e8', '#dde9f2', '#eef5f8', '#fbfdfc'].map(hex);
    const earth = hex('#7d7468');
    return { clean: true, shade(o, s, t, w, h, x, y) {
        const X = x / unit, Y = y / unit;
        const large = fbm3(X * 0.02 + 5, Y * 0.02, 5, 3), drift = noise3(X * 0.11, Y * 0.05, 2);
        put(o, pick(list, clamp((large - 0.2) * 1.3 + (drift - 0.5) * 0.5)));
        if (bare && bare(x, y) + (noise3(X * 0.3, Y * 0.3, 4) - 0.5) * 0.5 > 0.45) {
            blend(o, earth, 0.75);
        }
    } };
};

/** Slabs of a base with yellow lines every `lines` slabs. */
export const paving = ({ color = '#a39c8c', slab = 26, lines = 0, unit = 1, line = '#e8b830' } = {}) => {
    const base = hex(color), yellow = hex(line);
    return { clean: true, shade(o, s, t, w, h, x, y) {
        const X = x / unit, Y = y / unit;
        const i = Math.floor(X / slab), j = Math.floor(Y / slab);
        const u = mod(X, slab), v = mod(Y, slab), e = Math.min(u, slab - u, v, slab - v);
        let k = 0.9 + hash(i, j, 3) * 0.16 + (noise3(X * 0.6, Y * 0.6, 1) - 0.5) * 0.12;
        const stain = fbm3(X * 0.05, Y * 0.05, 8, 3);
        k *= stain > 0.56 ? 1 - (stain - 0.56) * 1.6 : 1;
        if (e < 0.7) {
            k *= 0.66;
        }
        else if (e < 1.6) {
            k *= 1.08;
        }
        put(o, base, k);
        if (lines && mod(j, lines) === 0 && v > slab * 0.38 && v < slab * 0.62 && noise3(X * 0.5, Y * 0.5, 9) > 0.24) {
            blend(o, yellow, 0.85);
        }
    } };
};

/** Road along x with a dashed line, meadow or sand on both sides. */
export const road = (side, { width = 60, middle = 0, unit = 1 } = {}) => {
    const tar = hex('#62645f'), kerb = hex('#cfc7b2'), yellow = hex('#eeb92e');
    return { clean: true, shade(o, s, t, w, h, x, y, z, seed) {
        const Y = y - middle, d = Math.abs(Y) - width / 2;
        if (d > 5 * unit) {
            side.shade(o, s, t, w, h, x, y, z, seed);
            return;
        }
        if (d > 0) {
            put(o, kerb, (mod(x, 14 * unit) < 0.9 * unit ? 0.7 : 1) * (d > 4 * unit ? 0.72 : 0.94 + noise3(x * 0.5, y * 0.5, 2) * 0.12));
            return;
        }
        put(o, tar, 0.88 + noise3(x * 0.8 / unit, y * 0.8 / unit, 4) * 0.18 + (fbm3(x * 0.03, y * 0.03, 6, 2) - 0.5) * 0.3);
        if (Math.abs(Y) < 1.6 * unit && mod(x, 26 * unit) < 15 * unit) {
            blend(o, yellow, 0.92);
        }
        else if (d > -4 * unit && d < -2.6 * unit) {
            blend(o, kerb, 0.7);
        }
    } };
};

/**
 * Water in a few level tones with cream dashes. `right` = direction across the picture, so dashes lie level.
 * `foam(x, y)` 0..1 = white water around hulls.
 */
export const sea = ({ tones = ['#0f3a5e', '#134566', '#1b5570', '#2a6a80', '#3f8092', '#62a0aa'], crest = '#e6ecd8', unit = 1, right = [0, 1], swell = 1, foam } = {}) => {
    const list = tones.map(hex), cream = hex(crest), white = hex('#f4f8f0');
    return { clean: true, shade(o, s, t, w, h, x, y) {
        const across = (x * right[0] + y * right[1]) / unit, along = (x * right[1] - y * right[0]) / unit;
        const near = detail(o, 9 * unit);
        const wave = Math.sin(along * 0.21 + noise3(across * 0.03, along * 0.03, 2) * 9) * 0.5 + (noise3(across * 0.05, along * 0.17, 4) - 0.5) * 1.5;
        const fine = noise3(across * 0.16, along * 0.62, 6) - 0.5;
        const tilt = (Math.cos(along * 0.21 + noise3(across * 0.03, along * 0.03, 2) * 9) * 0.1 + fine * 0.22) * near * swell;
        const side = (noise3(across * 0.13 + 7, along * 0.3, 3) - 0.5) * 0.16 * near * swell;
        const lx = right[0], ly = right[1], ax = right[1], ay = -right[0];
        const l = Math.hypot(1, tilt, side);
        o.nx = (ax * tilt + lx * side) / l;
        o.ny = (ay * tilt + ly * side) / l;
        o.nz = 1 / l;
        const v = 0.46 + wave * 0.24 * (0.4 + near * 0.6) + fine * 0.3 * near;
        put(o, pick(list, v));
        o.mirror = 0.16;
        if (noise3(across * 0.075, along * 0.62, 12) + wave * 0.08 > 0.81 && near > 0.2) {
            blend(o, cream, 0.75);
            o.mirror = 0;
        }
        const f = foam ? foam(x, y) : 0;
        if (f > 0) {
            const pattern = noise3(x * 0.34 / unit, y * 0.34 / unit, 5) * 0.6 + noise3(x * 0.9 / unit, y * 0.9 / unit, 8) * 0.4;
            if (pattern < f * 0.9 + 0.08) {
                blend(o, white, pattern < f * 0.62 ? 0.96 : 0.6);
                o.mirror = 0;
                o.nx = o.ny = 0;
                o.nz = 1;
            }
        }
    } };
};
export { smooth };
