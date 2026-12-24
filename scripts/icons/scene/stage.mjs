import { rng } from '../models/colors.mjs';
import { hash, noise3 } from '../models/Model.mjs';
import { TREE, boulder } from '../models/nature.mjs';
import { TAU, clamp } from '../render/math.mjs';
import { GRASS } from './grounds.mjs';

const BIG = 9000;

/** Level ground at height `z`, far beyond the horizon. */
export const plane = (m, material, z = 0) => m.poly([[-BIG, -BIG, z], [BIG, -BIG, z], [BIG, BIG, z], [-BIG, BIG, z]], [0, 0, 1], material, [[0, 0], [1, 0], [1, 1], [0, 1]], [BIG, BIG]);

const blade = (color) => ({ clean: true, leaf: true, shade(o, s, t) {
    const k = 0.72 + t * 0.5;
    o.r = color[0] * k;
    o.g = color[1] * k;
    o.b = color[2] * k;
} });
const BLADES = GRASS.map(blade);

/** Bunches of grass between `near` and `far` from the middle, thinner with the distance. `free(x, y)` = nothing grows here. */
export function tufts(m, { seed = 1, count = 200, near = 0, far = 150, size = 1, materials = BLADES, free } = {}) {
    const random = rng(seed);
    for (let i = 0; i < count; i++) {
        const a = random() * TAU, d = near + (far - near) * random() ** 0.8;
        const x = Math.cos(a) * d, y = Math.sin(a) * d;
        if (free?.(x, y)) {
            continue;
        }
        const material = materials[Math.min(materials.length - 1, Math.floor(noise3(x * 0.04, y * 0.04, 3) * materials.length * 0.7 + random() * materials.length * 0.4))];
        const n = 4 + Math.floor(random() * 4);
        for (let k = 0; k < n; k++) {
            const turn = random() * TAU, lean = (0.4 + random() * 1.1) * size, high = (1.6 + random() * 2.6) * size, wide = 0.45 * size;
            const c = Math.cos(turn), s = Math.sin(turn), px = x + c * 0.5 * size, py = y + s * 0.5 * size;
            const up = [0.2 * c, 0.2 * s, 0.96];
            m.tri([px - s * wide, py + c * wide, 0], [px + s * wide, py - c * wide, 0], [px + c * lean, py + s * lean, high], up, up, up, [0, 0], [1, 0], [0.5, 1], 1, 1, material);
        }
    }
}

export function stones(m, { seed = 1, count = 12, near = 20, far = 120, size = 3, color = '#9a9486', free } = {}) {
    const random = rng(seed);
    for (let i = 0; i < count; i++) {
        const a = random() * TAU, d = near + (far - near) * random(), x = Math.cos(a) * d, y = Math.sin(a) * d, r = size * (0.5 + random());
        if (!free?.(x, y)) {
            boulder(m, x, y, r * 0.3, r, seed + i, color);
        }
    }
}

/** A tree from the kit of the landscape: kind broad, tall, birch, pine, bush, bare. */
export function tree(m, kind, x, y, k = 1, seed = 1, options = {}) {
    m.push().move(x, y, 0).scale(k, k, k).rotZ(hash(seed, 3, 1) * TAU);
    TREE[kind](m, rng(seed * 977 + 13), options);
    m.pop();
}
export { clamp };
