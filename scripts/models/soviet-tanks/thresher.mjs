// Gattling tank: anti-aircraft tank of the violet side in the scale of life, 5.6 x 3.1 x 3 m, 19 t, two men. Units of 12.5 cm.
// Between two guns with six turning barrels each sits the gunner behind violet glass. Behind each gun stands a reel with its belt of cartridges, between the
// reels the hydraulics, on top the radar that finds the target. The guns heat up quickly: a radiator on the fender, copper pipes, a spare barrel on the other side.
import { circle } from '../lib/Model.mjs';
import { C } from '../lib/cab.mjs';
import { G, M, S, facing, lod, oval, slope, small, tiny } from '../lib/gear.mjs';
import { TAU } from '../lib/math.mjs';
import { bent, breach, scar } from '../lib/wreck.mjs';
import { BRASS, COPPER, RIGHT, RING } from './currents.mjs';
import { GLOW, LINING, LOUVRE, NIGHT, NIGHT_CAST, PEARL, carapace, eyeSlit, patch, vault, vein } from './violet.mjs';

const SIDE = 7.2, EDGE = 12.4, SHELF = 9.6, DECK = 10.2, MIDDLE = -1.6, FLOOR = 12.4;
const TRACK = { x0: -21.8, x1: 21.6, y: 9.7, w: 4, h: 8.2 };
const BROW = [12.2, DECK], NOSE = [20.9, 6.6], CHIN = [20, 4.6], STERN = [-20.8, 9], HEEL = [-20, 4.8];
/** Bearings of the guns, how far they look up at rest, their distance from the middle; the reels behind them. */
const AXIS = [-0.6, 17.2], TILT = 0.2, GUN = 7.7, REEL = { x: -10, z: 17.4, r: 3.5 };
const CABIN = { y: 3.7, roof: 20.6, side: [[-4.8, FLOOR], [3.8, FLOOR], [6, 14.4], [3.2, 20.6], [-4.8, 20.6]] };
const BOW = vault([[8.6, 7, 12.5, 9.5, 8.9, 10.5], [13, 7, 12.5, 9.2, 8.4, 10.7], [17, 7, 12.4, 7.8, 7.2, 9.7], [20.6, 7.1, 12.2, 6.2, 5.6, 7.6], [22.8, 7.3, 11.9, 4.8, 4.4, 5.3]]);
const TAIL = vault([[-23, 7, 12, 6.6, 5.6, 7], [-21.4, 7, 12.3, 8, 6.8, 9], [-18.4, 7, 12.4, 9.2, 8, 10.6], [-14.6, 7, 12.5, 9.5, 8.7, 11], [-12.8, 7, 12.5, 9.5, 8.9, 10.7]]);
const isWreck = (m) => m.state === 'wreck';
/** Cartridges side by side, across the way of their belt. */
const ROUNDS = M.make((o, s, t, w, h) => { const v = M.mod(w > h ? s : t, 0.56); M.set(o, v < 0.13 ? 'ink:3' : v < 0.27 ? 'gold:6' : v < 0.42 ? 'gold:4.4' : 'gold:3'); }, { edge: 0, kind: 'metal', gloss: 1, surface: 'none' });
const TIP = M.paint('violet:3.6', { kind: 'metal', surface: 'none' }), FIN = M.make((o, s) => M.set(o, M.mod(s, 0.6) < 0.3 ? 'ink:2' : 'steel:4.6'), { edge: 0.3, kind: 'metal', surface: 'none' });
const MESH = M.make((o, s, t) => { if (M.mod(s, 0.7) < 0.2 || M.mod(t, 0.7) < 0.2) M.set(o, 'white:4.6'); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', surface: 'none' });
/** Frame of a gun: X along its barrels, from its bearing. */
const atGun = (m, fn) => { m.push().move(AXIS[0], 0, AXIS[1]).rotY(-TILT); fn(); m.pop(); };

// ---------------------------------------------------------------- hull
function hull(m, rollers) {
    m.part('body', { parent: null });
    m.extrude('y', [[-18.8, 3.2], [16, 3.2], CHIN, NOSE, BROW, [-19.4, DECK], STERN, HEEL], -SIDE, SIDE, NIGHT);
    small(m, () => m.level(() => m.lathe(MIDDLE, 0, [[7.9, DECK - 0.1], [7.4, DECK + 0.25]], S.fitting, { n: 14, ...RING }), () => m.lathe(MIDDLE, 0, [[8, DECK - 0.1], [7.8, DECK + 0.25], [7.4, DECK + 0.28]], S.fitting, { n: 26, ...RING })));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 7.2, 16).map(([x, y]) => [x, y, DECK + 0.05]), [0, 0, 1], S.gloom);
    m.both((s) => { covers(m, s); running(m, rollers); });
    engine(m);
    stern(m);
}
/** Shells over both ends of the belt, a shelf between them, below it plates like the teeth of a saw. */
function covers(m, s) {
    const hurt = m.damaged && s > 0;
    if (!(isWreck(m) && s < 0)) bow(m, s);
    carapace(m, TAIL, [[-23, -20, -12.8], [-23, -21, -18, -12.8], [-23, -22.2, -20.8, -18.6, -15.6, -12.8]]);
    small(m, () => { m.level(() => patch(m, TAIL, [-20.4, -15.2], [0.27, 0.73], 0.12, LOUVRE, { nx: 2 }), () => { patch(m, TAIL, [-20.6, -15], [0.26, 0.74], 0.07, LINING, { nx: 3 }); for (let i = 0; i < 6; i++) patch(m, TAIL, [-20.3 + i * 0.88, -19.85 + i * 0.88], [0.28, 0.72], 0.32, NIGHT, { nx: 1, foot: 0.02 }); }); patch(m, TAIL, [-21.4, -12.9], [0.004, 0.06], 0.12, BRASS, { nx: 4, nt: 1 }); });
    bent(m, isWreck(m) ? 0.5 : 0, () => G.fender(m, { x0: -12.9, x1: 8.7, y0: SIDE - 0.2, y1: EDGE, z: SHELF, front: 0, rear: 0, lip: 0.4, ribs: 4, brackets: 3, mat: PEARL }), { seed: 4 + s });
    for (let i = 0; i < 5; i++) if (!(isWreck(m) ? (i + (s > 0)) % 2 : hurt && i === 2)) tooth(m, -11.4 + i * 5.5, i & 1 ? PEARL : S.team, m.damaged && i === (s > 0 ? 3 : 1) ? 0.14 : 0);
    if (s > 0) radiator(m); else rounds(m);
}
function bow(m, s) {
    carapace(m, BOW, [[8.6, 16, 22.8], [8.6, 13, 17, 20.6, 22.8], [8.6, 11, 14, 16.4, 18.6, 20.6, 22, 22.8]]);
    small(m, () => { patch(m, BOW, [8.8, 21], [0.004, 0.06], 0.12, BRASS, { nx: 5, nt: 1 }); tiny(m, () => patch(m, BOW, [12, 12.34], [0.03, 0.97], 0.09, PEARL, { nx: 1, nt: 8 })); });
    if (!isWreck(m)) G.headlamp(m, 16.4, 9.7, BOW(16.4, 0.5)[2] + 1.05, 0.85, { mat: BRASS, guard: false, broken: m.damaged && s > 0 });
    if (s > 0) breach(m, BOW(12.6, 0.4), [0, 0.3, 1], 1.4, { mat: S.bright, seed: 8 });
}
function tooth(m, x, mat, askew) {
    const line = [[-2.62, 9.4], [2.62, 9.4], [2.62, 6.9], [0, 4.7], [-2.62, 6.9]];
    m.push().move(x, 11.9, 9.4).rotY(askew).move(0, 0, -9.4);
    lod(m, () => m.extrude('y', line, 0, 0.26, mat), () => m.extrude('y', line, 0, 0.26, mat), () => m.extrude('y', line, 0, 0.26, mat, { bevel: 0.1 }));
    m.push().move(0, 0.24, 7.6).rotX(-RIGHT);
    small(m, () => m.level(() => m.lathe(0, 0, [[0.62, 0], [0.45, 0.24]], BRASS, { n: 6, bottom: null }), () => m.lathe(0, 0, [[0.62, 0], [0.5, 0.2], [0.2, 0.26]], BRASS, { n: 9, bottom: null })));
    m.pop();
    G.studs(m, [-2.1, 0.26, 8.9], [2.1, 0.26, 8.9], 3, [0, 1, 0]);
    m.pop();
}
/** Low radiator with two fans on the right fender, its pipes run to the ring of the turret. */
function radiator(m) {
    const z = SHELF + 1.35;
    m.core(() => m.box(-12, 8.7, SHELF, -3.6, 12, z, NIGHT));
    small(m, () => m.box(-12, 8.7, SHELF - 0.05, -3.6, 12, z, NIGHT, { bevel: 0.12, side: FIN }));
    for (const x of [-9.8, -5.8]) G.fanGrille(m, x, 10.35, z, 1.35, { blades: 5, deep: 0.8, rings: 2 });
    for (const [i, y] of [[0, 8.9], [1, 9.6]]) vein(m, m.damaged && i ? [[-3.7, y, 10.3], [-2.6, y, 10.3], [-1.6, y + 0.8, 10.9]] : [[-3.7, y, 10.3], [-2 + i, y, 10.3], [-1.4 + i, y - 0.6, 10.1], [-1.4 + i, 7.6, 10.5 + i * 0.05]], 0.2, { clamps: 2 });
    G.stowage(m, 2.2, 9, SHELF, 8, 12.1, SHELF + 1.6, { lids: 2, mat: PEARL, ajar: m.damaged ? [1.5, 0] : [] });
}
/** Two boxes of rounds on the left fender and a spare barrel in clamps: a gun like this wears them out in a day. */
function rounds(m) {
    for (const [i, x] of [-12, -7.6].entries()) G.stowage(m, x, 8.9, SHELF, x + 4, 11.1, SHELF + 1.6, { lids: 1, mat: PEARL, ajar: m.damaged && i ? [1.7] : [] });
    if (m.damaged) return;
    m.push().move(-2.6, 11.4, SHELF + 0.6).rotY(RIGHT);
    small(m, () => m.round(0.4, (n) => m.lathe(0, 0, [[0.42, 0], [0.42, 1.1], [0.3, 1.2], [0.26, 10.6], [0.16, 10.6], [0.16, 9.8]], S.iron, { n: n + 2, bottom: S.gloom, top: S.gloom, bands: [BRASS, BRASS, S.iron, S.iron, S.gloom] })));
    m.pop();
    small(m, () => { for (const x of [-0.8, 3, 6.8]) m.box(x - 0.2, 10.9, SHELF, x + 0.2, 11.9, SHELF + 1.05, S.fitting); });
}
function running(m, rollers) {
    small(m, () => { for (const { x, z } of rollers) m.box(x - 0.5, SIDE - 0.1, z - 0.5, x + 0.5, SIDE + 0.9, z + 0.5, S.fitting); });
    G.towHook(m, 20.5, 4.4, 5.6);
    small(m, () => { m.push().move(-18.4, SIDE - 0.1, 4.8).rotX(-RIGHT); m.round(1.4, (n) => m.lathe(0, 0, [[1.4, 0], [1.3, 0.6], [0.9, 0.9], [0.75, 2]], NIGHT_CAST, { n, bottom: null, open: true })); m.pop(); m.beam([15.2, 7.5, 4.9], [18.3, 7.5, 4.6], 0.6, 1.1, S.fitting); m.rod([18.3, 7, 4.6], [18.3, 8.8, 4.6], 0.5, S.fitting, { n: 6, ...RING }); });
}
function engine(m) {
    G.fanGrille(m, -14.6, 0, DECK, 3.2, { deep: 1.4 });
    m.both(() => { G.plate(m, -18.6, 3.9, DECK - 0.02, -10.8, 6.7, DECK + 0.24, NIGHT, { bolts: 4 }); small(m, () => m.round(0.7, (n) => m.lathe(-11.8, 2.4, [[0.7, DECK - 0.05], [0.7, DECK + 0.3], [0.5, DECK + 0.4]], BRASS, { n: n + 2, bottom: null }))); });
    breach(m, [-16.8, -5.2, DECK + 0.24], 'top', isWreck(m) ? 1.6 : 1.2, { seed: 3 });
}
function stern(m) {
    const at = (y, z, fn) => facing(m, [STERN[0] + ((STERN[1] - z) * (HEEL[0] - STERN[0])) / (STERN[1] - HEEL[1]), y, z], [HEEL[1] - STERN[1], 0, STERN[0] - HEEL[0]], fn);
    // Silencer across the stern, its pipe ends on the left
    small(m, () => m.round(1, (n) => m.rod([-21.7, -3.4, 7.9], [-21.7, 3.4, 7.9], 1, COPPER, { n: n + 2 })));
    small(m, () => { for (const y of [-2.4, 2.4]) { m.box(-22.8, y - 0.2, 7.7, -20.4, y + 0.2, 8.1, S.fitting); m.round(1, (n) => m.rod([-21.7, y - 0.18, 7.9], [-21.7, y + 0.18, 7.9], 1.1, S.fitting, { n: n + 2, ...RING })); } });
    G.exhaust(m, [[-21.7, -3.2, 7.9], [-21.7, -4.6, 7.9], [-22.4, -5.6, 8.2], [-23.4, -5.8, 8.6]], 0.55, { shield: false, mat: COPPER });
    m.both(() => { at(4.6, 5.8, () => G.towHook(m, 0, 0, 0, { side: 'here' })); G.tailLamp(m, TAIL(-21.9, 0.5)[0] - 0.2, 9.7, 7.2, { w: 1.5 }); });
    at(0, 5.7, () => G.numberPlate(m, 'here', 0, 0, 0, 'T-66'));
}
/** Sloping plate in front with the hatch of the driver on the left and the owner's plate on the right. */
function glacis(m) {
    m.part('body');
    slope(m, BROW, NOSE, () => {
        G.hatch(m, 3, -3, 0, [3.4, 4.2], { name: 'hatch2', yaw: Math.PI, swing: true, deep: 5.4, inside: 'none', mat: PEARL, rim: NIGHT, ajar: isWreck(m) ? 1.7 : 0 });
        for (const y of [-4.4, -3, -1.6]) G.periscope(m, 5.6, y, 0, (y + 3) * 0.16, 0.9);
        if (!isWreck(m)) { G.plate(m, 1.2, 2.9, -0.05, 5, 6.5, 0.34, S.team, { bolts: 3, bevel: 0.16 }); m.push().move(3.1, 4.7, 0.34).rotZ(RIGHT); G.marking(m, 'top', 0, 0, 0, 2.7, { shape: 'eye' }); m.pop(); }
        scar(m, 'top', 7, 2.4, 0, 2.6, 0.5);
    });
}

// ---------------------------------------------------------------- turret
function turntable(m) {
    const rings = [[11.1, 7.4, 7], [11.7, 8.6, 8.2], [12.2, 8.6, 8.2], [FLOOR, 8.4, 8]].map(([z, a, b]) => [z, a, b, MIDDLE, 2.8]);
    m.part('turret', { parent: 'body', pivot: [MIDDLE, 0, DECK] });
    lod(m, () => m.cyl(MIDDLE, 0, DECK, 11.2, 7, 7, NIGHT, { n: 9 }), () => m.lathe(MIDDLE, 0, [[7.2, DECK - 0.05], [7.2, DECK + 0.5], [6.9, 11.2]], NIGHT, { n: 14, bottom: null }), () => m.lathe(MIDDLE, 0, [[7.2, DECK - 0.05], [7.2, DECK + 0.45], [7.1, DECK + 0.52], [6.8, DECK + 0.55], [6.8, 11.2]], NIGHT, { n: 26, bottom: null }));
    G.casting(m, rings, NIGHT, { n: 32, finish: 'plate' });
    small(m, () => m.poly(oval(MIDDLE, 0, 7.4, 7, 2.8, 16, 11.12), [0, 0, -1], NIGHT));
    G.boltRing(m, MIDDLE, 0, DECK + 0.52, 6.96, 16, 0.12);
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 7.1, 16).map(([x, y]) => [x, y, DECK + 0.02]), [0, 0, -1], S.gloom);
    cabin(m);
    hydraulics(m);
    m.both((s) => { bearing(m, s); reel(m, s); });
    radar(m);
}
/** Cabin of the gunner with violet panes, seat, dials and a glowing sight; its hatch in the roof. */
function cabin(m) {
    const { y, roof, side } = CABIN, torn = m.damaged, tint = 'violet';
    C.room(m, side, -y, y, PEARL, { split: 14.4, low: NIGHT, inside: S.teamDark });
    facing(m, [4.6, 0, 17.5], [6.2, 0, 2.8], () => {
        for (const u of [-1.72, 1.72]) C.pane(m, 'here', u, 0.1, 0, 2.9, 5.4, { tint, broken: isWreck(m) || (torn && u > 0) });
        for (const v of [-1.72, 1.72]) G.wiper(m, 'here', v, -2.7, 0.05, 2.8, 0.4);
    });
    C.pane(m, '-y', -0.6, -y, 17.8, 5, 3.8, { tint, broken: isWreck(m) });
    C.pane(m, '+y', -0.6, y, 17.8, 5, 3.8, { tint, broken: torn });
    m.box(-5.1, -y - 0.35, roof - 0.1, 3.5, y + 0.35, roof + 0.3, S.team, { bevel: 0.14 });
    m.detail(() => m.extrude('y', [[3.4, roof - 0.05], [3.4, roof + 0.28], [4.7, roof - 0.2], [4.7, roof - 0.4]], -y - 0.2, y + 0.2, S.teamDark));
    G.hatch(m, -1.4, 0, roof + 0.3, 1.9, { name: 'hatch0', inside: 'room', mat: PEARL, rim: NIGHT, ajar: isWreck(m) ? 1.7 : 0 });
    // Two lamps that never blink sit below the panes
    for (const s of [-1, 1]) facing(m, [5.02, s * 1.9, 13.5], [2, 0, -2.2], () => eyeSlit(m, 2.2, 0.42, { dead: torn && s > 0 }));
    // A row of aeroplanes, one for each that came down
    for (const [i, x] of [-4, -2.9, -1.8, -0.7].entries()) G.marking(m, '-y', x, -y, 14.9, 1, { shape: 'plane', color: i < 3 ? 'ink:4' : 'red:4' });
    breach(m, [2.4, -y, 14.2], '-y', 1.1, { seed: 6 });
    m.fine(() => {
        G.seat(m, -2, 0, FLOOR + 0.5, { w: 3.2 });
        G.dashboard(m, 4, 0, 14.5, { w: 5.4, h: 1.3 });
        for (const s of [-1, 1]) G.lever(m, 1.6, s * 1.2, FLOOR + 0.4, 3.2, { lean: 0.3 });
        if (!torn) m.oneSided(() => { m.rod([3.9, 0, 15.2], [2.6, 0, 17], 0.12, S.fitting, { n: 5 }); m.push().move(2.6, 0, 17.6).rotY(RIGHT).torus(0, 0, 0, 0.62, 0.1, GLOW, { n: 12, k: 4 }).pop(); });
    });
}
/** Box behind the cabin: pumps, radio, the axle of both reels. */
function hydraulics(m) {
    m.box(-12.8, -5.2, 12.3, -5.9, 5.2, 18.6, PEARL, { bevel: 0.3 });
    m.detail(() => { m.box(-13.02, -3.8, 13.4, -12.7, 3.8, 17.4, NIGHT, { back: LOUVRE }); m.box(-11.6, -4.2, 18.55, -9.9, 4.2, 18.85, S.team, { bevel: 0.1 }); });
    G.handle(m, [-10.75, -2.4, 18.85], [-10.75, -0.8, 18.85], [0, 0, 0.5], BRASS); G.handle(m, [-10.75, 0.8, 18.85], [-10.75, 2.4, 18.85], [0, 0, 0.5], BRASS);
    m.both((s) => { small(m, () => m.round(0.6, (n) => m.rod([REEL.x, 5, REEL.z], [REEL.x, 9.9, REEL.z], 0.55, S.iron, { n: n + 1 }))); G.studs(m, [-12.2, s * 5.2, 13], [-6.5, s * 5.2, 13], 4, [0, s, 0]); });
    if (!isWreck(m)) G.aerial(m, -12, 4.3, 18.6, 13, { lean: 0.06 });
}
/** Heavy bracket on the inner side of a gun with its bearing. */
function bearing(m, s) {
    const [x, z] = AXIS, line = [[-3.6, FLOOR - 0.1], [2.4, FLOOR - 0.1], [1.3, z], [0.3, z + 1.5], [-1.5, z + 1.5], [-2.5, z]];
    lod(m, () => m.extrude('y', line, 4.4, 5.2, S.team), () => m.extrude('y', line, 4.4, 5.2, S.team), () => m.extrude('y', line, 4.4, 5.2, S.team, { bevel: 0.16 }));
    m.push().move(x, 4.2, z).rotX(-RIGHT);
    small(m, () => m.round(1.5, (n) => m.lathe(0, 0, [[1.5, 0], [1.5, 0.3], [1.1, 0.35], [1.1, 1.8]], BRASS, { n: n + 2, open: true, bottom: BRASS })));
    m.pop();
}
/** Reel with a belt of 30 mm cartridges that runs over a roller into the feeder of the gun. */
function reel(m, s) {
    const { x, z, r } = REEL, torn = m.damaged && s > 0, gone = isWreck(m) && s < 0;
    if (gone) return;
    m.push().move(x, GUN, z).rotX(-RIGHT);
    const inner = () => m.level(() => m.lathe(0, 0, [[4, -1.55], [4, -1.25]], PEARL, { n: 12, bottom: PEARL }), () => m.lathe(0, 0, [[4, -1.55], [4, -1.25]], PEARL, { n: 20, bottom: PEARL }));
    const outer = () => m.level(() => m.lathe(0, 0, [[4, 1.25], [4, 1.55]], PEARL, { n: 12, bottom: PEARL, top: S.team }), () => {
        m.lathe(0, 0, [[4, 1.25], [4, 1.47], [3.86, 1.55]], PEARL, { n: 22, bottom: PEARL });
        m.lathe(0, 0, [[3.2, 1.53], [3.12, 1.63]], S.team, { n: 20, bottom: null });
        for (let i = 0; i < 6; i++) m.lathe(Math.cos((i * TAU) / 6) * 2, Math.sin((i * TAU) / 6) * 2, [[0.62, 1.6], [0.56, 1.66]], S.gloom, { n: 7, bottom: null });
        m.lathe(0, 0, [[0.95, 1.6], [0.85, 2], [0.4, 2.15]], BRASS, { n: 9, bottom: null });
    });
    m.core(() => m.cyl(0, 0, -1.6, 1.6, 4, 4, PEARL, { n: 9 }));
    small(m, () => { bent(m, torn ? 0.5 : 0, outer, { size: 3 }); inner(); m.level(() => m.lathe(0, 0, [[r, -1.25], [r, 1.25]], ROUNDS, { n: 12, ...RING }), () => m.lathe(0, 0, [[r - 0.34, -1.25], [r - 0.34, 1.25]], ROUNDS, { n: 20, ...RING })); });
    m.pop();
    // Way of the belt in the plane of the gun: around the reel, over the roller, into the feeder
    const top = [x, z + r - 0.1], way = torn ? [top, [x + 2, z + r - 0.1], [x + 3.3, z + r - 0.8], [x + 3.9, z + r - 2.6], [x + 3.8, z + r - 4.6]] : [top, [x + 2.4, z + r - 0.25], [x + 4.6, z + r - 0.35], [x + 6.2, z + r - 0.8], [x + 7.6, z + r - 1.8]];
    if (!isWreck(m)) belt(m, way, Array.from({ length: 13 }, (_, i) => { const a = RIGHT + 0.14 + i * 0.165; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }));
    small(m, () => { m.round(0.5, (n) => m.rod([x + 4.4, GUN - 1.5, z + r - 0.9], [x + 4.4, GUN + 1.5, z + r - 0.9], 0.42, BRASS, { n: n + 1 })); m.beam([-6, 5, 18.2], [x + 4.4, GUN - 1.6, z + r - 0.95], 0.3, 0.5, S.fitting); });
}
/** Belt along a way [[x, z], ...] at the distance of the guns; wound = places of the cartridges that still lie on the reel. */
function belt(m, way, wound) {
    small(m, () => m.level(() => { for (let i = 0; i + 1 < way.length; i++) m.beam([way[i][0], GUN, way[i][1]], [way[i + 1][0], GUN, way[i + 1][1]], 2.3, 0.42, ROUNDS); }, () => {
        const places = [...wound];
        let rest = 0;
        for (let i = 0; i + 1 < way.length; i++) { const [a, b] = [way[i], way[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; rest < l; rest += 0.56) places.push([a[0] + ((b[0] - a[0]) * rest) / l, a[1] + ((b[1] - a[1]) * rest) / l]); rest -= l; }
        for (const [x, z] of places) m.push().move(x, GUN, z).rotX(-RIGHT).lathe(0, 0, [[0.25, -1.12], [0.25, 0.4], [0.15, 0.6], [0, 1.12]], BRASS, { n: 4, bottom: BRASS, open: true, bands: [BRASS, BRASS, TIP] }).pop();
        for (const y of [-0.55, 0.05]) for (let i = 0; i + 1 < way.length; i++) m.beam([way[i][0], GUN + y, way[i][1] - 0.02], [way[i + 1][0], GUN + y, way[i + 1][1] - 0.02], 0.22, 0.3, S.fitting);
    }));
}
/** Dish of wire mesh that turns on a mast. */
function radar(m) {
    const x = -8.2, top = 21.4;
    small(m, () => { m.round(0.6, (n) => m.lathe(x, 0, [[0.9, 18.5], [0.6, 18.9], [0.5, top]], NIGHT, { n: n + 1, bottom: null })); });
    m.part('radar', { parent: 'turret', pivot: [x, 0, top] });
    const at = (u, v, k = 0) => [x - 0.9 + (u * u + v * v * 1.6) * 0.09 + k, u, top + 1.7 + v], rows = (nu, nv, k) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => { const v = (j / nv - 0.5) * 3, w = 3.4 * Math.sqrt(1 - (v / 1.5) ** 2 * 0.45); return at((i / nu - 0.5) * 2 * w, v, k); }));
    m.core(() => m.box(x - 0.9, -3.2, top + 0.3, x - 0.6, 3.2, top + 3, PEARL));
    bent(m, m.damaged ? 0.8 : 0, () => small(m, () => {
        m.level(() => { m.skin(rows(5, 2, 0), MESH, { closed: false, crease: 60 }); m.skin(rows(5, 2, -0.04), MESH, { closed: false, crease: 60, flip: true }); }, () => { m.skin(rows(10, 4, 0), MESH, { closed: false, crease: 60 }); m.skin(rows(10, 4, -0.04), MESH, { closed: false, crease: 60, flip: true }); });
        const edge = (net) => { const [low, ...rest] = net, high = rest.pop(), way = [...low, ...rest.map((row) => row.at(-1)), ...high.reverse(), ...rest.map((row) => row[0]).reverse()]; m.pipe([...way, way[0]], 0.13, BRASS, { n: 3, open: true }); };
        m.level(() => edge(rows(5, 2, 0)), () => edge(rows(10, 4, 0)));
        for (const u of [-1.6, 1.6]) m.pipe([at(u, -1.4), at(u, 0, -0.12), at(u, 1.4)], 0.12, NIGHT, { n: 3, open: true });
    }), { size: 3 });
    small(m, () => {
        m.box(x - 0.9, -0.7, top - 0.1, x + 0.7, 0.7, top + 0.5, NIGHT, { bevel: 0.1 }); m.beam([x - 0.7, 0, top + 0.4], [x - 0.95, 0, top + 1.7], 0.5, 0.4, NIGHT);
        m.pipe([[x, 0, top + 0.4], [x + 1.6, 0, top + 0.7], [x + 1.9, 0, top + 1.6]], 0.13, BRASS, { n: 4, open: true }); m.round(0.3, (n) => m.ball(x + 1.9, 0, top + 1.75, 0.34, m.damaged ? S.gloom : GLOW, { n: n + 1, rows: 4 }));
    });
    m.anim('radar', { kind: 'spin', part: 'radar', axis: [0, 0, 1], turnsPerSecond: 0.6 });
    m.part('turret');
}

// ---------------------------------------------------------------- guns
function guns(m) {
    const pivot = [AXIS[0], 0, AXIS[1]], axis = [Math.cos(TILT), 0, Math.sin(TILT)];
    m.part('barrel', { parent: 'turret', pivot });
    atGun(m, () => m.both((s) => { m.push().move(0, GUN, 0); housing(m, s); m.pop(); m.point('muzzle', 23.2, GUN, 0); }));
    for (const [name, s] of [['barrelsR', 1], ['barrelsL', -1]]) {
        atGun(m, () => { m.part(name, { parent: 'barrel', pivot: [0, s * GUN, 0] }); m.push().move(4, s * GUN, 0).rotY(RIGHT); cluster(m, m.damaged && s > 0); m.pop(); });
        m.anim(name, { kind: 'spin', part: name, axis, turnsPerSecond: 3 });
    }
    m.part('body');
}
/** Receiver of a gun: drum of the bolts, motor below, feeder on top with its mouth to the rear, chute for the cases, pipes of the coolant. */
function housing(m, s) {
    const turned = (rows, bands, n, opt) => m.push().rotY(RIGHT).lathe(0, 0, rows, PEARL, { n, bands, bottom: NIGHT, top: S.gloom, ...opt }).pop();
    m.core(() => turned([[1.9, -5.4], [2.2, 4.2]], [PEARL], 7));
    small(m, () => m.level(() => turned([[1, -5.6], [1.9, -4.8], [1.95, -1.3], [2.25, -1.2], [2.25, 1.8], [2.2, 4.2]], [NIGHT, PEARL, PEARL, S.team, PEARL], 11), () => turned([[1, -5.6], [1.7, -5.2], [1.92, -4.6], [1.95, -1.4], [2.25, -1.3], [2.25, 1.7], [1.98, 1.9], [2, 3.2], [2.3, 3.3], [2.3, 4.2]], [NIGHT, NIGHT, PEARL, PEARL, S.team, PEARL, PEARL, BRASS, BRASS], 18)));
    small(m, () => {
        // Feeder
        m.level(() => m.extrude('y', [[-2.8, 1.4], [1.6, 1.4], [1.6, 2.8], [0.5, 3.8], [-2.8, 3.8]], -1.5, 1.5, NIGHT), () => m.extrude('y', [[-2.8, 1.4], [1.6, 1.4], [1.6, 2.8], [0.5, 3.8], [-2.8, 3.8]], -1.5, 1.5, NIGHT, { bevel: 0.14 }));
        m.poly([[-2.86, -1.25, 1.9], [-2.86, 1.25, 1.9], [-2.86, 1.25, 3.6], [-2.86, -1.25, 3.6]], [-1, 0, 0], S.gloom);
        m.extrude('y', [[-3.7, 3.5], [-2.7, 3.5], [-2.7, 3.9], [-3.6, 3.78]], -1.5, 1.5, S.team);
        // Motor
        m.round(1, (n) => m.push().move(0, 0, -2.5).rotY(RIGHT).lathe(0, 0, [[0.5, -4.9], [0.95, -4.7], [0.95, -2], [0.6, -1.8]], NIGHT, { n: n + 2, bands: [NIGHT, FIN, NIGHT] }).pop());
        m.box(-2.6, -0.5, -2.9, -1.4, 0.5, -1.6, S.fitting);
        // Chute and the bag that catches the cases
        m.extrude('y', [[-0.6, -1.7], [1.2, -1.7], [1.4, -3], [-0.8, -3]], -0.9, 0.9, S.fitting);
        m.level(() => m.box(-1, -1.1, -4.3, 1.7, 1.1, -2.9, S.canvasDark), () => m.chamfer(-1, -1.1, -4.3, 1.7, 1.1, -2.9, 0.4, S.canvasDark));
        // Axle in the bearing
        m.round(1, (n) => m.rod([0, -2.6, 0], [0, -1.6, 0], 1, S.iron, { n: n + 2, ...RING }));
    });
    if (m.damaged && s < 0) return;
    vein(m, [[-2.2, 1.5, -1.6], [-2.4, 2.2, 0], [-1, 2.45, 0.6], [2.2, 2.4, 0.7], [3.6, 2.2, 0.8]], 0.2, { clamps: 2 });
}
/** Six barrels around a shaft along Z in the present frame, held by three plates. torn = one of them is shot off. */
function cluster(m, torn) {
    const L = 19, R = 1.2, at = (i) => [Math.cos((i * TAU) / 6) * R, Math.sin((i * TAU) / 6) * R], count = [0, 1, 2, 3, 4, 5].filter((i) => !(torn && i === 1));
    m.core(() => { m.cyl(0, 0, 0, L - 0.4, 1.5, 1.5, S.iron, { n: 5 }); m.cyl(0, 0, L - 1.6, L - 0.6, 1.9, 1.9, S.bright, { n: 7 }); });
    small(m, () => {
        for (const i of count) m.level(() => m.lathe(...at(i), [[0.36, 0], [0.34, L]], S.iron, { n: 5, bottom: null, top: S.gloom }), () => m.lathe(...at(i), [[0.42, 0], [0.42, 3.2], [0.33, 3.4], [0.33, L], [0.2, L], [0.2, L - 0.8]], S.iron, { n: 7, bottom: null, top: S.gloom, bands: [S.jacket, S.iron, S.iron, S.iron, S.gloom] }));
        if (torn) m.lathe(...at(1), [[0.36, 0], [0.34, 6.4], [0.5, 7], [0.2, 6.6]], S.iron, { n: 6, bottom: null, top: S.gloom });
        const disc = (z, r, h) => m.level(() => m.lathe(0, 0, [[r, z], [r, z + h]], S.bright, { n: 9 }), () => m.lathe(0, 0, [[r - 0.12, z], [r, z + 0.1], [r, z + h - 0.1], [r - 0.12, z + h]], S.bright, { n: 14 }));
        disc(5.4, 1.75, 0.6); disc(11.4, 1.75, 0.6); disc(L - 1.9, 1.95, 1.1);
        m.level(() => m.rod([0, 0, 0], [0, 0, L], 0.5, BRASS, { n: 5 }), () => m.lathe(0, 0, [[0.55, 0], [0.55, L - 0.8], [0.72, L - 0.6], [0.6, L + 0.2], [0, L + 0.5]], BRASS, { n: 9, bottom: null, open: true }));
        tiny(m, () => { for (let i = 0; i < 6; i++) { const a = ((i + 0.5) * TAU) / 6; m.lathe(Math.cos(a) * 1.42, Math.sin(a) * 1.42, [[0.18, L - 0.9], [0.15, L - 0.62]], BRASS, { n: 5, bottom: null }); } });
    });
}

export function thresher(m) {
    m.part('body', { parent: null });
    const { up } = G.track(m, { ...TRACK, wheels: 6, r: 2.4, returns: 2, carry: 0.8, teeth: 11, pitch: 1.3, skirted: [-14, 13.8], lift: [0.3, 0.2], disc: 'steel:4.4', dish: 'holes', ...(isWreck(m) && { lost: ['L'], shed: ['L', 'R'] }) });
    hull(m, up);
    turntable(m);
    guns(m);
    glacis(m);
    m.point('smoke', -14.6, 0, 11).point('fire', -14, 2, 10.8).point('fire', 5, 10, 11).point('wound', 10, 8, 10.8).point('wound', -10, -9, 11);
    m.both(() => m.point('tow', 21.1, 4.4, 5.6).point('tow', -21, 4.6, 5.8).point('dust', -19, TRACK.y, 0.2).point('trail', -14, TRACK.y, 0));
}
