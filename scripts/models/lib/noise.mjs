// Repeatable noise: the same place always gives the same value.
export const hash = (x, y, z = 0) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const seedOf = (text) => [...String(text)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const soft = (t) => t * t * (3 - 2 * t);
// Value noise 0..1
export const noise3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = soft(x - xi), v = soft(y - yi), w = soft(z - zi);
    const row = (j, k) => { const a = hash(xi, j, k); return a + (hash(xi + 1, j, k) - a) * u; };
    const layer = (k) => { const a = row(yi, k); return a + (row(yi + 1, k) - a) * v; };
    const a = layer(zi);
    return a + (layer(zi + 1) - a) * w;
};
export const fbm3 = (x, y, z, octaves = 3) => {
    let sum = 0, amp = 0.5, total = 0;
    for (let i = 0; i < octaves; i++) {
        sum += noise3(x, y, z) * amp;
        total += amp;
        amp *= 0.5;
        x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3;
    }
    return sum / total;
};
