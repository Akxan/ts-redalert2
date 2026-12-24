// Trees, street lamps, signs, ore drills and rocks. Models stand around (0, 0), the middle of their cell.
import { rng } from './colors.mjs';
import { K, M, S } from './kit.mjs';
import { TAU, lattice, oct } from './parts.mjs';
import { clamp, hash, noise3 } from './Model.mjs';
import { hex } from './colors.mjs';

// Leaves: noise in two sizes makes clumps with dark gaps; brighter towards the top of the crown.
const leaves = (light, dark, z0, z1, { scale = 1, flower } = {}) => {
    const a = hex(light), b = hex(dark), f = flower && hex(flower);
    return { shade(o, s, t, w, h, X, Y, Z) {
        const n = noise3(X * 0.34 * scale, Y * 0.34 * scale, Z * 0.34 * scale), g = noise3(X * 1.3 * scale, Y * 1.3 * scale, Z * 1.3 * scale), up = clamp((Z - z0) / (z1 - z0));
        const q = clamp(0.1 + n * 0.62 + (g - 0.42) * 0.95), k = 0.62 + up * 0.5 + (g > 0.72 ? 0.18 : 0);
        for (const [i, c] of ['r', 'g', 'b'].entries()) o[c] = (b[i] + (a[i] - b[i]) * q) * k;
        if (f && g > 0.7 && n > 0.42) { o.r = f[0]; o.g = f[1]; o.b = f[2]; }
    } };
};
const bark = (color) => { const c = hex(color); return { shade(o, s, t, w, h, X, Y, Z) { const k = 0.72 + noise3(X * 1.8, Y * 1.8, Z * 0.35) * 0.6; o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; } }; };
const BARK = bark('#6b5238'), GREYBARK = bark('#7a7064'), DARKBARK = bark('#4c3a28');
const birch = { shade(o, s, t, w, h, X, Y, Z) { const d = noise3(X * 0.8, Y * 0.8, Z * 0.9) > 0.68; const k = d ? 0.3 : 0.9 + noise3(X, Y, Z * 2) * 0.2; o.r = 214 * k; o.g = 208 * k; o.b = 192 * k; } };
// Crown of many small clumps on an ellipsoid; normals lean outwards from its middle, so it is lit as one volume.
function crown(m, c, R, n, r, leaf, { size = [0.2, 0.36], shell = 0.55, tufts = 1 } = {}) {
    const first = m.mat.length;
    const put = (rad, s, seg, rows) => { const a = r() * TAU, z = r() * 2 - 0.75, q = Math.sqrt(Math.max(0, 1 - Math.min(1, z * z))), k = R[0] * s; m.push().move(c[0] + Math.cos(a) * q * R[0] * rad, c[1] + Math.sin(a) * q * R[1] * rad, c[2] + Math.min(1, z) * R[2] * rad).rotZ(r() * 3).scale(k * (0.85 + r() * 0.4), k, k * 0.8); m.ball(0, 0, 0, 1, leaf, { n: seg, rows }); m.pop(); };
    for (let i = 0; i < n; i++) put(shell + (0.86 - shell) * Math.cbrt(r()), size[0] + (size[1] - size[0]) * r(), 8, 5);
    for (let i = 0; i < n * 3 * tufts; i++) put(0.93 + r() * 0.17, 0.07 + r() * 0.06, 5, 3);
    outwards(m, first, c, R);
}
function outwards(m, first, c, R, k = 0.68) {
    for (let i = first * 3; i < m.mat.length * 3; i++) {
        const d = [0, 1, 2].map((a) => (m.pos[i * 3 + a] - c[a]) / (R[a] * R[a])), l = Math.hypot(...d) || 1;
        const n = [0, 1, 2].map((a) => m.nrm[i * 3 + a] * (1 - k) + (d[a] / l) * k), q = Math.hypot(...n) || 1;
        for (let a = 0; a < 3; a++) m.nrm[i * 3 + a] = n[a] / q;
    }
}
function limbs(m, p, d, len, r0, depth, r, mat, spread = 0.75, up = 0.18) {
    const l = Math.hypot(...d), e = p.map((v, i) => v + (d[i] / l) * len);
    m.rod(p, e, r0, mat, { r1: r0 * 0.66, n: 6, open: true });
    if (!depth) return;
    const n = depth > 1 ? 3 : 2 + (r() > 0.5);
    for (let i = 0; i < n; i++) limbs(m, e, [d[0] / l + (r() - 0.5) * 2 * spread, d[1] / l + (r() - 0.5) * 2 * spread, d[2] / l + (r() - 0.3) * spread + up], len * (0.62 + r() * 0.2), r0 * 0.62, depth - 1, r, mat, spread, up);
}
const PAL = { oak: ['#6f9234', '#1f3312'], elm: ['#86a03c', '#2a3f14'], dark: ['#4f7a34', '#152a10'], olive: ['#93984a', '#3a4018'], lime: ['#9cb848', '#34501a'], autumn: ['#d08a30', '#6a2c10'], pine: ['#5a8044', '#16300f'], spruce: ['#4a7450', '#12291a'], birch: ['#a4b850', '#445a1c'] };
const TREE = {
    broad(m, r, { h = 62, w = 21, color = 'oak', n = 34 } = {}) {
        const leaf = leaves(...PAL[color], h * 0.3, h);
        for (let i = 0; i < 4; i++) { const a = i * 1.6 + r(); m.rod([0, 0, h * 0.2], [Math.cos(a) * w * 0.5, Math.sin(a) * w * 0.5, h * 0.56], 1.5, BARK, { r1: 0.7, n: 6 }); }
        m.rod([0, 0, 0], [0, 0, h * 0.5], 2.7, BARK, { r1: 1.7, n: 9 }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; m.rod([0, 0, 2.6], [Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0], 1.3, BARK, { r1: 0.4, n: 6 }); }
        crown(m, [0, 0, h * 0.66], [w, w, h * 0.34], n, r, leaf);
    },
    double(m, r, o) { m.push().move(-7, 5, 0); TREE.broad(m, r, { ...o, h: (o.h ?? 62) * 0.86, w: 16, n: 26 }); m.pop(); m.push().move(8, -6, 0); TREE.broad(m, r, { ...o, w: 16, n: 26 }); m.pop(); },
    tall(m, r, { h = 84, w = 11, color = 'lime' } = {}) { const leaf = leaves(...PAL[color], h * 0.12, h); m.rod([0, 0, 0], [0, 0, h * 0.6], 2, color === 'birch' ? birch : BARK, { r1: 1, n: 8 }); crown(m, [0, 0, h * 0.56], [w, w, h * 0.43], 40, r, leaf, { size: [0.32, 0.5], shell: 0.5 }); },
    birch(m, r, { h = 70 } = {}) { const leaf = leaves(...PAL.birch, h * 0.2, h, { scale: 1.2 }); for (const [x, y, k] of [[-3, 2, 1], [4, -2, 0.86]]) { m.rod([x, y, 0], [x * 1.8, y * 1.8, h * 0.8 * k], 1.5, birch, { r1: 0.7, n: 7 }); crown(m, [x * 1.7, y * 1.7, h * 0.66 * k], [11.5, 11.5, h * 0.3 * k], 22, r, leaf, { size: [0.24, 0.42] }); } },
    pine(m, r, { h = 86, w = 17, color = 'pine' } = {}) {
        const leaf = leaves(...PAL[color], 0, h, { scale: 1.3 }), first0 = m.mat.length;
        m.rod([0, 0, 0], [0, 0, h * 0.95], 2.2, DARKBARK, { r1: 0.4, n: 8 }); void first0;
        const layers = Math.round(h / 5.4);
        for (let i = 0; i < layers; i++) {
            const t = i / layers, z = h * (0.13 + 0.85 * t), R = w * (1 - t) ** 0.8 + 1.4, nb = 7 + Math.round(R * 0.5), first = m.mat.length;
            for (let j = 0; j < nb; j++) { const a = (j / nb) * TAU + i * 0.7 + r() * 0.3, l = R * (0.66 + r() * 0.5); m.push().move(Math.cos(a) * l * 0.52, Math.sin(a) * l * 0.52, z - l * 0.16).rotZ(a).rotY(0.36 + r() * 0.12).scale(l * 0.56, l * 0.17 + 1.1, 1.5 + l * 0.05); m.ball(0, 0, 0, 1, leaf, { n: 7, rows: 4 }); m.pop(); }
            outwards(m, first, [0, 0, z - 7], [R, R, 8], 0.5);
        }
    },
    grove(m, r, o) { m.push().move(-8, -4, 0); TREE.pine(m, r, { ...o, h: 62, w: 13 }); m.pop(); m.push().move(8, 4, 0); TREE.pine(m, r, { ...o, h: 78, w: 14 }); m.pop(); },
    bare(m, r, { h = 60 } = {}) { limbs(m, [0, 0, 0], [0.03, 0.02, 1], h * 0.36, 2.6, 4, r, GREYBARK); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; m.rod([0, 0, 2.4], [Math.cos(a) * 4, Math.sin(a) * 4, 0], 1.2, GREYBARK, { r1: 0.4, n: 6 }); } },
    bush(m, r, { color = 'dark' } = {}) { const leaf = leaves(...PAL[color], 0, 18); for (const [x, y, k] of [[-7, 3, 1], [6, -4, 0.9], [3, 8, 0.8], [-2, -7, 0.7]]) crown(m, [x, y, 7 * k], [9 * k, 9 * k, 8 * k], 12, r, leaf, { size: [0.3, 0.5] }); },
    dead(m, r) { limbs(m, [0, 0, 0], [0.12, -0.05, 1], 24, 3, 2, r, DARKBARK, 0.9, 0); m.rod([-14, 10, 1.6], [6, 14, 1.6], 1.8, GREYBARK, { r1: 1.1, n: 7 }); },
};
const pole = S.steelDark;
const board = (color, text) => ({ clean: true, shade(o, s, t, w, h) { const c = hex(color), e = s < 0.9 || t < 0.9 || s > w - 0.9 || t > h - 0.9, line = text && t > h * 0.2 && t < h * 0.8 && Math.floor(t / 2.2) % 2 === 0 && s > w * 0.16 && s < w * (0.6 + hash(Math.floor(t / 2.2), 3, 1) * 0.28); const k = e || line ? [236, 234, 224] : c; o.r = k[0]; o.g = k[1]; o.b = k[2]; } });
const PROPS = { LT_GEN03(m) { m.rod([0, 0, 0], [0, 0, 48], 1, pole, { r1: 0.7, n: 8 }); m.rod([0, 0, 47], [11, 0, 50], 0.6, pole); m.box(8, -1.4, 49, 14, 1.4, 50.6, S.steelLight); m.box(8.6, -1, 48.4, 13.4, 1, 49, S.white); },
    POLE01(m) { m.rod([0, 0, 0], [0, 0, 62], 1.5, DARKBARK, { r1: 1.1, n: 8 }); for (const z of [56, 49]) { m.beam([-11, 0, z], [11, 0, z], 1.4, 1.4, DARKBARK); for (const x of [-9, -4, 4, 9]) m.cyl(x, 0, z + 0.7, z + 3, 0.7, 0.5, S.glass, { n: 6 }); } },
    TRFF01(m) { m.rod([0, 0, 0], [0, 0, 34], 1, pole, { n: 8 }); m.box(-1.8, -1.8, 26, 1.8, 1.8, 38, S.black); for (const [z, c] of [[35.6, S.red], [32, S.amber], [28.4, S.green]]) { m.ball(1.8, 0, z, 1.2, c, { n: 8, rows: 6 }); m.ball(0, 1.8, z, 1.2, c, { n: 8, rows: 6 }); } }, TRFF03(m) { PROPS.TRFF01(m); m.rod([0, 0, 40], [16, 0, 42], 0.8, pole); m.rod([0, 0, 34], [0, 0, 42], 1, pole); m.box(14, -1.6, 32, 17, 1.6, 41, S.black); m.ball(17, 0, 38.6, 1.2, S.red, { n: 8, rows: 6 }); },
};
for (const [n, c, x] of [['LT_SGN01', '#2c5c9c', 1], ['LT_SGN02', '#2c5c9c', 0], ['LT_SGN03', '#2f7a48', 1], ['LT_SGN04', '#2f7a48', 0]]) PROPS[n] = (m) => { if (!x) m.rotZ(Math.PI / 2); m.rod([0, 0, 0], [0, 0, 44], 1, pole, { r1: 0.7, n: 8 }); m.rod([0, 0, 43], [0, 10, 46], 0.6, pole); m.box(-1.4, 7, 45, 1.4, 13, 46.4, S.steelLight); m.box(-0.5, 1.4, 26, 0.5, 12, 33, board(c, true)); };
for (const [i, [c, w, z]] of [['#b83028', 15, 15], ['#2c5c9c', 17, 13], ['#2f7a48', 19, 16], ['#c8a020', 13, 13], ['#8a4a2a', 20, 14], ['#33383e', 16, 18]].entries()) PROPS['SIGN0' + (i + 1)] = (m) => { if (i & 1) m.rotZ(Math.PI / 2); for (const y of [-w * 0.36, w * 0.36]) m.rod([0, y, 0], [0, y, z + 5], 0.8, pole, { n: 7 }); m.box(-0.6, -w / 2, z - 4, 0.6, w / 2, z + 7, board(c, true)); };
for (let i = 1; i <= 9; i++) PROPS['BOXES0' + i] = (m) => { const r = rng(i * 71), wood = i % 3 === 0 ? S.steelDark : i % 3 === 1 ? S.wood : M.planks('#8a7448'); const n = 2 + (i % 4); for (let k = 0; k < n; k++) { const s = 7 + r() * 5, x = (k % 2) * 13 - 13 + r() * 2, y = Math.floor(k / 2) * 13 - 12 + r() * 2; K.crate(m, x, y, 0, s, s, s * 0.8, wood); if (r() > 0.5) K.crate(m, x + 1, y + 1, s * 0.8, s * 0.7, s * 0.7, s * 0.6, wood); } if (i > 5) K.drums(m, 4, 6, 0, [[0, 0, S.rust], [4, 1, S.steelDark]]); };
for (let i = 1; i <= 5; i++) PROPS['ICE0' + i] = (m) => { const r = rng(i * 53); m.prism(oct(0, 0, 9 + i * 1.5, 7), 0, 3 + r() * 5, M.paint('#d8ecf2', { gloss: 0.6, grain: 0.3 }), { taper: 0.6 }); };
// Boulders: balls pushed in and out by noise
export function boulder(m, x, y, z, r, seed, color = '#8d8478') {
    const c = hex(color), first = m.pos.length;
    const mat = { shade(o, s, t, w, h, X, Y, Z) { const n = noise3(X * 0.5 + seed, Y * 0.5, Z * 0.7), g = noise3(X * 1.7, Y * 1.7, Z * 1.7), k = 0.66 + n * 0.5 + (g - 0.5) * 0.34; o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; } };
    m.ball(0, 0, 0, 1, mat, { n: 14, rows: 9 });
    for (let i = first; i < m.pos.length; i += 3) {
        const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], k = 0.72 + noise3(p[0] * 1.5 + seed * 3.7, p[1] * 1.5 + seed, p[2] * 1.5) * 0.62;
        // flat facets: snap the radius to a few planes
        const f = Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])), q = k / (0.45 + 0.55 * f + 0.16);
        m.pos[i] = x + p[0] * r * q; m.pos[i + 1] = y + p[1] * r * q; m.pos[i + 2] = Math.max(0, z + p[2] * r * q * 0.86);
    }
    for (let i = first; i < m.pos.length; i += 9) {
        const p = m.pos, a = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], b = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
        const o = [p[i] - x, p[i + 1] - y, p[i + 2] - z]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map((v) => -v);
        for (let k = 0; k < 9; k++) m.nrm[i + k] = m.nrm[i + k] * 0.35 + n[k % 3] * 0.65;
    }
}
export { TREE, lattice };
