// Floes of ice. Origin in the middle on the ground.
import { M } from '../lib/kit.mjs';
import { TAU, clamp } from '../lib/math.mjs';
import { hash, noise3 } from '../lib/noise.mjs';

const ICE = M.make((o, s, t) => { const crack = Math.abs(noise3(o.x / 11, o.y / 11, 3) - 0.5); M.set(o, 'snow:6.4', 0.9 + noise3(o.x / 9, o.y / 9, 1) * 0.2); if (crack < 0.022) M.set(o, 'glass:5.8'); else if (noise3(o.x / 7, o.y / 7, 8) > 0.66) M.set(o, 'glass:6.6'); }, { edge: 0.4, kind: 'none' });
const RIM = M.make((o, s, t, w, h) => M.set(o, 'glass:5.6', 0.7 + clamp(t / h) * 0.5 + (M.H(s / 4, 0, 3) - 0.5) * 0.24), { edge: 0.8, kind: 'none' });
// Floe of ice over w x d units around (x, y), a little above the water.
export function floe(m, x, y, w, d, seed = 1, z = 2.4) {
    const n = Math.max(9, Math.round((w + d) / 7)), rim = Array.from({ length: n }, (_, i) => { const a = (i * TAU) / n, c = Math.cos(a), s = Math.sin(a), q = 0.94 / Math.max(Math.abs(c), Math.abs(s)) ** 0.7; return [x + c * q * (w / 2) * (0.82 + hash(i, 1, seed) * 0.2), y + s * q * (d / 2) * (0.82 + hash(i, 2, seed) * 0.2)]; });
    m.prism(rim, -0.6, z, RIM, { top: ICE, bevel: 0.7, taper: 0.97 });
    m.detail(() => { for (let i = 0; i < 4; i++) { const a = hash(i, 3, seed) * TAU, k = hash(i, 4, seed) * 0.32; m.push().move(x + Math.cos(a) * w * k, y + Math.sin(a) * d * k, z).rotZ(a * 2).prism([[-3 - i, -1.4], [0, -2.4], [3 + i, -1], [2, 2], [-2, 1.8]], 0, 0.9 + i * 0.4, RIM, { top: ICE, taper: 0.7 }).pop(); } });
}
