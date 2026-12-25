// The dead who walk again: rotten skin, clothes that the grave has torn, wounds that nobody has dressed. How they go and bite is in
// shamble.mjs. Holes in the clothes are painted, not cut: what shows in them lies on the same surface, so that hundreds of them stay cheap.
import { all, orb, pick, sleeve, tiers } from '../lib/bodies.mjs';
import { LENGTHS } from '../lib/human.mjs';
import { noise3 } from '../lib/noise.mjs';
import { GLOW } from '../lib/materials.mjs';
import { ALLIES_HELMET, SOVIET_HAT } from './deadhats.mjs';
import * as A from './armour.mjs';
import { AT, M, black, canvas, flat, jacket, leather, metal, painted, set, sleeves, smooth, trousers } from './fabric.mjs';
import { girth, onTrunk } from './figure.mjs';
import * as HAIR from './hair.mjs';
import { open } from './hands.mjs';
import * as PAINT from './patterns.mjs';
import * as W from './webbing.mjs';

const { abs, max, round } = Math, { THIGH, SHIN, FORE, UPPER } = LENGTHS, mod = (a, n) => ((a % n) + n) % n;
const CLAWS = { leftHand: open(0.55), rightHand: open(0.45), glove: undefined };

// ---- what they are made of
// Skin of the dead: pallid, mould in patches, veins that have gone black, bruises. seed = another one for everybody. It is lighter and
// colder than anything alive and than grass: at the usual zoom a dead man is 14 pixels tall, and head and bare arms are what tells him.
const ROT = { tone: 6.1, base: 'stone', pale: 'teal', mould: 'conifer', seed: 0 };
const rot = (o, p, { tone, base, pale, mould, seed } = ROT) => {
    const patch = noise3(p.x * 0.1 + seed, p.y * 0.1, p.z * 0.085), fine = noise3(p.x * 0.4, p.y * 0.4 + seed, p.z * 0.4), vein = abs(noise3(p.x * 0.13 + seed + 9, p.y * 0.13, p.z * 0.07) - 0.5);
    set(o, patch > 0.54 ? `${pale}:${tone + 0.3}` : patch < 0.33 ? `${mould}:${tone - 0.8}` : `${base}:${tone}`);
    o.tone += (fine - 0.5) * 1.2;
    if (vein < 0.018 && patch > 0.4) o.tone -= 2.6;
    else if (fine > 0.74 && patch < 0.5) set(o, 'blossom:1');
};
// Flesh that lies open, the ribs show where it is deepest. deep = 0..1
const raw = (o, p, deep) => {
    const fine = noise3(p.x * 0.5 + 4, p.y * 0.5, p.z * 0.5);
    set(o, fine > 0.6 ? 'red:3.8' : fine < 0.4 ? 'red:1.4' : 'red:2.8');
    if (deep > 0.55 && p.z > AT.belt + 6 && p.z < AT.shoulder && abs(p.y) < 17 && mod(p.z + abs(p.y) * 0.32, 5.4) < 2) set(o, 'cream:4.8', 0.94 + fine * 0.12);
};
/** Paint for clothes: holes with skin and wounds below them, more of them towards the hems. share = how much is gone, ends = heights of the hems. */
const torn = (share, own = ROT, { hems = [], reach = 13, wound = 0.13 } = {}) => (o, p) => {
    const { seed } = own, n = noise3(p.x * 0.11 + seed + 3, p.y * 0.11, p.z * 0.09 + 8) * 0.78 + noise3(p.x * 0.46, p.y * 0.46 + seed, p.z * 0.46) * 0.22;
    let gone = share;
    for (const end of hems) gone = max(gone, share + 0.42 * max(0, 1 - abs(p.z - end) / reach));
    const deep = gone - n;
    if (deep > wound) raw(o, p, Math.min(1, (deep - wound) * 8));
    else if (deep > 0) { rot(o, p, own); if (deep > wound - 0.02) set(o, 'red:0.8'); else if (deep < 0.016) set(o, 'ink:1.6'); }
    else if (deep > -0.03) o.tone -= 1.4;
};
/** Paint for everything: old blood that has run down from the mouth and earth of the grave from the shoes upwards. */
const soiled = ({ seed } = ROT, { blood = 0.5, earth = AT.knee + 6 } = {}) => (o, p) => {
    const run = noise3(p.x * 0.24, p.y * 0.3 + seed, p.z * 0.05 + 2), n = noise3(p.x * 0.2 + seed, p.y * 0.2 + 5, p.z * 0.2);
    if (p.x > 0 && p.z > AT.belt && abs(p.y) < 11 && run > 1 - blood * (0.25 + 0.5 * (p.z - AT.belt) / 42)) set(o, n > 0.5 ? 'red:2.8' : 'red:1.8');
    else if (n > 0.8) set(o, 'red:1.6');
    if (n * 0.6 + (earth - p.z) / 60 > 0.62) set(o, n > 0.55 ? 'wood:2.6' : 'soot:3.4');
};
const skinOf = (own = ROT) => painted((o, p) => { rot(o, p, own); soiled(own, { blood: 0.2, earth: AT.ankle + 14 })(o, p); }, { edge: 0.3, surface: 'skin' });
// Hands have been in what they have torn apart.
const handsOf = (own = ROT) => painted((o, p) => { rot(o, p, own); const n = noise3(p.x * 0.3 + own.seed, p.y * 0.3, p.z * 0.3); if (p.z < AT.grip + 6 + n * 9) set(o, n > 0.5 ? 'red:1.8' : 'red:0.7'); }, { edge: 0.3, surface: 'skin' });

// ---- the face: sockets like holes, a mouth that has lost its lips, one cheek open down to the teeth
const deadFace = (own = ROT, { eye = 'cream:6.4', glow, cheek = 1, brow } = {}) => painted((o, p) => {
    const h = p.z - AT.neck, y = abs(p.y), out = p.y * cheek, n = noise3(p.x * 0.35 + own.seed, p.y * 0.35, p.z * 0.35);
    rot(o, p, own);
    if (h < 5.8) o.tone -= 1.4;
    if (n > 0.66) set(o, 'red:1.4');
    if (p.x < 4) return;
    if (y > 4.2 && h > 8.4 && h < 13.4) o.tone -= 1.3;
    if (((y - 3.4) / 2.5) ** 2 + ((h - 16.8) / 2.1) ** 2 < 1) { set(o, 'soot:0.6'); if (((y - 3.3) / 1.25) ** 2 + ((h - 16.6) / 1.05) ** 2 < 1) { if (glow) o.index = GLOW[glow]; else set(o, eye); } return; }
    if (brow && h > 18.9 && h < 19.9 && y > 1.4 && y < 5) set(o, brow);
    const wide = out > 0 ? 6.4 : 3.1, high = out > 3 ? 0.9 : 0;
    if (h > 7.6 - high && h < 11.6 + high * 0.6 && y < wide) {
        const row = h > 10.4 || h < 8.6;
        set(o, row && mod(p.y, 1.7) > 0.42 ? 'cream:5' : 'red:0.2');
        if (row && n > 0.56) set(o, 'timber:3.4');
    } else if (h > 6.8 - high && h < 12.6 && y < wide + 0.9) set(o, 'red:1.2');
    else if (h < 7.8 && y < 4.6 && n > 0.36) set(o, 'red:0.9');
}, { edge: 0.15, surface: 'skin' });

/** What everybody of them has. own = colours and seed of the skin, brow = colour of the brows */
// Somebody 14 pixels tall has no eyes. So the simplest level, which shows him at that size, gets one pixel that shines out of the sockets: that tells the
// dead from the living by day, and at night it is all that one sees of them.
const stare = (glow) => (q) => q.core(() => q.box(2, -7.4, 14.8, 11.2, 7.4, 18.8, M.light(glow)));
const dead = (own, { glow, eye, cheek, brow, stares = glow ?? 'tail', add, ...look }) => {
    const all_ = { ...ROT, ...own };
    return {
        add: { ...add, head: add?.head ? all(stare(stares), add.head) : stare(stares) }, skin: skinOf(all_), glove: handsOf(all_), face: deadFace(all_, { glow, eye, cheek, brow }), collar: null, buckle: null, thick: 0.94, deep: 0.94, slim: 1.5, ...CLAWS, ...look };
};
const own = (seed, more) => ({ ...ROT, seed, ...more });
/** Thin hair in strands around a skull that shows. */
const strands = (c) => (q, L) => HAIR.wreath(c)(q, L);
// A rib cage that has burst open, for near: the ends of the ribs stand out of the trunk.
const brokenRibs = (side = 1, n = 4) => (q, L) => q.detail(() => {
    const bone = flat('cream:5');
    for (let i = 0; i < n; i++) { const z = 25 + i * 5, [a] = onTrunk(L, z, side * 14, 1, -0.6), [b] = onTrunk(L, z - 2, side * 8, 1, 1.8), [c] = onTrunk(L, z - 2.6, side * (3.4 + (i % 2) * 1.6), 1, 1.6); q.pipe([a, b, c], 0.9, bone, { n: 4, r1: 0.5 }); }
});
/** An arm that is gone below the elbow: the bone looks out of the stump. */
const stump = (own_) => (q) => {
    tiers(q, (near) => sleeve(q, pick(near, 5, 6, 8), near, [[-10, 2.4, 2.2, 0.3], [-9, 4, 3.6, 0.3], [-3, 4.7, 4.4, 0.2, 0, 1, 1], [0, 4.6, 4.4], [4, 2.6, 2.6, 0, 0, 1, 1]], handsOf(own_)));
    q.detail(() => { q.rod([0.4, 0.8, -8], [0.8, 1, -15.5], 1.1, flat('cream:5'), { n: 5, r1: 0.8 }); q.rod([0.2, -1, -8], [0.1, -1.2, -13], 0.9, flat('cream:4.4'), { n: 5, r1: 0.5 }); });
};

// ---- townspeople
const a = own(1), b = own(17, { base: 'teal', pale: 'stone' }), c = own(31, { tone: 6.4, mould: 'cloth' }), d = own(47, { mould: 'olive', tone: 5.9 });
const cut = (c_, share, own_, hems, ...paints) => [c_, {}, ...paints, soiled(own_), torn(share, own_, { hems })];
/** Farmhand in a checked shirt. */
export const ZCIVA = dead(a, {
    shirt: jacket(...cut('copper:3.6', 0.22, a, [AT.belt], PAINT.checks('sand:4.6', 7))), sleeve: sleeves(...cut('copper:3.6', 0.24, a, [AT.elbow + 8], PAINT.checks('sand:4.6', 7))), short: 15, pants: trousers(...cut('cloth:4.2', 0.22, a, [AT.ankle + 4])), boot: leather('wood:2.6'), shaft: 0,
    belt: leather('wood:1.6'), hair: strands('wood:3'), cheek: 1, torso: brokenRibs(1, 3),
});
/** Somebody from an office: jacket, tie that hangs loose, one hand gone. */
export const ZCIVB = dead(b, {
    shirt: jacket(...cut('steel:3.6', 0.2, b, [AT.belt], PAINT.opening('white:5', { wide: 11, low: 0, narrow: 5 }), PAINT.tie('red:3', 'white:5'))), sleeve: sleeves(...cut('steel:3.6', 0.22, b, [AT.grip + 12])), pants: trousers(...cut('steel:3', 0.2, b, [AT.ankle + 4])),
    tails: { long: 11, flare: 1.2 }, boot: leather('ink:3'), shaft: 0, belt: leather('ink:2'), hair: HAIR.shortHair('steel:3.4', { crown: false }), cheek: -1, only: { foreL: stump(b) },
});
/** Woman in a summer dress. */
export const ZCIVC = dead(c, {
    shirt: jacket(...cut('cream:5.4', 0.2, c, [], PAINT.flowers('blossom:4', 'teal:4'))), short: 8, sleeve: sleeves(...cut('cream:5.4', 0.24, c, [AT.shoulder - 9], PAINT.flowers('blossom:4'))), pants: smooth('cream:3.4'), trunks: 12, boot: leather('red:2.4'), shaft: 0,
    belt: leather('wood:2.4'), slim: 3, bust: 2, wide: 0.9, thick: 0.82, coat: { long: 40, wide: 0.92, mat: painted((o, p) => { const n = noise3(p.x * 0.17 + 3, p.y * 0.17, p.z * 0.12) + noise3(p.x * 0.6, p.y * 0.6, p.z * 0.6) * 0.25; set(o, 'cream:5'); PAINT.flowers('blossom:4', 'teal:4')(o, p); soiled(c, { earth: AT.knee + 22 })(o, p); if (n < 0.32 + max(0, (AT.knee + 16 - p.z) / 26)) o.index = 0; else if (n < 0.37 + max(0, (AT.knee + 16 - p.z) / 26)) set(o, 'red:1.6'); }, { surface: 'cloth', cut: true }) },
    hair: HAIR.longHair('wood:2.2', { long: -9, wave: 1.08 }), cheek: 1,
});
/** Worker in a dusty suit with bands that shone once. */
export const ZCIVD = dead(d, {
    shirt: jacket(...cut('sand:3.2', 0.2, d, [], PAINT.opening('stone:4.6', { wide: 6 }), PAINT.band(20, 25, 'gold:4.6'), PAINT.band(36, 41, 'gold:4.6'))), sleeve: sleeves(...cut('sand:3.2', 0.22, d, [AT.elbow + 6], PAINT.armBand('gold:4.6', 6, 10))), short: 17, pants: trousers(...cut('sand:2.6', 0.2, d, [AT.ankle + 4], PAINT.band(-62, -57, 'gold:4.6'))),
    boot: leather('ink:3.4'), shaft: 18, belt: null, hair: HAIR.shortHair('wood:1.4'), cheek: -1, belly: 2.4, wide: 1.04,
});

// ---- soldiers, one of each side. Their helmet and the light vest still catch bullets; `bare` is who has lost both.
const e = own(63), f = own(81, { base: 'teal', pale: 'stone' });
const pads = [AT.belt + 6, AT.belt + 18, AT.belt + 30];
const plates = (c) => painted((o, p) => { const n = noise3(p.x * 0.2 + 3, p.y * 0.2, p.z * 0.2); set(o, c); for (const z of pads) if (abs(p.z - z) < 1.1) o.tone -= 1.6; if (n > 0.72) set(o, 'red:2'); else if (n < 0.28) o.tone -= 0.9; }, { edge: 0.8, surface: 'cloth' });
// From afar the vest is one block in its colour.
const block = (c) => (q) => q.core(() => q.box(-9.4, -12.2, 22, 10.8, 12.2, 48, flat(c)));
const armoured = (look, hat, vest, c) => ({ ...look, hat, torso: all(look.torso, vest, block(c)), states: { bare: { ...look } } });
export const ZSOLA = armoured(dead(e, {
    shirt: jacket(...cut('steel:3.8', 0.2, e, [AT.belt], PAINT.buttons('gold:3.6'), PAINT.pockets())), sleeve: sleeves(...cut('steel:3.8', 0.22, e, [AT.grip + 14])), pants: trousers(...cut('steel:3', 0.2, e, [], PAINT.cargo())), belt: leather('wood:2'), boot: black, shaft: 24,
    hair: strands('wood:3'), torso: all(brokenRibs(-1, 4), W.onBelt(0.9, W.ammo(canvas('sand:3'))), W.onBelt(-1.7, W.canteen(canvas('olive:3.4')))), cheek: 1,
}), ALLIES_HELMET, A.vest(plates('sand:6.2'), { from: 18, to: 50, grow: 2.4 }), 'sand:6.2');
export const ZSOLB = armoured(dead(f, {
    shirt: jacket(...cut('wood:4.4', 0.2, f, [AT.belt], PAINT.quilted(), PAINT.buttons('gold:3.4'))), sleeve: sleeves(...cut('wood:4.4', 0.22, f, [AT.grip + 13], PAINT.quilted(6.2))), pants: trousers(...cut('olive:3', 0.2, f, [])), tails: { long: 13, flare: 1.25 }, belt: leather('wood:1.8'), boot: leather('ink:3.4'), shaft: 28,
    hair: strands('wood:3'), torso: all(brokenRibs(1, 3), W.onBelt(-1.1, W.smallPouch(leather('wood:2.2')))), cheek: -1,
}), SOVIET_HAT, A.vest(plates('olive:6.2'), { from: 18, to: 50, grow: 2.4 }), 'olive:6.2');

// ---- the quick one: hardly any skin left on the breast, the muscles lie open; on its toes, always bent forwards
const g = own(99, { mould: 'red', tone: 5.6 });
const muscles = painted((o, p) => {
    const n = noise3(p.x * 0.14 + 5, p.y * 0.14, p.z * 0.1), fibre = mod(p.z * 0.9 + abs(p.y) * 1.3, 3.2);
    if (n > 0.86) { rot(o, p, g); return; }
    set(o, 'red:4.7');
    o.tone += fibre < 1 ? -1.3 : fibre > 2.4 ? 0.8 : 0;
    if (n > 0.8) set(o, 'red:1.6');
    if (p.x > 0 && p.z > AT.belt + 8 && p.z < AT.shoulder - 6 && abs(p.y) > 3 && abs(p.y) < 14 && mod(p.z + abs(p.y) * 0.4, 5.6) < 2.6) set(o, 'cream:6.6');
}, { edge: 0.4, surface: 'skin' });
export const ZRUN = dead(g, {
    shirt: muscles, sleeve: muscles, skin: muscles, pants: trousers(...cut('soot:4', 0.24, g, [AT.knee + 14])), trunks: 13, short: 2, belt: null, slim: 4.4, deep: 0.86, wide: 0.92, thick: 0.86, shaft: 0, boot: leather('red:1.4'), sole: flat('red:0.8'), glow: 'flame', hair: null, cheek: 1,
    back: undefined, torso: brokenRibs(1, 4),
});

// ---- the spitter: a throat like a bag full of acid, which shines through the skin
const h = own(121, { mould: 'field' });
const bladder = painted((o, p) => {
    const n = noise3(p.x * 0.22, p.y * 0.22 + 3, p.z * 0.22), vein = abs(noise3(p.x * 0.2 + 7, p.y * 0.2, p.z * 0.16) - 0.5);
    set(o, n > 0.4 ? 'leaf:7' : 'field:6.6');
    if (n > 0.5) o.index = GLOW.acid;
    if (vein < 0.024) set(o, 'conifer:3');
}, { edge: 0.2, surface: 'skin' });
const gown = (share) => cut('white:5.6', share, h, [AT.belt - 6], PAINT.stripes('teal:6', 7, 2, 'y'));
export const ZSPIT = dead(h, {
    shirt: jacket(...gown(0.18)), short: 6, sleeve: sleeves(...gown(0.22)), tails: { long: 17, flare: 1.5 }, pants: smooth('white:4.4'), trunks: 10, belt: null, shaft: 0, boot: flat('field:3'), sole: flat('soot:2'), glow: 'acid', cheek: 1, hair: strands('steel:3'), slim: 2.4, belly: 1.4,
    torso: (q) => { orb(q, [9.4, 0, 53], 11, bladder); q.core(() => q.box(12, -5.5, 48, 20.8, 5.5, 57, M.light('acid'))); q.detail(() => { orb(q, [8, 9, 48], 6.4, bladder); orb(q, [9, -8, 46.6], 5.4, bladder); }); },
    add: { head: (q) => q.detail(() => { for (const [y, z] of [[1.4, 2.4], [-1.2, 0.6], [0.2, 4]]) q.rod([10.6, y, 8], [11, y, z - 5], 0.55, M.light('acid'), { n: 4, r1: 0.3 }); }) },
});

// ---- the burster: blown up with gas, about to split
const k = own(143, { base: 'violet', pale: 'blossom', mould: 'violet', tone: 4.8 });
const swollen = painted((o, p) => {
    const crack = abs(noise3(p.x * 0.085 + 6, p.y * 0.085, p.z * 0.075) - 0.5), n = noise3(p.x * 0.3, p.y * 0.3 + 8, p.z * 0.3), front = p.x > -6 && p.z > AT.hip - 8 && p.z < AT.shoulder - 6;
    rot(o, p, k);
    if (!front) return;
    if (crack < 0.012) o.index = GLOW.acid;
    else if (crack < 0.03) set(o, 'gold:6.4');
    else if (crack < 0.045) set(o, 'violet:2.6');
    else if (n > 0.76) set(o, 'red:3');
}, { edge: 0.4, surface: 'skin' });
const boils = (q, L) => {
    const gas = M.light('acid'), rim = flat('gold:6');
    for (const [z, y, r] of [[22, 6, 4.6], [15, -8, 5], [33, -6, 4], [28, 14, 4.4], [41, 9, 3.4]]) { const [at] = onTrunk(L, z, y, 1, -0.6); orb(q, at, r, rim); q.detail(() => orb(q, [at[0] + r * 0.42, at[1], at[2]], r * 0.74, gas)); }
    q.detail(() => { for (const [z, y, r] of [[36, 8, 4.6], [24, -6, 5.2], [44, -9, 3.8]]) { const [at] = onTrunk(L, z, y, -1, -0.6); orb(q, at, r, rim); orb(q, [at[0] - r * 0.42, at[1], at[2]], r * 0.7, gas); } });
};
export const ZBURST = dead(k, {
    shirt: swollen, sleeve: swollen, skin: skinOf(k), short: 4, belly: 15, deep: 1.16, wide: 1.2, slim: 0, thick: 1.16, loose: 1.22, pants: trousers(...cut('cloth:3.4', 0.2, k, [AT.knee])), trunks: 24, belt: null, shaft: 0, boot: leather('ink:3'), glow: 'acid', cheek: -1, hair: null,
    torso: boils,
});

// ---- the brute: a mountain of flesh with arms like logs; plates of a wreck have grown into it
const l = own(167, { base: 'cloth', pale: 'steel', mould: 'cloth', tone: 5.2 });
const hide = painted((o, p) => {
    const cord = noise3(p.x * 0.09 + 2, p.y * 0.09, p.z * 0.06), split = abs(noise3(p.x * 0.1 + 11, p.y * 0.1, p.z * 0.09) - 0.5);
    rot(o, p, l);
    o.tone += (cord - 0.5) * 2.2;
    if (split < 0.012) set(o, 'red:1.4'); else if (split < 0.03) set(o, 'red:3.2');
}, { edge: 0.6, surface: 'skin' });
const rust = metal('orange:3.2'), iron = metal('steel:2.8');
/** Plates that are bolted to the shoulder, and the spike of a fence through it. */
const ironShoulder = (q) => {
    A.pauldron(rust, 11)(q);
    q.detail(() => { for (const x of [-4, 4]) orb(q, [x, 3, 6.4], 1.3, iron); });
};
/** The flesh of the huge arm has grown over its shoulder, bones have broken through it. */
const hump = (q) => {
    orb(q, [-1, 2, 1], 13.5, hide);
    q.detail(() => { for (const [x, y, z] of [[-6, 6, 9], [1, 9, 10], [-8, 11, 2]]) q.rod([x * 0.8, y, z * 0.8], [x * 1.7, y + 6, z * 1.9], 1.9, flat('cream:4.4'), { n: 5, r1: 0.15 }); });
};
const chains = (q, L) => q.detail(() => { for (const s of [1, -1]) { const way = [52, 42, 32, 22].map((z, i) => onTrunk(L, z, s * (13 - i * 7), 1, 1)[0]); q.pipe(way, 1.3, iron, { n: 5 }); } });
const spikes = (list, r = 2, mat = flat('cream:4.6')) => (q, L) => { for (const [z, y, long, up = 0.4] of list) { const [at, out] = onTrunk(L, z, y, -1, -1); q.rod(at, [at[0] + out[0] * long, at[1] + out[1] * long, at[2] + long * up], r, mat, { n: 5, r1: 0.15 }); } };
export const ZBRUTE = dead(l, {
    shirt: hide, sleeve: hide, skin: hide, short: 3, wide: 1.2, deep: 1.26, slim: 0, belly: 2, thick: 1.34, huge: 1.95, loose: 1.24, pants: trousers(...cut('olive:3', 0.22, l, [AT.knee])), trunks: 30, belt: leather('wood:1.8'), belted: { high: 8, grow: 2.4 }, shaft: 22, boot: leather('ink:2.6'), glow: 'tail', cheek: 1, hair: null,
    head: { wide: 1.08 }, torso: all(chains, spikes([[44, 4, 9], [36, -5, 8], [28, 3, 7]], 1.8)), add: { armL: ironShoulder, armR: hump, foreL: (q) => { for (const z of [-6, -13]) q.push().move(0, 0, z).cyl(0, 0, -1.8, 1.8, 8, 7.8, iron, { n: 9 }).pop(); } },
});

// ---- the leader: twice as tall as a man, its breast has burst and glows from inside, bones stand out of its back
const n_ = own(191, { base: 'soot', pale: 'stone', mould: 'ink', tone: 5 });
const colossus = painted((o, p) => {
    const crack = abs(noise3(p.x * 0.075 + 21, p.y * 0.075, p.z * 0.06) - 0.5), chest = p.x > 2 && p.z > AT.belt + 4 && p.z < AT.shoulder ? 1 - Math.min(1, Math.hypot(p.y * 0.9, p.z - AT.belt - 25) / 24) : 0, cord = noise3(p.x * 0.1, p.y * 0.1 + 6, p.z * 0.06), glow = 0.013 + chest * 0.08;
    rot(o, p, n_);
    o.tone += (cord - 0.5) * 2.4;
    if (crack < glow) o.index = chest > 0.4 && crack < glow * 0.4 ? GLOW.hot : chest > 0.15 ? GLOW.flame : GLOW.fire;
    else if (crack < glow + 0.016) set(o, 'red:2.4');
}, { edge: 0.7, surface: 'skin' });
const horns = (q) => { for (const s of [1, -1]) q.pipe([[2, s * 6.4, 25], [1, s * 11, 30], [5, s * 13.4, 37]], 2.4, flat('cream:3.8'), { n: 6, r1: 0.2 }); };
export const ZBOSS = dead(n_, {
    shirt: colossus, sleeve: colossus, skin: colossus, short: 3, wide: 1.26, deep: 1.3, slim: 1.5, thick: 1.5, loose: 1.24, pants: trousers(...cut('ink:3.4', 0.3, n_, [AT.knee])), trunks: 34, belt: rust, belted: { high: 9, grow: 2.6 }, shaft: 24, boot: metal('steel:1.8'), glow: 'fire', cheek: -1, hair: horns,
    head: { wide: 1.06 }, torso: all(brokenRibs(1, 5), brokenRibs(-1, 5), spikes([[50, 6, 17, 0.9], [50, -6, 17, 0.9]], 2.4), (q, L) => q.detail(() => spikes([[42, 11, 15, 0.6], [42, -11, 15, 0.6], [33, 4, 13, 0.4], [33, -4, 13, 0.4], [24, 0, 11, 0.3]], 2.4)(q, L))),
    add: { armL: A.pauldron(rust, 11), armR: (q) => spikesOnArm(q), foreL: cuff, foreR: cuff },
});
function spikesOnArm(q) { for (const [x, z] of [[-3, 2], [2, 0], [-1, -8]]) q.rod([x, 3, z], [x * 2.2, 17, z + 9], 2.1, flat('cream:4.4'), { n: 5, r1: 0.15 }); }
function cuff(q) { q.push().move(0, 0, -17).cyl(0, 0, -5, 5, 8.4, 7.8, rust, { n: 9 }).pop(); q.detail(() => { q.push().move(0, 0, -17).cyl(0, 0, 4.4, 5.6, 8.8, 8.8, iron, { n: 9 }).pop(); }); }
