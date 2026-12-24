// Soldiers of the Allies: light helmets, tan webbing, good equipment. Looks for person(), see figure.mjs.
import { all } from '../lib/bodies.mjs';
import * as M from '../lib/materials.mjs';
import * as A from './armour.mjs';
import { dugIn, packBeside, sandbags, shield } from './dugouts.mjs';
import { TEAM, black, canvas, flat, fur, gun, jacket, leather, metal, rubber, skirt, sleeves, smooth, steel, trousers, web } from './fabric.mjs';
import * as F from './firearms.mjs';
import * as HAIR from './hair.mjs';
import { fist, open } from './hands.mjs';
import * as H from './hats.mjs';
import * as BIG from './heavyarms.mjs';
import * as MASK from './masks.mjs';
import * as P from './packs.mjs';
import * as PAINT from './patterns.mjs';
import * as T from './things.mjs';
import * as W from './webbing.mjs';

// Infantryman: painted helmet, field jacket, webbing over the shoulders, assault rifle, pack with a blanket. Dug in he lays the pack aside
// and fires a machine gun over sandbags.
const pack = W.backpack();
export const GI = {
    shirt: jacket(TEAM), sleeve: sleeves(TEAM), pants: trousers('cloth:2.6'), tails: { long: 9 }, belt: web, glove: leather('wood:3.2'),
    hat: all(H.helmet(H.banded('cream:4.6')), H.chinStrap()),
    torso: all(W.suspenders(), W.onBelt(0.8, W.ammo()), W.onBelt(-0.8, W.ammo()), W.onBelt(1.85, W.canteen()), W.onBelt(-1.75, W.bayonet()), W.onBelt(-2.4, W.smallPouch())),
    back: (q, L) => { if (q.state === 'normal') pack(q, L); }, weapon: (q) => (q.state === 'normal' ? F.assaultRifle(q) : F.machineGun(q)), add: dugIn(all(sandbags, packBeside(pack))),
    leftHand: open(0.8), boot: leather('wood:2.2'), face: { beard: 'stubble' },
};
// Guardian: rocket launcher on the shoulder, vest with plates, knee pads, two more rockets on the back. Dug in he kneels behind a shield.
export const GGI = {
    shirt: jacket('steel:3.8', {}, PAINT.band(17, 50, TEAM)), sleeve: sleeves('steel:3.8', {}, PAINT.armBand()), pants: trousers('cloth:3', {}, PAINT.cargo()), belt: black, glove: black, boot: black, shaft: 24,
    hat: all(H.helmet(H.banded('steel:4.8')), H.chinStrap(black), MASK.goggles({ x: 10.6, z: 26, r: 3.1, lean: 0.55, rim: leather('ink:4'), band: leather('ink:3') })),
    torso: all(A.vest(canvas(TEAM), { from: 17, grow: 2 }), A.chestRig(leather('ink:4.4'), { n: 3, z: 25, high: 12 }), W.onBelt(1.7, A.holster(black)), W.onBelt(-1.6, W.canteen(canvas('steel:3.6'))), W.onBelt(-0.9, W.smallPouch(black))),
    back: P.rocketRack(), weapon: BIG.launcher, face: { beard: 'stubble', hair: 'ink:3' }, tone: 4.9, add: A.parts(A.onParts('shinL shinR', A.kneePad(steel)), dugIn(shield)),
};
// Engineer: yellow helmet with a lamp, vest with stripes that shine, belt full of tools, a red case, plans on the back.
const shines = [PAINT.band(23, 26.6, 'white:6'), PAINT.band(33, 36.6, 'white:6')], toolBag = leather('wood:3.4');
export const ENGINEER = {
    shirt: jacket('cream:5', { folds: 0.6 }, PAINT.band(16, 60, TEAM), ...shines), sleeve: sleeves('cream:5', {}, PAINT.armBand()), pants: trousers('cloth:3.2', {}, PAINT.cargo(), PAINT.stripe('cloth:2.4', 2)), belt: leather('wood:2.6'), belted: { high: 6, grow: 2 }, glove: leather('gold:4.6'), boot: leather('wood:3'), shaft: 17, tone: 5.5, collar: smooth('cream:5.4'),
    hat: all(H.hardHat(), H.chinStrap(black)), hair: HAIR.shortHair('wood:2.6', { crown: false }), face: { beard: 'moustache', hair: 'wood:2.6' },
    torso: all(A.vest(smooth(TEAM, {}, ...shines, PAINT.buttons('gold:5')), { from: 16, grow: 1.5 }), W.onBelt(1.2, hammer), W.onBelt(-1.3, W.smallPouch(toolBag, { high: 11 })), W.onBelt(-0.6, W.smallPouch(toolBag)), W.onBelt(2.4, W.smallPouch(toolBag))),
    back: P.plansAndTools, weapon: T.toolCase, leftHand: open(0.5), add: A.parts(A.onParts('foreL', A.watch()), A.onParts('shinL shinR', A.kneePad(leather('wood:3')))),
};
// Hangs in a loop of the belt.
function hammer(q) { q.detail(() => { q.box(0.4, -1.1, -22, 2.2, 1.1, 2, F.wood); q.box(-0.6, -4.6, 1, 3.2, 4, 4.6, steel); }); }
// Rocketeer: flying jacket with a collar of fur, scarf, map on the thigh, two engines on the back, a gun with three barrels.
const hide = 'wood:3.4';
export const ROCK = {
    shirt: jacket(hide, { folds: 0.8 }, PAINT.buttons('gold:4.6', { y: 3 }), PAINT.pockets({ z: 27 })), sleeve: sleeves(hide, {}, PAINT.armBand(TEAM, 9, 19)), pants: trousers('cream:4.4', {}, PAINT.stripe(TEAM, 4.6)), tails: { long: 7, flare: 0.8, mat: leather(hide) }, belt: leather('wood:2.2'), boot: leather('wood:2.6'), glove: leather('wood:2.2'), shaft: 31, loose: 1.1,
    hat: MASK.flyer(), torso: all(A.furCollar(fur('cream:4.6'), 2.8), A.scarf(canvas(TEAM), { long: 26, roll: false }), W.suspenders(leather('ink:4.4'), { wide: 3.6 })), back: P.jetPack(), weapon: BIG.autoCannon, leftHand: open(0.8), tone: 5.5,
    add: A.onParts('thighR', (q) => q.detail(() => q.box(8, -4.6, -31, 10.2, 5.4, -18, leather('ink:4')).box(10, -3.6, -29.8, 10.6, 4.4, -19.2, flat('cream:6')))),
};
// Sniper: smock in the colours of the wood with strips of cloth, painted face, net around the neck, a long rifle.
const WOODS = ['olive:4.2', 'olive:2.6', 'wood:3', 'field:3.4'], spotted = PAINT.spots('olive:2.6', 'wood:3', 'sand:4.4'), leaves = WOODS.map((c) => canvas(c));
export const SNIPE = {
    shirt: jacket('olive:4.2', { folds: 0.7 }, spotted), sleeve: sleeves('olive:4.2', { folds: 0.7 }, spotted, PAINT.armBand(TEAM, 9, 18)), pants: trousers('olive:3.6', {}, spotted), tails: { long: 15, flare: 1.2 }, belt: leather('olive:2.4'), boot: leather('wood:2.6'), glove: leather('olive:2.8'),
    hat: H.beret(canvas(TEAM)), hair: HAIR.shortHair('wood:2.4', { crown: false }), face: { beard: 'moustache', hair: 'wood:2.4', paint: (o, p, h) => { if (p.x > 3 && h > 11 && h < 24 && (h + p.y * 0.7 + 40) % 6.4 < 2.1) M.set(o, 'olive:2.4'); } },
    torso: all(A.scarf(canvas('olive:3.2'), { long: 17 }), glasses, W.onBelt(1.2, W.ammo(canvas('olive:3'))), W.onBelt(-1.7, W.canteen()), A.strips(leaves, [[-1, 0, 50, 13, 11.6, 19.4]])),
    back: P.rucksack(canvas('olive:3.2'), { pocket: canvas('olive:4.2'), lid: canvas('wood:3.4') }), weapon: F.sniperRifle, leftHand: open(0.8), add: A.onParts('armL armR', A.strips(leaves, [[0, 0, -4, 5, 6.4, 6.2]])),
};
/** Field glasses on the breast. */
function glasses(q) { q.detail(() => { for (const s of [1, -1]) q.rod([14, s * 3, 30], [14.6, s * 3.6, 40], 2.3, gun, { n: 6, r1: 1.9 }); }); q.fine(() => { q.box(13.6, -2.4, 34, 15.6, 2.4, 37, gun); for (const s of [1, -1]) q.pipe([[14, s * 4, 40], [9.6, s * 8, 50], [2, s * 9, 56]], 0.6, black, { n: 3 }); }); }
// Spy: raincoat with its collar up, hat over the eyes, dark glasses, the paper of today in his pocket, a silenced pistol.
const coat = 'sand:4.8';
export const SPY = {
    shirt: jacket(coat, {}, PAINT.tie(TEAM), PAINT.buttons('wood:2.4', { rows: 2, to: 36 })), sleeve: sleeves(coat, {}, PAINT.band(-6, -3.6, 'sand:3.4')), pants: trousers('ink:5'), boot: leather('wood:1.8'), shaft: 0, belt: canvas('sand:4'), buckle: leather('wood:2.6'), belted: { high: 6, grow: 1.8 }, tails: { long: 11, flare: 1.3, mat: skirt(coat, { folds: 0.6 }) }, coat: { long: 43, mat: skirt(coat, { folds: 0.6 }) }, collar: null, glove: leather('ink:4'),
    hat: all(H.fedora(canvas('team:2.4'), leather('ink:3')), MASK.sunglasses), hair: HAIR.shortHair('wood:1.8', { crown: false }), torso: all(A.collar(smooth(coat), { high: 11, wide: 1.12, open: 0.75 }), A.lapels(smooth('sand:5.4')), epauletteStraps(canvas('sand:4'))), weapon: F.silencedPistol, leftHand: open(0.5), tone: 5.6,
    add: A.parts(A.onParts('thighL', (q) => q.detail(() => { q.box(-2, -14.8, -19, 5, -12, -1, flat('white:5.6')); q.box(-3.6, -14.4, -20, 6.6, -10.6, -9, smooth('sand:4.2')); })), A.onParts('foreL', A.watch(metal('gold:4.8')))),
};
function epauletteStraps(mat) { return (q) => q.detail(() => { for (const s of [1, -1]) q.push().move(-0.6, s * 14, 53.8).rotX(-s * 0.22).box(-2.2, -5.4, -0.4, 2.2, 5.4, 1, mat).pop(); }); }
// Tanya: top in the colour of the side, two pistols, charges on the belt, identity disc.
const belt = leather('wood:2.4');
const bothHolsters = (q) => { A.holster(belt)(q); };
export const TANY = {
    shirt: jacket(TEAM, { folds: 0.8 }, PAINT.band(12, 19, 'skin:5.4')), sleeve: sleeves(TEAM), short: 5, pants: trousers('olive:3.6', {}, PAINT.cargo()), belt, slim: 3.4, bust: 2.6, wide: 0.9, deep: 0.94, thick: 0.84, loose: 0.94, boot: black, shaft: 27, collar: null, glove: leather('ink:4.4'), tone: 5.4,
    face: { hair: 'wood:2.4', lips: 'red:4', lids: 'ink:2' }, hair: HAIR.ponytail('wood:2.8'), hat: H.headband(canvas(TEAM)),
    torso: all(disc, W.onBelt(1.55, bothHolsters), W.onBelt(-1.55, bothHolsters), W.onBelt(2.5, charge), W.onBelt(-2.5, charge), W.onBelt(0.7, W.smallPouch(belt))), weapon: F.pistol, leftHand: fist, add: A.parts(A.onParts('foreL', F.secondPistol, A.watch()), A.onParts('shinL shinR', A.kneePad(leather('ink:4.4'))), A.onParts('thighL thighR', A.tubeOf('thigh', belt, -13, -16.4, -0.6))),
};
function disc(q) { q.fine(() => { q.pipe([[2, -7, 55], [11.6, -2, 43], [11.8, 2, 43], [2, 7, 55]], 0.4, steel, { n: 3 }); q.push().move(12, 0, 41).rotY(1.4).cyl(0, 0, 0, 0.7, 2, 2, steel, { n: 7 }).pop(); }); }
/** Block of explosive with a clock. */
function charge(q) { q.detail(() => q.box(-0.6, -4.4, -6, 4, 4.4, 5, canvas('sand:4.6'))); q.fine(() => { q.box(3.8, -2.6, -2, 5, 2.6, 2.6, gun); q.box(4.9, -1.8, -0.6, 5.3, 1.8, 1.4, M.light('tail')); }); }
// Frogman: hood with mask and tube, bottle on the back, knife at the shin, fins on the pack, silenced machine pistol.
const frogman = (c, { suit = [], hood, snorkel = true, webbing = black } = {}) => ({
    shirt: smooth(c, {}, ...suit, PAINT.band(24, 47, TEAM)), sleeve: smooth(c, {}, ...suit, PAINT.armBand(TEAM, 20, 25)), pants: smooth(c, {}, ...suit, PAINT.stripe(TEAM, 4)), boot: rubber('ink:4.6'), glove: rubber('ink:4.6'), shaft: 18, belt: webbing, loose: 0.96, collar: null, tone: 5.5,
    hat: MASK.diver(hood, { snorkel }), torso: all(A.vest(canvas(TEAM), { from: 24, to: 47, grow: 1 }), W.suspenders(webbing), W.onBelt(0.8, W.ammo(webbing)), W.onBelt(-0.8, charge), W.onBelt(2.1, W.grenade()), W.onBelt(-1.7, W.smallPouch(webbing))),
    back: all(P.divePack(), fins), weapon: F.silenced, leftHand: open(0.8), add: A.onParts('shinR', knife),
});
function fins(q) { q.detail(() => { for (const s of [1, -1]) q.push().move(-27, s * 8, 24).rotX(s * 0.14).extrude('x', [[-3, -14], [3, -14], [5.4, 12], [0, 14], [-5.4, 12]], -0.7, 0.7, rubber('teal:3')).pop(); }); }
function knife(q) { q.detail(() => q.box(-2, 6, -26, 1.4, 8.4, -9, rubber('ink:3'))); q.fine(() => { q.box(-1.4, 6.6, -9, 0.8, 8.2, -2, flat('gold:4.8')); q.box(-3, 5.4, -24, 2.4, 8.8, -22.4, black); }); }
export const SEAL = frogman('ink:4.6', { hood: rubber('ink:4') });
export const SEALA = { ...frogman('white:5', { hood: canvas('white:5.4'), snorkel: false, suit: [PAINT.spots('steel:4', 'cloth:4.6')], webbing: canvas('steel:3.6') }), belt: canvas('steel:3.6') };
