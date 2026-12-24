// Leaves for plants to the scale of life. Every leaf has a shape, a direction and a tone of its own, and the pattern runs on over all faces of a plant.
//   foliage('leaf:4')                                 a dense surface: dark between the leaves
//   foliage('leaf:4.8', { open: true })               with holes between them, for the shell around a crown (m.oneSided) and the rim of ivy
//   size = length of a leaf in units (1 = 12 cm), cover = how much of the surface they cover (0.4 thin to 0.7 dense)
//   blossom = 'ramp:tone', share = flowers or fruit among them
import { M } from './kit.mjs';
import { TAU } from './math.mjs';
import { hash, noise3 } from './noise.mjs';

const N = 1024, LEAVES = Array.from({ length: N }, (_, i) => { const r = (k) => hash(i, k, 19), a = r(1) * TAU, up = r(2) * 1.5 - 0.75, q = Math.sqrt(1 - up * up); return [r(3), r(4), r(5), q * Math.cos(a), q * Math.sin(a), up, r(6), r(7)]; });
const kept = new Map();
export function foliage(c = 'leaf:4', { size = 1, cover = 0.56, open = false, blossom, share = 0.14 } = {}) {
    const key = [c, size, cover, open, blossom, share].join();
    if (!kept.has(key)) kept.set(key, M.make((o, s, t, w, h, X, Y, Z) => {
        const x = X / size, y = Y / size, z = Z / size, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
        let near = 9, leaf, rib = 0;
        // The nearest leaf out of the cells around; it is 1.8 times as long as wide.
        for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let e = k - 1; e <= k + 1; e++) {
            const n = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(e, 83492791), q = LEAVES[(n ^ (n >>> 11)) & (N - 1)], u = x - a - q[0], v = y - b - q[1], g = z - e - q[2], l = u * q[3] + v * q[4] + g * q[5], d = u * u + v * v + g * g - 0.7 * l * l;
            if (d < near) { near = d; leaf = q; rib = u * q[4] - v * q[3]; }
        }
        near = Math.sqrt(near) / cover;
        const lump = noise3(X / size / 3.6 + 9, Y / size / 3.6, Z / size / 3.6) - 0.5;
        if (near > 1 && open) { o.index = 0; return; }
        const flower = blossom && near < 0.86 && leaf[7] < share && (share > 0.3 || lump > -0.12);
        M.set(o, flower ? blossom : c);
        o.tone += near > 1 ? lump * 2 - 2.4 : flower ? (rib > 0 ? 0.4 : -0.4) : (leaf[6] - 0.5) * 2 + lump * 3 + (rib > 0 ? 0.5 : -0.3) - (near > 0.82 ? 0.7 : 0);
    }, { cut: open, edge: 0, kind: 'none', surface: 'none', place: true, density: 4 }));
    return kept.get(key);
}
