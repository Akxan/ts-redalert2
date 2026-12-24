// Hair and beards, in the frame of the head, see heads.mjs: hairline at 24, ears at x = -1.4, neck at 8.
import { orb, pick, sleeve, tiers } from '../lib/bodies.mjs';
import { TEAM, flat, fur } from './fabric.mjs';
import { cover, shawl } from './hats.mjs';

const CROWN = [[23.6, 10.6, 8.9, -0.2], [27, 8.6, 7.6, -0.6, 0, 1, 1], [29.4, 5, 4.6, -0.8, 0, 1, 2], [30.4, 0, 0, -0.8]];
/** Cut short; crown = false below hats. */
export const shortHair = (c = 'wood:2', { crown = true, low = 9.4, full = 0 } = {}) => (q) => {
    const mat = fur(c), g = full;
    shawl(q, [[low, 7 + g, 6.6 + g, -2.2, 0, 1, 0, 1.9], [14, 9.4 + g, 7.9 + g, -0.8, 0, 1, 1, 1.75], [18.6, 10.8 + g, 8.7 + g, -0.4, 0, 1, 0, 1.32], [23.8, 10.7 + g, 8.9 + g, -0.2, 0, 1, 0, crown ? 0.5 : 1.1]], mat);
    if (crown) cover(q, CROWN.map(([z, d, w, ...rest]) => [z + g * 0.7, d && d + g, w && w + g, ...rest]), mat);
};
/** A ring of hair around a bald head. */
export const wreath = (c = 'steel:5') => (q) => shawl(q, [[9.4, 7, 6.6, -2.2, 0, 1, 0, 1.9], [15, 9.6, 8.2, -0.7, 0, 1, 1, 1.6], [20, 10.9, 9, -0.3, 0, 1, 0, 1.4], [22.8, 9.8, 8, -0.4, 0, 1, 1, 1.5]], fur(c));
/** Down to the shoulders or below: long = height of its ends. */
export const longHair = (c, { long = -6, crown = true, wave = 1 } = {}) => (q) => {
    const mat = fur(c);
    shawl(q, [[long, 7, 9.4 * wave, -3.4, 0, 1, 0, 1.8], [(long + 12) / 2, 8.4, 9.8 * wave, -2.4, 0, 1, 1, 1.6], [14, 10.4, 9.6, -1, 0, 1, 0, 1.36], [19.6, 11.2, 9.4, -0.4, 0, 1, 1, 1.14], [23.8, 10.9, 9.1, -0.2, 0, 1, 0, 0.62]], mat);
    if (crown) { cover(q, CROWN.map(([z, d, w, ...rest]) => [z + 0.4, d && d + 0.5, w && w + 0.5, ...rest]), mat); q.detail(() => shawl(q, [[20.6, 10.9, 9, -0.1, 0, 1, 0, -0.75], [24.6, 10.9, 9.2, -0.3, 0, 1, 0, -0.8]], mat, { facets: [2, 3, 4], bend: ([x, y, z]) => [x, y, z < 22 ? z + (y + 6) * 0.3 : z] })); }
};
/** Tied behind the head. */
export const ponytail = (c, { tie = flat(TEAM) } = {}) => (q) => {
    const mat = fur(c);
    shortHair(c, { full: 0.3 })(q);
    q.detail(() => orb(q, [-11.6, 0, 21.4], 2.6, tie));
    q.push().move(-12.4, 0, 21).rotY(0.34);
    tiers(q, (near) => sleeve(q, pick(near, 4, 5, 8), near, [[-25, 0, 0, 1.6], [-19, 2.8, 2.6, 0.6], [-8, 4, 3.8, 0, 0, 1, 1], [0, 2.2, 2.2]], mat));
    q.pop();
};
/** Hair in a knot: for women who work. */
export const bun = (c) => (q) => { shortHair(c, { full: 0.3 })(q); orb(q, [-10.6, 0, 22.6], 4.6, fur(c)); };
/** Beard with a body of its own; long = how far below the chin it hangs. */
export const beard = (c, { long = 6, wide = 1 } = {}) => (q) => tiers(q, (near) => sleeve(q, pick(near, 5, 6, 9), near, [[-long, 0, 0, 8.4], [2 - long, 1.8, 2.6 * wide, 8], [1, 3.4, 5 * wide, 6.8, 0, 1, 1], [5.6, 4.4, 6.6 * wide, 5.8], [9, 3.4, 6.6 * wide, 6.4, 0, 1, 1], [9.6, 1.6, 4, 6]], fur(c)));
