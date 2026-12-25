// Houses of a town at night. Their windows are measured in pixels of the picture, so that no pattern flickers.
import { Shape, paint } from './meshes.mjs';
import { hash, light, rng } from './math.mjs';

/** Windows that shine: `cell` = metres from one to the next, `share` of them is lit, `colors` from common to rare. */
export function windows({ cell: [across, up], share = 0.4, colors = ['#ffd58a', '#ffe6b4', '#ffc070'], seed = 1, glow = 0.95 }) {
    const lights = colors.map((c) => light(c));
    return (u, v, x, y, d) => {
        const i = Math.floor(u / across), j = Math.floor(v / up), face = Math.floor(x / 400) + seed * 7, p = u / across - i, q = v / up - j;
        if (p > 0.62 || q > 0.6 || hash(i, j, face) > share * (0.5 + hash(j, face, 5))) {
            return null;
        }
        return [lights[Math.floor(hash(i, j, face + 9) ** 2 * lights.length)], glow * (0.65 + 0.35 * hash(i, j, face + 3))];
    };
}

/** A tower of one to three steps. */
export function tower(width, depth, height, wall, { steps = 1, crown, seed = 1 } = {}) {
    const m = new Shape(`tower${seed}`), random = rng(seed);
    let [w, d, y] = [width / 2, depth / 2, 0];
    for (let i = 0; i < steps; i++) {
        const top = i === steps - 1 ? height : height * (0.45 + 0.5 * ((i + random()) / steps));
        m.box([-w, y, -d], [w, top, d], wall, { top: paint('soot', 2.4) });
        y = top;
        w *= 0.62 + random() * 0.2;
        d *= 0.62 + random() * 0.2;
    }
    if (crown) {
        m.box([-w * 1.05, height, -d * 1.05], [w * 1.05, height + 0.03 * height, d * 1.05], crown);
    }
    return m;
}
