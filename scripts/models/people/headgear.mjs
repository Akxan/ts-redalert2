// Hats, helmets, masks, hair. Drawn in the frame of the head: origin in the neck, eyes at z = 2.3, top of the skull at 5.2.
// The camera looks down on people: everything sits high and tilts back, so that the face stays free.
import { M, S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { TEAM, brass, cloth, flat, fur, gun, leather, metal } from './cloth.mjs';
import { hood, shell } from './body.mjs';

const { PI, cos, sin } = Math;
const tilted = (q, back, fn) => { q.push().move(-0.35, 0, 3.6).rotY(-back).move(0, 0, -2.7); fn(q); q.pop(); };
const shade = (c, props) => M.paint(c, { grain: 0.14, spread: 2, kind: 'none', casts: false, edge: 0.8, ...props });
const teamHat = shade(TEAM);

// Raised five-pointed star, flat on the front of a hat.
const badge = (q, x, z, r, mat, lean = 0) => { q.push().move(x, 0, z).rotY(PI / 2 - lean); q.poly(Array.from({ length: 10 }, (_, i) => { const a = (i * PI) / 5 + PI, p = i & 1 ? r * 0.45 : r; return [p * cos(a), p * sin(a), 0]; }), [0, 0, 1], mat); q.pop(); };

export const helmet = (mat, { band = teamHat, goggles = false } = {}) => (q) => tilted(q, 0.22, () => {
    hood(q, [[2.75, 2.55], [3.35, 2.45], [3.2, 3.2], [3.02, 4.1], [2.45, 5.2], [1.3, 6], [0, 6.2]], mat);
    if (band) hood(q, [[3.3, 3.05], [3.14, 3.95]], band);
    if (goggles) q.detail(() => { for (const y of [-1.15, 1.15]) q.rod([2.7, y, 4.3], [3.45, y, 4.05], 0.95, leather('wood:1.6'), { n: 6, top: S.glass }); });
});
// Strap below the chin, drawn on every head with a helmet that has one.
export const strap = (q) => q.detail(() => hood(q, [[2.5, 0.75], [2.62, 1.15]], leather('sand:2.6'), { from: -1.05, to: 1.05, n: 4 }));

export const ushanka = (mat, { top = mat, star = flat('red:5') } = {}) => (q) => tilted(q, 0.16, () => {
    hood(q, [[2.75, 2.75], [3.25, 3], [3.3, 4.3], [2.75, 4.8]], mat);
    hood(q, [[2.9, 4.6], [2.6, 5.7], [0, 6.1]], top);
    // Flap turned up at the front, two more over the ears
    q.box(2.5, -1.9, 3, 3.75, 1.9, 5.5, mat, { bevel: 0.5 });
    q.detail(() => q.both(() => q.push().move(0, 2.75, 3.4).rotX(0.2).box(-1.3, -0.5, -2.1, 1.1, 0.55, 0.4, mat).pop()));
    badge(q, 3.85, 4.4, 1.35, star);
});
export const hardHat = (mat = shade('gold:4.8')) => (q) => tilted(q, 0.24, () => {
    hood(q, [[2.9, 2.9], [2.95, 3.9], [2.35, 5.2], [1.2, 5.9], [0, 6.1]], mat);
    q.push().move(0.5, 0, 0).lathe(0, 0, [[3, 2.75], [3.6, 2.7], [3.4, 3.1]], mat, { n: 8, open: true, bottom: null }); q.pop();
    q.extrude('y', [[-2.7, 3.6], [2.9, 3.6], [2, 5.6], [0, 6.5], [-1.9, 5.6]], -0.5, 0.5, mat);
    q.detail(() => { q.box(2.6, -0.8, 3.7, 3.6, 0.8, 4.9, gun); q.box(3.55, -0.5, 3.95, 3.75, 0.5, 4.7, M.light('head')); });
});
export const beret = (mat = teamHat, { pin = brass } = {}) => (q) => tilted(q, 0.12, () => {
    hood(q, [[2.6, 3.2], [2.68, 3.8]], leather('ink:5'));
    q.push().move(-0.2, 0.7, 4.2).rotX(-0.32).rotY(-0.05);
    hood(q, [[2.6, -0.5], [3.35, 0.2], [3.1, 1.05], [1.6, 1.7], [0, 1.8]], mat);
    q.pop();
    q.detail(() => q.box(2.45, -1.3, 3.7, 2.95, -0.4, 4.7, pin));
});
export const peakedCap = (mat, { band = teamHat, visor = leather('ink:3'), pin = brass } = {}) => (q) => tilted(q, 0.2, () => {
    hood(q, [[2.6, 3], [2.62, 4.1]], band);
    hood(q, [[2.62, 4.1], [3.7, 5], [3.5, 5.6], [0, 6]], mat, { smooth: false });
    q.extrude('z', [[1.4, -2.2], [3.4, -1.8], [4.3, 0], [3.4, 1.8], [1.4, 2.2]], 2.85, 3.25, visor);
    badge(q, 3.4, 4.55, 0.85, pin, 0.6);
});
export const fedora = (mat, { band = teamHat } = {}) => (q) => tilted(q, 0.14, () => {
    q.push().scale(1.12, 0.95, 1).lathe(0, 0, [[4.3, 3.25], [2.6, 3.05], [2.6, 3.2]], mat, { n: 8, open: true, bottom: null, smooth: true });
    hood(q, [[4.3, 3.25], [2.6, 3.5]], mat);
    hood(q, [[2.62, 3.5], [2.6, 4.3]], band);
    hood(q, [[2.6, 4.3], [2.5, 5.5], [2, 6.1], [0, 5.7]], mat);
    q.pop();
});
export const cap = (mat, { visor = mat, back = false, pin } = {}) => (q) => tilted(q, back ? -0.1 : 0.16, () => {
    if (back) q.rotZ(PI);
    hood(q, [[2.6, 3.1], [2.7, 4], [2.2, 5.2], [0, 5.8]], mat);
    q.extrude('z', [[1.6, -1.9], [3.6, -1.7], [4.5, 0], [3.6, 1.7], [1.6, 1.9]], 3.05, 3.5, visor);
    if (pin) q.detail(() => q.box(2.4, -0.7, 3.7, 2.85, 0.7, 4.8, pin));
});
export const strawHat = (mat = cloth('timber:5.2', { casts: false }), { band = teamHat, wide = 4.8 } = {}) => (q) => tilted(q, 0.2, () => {
    q.lathe(0, 0, [[wide, 3.1], [2.6, 3.1], [2.6, 3.2]], mat, { n: 8, open: true, bottom: null });
    hood(q, [[wide, 3.1], [2.7, 3.55]], mat);
    hood(q, [[2.7, 3.55], [2.66, 4.25]], band);
    hood(q, [[2.66, 4.25], [2.4, 5.3], [0, 5.9]], mat);
});
export const cowboyHat = (mat, { band = teamHat } = {}) => (q) => tilted(q, 0.16, () => {
    // Brim rolled up at the sides
    for (const up of [-1, 1]) q.both(() => q.poly([[-3.2, 0, 3.3], [3.6, 0, 3], [2.7, 3.2, 3.5], [0, 4.5, 4.5], [-2.6, 3.2, 3.6]].map(([x, y, z]) => [x, y, z + up * 0.12]), [0, -0.3 * up, up], mat));
    hood(q, [[2.65, 3.2], [2.62, 4]], band);
    hood(q, [[2.62, 4], [2.4, 5.7], [1.9, 6.5], [0, 5.9]], mat);
});
export const bobbleHat = (mat = cloth(TEAM), { rim = fur('white:5.4'), ball = rim } = {}) => (q) => tilted(q, 0.2, () => {
    hood(q, [[2.7, 2.9], [2.95, 3.3], [2.7, 4]], rim);
    hood(q, [[2.65, 4], [2.2, 5.3], [0, 6.4]], mat);
    q.ball(0, 0, 6.8, 1.05, ball, { n: 6, rows: 3 });
});
export const headband = (mat = teamHat, { knot = true } = {}) => (q) => {
    hood(q, [[2.56, 3.15], [2.52, 4.1]], mat);
    if (knot) q.box(-3.3, 0.2, 2, -2.3, 1.2, 3.9, mat);
};

// ---- helmets that cover the head
export const pilot = (mat = teamHat, { fin = metal('white:5.4') } = {}) => (q) => tilted(q, 0.1, () => {
    hood(q, [[2.6, 0.6], [2.75, 2]], mat, { from: 0.95, to: TAU - 0.95, n: 6 });
    hood(q, [[2.8, 2], [2.9, 3.4], [2.4, 5], [0, 5.8]], mat, { from: 0.8, to: TAU - 0.8, n: 6 });
    hood(q, [[2.85, 3.5], [2.4, 5], [0, 5.8]], mat, { from: -0.8, to: 0.8, n: 2 });
    q.extrude('y', [[2.2, 4.7], [0.6, 6.7], [-3.4, 6.9], [-2.6, 3.6]], -0.4, 0.4, fin);
    q.detail(() => q.both(() => q.rod([2, 1.15, 3.9], [3.1, 1.15, 3.6], 1.05, leather('wood:1.8'), { n: 6, top: S.glass })));
});
export const diver = (mat, { glass = M.paint('glass:4.6', { gloss: 0.9, edge: 0 }), snorkel = true } = {}) => (q) => {
    hood(q, [[2.6, 0.2], [2.8, 1.8], [2.8, 3.4], [2.2, 4.9], [0, 5.5]], mat, { from: 0.95, to: TAU - 0.95, n: 7 });
    hood(q, [[2.75, 3.6], [2.2, 4.9], [0, 5.5]], mat, { from: -0.95, to: 0.95, n: 3 });
    q.box(1.7, -1.9, 1.75, 3.05, 1.9, 3.7, leather('ink:4'));
    q.box(3, -1.5, 2.05, 3.2, 1.5, 3.4, glass);
    if (snorkel) q.pipe([[2.4, 2.2, 1], [2.1, 3.3, 1.6], [0.5, 3.4, 4], [0, 3.4, 6.6]], 0.45, S.yellow, { n: 5 });
};
// Closed helmet with a lit visor; `ears` adds discs, `whip` an aerial, `fins` combs.
export const closed = (mat, visor, { ears = teamHat, whip = false, comb } = {}) => (q) => tilted(q, 0.08, () => {
    hood(q, [[1.9, 0], [2.95, 1], [3.15, 3.2], [2.45, 5.1], [1.2, 6], [0, 6.2]], mat);
    hood(q, [[3.12, 1.7], [3.36, 2.1], [3.34, 3.3], [3.1, 3.7]], visor, { from: -1, to: 1, n: 5 });
    if (ears) q.detail(() => q.both(() => q.oneSided(() => q.rod([0, 2.7, 2.6], [0, 3.6, 2.6], 1.15, ears, { n: 6, bottom: null }))));
    if (whip) q.detail(() => q.rod([-0.8, 3.3, 3], [-1.6, 3.6, 7.6], 0.36, gun, { n: 4, r1: 0.25 }));
    if (comb) q.extrude('y', [[2, 5], [0.4, 6.8], [-2.6, 6.4], [-3, 3.4], [-2, 3.4]], -0.45, 0.45, comb);
});
// Respirator: hood, two round eyepieces, filter and hose to the back.
export const gasMask = (mat, { eye = M.light('acid'), hose = true, filter = metal('gun:4.4') } = {}) => (q) => {
    hood(q, [[2, -0.2], [2.85, 0.8], [3, 2.6], [2.75, 4.2], [1.7, 5.4], [0, 5.9]], mat);
    for (const y of [-1.2, 1.2]) q.rod([2.2, y, 2.85], [3.3, y * 1.08, 2.65], 1.02, leather('ink:3'), { n: 6, top: eye });
    q.rod([2.2, 0, 1.1], [4.1, 0, 0.5], 1.05, filter, { n: 6 });
    if (hose) q.detail(() => q.pipe([[3.2, 0.3, 0.6], [3, 1.9, -0.5], [1, 3, -1.1], [-1.6, 2.4, -1.4]], 0.55, leather('ink:4'), { n: 5 }));
};
export const sunglasses = (q) => { q.box(2.1, -1.95, 1.9, 2.75, 1.95, 2.95, leather('ink:2')); q.both(() => q.box(-0.4, 2.25, 2.35, 2.2, 2.6, 2.8, leather('ink:2'))); };
export const spectacles = (q) => { for (const y of [-1.05, 1.05]) q.box(2.3, y - 0.8, 1.6, 2.72, y + 0.8, 2.9, M.paint('glass:6', { gloss: 0.9, edge: 0 })); q.box(2.2, -0.3, 2.3, 2.8, 0.3, 2.7, leather('ink:3')); q.both(() => q.box(-0.4, 2.2, 2.35, 2.4, 2.5, 2.75, leather('ink:3'))); };

// ---- hair
const HAIR = { from: 0.75, to: TAU - 0.75, n: 7 };
export const shortHair = (c = 'wood:1.8', { fringe = 0.25 } = {}) => (q) => {
    const mat = fur(c);
    hood(q, [[2.45, 1.9], [2.68, 2.6], [2.64, 4]], mat, HAIR);
    hood(q, [[2.64, 4], [2.25, 5.1], [1.2, 5.7], [0, 5.85]], mat);
    if (fringe) q.push().move(2, fringe, 4.3).rotX(0.12).box(-0.4, -1.7, -0.35, 0.6, 1.7, 0.7, mat).pop();
};
export const longHair = (c, { tail = false, length = 3 } = {}) => (q) => {
    const mat = fur(c);
    hood(q, [[2.5, 1], [2.75, 2.4], [2.68, 4.1]], mat, HAIR);
    hood(q, [[2.68, 4.1], [2.3, 5.2], [1.2, 5.9], [0, 6.05]], mat);
    q.push().move(1.9, 0.5, 4.4).rotX(0.2).box(-0.4, -1.9, -0.35, 0.55, 1.6, 0.8, mat).pop();
    if (tail) { q.ball(-2.9, 0, 4.2, 0.95, teamHat, { n: 6, rows: 3 }); q.push().move(-3.2, 0, 4).rotY(0.42); shell(q, [[0, -5], [0.9, -3.8], [1.25, -1.6], [0.8, 0]], mat, { n: 5 }); q.pop(); }
    else { q.push().scale(0.72, 1, 1); shell(q, [[2.7, 1.2 - length], [2.95, 1.4], [2.7, 3]], mat, { from: 1.75, to: TAU - 1.75, n: 5 }); q.pop(); }
};
export const fringeOfHair = (c = 'steel:5') => (q) => hood(q, [[2.4, 1.6], [2.66, 2.4], [2.5, 3.5]], fur(c), { from: 1.15, to: TAU - 1.15, n: 6 });
export const beardFull = (c = 'wood:1.6') => (q) => q.push().move(1.3, 0, 0.9).rotY(0.25).chamfer(-0.6, -1.8, -2.3, 1.55, 1.8, 0.5, 0.7, fur(c)).pop();
export const goatee = (c = 'ink:3') => (q) => q.box(1.7, -0.6, -1.1, 2.7, 0.6, 0.6, fur(c));
export { shade };
