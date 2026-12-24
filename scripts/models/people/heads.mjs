// Head, face and neck, in the frame of the head: origin in the neck, h = height above it. Chin 5, mouth 10, eyes 17, brows 19, top of
// the skull 28.6; the face looks along +x.
import { noise3 } from '../lib/noise.mjs';
import { TAU } from '../lib/math.mjs';
import { pick, sleeve, tiers } from '../lib/bodies.mjs';
import { AT, M, painted, set } from './fabric.mjs';

const { abs, atan2, cos, sin, sign, max } = Math;
export const skin = (tone = 5.4, props) => M.paint(`skin:${tone}`, { edge: 0.3, grain: 0.1, kind: 'none', surface: 'skin', ...props });

// ---- the painted face
const HAIRY = {
    full: (h, y, a) => h < 12.4 && abs(a) < 1.95 && !(h > 9.4 && h < 10.8 && y < 2.2) && !(h > 11 && y < 1.2 && h > 12) && y > (h - 11.6) * 6,
    goatee: (h, y) => (h < 8.6 && y < 2.8) || (h < 12 && h >= 8.6 && y > 2.2 && y < 3.4),
    moustache: () => false, stubble: () => false,
};
const MOUSTACHE = new Set(['moustache', 'full', 'goatee']);
// tone of the skin, colour of the hair; beard: 'full' | 'goatee' | 'moustache' | 'stubble'; lids: colour of the lashes; old = lines of age 0..1
export const face = ({ tone = 5.6, hair = 'wood:1.8', beard, heavy = false, lips = 'brick:3.4', iris = 'ink:1', white = 'white:6', lids, old = 0, paint } = {}) => painted((o, p) => {
    const h = p.z - AT.neck, y = abs(p.y), a = atan2(p.y, p.x + 1), e = y - 3.3, front = p.x > 4;
    set(o, `skin:${tone}`);
    if (abs(a) > 1.7) o.tone -= 0.5;
    if (h < 5.8) o.tone -= 1.2;
    else if (front) {
        if (y > 3.9 && y < 6.8 && h > 13 && h < 15.6) o.tone += 0.45;
        else if (y > 3.6 && h > 8.6 && h < 12.6) o.tone -= 0.55 + old * 0.4;
        else if (h > 20.2 && y < 5) o.tone += 0.3;
        if (y < 0.9 && h > 12.8 && h < 18) o.tone += 0.55;
        if (old > 0.3 && (abs(h - 22.2) < 0.5 || abs(h - 24) < 0.5) && y < 4.6) o.tone -= 0.8;
        if (old > 0.3 && abs(y - 2.4 - (12.4 - h) * 0.45) < 0.6 && h < 12.4 && h > 8.6) o.tone -= 1;
    }
    if (front && y < 7) {
        if (beard === 'stubble' && h < 12 && !(h > 9 && y < 2.4)) o.tone -= 1;
        if (HAIRY[beard]?.(h, y, a)) set(o, hair, 0.86 + noise3(p.x * 0.7, p.y * 0.7, p.z * 0.45) * 0.4);
        if (h > 15.9 && h < 17.3 && abs(e) < 1.95) set(o, e > -0.95 && e < 0.5 ? iris : white);
        else if (h >= 17.3 && h < 18.4 && abs(e) < 2.2) { if (lids) set(o, lids); else o.tone -= 2; }
        else if (h > 14.8 && h <= 15.9 && abs(e) < 1.7) o.tone -= 0.6 + old * 0.7;
        else if (h > 18.7 && h < (heavy ? 20.6 : 19.9) && y > 1.2 && y < 5.7) set(o, hair);
        else if (h > 11.6 && h < 12.5 && y < 1.7) o.tone -= 1;
        if (h > 9.7 && h < 10.7 && y < 2.6) set(o, lips, 0.8);
        else if (h > 8.7 && h <= 9.7 && y < 2.1) set(o, lips, 1.12);
        else if (h > 7.8 && h <= 8.7 && y < 1.9 && !HAIRY[beard]?.(h, y, a)) o.tone -= 0.8;
        if (MOUSTACHE.has(beard) && h >= 10.7 && h < 12.3 && y < 3.7) set(o, hair, 1.05);
    }
    else if (beard === 'full' && HAIRY.full(h, y, a)) set(o, hair, 0.86 + noise3(p.x * 0.7, p.y * 0.7, p.z * 0.45) * 0.4);
    paint?.(o, p, h, a);
}, { edge: 0.15, surface: 'skin' });

// ---- its form
// height, how far it reaches to the front and to the back, half its width, nearness from which the row counts
const SKULL = [
    [4.9, 6.6, -1.5, 3, 2], [6, 9.4, -3.4, 4.6, 0], [9.2, 9.5, -5.6, 6.1, 1], [12.8, 9.4, -7.6, 7, 0], [16.7, 8.5, -9.3, 7.5, 2],
    [18.9, 9.8, -9.8, 7.6, 0], [22, 9.6, -10, 7.9, 2], [25, 8, -9, 7.2, 0], [27.5, 4.6, -6, 4.7, 2], [28.6, -0.7, -0.7, 0, 0],
];
const COLUMNS = [[0, 60, 120, 180], [0, 36, 75, 118, 180], [0, 14, 33, 56, 86, 118, 150, 180]].map((list) => [...list, ...list.slice(1, -1).reverse().map((v) => -v)].map((v) => (v / 360) * TAU));
const bump = (v, at, wide) => max(0, 1 - ((v - at) / wide) ** 2);
// Sockets of the eyes, cheekbones, temples, the line of the jaw.
const relief = (h, a) => { const y = abs(a); return -0.9 * bump(h, 16.7, 1.9) * bump(y, 0.42, 0.34) + 0.5 * bump(h, 14.2, 2.4) * bump(y, 0.72, 0.4) - 0.5 * bump(h, 10.6, 2.6) * bump(y, 0.95, 0.4) - 0.45 * bump(h, 20, 3.5) * bump(y, 1.35, 0.4) + 0.35 * bump(h, 6.8, 1.8) * bump(y, 0, 0.3); };
const skull = (near, wide = 1) => SKULL.filter((r) => r[4] <= near).map(([h, front, back, half]) => {
    const x0 = front - Math.min(9.4, front - back), long = front - x0;
    return COLUMNS[near].map((a) => { const out = near === 2 ? relief(h, a) : 0, c = cos(a), s = sin(a), d = c > 0 ? long : x0 - back; return [x0 + sign(c) * abs(c) ** 0.86 * d + c * out, (sign(s) * abs(s) ** 0.94 * half + s * out) * wide, h]; });
});
const nose = (q, mat, long = 1) => {
    const bridge = [8.9, 0, 18], tip = [9.4 + 3 * long, 0, 13.7], under = [9.6, 0, 12.4], out = 1.9;
    for (const s of [1, -1]) {
        const wing = [9.2, s * out, 13], side = [8.3, s * 1.5, 16.6];
        q.poly([bridge, tip, wing, side], [0.55, s, 0.25], mat);
        q.poly([tip, under, wing], [0.4, s * 0.2, -1], mat);
    }
};
const ear = (q, s, mat) => q.push().move(-1.4, s * 7.5, 15.6).rotZ(-s * 0.35).rotX(-s * 0.12).extrude('y', [[1.5, 2.9], [-0.4, 3.4], [-1.9, 2.2], [-1.5, -1], [0.3, -3], [1.3, -2]], s > 0 ? -0.6 : -0.9, s > 0 ? 0.9 : 0.6, mat).pop();

// The neck reaches down into the collar, so that it fills it however the head turns.
const NECK = [[-7.4, 5, 5, -2], [-0.5, 6.2, 6, -1.6, 0, 1, 1], [9, 5.8, 5.6, -1.9, 0, 1, 2], [13, 5, 5.3, -2.2]];
export function head(q, { skin: bare, face: painting, ears = true, wide = 1, longNose = 1, covered = false } = {}) {
    tiers(q, (near) => sleeve(q, pick(near, 5, 6, 8), near, NECK, bare));
    if (covered) return;
    q.texels(12, () => {
        tiers(q, (near) => q.oneSided(() => q.loft(skull(near, wide), painting, { caps: false, crease: 80 })));
        q.detail(() => nose(q, painting, longNose));
    });
    if (ears) q.fine(() => { for (const s of [1, -1]) ear(q, s, bare); });
}
