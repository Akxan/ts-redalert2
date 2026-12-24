// Rocks: boulders, cliffs, stones along the water. Origin in the middle on the ground, sizes in units (a cell is 40).
import { M } from '../lib/kit.mjs';
import { clamp } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { leafAt, puff } from './leaves.mjs';

// Broken stone: a light top, a cool foot, faces with a tone of their own and cracks between them. moss (0..1) grows from the top;
// strata = height of the layers of a cliff.
export const stone = (c = 'stone:4.3', { top = 'sand:5.9', foot = 'steel:3', moss = 0, strata = 0, block = 6, seed = 0 } = {}) => M.make((o, s, t, w, h) => {
    const cell = leafAt(o.x / block, o.y / block, (o.z / block) * (strata ? 1.6 : 1.1), seed), id = cell.id, crack = cell.e - cell.d, patch = noise3(o.x / 6 + seed, o.y / 6, o.z / 6), up = clamp(t / h) + (patch - 0.5) * 0.36 + (id - 0.5) * 0.2;
    M.set(o, up > 0.76 ? top : up < 0.2 ? foot : c);
    o.tone += ((id * 17.3) % 1 - 0.5) * 0.9 + (patch - 0.5) * 1.3 + (up - 0.5) * 0.8;
    if (crack < 0.055) { o.tone -= 1.2; M.wear(o, 0.9); }
    else if (crack < 0.12) o.tone += 0.35;
    if (strata) { const layer = M.mod(o.z + noise3(o.x / 9, o.y / 9, 2) * 4, strata); if (layer < o.px) o.tone -= 1.1; else if (layer > strata - 0.8) o.tone += 0.7; }
    if (moss && up > 1.12 - moss * 0.75 && noise3(o.x / 2.6 + 7, o.y / 2.6, o.z / 2.6) > 0.44) { M.set(o, up > 1.2 - moss * 0.7 ? 'field:4.8' : 'leaf:3.8'); o.tone += (patch - 0.5) * 1.6; }
}, { edge: 0.45, kind: 'masonry' });
export const SKIN = {
    grey: (seed, moss = 0.45) => stone('stone:4.3', { moss, seed }),
    blue: (seed, moss = 0.35) => stone('steel:3.7', { top: 'stone:5.2', foot: 'steel:2.2', moss, seed }),
    sand: (seed) => stone('sand:4', { top: 'cream:5.8', foot: 'terracotta:3', seed }),
    red: (seed, strata = 5) => stone('terracotta:3.9', { top: 'sand:5.4', foot: 'brick:2.6', strata, seed }),
};
// One rock with flat faces, sunk a little into the ground.
export const rock = (m, x, y, R, mat, { seed = 1, n = 7, rows = 3, z = 0, rough = 0.32, full = 0.72 } = {}) => puff(m, [x, y, z], R, mat, { n, rows, seed, rough, low: -0.12, full, crease: 20 });
// Boulder of radius r with smaller ones around it and grass at its foot.
export function boulder(m, { r = 9, seed = 1, skin = SKIN.grey, small = 4, moss, high = 0.85 } = {}) {
    const mat = skin(seed, moss);
    rock(m, 0, 0, [r, r * 0.84, r * high], mat, { seed, n: r > 8 ? 9 : 7, rows: r > 8 ? 4 : 3 });
    m.detail(() => { for (let i = 0; i < small; i++) { const a = i * 2.2 + seed, k = r * (0.2 + hash(i, 1, seed) * 0.2), d = r * 0.95 + k * 0.5; rock(m, Math.cos(a) * d, Math.sin(a) * d * 0.86, [k * 1.2, k, k * 0.8], mat, { seed: seed + i, n: 5, rows: 2 }); } });
}
// Several rocks that lean on each other: [[x, y, rx, ry, height], ...]
export function pile(m, list, { seed = 1, skin = SKIN.grey, moss, pebbles = 5, reach = 17 } = {}) {
    const mat = skin(seed, moss);
    for (const [i, [x, y, rx, ry, h]] of list.entries()) rock(m, x, y, [rx, ry, h], mat, { seed: seed + i * 3, n: rx > 9 ? 9 : 7, rows: h > 9 ? 4 : 3 });
    m.detail(() => { for (let i = 0; i < pebbles; i++) { const a = i * 2.4 + seed, d = reach * (0.8 + hash(i, 1, seed) * 0.2), k = 1.2 + hash(i, 2, seed) * 1.6; rock(m, Math.cos(a) * d, Math.sin(a) * d, [k * 1.2, k, k * 0.8], mat, { seed: seed + i, n: 5, rows: 2 }); } });
}
// Row of stones along x, for banks of rivers and coasts.
export function shore(m, { l = 40, n = 7, r = 4.4, seed = 1, skin = SKIN.blue, moss, depth = 5 } = {}) {
    const mat = skin(seed, moss);
    for (let i = 0; i < n; i++) { const k = r * (0.7 + hash(i, 1, seed) * 0.6), x = -l / 2 + (l * (i + 0.5)) / n, y = (hash(i, 2, seed) - 0.5) * depth; rock(m, x, y, [k * 1.2, k, k * (0.6 + hash(i, 3, seed) * 0.4)], mat, { seed: seed + i, n: 6 }); }
    m.detail(() => { for (let i = 0; i < n; i++) { const k = 1 + hash(i, 5, seed) * 1.4, x = -l / 2 + hash(i, 6, seed) * l; rock(m, x, (i % 2 ? 1 : -1) * (depth * 0.5 + r * 0.7), [k * 1.3, k, k * 0.7], mat, { seed: seed + i, n: 5, rows: 2 }); } });
}
