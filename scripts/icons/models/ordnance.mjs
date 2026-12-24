// Bombs and rockets, standing upright with the tip at the top.
import { T, metal, paint, slab, team } from './armor.mjs';

const HALF = Math.PI / 2;
const white = paint('#e8e4d6', 0.3), dark = metal('#3a4054', 0.4), house = team({ px: 0, py: 0, mud: 0, bolts: false });
/** Black trefoil on yellow, facing +x at the distance `r` from the middle. */
const trefoil = (m, r, z, size) => {
    m.push().move(r, 0, z).rotY(HALF);
    m.cyl(0, 0, 0, 0.12 * size, size, size, T.craneYellow, { n: 24 });
    m.cyl(0, 0, 0.12 * size, 0.16 * size, size * 0.17, size * 0.17, T.black, { n: 14 });
    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.52, p = [];
        for (let k = 0; k <= 5; k++) {
            const b = a + (k / 5) * 1.05;
            p.push([Math.cos(b) * size * 0.86, Math.sin(b) * size * 0.86, 0.15 * size]);
        }
        const q = p.map(([x, y, h]) => [x * 0.32, y * 0.32, h]);
        for (let k = 0; k < 5; k++) {
            m.poly([q[k], p[k], p[k + 1], q[k + 1]], [0, 0, 1], T.black);
        }
    }
    m.pop();
};

/** The big one, 60 units high. */
export function warhead(m) {
    m.lathe(0, 0, [[3.4, -3], [2.6, 0], [6, 0.4], [6.4, 1.6], [6.4, 30], [5.4, 32], [5.4, 40], [4.9, 45], [3.6, 51], [1.8, 57], [0.02, 60]], white, { n: 36, open: true, bands: [dark, dark, dark, white, dark, white, house, house, house, house] });
    for (const z of [6, 24]) {
        m.lathe(0, 0, [[6.4, z], [6.62, z + 0.1], [6.62, z + 1.5], [6.4, z + 1.6]], house, { n: 36, open: true });
    }
    for (let i = 0; i < 4; i++) {
        m.push().rotZ(i * HALF + 0.4);
        slab(m, [[5.8, 0], [13, -3], [13, 4], [5.8, 13]], -0.55, 0.55, house, { c: 0.25 });
        m.pop();
        m.push().rotZ(i * HALF);
        trefoil(m, 6.3, 15.4, 3.9);
        m.pop();
    }
}

