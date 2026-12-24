import { T, paint, team } from './armor.mjs';
import { LOOKS, POSE, figure } from './people.mjs';

const TAU = Math.PI * 2;
const white = paint('#f0ecdc', 0.05), house = team({ px: 0, py: 0, mud: 0, bolts: false, gloss: 0.05 });

/** Soldier under a canopy of 12 panels, feet at the origin. The canopy has a radius of 22 units. */
export function parachutist(m, look, { panels = [house, white], scale = 1 } = {}) {
    m.push();
    figure(m, LOOKS[look], POSE.paradrop(LOOKS[look]));
    m.pop();
    const n = 12, sub = 4, rows = 7, r = 22 * scale, high = 15 * scale, z0 = 50 * scale;
    const point = (i, k) => {
        const a = (i / (n * sub)) * TAU, b = (k / rows) * (Math.PI / 2);
        // every panel bulges between two seams
        const bulge = 1 + 0.07 * Math.sin(((i % sub) / sub) * Math.PI), q = Math.cos(b) * r * bulge;
        return [Math.cos(a) * q, Math.sin(a) * q, z0 + Math.sin(b) * high * bulge - (k === 0 ? Math.sin(((i % sub) / sub) * Math.PI) * -1.4 : 0)];
    };
    for (let i = 0; i < n * sub; i++) {
        const material = panels[Math.floor(i / sub) % panels.length];
        for (let k = 0; k < rows; k++) {
            const p = [point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1)];
            const c = [0, 1, 2].map((q) => (p[0][q] + p[2][q]) / 2), l = Math.hypot(c[0], c[1], (c[2] - z0 + 6) * 1.6) || 1;
            const normal = [c[0] / l, c[1] / l, ((c[2] - z0 + 6) * 1.6) / l];
            m.poly(p, normal, material);
        }
        if (i % sub === 0) {
            const p = point(i, 0);
            m.rod(p, [0, (i % (2 * sub) ? 1 : -1) * 2.6, 23], 0.12 * scale, T.whitePlain, { n: 4, open: true });
        }
    }
}
