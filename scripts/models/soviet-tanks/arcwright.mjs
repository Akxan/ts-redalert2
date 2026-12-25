// Tesla tank of the red side in the scale of life: 6 x 3.3 x 2.9 m. A light hull carries a wound coil on trunnions instead of a gun. Units of 12.5 cm.
// Way of the current: transformer behind, over porcelain and cables to the brushes, through the slip rings into the turntable, tubes and coil; the capacitors on
// the fenders hold the charge. Two men: the driver in the bow, the operator in the armoured box beside his coil.
import { circle } from '../lib/Model.mjs';
import { G, M, S, facing, lod, small } from '../lib/gear.mjs';
import { bent, breach, scar } from '../lib/wreck.mjs';
import { BRASS, COPPER, PORCELAIN, RIGHT, RING, SLIP_RINGS, WINDING, feeder, insulator, polishedRing, sparks, tube } from './currents.mjs';

const SIDE = 7.6, EDGE = 12.9, SHELF = 9.8, DECK = 11.2, MIDDLE = -1, PLATE = 13.5;
const TRACK = { x0: -22.6, x1: 22.2, y: 10.2, w: 4.2, h: 8.6 };
const NOSE = [21.4, 7.4], BROW = [13.4, DECK], CHIN = [20.4, 5], STERN = [-21.8, 9.4], HEEL = [-21.2, 5];
/** Trunnions of the coil, how far it leans back at rest, and its polished ring: place on the axis, radius, thickness. */
const AXIS = [MIDDLE + 0.4, 18.2], LEAN = 0.36, TORUS = [16.4, 4.2, 1.45];
const onCoil = (u, v, w) => [AXIS[0] + u * Math.cos(LEAN) - v * Math.sin(LEAN), w, AXIS[1] + u * Math.sin(LEAN) + v * Math.cos(LEAN)];
const isWreck = (m) => m.state === 'wreck';

const FIN = M.make((o, s) => { const v = M.mod(s, 0.84); M.set(o, v < 0.42 ? 'ink:2' : v < 0.56 ? 'steel:5' : 'steel:3.6'); }, { edge: 0.3, kind: 'metal', surface: 'none' });
const RIBS = M.make((o, s, t) => M.set(o, M.mod(t, 0.5) < 0.2 ? 'gun:2' : 'gun:5'), { edge: 0.3, kind: 'metal', surface: 'none' }), TEETH = M.make((o, s, t, w) => M.set(o, M.mod(w > 1 ? s : t, 0.5) < 0.22 ? 'ink:2' : 'steel:5.6'), { edge: 0, kind: 'metal', surface: 'none' });
const TANK = M.paint('steel:3.6', { surface: 'cast' }), CASE = M.paint('olive:3.8'), FLOOR = M.paint('steel:3.4', { surface: 'tread' });
const POLE = M.make((o, s, t) => M.set(o, t > 6.4 && t < 7 ? 'red:4' : 'gold:4.8'), { edge: 0.4, kind: 'wood', surface: 'none' }), GLOVE = M.paint('orange:4.4', { edge: 0.8, kind: 'none', surface: 'rubber' });
const OIL = M.make((o, s, t, w, h, X, Y) => { if (Math.sin(X * 1.7) * 0.4 + Math.sin(Y * 2.3 + X) * 0.4 > 0.42) o.index = 0; else M.set(o, 'ink:2.2'); }, { cut: true, edge: 0, kind: 'none', surface: 'none' });
/** Rim of the turntable with a line every ten degrees. */
const DIAL = M.make((o, s, t, w, h, X, Y) => { const a = Math.atan2(Y, X - MIDDLE) / (Math.PI / 18), i = Math.round(a), r = Math.hypot(X - MIDDLE, Y); M.set(o, Math.abs(a - i) * r * 0.1745 < 0.09 && r > (i % 3 ? 8.05 : 7.6) ? 'ink:5' : 'cream:4.9'); }, { edge: 0.6, place: true });
const RINGED = M.make((o, s, t, w, h, X, Y, Z) => { const r = Math.hypot(...[0, 1, 2].map((i) => [X, Y, Z][i] - onCoil(TORUS[0], 0, 0)[i])); M.set(o, M.mod(r, 0.5) < 0.14 ? 'copper:3' : 'terracotta:4.6'); }, { edge: 0, kind: 'metal', gloss: 1, surface: 'none', place: true });
const CHROME = polishedRing(onCoil(TORUS[0], 0, 0), [Math.cos(LEAN), 0, Math.sin(LEAN)], TORUS[1]);

// ---------------------------------------------------------------- hull
function hull(m) {
    m.part('body', { parent: null });
    m.extrude('y', [[-19.6, 3.5], [16.4, 3.5], CHIN, NOSE, BROW, [-20.8, DECK], STERN, HEEL], -SIDE, SIDE, S.armour, { sides: [S.armourDark, S.armourDark, S.armourDark, S.armour, S.armour, S.armour, S.armourDark, S.armourDark] });
    small(m, () => m.level(() => m.lathe(MIDDLE, 0, [[9.2, DECK - 0.1], [8.3, DECK + 0.3]], S.fitting, { n: 14, ...RING }), () => m.lathe(MIDDLE, 0, [[9.3, DECK - 0.1], [9.1, DECK + 0.3], [8.3, DECK + 0.34]], S.fitting, { n: 26, ...RING })));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 8.2, 18).map(([x, y]) => [x, y, DECK + 0.05]), [0, 0, 1], S.gloom);
    m.both((s) => { fender(m, s); front(m, s); G.seam(m, [[-20.7, SIDE + 0.02, DECK - 0.04], [13.4, SIDE + 0.02, DECK - 0.04], [21.3, SIDE + 0.02, NOSE[1]], [20.4, SIDE + 0.02, 5.1]]); });
    G.seam(m, [[NOSE[0], -7.5, NOSE[1]], [NOSE[0], 7.5, NOSE[1]]]); G.seam(m, [[BROW[0], -7.5, DECK], [BROW[0], 7.5, DECK]]);
    stern(m);
}
// Sheet above the belt with red flaps bolted on; behind on it the capacitors, in front lamp, box and the tools of an electrician.
function fender(m, s) {
    const sheet = { y0: SIDE, y1: EDGE, z: SHELF }, flap = { ...sheet, y1: EDGE + 0.1, z: SHELF + 0.07, ribs: 0, mat: S.team }, off = m.damaged && s < 0;
    bent(m, isWreck(m) ? 0.5 : 0, () => {
        G.fender(m, { ...sheet, x0: -19.6, x1: 15, front: 0, rear: 0, ribs: 3, brackets: 4 });
        G.fender(m, { ...flap, x0: -20, x1: -19.2, front: 0, rear: 2.9, drop: 1.8, brackets: 0 });
        if (!off) G.fender(m, { ...flap, x0: 14.6, x1: 17.4, front: 4.6, rear: 0, drop: 2.4, brackets: 1 });
    }, { seed: s + 2 });
    if (!off && !isWreck(m)) G.headlamp(m, 14, 10.6, SHELF + 1.6, 0.84, { broken: m.damaged });
    capacitors(m, s);
    if (s < 0) G.stowage(m, 3.8, 8.9, SHELF, 11.4, 12.4, SHELF + 1.7, { lids: 2, ajar: m.damaged ? [0, 1.9] : [] });
    else if (!isWreck(m)) electrician(m);
}
/** Long hook on an insulated pole and a cable rolled up: nobody touches this machine with his hands. */
function electrician(m) {
    const z = SHELF + 0.44;
    if (!m.damaged) small(m, () => {
        m.push().move(1, 12.1, z).rotY(RIGHT);
        m.round(0.3, (n) => m.lathe(0, 0, [[0.17, 0], [0.17, 12]], POLE, { n: Math.max(4, n), bottom: POLE, top: POLE }));
        m.pop();
        m.pipe([[12.7, 12.1, z], [13.4, 12.1, z], [13.8, 11.7, z], [13.4, 11.2, z]], 0.11, BRASS, { n: 4 });
        for (const x of [2.8, 11]) m.box(x - 0.16, 11.8, SHELF, x + 0.16, 12.4, SHELF + 0.72, S.fitting);
    });
    small(m, () => { for (const [q, up] of [[1.55, 0.3], [1.4, 0.82]]) m.level(() => m.torus(6.4, 9.9, SHELF + up, q, 0.3, S.black, { n: 9, k: 3 }), () => m.torus(6.4, 9.9, SHELF + up, q, 0.28, S.black, { n: 14, k: 4 })); m.box(6.1, 8.2, SHELF, 6.7, 11.6, SHELF + 0.2, S.strap); });
}
// Three cans in a tray, held by a bar, joined by a rail of copper. One bursts, one is torn off, all are open when they have burnt.
function capacitors(m, s) {
    const y = 10.55, r = 1.5, top = SHELF + 4.3, places = [-18, -14.7, -11.4], hurt = (i) => m.damaged && (isWreck(m) ? 'burst' : s > 0 ? i === 0 && 'burst' : i === 2 && 'gone');
    m.core(() => m.box(-19.6, y - r, SHELF, -9.8, y + r, top, CASE));
    small(m, () => { m.box(-19.9, 8.75, SHELF - 0.05, -9.6, 12.35, SHELF + 0.5, S.fitting); m.box(-19.8, 12.06, SHELF + 2, -9.7, 12.3, SHELF + 2.7, S.team); for (const x of [-19.8, -9.95]) m.box(x, 8.9, SHELF + 0.4, x + 0.25, 12.2, SHELF + 2.6, S.fitting); });
    for (const [i, x] of places.entries()) {
        const state = hurt(i);
        if (state === 'gone') { small(m, () => m.lathe(x, y, [[r, SHELF + 0.4], [r * 1.05, SHELF + 1.2], [r * 0.8, SHELF + 0.9], [0, SHELF + 0.6]], S.gloom, { n: 9, ...RING, bands: [S.bright, S.bright, S.gloom] })); continue; }
        small(m, () => m.round(r, (n) => m.lathe(x, y, [[r, SHELF + 0.4], [r, top - 0.2], [r * 0.86, top], [0.62, top]], S.bright, { n: n + 1, ...RING, bands: [CASE, CASE, S.fitting] })));
        if (state) { small(m, () => m.poly(circle(x, y, 0.64, 7).map(([a, b]) => [a, b, top]), [0, 0, 1], S.fitting)); breach(m, [x + 0.2, y, top], 'top', 1.05, { seed: 6 + i, thick: 1.4 }); continue; }
        small(m, () => m.level(() => m.lathe(x, y, [[0.64, top - 0.05], [0.3, top + 1]], PORCELAIN, { n: 6, ...RING }), () => m.lathe(x, y, [[0.66, top - 0.05], [0.42, top + 0.3], [0.56, top + 0.4], [0.32, top + 0.75], [0.22, top + 0.75], [0.22, top + 1.05]], PORCELAIN, { n: 9, ...RING, bands: [PORCELAIN, PORCELAIN, PORCELAIN, BRASS, BRASS] })));
    }
    const whole = places.filter((_, i) => !hurt(i));
    if (whole.length) small(m, () => m.box(whole[0] - 0.4, y - 0.28, top + 0.9, whole.at(-1) + 0.4, y + 0.28, top + 1.08, COPPER));
    if (!hurt(2)) feeder(m, [[places[2] - 0.1, y - 0.2, top + 1], [-12.2, 8.9, top + 0.6], [-12.7, 7.9, 12.9], [-12.7, 6.4, 11.6], [-12.2, 3, 12]]);
}
function front(m, s) {
    facing(m, [20.9, 4.9, 6.2], [2.4, 0, -1], () => G.towHook(m, 0, 0, 0, { side: 'here' }));
    // Housing of the drive that carries the sprocket, crank of the idler
    small(m, () => { m.push().move(-19.2, SIDE - 0.1, 5.4).rotX(-RIGHT); m.round(1.4, (n) => m.lathe(0, 0, [[1.6, 0], [1.5, 0.6], [1, 1], [0.8, 2.4]], S.armourDark, { n, bottom: null, open: true })); m.pop(); m.beam([15.4, 8, 5.5], [18.9, 8, 5.4], 0.6, 1.2, S.fitting); });
}
/** Sloping plate in front: hatch and periscopes of the driver, a machine gun in a ball. */
function glacis(m) {
    m.part('body');
    m.push().move(BROW[0], 0, BROW[1]).rotY(Math.atan2(BROW[1] - NOSE[1], NOSE[0] - BROW[0]));
    G.hatch(m, 3.9, -3.3, 0, [3.6, 4.2], { name: 'hatch2', deep: 5.2, ajar: isWreck(m) ? 1.52 : 0 });
    for (const y of [-4.5, -2.1]) G.periscope(m, 0.9, y, 0, 0, 0.9);
    small(m, () => m.round(1.4, (n) => { m.lathe(4, 3.5, [[1.9, -0.1], [1.7, 0.4], [1.2, 0.6]], S.castArmour, { n: n + 1, ...RING }); m.lathe(4, 3.5, [[1.2, 0.5], [0.9, 1], [0.3, 1.25]], S.iron, { n: n + 1, smooth: true, bottom: null }); }));
    G.boltRing(m, 4, 3.5, 0.32, 1.62, 6, 0.12);
    m.push().move(4.2, 3.5, 1).rotY(-0.04); G.coaxGun(m, 0, 0, 0, 2.6); m.pop();
    // Ridge that keeps water and mud away from the hatch
    small(m, () => { for (const y of [-7.3, 0.2]) m.beam([7.6, -3.4, 0.2], [6.4, y, 0.2], 0.16, 0.9, S.armour); });
    G.numberPlate(m, 'here', 7.5, 4, 0, '6-30');
    scar(m, 'here', 5.8, 0.6, 0.02, 2.8, 0.7);
    m.pop();
}
// Cooling fan of the generator, two exhausts, lamps, and a chain that leads into the ground what leaks.
function stern(m) {
    const at = (y, z, fn) => facing(m, [STERN[0] + ((STERN[1] - z) * (HEEL[0] - STERN[0])) / (STERN[1] - HEEL[1]), y, z], [HEEL[1] - STERN[1], 0, STERN[0] - HEEL[0]], fn);
    at(0, 7.2, () => G.fanGrille(m, 0, 0, 0, 1.75, { deep: 1, blades: 6 }));
    m.both(() => {
        G.exhaust(m, [[-21, 5.6, 8.2], [-23, 5.6, 8.2], [-24, 5.6, 7.4]], 0.6, { shield: false });
        at(3.4, 5.8, () => G.towHook(m, 0, 0, 0, { side: 'here' }));
        G.tailLamp(m, -22.5, 11.6, SHELF - 1.3, { w: 1.6 });
    });
    small(m, () => m.pipe([[-21.3, -1.9, 5.2], [-21.8, -1.9, 3], [-22.2, -1.9, 1], [-23, -2, 0.16], [-25.4, -2.3, 0.14]], 0.15, S.cable, { n: 4, open: true }));
}

// ---------------------------------------------------------------- power plant on the rear deck
function transformer(m) {
    const x0 = -20.2, x1 = -13.8, w = 4.5, top = 14.7;
    m.core(() => m.box(x0, -w - 2, DECK, x1, w + 2, top, TANK));
    small(m, () => m.box(x0, -w, DECK - 0.05, x1, w, top, TANK));
    G.plate(m, x0 - 0.2, -w - 0.2, top - 0.05, x1 + 0.2, w + 0.2, top + 0.3, TANK, { bevel: 0.12, bolts: 5 });
    m.both((s) => {
        // Oil rises through the tank and falls through these fins
        small(m, () => m.level(() => m.box(x0 + 0.3, w - 0.05, DECK + 0.4, x1 - 0.3, w + 2, top - 0.3, FIN), () => { for (let i = 0; i < 7; i++) { const x = x0 + 0.5 + i * 0.86; m.box(x, w - 0.05, DECK + 0.4, x + 0.24, w + 2, top - 0.3, TANK); } for (const z of [DECK + 0.8, top - 0.8]) m.rod([x0 + 0.4, w + 1, z], [x1 - 0.4, w + 1, z], 0.24, S.fitting, { n: 5 }); }));
        const broken = m.damaged && (s < 0 || isWreck(m));
        insulator(m, [x0 + 1, 3.3, top + 0.2], broken ? [x0 + 0.2, 4.4, top + 1.6] : [-20.9, 6.4, 18.2], 0.95, broken ? 2 : 5);
        if (!broken) feeder(m, [[-21, 6.5, 18.6], [-21, 7.3, 16.8], [-19.8, 7.3, 14], [-15, 7.3, 12.2], [-12.9, 5, 11.9], [-12.2, 2.6, 12.2]]);
        G.eye(m, x1 - 1.2, 3.4, top + 0.3, [0, 0, 1], 0.42);
        // Brackets of the oil vessel
        small(m, () => m.beam([x0 + 0.2, 2.7, 13.6], [-22, 2.7, 15.7], 0.4, 0.6, S.fitting));
    });
    breach(m, [x1 - 2.6, 1.6, top + 0.3], 'top', isWreck(m) ? 2.4 : 1.5, { seed: 2 });
    // Vessel in which the oil expands, and the pipe down into the tank
    bent(m, m.damaged ? 0.5 : 0, () => G.fuelDrum(m, [-22.3, -4, 16.7], [-22.3, 4, 16.7], 1.4, { straps: 2 }), { size: 3 });
    G.hose(m, [[-21.8, 0, 15.4], [-21.1, 0, 15.1], [-19.9, 0, 15.6], [-19.3, 0, top + 0.2]], 0.3, S.fitting);
    G.marking(m, 'top', x0 + 2.4, 0.2, top + 0.3, 2.6, { shape: 'triangle', color: 'gold:5' });
    // Brushes that press on the slip rings
    small(m, () => { m.box(-13, -2.9, DECK - 0.05, -10.4, 2.9, 12.5, S.fitting, { bevel: 0.12 }); for (const y of [-1.6, 1.6]) m.box(-10.5, y - 0.6, 11.6, -8.9, y + 0.6, 12.2, BRASS); });
    if (m.damaged) small(m, () => m.poly([[-20.9, -7.4, DECK + 0.05], [-12.8, -7.4, DECK + 0.05], [-13.4, -4.6, DECK + 0.05], [-20.7, -4.6, DECK + 0.05]], [0, 0, 1], OIL));
}

// ---------------------------------------------------------------- turntable
function turntable(m) {
    m.part('turret', { parent: 'body', pivot: [MIDDLE, 0, DECK] });
    lod(m, () => m.cyl(MIDDLE, 0, DECK, PLATE, 8.6, 8.6, S.armour, { n: 10 }), () => m.lathe(MIDDLE, 0, [[8, 11.2], [8, 12.9], [8.7, 12.9], [8.6, PLATE], [7.2, PLATE]], S.armour, { n: 16, bottom: null, bands: [SLIP_RINGS, S.armour, S.armour, DIAL] }), () => m.lathe(MIDDLE, 0, [[8, 11.2], [8, 12.9], [8.75, 12.9], [8.75, PLATE - 0.1], [8.6, PLATE], [7.2, PLATE]], S.armour, { n: 28, bottom: null, bands: [SLIP_RINGS, S.armour, S.armour, DIAL, DIAL] }));
    small(m, () => m.box(-7.8, -4.4, PLATE - 0.05, 4.4, 4.4, PLATE + 0.12, FLOOR));
    G.boltRing(m, MIDDLE, 0, PLATE, 7.3, 14, 0.14);
    m.both((s) => cheek(m, s));
    // Tube that joins the two brackets
    small(m, () => m.round(0.6, (n) => m.rod([-5.6, -5, 14.6], [-5.6, 5, 14.6], 0.6, S.fitting, { n: n + 1, ...RING })));
    hoist(m);
    cab(m);
    tubes(m);
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 8, 18).map(([x, y]) => [x, y, 11.25]), [0, 0, -1], S.gloom);
}
// Bracket of cast steel that carries a trunnion.
function cheek(m, s) {
    const [x, z] = AXIS, line = [[-6.6, PLATE - 0.1], [4.6, PLATE - 0.1], [5, 14.6], [1.8, 19.2], [0.4, 20.3], [-1.7, 20.3], [-2.9, 19.2], [-6.6, 15]], mat = s > 0 ? S.team : S.armour;
    m.core(() => m.extrude('y', line, 4.9, 6, mat));
    m.detail(() => m.level(() => m.extrude('y', line, 4.9, 6, mat), () => m.extrude('y', line, 4.9, 6, mat, { bevel: 0.18 })));
    m.push().move(x, 5.9, z).rotX(-RIGHT);
    small(m, () => m.round(1.4, (n) => m.lathe(0, 0, [[1.7, 0], [1.6, 0.42], [0.9, 0.5], [0.7, 0.75]], S.fitting, { n: n + 2, bottom: null })));
    G.boltRing(m, 0, 0, 0.42, 1.28, 8, 0.12);
    m.pop();
    G.studs(m, [-6, 6.02, 14.1], [4.2, 6.02, 14.1], 6, [0, 1, 0], 0.16);
    if (s > 0) G.marking(m, '+y', 2.6, 6.02, 15.3, 1.7);
}
/** Electric motor that lifts the coil over a toothed quadrant, with a wheel for the hand if the current fails. */
function hoist(m) {
    m.push().move(-4.5, 4.4, 14.95).rotX(-RIGHT);
    small(m, () => {
        m.level(() => m.lathe(0, 0, [[0.6, -0.8], [0.6, 1.5], [1.2, 1.6], [1.2, 4.3], [0.4, 4.6], [0.2, 5.4]], RIBS, { n: 8, bottom: TEETH, bands: [TEETH, S.fitting, RIBS, S.fitting, S.bright] }), () => m.lathe(0, 0, [[0.62, -0.85], [0.62, 0.15], [0.4, 0.2], [0.4, 1.55], [1.1, 1.6], [1.2, 1.75], [1.2, 4.2], [1.05, 4.35], [0.45, 4.5], [0.2, 4.6], [0.2, 5.6]], RIBS, { n: 13, bottom: TEETH, bands: [TEETH, S.iron, S.iron, S.fitting, S.fitting, RIBS, S.fitting, S.fitting, S.fitting, S.bright] }));
        m.level(() => m.torus(0, 0, 5.3, 1.05, 0.15, S.team, { n: 8, k: 3 }), () => { m.torus(0, 0, 5.3, 1.05, 0.13, S.team, { n: 14, k: 4 }); m.rod([0.7, 0.8, 5.3], [0.7, 0.8, 6], 0.13, S.bright, { n: 5 }); });
        for (const a of [0.4, 2.5, 4.6]) m.beam([0, 0, 5.3], [Math.cos(a), Math.sin(a), 5.3], 0.16, 0.12, S.team);
    });
    m.pop();
}
/** Armoured box on the left in which the operator sits, a hatch above him, slits in front and at his side. */
function cab(m) {
    const x0 = -5.4, x1 = 2.8, y0 = -11.2, y1 = -6.3, z0 = 13.35, z1 = 20.05, line = [[x0, z0], [x1, z0], [x1 + 0.9, z0 + 1.4], [x1 - 0.4, z1 - 1.1], [x1 - 1.6, z1], [x0 + 0.6, z1], [x0, z1 - 0.6]];
    m.core(() => m.extrude('y', line, y0, y1, S.team));
    m.detail(() => m.level(() => m.extrude('y', line, y0, y1, S.team), () => m.extrude('y', line, y0, y1, S.team, { bevel: 0.2 })));
    small(m, () => { for (const x of [-4.2, 1.4]) m.beam([x, -6.2, 13.2], [x, -10.8, 13.2], 0.5, 0.5, S.fitting); });
    G.hatch(m, -1.9, (y0 + y1) / 2, z1, 1.9, { name: 'hatch0', mat: S.armour, deep: 6.5, ajar: isWreck(m) ? 1.72 : 0 });
    G.periscope(m, 0.9, (y0 + y1) / 2, z1, 0, 0.8);
    facing(m, [x1 + 0.34, (y0 + y1) / 2, z0 + 2.7], [3.75, 0, 1.3], () => G.visionBlock(m, 'here', 0, 0, 0, 2.8, 0.8));
    G.visionBlock(m, '-y', -1.2, y0, 17.5, 2, 0.6);
    G.marking(m, '-y', -3.5, y0, 15.4, 2.2);
    G.marking(m, '-y', 0.5, y0, 15.4, 1.7, { text: '630' });
    breach(m, [-0.6, y0, 15.4], '-y', 1.3, { seed: 9 });
    G.handrail(m, [[-4.8, y0 - 0.5, 18.6], [-1.6, y0 - 0.5, 18.9], [1.6, y0 - 0.5, 18.6]], { posts: 3, up: [0, 0.6, 0] });
    if (isWreck(m)) return;
    // The operator's rubber gloves hang on the rail
    small(m, () => { for (const [x, a] of [[-3.6, 0.1], [-2.5, -0.15]]) { m.push().move(x, y0 - 0.66, 18.8).rotY(a); m.extrude('y', [[-0.36, -1.5], [0.36, -1.5], [0.34, 0.05], [-0.34, 0.05]], -0.12, 0.12, GLOVE); m.extrude('y', [[-0.4, -2.3], [-0.14, -2.5], [0.36, -2.3], [0.42, -1.5], [-0.42, -1.5]], -0.14, 0.14, GLOVE); m.box(0.36, -0.12, -1.9, 0.62, 0.12, -1.3, GLOVE); m.pop(); } });
}
/** Three tubes in a tray on the right, behind a rail, with their leads to the trunnion. */
function tubes(m) {
    const x0 = -2.4, x1 = 5.4, edge = 10.4;
    small(m, () => { m.box(x0, 6.7, 13.35, x1, edge, 13.95, S.armour, { bevel: 0.1 }); for (const x of [-1.4, 4]) m.beam([x, 5.8, 13.2], [x, edge - 0.4, 13.2], 0.5, 0.5, S.fitting); });
    for (const [i, x] of [-1.1, 1.5, 4.1].entries()) {
        const broken = m.damaged && i > 0;
        if (broken) small(m, () => m.lathe(x, 8.6, [[1.15, 13.9], [1.1, 14.4], [0.8, 14.45], [0.9, 15], [0.7, 14.4], [0, 14.3]], PORCELAIN, { n: 8, ...RING, bands: [PORCELAIN, PORCELAIN, S.optic, S.gloom, S.gloom] }));
        else tube(m, x, 8.6, 13.95, 1.05, 3.9, { dead: m.damaged });
        if (!broken) G.hose(m, [[x, 8.6, 17.9], [x - 0.1, 7.7, 18.4], [x * 0.3 - 0.5, 6.5, 18.2]], 0.13, S.black);
    }
    const rail = [[x0 + 0.2, 7, 0], [x0 + 0.2, edge - 0.2, 0], [x1 - 0.2, edge - 0.2, 0], [x1 - 0.2, 7, 0]].map(([x, y]) => [x, y, 16]);
    bent(m, m.damaged ? 0.9 : 0, () => small(m, () => m.round(0.4, (n) => { const k = Math.max(3, n - 2); m.pipe([[x0 + 0.2, 7, 13.8], ...rail, [x1 - 0.2, 7, 13.8]], 0.15, S.fitting, { n: k, open: true }); for (const x of [x0 + 0.2, 1.5, x1 - 0.2]) m.rod([x, edge - 0.2, 13.8], [x, edge - 0.2, 16], 0.14, S.fitting, { n: k, ...RING }); })), { size: 3 });
}

// ---------------------------------------------------------------- coil
/** Foot of cast steel, primary of three turns of copper tube, wound column, polished ring, electrode. Z runs along its axis. */
function coil(m) {
    m.part('barrel', { parent: 'turret', pivot: [AXIS[0], 0, AXIS[1]] });
    m.push().move(AXIS[0], 0, AXIS[1]).rotY(RIGHT - LEAN);
    foot(m);
    small(m, () => {
        m.level(() => m.lathe(0, 0, [[2.35, 1.6], [2.35, 15.4]], WINDING, { n: 12, ...RING }), () => m.lathe(0, 0, [[2.35, 1.6], [2.35, 15.4]], WINDING, { n: 20, ...RING }));
        for (const u of [1.7, 14.6]) m.round(2.4, (n) => m.lathe(0, 0, [[2.3, u], [2.75, u + 0.1], [2.75, u + 0.6], [2.3, u + 0.7]], PORCELAIN, { n: n + 2, ...RING }));
    });
    primary(m);
    ring(m);
    m.pop();
    // From the electrode to the ring, and in turn from the ring back to the primary
    const around = (u, r, a) => onCoil(u, Math.cos(a) * r, Math.sin(a) * r), side = [0.5, 0.9, 4, -0.8];
    sparks(m, 'spark', 4, (k) => (k % 2 ? around(15.8, 5.5, side[k]) : onCoil(19.8, 0, 0)), (k) => around(k % 2 ? 5 : 17.2, k % 2 ? 6.1 : 5, side[k]), { r: 0.18, wild: 1.1 });
    m.point('muzzle', ...onCoil(20.8, 0, 0));
}
function foot(m) {
    const cast = (rows, opt) => m.lathe(0, 0, rows, S.castArmour, opt);
    m.oneSided(() => lod(m, () => cast([[2.8, -3.4], [3.5, 1.4], [2.4, 2], [2.4, 15.2]], { n: 8 }), () => cast([[2.7, -3.4], [3.5, -2.6], [3.5, 1], [2.3, 1.9]], { n: 12, top: null, open: true, bottom: S.castArmour }), () => cast([[2.5, -3.4], [2.7, -3.3], [3.5, -2.6], [3.6, -2.5], [3.6, -2.1], [3.45, -2], [3.45, 0.4], [3.6, 0.5], [3.6, 0.9], [3.4, 1.1], [2.3, 1.9]], { n: 20, open: true, bottom: S.castArmour })));
    G.boltRing(m, 0, 0, 1.5, 2.85, 10, 0.13);
    // Lid with the terminal of the winding, its lead runs around to the trunnion
    small(m, () => {
        m.round(1.8, (n) => m.lathe(0, 0, [[0.5, -4.6], [0.7, -4.2], [0.9, -3.9], [1.9, -3.75], [2.05, -3.3]], S.fitting, { n: n + 2, open: true, bottom: BRASS, bands: [PORCELAIN, PORCELAIN, S.fitting, S.fitting] }));
        m.round(1.35, (n) => m.rod([0, -5, 0], [0, 5, 0], 1.35, S.iron, { n: n + 1, ...RING }));
        m.extrude('y', [[0, 0], ...Array.from({ length: 7 }, (_, i) => { const a = -0.5 + i * 0.26; return [Math.cos(a) * 4.15, -Math.sin(a) * 4.15]; })], 4.0, 4.5, S.iron, { sides: [S.iron, ...Array(6).fill(TEETH), S.iron] });
    });
    G.hose(m, [[0, 0, -4.5], [-0.3, -1, -5], [-0.6, -2.7, -4.6], [-0.7, -4, -2.8], [-0.5, -4.2, -0.8]], 0.26, S.black);
}
// Tube of copper, thicker than an arm, in four combs of porcelain.
function primary(m) {
    const turns = [[2.9, 4.6], [3.8, 5.3], [4.7, 6]], share = (i) => (m.damaged && i === 2 ? 0.55 : isWreck(m) && i === 1 ? 0.7 : 1);
    const hoop = (u, R, part, n, k) => m.pipe(Array.from({ length: n + 1 }, (_, i) => { const a = 0.4 + (Math.PI * 2 * part * i) / n; return [R * Math.cos(a), R * Math.sin(a), u]; }), 0.36, COPPER, { n: k, open: true });
    small(m, () => {
        for (const [i, [u, R]] of turns.entries()) m.level(() => hoop(u, R, share(i), 13, 3), () => hoop(u, R, share(i), 24, 5));
        for (let i = 0; i < 4; i++) { const a = RIGHT / 2 + i * RIGHT, b = [Math.cos(a), Math.sin(a)]; m.beam([b[0] * 3.2, b[1] * 3.2, 1], [b[0] * 6.5, b[1] * 6.5, 5.2], 0.6, 0.7, PORCELAIN); }
    });
}
function ring(m) {
    const [u, R, r] = TORUS;
    m.core(() => m.torus(0, 0, u, R, r, CHROME, { n: 9, k: 4 }));
    bent(m, m.damaged ? 1.1 : 0, () => {
        small(m, () => m.level(() => m.torus(0, 0, u, R, r, CHROME, { n: 13, k: 6 }), () => m.torus(0, 0, u, R, r, CHROME, { n: 24, k: 10 })));
        // Two spun shells of copper hold it on the column
        small(m, () => m.round(2.4, (n) => { m.lathe(0, 0, [[2.3, 15.1], [3.4, 15.8]], RINGED, { n: n + 3, ...RING }); m.lathe(0, 0, [[3.5, 16.9], [2.2, 16.7], [1.2, 17], [1, 17]], RINGED, { n: n + 3, ...RING }); }));
    }, { size: 5 });
    small(m, () => m.level(() => m.lathe(0, 0, [[1.1, 16.9], [0.45, 17.8], [0.45, 19], [0.95, 19.8], [0, 21]], BRASS, { n: 7, ...RING }), () => m.lathe(0, 0, [[1.25, 16.8], [1.2, 17.3], [0.6, 17.6], [0.45, 18], [0.45, 18.9], [0.8, 19.2], [0.98, 19.8], [0.8, 20.4], [0.3, 20.8], [0, 21.2]], BRASS, { n: 12, ...RING, smooth: true })));
}
/** The belt that came off lies as it ran, its front half thrown forward. */
function debris(m) {
    m.part('trackR0');
    m.push().move(3, 11.4).rotZ(0.12);
    G.chain(m, [[29, 0.42], [16, 0.42], [2, 0.42], [-13, 0.42], [-17.6, 0.6], [-18.8, 1.5], [-17.4, 2.2]], -2.1, 2.1);
    m.pop();
    m.part('body');
}

export function arcwright(m) {
    G.track((m.part('body', { parent: null }), m), { ...TRACK, wheels: 5, r: 3.1, teeth: 12, lift: [0.4, 0.2], dish: 'holes', ...(isWreck(m) && { lost: ['R'], shed: ['L', 'R'] }) });
    if (isWreck(m)) debris(m);
    hull(m);
    transformer(m);
    turntable(m);
    coil(m);
    glacis(m);
    m.point('smoke', -16.6, 0, 15).point('fire', -16, 1.6, 15).point('fire', 1, -9, 12).point('wound', 10, 8, 10.6).point('wound', -10, -9, 11);
    m.both(() => m.point('tow', 21.6, 4.9, 6.2).point('tow', -21.8, 3.4, 5.8).point('dust', -20, TRACK.y, 0.2).point('trail', -15, TRACK.y, 0));
}
