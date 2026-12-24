// Surfaces of people. Patterns that belong to a place on the body (faces, lapels, belts) are painted by their place on the
// person at rest: at(k, (o, x, y, z) => …) with x = forward, y = right hand side, z = height above the hips, in units of the rig.
import * as M from '../lib/materials.mjs';
import { noise3 } from '../lib/noise.mjs';
import { REST } from '../lib/rig.mjs';

const { set, mul } = M;
// Cloth lies in calm folds: two tones in clusters of a few texels.
const crumple = (o, X, Y, Z, folds) => { const n = noise3(X * 0.95, Y * 0.95, Z * 0.55); o.tone += n > 0.62 ? folds * 0.6 : n < 0.36 ? -folds * 0.8 : 0; };
export const cloth = (c, { folds = 0.9, ...props } = {}) => M.make((o, s, t, w, h, X, Y, Z) => { set(o, c); crumple(o, X, Y, Z, folds); }, { kind: 'none', edge: 0.45, ...props });
export const TEAM = 'team:4.5', TEAM_DARK = 'team:2.9';
export const fur = (c) => M.make((o, s, t, w, h, X, Y, Z, seed) => { set(o, c); const n = noise3(X * 2.4, Y * 2.4, Z * 1.3 + seed % 5); o.tone += n > 0.58 ? 1.1 : n < 0.42 ? -1.1 : 0; }, { kind: 'none', edge: 0.2, casts: false });
export const skin = (c = 'skin:5.4') => M.paint(c, { edge: 0.3, grain: 0.12 });
export const leather = (c = 'wood:2.4', props) => M.paint(c, { kind: 'none', edge: 0.7, ...props });
export const boot = leather('ink:5'), rubber = leather('ink:4'), web = cloth('sand:3.4', { folds: 0.5 });
export const metal = (c = 'steel:4.4', props) => M.paint(c, { grain: 0.12, ...props });
export const gun = metal('gun:3'), gunLight = metal('gun:5'), stock = leather('wood:3.8'), brass = metal('gold:4.4'), copper = metal('copper:4.4');
export const flat = (c) => M.flat(c, { kind: 'none', edge: 0 });

export const at = (k, fn, props) => M.make((o, s, t, w, h, X, Y, Z, seed) => fn(o, o.x / k, o.y / k, o.z / k - REST, seed), { kind: 'none', edge: 0.45, ...props });
// Clothes with a pattern: ground colour with folds, then `paint(o, x, y, z)` for what lies on it.
export const wear = (k, c, paint, { folds = 0.9, ...props } = {}) => at(k, (o, x, y, z, seed) => { set(o, typeof c === 'function' ? c(x, y, z, seed) : c); crumple(o, x * k, y * k, z * k, folds); paint?.(o, x, y, z, seed); }, props);

// What is painted on clothes, by the place on the body: uniform(colour, P.straps(), P.buttons()) → surface for a person of size k.
const { abs } = Math;
export const P = {
    straps: (c = 'wood:1.6') => (o, x, y, z) => { if (abs(abs(y) - 1.8) < 0.5 && z > 2) set(o, c); },
    buttons: (c = 'gold:5.4') => (o, x, y, z) => { if (x > 0.8 && abs(y) < 0.4 && z > 1.6 && (z * 0.56) % 1 < 0.42) set(o, c); },
    seam: () => (o, x, y) => { if (x > 0.8 && abs(y) < 0.28) o.tone -= 1.2; },
    pockets: (z0 = 4.9) => (o, x, y, z) => { if (x > 0.8 && abs(abs(y) - 1.8) < 0.95 && z > z0 - 0.5 && z < z0 + 1.2) o.tone += z > z0 + 0.6 ? -1.3 : 0.7; },
    // Shirt and tie in the opening of a jacket
    tie: (tie, shirt = 'white:5.4') => (o, x, y, z) => { const w = (z - 3.4) * 0.44; if (x < 0.6 || z < 3.4 || abs(y) > w + 0.55) return; if (abs(y) > w) o.tone -= 1.3; else set(o, abs(y) < 0.5 ? tie : shirt); },
    opening: (c, wide = 1) => (o, x, y, z) => { if (x > 0.6 && abs(y) < wide + (z - 3) * 0.1) set(o, c); },
    band: (z0, z1, c) => (o, x, y, z) => { if (z >= z0 && z < z1) set(o, c); },
    side: (c, w = 0.8) => (o, x, y) => { if (abs(x) < w && abs(y) > 3.1) set(o, c); },
    shoulders: (c, z0 = 6.6) => (o, x, y, z) => { if (z > z0) set(o, c); },
    checks: (c, size = 1.5) => (o, x, y, z) => { const a = Math.floor(y / size + 40) & 1, b = Math.floor(z / size + 40) & 1; if (a !== b) set(o, c); else if (a) o.tone -= 1; },
    stripes: (c, size = 1.6) => (o, x, y, z) => { if ((((z / size) % 1) + 1) % 1 < 0.45) set(o, c); },
    pins: (c, size = 1.3) => (o, x, y) => { if ((((y / size) % 1) + 1) % 1 < 0.34) set(o, c); },
    flowers: (c, d) => (o, x, y, z) => { const n = noise3(x * 1.3 + 5, y * 1.3, z * 1.3); if (n > 0.66) set(o, c); else if (d && n < 0.3) set(o, d); },
    spots: (...colours) => (o, x, y, z) => colours.forEach((c, i) => { if (noise3(x * 0.55 + i * 9, y * 0.55, z * 0.8 + i * 5) > 0.6) set(o, c); }),
};
export const uniform = (c, ...paints) => (k) => wear(k, c, (o, x, y, z, seed) => { for (const p of paints) p(o, x, y, z, seed); });

// The face looks along +x. Eyes 2.3 above the joint of the neck; hair = colour of brows, beard: 'full' | 'goatee' | 'moustache' | 'stubble'.
export const FACE = 9.2;
export const face = (k, { tone = 5.4, hair = 'wood:1.6', brows = false, beard, lips = 'brick:3.4', eyes = 'ink:1', lashes = false, up = 0, paint } = {}) => at(k, (o, x, y, z, seed) => {
    const h = z - FACE - up, a = Math.atan2(y, x - 0.2), side = Math.abs(a);
    // Hats throw their shadow on it: a little lighter than the hands.
    set(o, `skin:${tone + 0.8}`);
    if (side > 1.9) o.tone -= 0.6;
    if (side < 1.25) {
        // White of the eye beside a dark pupil: a big, simple look that survives a few pixels.
        if (h > 1.7 && h < 2.5 && side > 0.2 && side < 0.7) set(o, side < 0.44 ? eyes : 'white:6');
        else if (brows && h >= 2.6 && h < 3.2 && side > 0.16 && side < 0.8) set(o, hair);
        else if (lashes && h >= 2.5 && h < 2.95 && side > 0.2 && side < 0.85) set(o, 'ink:1');
        else if (h > 0.55 && h < 1.05 && side < 0.36) set(o, lips);
        else if (h > 1.05 && h < 1.75 && side > 0.55 && side < 1) o.tone -= 0.45;
    }
    const chin = beard === 'full' ? h < 1.55 && side < 1.75 && !(h > 0.75 && h < 1.1 && side < 0.3) : beard === 'goatee' ? h < 0.6 && side < 0.5 : beard === 'stubble' ? h < 1.2 && side < 1.7 : false;
    if (chin) { if (beard === 'stubble') o.tone -= 1.1; else set(o, hair, 0.9 + noise3(x * 2.2, y * 2.2, z * 2.2) * 0.35); }
    if ((beard === 'moustache' || beard === 'full' || beard === 'goatee') && h >= 1.05 && h < 1.6 && side < 0.52) set(o, hair);
    paint?.(o, a, h, seed);
}, { edge: 0.25, kind: 'none' });
export { M, mul, set };
