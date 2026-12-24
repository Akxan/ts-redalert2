// Parachute of the men that jump out of aeroplanes. Its origin are the feet of the man who hangs below it in the clip Paradrop.
import { M } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { SIZE } from './body.mjs';

const { sin, cos, atan2, floor, abs } = Math;
const GORES = 10, GRIP = [1.2 * SIZE, 3.9 * SIZE, 26.2 * SIZE];
const silk = (dim) => M.make((o) => {
    const at = (atan2(o.y, o.x) / TAU + 1) * GORES, seam = abs(at - floor(at) - 0.5);
    M.set(o, floor(at) & 1 ? 'white:5.4' : 'team:4.6');
    o.tone -= dim + (seam > 0.42 ? 0.9 : 0) + (o.z > 42.6 ? 0.8 : 0);
}, { kind: 'none', edge: 0.5 });
// Every gore bulges between its two seams, the rim hangs in arcs
const RINGS = [[12.4, 32.2], [13.2, 35.4], [11.4, 39.6], [7, 42.8], [1.3, 44.4]];
const canopy = RINGS.map(([r, z], row) => Array.from({ length: GORES * 2 }, (_, i) => { const a = (i / (GORES * 2)) * TAU, full = i & 1; return [cos(a) * r * (full ? 1.03 : 0.95), sin(a) * r * (full ? 1.03 : 0.95), z + (full ? 0.3 : row ? -0.2 : -1.2)]; }));
const lines = M.paint('cream:4.4', { kind: 'none', edge: 0, casts: false });

export const PARACH = {
    kind: 'overlay',
    build(m) {
        m.part('canopy', { pivot: [0, 0, GRIP[2]] });
        m.oneSided(() => {
            m.loft(canopy, silk(0), { caps: false });
            m.poly(canopy.at(-1), [0, 0, 1], M.paint('ink:4', { kind: 'none' }));
            m.loft(canopy.map((ring) => ring.map(([x, y, z]) => [x * 0.985, y * 0.985, z - 0.15]).reverse()), silk(2), { caps: false });
        });
        m.oneSided(() => m.both(() => { for (let i = 0; i < GORES / 2; i += 2) { const a = ((i + 0.5) / GORES) * TAU; m.rod([GRIP[0], GRIP[1], GRIP[2]], [cos(a) * 12, sin(a) * 12, 31.4], 0.2, lines, { n: 3, open: true, bottom: null }); } }));
        m.anim('sway', { kind: 'swing', part: 'canopy', axis: [1, 0, 0], angle: 0.07, seconds: 2.4 });
    },
};
