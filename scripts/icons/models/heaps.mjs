// Loose things: ore, gems, leaves.
import { T, crystal, metal } from './armor.mjs';
import { hex, rng } from './colors.mjs';
import { clamp, noise3 } from './Model.mjs';

const GOLD = metal('#f2b428', 0.6), DEEP = metal('#c07a18', 0.5);
const GEMS = [crystal('#1c8a5a', '#a8ffd0', 0.3), crystal('#2458c8', '#b0dcff', 0.3), crystal('#a02878', '#ffb4e8', 0.3)];

const nugget = (m, random, x, y, z, r, material) => {
    m.push().move(x, y, z).rotZ(random() * 6).rotX(random() * 3).scale(r, r * (0.7 + random() * 0.3), r * (0.6 + random() * 0.4));
    m.ball(0, 0, 0, 1, material, { n: 6, rows: 4 });
    m.pop();
};
const gem = (m, random, x, y, z, r, material) => {
    m.push().move(x, y, z).rotZ(random() * 6).rotX((random() - 0.5) * 1.4);
    m.lathe(0, 0, [[0.02, -r * 0.6], [r * 0.62, 0], [r * 0.5, r * 1.3], [0.02, r * 2.1]], material, { n: 6, open: true });
    m.pop();
};
/** Heap of gold with some gems over an ellipse, highest in the middle. */
export function ore(m, x, y, z, rx, ry, { high = 9, count = 170, gems = 0.1, seed = 5, size = 2 } = {}) {
    const random = rng(seed);
    for (let i = 0; i < count; i++) {
        const a = random() * Math.PI * 2, d = Math.sqrt(random());
        const px = x + Math.cos(a) * d * rx, py = y + Math.sin(a) * d * ry, pz = z + (1 - d * d) * high * (0.75 + random() * 0.4);
        if (random() < gems) {
            gem(m, random, px, py, pz, size * (0.8 + random() * 0.5), GEMS[Math.floor(random() * GEMS.length)]);
        }
        else {
            nugget(m, random, px, py, pz, size * (0.6 + random() * 0.7), random() < 0.72 ? GOLD : DEEP);
        }
    }
}

const foliage = (light, dark) => {
    const a = hex(light), b = hex(dark);
    return { clean: true, leaf: true, shade(o, s, t, w, h, x, y, z) {
        const k = clamp((noise3(x * 0.5, y * 0.5, z * 0.5) - 0.3) * 1.6 + t * 0.3);
        o.r = b[0] + (a[0] - b[0]) * k;
        o.g = b[1] + (a[1] - b[1]) * k;
        o.b = b[2] + (a[2] - b[2]) * k;
    } };
};
const LEAVES = [foliage('#a4bc50', '#4c6a2c'), foliage('#7e9c40', '#365428'), foliage('#c2cc64', '#64803a')];
/** Bunches of leaves: [x, y, z, radius] each. */
export function leaves(m, list, { seed = 3, dense = 1, size = 2.6 } = {}) {
    const random = rng(seed);
    for (const [x, y, z, r] of list) {
        const n = Math.round(r * r * 5 * dense);
        for (let i = 0; i < n; i++) {
            const a = random() * Math.PI * 2, up = random() * 1.5 - 0.5, q = Math.sqrt(Math.max(0, 1 - up * up)), d = r * (0.55 + random() * 0.45);
            const c = [x + Math.cos(a) * q * d, y + Math.sin(a) * q * d, z + up * d * 0.8], l = size * (0.7 + random() * 0.7);
            const n3 = [Math.cos(a) * q * 0.7, Math.sin(a) * q * 0.7, 0.75];
            m.push().move(...c).rotZ(a + (random() - 0.5) * 1.6).rotY(0.5 + random() * 0.9);
            const local = [n3[0], n3[1], n3[2]];
            const material = LEAVES[Math.floor(random() * LEAVES.length)];
            const k = m.mat.length;
            m.tri([0, 0, 0], [l * 0.55, -l * 0.34, 0], [l * 1.25, 0, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0], [0.5, 0.5], [0, 1], 1, 1, material);
            m.tri([0, 0, 0], [l * 1.25, 0, 0], [l * 0.55, l * 0.34, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0], [0, 1], [0.5, 0.5], 1, 1, material);
            // Lit like one round bush.
            for (let v = k * 9; v < m.nrm.length; v++) {
                m.nrm[v] = local[v % 3];
            }
            m.pop();
        }
    }
}
export { T };
