// Everybody who walks, by the image names of the game. Colours: the player's on the trunk or on hats and shoulders, where the
// camera sees it; dark trousers, so that the legs stand out from grass and snow; hats, packs and weapons tell who it is.
import { M, S } from '../lib/kit.mjs';
import { PERSON } from '../lib/rig.mjs';
import { P, TEAM, TEAM_DARK, brass, cloth, copper, flat, fur, gun, gunLight, leather, metal, rubber, skin, uniform, web } from './cloth.mjs';
import { SIZE, hull, person, shell } from './body.mjs';
import * as G from './gear.mjs';
import * as H from './headgear.mjs';
import * as HOLD from './holds.mjs';
import { PARACH } from './parachute.mjs';
import * as W from './weapons.mjs';
import { DUG_IN, LAND, POST, SKY, WATER, movements } from './moves.mjs';

const both = (...list) => (q, L) => list.forEach((fn) => fn(q, L));
const team = cloth(TEAM), teamPlate = metal(TEAM), dark = cloth('cloth:2.5'), black = leather('ink:4'), brown = leather('wood:2.4');
const { FORE, UPPER } = PERSON.lengths;

// ---- pieces of armour in the frames of their parts
const pauldron = (mat, r = 2.3) => (q) => { shell(q.push().move(0, 0, 0.6), [[r, -1.5], [r * 1.04, -0.2], [r * 0.72, 1.4], [0, 1.9]], mat); q.pop(); };
const kneePad = (mat) => (q) => q.detail(() => q.box(1.1, -1.25, -1.6, 2.35, 1.25, 1.1, mat));
const armBand = (mat = team) => (q) => shell(q, [[1.62, -2.6], [1.9, -0.7]], mat);
const watch = (q) => q.detail(() => shell(q, [[1.45, -FORE + 0.2], [1.45, -FORE + 0.9]], gunLight));
const pads = (...parts) => Object.fromEntries(parts.flatMap(([names, fn]) => names.split(' ').map((name) => [name, fn])));

// ---- the ring of sandbags and the shield of dug-in soldiers; hangs on the hips, which stay at the height POST
const dugIn = (fn) => ({ hips: (q, L) => { if (q.state === 'deployed') { q.push().move(0, 0, -POST - 0.1); fn(q, L); q.pop(); } } });
const bag = (q, x, y, z, turn, mat) => q.push().move(x, y, z).rotZ(turn).extrude('y', [[-1.5, 0.8], [-1, 0], [1, 0], [1.5, 0.8], [0.9, 2.3], [-0.9, 2.3]], -2.45, 2.45, mat).pop();
const bags = (q) => {
    const mats = [cloth('sand:4.4'), cloth('sand:3.7'), cloth('sand:4.9')];
    for (const [row, r, n, from, to] of [[0, 9.2, 8, -2.05, 2.05], [1, 9, 7, -1.8, 1.8], [2, 8.8, 4, -0.95, 0.95]]) for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / (n - 1); if (row === 2 && Math.abs(a) < 0.2) continue; bag(q, r * Math.cos(a), r * Math.sin(a), row * 2.1, a, mats[(i * 2 + row) % 3]); }
};
const shield = (q) => {
    q.push().move(7.4, 0, 0).rotY(-0.14);
    q.extrude('x', [[-5.4, 0], [5.4, 0], [6, 3], [5, 9.4], [2.4, 9.4], [1.6, 8], [-1.6, 8], [-2.4, 9.4], [-5, 9.4], [-6, 3]], 0, 1, metal('steel:4.4'));
    q.box(1, -4.4, 4, 1.35, 4.4, 6.2, teamPlate);
    q.detail(() => { q.box(1, -5.4, 0.6, 1.4, 5.4, 1.6, S.hazard); for (const y of [-3.4, 3.4]) q.beam([-0.2, y, 6], [-5, y * 1.2, 0.3], 0.9, 0.9, gunLight); });
    q.pop();
};

const GI = {
    shirt: uniform(TEAM, P.straps('wood:1.8'), P.seam()), sleeve: team, pants: uniform('cloth:2.6', P.pockets(-5)), glove: leather('wood:3.2'), shaft: -2, belt: leather('gold:3.4'),
    hat: both(H.helmet(H.shade('cream:4.8')), H.strap), back: G.pack(), weapon: W.machineGun, torso: G.pouches(), add: { ...dugIn(bags), ...pads(['shinL shinR', kneePad(web)]) },
};
const GGI = {
    ...GI, shirt: uniform('cloth:3', P.straps('ink:3')), hat: both(H.helmet(H.shade('steel:4.6'), { goggles: true }), H.strap), torso: both(G.vest(teamPlate, { z0: 3.4 }), G.pouches({ mat: black })), sleeve: team, back: G.satchel(leather('olive:3.6')),
    weapon: W.launcher({ tube: metal('steel:3.4'), drum: false }), add: { ...dugIn(shield), ...pads(['shinL shinR', kneePad(metal('steel:4'))]) },
};
const CONS = {
    shirt: uniform(TEAM, P.buttons(), P.pockets()), sleeve: uniform(TEAM, P.band(-1.6, 0.2, 'wood:2.6')), coat: uniform(TEAM_DARK, P.seam()), tails: { length: 6.2, wide: 3.9 }, pants: cloth('wood:2'), shaft: -1.2, belt: brown,
    hat: H.ushanka(fur('wood:4.2'), { top: H.shade('wood:2') }), torso: both(G.collar(fur('wood:4')), G.bandolier()), back: G.satchel(cloth('sand:3.2')), weapon: W.drumGun, face: { beard: 'stubble' },
};
const FLAKT = {
    shirt: uniform('wood:3.4', P.straps('ink:3'), P.seam()), sleeve: team, pants: cloth('cloth:2.2'), shaft: -1.6, belt: black, glove: leather('ink:5'),
    hat: both(H.helmet(H.shade('olive:4.4'), { goggles: true }), H.strap), torso: both(G.pouches({ mat: gunLight }), G.collar(team, { high: 1.4 })), back: G.quiverOfBombs, weapon: W.launcher(), add: pads(['armL armR', pauldron(teamPlate, 2.1)]), face: { beard: 'moustache', hair: 'wood:1.4' },
};

// ---- tesla trooper: a walking coil
const steel = metal('steel:3.7'), steelDark = metal('steel:2.5');
const gauntlet = (side) => (q) => {
    shell(q, [[1.5, -1.6], [1.75, 0.6], [0, 1.6]], steelDark);
    shell(q, [[1.7, -5], [2.45, -4.4], [2.45, -1.6], [1.6, -0.9]], steel);
    const winding = (z) => shell(q, [[2.4, z - 0.5], [3.1, z], [2.4, z + 0.5]], copper, { smooth: false });
    winding(-3.6);
    q.detail(() => winding(-2));
    q.ball(0, 0, -5.4, 1.45, M.light('tesla'), { n: 6, rows: 3 });
    q.point(side > 0 ? 'muzzle' : 'muzzle2', 0, 0, -6.4);
};
const SHK = {
    masked: true, k: 1.08, bulk: 1.3, shirt: cloth('ink:5'), sleeve: cloth('ink:5'), pants: cloth('ink:5'), shoe: steelDark, sole: rubber, shaft: -SIZE * 3, belt: steelDark, buckle: M.light('tesla'),
    hat: H.closed(steel, M.light('tesla'), { ears: copper, comb: teamPlate }), back: G.coilPack,
    torso: (q, L) => { G.vest(steel, { z0: 2.4, z1: 8.2, grow: 0.45 })(q, L); q.box(2.2, -2.5, 3.6, 3.6, 2.5, 7.4, teamPlate, { bevel: 0.6 }); q.rod([3.4, 0, 5.4], [3.9, 0, 5.4], 1.25, copper, { n: 8, top: M.light('tesla') }); },
    only: { foreL: gauntlet(-1), foreR: gauntlet(1) },
    add: pads(['armL armR', pauldron(teamPlate, 2.9)], ['thighL thighR', (q) => shell(q, [[2.1, -4.6], [2.6, -0.8]], steel)], ['shinL shinR', (q) => shell(q, [[2.1, -4.8], [2.3, -1.2], [1.8, 0.9]], steel)]),
};

const overall = uniform((x, y, z) => (z < 5.6 && Math.abs(y) < 2.7 ? TEAM : 'cream:4.6'), (o, x, y, z) => { if (Math.abs(Math.abs(y) - 1.7) < 0.55 && z > 5) M.set(o, TEAM); else if (x > 0.8 && Math.abs(y) < 1.2 && z > 3.6 && z < 5) o.tone -= 1.1; });
const ENGINEER = {
    shirt: overall, sleeve: cloth('cream:4.6'), pants: uniform(TEAM, P.pockets(-5)), belt: brown, shoe: leather('wood:3'), shaft: -3.6, glove: leather('gold:3.4'),
    hat: H.hardHat(), torso: (q) => q.detail(() => { q.rod([2.2, 2, 4], [2.6, 2, 6.4], 0.4, gunLight, { n: 4 }); q.box(2.2, 1.4, 3.6, 2.9, 2.6, 5, brown); }), back: G.satchel(cloth('sand:3.4')), weapon: W.toolCase,
    add: { hips: (q) => q.detail(() => { q.box(-1, 2.6, -1.6, 1.4, 3.7, 1.2, brown); q.rod([0.2, 3.2, 0.8], [0.4, 3.3, 3], 0.4, S.steelLight, { n: 4 }); q.box(-1.6, -3.6, -1.4, 0.6, -2.6, 1.2, brown); }), foreL: watch },
};
const ROCK = {
    shirt: uniform('wood:3.2', P.seam(), P.pockets(3.4)), sleeve: uniform('wood:3.2', P.band(3, 4.6, TEAM)), pants: uniform('cream:3.8', P.side(TEAM, 1)), shaft: -0.8, shoe: leather('wood:2'), glove: leather('wood:2'), belt: black,
    hat: H.pilot(), torso: both(G.collar(fur('cream:5')), G.scarf()), back: G.jetPack, weapon: W.autoCannon, k: 1.02,
};
const LUNR = {
    masked: true, shirt: uniform('white:4.8', P.seam()), pants: cloth('white:4.6'), glove: metal('steel:3.4'), shoe: metal('steel:3.6'), shaft: -1.4, belt: teamPlate, bulk: 1.12, k: 1.03,
    hat: H.closed(metal('white:5.2'), M.paint('gold:5', { gloss: 0.9, edge: 0 }), { whip: true }), torso: (q) => { q.box(2, -1.7, 3.4, 3.4, 1.7, 6, teamPlate); q.detail(() => { for (const y of [-0.8, 0.8]) q.box(3.4, y - 0.4, 4.2, 3.6, y + 0.4, 5, M.light('plasma')); }); }, back: G.jetPack, weapon: W.neutronRifle,
    add: pads(['armL armR', pauldron(teamPlate, 2.2)]),
};
const wetsuit = (c, band = TEAM) => uniform(c, P.seam(), P.shoulders(band, 6.3));
const SEAL = {
    shirt: wetsuit('ink:4.6'), sleeve: uniform('ink:4.6', P.band(2.6, 9, TEAM)), pants: uniform('ink:4.4', P.side('steel:3', 0.8)), shoe: rubber, shaft: -2.4, glove: rubber, belt: leather('olive:3.4'),
    hat: H.diver(H.shade('ink:4.4')), torso: G.pouches({ mat: leather('olive:3.6') }), back: G.divePack(), weapon: W.silenced, add: { hips: G.holster(-1), ...pads(['shinL shinR', kneePad(rubber)]) },
};
const SEALA = {
    ...SEAL, shirt: uniform('white:5', P.spots('steel:5'), P.shoulders(TEAM, 6.3)), sleeve: uniform('white:5', P.band(2.6, 9, TEAM)), pants: uniform('white:4.6', P.spots('steel:4.6')), hat: H.diver(H.shade('white:5.4'), { snorkel: false }), back: G.divePack({ mat: metal('white:5') }), belt: leather('steel:3'), torso: G.pouches({ mat: cloth('steel:5') }),
};
const TANY = {
    k: 0.98, bulk: 0.9, wide: 0.92, deep: 0.92, tone: 5.6, face: { hair: 'wood:2', lips: 'red:3.8', lashes: true }, short: true,
    shirt: uniform(TEAM, P.straps('ink:3')), sleeve: skin('skin:5.6'), cuffs: skin('skin:5.6'), glove: leather('ink:4'), pants: uniform('olive:3.2', P.pockets(-5)), belt: leather('gold:3'), shoe: leather('wood:2'), shaft: -1.4,
    hat: H.longHair('wood:3.2', { tail: true }), torso: (q, L) => q.both(() => q.ball(1.7, 1.5, 5.2, 1.25, L.shirt, { n: 6, rows: 3 })), weapon: W.pistol,
    add: { foreL: W.secondPistol, hips: both(G.holster(1), G.holster(-1), G.beltPouches()), ...pads(['shinL shinR', kneePad(black)]) },
};
const CCOMAND = {
    shirt: uniform('ink:4.6', P.straps('steel:3'), P.shoulders(TEAM, 6.6)), sleeve: uniform('ink:4.6', P.band(3, 9, TEAM)), pants: cloth('ink:4.8'), belt: brass, shaft: -1.6, glove: rubber,
    hat: both(H.beret(), H.shortHair('wood:1.6', { fringe: 0 })), face: { beard: 'stubble' }, back: G.chronoPack, torso: G.pouches({ mat: black }), weapon: W.silenced, add: { hips: G.holster(-1), ...pads(['shinL shinR', kneePad(gunLight)]) },
};
const CLEG = {
    masked: true, k: 1.04, bulk: 1.14, shirt: cloth('ink:5'), pants: cloth('ink:5'), glove: metal('white:4.6'), shoe: metal('white:4.4'), shaft: -1, belt: gunLight, buckle: M.light('plasma'),
    hat: H.closed(metal('white:5.2'), M.light('plasma'), { comb: teamPlate }), back: G.chronoPack, torso: (q, L) => { G.vest(metal('white:5'), { z0: 2.6, grow: 0.4 })(q, L); q.box(2.4, -1.5, 4.2, 3.5, 1.5, 6.6, teamPlate, { bevel: 0.5 }); q.box(3.45, -0.7, 4.8, 3.65, 0.7, 6, M.light('plasma')); }, weapon: W.neutronRifle,
    add: pads(['armL armR', pauldron(teamPlate, 2.4)], ['foreL foreR', (q) => shell(q, [[1.7, -3.6], [2, -0.8]], metal('white:5'))], ['thighL thighR', (q) => shell(q, [[2.1, -4.8], [2.5, -1]], metal('white:5'))]),
};
const DESO = {
    masked: true, k: 1.04, bulk: 1.16, shirt: uniform('olive:4.6', P.straps('ink:3'), P.seam()), pants: uniform('olive:4.2', P.side(TEAM, 1)), glove: rubber, shoe: rubber, shaft: -1, belt: S.hazard, buckle: false,
    hat: H.gasMask(H.shade('olive:5'), { eye: M.light('acid') }), torso: (q, L) => { q.box(2, -2.2, 3, 3.4, 2.2, 6.6, teamPlate, { bevel: 0.6 }); q.detail(() => q.box(3.35, -0.9, 4, 3.55, 0.9, 5.6, S.hazard)); }, back: G.tanks({ glow: M.light('acid') }), weapon: W.radCannon,
    add: pads(['armL armR', pauldron(teamPlate, 2.4)], ['shinL shinR', kneePad(rubber)]),
};
const SPY = {
    shirt: uniform('sand:4.6', P.tie(TEAM)), sleeve: cloth('sand:4.6'), coat: uniform('sand:4.2', P.seam()), tails: { length: 8, wide: 4.2 }, pants: cloth('ink:5'), belt: cloth('sand:3', { folds: 0 }), buckle: gunLight, shoe: black,
    hat: both(H.fedora(H.shade(TEAM_DARK), { band: H.shade('ink:4') }), H.shortHair('wood:1.4', { fringe: 0 }), H.sunglasses), torso: G.collar(cloth('sand:4.8'), { high: 1.7 }), weapon: W.pistol,
};
const SNIPE = {
    shirt: uniform('olive:4', P.spots('olive:2.8', 'sand:3.8'), P.straps('wood:1.6')), sleeve: uniform('olive:4', P.spots('olive:2.8', 'sand:3.8'), P.band(3.4, 5, TEAM)), pants: uniform('sand:3.6', P.spots('olive:3', 'wood:3')), shaft: -1.6, belt: web, glove: leather('ink:4'),
    hat: both(H.beret(), H.shortHair('wood:2.6', { fringe: 0 })), torso: G.scarf(), back: G.rucksack(cloth('olive:3.2')), weapon: W.sniperRifle, add: { hips: G.beltPouches(cloth('olive:3')) }, face: { beard: 'moustache', hair: 'wood:2.4' },
};
const VIRUS = {
    k: 0.98, bulk: 0.9, wide: 0.9, deep: 0.92, shirt: uniform('violet:3', P.shoulders(TEAM, 6.4), P.seam()), sleeve: uniform('violet:3', P.band(3, 9, TEAM)), pants: cloth('violet:2.4'), belt: teamPlate, glove: rubber, shoe: rubber, shaft: -0.6,
    hat: both(H.longHair('ink:4', { length: 2 }), (q) => { q.rod([1.6, 0, 1.2], [3.5, 0, 0.7], 1.15, gunLight, { n: 6 }); for (const y of [-1.05, 1.05]) q.rod([1.9, y, 2.7], [2.95, y, 2.6], 0.95, gun, { n: 6, top: M.light('acid') }); }), torso: (q, L) => q.both(() => q.ball(1.7, 1.5, 5.2, 1.2, L.shirt, { n: 6, rows: 3 })), back: G.tanks({ mat: metal('violet:3'), glow: M.light('acid') }), weapon: W.dartGun,
};

// ---- psychics
const implant = (mat = metal('steel:4.6')) => (q) => { q.box(-2.7, -0.8, 3.4, 0.6, 0.8, 5.35, mat); q.detail(() => { q.both(() => { q.pipe([[-0.6, 0.8, 5.2], [-0.4, 2.3, 4.4], [-1.4, 2.7, 1.6]], 0.42, copper, { n: 4 }); q.box(-0.9, 2.2, 1.6, 0.7, 2.75, 3, mat); }); q.box(-0.5, -0.45, 5.3, 0.3, 0.45, 5.6, M.light('hot')); }); };
const YURI = {
    k: 1.03, bald: true, tone: 5.2, face: { beard: 'goatee', hair: 'ink:4', brows: true }, shirt: uniform('ink:4.4', P.opening(TEAM, 1.1), P.buttons('gold:5')), sleeve: uniform('ink:4.4', P.band(-2, -0.4, TEAM)), coat: uniform('ink:4', P.opening('red:2.4', 1.3)), tails: { length: 9.4, wide: 4.7 }, pants: cloth('ink:5'), belt: brass, shoe: black, shaft: -1,
    hat: implant(), torso: both(G.collar(cloth(TEAM), { high: 3, wide: 3 }), G.epaulettes()),
};
const YURIPR = {
    ...YURI, k: 1.1, shirt: uniform('violet:3.4', P.opening('gold:4', 0.7), P.shoulders(TEAM, 6.6)), sleeve: uniform('violet:3.4', P.band(-2, 0, 'gold:4.4')), coat: uniform('violet:2.8', P.opening('gold:3.8', 0.8), P.band(-9, -7.6, 'gold:4.2')), tails: { length: 10.6, wide: 5.4 }, hat: implant(metal('gold:4.6')),
    torso: both(G.collar(metal('gold:4.2'), { high: 3.8, wide: 3.4 }), G.epaulettes(teamPlate), (q) => q.ball(2.7, 0, 5.6, 0.85, M.light('plasma'), { n: 6, rows: 3 })), face: { beard: 'goatee', hair: 'ink:4', brows: true, eyes: 'red:4' },
};
const PTROOP = {
    bald: true, tone: 5, face: { hair: 'wood:1.4', beard: 'stubble' }, shirt: uniform('violet:3', P.straps('ink:3'), P.pockets()), sleeve: uniform('violet:3', P.band(3.2, 5.6, TEAM)), pants: cloth('ink:4.8'), belt: teamPlate, shaft: -1.4, glove: black,
    hat: both(implant(), (q) => shell(q, [[2.62, 2.9], [2.56, 3.8]], teamPlate, { n: 8 })), torso: both(G.collar(team, { high: 2 }), G.vest(metal('steel:3.2'), { z0: 3.6, z1: 6.6 })), back: G.tanks({ mat: metal('violet:3.4'), glow: M.light('plasma') }),
};
const INIT = {
    bald: true, tone: 4.6, face: { hair: 'ink:3', paint: (o, a, h) => { if (Math.abs(a) < 0.14 && h > 3) M.set(o, TEAM); } }, shirt: uniform(TEAM, P.opening('violet:2.4', 0.8)), sleeve: uniform('violet:3.2', P.band(-2, -0.6, TEAM)), coat: cloth('violet:2.8'), tails: { length: 8.6, wide: 4.4 }, pants: cloth('ink:5'), belt: brass, shoe: leather('wood:2.4'),
    torso: G.collar(team, { high: 1.6 }), weapon: (q) => { q.ball(0.2, 0, 0.9, 1.5, M.light('fire'), { n: 6, rows: 4 }); q.lathe(0.2, 0, [[0.9, 1.6], [0, 4]], M.light('hot'), { n: 5, open: true, bottom: null }); q.point('muzzle', 0.6, 0, 1); },
};

// ---- men with bombs
const IVAN = {
    k: 1.02, bulk: 1.12, belly: 1.4, tone: 5.7, shirt: uniform('wood:3.6', P.opening(TEAM, 1.6)), sleeve: cloth('wood:3.6'), coat: uniform('wood:3', P.seam()), tails: { length: 5, wide: 4.4, top: 3.4 }, pants: cloth('cloth:2.4'), belt: black, buckle: brass, shaft: -1, face: { hair: 'orange:2.8' },
    hat: both(H.ushanka(fur('steel:3'), { top: H.shade('ink:4'), star: brass }), H.beardFull('orange:3')), torso: G.sticks(5), back: G.quiverOfBombs, weapon: W.dynamite,
};
const CIVAN = {
    ...IVAN, shirt: uniform('white:4.8', P.opening(TEAM, 1.6)), sleeve: uniform('white:4.8', P.band(3, 5, TEAM)), coat: undefined, pants: cloth('ink:5'), glove: metal('white:4.6'), back: G.chronoPack, belt: teamPlate, hat: both(H.ushanka(fur('white:5'), { star: M.light('plasma') }), H.beardFull('orange:3')),
};
const TRST = {
    bulk: 0.96, tone: 4.4, shirt: uniform('sand:4', P.straps('ink:3')), sleeve: cloth('sand:4'), pants: cloth('wood:2.8'), belt: black, shoe: leather('wood:2'), short: true, glove: skin('skin:4.4'), face: { hair: 'ink:3', beard: 'moustache' },
    hat: both(H.headband(H.shade(TEAM)), H.shortHair('ink:4', { fringe: 0 }), H.sunglasses), torso: both(G.sticks(5), G.scarf()), weapon: W.detonator, back: G.quiverOfBombs, add: pads(['armL armR', armBand()]),
};
const BORIS = {
    k: 1.08, bulk: 1.2, tone: 5.2, face: { beard: 'full', hair: 'wood:2.2' }, shirt: uniform('ink:5', P.straps('wood:2.4')), short: true, sleeve: skin('skin:5.2'), cuffs: skin('skin:5.2'), pants: uniform('olive:3', P.pockets(-5)), belt: brass, shaft: -1, glove: black,
    hat: both(H.beret(H.shade(TEAM), { pin: flat('gold:5') }), H.beardFull('wood:2.4')), torso: both(G.vest(leather('wood:3'), { z0: 3.6, z1: 8 }), G.bandolier()), back: G.radio, weapon: W.drumGun, add: { hips: G.holster(1), ...pads(['armL armR', armBand()]) },
};
const muscle = (tone) => uniform(`skin:${tone}`, (o, x, y, z) => { if (x > 0.4 && Math.abs(y) < 0.3 && z < 6.4) o.tone -= 1; if (x > 0.4 && Math.abs(z - 5) < 0.35) o.tone -= 1; });
const BRUTE = {
    k: 1.16, bulk: 1.55, wide: 0.94, tone: 3.4, bald: true, ears: false, face: { hair: 'ink:3', lips: 'ink:3', paint: (o, a, h) => { if (h > 3.6) M.set(o, 'steel:3.6'); } }, shirt: muscle(3.4), sleeve: skin('skin:3.4'), cuffs: metal('steel:3.6'), glove: metal('steel:4.6'), pants: cloth('violet:2.4'), belt: teamPlate, shaft: -2, shoe: metal('steel:3'),
    torso: (q, L) => { q.beam([2.7, -3.6, 7], [2.6, 3.4, 2.4], 1.4, 0.7, black); G.collar(metal('steel:3.6'), { high: 1.4, wide: 3 })(q, L); }, back: G.tanks({ mat: metal('violet:3'), glow: M.light('acid') }), add: pads(['armL armR', pauldron(teamPlate, 2.9)]),
};
const SLAV = {
    bulk: 0.92, tone: 4, short: true, shirt: uniform('sand:3.4', P.opening('skin:4', 0.9)), sleeve: cloth('sand:3.4'), pants: cloth('wood:3'), shorts: true, shoe: skin('skin:3.8'), belt: web, buckle: false, face: { hair: 'ink:3', beard: 'stubble' },
    hat: both(H.shortHair('ink:4'), H.headband(H.shade(TEAM))), back: G.satchel(cloth('wood:3.4')), weapon: (q) => { q.rod([-4.6, 0, 0], [7.4, 0, 0], 0.55, leather('wood:4.4'), { n: 5 }); q.extrude('z', [[7, -0.9], [8, -1.8], [11.6, -1.5], [12.6, 0], [11.6, 1.5], [8, 1.8], [7, 0.9]], -0.35, 0.35, metal('steel:4.6')); },
};

// ---- officers and gentlemen
const VLADIMIR = {
    k: 1.03, bulk: 1.08, belly: 0.5, shirt: uniform('cream:4.8', P.buttons(), P.pockets(), P.shoulders(TEAM, 7)), sleeve: uniform('cream:4.8', P.band(-1.8, -0.6, TEAM)), coat: uniform('cream:4.4', P.seam()), tails: { length: 4, wide: 3.7 }, pants: uniform('cloth:2.2', P.side('red:4', 1)), belt: brown, shaft: -0.4, shoe: black, glove: leather('white:5'),
    hat: both(H.peakedCap(H.shade('cream:5')), H.fringeOfHair('steel:5')), torso: both(G.epaulettes(), G.medals), weapon: W.revolver, face: { hair: 'steel:5', beard: 'moustache' },
};
const PENTGEN = {
    k: 1.02, bulk: 1.05, shirt: uniform('conifer:3.4', P.tie('ink:3'), P.pockets(3.4)), sleeve: uniform('conifer:3.4', P.band(-1.8, -0.8, 'gold:4.4')), coat: uniform('conifer:3', P.seam()), tails: { length: 3.6, wide: 3.5 }, pants: uniform('conifer:2.6', P.side('gold:3.6', 0.8)), belt: black, shoe: black,
    hat: both(H.peakedCap(H.shade('conifer:3.6')), H.fringeOfHair('steel:5')), torso: both(G.medals, G.epaulettes()), weapon: W.revolver, face: { hair: 'steel:5' },
};
const suit = (c, tie) => ({ shirt: uniform(c, P.tie(tie)), sleeve: uniform(c, P.band(-1.7, -1, 'white:5.4')), coat: uniform(c, P.seam()), tails: { length: 3.4, wide: 3.4 }, pants: cloth(c), belt: undefined, shoe: black });
const PRES = { ...suit('cloth:2.4', 'red:4.4'), k: 1.02, hat: H.shortHair('steel:5.4'), face: { hair: 'steel:4.6' }, add: { chest: (q) => q.detail(() => q.box(2.2, -2.2, 4.6, 2.75, -1.4, 5.3, flat('red:5'))) } };
const SSRV = { ...suit('ink:4.4', 'ink:2'), k: 1.04, bulk: 1.12, hat: both(H.shortHair('wood:2'), H.sunglasses), weapon: W.silenced, add: { head: (q) => q.detail(() => q.pipe([[0, -2.7, 2], [-0.6, -2.9, 0.6], [-1.4, -2, -0.6]], 0.36, flat('white:6'), { n: 4 })) } };

// ---- everybody else
const bust = (q, L) => q.both(() => q.ball(1.6, 1.4, 5.2, 1.15, L.shirt, { n: 6, rows: 3 }));
const woman = { k: 0.95, bulk: 0.86, wide: 0.92, deep: 0.9, tone: 5.8, face: { hair: 'wood:2', lips: 'red:4', lashes: true }, torso: bust, belt: undefined };
const CIV1 = { ...woman, shirt: uniform('teal:4.4', P.flowers('white:5.6')), short: true, sleeve: cloth('teal:4.4'), glove: skin('skin:5.8'), coat: uniform('teal:4.2', P.flowers('white:5.6')), tails: { length: 6.4, wide: 4.2, slim: 0.95 }, pants: skin('skin:5.8'), shoe: leather('red:3.6'), belt: leather('white:5'), buckle: false, hat: H.longHair('wood:3.4', { length: 3.4 }), weapon: W.handbag(leather('red:3.6')) };
const CIV2 = { bulk: 0.94, shirt: uniform('red:4', P.checks('ink:4'), P.opening('white:5', 0.7)), sleeve: uniform('red:4', P.checks('ink:4')), pants: cloth('cloth:3.4'), belt: brown, shoe: leather('sand:4'), hat: both(H.cap(H.shade('cloth:3.4')), H.shortHair('wood:2.4', { fringe: 0 })), face: { hair: 'wood:2.4', beard: 'stubble' } };
const CIV3 = { shirt: uniform('white:5', P.tie('teal:3', 'steel:5.4'), P.pockets(3.6)), sleeve: cloth('white:5'), coat: uniform('white:4.7', P.seam()), tails: { length: 7.4, wide: 4 }, pants: cloth('cloth:2.6'), belt: undefined, shoe: black, bulk: 0.95, hat: both(H.fringeOfHair('wood:4'), H.spectacles), bald: true, face: { hair: 'wood:3.6' }, weapon: W.clipboard, torso: (q) => q.detail(() => q.box(2.2, -2.3, 4.8, 2.9, -1.5, 6.2, flat('gold:5'))) };
const jeans = uniform('cloth:3.2', P.side('cloth:4.2', 0.4)), boots = { shoe: leather('wood:3'), shaft: -2.2, belt: brown, buckle: brass };
const CIVA = { ...boots, shirt: uniform('red:4', P.checks('cream:4.4', 1.8)), sleeve: uniform('red:4', P.checks('cream:4.4', 1.8)), pants: jeans, hat: both(H.cowboyHat(H.shade('wood:4.4'), { band: leather('ink:4') }), H.shortHair('wood:2', { fringe: 0 })), weapon: W.revolver, add: { hips: G.holster(-1) }, torso: G.scarf(cloth('gold:4.4')) };
const CIVB = { ...boots, k: 1.02, bulk: 1.1, belly: 0.8, shirt: uniform('cream:4.6', P.seam()), sleeve: cloth('cream:4.6'), pants: cloth('wood:2.6'), hat: both(H.cowboyHat(H.shade('ink:4.6'), { band: flat('gold:4.6') }), H.shortHair('steel:4.6', { fringe: 0 })), torso: G.vest(leather('wood:2.8'), { z0: 3, z1: 7.4 }), weapon: W.revolver, add: { hips: G.holster(1) }, face: { hair: 'steel:5', beard: 'moustache' } };
const CIVC = { ...boots, shirt: uniform('timber:4.4', P.stripes('timber:3', 3.2), P.opening('teal:4', 0.9)), sleeve: cloth('timber:4.4'), pants: jeans, hat: both(H.cowboyHat(H.shade('cream:5.2'), { band: flat('red:4') }), H.shortHair('wood:4.4', { fringe: 0 })), weapon: W.revolver, add: { hips: G.holster(-1) }, face: { hair: 'wood:3.6', beard: 'stubble' } };
const CIVBBP = { shirt: uniform('white:5.4', P.pins('cloth:3.6', 1.5), P.opening('white:5.8', 0.5)), short: true, sleeve: cloth('cloth:3.4'), glove: leather('wood:3.4'), pants: uniform('white:5', P.pins('cloth:3.6', 1.5), P.band(-12, -8, 'cloth:3.4')), belt: leather('cloth:2.4'), shoe: black, hat: both(H.cap(H.shade('cloth:3.4'), { visor: H.shade('red:4') }), H.shortHair('wood:2', { fringe: 0 })), weapon: W.bat };
const CIVBFM = { k: 1.02, bulk: 1.16, belly: 2.6, tone: 6, shirt: uniform('skin:6', (o, x, y, z) => { if (x > 0 && Math.abs(y) < 0.4 && Math.abs(z - 2.6) < 0.4) o.tone -= 2; }), short: true, sleeve: skin('skin:6'), pants: uniform('teal:3.4', P.flowers('white:5.6', 'gold:4.6')), shorts: true, belt: undefined, coat: undefined, shoe: skin('skin:5.6'), hat: both(H.strawHat(undefined, { band: flat('red:4') }), H.sunglasses), weapon: W.drink, torso: (q) => { q.push().move(0, 0, 8.4); shell(q, [[2.9, -0.7], [2.3, 0.4]], cloth('white:5.6')); q.box(1.4, 1.2, -5, 3.4, 2.6, -0.2, cloth('white:5.4')); q.pop(); } };
const CIVBF = { ...woman, tone: 5.4, shirt: uniform('red:4.4', P.flowers('white:5.6'), P.band(1, 3.6, 'skin:5.4'), P.band(7, 10, 'skin:5.4')), short: true, sleeve: skin('skin:5.4'), glove: skin('skin:5.4'), pants: skin('skin:5.4'), coat: uniform('gold:4.8', P.flowers('red:4')), tails: { length: 5, wide: 3.6, slim: 0.95 }, shoe: skin('skin:5'), hat: both(H.longHair('gold:4.4', { length: 4 }), H.strawHat(cloth('white:5.4', { casts: false }), { band: flat('red:4.4'), wide: 4.4 })), face: { hair: 'gold:3.6', lips: 'red:4', lashes: true }, weapon: W.handbag(cloth('blossom:4')) };
const CIVBTM = { bulk: 0.88, tone: 5, shirt: uniform('teal:4.6', P.flowers('gold:5', 'white:5.6'), P.opening('skin:5', 0.9)), short: true, sleeve: uniform('teal:4.6', P.flowers('gold:5')), pants: cloth('cream:4.6'), shorts: true, belt: undefined, shoe: leather('wood:3.4'), hat: both(H.shortHair('gold:4', { fringe: 0.4 }), H.sunglasses), weapon: W.camera, face: { hair: 'gold:3.4' } };
const puffer = (c, trim = c) => uniform(c, P.stripes(trim, 1.7), P.seam());
const CIVSFM = { k: 1.02, bulk: 1.2, belly: 2, tone: 5.8, shirt: puffer('orange:4.2', 'orange:3'), pants: cloth('cloth:2.6'), glove: cloth('red:4'), belt: undefined, shoe: leather('wood:2.4'), shaft: -1.6, hat: H.bobbleHat(cloth('red:4.2')), torso: G.scarf(cloth('white:5')), face: { hair: 'wood:3.2', beard: 'moustache' } };
const CIVSF = { ...woman, shirt: uniform('violet:3.8', P.buttons('gold:5')), coat: uniform('violet:3.6', P.seam(), P.band(-9, -7, 'white:5')), tails: { length: 8, wide: 4.4 }, pants: cloth('ink:5'), glove: cloth('white:5'), shoe: leather('wood:2'), shaft: -1.6, hat: both(H.longHair('orange:3.4', { length: 2 }), H.ushanka(fur('white:5.2'), { top: H.shade('white:5'), star: flat('white:5') })), torso: both(bust, G.collar(fur('white:5.2'))), weapon: W.handbag(leather('ink:4')) };
const CIVSTM = { bulk: 0.96, shirt: puffer('cloth:4', 'cloth:3'), pants: cloth('ink:5'), glove: black, belt: undefined, shoe: leather('wood:3'), shaft: -1.8, hat: H.bobbleHat(cloth('gold:4.4'), { ball: fur('gold:5'), rim: cloth('gold:3.6') }), torso: G.scarf(cloth('red:4')), back: G.rucksack(cloth('red:3.6')), face: { hair: 'wood:2' } };
const HANDLER = { shirt: uniform('sand:4.2', P.pockets(), P.seam()), sleeve: uniform('sand:4.2', P.band(3, 5, TEAM)), pants: cloth('wood:2.6'), belt: black, shaft: -1, hat: both(H.cap(H.shade(TEAM), { pin: brass }), H.shortHair('wood:2', { fringe: 0 })), torso: G.vest(leather('wood:3.4'), { z0: 3, z1: 6.8 }), weapon: (q) => { q.torus(0, 0, 0, 1.1, 0.35, brown, { n: 6 }); q.pipe([[0.8, 0, -0.6], [5, 0, -4], [11, 0, -5]], 0.32, brown, { n: 4 }); }, add: { foreL: (q) => shell(q, [[1.9, -4], [2.3, -2.6], [2.1, -0.4], [1.6, 0.6]], cloth('sand:3.2')) } };

// ---- what fire and lightning leave: put in the place of the living while he dies
const bone = M.light('tesla'), marrow = flat('ink:3');
const ribs = (q) => { q.rod([-1.2, 0, 0], [-1, 0, 8], 0.6, bone, { n: 4 }); for (const z of [2.6, 4.2, 5.8, 7.2]) q.push().move(0, 0, z - 1.2).lathe(0, 0, [[2.5, -0.35], [2.7, 0], [2.5, 0.35]], bone, { n: 7, open: true, bottom: null }).pop(); q.lathe(0, 0, [[1.9, 0.6], [2, 6]], marrow, { n: 6, open: true, bottom: null }); };
const boneOf = (l, r = 0.65) => (q) => { shell(q, [[1.35, -l], [1.45, 0]], marrow, { n: 5 }); q.rod([1.2, 0, -l + 0.5], [1.2, 0, 0], r, bone, { n: 4 }); q.rod([-1.2, 0, -l + 0.5], [-1.2, 0, 0], r, bone, { n: 4 }); q.ball(0, 0, 0, 1.6, bone, { n: 5, rows: 3 }); };
const SKELETON = {
    shirt: marrow, only: {
        hips: (q) => { hull(q, [[2.2, 1.5, -1.4], [2.8, 1.8, 0.4], [1.2, 1.2, 1.6]], bone); }, chest: ribs, gear: () => {}, weapon: () => {},
        head: (q) => { q.ball(0, 0, 2.7, 2.55, bone, { n: 8, rows: 5 }); q.box(0.8, -1.2, -0.4, 2.5, 1.2, 1.1, bone); for (const y of [-1, 1]) q.box(2, y - 0.6, 2, 2.75, y + 0.6, 3.3, marrow); q.box(2.1, -1, 0.95, 2.6, 1, 1.25, marrow); },
        armL: boneOf(UPPER), armR: boneOf(UPPER), foreL: boneOf(FORE), foreR: boneOf(FORE), thighL: boneOf(5.9), thighR: boneOf(5.9), shinL: boneOf(5.9), shinR: boneOf(5.9), footL: (q) => q.box(-1.2, -0.9, -0.9, 2.8, 0.9, 0.3, bone), footR: (q) => q.box(-1.2, -0.9, -0.9, 2.8, 0.9, 0.3, bone),
    },
};
const soot = M.make((o, s, t, w, h, X, Y, Z) => { M.set(o, 'soot:3'); const n = Math.sin(X * 2.1 + Z) * Math.sin(Y * 2.3 - Z * 1.4); o.tone += n * 1.4; if (n > 0.72) o.index = 249; }, { kind: 'none', edge: 0.5 });
const CHARRED = { shirt: soot, pants: soot, skin: soot, glove: soot, shoe: soot, belt: undefined, bald: true, ears: false, bulk: 0.9, only: { head: (q) => { shell(q, [[1.2, -1.3], [1.2, 0.8]], soot, { n: 5 }); q.ball(0, 0, 2.6, 2.4, soot, { n: 8, rows: 5 }); for (const y of [-0.95, 0.95]) q.box(1.9, y - 0.45, 2.1, 2.5, y + 0.45, 2.9, M.light('hot')); } } };

// ---- rigs: one skeleton, a set of movements for every way of holding things and every size
const { RIFLE, SMG, PISTOL, DUELLIST, TWIN, LAUNCHER, FISTS, CASE, BARE, LADY, BIG, BATTER, MIND, BOMB, FANATIC, HIP, FLYER, SNIPER } = HOLD;
const DEATHS2 = ['Die1_2', 'Die1_3', 'Die2_2'], SHORT = LAND.filter((name) => !DEATHS2.includes(name)), PEACE = SHORT.filter((name) => !['Paradrop'].includes(name));
const RIGS = {
    human: [RIFLE, [...LAND, ...WATER, ...SKY, ...DUG_IN]], human_smg: [SMG, SHORT], human_pistol: [PISTOL, SHORT], human_duel: [DUELLIST, PEACE], human_twin: [TWIN, [...SHORT, ...WATER]], human_launcher: [LAUNCHER, [...SHORT, ...DUG_IN]],
    human_fists: [FISTS, SHORT, SHK], human_brute: [{ ...FISTS, idle: ['flex', 'clang'] }, SHORT, BRUTE], human_case: [CASE, SHORT], human_bare: [BARE, PEACE], human_lady: [LADY, PEACE], human_big: [BIG, PEACE, { bulk: 1.16 }], human_bat: [BATTER, PEACE],
    human_mind: [MIND, [...SHORT, ...DUG_IN]], human_bomb: [BOMB, [...SHORT, ...DUG_IN], { bulk: 1.12 }], human_fanatic: [FANATIC, [...SHORT, ...DUG_IN]], human_hip: [HIP, [...SHORT, ...DUG_IN], DESO], human_flyer: [FLYER, [...SHORT, ...SKY]], human_sniper: [SNIPER, [...SHORT, ...DUG_IN]],
};
const LOOKS = {
    human: { GI, SEAL, SEALA, CLEG, CCOMAND, SSRV, SKELETON, CHARRED }, human_smg: { CONS, BORIS }, human_launcher: { FLAKT, GGI }, human_fists: { SHK }, human_brute: { BRUTE }, human_case: { ENGINEER, SLAV }, human_flyer: { ROCK, LUNR }, human_sniper: { SNIPE, VIRUS },
    human_twin: { TANY }, human_pistol: { SPY }, human_duel: { VLADIMIR, PENTGEN, CIVA, CIVB, CIVC }, human_mind: { YURI, YURIPR, PTROOP, INIT }, human_bomb: { IVAN, CIVAN }, human_fanatic: { TRST }, human_hip: { DESO },
    human_lady: { CIV1, CIVBF, CIVSF }, human_bare: { PRES, CIV2, CIV3, CIVBTM, CIVSTM, HANDLER }, human_big: { CIVBFM, CIVSFM }, human_bat: { CIVBBP },
};
const sizeOf = ({ k = 1, bulk = 1 } = {}) => ({ k: SIZE * k, bulk });
export const rigs = Object.fromEntries(Object.entries(RIGS).map(([name, [hold, names, size]]) => [name, { parts: PERSON.parts, clips: movements(hold, names, sizeOf(size)) }]));
export const models = { ...Object.fromEntries(Object.entries(LOOKS).flatMap(([rig, looks]) => Object.entries(looks).map(([name, look]) => [name, { kind: 'person', rig, ...(['GI', 'GGI'].includes(name) && { states: ['deployed'] }), build: person(look) }]))), PARACH };
