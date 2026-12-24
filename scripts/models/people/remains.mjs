// What electricity, acid and fire leave of somebody. They have the joints of everybody else, so that he can change into them in any pose.
import { dome, sleeve, tiers } from '../lib/bodies.mjs';
import { LENGTHS, REST } from '../lib/human.mjs';
import { TAU } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';
import { GLOW } from '../lib/materials.mjs';
import { bones } from './bones.mjs';
import { AT, TEAM, black, flat, leather, metal, painted, set, steel } from './fabric.mjs';
import { open } from './hands.mjs';

const { SHIN, THIGH, WAIST } = LENGTHS, { cos, sin } = Math;

// ---- as long as electricity runs through him: light runs along his bones, the flesh around them is a dark veil
const charged = (o, p) => { set(o, 'glass:5.6'); if (noise3(p.x * 0.14 + 5, p.y * 0.14, p.z * 0.17) > 0.5) o.index = GLOW.tesla; };
const veil = painted((o, p) => { set(o, 'ink:2'); if ((Math.round(p.z / 1.6) + Math.round((p.y + p.x) / 1.6)) % 3 === 0) o.index = 0; }, { edge: 0, surface: 'none', cut: true, casts: false });

// ---- when the acid is through with him: bones, boots, belt, shreds of the uniform
const bleached = (o, p) => { const n = noise3(p.x * 0.2, p.y * 0.2 + 9, p.z * 0.16); set(o, n > 0.66 ? 'sand:3.9' : n > 0.6 ? 'sand:4.8' : n < 0.32 ? 'cream:6.6' : 'cream:5.7'); };
// Cloth with holes that the acid has eaten, with dark rims. bite(p) = how much of it is gone, 0..1
const eaten = (c, bite) => painted((o, p) => {
    const n = noise3(p.x * 0.17 + 3, p.y * 0.17, p.z * 0.17 + 8) * 0.75 + noise3(p.x * 0.5, p.y * 0.5, p.z * 0.5) * 0.25, gone = bite(p);
    set(o, c);
    if (n < gone) o.index = 0;
    else if (n < gone + 0.06) set(o, 'ink:2');
    else o.tone += n > 0.62 ? 0.7 : n < gone + 0.16 ? -1 : 0;
}, { surface: 'cloth', cut: true });
const loose = (q, rows, n, from, to, mat) => q.skin(rows.map(([z, d, w, x = 0, y = 0]) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + cos(a) * d, y + sin(a) * w, z]; })), mat, { closed: false, crease: 80 });
// Jacket: hangs over the left shoulder and the back, the front is gone.
const hem = (p, end, high) => 0.5 * Math.max(0, 1 - (p.z - end) / high);
const jacket = eaten(TEAM, (p) => 0.36 + (p.x > 2 ? 0.12 : 0) + (Math.abs(p.y) < 17 ? hem(p, REST + 17, 12) : hem(p, REST + 24, 9))), trousers = eaten('cloth:2.8', (p) => 0.36 + (p.y > 0 ? hem(p, REST - THIGH, 14) : hem(p, REST - 18, 9)));
const shreds = {
    chest(q) {
        q.push().move(0, 0, -WAIST);
        loose(q, [[17, 11.4, 15.4], [27, 11.8, 16.6], [38, 11.6, 16.4], [46, 10, 15.8], [51.6, 7, 14]], 6, 1.9, 5.9, jacket);
        // Identity disc on its chain
        q.fine(() => { q.pipe([[-4, -4, 55], [5, -5, 49.4], [10.8, -1.4, 40], [10.6, 1.2, 40], [6, 4, 49.6], [-4, 4, 55]], 0.4, steel, { n: 3 }); q.push().move(11.2, -0.2, 38.2).rotY(TAU / 4).cyl(0, 0, -0.3, 0.3, 2.2, 2.2, steel, { n: 8 }).pop(); });
        q.pop();
    },
    armL: (q) => loose(q, [[2.6, 4.6, 4.6, 0, -0.6], [-8, 6, 5.4], [-24, 5.4, 5]], 5, 0, TAU, jacket),
    thighR: (q) => loose(q, [[-3, 7.6, 7.6, 0, 1], [-20, 6.6, 7.2, 0.4, 1], [-THIGH - 2, 5.4, 6.2]], 5, 0, TAU, trousers),
    thighL: (q) => loose(q, [[-1, 7.6, 7.6, 0, -1], [-17, 6.4, 7.2, 0.4, -1]], 5, 0, TAU, trousers),
    hips(q) {
        const rows = [2.4, -2.4].map((h) => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * TAU; return [cos(a) * 9.6 - 0.6, sin(a) * 14.4, 9 + h + sin(a) * 1.4 - cos(a) * 1.6]; }));
        q.skin(rows, leather('wood:2.2'), { closed: false, crease: 80 });
        q.push().move(9, 0, 7.4).rotY(0.1); q.detail(() => q.box(-0.4, -3.2, -2.8, 1, 3.2, 2.8, metal('gold:4.2'))); q.pop();
    },
    shin(q) {
        const top = 23 - SHIN;
        tiers(q, (near) => sleeve(q, [5, 6, 9][near], near, [[top - 9, 3.2, 3, 0, 0, 1, 1, flat('ink:1')], [top - 0.6, 5.2, 4.9, -0.2, 0, 1, 0, flat('ink:1')], [top + 0.8, 6.2, 5.7, -0.2, 0, 1, 0, flat('ink:1')], [5 - SHIN, 5.1, 4.6, 0.2, 0, 1, 2], [-SHIN, 5.4, 4.7, 0.3], ...dome(-SHIN, 5.4, -1, { w: 4.7, high: 5, x: 0.3, near: 2 })], black));
    },
};
const own = bones(bleached, { thick: 1.2 }), both = (a, b) => (q, L) => { a(q, L); b(q, L); };
const BARE_BONES = {
    boot: black, only: { ...own, hips: both(own.hips, shreds.hips), chest: both(own.chest, shreds.chest), armL: both(own.armL, shreds.armL), thighL: both(own.thighL, shreds.thighL), thighR: both(own.thighR, shreds.thighR), shinL: both(own.shinL, shreds.shin), shinR: both(own.shinR, shreds.shin), footL: undefined, footR: undefined },
};

export const SKELETON = {
    shirt: veil, pants: veil, boot: veil, sole: veil, skin: veil, glove: veil, face: veil, belt: null, buckle: null, collar: null, thick: 0.86, loose: 0.88, shaft: 0, head: { covered: true }, veiled: true,
    add: bones(charged, { thick: 1.45, props: { casts: false } }), states: { remains: BARE_BONES },
};

// ---- burnt to coal: shrunken onto the bones, cracked, with embers in the cracks and ash on top
const burn = (o, p) => {
    const patch = noise3(p.x * 0.1 + 2, p.y * 0.1, p.z * 0.1), n = noise3(p.x * 0.42, p.y * 0.42 + 4, p.z * 0.42), crack = Math.abs(noise3(p.x * 0.115 + 6, p.y * 0.115, p.z * 0.085) - 0.5) + (n - 0.5) * 0.03, heat = patch - 0.47;
    set(o, 'soot:2.2');
    o.tone += (n - 0.5) * 2.4 + (patch < 0.3 ? 1.8 : 0);
    if (crack < heat * 0.34) o.index = crack < heat * 0.13 ? GLOW.flame : GLOW.fire;
    else if (crack < heat * 0.6) set(o, 'brick:2');
    else if (crack < 0.03) o.tone -= 1.6;
};
const coal = painted(burn, { edge: 0.45, surface: 'none' });
const deathMask = painted((o, p) => {
    const h = p.z - AT.neck, y = Math.abs(p.y);
    burn(o, p);
    if (o.index < 0) o.tone += 1.7;
    if (p.x < 4.5) return;
    if (((y - 3.3) / 2.3) ** 2 + ((h - 16.8) / 1.9) ** 2 < 1 || (h > 12.2 && h < 14.8 && y < 1.4)) set(o, 'ink:0');
    else if (h > 7 && h < 11.4 && y < 3.6) set(o, (h > 10.3 || h < 8) && (Math.round(p.y / 1.05) & 1) ? 'cream:5' : 'ink:0');
}, { edge: 0.45, surface: 'none' });
// What is left of the jacket smoulders along its edge.
const tatters = painted((o, p) => {
    const left = noise3(p.x * 0.15, p.y * 0.15 + 1, p.z * 0.11) * 0.8 + noise3(p.x * 0.5, p.y * 0.5, p.z * 0.5) * 0.2 - 0.38 - hem(p, REST - 14, 14);
    set(o, 'soot:1.6');
    if (left < 0) o.index = 0;
    else if (left < 0.035 && p.z < REST + 4) o.index = GLOW.fire;
}, { edge: 0, surface: 'cloth', cut: true });
const coalBones = bones(burn, { thick: 1.15, props: { surface: 'none' } });
export const CHARRED = {
    shirt: coal, pants: coal, skin: coal, glove: coal, face: deathMask, boot: leather('soot:2'), sole: flat('ink:1'), belt: leather('soot:1'), buckle: metal('gold:3'), collar: null, slim: 3, deep: 0.8, wide: 0.82, thick: 0.76, loose: 0.8, shaft: 20,
    leftHand: open(0.8), rightHand: open(0.7), head: { longNose: 0.4, ears: false }, only: { foreL: coalBones.foreL },
    add: { chest: coalBones.chest, hips: (q) => loose(q, [[14, 11.4, 15.4], [6, 12.4, 16.6], [-3, 13.4, 17.8], [-14, 13.4, 18.6]], 11, 0, TAU, tatters) },
};
