// Vectors are [x, y, z], matrices are rows of 3 x 4 numbers, quaternions are [x, y, z, w].
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ease = (t) => { const k = clamp(t); return k * k * (3 - 2 * k); };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Facets of something round of radius r, so that no facet lies farther inside of the true circle than `off` units.
const facets = (r, off) => Math.max(5, Math.round(Math.PI / Math.acos(Math.max(0, 1 - off / Math.max(r, off))) + 0.2));
/** From near: 0.5 -> 7, 1.2 -> 10, 2.4 -> 14, 3.3 -> 17, 9 -> 27. */
export const seg = (r) => facets(r, 0.06);
/** From afar: 0.5 -> 5, 2.4 -> 8, 3.3 -> 9, 9 -> 15. */
export const segCoarse = (r) => facets(r, 0.2);

export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const mulMat = (a, b) => {
    const o = new Array(12);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    return o;
};
export const moveMat = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
export const scaleMat = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
export const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
export const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; };
export const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
// Frame whose axes are the given directions.
export const axesMat = (x, y, z, at = [0, 0, 0]) => [x[0], y[0], z[0], at[0], x[1], y[1], z[1], at[1], x[2], y[2], z[2], at[2]];
export const pointBy = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
export const turnBy = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[4] * p[0] + m[5] * p[1] + m[6] * p[2], m[8] * p[0] + m[9] * p[1] + m[10] * p[2]];
export const det = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
// Normals under any scaling: cofactors instead of the matrix itself.
export const normalBy = (m, n) => {
    const s = det(m) < 0 ? -1 : 1;
    return norm([
        s * ((m[5] * m[10] - m[6] * m[9]) * n[0] + (m[6] * m[8] - m[4] * m[10]) * n[1] + (m[4] * m[9] - m[5] * m[8]) * n[2]),
        s * ((m[2] * m[9] - m[1] * m[10]) * n[0] + (m[0] * m[10] - m[2] * m[8]) * n[1] + (m[1] * m[8] - m[0] * m[9]) * n[2]),
        s * ((m[1] * m[6] - m[2] * m[5]) * n[0] + (m[2] * m[4] - m[0] * m[6]) * n[1] + (m[0] * m[5] - m[1] * m[4]) * n[2]),
    ]);
};
// Smallest turn that takes direction a to direction b.
export function arc(a, b) {
    const c = dot(a, b);
    if (c < -0.9999) return rotY(Math.PI);
    const v = cross(a, b), k = 1 / (1 + c);
    return [1 - k * (v[1] ** 2 + v[2] ** 2), -v[2] + k * v[0] * v[1], v[1] + k * v[0] * v[2], 0, v[2] + k * v[0] * v[1], 1 - k * (v[0] ** 2 + v[2] ** 2), -v[0] + k * v[1] * v[2], 0, -v[1] + k * v[0] * v[2], v[0] + k * v[1] * v[2], 1 - k * (v[0] ** 2 + v[1] ** 2), 0];
}
export const transposed = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0];
export const quatOf = (m) => {
    const [a, b, c, , d, e, f, , g, h, i] = m, t = a + e + i;
    let q;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; }
    else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; }
    else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; }
    else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; }
    return q[3] < 0 ? q.map((v) => -v) : q;
};

// The world is y up with z = ry: the axes Y and Z of the model change places, which mirrors, so turning axes change their sign.
export const UNIT = 6.4;
export const toWorld = (p) => [p[0], p[2], p[1]];
export const axisToWorld = (a) => [-a[0], -a[2], -a[1]];
export const quatToWorld = (q) => [-q[0], -q[2], -q[1], q[3]];
