// Larger building blocks shared by both sides and the neutral buildings.
import { K, M, S } from './kit.mjs';
import { clamp, ease, hash } from './Model.mjs';

export const TAU = Math.PI * 2;
export const oct = (x, y, r, n = 8, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = TAU * ((i + turn) / n); return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
// Onion dome with ball and spike.
export function onion(m, x, y, z, r, h, mat, { n = 28, tip = S.yellow } = {}) {
    const p = [[0.72, 0], [0.9, 0.07], [1, 0.19], [0.98, 0.32], [0.85, 0.45], [0.62, 0.57], [0.37, 0.68], [0.18, 0.79], [0.08, 0.91], [0.03, 1]];
    m.lathe(x, y, p.map(([a, b]) => [a * r, z + b * h]), mat, { smooth: true, n, open: true });
    m.ball(x, y, z + h, r * 0.07 + 0.6, tip, { n: 8, rows: 6 }); m.rod([x, y, z + h], [x, y, z + h + r * 0.4], 0.4 + r * 0.012, tip, { n: 6 });
}
// Two materials wound around a round body.
export const swirl = (a, b, n = 8, twist = 0.05) => ({ shade(o, s, t, w, h, X, Y, Z, seed) { const f = s / w * n + t * twist; ((f - Math.floor(f)) < 0.5 ? a : b).shade(o, s, t, w, h, X, Y, Z, seed); } });
// Upright star turned to the viewer.
export function star(m, x, y, z, r, mat = S.red) {
    m.push().move(x, y, z).rotZ(Math.PI / 4);
    const p = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i & 1 ? r * 0.42 : r; return [0, q * Math.sin(a), q * Math.cos(a)]; });
    for (let i = 0; i < 10; i++) { m.poly([[0.8, 0, 0], p[i], p[(i + 1) % 10]], [1, 0, 0], mat); m.poly([[-0.8, 0, 0], p[i], p[(i + 1) % 10]], [-1, 0, 0], mat); }
    m.pop();
}
// Jagged electric arc.
export function bolt(m, a, b, seed, { amp = 5, n = 6, r = 0.55, mat = S.blue } = {}) {
    let p = a;
    for (let i = 1; i <= n; i++) {
        const t = i / n, k = Math.sin(Math.PI * t) * amp * 2, q = i === n ? b : a.map((v, j) => v + (b[j] - v) * t + (hash(seed, i * 7 + j, 3) - 0.5) * k);
        m.rod(p, q, r, mat, { n: 5, open: true }); p = q;
    }
}
// Lattice beam from a to b, w wide.
export function lattice(m, a, b, w, mat, bays = 6, r = 0.8) {
    const d = [0, 1, 2].map((i) => b[i] - a[i]), l = Math.hypot(...d), u = d.map((v) => v / l), sl = Math.hypot(u[0], u[1]) || 1;
    const s = [-u[1] / sl, u[0] / sl, 0], t = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]];
    const at = (f, i) => { const p = (i === 0 || i === 3 ? -w : w) / 2, q = (i < 2 ? -w : w) / 2; return [0, 1, 2].map((k) => a[k] + d[k] * f + s[k] * p + t[k] * q); };
    for (let i = 0; i < 4; i++) {
        m.beam(at(0, i), at(1, i), r * 1.7, r * 1.7, mat);
        for (let k = 0; k < bays; k++) m.beam(at(k / bays, i), at((k + 1) / bays, (i + 1) % 4), r, r, mat);
    }
}
// Slewing crane: post, cabin, jib with counterweight, hook on a rope. Returns the hook position.
export function crane(m, x, y, z, yaw, { h = 26, len = 46, up = 0.12, drop = 20, trolley = 0.85, post = 5, mat = S.yellow, load } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), T = z + h, P = (l, dz = 0) => [x + c * l * Math.cos(up), y + s * l * Math.cos(up), T + l * Math.sin(up) + dz];
    m.mast(x, y, z, T - 3, post * 1.6, post * 1.2, mat, { r: 0.8, bays: Math.max(2, Math.round(h / 8)) });
    m.push().move(x, y, T - 3).rotZ(yaw);
    m.cyl(0, 0, 0, 2, post, post, S.steelDark, { n: 14 }); m.box(-5, -4, 2, 5, 4, 9, mat, { bevel: 1, side: S.glass, front: S.glass });
    m.box(-22, -3, 2, -5, 3, 4, mat); m.box(-23, -4, -1, -16, 4, 5, S.concreteDark, { bevel: 1 });
    m.pop();
    lattice(m, P(3, 3), P(len, 3), 4, mat, Math.round(len / 8), 0.7);
    m.beam([x, y, T + 14], P(len * 0.8, 4), 0.5, 0.5, S.pipeDark); m.beam([x, y, T + 14], P(-18, 2), 0.5, 0.5, S.pipeDark); m.beam([x, y, T + 4], [x, y, T + 14], 1.6, 1.6, mat);
    const q = P(len * trolley), hook = [q[0], q[1], q[2] - drop];
    m.box(q[0] - 2, q[1] - 2, q[2] - 1, q[0] + 2, q[1] + 2, q[2] + 1.4, S.steelDark); m.rod(q, hook, 0.35, S.black, { n: 5 }); m.box(hook[0] - 1.4, hook[1] - 1.4, hook[2] - 2, hook[0] + 1.4, hook[1] + 1.4, hook[2] + 1, S.hazard);
    load?.(m, hook);
    return hook;
}
// Cloud rising from (x, y, z), painted over the finished picture (see _fx2d.mjs). t = phase of the loop.
export function smoke(m, x, y, z, t, kind = 'soot', { n = 4, rise = 40, r0 = 4, r1 = 11, drift = [8, -12], dens = 1.1, tone } = {}) {
    const list = (m.fx ??= []), all = [];
    for (let j = 0; j < n * 2; j++) {
        const q = (t + j / (n * 2)) % 1, w = hash(j, 5, 1) * 2 - 1;
        all.push([q, { X: x + q * drift[0] + w * q * 6, Y: y + q * drift[1] - w * q * 5, Z: z + q * rise, r: (r0 + (r1 - r0) * q ** 0.7) * 1.15, kind, dens: dens * (1 - q ** 2.4) * (q < 0.08 ? 0.6 + q * 5 : 1), tone: tone ?? (kind === 'steam' ? 0.62 : 0.42) , seed: j * 1.7, t: q * 1.4 }]);
    }
    all.sort((a, b) => b[0] - a[0]);
    for (const [, p] of all) list.push(p);
}
// Shower of welding sparks.
export function sparks(m, x, y, z, k, { n = 9, r = 9 } = {}) {
    m.ball(x, y, z, 1.6 + (k % 3) * 0.4, M.light('#fdfdff'), { n: 8, rows: 6 });
    for (let i = 0; i < n; i++) { const q = (k * 0.37 + i * 0.61) % 1, c = i * 2.4 + k; m.ball(x + Math.cos(c) * q * r, y + Math.sin(c) * q * r, z + q * 5 - q * q * 9, 0.6, i % 2 ? S.amber : S.blue, { n: 5, rows: 4 }); }
}
// Wave of a ring made of rods, turned by `turn`: used for gyroscopes.
export function ring(m, r, w, mat, { n = 24, gap = 0, mat2 } = {}) {
    for (let i = 0; i < n; i++) { if (gap && i % gap === 0) continue; const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; m.rod([r * Math.cos(a), r * Math.sin(a), 0], [r * Math.cos(b), r * Math.sin(b), 0], w, mat2 && i % 4 < 2 ? mat2 : mat, { n: 6, open: true }); }
}
export { clamp, ease, hash, K, M, S };
