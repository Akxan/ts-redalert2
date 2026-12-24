// What covers eyes and faces: goggles, masks, closed helmets. In the frame of the head, see hats.mjs.
import { pick, tiers } from '../lib/bodies.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import { TEAM, copper, flat, gun, gunLight, leather, metal, rubber } from './fabric.mjs';
import { cover, shawl } from './hats.mjs';

const GLASS = M.paint('glass:4.8', { gloss: 0.9, edge: 0, kind: 'none', surface: 'glass' });
const strapOf = (q, z, mat = leather('ink:3'), grow = 0) => shawl(q, [[z, 11 + grow, 9 + grow, 0, 0, 1, 0, 0.7], [z + 2.6, 11 + grow, 9 + grow, 0, 0, 1, 0, 0.7]], mat);
/** Round glasses with rims before the eyes, or pushed up on a helmet: x, z = where, r = how large. */
export const goggles = ({ x = 8.4, z = 16.6, r = 3.4, y = 3.7, rim = leather('wood:1.8'), glass = GLASS, band, lean = 0 } = {}) => (q) => q.detail(() => {
    for (const s of [1, -1]) q.push().move(x, s * y, z).rotZ(s * 0.24).rotY(-lean).rod([0, 0, 0], [3, 0, 0], r, rim, { n: 7, top: glass }).pop();
    q.fine(() => { q.beam([x + 1.6, -1.4, z + 0.4], [x + 1.6, 1.4, z + 0.4], 1.4, 1.2, gunLight); if (band) strapOf(q, z - 1.2, band); });
});
export const sunglasses = (q) => {
    q.detail(() => { for (const s of [1, -1]) q.push().move(9.4, s * 3.4, 16.7).rotZ(s * 0.22).box(-0.4, -2.6, -1.7, 0.5, 2.6, 1.5, M.paint('ink:2', { gloss: 0.9, edge: 0.4, kind: 'none', surface: 'glass' })).pop(); q.beam([9.8, -1.2, 17.2], [9.8, 1.2, 17.2], 0.8, 0.8, gun); });
    q.fine(() => { for (const s of [1, -1]) q.beam([8.8, s * 6, 17.4], [-1, s * 7.9, 17.4], 0.6, 0.9, gun); });
};
export const spectacles = (q) => q.detail(() => {
    for (const s of [1, -1]) q.push().move(10, s * 3.4, 16.6).rotY(TAU / 4).rotX(s * 0.2).torus(0, 0, 0, 2.3, 0.45, gun, { n: 7 }).pop();
    q.fine(() => { q.beam([10.2, -1.2, 17], [10.2, 1.2, 17], 0.6, 0.6, gun); for (const s of [1, -1]) q.beam([9.4, s * 5.4, 17.2], [-1, s * 7.9, 17.4], 0.5, 0.8, gun); });
});
/** Plug in the ear with a coiled wire down to the collar. */
export const earpiece = (q) => q.fine(() => q.pipe([[0.6, 8.6, 15], [-1, 9.4, 12], [-3, 8, 7], [-4.6, 6.4, 2]], 0.6, flat('white:6'), { n: 4 }));

// ---- masks that leave the head its form
/** Hood of rubber with the glass and the breathing tube of a diver. */
export const diver = (mat = rubber('ink:4'), { snorkel = true, frame = rubber('ink:3') } = {}) => (q) => {
    shawl(q, [[1, 7.6, 7.4, -1.6, 0, 1, 0, 1], [8, 9.4, 8.4, -0.4, 0, 1, 1, 0.98], [20, 10.8, 9.2, -0.2, 0, 1, 0, 1], [22, 10.9, 9.2, -0.2, 0, 1, 0, 0.001]], mat);
    cover(q, [[21.8, 10.9, 9.2, -0.2], [26, 9.6, 8.4, -0.4, 0, 1, 1], [28.6, 6, 5.2, -0.6, 0, 1, 2], [30, 0, 0, -0.7]], mat);
    q.box(7.4, -6.6, 13.6, 11.8, 6.6, 20.4, frame, { bevel: 1 });
    q.detail(() => { q.box(11.5, -5.4, 14.6, 12.2, 5.4, 19.4, GLASS); strapOf(q, 16, frame, 0.4); });
    if (snorkel) q.detail(() => q.pipe([[9.8, 3, 9.4], [9, 8.6, 10], [3, 11.4, 17], [0, 11.6, 32]], 1.2, metal('gold:4.8', { surface: 'none' }), { n: 5 }));
};
// Respirator of a man who carries poison: hood with two straps, round eyepieces that glow, filter in front, hose to the back.
export const gasMask = (mat, { eye = M.light('acid'), filter = metal('gun:4.4'), band = rubber('ink:4') } = {}) => (q) => {
    cover(q, [[-1.4, 9.4, 11, -1.6], [6, 9.8, 9, -0.6, 0, 1, 1], [18, 11.2, 9.7], [24.6, 10, 8.8, -0.4], [28, 6, 5.4, -0.6, 0, 1, 1], [29.4, 0, 0, -0.7]], mat);
    for (const s of [1, -1]) { q.push().move(8, s * 4, 17).rotZ(s * 0.3); tiers(q, (near) => q.rod([0, 0, 0], [4, 0, 0], 3.5, rubber('ink:3'), { n: pick(near, 4, 6, 9), bottom: null, top: eye })); q.pop(); }
    tiers(q, (near) => q.rod([7, 0, 9.4], [15.4, 0, 6.4], 4, filter, { n: pick(near, 4, 6, 10), bottom: null }));
    q.detail(() => {
        q.pipe([[12, 2, 6], [12, 9, 1], [4, 13.6, -4], [-7, 12, -8]], 1.8, rubber('ink:4'), { n: 5 });
        q.extrude('y', [[11.6, 19], [10.2, 26.4], [-0.4, 30.2], [-10.8, 26.4], [-12.4, 15], [-9, 15], [8, 19]], -1.5, 1.5, band);
        strapOf(q, 14.6, band, 0.7);
    });
    q.fine(() => { q.rod([15.3, 0, 6.4], [16.4, 0, 6], 2.8, flat('ink:2'), { n: 9 }); q.beam([9.6, -1.6, 20.6], [9.6, 1.6, 20.6], 1.2, 1.4, gunLight); });
};
// Cap of leather with goggles over the eyes and a light helmet above: those who fly without a cabin.
export const flyer = (shell = metal(TEAM), { fin = metal('white:5.2') } = {}) => (q) => {
    const hide = leather('wood:2.4');
    shawl(q, [[2.6, 8, 7.4, -1.6, 0, 1, 0, 1], [9, 9.6, 8.4, -0.6, 0, 1, 1, 1.1], [21, 10.8, 9.1, -0.2, 0, 1, 0, 0.8]], hide);
    cover(q, [[19.6, 10.8, 9.2, -0.2], [19.4, 12.4, 10.6, -0.2], [25.6, 11.6, 10, -0.4, 0, 1, 1], [30, 7.6, 6.6, -0.6, 0, 1, 1], [32.4, 0, 0, -0.8]], shell);
    q.extrude('y', [[8.4, 27], [2.6, 34.6], [-13.4, 36], [-10.6, 24]], -1.2, 1.2, fin);
    goggles({ glass: M.paint('gold:5', { gloss: 0.9, edge: 0, kind: 'none', surface: 'glass' }), rim: metal('gun:3.4'), band: leather('ink:3') })(q);
    q.fine(() => { for (const s of [1, -1]) q.push().move(-1, s * 8, 14.6).rotX(-s * TAU / 4).cyl(0, 0, 0, 2.6, 4, 3.2, hide, { n: 7 }).pop(); });
};

// ---- helmets that close the head in. Heads below them are drawn `covered`.
/** visor = [lower, upper edge, how far to the sides], comb over the top, discs over the ears. */
const closed = (mat, visor, { lower = 14, upper = 21, reach = 1.1, comb, ears, more } = {}) => (q) => {
    cover(q, [[-1.6, 7, 7, -1.6], [2.4, 10.6, 10, -0.8, 0, 1, 1], [8, 12.4, 11.2, 0], [20, 12.8, 11.4, 0], [28, 10, 9, -0.4, 0, 1, 1], [32, 5.6, 5, -0.6, 0, 1, 2], [33.4, 0, 0, -0.8]], mat);
    shawl(q, [[lower - 1, 12.2, 10.8, 0, 0, 1, 0, -reach], [lower, 13.8, 12.2, 0, 0, 1, 1, -reach], [upper, 13.8, 12.2, 0, 0, 1, 1, -reach], [upper + 1, 12.2, 10.8, 0, 0, 1, 0, -reach]], visor, { facets: [3, 5, 9] });
    if (comb) q.extrude('y', [[9.6, 27], [2, 36], [-11, 34.4], [-13.4, 19], [-10, 19]], -1.6, 1.6, comb);
    if (ears) q.detail(() => { for (const s of [1, -1]) { q.push().move(-1.4, s * 10.4, 15.6).rotX(-s * TAU / 4); tiers(q, (near) => q.lathe(0, 0, [[4.4, 0], [3.6, 3]], ears, { n: pick(near, 4, 5, 9), bottom: null })); q.pop(); } });
    more?.(q);
};
/** Iron pot of a man who carries lightning: slit that glows, bars before it, rings of copper over the ears. */
export const stormHelmet = (mat = metal('steel:3.6')) => closed(mat, M.light('tesla'), {
    lower: 15, upper: 18.6, reach: 0.9, comb: metal(TEAM), ears: copper,
    more: (q) => { q.detail(() => q.level(() => q.box(10, -4, 3.4, 13.4, 4, 10, metal('steel:2.8')), () => q.box(10, -4, 3.4, 13.4, 4, 10, metal('steel:2.8'), { bevel: 1 }))); q.fine(() => { for (const y of [-4.6, 0, 4.6]) q.beam([13.6 - abs(y) * 0.24, y, 12.4], [13.6 - abs(y) * 0.24, y, 21], 1.4, 1.4, metal('steel:2.8')); for (const y of [-2, 0, 2]) q.box(13.2, y - 0.5, 4.6, 13.8, y + 0.5, 8.8, flat('ink:2')); }); },
});
const { abs } = Math;
/** White helmet with a wide shield of light. */
export const chronoHelmet = closed(metal('white:5.2'), M.light('plasma'), { lower: 10, upper: 20.6, reach: 1.25, comb: metal(TEAM), ears: gunLight });
/** Bowl of the men from the moon: golden glass, an aerial. */
export const spaceHelmet = closed(metal('white:5.2'), M.paint('gold:5', { gloss: 0.9, edge: 0, kind: 'none', surface: 'glass' }), {
    lower: 7, upper: 23, reach: 1.35, ears: metal(TEAM), more: (q) => q.detail(() => { q.rod([-3, 12.4, 16], [-6, 13.6, 34], 0.7, gun, { n: 3 }); q.box(-13.4, -4, 6, -10, 4, 18, metal('steel:4.6'), { bevel: 1 }); }),
});
