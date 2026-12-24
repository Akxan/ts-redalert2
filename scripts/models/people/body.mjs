// The body all people share, drawn part by part in the frames of lib/rig.mjs. person({ … }) returns the build function of a model.
import { S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { PERSON } from '../lib/rig.mjs';
import { boot, face, leather, skin } from './cloth.mjs';

const { THIGH, SHIN, UPPER, FORE, HIP, WAIST } = PERSON.lengths;
// Units per unit of the rig: a soldier is 17 units high, twice as large as life beside a house, and 16 pixels at the classic zoom.
export const SIZE = 0.62;

// Section of a body: rounded box around the spine, w = half its width, d = half its depth.
export const ring = (w, d, z, x = 0, n = 8) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.abs(c) ** 0.72 * d, Math.sign(s) * Math.abs(s) ** 0.72 * w, z]; });
// Hollow round shape, only its outside is drawn: limbs, hats, cuffs. Profile from bottom to top.
export const shell = (q, profile, mat, opt = {}) => q.oneSided(() => q.lathe(0, 0, profile, mat, { n: 6, smooth: true, open: true, bottom: null, ...opt }));
export const hull = (q, rings, mat, opt = {}) => q.oneSided(() => q.loft(rings.map((r) => ring(...r)), mat, { caps: false, ...opt }));
// The same around the head, facets instead of an edge at the front.
export const hood = (q, profile, mat, opt = {}) => shell(q, profile, mat, { n: 8, from: -TAU / 16, to: (TAU * 15) / 16, ...opt });
const oval = (q, sx, sy, fn) => { q.push().scale(sx, sy, 1); fn(q); q.pop(); };

const upperArm = (q, L) => shell(q, [[1.3, -UPPER - 0.3], ...(L.short ? [[1.6, -1.8]] : []), [1.85, 0], [1.25, 1.45], [0, 1.85]], L.sleeve, { bands: L.short && [L.skin, L.sleeve, L.sleeve, L.sleeve] });
const foreArm = (q, L) => {
    shell(q, [[1.15, -FORE + 0.5], [1.42, 0.2], [0, 1.4]], L.cuffs ?? (L.short ? L.skin : L.sleeve));
    shell(q, [[0, -FORE - 1.3], [1.4, -FORE - 0.4], [1.1, -FORE + 0.9]], L.glove ?? L.skin);
};
const upperLeg = (q, L) => shell(q, [[1.6, -THIGH], ...(L.shorts ? [[1.95, -4.2]] : []), [2.2, 0], [1.5, 1.3]], L.pants, { bands: L.shorts && [L.skin, L.pants, L.pants] });
const lowerLeg = (q, L) => {
    const top = L.shaft ?? -3.1, lower = L.shorts ? L.skin : L.pants;
    if (top <= -SHIN) shell(q, [[1.25, -SHIN], [1.6, -1.6], [1.62, 0.3], [0, 1.6]], lower);
    else shell(q, [[1.45, -SHIN], [1.75, top], [1.62, 0.3], [0, 1.6]], lower, { bands: [L.shoe] });
};
const SOLE = [[-1.75, -0.95], [3.1, -0.95], [3.2, 0.1], [0.9, 1.35], [0.6, 2.3], [-1.6, 2.3]];
const foot = (q, L) => q.extrude('y', SOLE, -1.3, 1.3, L.shoe, { sides: L.sole && [L.sole] });

// Head without hat; `crown` = height up to which it is drawn, a hat covers the rest.
const HEAD = [[1.35, 0.05], [2.1, 0.55], [2.42, 1.7], [2.42, 3.2], [1.95, 4.5], [0, 5.2]];
export const head = (q, L) => {
    shell(q, [[1.2, -1.3], [1.2, 0.5]], L.skin, { n: 5 });
    if (L.masked) return;
    hood(q, L.bald ? HEAD : HEAD.slice(0, 5), L.face);
    q.detail(() => { q.box(2.2, -0.42, 1.25, 3, 0.42, 1.95, L.skin); if (L.ears !== false) q.both(() => q.box(-0.5, 2.2, 1.4, 0.4, 2.85, 2.6, L.skin)); });
};
// Lower half of a coat: one half swings with each leg, the lining hangs from the hips.
const skirt = (L, { length = 7, wide = 4.3, top = 2.95, slim = 0.8 } = {}) => {
    const half = (s) => (q) => { q.push().move(0, -s * HIP, 0).scale(slim, 1, 1); q.lathe(0, 0, [[wide, -length], [top + 0.35, 0.8]], L.coat, { n: 4, open: true, bottom: null, smooth: true, from: s > 0 ? -0.12 : Math.PI - 0.12, to: s > 0 ? Math.PI + 0.12 : TAU + 0.12 }); q.pop(); };
    return {
        thighL: half(-1), thighR: half(1),
        hips: (q) => oval(q, slim, 1, () => shell(q, [[wide - 0.5, -length + 0.7], [top, 1]], L.coat, { n: 8 })),
    };
};

// look: surfaces { shirt, sleeve, cuffs, glove, pants, shoe, sole, belt, buckle, coat } or functions of the size that return them (uniform());
// tone and face of the skin; k, bulk = size and width, wide, deep, belly = shape of the trunk; bald, ears, masked (nothing of the head can be seen), short (sleeves), shorts,
// shaft = where the boots end; tails = lower half of the coat, see skirt(). Functions that draw: hat (frame of the head), back and torso
// (frame of the body), weapon, and per part `add` = on top of it, `only` = instead of it.
const DRESSED = ['shirt', 'sleeve', 'cuffs', 'glove', 'pants', 'coat', 'belt'];
export function person(look) {
    return (m) => {
        const k = SIZE * (look.k ?? 1), bulk = look.bulk ?? 1, L = { skin: skin(), pants: look.shirt, shoe: boot, belt: leather('wood:2'), wide: 1, deep: 1, belly: 0, ...look };
        for (const [field, value] of Object.entries(L)) if (DRESSED.includes(field) && typeof value === 'function') L[field] = value(k);
        L.skin = look.tone ? skin(`skin:${look.tone}`) : L.skin;
        L.face = face(k, { tone: look.tone, ...look.face });
        L.sleeve ??= L.shirt;
        L.k = k;
        const tails = L.coat ? skirt(L, L.tails) : {}, w = L.wide * (0.55 + 0.45 * bulk), d = L.deep, B = L.belly;
        const draw = {
            hips(q) {
                hull(q, [[2.6 * w, 1.95 * d, -1.7], [2.95 * w, 2.15 * d + B * 0.5, -0.1, B * 0.3], [2.8 * w, 2.05 * d + B * 0.7, 1.7, B * 0.4]], L.coat ?? L.pants);
                q.oneSided(() => q.poly(ring(2.6 * w, 1.95 * d, -1.7), [0, 0, -1], L.pants));
                if (L.belt) hull(q, [[3.05 * w, 2.25 * d + B * 0.7, 0.7, B * 0.4], [2.98 * w, 2.2 * d + B * 0.7, 1.75, B * 0.4]], L.belt);
                if (L.belt && L.buckle !== false) q.detail(() => q.box(1.9 * d + B, -0.6, 0.65, 2.5 * d + B * 1.12, 0.6, 1.8, L.buckle ?? S.yellow));
            },
            chest(q) {
                q.push().move(0, 0, -WAIST);
                hull(q, [[2.75 * w, 2 * d + B * 0.7, 1.3, B * 0.4], [3.2 * w, 2.3 * d + B * 0.5, 3.6, B * 0.35], [3.65 * w, 2.5 * d, 5.7], [3.4 * w, 2.2 * d, 7.5], [1.1, 1.05, 9]], L.shirt);
                L.torso?.(q, L);
                q.pop();
            },
            head(q) { head(q, L); L.hat?.(q, L); },
            gear: L.back && ((q) => { q.push().move(2.2, 0, -6.6); L.back(q, L); q.pop(); }),
            armL: (q) => upperArm(q, L), armR: (q) => upperArm(q, L), foreL: (q) => foreArm(q, L), foreR: (q) => foreArm(q, L),
            thighL: (q) => upperLeg(q, L), thighR: (q) => upperLeg(q, L), shinL: (q) => lowerLeg(q, L), shinR: (q) => lowerLeg(q, L), footL: (q) => foot(q, L), footR: (q) => foot(q, L),
            weapon: L.weapon && ((q) => L.weapon(q, L)),
        };
        const whole = Object.fromEntries(PERSON.parts.map((name) => [name, (q) => {
            if (!L.only?.[name]) draw[name]?.(q);
            tails[name]?.(q);
            (L.only?.[name] ?? L.add?.[name])?.(q, L);
            if (name === 'head') q.point('head', 0, 0, 5.6);
            if (name === 'chest') q.point('wound', 1.6, 0, 4.2);
            if (name === 'foreR') q.point('hand', 0, 0, -FORE);
        }]));
        PERSON.dress(m, whole, { k, bulk });
    };
}
