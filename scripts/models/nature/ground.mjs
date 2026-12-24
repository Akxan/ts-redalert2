// Marks in the ground: craters with a rim of thrown up earth and scorched patches. They lie on the ground, nothing cuts into it.
import { M } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { SKIN, rock } from './rocks.mjs';

// Ragged ring around (x, y): point() lies on k times its radius, part() tells how far out a place is, 1 = on the ring.
const ring = (x, y, r, seed, rough, [wide, deep] = [1, 1]) => {
    const reach = (a) => r * (1 + (noise3(Math.cos(a) * 1.7 + seed * 5, Math.sin(a) * 1.7, seed) - 0.5) * rough);
    return {
        point: (a, k, z) => [x + Math.cos(a) * reach(a) * k * wide, y + Math.sin(a) * reach(a) * k * deep, z],
        part(X, Y) { const p = (X - x) / wide, q = (Y - y) / deep; return Math.hypot(p, q) / reach(Math.atan2(q, p)); },
        ray: (X, Y) => { const a = Math.atan2(Y - y, X - x); return noise3(Math.cos(a) * 5 + seed, Math.sin(a) * 5, seed); },
    };
};
const earth = (edge, seed) => M.make((o) => {
    const d = edge.part(o.x, o.y), n = noise3(o.x / 2.6 + seed, o.y / 2.6, 1), ray = edge.ray(o.x, o.y), lot = M.H(Math.floor(o.x), Math.floor(o.y), seed);
    if (d > 1.02 + ray * 0.6 + (n - 0.5) * 0.5) { o.index = 0; return; }
    M.set(o, d < 0.45 ? 'wood:1.5' : d < 0.86 ? 'wood:2.3' : 'wood:3.8');
    o.tone += (n - 0.5) * 2 + (ray - 0.5) * 1.6 + (lot > 0.9 ? 1.1 : lot < 0.1 ? -0.9 : 0);
}, { cut: true, edge: 0, kind: 'none' });
const PUDDLE = M.make((o) => M.set(o, noise3(o.x / 5, o.y / 2, 4) > 0.6 ? 'glass:4.2' : 'glass:2.5'), { edge: 0, kind: 'none' });
const CLOD = M.paint('wood:2.9', { grain: 0.5, spread: 3, kind: 'none' });
export function crater(m, { at: [x, y] = [0, 0], r = 11.5, high = 3.2, seed = 1, n = 14, clods = 9 } = {}) {
    const edge = ring(x, y, r, seed, 0.45), rows = [[1.6, 0], [1.22, 0.4], [1, 1], [0.8, 0.62], [0.5, 0.26], [0.2, 0.1]].map(([k, z], i) => Array.from({ length: n }, (_, c) => edge.point(((c + (i & 1) * 0.5) * TAU) / n, k, 0.1 + z * high * (0.7 + hash(c, i, seed) * 0.6))));
    m.skin([...rows, rows[0].map(() => [x, y, 0.2])], earth(edge, seed), { crease: 50 });
    if (m.state === 'wet') m.poly(Array.from({ length: n }, (_, c) => edge.point((c * TAU) / n, 0.78, high * 0.44)), [0, 0, 1], PUDDLE);
    m.detail(() => {
        for (let i = 0; i < clods; i++) {
            const [X, Y] = edge.point(i * 2.4 + seed, 0.95 + hash(i, 1, seed) * 0.55), k = r * (0.05 + hash(i, 2, seed) * 0.08);
            rock(m, X, Y, [k * 1.2, k, k], i % 3 ? CLOD : SKIN.grey(seed, 0), { seed: seed + i, n: 5, rows: 2, z: i % 3 ? 0.4 : 0 });
        }
    });
}
const soot = (edge, seed) => M.make((o) => {
    const n = noise3(o.x / 4 + seed, o.y / 4, 1), k = 1.12 - edge.part(o.x, o.y) + (n - 0.5) * 0.9 + (edge.ray(o.x, o.y) - 0.5) * 0.7, lot = M.H(Math.floor(o.x * 2), Math.floor(o.y * 2), seed);
    if (k < 0.16 + lot * 0.34) { o.index = 0; return; }
    M.set(o, k > 0.62 ? 'asphalt:1.5' : 'wood:1.7');
    o.tone += (n - 0.5) * 1.6 + (lot > 0.92 ? 1.2 : 0);
}, { cut: true, edge: 0, kind: 'none' });
export function burn(m, { at: [x, y] = [0, 0], r = 14, seed = 1, stretch } = {}) {
    const edge = ring(x, y, r, seed, 0.5, stretch);
    m.poly(Array.from({ length: 12 }, (_, c) => edge.point((c * TAU) / 12, 1.35, 0.12)), [0, 0, 1], soot(edge, seed));
}
