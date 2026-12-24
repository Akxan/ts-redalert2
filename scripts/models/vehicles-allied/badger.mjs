// Badger, battle tank of the blue side: 6.2 x 3.3 x 2.6 m, cast bow and turret on a welded tub, 105 mm gun, six wheels on each side, crew of four.
// Units of 12.5 cm. Order: running gear, hull, turret, gun, then what is cut into the hull. What a fight leaves of it stands where the thing itself is drawn.
import { S, facing, lod, slope, small, tiny } from '../lib/gear.mjs';
import { circle } from '../lib/Model.mjs';
import { add, norm, scale } from '../lib/math.mjs';
import { bent, breach, scar, tongue } from '../lib/wreck.mjs';
import { A, U, pierced } from '../lib/allied.mjs';
import { onPour, onRibs, pour, ribAt, ringAt } from '../lib/cast.mjs';
import { basket, bucket, crate, drape, duffel, foldedChair, helmet, hub, launcher, louvres, nightLamp, plates, shackle, sign } from './fittings.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const DECK = 12.4, SHELF = 10.6, SIDE = 8.3, EDGE = 13.1, MIDDLE = 0.5, AXIS = 15.5, ROOF = 18.2;
const WAIST = [-9.6, DECK], TAIL = [-22.6, 11.7], STERN = -24.2;
const WHEELS = [15.5, 9.4, 3.3, -2.8, -8.9, -15], WHEEL = 2.72;
const isWreck = (m) => m.state === 'wreck';

// ---------------------------------------------------------------- cast bodies
// Rib of the bow: half its width, lower and upper edge, how round its corners are (0 = a box)
const rib = (x, w, z0, z1, round) => { const h = (z1 - z0) * 0.34 * round, c = w * (1 - 0.3 * round); return ribAt(x, [[z1, 0], [z1, w * 0.5], [z1, c], [z1 - h, w], [(z0 + z1) / 2, w], [z0 + h, w], [z0, c], [z0, w * 0.5], [z0, 0]]); };
const BOW = [rib(15.2, SIDE, 3.5, DECK, 0.1), rib(17.2, SIDE, 3.5, DECK + 0.1, 0.16), rib(19.7, 8.2, 3.7, 10.8, 0.5), rib(21.9, 7.7, 4.2, 9.4, 0.8), rib(23.5, 6.7, 5.1, 8.3, 1), rib(24.4, 5.4, 6, 7.4, 1)];
// Rings of the turret: from the foot in its race over the widest place to the roof, with the bustle growing out behind
const round = (r) => [0, 20, 44, 68, 92, 114, 134, 152, 168, 180].map((a) => [MIDDLE + r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)]);
const TURRET = [
    ringAt(12.8, round(8.6)), ringAt(13.4, round(9.4)),
    ringAt(14.2, [[12.4, 0], [11.9, 3.2], [9.9, 6.6], [6, 9], [0.7, 10.1], [-4.6, 9.4], [-8.4, 7.4], [-12, 6.5], [-14, 5.2], [-14.4, 0]]),
    ringAt(15.5, [[13, 0], [12.5, 3.4], [10.5, 7], [6.4, 9.5], [0.7, 10.6], [-4.8, 9.8], [-8.8, 7.7], [-12.8, 6.8], [-15.2, 5.6], [-15.6, 0]]),
    ringAt(16.8, [[12, 0], [11.5, 3.2], [9.5, 6.5], [5.7, 8.7], [0.5, 9.7], [-4.7, 9], [-8.6, 7.2], [-12.5, 6.4], [-14.8, 5.3], [-15.2, 0]]),
    ringAt(17.8, [[9.8, 0], [9.4, 2.8], [7.8, 5.5], [4.4, 7.4], [0.1, 8.2], [-4.6, 7.8], [-8.2, 6.5], [-11.8, 5.8], [-13.9, 4.8], [-14.3, 0]]),
    ringAt(ROOF, [[7.8, 0], [7.5, 2.5], [6.2, 4.8], [3.3, 6.4], [-0.3, 7.1], [-4.4, 6.8], [-7.7, 5.7], [-10.9, 5.1], [-12.8, 4.2], [-13.2, 0]]),
];
const onTurret = (angle, z) => onPour(TURRET, angle, z), onBow = (x, y, up = 0) => { const { p, n } = onRibs(BOW, x, y); return add(p, scale(n, up)); };

// ---------------------------------------------------------------- hull
function hull(m) {
    m.part('body', { parent: null });
    m.extrude('y', [[-20.6, 3.5], [15.2, 3.5], [15.2, DECK], WAIST, TAIL, [STERN, 10.2], [STERN, 6.4]], -SIDE, SIDE, A.armour, { sides: [A.armourDark, A.armour, A.armour, A.armour, A.armour, A.armour, A.armourDark] });
    pour(m, BOW, A.cast, { near: [1, 1], fine: [2, 1] });
    U.seam(m, [[15.2, -8.36, 10.7], [15.2, -8.3, 12], [15.2, -7.8, DECK + 0.02], [15.2, 7.8, DECK + 0.02], [15.2, 8.3, 12], [15.2, 8.36, 10.7]], 0.11);
    // Race of the turret
    small(m, () => m.round(8, (n) => m.lathe(MIDDLE, 0, [[9.7, DECK - 0.05], [9.5, DECK + 0.3], [8.2, DECK + 0.42]], S.fitting, { n, ...RING })));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 8.4, 20).map(([x, y]) => [x, y, DECK + 0.05]), [0, 0, 1], S.gloom);
    m.both((s) => { shelf(m, s); lamps(m, s); stern(m, s); });
    engine(m);
    boxesRight(m);
    m.push().scale(1, -1, 1); boxesLeft(m); m.pop();
    phone(m);
    // Tow rope, laid ready over the bow from one shackle to the other
    const over = [[22.9, 5.4], [21.8, 4.5], [20.5, 3.7], [19.3, 2.9], [18.6, 1.7], [18.4, 0], [18.6, -1.7], [19.3, -2.9], [20.5, -3.7], [21.8, -4.5], [22.9, -5.4]].map(([x, y]) => onBow(x, y, 0.16));
    U.towCable(m, m.damaged ? [...over.slice(5).reverse(), [18.9, 7.9, 12.2], [18.4, 11.4, 13], [18.6, 13.8, 11.6], [19.2, 14.2, 6]] : over, { r: 0.16, mat: S.fitting });
    scar(m, 'top', 20.4, 1.5, 10.6, 3, 0.4); scar(m, 'top', 18.6, -2.8, 11.7, 2.4, -0.5);
}
// Sheet above the belt and the skirt that hangs from its edge.
function shelf(m, s) {
    const torn = m.damaged && s > 0, sheet = { y0: SIDE - 0.1, y1: EDGE, z: SHELF, rear: 2.8, drop: 2.2, brackets: 2, ribs: 0 };
    bent(m, isWreck(m) ? 0.45 : 0, () => U.fender(m, { x0: -21.6, x1: 19.6, front: torn ? 0 : 4.4, ...sheet }), { seed: s + 2 });
    if (!torn) U.mudFlap(m, 23.95, 10.7, SHELF - 2.1, 4.6, 1.3);
    if (torn) tongue(m, 19.6, 1, SIDE, EDGE, SHELF, 2.8, [-1, 1.1], A.armour, { seed: 5 });
    const lost = (i) => m.damaged && (s > 0 ? i === 2 || (isWreck(m) && i > 3) : isWreck(m) && i === 1), askew = (i) => (m.damaged && (s > 0 ? i === 3 : i === 4) ? 0.22 : 0);
    plates(m, { x0: -17.2, x1: 20.6, y: EDGE + 0.06, z0: 6.3, z1: SHELF - 0.4, lost, bent: askew });
    U.mudFlap(m, -24.2, 10.8, SHELF - 1.9, 4.2, 2.2);
}
// Driving lamp and beside it a hooded one for the night, on a bracket that stands on the bow.
function lamps(m, s) {
    const { p } = onRibs(BOW, 20.6, 6.3);
    small(m, () => m.box(19.5, 4.5, p[2] - 0.5, 21.3, 7.2, p[2] + 0.5, A.armour, { bevel: 0.12 }));
    U.headlamp(m, 20.6, 6.3, p[2] + 2, 0.8, { broken: m.damaged && (s < 0 || isWreck(m)) });
    nightLamp(m, 20.8, 4.9, p[2] + 1.2);
    shackle(m, '+x', 23.2, 5.4, 8.1);
}
// Doors of slats through which the engine blows out, lamps, lugs for the tow rope.
function stern(m, s) {
    louvres(m, '-x', STERN, 3.3, 8.4, 5.4, 3.1, { exhaust: true });
    shackle(m, '-x', STERN, 7.3, 7.6);
    small(m, () => m.box(-24.6, 10.5, SHELF - 2.1, -24.2, 12.9, SHELF - 1.2, S.fitting));
    if (!isWreck(m) || s < 0) U.tailLamp(m, -24.6, 11.7, SHELF - 1.65);
    tiny(m, () => U.handle(m, [-23.4, 1.2, 11], [-23.4, 5.4, 11], [-0.4, 0, 0.35]));
}
function engine(m) {
    slope(m, TAIL, WAIST, (l) => {
        m.both(() => { for (const x of [0.9, 6.7]) U.engineGrille(m, x, 0.8, x + 5, 7.5, 0, { across: 'y', pitch: 0.8, deep: 1.8, mat: A.armour, frame: A.armour }); });
        small(m, () => m.box(0.7, -0.42, 0, l - 0.4, 0.42, 0.34, A.armour, { bevel: 0.1 }));
        U.studs(m, [1.2, 0, 0.34], [l - 1, 0, 0.34], 9);
        m.fine(() => U.travelLock(m, 0.7, 0, 0.3, { h: 2.6, r: 0.9 }));
        if (isWreck(m)) breach(m, [9.3, 4.2, 0.2], 'top', 2.7, { seed: 2 });
    });
}
// Telephone with which the infantry behind the tank talks to its crew.
function phone(m) {
    small(m, () => m.box(-25.1, 6.4, 9.9, -23.6, 8, 11.9, A.sheet, { bevel: 0.16 }));
    tiny(m, () => { m.box(-25.2, 6.6, 10.2, -25.05, 7.8, 11.6, A.team, { bevel: 0.05 }); m.box(-25.3, 6.75, 10.7, -25.15, 6.95, 11.1, S.bright); });
    U.hose(m, [[-24.4, 6.4, 10.3], [-24.5, 5.9, 9.9], [-24.25, 5.8, 10.4]], 0.1);
}
// What stands on the fenders: boxes for tools and rations, the air filters of the engine, a camouflage net, hand tools.
function boxesRight(m) {
    U.stowage(m, 9.4, 8.7, SHELF, 18.4, 12.9, SHELF + 2, { lids: 2, ribs: false });
    filter(m, -5.6, 4.4);
    if (!m.damaged) U.tools(m, 'top', -19, 9.3, SHELF, ['shovel', 'axe', 'bar'], { gap: 1.3 });
}
function boxesLeft(m) {
    U.stowage(m, 12.6, 8.7, SHELF, 18.4, 12.9, SHELF + 2, { ribs: false });
    if (!isWreck(m)) U.tarpaulin(m, [6, 9.9, SHELF + 1], [12.2, 9.9, SHELF + 1], 0.98, { straps: 2, mat: A.duffel });
    filter(m, -5.6, 4.4);
    breach(m, [-1, 11.4, SHELF + 2.1], 'top', 1.35, { seed: 3 });
    U.stowage(m, -18.8, 8.9, SHELF, -9, 12.7, SHELF + 1.7, { lids: 2, ribs: false, mat: A.armour, ajar: isWreck(m) ? [1.4, 0] : [] });
}
// Air filter of the engine in an armoured housing; its lid is held by four bolts.
function filter(m, x0, x1) {
    const y0 = 9.2, y1 = 12.8, z = SHELF + 2.1;
    m.core(() => m.box(x0, y0, SHELF, x1, y1, z, A.armour));
    small(m, () => {
        m.level(() => m.box(x0, y0, SHELF, x1, y1, z, A.armour, { bevel: 0.4 }), () => m.rounded(x0, y0, SHELF, x1, y1, z, 0.7, A.armour, { n: 2, edge: 0.45 }));
        m.box(x0 + 1, y1 - 0.1, SHELF + 0.3, x1 - 1, y1 + 0.2, z - 0.55, A.sheet);
    });
    U.bolts(m, [x0 + 1.4, x1 - 1.4].flatMap((x) => [SHELF + 0.65, z - 0.9].map((q) => [x, y1 + 0.2, q])), [0, 1, 0], 0.17);
}

// ---------------------------------------------------------------- turret
function turret(m) {
    m.part('turret', { parent: 'body', pivot: [MIDDLE, 0, DECK] });
    pour(m, TURRET, A.cast, { fine: [3, 1], leave: [1, 4] });
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 8.5, 20).map(([x, y]) => [x, y, 12.85]), [0, 0, -1], S.gloom);
    small(m, () => m.round(3.6, (n) => m.lathe(-1.6, 3.4, [[4.1, 17.2], [3.7, 18.1], [3.4, ROOF + 0.12], [2.7, ROOF + 0.12]], A.cast, { n, ...RING })));
    U.cupola(m, -1.6, 3.4, ROOF + 0.08, 2.3, { name: 'hatch0', yaw: Math.PI, blocks: 8, from: 0.4, to: Math.PI * 2 - 0.4, h: 1.4, ajar: isWreck(m) ? 1.6 : 0 });
    U.hatch(m, -1.8, -3.5, ROOF, 2.1, { name: 'hatch1', inside: 'ladder', ajar: isWreck(m) ? 1.3 : m.damaged ? 1.3 : 0 });
    U.machineGun(m, -1.6, 3.4, ROOF + 0.1, { ring: 3.5, yaw: isWreck(m) ? -0.5 : 0.1, up: isWreck(m) ? -0.25 : 0.04, high: 1.2 });
    U.sight(m, 5.15, 3.2, 17.6, { h: 1.6 });
    U.periscope(m, 1.8, -4.4, ROOF - 0.08, -0.5);
    small(m, () => m.round(1.2, (n) => m.lathe(-7.4, 0, [[1, ROOF - 0.1], [1, ROOF + 0.5], [1.4, ROOF + 0.55], [1.3, ROOF + 0.85], [0, ROOF + 1.2]], A.cast, { n: n + 1, ...RING })));
    m.both((s) => {
        const hit = m.damaged && s > 0;
        for (const [i, [a, b]] of [[0.5, 0.88], [0.9, 1.34], [1.36, 1.86]].entries()) if (!(hit && i === 1) && !(isWreck(m) && s < 0 && i === 2)) cheek(m, a, b, i);
        // The shell that tore a plate off the right cheek went into the casting behind it and took the launchers along
        if (hit) { const { p, n } = onTurret(1.1, 15.4); breach(m, p, n, 1.5, { mat: S.fitting, thick: 0.7, seed: 6 }); }
        else { const { p, n } = onTurret(0.62, 17); launcher(m, ...add(p, scale(n, 1)), { yaw: 0.62 }); }
        ear(m);
        tiny(m, () => { const { p, n } = onTurret(0.82, 17.75); U.eye(m, ...p, n, 0.4); });
    });
    bustle(m);
}
// One plate of the add-on armour, 6 cm thick: it follows the casting from the angle a to b, bolted on at its corners.
function cheek(m, a, b, i) {
    const low = 13.9, high = 16.9, at = (t, z, k) => { const { p, n } = onTurret(t, z); return add(p, scale(norm([n[0], n[1], n[2] * 0.6]), k)); };
    const draw = (n, rows) => {
        const face = (k) => Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, c) => at(a + ((b - a) * c) / n, low + ((high - low) * r) / rows, k)));
        const out = face(0.55), back = face(-0.1), edge = (p, q) => m.skin([p, q], S.team, { closed: false, crease: 5 });
        m.skin(out, S.team, { closed: false, crease: 60 });
        edge(back[0], out[0]); edge(out.at(-1), back.at(-1)); edge(out.map((r) => r[0]), back.map((r) => r[0])); edge(back.map((r) => r[n]), out.map((r) => r[n]));
    };
    m.oneSided(() => lod(m, () => draw(1, 1), () => draw(2, 2), () => draw(4, 3)));
    U.bolts(m, [a + 0.05, b - 0.05].flatMap((t) => [14.4, 16.3].map((z) => at(t, z, 0.55))), [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0.1], 0.17);
    if (i) { const { n } = onTurret((a + b) / 2, 15.3); sign(m, at((a + b) / 2, 15.3, 0.58), norm([n[0], n[1], n[2] * 0.6]), i === 1 ? 2.5 : 1.6, i === 1 ? {} : { text: '24' }); }
}
// End of the range finder that looks out of the side of the turret, its window turned to the front.
function ear(m) {
    const { p } = onTurret(1.3, 16.9);
    m.push().move(p[0], p[1] - 0.9, p[2]).rotX(-RIGHT);
    m.oneSided(() => lod(m, () => m.lathe(0, 0, [[1.5, -0.8], [1, 1.9]], A.cast, { n: 6, bottom: null }), () => m.lathe(0, 0, [[1.6, -0.8], [1.2, 1.5], [0.8, 2]], A.cast, { n: 9, bottom: null, smooth: true }), () => m.lathe(0, 0, [[1.6, -0.8], [1.3, 0.6], [1.2, 1.5], [0.8, 2]], A.cast, { n: 12, bottom: null, smooth: true })));
    small(m, () => { m.box(0.7, -0.6, 0.7, 1.44, 0.6, 1.62, A.cast, { bevel: 0.08 }); m.poly([[1.46, -0.46, 0.84], [1.46, 0.46, 0.84], [1.46, 0.46, 1.48], [1.46, -0.46, 1.48]], [1, 0, 0], S.optic); });
    m.pop();
}
// Basket behind and beside the bustle with the belongings of the crew.
function bustle(m) {
    const half = [[-7.2, 10.2], [-12.4, 9.9], [-17.4, 9], [-18.6, 7.6]], way = [...half, ...half.map(([x, y]) => [x, -y]).reverse()], inner = [[-7.2, 8.4], [-12.4, 6.6], [-14.6, 5.4], [-15.4, 3], [-15.4, -3], [-14.6, -5.4], [-12.4, -6.6], [-7.2, -8.4]];
    bent(m, m.damaged ? 0.9 : 0, () => basket(m, way, [14.2, 15.6, 17], { inner }), { size: 4, seed: 2 });
    small(m, () => m.both(() => { for (const [x, y] of [[-7.2, 8.2], [-13, 6.4], [-14.8, 3.4]]) m.rod([x, y, 14.6], y < 4 ? [x - 3.7, y, 14.2] : [x - 0.1, y + 3.4, 14.2], 0.13, S.fitting, { n: 3, ...RING }); }));
    U.aerial(m, -12.2, 4.6, 18, m.damaged ? 8 : 19, { lean: m.damaged ? 0.35 : 0.04 });
    if (!isWreck(m)) m.fine(() => U.aerial(m, -12.2, -4.6, 18, 15, { lean: 0.07 }));
    for (const x of [-8.7, -11.7]) U.jerrycan(m, x, 9.05 + (x + 8.7) * 0.12, 14.25, -0.06, S.can, { strap: false });
    helmet(m, [-18.75, -3, 16.2], [-1, 0, 0.2]);
    bucket(m, [-19.05, -6.4, 17.1]);
    if (!isWreck(m)) softLoad(m);
}
function softLoad(m) {
    crate(m, -18.2, 2.6, 14.25, -15.8, 7.1, 16.5);
    U.tarpaulin(m, [-17, -6.4, 15.3], [-17, 1.8, 15.3], 1.05, { straps: 3 });
    duffel(m, [-16.8, -5.6, 17], [-16.9, -0.2, 17], 0.86);
    duffel(m, [-13.4, -8, 15.3], [-8, -8.9, 15.3], 0.95, A.blanket);
    if (!m.damaged) foldedChair(m, [-14.6, -9.3, 14.4], [2.6, 0, 3.4], [0, 0.06, 0]);
    drape(m, [-18.6, 3.2, 17.05], [-18.6, 6, 17.05], m.damaged ? [3.6, 0.9] : [2, 0.9]);
}

// ---------------------------------------------------------------- gun
function gun(m) {
    m.part('barrel', { parent: 'turret', pivot: [9.6, 0, AXIS] });
    U.mantlet(m, 14.8, 0, AXIS, { w: 7.4, h: 4.2, d: 2.3, r: 1 });
    U.gaiter(m, 12.8, 10.2, 0, AXIS, 7.2, 4.1, { folds: 2, mat: A.belt });
    searchlight(m, 14.4, 18.1);
    U.gunBarrel(m, 14.6, 40, 0, AXIS, 0.6, { root: 1, sleeve: 0.42, evacuator: 0.54, recoil: true, n: 12 });
    m.part('tube');
    // Rings of paint, one for each tank it has met
    tiny(m, () => { for (const x of [35.8, 36.5, 37.2]) m.push().move(x, 0, AXIS).rotY(RIGHT).lathe(0, 0, [[0.63, 0], [0.63, 0.3]], S.white, { n: 12, ...RING }).pop(); });
}
// Large lamp above the gun in a box with rounded corners, on two arms, with its cable.
function searchlight(m, x, z) {
    m.part('barrel');
    m.push().move(x - 1.6, 0, z);
    if (m.damaged) m.rotX(0.2).rotY(-0.24);
    m.core(() => m.box(-1.6, -2.2, 0, 1.6, 2.2, 3.2, A.armour));
    small(m, () => {
        m.push().move(-1.6, 0, 1.6).rotY(RIGHT);
        m.level(() => m.box(-1.6, -2.2, 0, 1.6, 2.2, 3.2, A.armour, { bevel: 0.3 }), () => m.rounded(-1.6, -2.2, 0, 1.6, 2.2, 3.2, 0.5, A.armour, { n: 2, edge: 0.22, steps: 1 }));
        m.round(1.4, (n) => m.lathe(0, 0, [[1.4, 3.15], [1.45, 3.5], [1.2, 3.5], [1.16, 3.3]], S.fitting, { n: n + 2, ...RING }));
        m.texels(9, () => m.poly(circle(0, 0, 1.2, 12).map(([a, b]) => [a, b, 3.34]), [0, 0, 1], m.damaged ? S.gloom : S.lens));
        m.pop();
        for (const y of [-1.5, 1.5]) m.box(-0.8, y - 0.3, -0.9, 0.6, y + 0.3, 0.05, S.fitting);
    });
    m.pop();
    tiny(m, () => U.hose(m, [[x - 3.2, 1.3, z + 0.8], [x - 4.6, 1.8, z + 0.6], [x - 6.2, 1.9, 17.6]], 0.14));
}

export function badger(m) {
    m.part('body', { parent: null });
    const gear = { x0: -24.4, x1: 24.2, y: 10.8, w: 4.5, h: 8.8, wheels: WHEELS, r: WHEEL, teeth: 11, pitch: 1.36, returns: 1, carry: 0.75, lift: [0.3, 0.2], disc: pierced(WHEELS.map((x) => [x, WHEEL + 0.56]), 1.6, 0.34), dish: 'dish', horns: 0, arms: false };
    const { drive, other } = U.track(m, { ...gear, ...(isWreck(m) ? { lost: ['R'], shed: ['L', 'R'], fallen: { R1: [17.5, 24] } } : m.damaged && { shed: ['L4'] }) });
    m.both(() => { hub(m, drive, 1.9, SIDE - 0.1, 8.9); hub(m, other, 1.2, 7.2, 8.9); });
    if (isWreck(m)) fallenBelt(m);
    hull(m);
    turret(m);
    gun(m);
    m.part('body');
    // The driver sits in front on the right; his lid turns away outwards below the turret
    m.push().scale(1, -1, 1);
    U.hatch(m, 14.4, -4, DECK, [3.4, 4.2], { name: 'hatch2', swing: true, deep: 7.6, ajar: isWreck(m) ? 1.7 : 0 });
    m.pop();
    for (const [y, a] of [[2.3, -0.4], [4, 0], [5.7, 0.4]]) U.periscope(m, 17, y, onBow(17, y)[2], a);
    small(m, () => m.round(1.2, (n) => m.lathe(13.4, -4.4, [[1.2, DECK - 0.05], [1.2, DECK + 0.2], [1.4, DECK + 0.25], [1.3, DECK + 0.4], [0, DECK + 0.6]], A.cast, { n: n + 1, ...RING, smooth: true })));
    m.point('smoke', -15, 0, 12.4).point('fire', -14, -3, 12.4).point('fire', 3, 9, 12).point('wound', 10, 8, 11).point('wound', -10, -8, 11);
    m.both(() => m.point('tow', 23.8, 5.4, 8.1).point('tow', -24.8, 7.3, 7.6).point('dust', -21, 10.8, 0.2).point('trail', -16, 10.8, 0));
}
// The right belt has run off its wheels and lies beside the tank, one end thrown over the other.
function fallenBelt(m) {
    m.part('trackR0');
    m.push().move(1, 17).rotZ(-0.06);
    U.chain(m, [[25, 0.42], [12, 0.42], [0, 0.42], [-14, 0.42], [-18.4, 0.6], [-19.6, 1.5], [-18.2, 2.2], [-14, 1.6], [-7, 1.35], [-1, 1.35]], -2.25, 2.25, { pitch: 1.36 });
    m.pop();
}
