// Guns, rockets and torpedo tubes of ships in the scale of life. The numbers behind the comments are triangles core / detail / fine.
import { lod, oval } from '../lib/gear.mjs';

/** Gun house of bent plates: rings [z, half length, half width, middle x, exponent of its outline, longer front] from the foot up to the roof. 40 / 90 / 330 */
export function gunHouse(m, rings, mat, { n = 34, crease = 50 } = {}) {
    const draw = (k, list) => () => m.oneSided(() => { const rows = list.map(([z, a, b, x = 0, e = 2.2, f = 1]) => oval(x, 0, a, b, e, k, z, f)); m.skin(rows, mat, { crease }).poly(rows.at(-1), [0, 0, 1], mat); });
    const few = rings.filter((_, i) => i === 0 || i === rings.length - 1 || i % 2 === 0);
    return lod(m, draw(10, few), draw(Math.round(n * 0.6), few), draw(n, rings));
}
