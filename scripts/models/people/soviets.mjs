// Soldiers of the Soviets: padded coats, fur, brown leather, heavy things of iron. Looks for person(), see figure.mjs.
import { all, orb, pick, tiers, turned } from '../lib/bodies.mjs';
import { LENGTHS } from '../lib/human.mjs';
import { TAU } from '../lib/math.mjs';
import * as M from '../lib/materials.mjs';
import * as A from './armour.mjs';
import { TEAM, black, canvas, copper, flat, fur, jacket, leather, metal, rubber, sleeves, smooth, teamPlate, trousers } from './fabric.mjs';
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

const brown = leather('wood:2.4');
/** Round bag for a drum of cartridges. */
const drumPouch = (mat = canvas('olive:3.4')) => (q) => q.detail(() => {
    q.push().move(-0.8, 0, -4).rotY(TAU / 4);
    tiers(q, (near) => q.cyl(0, 0, 0, 5.6, 8, 7.4, mat, { n: pick(near, 6, 7, 12) }));
    q.pop();
    q.fine(() => q.box(4.4, -1.6, -5, 5.8, 1.6, 4.6, brown));
});

// Conscript: quilted jacket, fur hat, machine pistol with a drum, a blanket rolled over the shoulder.
export const CONS = {
    shirt: jacket(TEAM, { folds: 0.5 }, PAINT.quilted(), PAINT.buttons('gold:4.4')), sleeve: sleeves(TEAM, { folds: 0.6 }, PAINT.quilted(6.2)), pants: trousers('olive:2.4'), thick: 1.12, deep: 1.06, loose: 1.08, tails: { long: 14, flare: 1.25 }, belt: brown, shaft: 28,
    hat: H.ushanka(fur('wood:3.4'), { top: canvas('wood:2.6') }), torso: all(A.furCollar(fur('wood:3.2'), 2.4), W.onBelt(0.95, drumPouch()), W.onBelt(-1.1, W.smallPouch(brown)), W.onBelt(-2.2, W.canteen(canvas('steel:3.4')))),
    back: P.blanketRoll(), weapon: F.drumGun, leftHand: open(0.8), glove: leather('wood:2.8'), face: { beard: 'stubble', hair: 'wood:2.6' }, tone: 5.7,
};
// Flak trooper: round helmet with goggles, leather coat with a steel shoulder, cannon on the shoulder, rack of shells on the back.
export const FLAKT = {
    shirt: jacket('wood:3', { folds: 0.8 }, PAINT.buttons('gold:4.4', { y: 2.6 }), PAINT.pockets()), sleeve: sleeves(TEAM), pants: trousers('cloth:2.4'), tails: { long: 15, flare: 1.2 }, belt: black, shaft: 26, glove: leather('ink:4.6'),
    hat: all(H.helmet(H.banded('olive:4.2', TEAM, { form: H.ROUND }), { form: H.ROUND }), MASK.goggles({ x: 9, z: 23, r: 3.2, lean: 0.5, band: leather('ink:3') }), H.chinStrap(leather('wood:2.2'))),
    torso: all(A.collar(leather('wood:2.4'), { high: 6 }), W.onBelt(0.7, W.ammo(leather('wood:2.2'), { wide: 9 })), W.onBelt(-0.7, W.ammo(leather('wood:2.2'), { wide: 9 })), W.onBelt(-1.8, W.spade())),
    back: P.shellRack, weapon: BIG.flakCannon, add: A.parts(A.onParts('armL', A.pauldron(teamPlate, 8.4)), A.onParts('shinL shinR', A.kneePad(metal('steel:2.8')))), face: { beard: 'moustache', hair: 'wood:1.6' }, tone: 5.5,
};

// ---- Tesla trooper: a walking coil. Rubber suit below plates of iron; the arms end in coils.
const iron = metal('steel:3.6'), ironDark = metal('steel:2.4');
const gauntlet = (side) => (q) => {
    const end = -LENGTHS.FORE, coil = (z) => turned(q, [[9, z - 2.4], [12.6, z], [9, z + 2.4]], copper, [5, 7, 10]);
    turned(q, [[5, end + 1], [7.4, -20], [9.2, -18, 2], [9.2, -5], [6, -1]], iron, [5, 7, 10]);
    coil(-12.5);
    q.detail(() => { coil(-7); coil(-18); });
    orb(q, [0, 0, end - 3], 5.4, M.light('tesla'));
    q.point(side > 0 ? 'muzzle' : 'muzzle2', 0, 0, end - 8);
};
export const SHK = {
    shirt: smooth('ink:5', {}, PAINT.band(13, 27, 'steel:3.6'), PAINT.band(27, 53, TEAM)), sleeve: sleeves('ink:5'), pants: trousers('ink:4.6'), boot: ironDark, sole: rubber('ink:3'), shaft: 25, belt: ironDark, buckle: M.light('tesla'), belted: { high: 7, grow: 2.6 }, wide: 1.06, deep: 1.1, thick: 1.15, loose: 1.12, collar: null,
    head: { covered: true }, hat: MASK.stormHelmet(), back: P.coilPack,
    torso: (q, L) => {
        A.cuirass(teamPlate, { bands: iron })(q, L);
        q.push().move(13, 0, 39).rotY(TAU / 4);
        turned(q, [[8, 0], [6.4, 4], [5, 4.4, 2]], copper, [5, 7, 12]);
        tiers(q, (near) => q.cyl(0, 0, 3, 3.6, 5.6, 5.6, M.light('tesla'), { n: pick(near, 5, 7, 12), bottom: null }));
        q.pop();
        A.collar(iron, { high: 5, wide: 1.25 })(q, L);
        q.fine(() => { for (const s of [1, -1]) q.pipe([[16, s * 6, 36], [16, s * 15, 26], [-6, s * 20, 24], [-20, s * 13, 28]], 1.8, copper, { n: 4 }); });
    },
    only: { foreL: gauntlet(-1), foreR: gauntlet(1) },
    add: A.parts(A.onParts('armL armR', A.pauldron(teamPlate, 10.4)), A.onParts('thighL thighR', A.tubeOf('thigh', iron, -8, -34, 1.4)), A.onParts('shinL shinR', A.tubeOf('shin', iron, -7, -25, 2.2), A.kneePad(iron))),
};

// ---- men with bombs
// Crazy Ivan: big red beard, coat that stands open over sticks of dynamite.
const bombBelt = (q, L) => {
    q.push().move(14, 0, 28);
    T.sticks(q, [[0, -10], [1.4, -5], [2, 0], [1.4, 5], [0, 10]], { r: 2.6, long: 19 });
    q.pop();
    q.detail(() => { for (const z of [22, 32]) q.beam([16.4, -13.4, z], [16.4, 13.4, z], 2.6, 1.4, black); q.box(17.4, -4, 24, 20, 4, 31, metal('steel:3.6')); });
    q.fine(() => { q.box(19.9, -3, 26, 20.4, 3, 29.6, M.light('tail')); q.pipe([[18, 3, 31], [18, 6, 38], [15.6, 5, 38.4]], 0.6, flat('gold:4.4'), { n: 4 }); });
};
export const IVAN = {
    shirt: jacket('wood:3.4', {}, PAINT.opening(TEAM, { wide: 9, narrow: 7, low: -14 })), sleeve: sleeves('wood:3.4'), pants: trousers('cloth:2.4'), tails: { long: 15, flare: 1.3 }, belly: 3, wide: 1.06, thick: 1.12, loose: 1.1, belt: black, shaft: 27, tone: 5.9, glove: leather('ink:4'),
    hat: H.ushanka(fur('steel:3'), { top: canvas(TEAM), star: flat('gold:5') }), hair: all(HAIR.beard('orange:3', { long: 12, wide: 1.1 }), HAIR.shortHair('orange:2.8', { crown: false })), face: { hair: 'orange:2.8', beard: 'full', heavy: true },
    torso: all(A.furCollar(fur('steel:3.2'), 3.6), bombBelt), back: P.bombBox, weapon: T.dynamite, leftHand: open(0.4), add: A.onParts('foreL foreR', A.tubeOf('fore', fur('steel:3'), -15, -22, 1)),
};
// His brother who jumps through time: white coat, machine on the back.
export const CIVAN = {
    ...IVAN, shirt: jacket('white:4.8', {}, PAINT.opening(TEAM, { wide: 9, narrow: 7, low: -14 })), sleeve: sleeves('white:4.8'), pants: trousers('ink:5'), glove: metal('steel:4.6'), boot: metal('white:4.4'), back: P.chronoPack(), belt: teamPlate, buckle: M.light('tesla'),
    hat: H.ushanka(fur('white:5'), { top: canvas('steel:4.6'), star: M.light('plasma') }), torso: all(A.furCollar(fur('white:5'), 3.6), bombBelt), add: A.onParts('foreL foreR', A.tubeOf('fore', metal('white:5'), -6, -22, 1)),
};
// Terrorist: scarf, sun glasses, vest of dynamite, the switch in his hand.
export const TRST = {
    shirt: jacket('sand:4'), sleeve: sleeves('sand:4', {}, PAINT.armBand()), short: 21, pants: trousers('wood:2.8', {}, PAINT.cargo()), belt: black, boot: leather('wood:2.4'), shaft: 17, tone: 4.6, slim: 0.6, face: { hair: 'ink:3', beard: 'full', heavy: true },
    hair: HAIR.shortHair('ink:3.4', { crown: true }), hat: all(H.headband(canvas(TEAM)), MASK.sunglasses), torso: all(A.scarf(canvas(TEAM), { long: 20 }), bombBelt, W.suspenders(black)), back: P.satchel(canvas('olive:3.4')), weapon: T.detonator, leftHand: open(0.5),
};
// Boris: giant in a black shirt with a red beret, bare arms, radio for the aircraft he calls.
export const BORIS = {
    shirt: jacket('ink:4.6', { folds: 0.7 }, PAINT.band(17, 50, 'wood:3')), short: 9, pants: trousers('olive:3', {}, PAINT.cargo(), PAINT.spots('olive:2', 'wood:2.8')), belt: brown, tone: 5.3, wide: 1.08, deep: 1.05, thick: 1.22, loose: 1.05, shaft: 26, glove: black,
    hat: H.beret(canvas(TEAM), { pin: flat('gold:5') }), hair: all(HAIR.beard('wood:2.6', { long: 4 }), HAIR.shortHair('wood:2.6', { crown: false })), face: { beard: 'full', hair: 'wood:2.6', heavy: true },
    torso: all(A.vest(leather('wood:3'), { from: 17 }), A.chestRig(leather('wood:2.2'), { n: 3, z: 24, high: 11 }), A.bandolier(), W.onBelt(1.75, A.holster()), W.onBelt(-1.7, W.bayonet()), W.onBelt(-2.5, W.grenade()), W.onBelt(2.5, W.grenade())),
    back: P.radio(), weapon: F.carbine, leftHand: open(0.8), add: A.parts(A.onParts('armR', A.tubeOf('arm', canvas(TEAM), -10.6, -16.6, 0.5)), A.onParts('foreL', A.watch())),
};
// Desolator: suit of rubber and lead, mask that glows, cannon with radiation in it.
const suit = 'olive:4.6';
export const DESO = {
    shirt: smooth(suit, {}, PAINT.band(12, 16, 'olive:3.4'), PAINT.band(22, 49, TEAM)), sleeve: sleeves(suit, {}, PAINT.band(-9, 4, 'ink:4.6')), pants: trousers('olive:4.2', {}, PAINT.stripe(TEAM, 4)), boot: rubber('ink:4.6'), glove: rubber('ink:4.6'), shaft: 26, belt: M.hazard({ pitch: 0.8 }), buckle: null, thick: 1.16, loose: 1.16, wide: 1.05, deep: 1.08, tails: { long: 12, flare: 1.2 },
    head: { covered: true }, hat: MASK.gasMask(canvas('olive:5')), collar: null,
    torso: (q, L) => {
        A.vest(teamPlate, { from: 22, to: 49, grow: 1.8 })(q, L);
        q.detail(() => { q.box(13, -5.4, 27, 17.4, 5.4, 41, metal('gun:3.4')); q.box(17.2, -4, 33, 17.9, 4, 39, M.light('acid')); });
        q.fine(() => { for (const y of [-3, 0, 3]) q.rod([17.2, y, 30], [18.2, y, 30], 1, flat(y ? 'red:4.6' : 'gold:5'), { n: 6 }); });
        W.onBelt(1.7, A.radioBox)(q, L);
    },
    back: P.tanks({ mat: M.hazard({ pitch: 1.4 }) }), weapon: BIG.radCannon, leftHand: fist, add: A.parts(A.onParts('armL armR', A.pauldron(teamPlate, 9)), A.onParts('shinL shinR', A.kneePad(rubber('ink:3.6')))),
};
// General in his white uniform: peaked cap, boards on the shoulders, medals, revolver.
export const VLADIMIR = {
    shirt: jacket('cream:4.8', { folds: 0.7 }, PAINT.buttons('gold:5', { rows: 2 }), PAINT.band(-14, -11.6, TEAM)), sleeve: sleeves('cream:4.8', {}, PAINT.band(-6, -3, TEAM)), pants: trousers('cloth:2.2', {}, PAINT.stripe('red:4.4', 3.4)), tails: { long: 14, flare: 1.15 }, belt: brown, belly: 2.4, shaft: 31, tone: 5.6, collar: smooth(TEAM),
    hat: H.peakedCap(canvas('cream:5'), { band: canvas(TEAM) }), hair: HAIR.wreath('steel:5'), face: { hair: 'steel:5', beard: 'moustache', old: 0.8, heavy: true }, torso: all(A.epaulettes(metal('gold:4.6'), flat('gold:5')), A.sash(canvas(TEAM)), A.medals, W.onBelt(1.7, A.holster(brown))), glove: leather('white:5'), weapon: F.revolver, leftHand: open(0.4),
};
