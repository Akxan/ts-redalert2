// Lasher: light tank of the violet side in the scale of life, 5.6 x 3.1 x 2.3 m, 17 t, three men. Units of 12.5 cm.
// Gun, crew and roof form one head that tips as a whole in a cradle, so that the gun needs no slit; folds of cloth close the gap. Smooth shells cover the belts.
import { circle } from '../lib/Model.mjs';
import { G, M, S, facing, lod, onCasting, oval, slope, small, tiny } from '../lib/gear.mjs';
import { add, scale, sub } from '../lib/math.mjs';
import { bent, breach, scar } from '../lib/wreck.mjs';
import { BRASS, COPPER, RIGHT, RING } from './currents.mjs';
import { CARPET, FOLDS, GLOW, LINING, LOUVRE, NIGHT, NIGHT_CAST, PEARL, carapace, eyeSlit, patch, relay, vault, vein } from './violet.mjs';

const SIDE = 7, DECK = 9.4, MIDDLE = -1.2;
const TRACK = { x0: -21.8, x1: 21.6, y: 9.7, w: 4, h: 7.8 };
const BROW = [9.6, DECK], NOSE = [20.8, 6.2], CHIN = [20.2, 4.6], STERN = [-20.6, 8.6], HEEL = [-20, 4.6];
/** Bearings on which the head tips. */
const PIVOT = [MIDDLE + 0.6, 14.3];
/** Shell over the belt: x, y inside and outside, lower edges, crest. */
const WING = vault([[-23.2, 6.9, 12, 6.4, 5.4, 6.8], [-21.6, 6.9, 12.3, 7.8, 6.4, 8.7], [-18.4, 6.9, 12.4, 8.9, 7.4, 10.3], [-11, 6.9, 12.4, 9, 7.7, 11], [2, 6.9, 12.4, 9, 7.7, 11.1], [12, 6.9, 12.4, 8.3, 7.5, 10.3], [17.5, 6.9, 12.3, 6.7, 6.6, 8.9], [21.4, 7, 12.1, 5.6, 5.2, 6.8], [23, 7.2, 11.8, 4.7, 4.3, 5.1]]);
const CUTS = [[-23.2, -18, -6, 9, 17, 23], [-23.2, -21, -17.6, -9, 3, 12, 17, 20.6, 23], [-23.2, -22.2, -20.6, -18, -14, -7, 1, 7, 11.6, 15, 18, 20.4, 22, 23]];
/** Rings of the head from its belly to the roof: height, half length, half width, middle, squareness, longer front. */
const HEAD = [[11.9, 5.2, 4, -0.4, 2.4], [12.8, 8, 4.8, -0.8, 2.6], [14.2, 10.4, 5.1, -1.6, 2.7, 1.05], [15.3, 10.4, 5.1, -1.8, 2.7, 1.02], [16.7, 8.9, 4.6, -2.4, 2.7], [17.5, 7.3, 3.9, -2.9, 2.7], [17.75, 6.7, 3.5, -3, 2.7]], ROOF = 17.72;
const isWreck = (m) => m.state === 'wreck';
const onWing = (x, t) => ({ p: WING(x, t), n: sub(WING(x, t, 1), WING(x, t)) });
/** The tail of the head carries the colours of its owner behind a line of brass. */
const HEAD_PAINT = M.make((o, s, t, w, h, X) => M.set(o, X < -8.2 ? 'team:4.4' : X < -7.9 ? 'gold:4' : 'white:4.4'), { place: true });

// ---------------------------------------------------------------- hull
function hull(m) {
    m.part('body', { parent: null });
    m.extrude('y', [[-18.6, 3.2], [16.4, 3.2], CHIN, NOSE, BROW, [-19.2, DECK], STERN, HEEL], -SIDE, SIDE, NIGHT);
    small(m, () => m.level(() => m.lathe(MIDDLE, 0, [[7.3, DECK - 0.1], [6.8, DECK + 0.25]], S.fitting, { n: 14, ...RING }), () => m.lathe(MIDDLE, 0, [[7.4, DECK - 0.1], [7.2, DECK + 0.25], [6.8, DECK + 0.28]], S.fitting, { n: 26, ...RING })));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 6.6, 16).map(([x, y]) => [x, y, DECK + 0.05]), [0, 0, 1], S.gloom);
    m.both((s) => { wing(m, s); running(m); });
    engine(m);
    stern(m);
}
/** Shell over a belt with three lids, a rim of brass, a slit of light in its bow, slats at its end, plates below it. */
function wing(m, s) {
    const hurt = m.damaged && s < 0;
    if (isWreck(m) && s > 0) { shell(m, 4.6, 99); small(m, () => patch(m, WING, [14, 16.4], [0.26, 0.74], 0.12, NIGHT, { nx: 1 })); return; }
    shell(m);
    if (hurt) { const { p, n } = onWing(-13.2, 0.36); breach(m, p, n, 1.5, { mat: S.bright, seed: 5 }); }
    for (const [i, x] of [-9.6, -4, 1.6].entries()) lidOn(m, x, hurt && i === 1);
    small(m, () => {
        m.level(() => patch(m, WING, [-21, 20.4], [0.004, 0.05], 0.12, BRASS, { nx: 7, nt: 1 }), () => patch(m, WING, [-21, 20.4], [0.004, 0.05], 0.12, BRASS, { nx: 14, nt: 1 }));
        patch(m, WING, [14, 16.4], [0.26, 0.74], 0.12, NIGHT, { nx: 1 });
        patch(m, WING, [14.8, 15.7], [0.32, 0.68], 0.2, m.damaged && s < 0 ? S.gloom : GLOW, { nx: 1 });
        m.level(() => patch(m, WING, [-20.6, -15.6], [0.27, 0.73], 0.12, LOUVRE, { nx: 2 }), () => { patch(m, WING, [-20.8, -15.4], [0.26, 0.74], 0.07, LINING, { nx: 3 }); for (let i = 0; i < 6; i++) patch(m, WING, [-20.5 + i * 0.86, -20.05 + i * 0.86], [0.28, 0.72], 0.32, NIGHT, { nx: 1, foot: 0.02 }); });
        // Joints of the shell
        tiny(m, () => { for (const x of [-14.2, 8.4]) patch(m, WING, [x, x + 0.34], [0.03, 0.97], 0.09, PEARL, { nx: 1, nt: 8 }); });
    });
    G.skirt(m, { x0: -15.6, x1: 13.6, y: 11.95, z0: 4.8, z1: 8.2, t: 0.25, plates: 4, mats: [S.team], hinges: false, lost: (i) => (isWreck(m) ? i % 2 === 1 : hurt && i === 2), bent: (i) => (m.damaged && i === 0 ? 0.16 : 0) });
}
/** All of a shell, or the piece of it from x0 to x1. */
function shell(m, x0 = -99, x1 = 99) {
    carapace(m, WING, CUTS.map((list) => [...(x0 > -99 ? [x0] : []), ...list.filter((x) => x > x0 + 0.5 && x < x1 - 0.5), ...(x1 < 99 ? [x1] : [])]));
}
// Lid over filters, batteries, tools: it follows the shell; two hinges, a grip.
function lidOn(m, x, torn) {
    small(m, () => {
        if (torn) { patch(m, WING, [x + 0.2, x + 4.6], [0.29, 0.61], 0.05, S.gloom, { nx: 1 }); return; }
        m.level(() => patch(m, WING, [x, x + 4.8], [0.27, 0.63], 0.16, PEARL, { nx: 1 }), () => patch(m, WING, [x, x + 4.8], [0.27, 0.63], 0.16, PEARL, { nx: 2, nt: 4 }));
        tiny(m, () => { for (const u of [0.8, 3.2]) patch(m, WING, [x + u, x + u + 0.8], [0.6, 0.66], 0.26, BRASS, { nx: 1, nt: 1 }); });
    });
    if (!torn) G.handle(m, WING(x + 1.5, 0.35, 0.14), WING(x + 3.3, 0.35, 0.14), scale(onWing(x + 2.4, 0.35).n, 0.45), BRASS, 0.1);
}
function running(m) {
    G.towHook(m, 20.6, 4.6, 5.2);
    // Housing of the drive that carries the sprocket, crank of the idler
    small(m, () => { m.push().move(-18.4, SIDE - 0.1, 4.6).rotX(-RIGHT); m.round(1.4, (n) => m.lathe(0, 0, [[1.4, 0], [1.3, 0.6], [0.9, 1], [0.75, 2.2]], NIGHT_CAST, { n, bottom: null, open: true })); m.pop(); m.beam([15.2, 7.3, 4.8], [18.4, 7.3, 4.5], 0.6, 1.1, S.fitting); m.rod([18.4, 7, 4.5], [18.4, 8.8, 4.5], 0.5, S.fitting, { n: 6, ...RING }); });
}
/** Two fans, an air intake and brass caps on the deck behind the turret. */
function engine(m) {
    m.both(() => G.fanGrille(m, -14.9, 3.5, DECK, 2.4, { mat: S.fitting, deep: 1.2 }));
    G.engineGrille(m, -11.6, -4.8, -8.9, 4.8, DECK, { across: 'y', deep: 1.2 });
    small(m, () => { for (const y of [-1, 1]) m.round(0.7, (n) => m.lathe(-18.1, y * 5.4, [[0.8, DECK - 0.05], [0.8, DECK + 0.3], [0.55, DECK + 0.42]], BRASS, { n: n + 2, bottom: null })); m.box(-18.8, -3, DECK - 0.05, -18, 3, DECK + 0.22, NIGHT, { bevel: 0.08 }); });
    breach(m, [-10.4, 5.6, DECK], 'top', isWreck(m) ? 1.4 : 1.1, { seed: 3 });
}
/** Exhausts of copper, hooks, lamps, number. */
function stern(m) {
    const at = (y, z, fn) => facing(m, [STERN[0] + ((STERN[1] - z) * (HEEL[0] - STERN[0])) / (STERN[1] - HEEL[1]), y, z], [HEEL[1] - STERN[1], 0, STERN[0] - HEEL[0]], fn);
    m.both(() => {
        G.exhaust(m, [[-19.8, 3.4, 7], [-22, 3.4, 7], [-23.2, 3.4, 8.2]], 0.6, { shield: false, mat: COPPER });
        at(4.6, 5.8, () => G.towHook(m, 0, 0, 0, { side: 'here' }));
        at(5.7, 7.7, () => G.tailLamp(m, 0, 0, 0, { side: 'here', w: 1.4 }));
    });
    at(0, 6.8, () => G.numberPlate(m, 'here', 0, 0, 0, 'A-12'));
}
/** Long sloping plate in front with the hatch of the driver, lamps, and the owner's plate with the eye. */
function glacis(m) {
    m.part('body');
    const on = (x) => BROW[1] - ((x - BROW[0]) * (BROW[1] - NOSE[1])) / (NOSE[0] - BROW[0]);
    slope(m, BROW, NOSE, () => {
        G.hatch(m, 3, 0, 0, [3.4, 4.2], { name: 'hatch2', yaw: Math.PI, swing: true, deep: 4.8, inside: 'none', mat: PEARL, rim: NIGHT, ajar: isWreck(m) ? 1.8 : 0 });
        for (const y of [-1.5, 0, 1.5]) G.periscope(m, 5.6, y, 0, y * 0.16, 0.9);
        if (!isWreck(m)) { G.plate(m, 7, -3.3, -0.05, 10.8, 3.3, 0.34, S.team, { bolts: 3, bevel: 0.16 }); m.push().move(8.9, 0, 0.34).rotZ(RIGHT); G.marking(m, 'top', 0, 0, 0, 3.2, { shape: 'eye' }); m.pop(); }
        scar(m, 'top', 5, -4.6, 0, 2.8, 0.5);
    });
    if (!m.damaged) G.towCable(m, [[20.2, 4.2], [16.4, 4.1], [12.4, 4.4], [10.6, 5.2], [11.3, 6.1], [15.6, 6.3]].map(([x, y]) => [x, y, Math.min(DECK, on(x)) + 0.14]));
    for (const s of [-1, 1]) if (!(m.damaged && s > 0)) G.headlamp(m, 17.8, s * 5.4, on(17.8) + 1.4, 0.78, { mat: BRASS, guard: false, broken: isWreck(m) });
}

// ---------------------------------------------------------------- turret
/** The lower half only turns: a low drum, two cheeks with the bearings, folds of cloth up to the head. */
function cradle(m) {
    m.part('turret', { parent: 'body', pivot: [MIDDLE, 0, DECK] });
    lod(m, () => m.cyl(MIDDLE, 0, DECK, 10.9, 6.4, 6.2, NIGHT, { n: 9 }), () => m.lathe(MIDDLE, 0, [[6.6, DECK - 0.05], [6.6, DECK + 0.5], [6.2, DECK + 0.6], [6.1, 10.9]], NIGHT, { n: 14, bottom: null }), () => m.lathe(MIDDLE, 0, [[6.6, DECK - 0.05], [6.6, DECK + 0.45], [6.5, DECK + 0.52], [6.2, DECK + 0.55], [6.2, 10.7], [6, 10.9]], NIGHT, { n: 26, bottom: null }));
    G.boltRing(m, MIDDLE, 0, DECK + 0.52, 6.36, 18, 0.12);
    small(m, () => { const fold = (n, list) => m.skin(list.map(([z, a, b]) => oval(MIDDLE + 0.3, 0, a, b, 2.3, n, z)), FOLDS, { crease: 50 }); m.level(() => fold(12, [[10.7, 6, 5.2], [12, 5.9, 4.8], [13.5, 5.4, 4.4]]), () => fold(24, [[10.7, 6, 5.2], [11.05, 6.2, 5.3], [11.4, 5.8, 4.9], [11.75, 6.1, 5.1], [12.1, 5.7, 4.7], [12.45, 6, 4.9], [12.8, 5.5, 4.5], [13.15, 5.8, 4.7], [13.5, 5.4, 4.4]])); });
    m.both((s) => cheek(m, s));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 6.5, 16).map(([x, y]) => [x, y, DECK + 0.02]), [0, 0, -1], S.gloom);
}
function cheek(m, s) {
    const [x, z] = PIVOT, line = [[-2.4, 10.2], [2.6, 10.2], [5.2, 12.4], [4.2, 14.9], [1.5, 16], [-1.5, 16], [-4.8, 14.6], [-5.2, 12.6]].map(([a, b]) => [x + a, b]);
    m.core(() => m.extrude('y', line, 5.35, 6.5, S.team));
    m.detail(() => m.level(() => m.extrude('y', line, 5.35, 6.5, S.team), () => m.extrude('y', line, 5.35, 6.5, S.team, { bevel: 0.22 })));
    m.push().move(x, 6.4, z).rotX(-RIGHT);
    small(m, () => m.round(1.4, (n) => m.lathe(0, 0, [[1.5, 0], [1.4, 0.4], [0.8, 0.5], [0.6, 0.7]], BRASS, { n: n + 2, bottom: null })));
    G.boltRing(m, 0, 0, 0.4, 1.1, 6, 0.11);
    m.pop();
    G.marking(m, '+y', x - 3, 6.5, 13.4, 2.3, { shape: 'eye' });
    G.marking(m, '+y', x + 3, 6.5, 12.9, 1.3, { text: '12' });
    G.smokeLaunchers(m, x + 3.6, 6.4, 14.4, { n: 3, yaw: 0.6, spread: 0.5 });
    if (s > 0) breach(m, [x - 1.4, 6.5, 11.8], '+y', 1.1, { seed: 4 });
}
/** The upper half tips with the gun: smooth cast head with two eyes, hatches of commander and loader, sight, and what the crew has hung on it. */
function head(m) {
    m.part('barrel', { parent: 'turret', pivot: [PIVOT[0], 0, PIVOT[1]] });
    G.casting(m, HEAD, HEAD_PAINT, { n: 34, crease: 40, finish: 'plate' });
    small(m, () => m.poly(oval(HEAD[0][3], 0, HEAD[0][1], HEAD[0][2], HEAD[0][4], 14, HEAD[0][0] + 0.05), [0, 0, -1], NIGHT));
    for (const [angle, dead] of [[0.46, false], [-0.46, m.damaged]]) { const { p, n } = onCasting(HEAD, angle, 15.6); facing(m, p, n, () => eyeSlit(m, 2.4, 0.5, { dead })); }
    G.hatch(m, -1.5, -1.6, ROOF, 1.85, { name: 'hatch0', blocks: 5, mat: PEARL, rim: NIGHT, ajar: isWreck(m) ? 1.5 : 0 });
    G.hatch(m, -5.8, 1.6, ROOF, 1.65, { name: 'hatch1', inside: 'ladder', deep: 5, mat: PEARL, rim: NIGHT, ajar: isWreck(m) ? 1.62 : m.damaged ? 1.7 : 0 });
    G.sight(m, 2.2, 1.9, 17.3, { w: 1.8, d: 1.6, h: 1.5, mat: NIGHT });
    relay(m, -8.9, -1.4, 17.6, 0.75, { dead: m.damaged });
    if (!isWreck(m)) { G.aerial(m, -8.9, -1.4, 19.4, 15, { lean: 0.05 }); G.tarpaulin(m, [-12.9, -3.3, 15.2], [-12.9, 3.3, 15.2], 0.95, { straps: 2, mat: CARPET }); }
    // Coolant of the gun runs through copper along the roof
    const way = [[2.7, 17.4], [2.2, 17], [1.7, 16.8], [1.1, 16.7], [0.62, 16.4], [0.36, 15.9]];
    for (const s of [-1, 1]) vein(m, way.slice(m.damaged && s < 0 ? 3 : 0).map(([a, z]) => { const { p, n } = onCasting(HEAD, s * a, z); return add(p, scale(n, 0.16)); }));
    const { p, n } = onCasting(HEAD, 1.25, 14.9);
    breach(m, p, n, 1.3, { seed: 7 });
    G.eye(m, 3, -1.6, 17.5, [0.3, 0, 1], 0.42); G.eye(m, -9.3, 2.2, 17.4, [-0.3, 0, 1], 0.42);
    gun(m);
}
/** 90 mm gun with a double brake and white rings, one for each victim. */
function gun(m) {
    const from = 10, z = PIVOT[1];
    m.push().move(7.6, 0, z).rotY(RIGHT);
    small(m, () => m.round(2.4, (n) => { m.lathe(0, 0, [[2.2, -0.4], [2.15, 1], [1.8, 1.8], [1.45, 2.1], [1.45, 2.7]], NIGHT_CAST, { n: n + 3, ...RING }); m.lathe(0, 0, [[1.4, 2.5], [1.62, 2.55], [1.62, 2.95], [0.9, 3]], BRASS, { n: n + 3, ...RING }); }));
    m.pop();
    G.gunBarrel(m, from, 30, 0, z, 0.56, { root: 0.98, evacuator: 0.5, brake: 'double', mat: NIGHT, tip: S.iron, recoil: true });
    m.part('tube');
    m.push().move(from, 0, z).rotY(RIGHT);
    tiny(m, () => { for (const u of [4.4, 5, 5.6, 6.2]) m.lathe(0, 0, [[0.86, u], [0.9, u + 0.02], [0.89, u + 0.26], [0.84, u + 0.28]], S.white, { n: 12, ...RING }); });
    small(m, () => { for (const u of [2.2, 15.2]) m.round(0.9, (n) => m.lathe(0, 0, [[0.55, u - 0.1], [u < 9 ? 1.08 : 0.74, u], [u < 9 ? 1.06 : 0.74, u + 0.5], [0.55, u + 0.6]], BRASS, { n: n + 2, ...RING })); });
    m.pop();
    m.part('barrel');
}
/** The belt that came off, and the rear half of the shell on its back beside the tank. */
function debris(m) {
    m.part('trackR0');
    m.push().move(1, 12.6).rotZ(-0.06);
    G.chain(m, [[24, 0.42], [12, 0.42], [0, 0.42], [-13, 0.42], [-17.6, 0.6], [-18.8, 1.5], [-17.4, 2.2]], -2, 2);
    m.pop();
    m.push().move(-6, 21.4, 3.1).rotZ(0.62).rotX(2.95).move(8, -9.7, -8);
    shell(m, -99, 4.2);
    m.pop();
    m.part('body');
}

export function adder(m) {
    G.track((m.part('body', { parent: null }), m), { ...TRACK, wheels: 5, r: 2.9, teeth: 11, lift: [0.3, 0.2], disc: 'steel:4.4', dish: 'dish', ...(isWreck(m) && { lost: ['R'], shed: ['L', 'R'] }) });
    if (isWreck(m)) debris(m);
    hull(m);
    cradle(m);
    head(m);
    glacis(m);
    m.point('smoke', -13.6, 0, 10.4).point('fire', -13, 2, 10.2).point('fire', 2, -9, 11).point('wound', 10, 8, 10.4).point('wound', -10, -9, 11);
    m.both(() => m.point('tow', 21.2, 4.6, 5.2).point('tow', -21, 4.6, 5.8).point('dust', -19, TRACK.y, 0.2).point('trail', -14, TRACK.y, 0));
}
