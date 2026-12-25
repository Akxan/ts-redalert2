// Assault tank of the red side in the scale of life: 7.4 x 4.4 x 3 m, pike nose, two 125 mm guns in one shield, six rockets on each side of the turret. Units of 12.5 cm.
// Order: running gear, hull, turret with its rocket boxes, guns, then what is cut into the hull. What a fight leaves of it stands where the thing itself is drawn.
import { roadWheel } from '../lib/belt.mjs';
import { circle } from '../lib/Model.mjs';
import { G, M, S, bore, facing, lod, onto, oval, shell, small } from '../lib/gear.mjs';
import { add, cross, lerp, norm, scale, sub } from '../lib/math.mjs';
import { bent, breach, scar } from '../lib/wreck.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const DECK = 13.6, SHELF = 11.5, SIDE = 11.2, EDGE = 17.3, MIDDLE = -1, ROOF = 21, AXIS = 17.4, GUNS = 2.9, WAIST = 16.3;
const TRACK = { x0: -28, x1: 28, y: 14.3, w: 5.8, h: 10 };
// Corners of the pike nose on the right side: tip, end of the edge in front, ridge and brow on the deck, keel. The four corners of a plate lie in one plane.
const TIP = [29.2, 0, 8.2], CHEEK = [23.6, SIDE, 8.2], RIDGE = [18.2, 0, DECK], BROW = [12.6, SIDE, DECK], KEEL = [24.6, 0, 3.6], CHIN = [19, SIDE, 3.6];
const TAIL = [-26.6, DECK], STERN = [-27.4, 10.6], HEEL = [-25, 3.6];
// Right half of the turret from above: foot, widest edge, roof
const FOOT = [[7.4, 5.6], [3.1, 9.9], [-10.2, 9.9], [-15, 7.1]], WIDE = [[9.6, 6.2], [3.6, 12.2], [-10.6, 12.2], [-16.4, 8.6]], TOP = [[4.6, 5], [0.85, 8.75], [-10.2, 8.75], [-15.2, 5.65]];
const POD = { x: -5, y: 15.1, z: 18.7, l: 15, w: 4.3, h: 6.2, tilt: 0.06 }, HOUSE = 11.2;

const isWreck = (m) => m.state === 'wreck', square = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];
/** Frame of a flat plate with four corners [lower inner, lower outer, upper outer, upper inner]: at(u, v, lift) = point on it, n = its normal, block() = armour on it. */
function plateOf(a, b, c, d) {
    const n = norm(cross(sub(b, a), sub(d, a))), at = (u, v, k = 0) => add(lerp(lerp(a, b, u), lerp(d, c, u), v), scale(n, k));
    const ring = (u0, u1, v0, v1, k, e = 0) => { const [p, q, r, s] = [at(u0, v0, k), at(u1, v0, k), at(u1, v1, k), at(u0, v1, k)], x = scale(norm(sub(q, p)), e), y = scale(norm(sub(s, p)), e); return [add(add(p, x), y), add(sub(q, x), y), sub(sub(r, x), y), sub(add(s, x), y)]; };
    /** Slab t thick on the plate between the shares u0..u1 and v0..v1, with slanted edges from near. */
    const block = (m, u0, u1, v0, v1, t, mat, bevel = 0.12) => {
        m.core(() => m.loft([ring(u0, u1, v0, v1, -0.1), ring(u0, u1, v0, v1, t)], mat, { crease: 5 }));
        m.detail(() => m.level(() => m.loft([ring(u0, u1, v0, v1, -0.1), ring(u0, u1, v0, v1, t)], mat, { crease: 5 }), () => m.loft([ring(u0, u1, v0, v1, -0.1), ring(u0, u1, v0, v1, t - bevel), ring(u0, u1, v0, v1, t, bevel)], mat, { crease: 5 })));
    };
    return { n, at, block };
}
const HALF = (half, z) => [...half.map(([x, y]) => [x, y, z]), ...half.map(([x, y]) => [x, -y, z]).reverse()];

// ---------------------------------------------------------------- hull
function hull(m) {
    m.part('body', { parent: null });
    m.both((s) => {
        const [tx, tz] = TAIL, [sx, sz] = STERN, [hx, hz] = HEEL, flat = (list) => list.map(([x, z]) => [x, SIDE, z]);
        m.poly([TIP, CHEEK, BROW, RIDGE], [1, 0.5, 2], S.armour);
        m.poly([TIP, CHEEK, CHIN, KEEL], [1, 0.5, -1], S.armourDark);
        m.poly([CHIN, CHEEK, BROW, ...flat([TAIL, STERN, HEEL])], [0, 1, 0], S.armourDark);
        m.poly([RIDGE, BROW, [tx, SIDE, tz], [tx, 0, tz]], [0, 0, 1], S.armour);
        m.poly([[tx, 0, tz], [tx, SIDE, tz], [sx, SIDE, sz], [sx, 0, sz]], [-1, 0, 0.3], S.armour);
        m.poly([[sx, 0, sz], [sx, SIDE, sz], [hx, SIDE, hz], [hx, 0, hz]], [-1, 0, -0.3], S.armourDark);
        m.poly([[hx, 0, hz], [hx, SIDE, hz], CHIN, KEEL], [0, 0, -1], S.armourDark);
        G.seam(m, [TIP, CHEEK, BROW]);
        sponson(m, s);
        nose(m, s);
        stern(m, s);
    });
    G.seam(m, [KEEL, TIP, RIDGE], 0.13);
    // Race of the turret
    small(m, () => m.level(() => m.lathe(MIDDLE, 0, [[10.6, DECK - 0.1], [10, 14.3]], S.fitting, { n: 16, ...RING }), () => m.lathe(MIDDLE, 0, [[10.8, DECK - 0.1], [10.6, DECK + 0.24], [10.1, 14.3]], S.fitting, { n: 24, ...RING })));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 9.9, 20).map(([x, y]) => [x, y, DECK + 0.05]), [0, 0, 1], S.gloom);
    engine(m);
}
// Armour over the belts with a slanted outer side, mud guards in front and behind, thick plates that hang down.
function sponson(m, s) {
    const at = (x, top) => [[x, SIDE - 0.3, SHELF - 0.24], [x, 16.9, SHELF - 0.24], [x, 17.1, Math.min(top, SHELF + 0.8)], [x, 15.4, top], [x, SIDE - 0.3, top]];
    m.loft([at(-28, SHELF + 0.06), at(-25.6, DECK - 0.05), at(12.4, DECK - 0.05), at(19.4, SHELF + 0.06)], S.armour, { crease: 5 });
    G.fender(m, { x0: 19.1, x1: 25.4, y0: SIDE, y1: EDGE, z: SHELF, front: m.damaged && s > 0 ? 0 : 3.6, rear: 0, drop: 2.2, ribs: 2, brackets: 2, mat: S.team });
    G.fender(m, { x0: -28.1, x1: -27.7, y0: SIDE, y1: EDGE, z: SHELF, front: 0, rear: 1.4, drop: 1.2, ribs: 0, brackets: 0, mat: S.team });
    // Two slabs of armour in front, thin plates behind; one of them has been replaced and never painted
    const hung = { y: 17.12, z0: 5.4, z1: 11.7 };
    G.skirt(m, { ...hung, x0: 4.4, x1: 17.4, t: 0.8, plates: 2, mats: [S.team], lost: (i) => isWreck(m) && s > 0 && i === 0, bent: (i) => (m.damaged && s < 0 && i === 1 ? 0.12 : 0) });
    G.skirt(m, { ...hung, x0: -25, x1: 4.4, t: 0.32, plates: 4, mats: s > 0 ? [S.team, S.team, S.armourDark, S.team] : [S.team], lost: (i) => (isWreck(m) ? (s > 0 ? i !== 1 : i % 2 === 0) : m.damaged && s > 0 && i === 2), bent: (i) => (m.damaged && i === (s > 0 ? 3 : 1) ? 0.22 : 0) });
    G.seam(m, [[-25.6, 15.42, DECK - 0.04], [12.4, 15.42, DECK - 0.04], [19.4, 15.42, SHELF + 0.08]]);
    G.seam(m, [[-25.6, SIDE, DECK], [12.6, SIDE, DECK]]);
    G.studs(m, [-24, 16.3, 12.96], [11, 16.3, 12.96], 8, norm([0, 1.3, 1.7]), 0.16);
    scar(m, '+y', s > 0 ? -14 : 1, 17.44, 9, 3, 0.3);
    // Where the running gear hangs on the hull: housing of the last gear wheels behind, crank that stretches the belt in front
    small(m, () => { m.push().move(-24.3, SIDE - 0.1, 5.9).rotX(-RIGHT); m.round(1.4, (n) => m.lathe(0, 0, [[2.4, 0], [2.2, 0.7], [1.1, 1.5]], S.armourDark, { n, ...RING, bottom: S.armourDark })); m.pop(); m.beam([19.6, 11.4, 6.5], [24.6, 11.4, 6.1], 0.62, 1.3, S.fitting); });
}
// The two plates of the nose on this side: blocks of armour on the upper one, hooks on the lower one, a lamp on the mud guard.
function nose(m, s) {
    const upper = plateOf(TIP, CHEEK, BROW, RIDGE), lower = plateOf(KEEL, CHIN, CHEEK, TIP);
    for (const [i, [u0, u1]] of [[0.13, 0.4], [0.42, 0.69], [0.71, 0.97]].entries()) for (const [j, [v0, v1]] of [[0.06, 0.47], [0.5, 0.91]].entries()) {
        // Where a block has been blown off the plate below it shows the blow
        if (m.damaged && s > 0 && i === 1 && j === 0) { facing(m, upper.at((u0 + u1) / 2, (v0 + v1) / 2), upper.n, () => scar(m, 'here', 0, 0, 0, 3, 0.4)); continue; }
        upper.block(m, u0, u1, v0, v1, 0.75, S.armour);
        G.bolts(m, [[u0 + 0.04, v0 + 0.08], [u1 - 0.04, v1 - 0.08]].map(([u, v]) => upper.at(u, v, 0.75)), upper.n, 0.15);
    }
    facing(m, lower.at(0.42, 0.62), lower.n, () => G.towHook(m, 0, 0, 0, { side: 'here', shackle: true }));
    // Spare shoes of the belt across the lower plate
    if (s < 0) facing(m, lower.at(0.76, 0.5, 0.04), lower.n, () => small(m, () => { m.push().move(-1.2, -1.6, 0.2).rotZ(RIGHT); G.chain(m, [[0, 0.24], [3.2, 0.24]], -1.2, 1.2, { horns: 0, pitch: 1.6 }); m.pop(); }));
    const lamp = [22.6, 14.3, SHELF + 1.7];
    G.headlamp(m, ...lamp, 0.9, { broken: m.damaged && s > 0 });
    small(m, () => m.box(21.6, 13.6, SHELF, 22.9, 15, SHELF + 0.16, S.fitting));
}

// ---------------------------------------------------------------- engine and stern
function engine(m) {
    G.engineGrille(m, -25.8, -2.2, -19.4, 2.2, DECK, { across: 'y', pitch: 0.72, bars: 3, deep: 2 });
    m.both((s) => {
        G.fanGrille(m, -22.6, 5.5, DECK, 2.7);
        G.plate(m, -18.8, 0.3, DECK - 0.05, -13, 10.6, DECK + 0.24, S.armour, { bevel: 0.1, bolts: 4 });
        G.handle(m, [-17.6, 4.4, DECK + 0.24], [-17.6, 6.2, DECK + 0.24], [0, 0, 0.5], S.fitting, 0.1);
        // A pipe of the exhaust for each half of the engine, half sunk into the deck and out over the stern: the guns must pass above it
        G.exhaust(m, [[-20.4, 9.6, DECK + 0.24], [-27, 9.6, DECK + 0.24], [-29, 9.6, DECK - 0.5]], 0.74, { shield: !m.damaged || s < 0 });
        small(m, () => m.round(1.1, (n) => m.rod([-19.4, 9.6, DECK + 0.24], [-20.9, 9.6, DECK + 0.24], 1.06, S.fitting, { n: n + 2 })));
    });
    breach(m, [-15.8, -7, DECK + 0.24], 'top', 1.9, { seed: 4 });
    // On the rear corners, outside of what the rockets sweep: a box on the right, two cans behind a rail on the left
    m.both((s) => {
        if (s > 0) { G.stowage(m, -24.3, 11.4, DECK - 0.05, -18.6, 15.2, DECK + 1.2, { lids: 1, ajar: [m.damaged ? 1.5 : 0] }); return; }
        if (!isWreck(m)) for (const x of [-22.6, -19.5]) { m.push().move(x, 11.4, DECK + 0.62).rotX(-RIGHT); G.jerrycan(m, 0, 0, 0); m.pop(); }
        const rail = [[-24.4, 11.3], [-24.4, 15.2], [-17.7, 15.2], [-17.7, 11.3]];
        const [p, q] = [rail[0], rail[3]].map(([x, y]) => [x, y, DECK - 0.1]);
        small(m, () => m.round(0.5, (n) => { m.pipe([p, ...rail.map(([x, y]) => [x, y, DECK + 0.95]), q], 0.15, S.fitting, { n: Math.max(3, n - 3), open: true }); for (const [x, y] of rail.slice(1, 3)) m.rod([x, y, DECK - 0.1], [x, y, DECK + 0.95], 0.15, S.fitting, { n: Math.max(3, n - 3), ...RING }); }));
    });
    // Rope and tools on the flat roof over the belts, where the crew walks
    if (!m.damaged) G.towCable(m, [[11.4, -12.2, DECK + 0.08], [9, -14.2, DECK + 0.08], [-4, -14.5, DECK + 0.08], [-13, -14.2, DECK + 0.08], [-16, -12.3, DECK + 0.08]], { clamps: 4 });
    if (!isWreck(m)) G.tools(m, 'top', -2, 12.2, DECK, ['shovel', 'bar'], { gap: 1.4 });
}
function stern(m, s) {
    const at = (y, z, fn) => facing(m, [STERN[0] + ((STERN[1] - z) * (HEEL[0] - STERN[0])) / (STERN[1] - HEEL[1]), y, z], [HEEL[1] - STERN[1], 0, STERN[0] - HEEL[0]], fn);
    at(8.6, 6.6, () => G.towHook(m, 0, 0, 0, { side: 'here' }));
    at(9.6, 9.5, () => G.tailLamp(m, 0, 0, 0, { side: 'here', w: 1.8 }));
    if (s > 0) return;
    m.push().scale(1, -1, 1);
    // A road wheel to spare on its bolt, the box with the telephone for those who walk behind the tank, plate, coupling
    m.push().move(-27.5, -4.6, 8.3).rotY(-RIGHT); roadWheel(m, 2.7, 1.1); m.pop();
    small(m, () => { m.box(-27.9, 2.8, 8.4, -26.6, 5.8, 11.4, S.teamDark, { bevel: 0.12 }); m.box(-28, 3.1, 8.7, -27.9, 5.5, 11, S.teamDark); m.round(0.4, (n) => m.rod([-27.6, 3.3, 8.6], [-27.4, 1.6, 6.8], 0.1, S.hose, { n: 4 })); });
    G.handle(m, [-28, 3.5, 9.2], [-28, 3.5, 10.4], [-0.3, 0, 0], S.bright, 0.09);
    G.numberPlate(m, '-x', -26.5, 0, 9.4, '9-44');
    small(m, () => { m.box(-27.4, -1, 5, -25.4, 1, 6.7, S.fitting, { bevel: 0.12 }); m.box(-28.6, -0.7, 5.4, -27.4, 0.7, 5.7, S.iron); m.box(-28.6, -0.7, 6.1, -27.4, 0.7, 6.4, S.iron); m.rod([-28.1, 0, 5], [-28.1, 0, 6.9], 0.22, S.bright, { n: 6 }); });
    m.pop();
}

// ---------------------------------------------------------------- turret
function turret(m) {
    m.part('turret', { parent: 'body', pivot: [MIDDLE, 0, DECK] });
    m.skin([HALF(FOOT, 14.2), HALF(WIDE, WAIST), HALF(TOP, ROOF)], S.armour, { crease: 5, mats: (row) => (row ? S.armour : S.armourDark) });
    m.poly(HALF(TOP, ROOF), [0, 0, 1], S.armour);
    m.poly(HALF(FOOT, 14.2), [0, 0, -1], S.armourDark);
    G.seam(m, [...HALF(TOP, ROOF), [...TOP[0], ROOF]]);
    G.seam(m, [...HALF(WIDE, WAIST), [...WIDE[0], WAIST]]);
    house(m);
    m.both((s) => {
        G.seam(m, [[...WIDE[1], WAIST], [...TOP[1], ROOF]]); G.seam(m, [[...WIDE[2], WAIST], [...TOP[2], ROOF]]);
        cheek(m, s);
        pod(m, s);
        G.eye(m, -12.6, 7.9, 19.3, norm([-0.3, 1, 0.7]), 0.5);
        G.eye(m, 2.1, 8.3, 20.2, norm([0.7, 0.7, 0.7]), 0.5);
    });
    roof(m);
    basket(m);
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 9, 20).map(([x, y]) => [x, y, 14.15]), [0, 0, -1], S.gloom);
}
// The guns stand in a housing with a flat front and a deep opening.
function house(m) {
    m.extrude('y', [[4, 20.4], [10.2, 20], [HOUSE, 19.2], [HOUSE, 15.1], [7.8, 14.3], [4, 14.3]], -6.4, 6.4, S.armour);
    onto(m, '+x', HOUSE, 0, AXIS - 0.25, () => {
        const w = 5.8, h = 1.8, wall = (d) => square(w + d, h + d);
        m.detail(() => bore(m, square(w, h), -0.5, 0.3));
        small(m, () => { shell(m, wall, [[0.36, -0.02], [0.3, 0.12], [0, 0.12], [0, -2.4]], S.armour, { mats: (row) => (row === 3 ? S.gloom : S.armour), crease: 5 }); m.poly(square(w, h).map(([a, b]) => [a, b, -2.4]), [0, 0, 1], S.gloom); });
    });
    m.both(() => { G.seam(m, [[9.9, 6.42, 16.2], [9.9, 6.42, 19.9], [4.8, 6.42, 20.36]]); G.bolts(m, [[HOUSE + 0.02, 6.1, 15.8], [HOUSE + 0.02, 6.1, 17.2], [HOUSE + 0.02, 6.1, 18.8]], [1, 0, 0], 0.16); });
}
// Two thick slabs of armour before each cheek; on the outer one the number, on the inner one the star.
function cheek(m, s) {
    const plate = plateOf([...WIDE[0], WAIST], [...WIDE[1], WAIST], [...TOP[1], ROOF], [...TOP[0], ROOF]), lost = m.damaged && s < 0;
    plate.block(m, 0.07, 0.49, -0.12, 0.8, 1.2, S.team, 0.2);
    facing(m, plate.at(0.28, 0.36, 1.2), plate.n, () => { G.marking(m, 'here', 0, 0, 0, 2.6); if (s > 0) scar(m, 'here', 1.2, -0.8, 0.06, 2.6, 0.5); });
    if (lost) breach(m, plate.at(0.74, 0.3), plate.n, 1.5, { mat: S.fitting, seed: 3, thick: 0.7 });
    else {
        plate.block(m, 0.52, 0.95, -0.12, 0.8, 1.2, S.team, 0.2);
        facing(m, plate.at(0.735, 0.36, 1.2), plate.n, () => G.marking(m, 'here', 0, 0, 0, 1.7, { text: '44' }));
    }
    for (const u of lost ? [0.07, 0.49] : [0.07, 0.49, 0.52, 0.95]) G.bolts(m, [0.02, 0.64].map((v) => plate.at(u + (u === 0.07 || u === 0.52 ? 0.05 : -0.05), v, 1.2)), plate.n, 0.17);
}
/** Box with six rockets on a trunnion that goes through the wall of the turret; a cylinder below it sets the angle. */
function pod(m, s) {
    const { x, y, z, w } = POD, gone = isWreck(m) && s < 0;
    small(m, () => m.round(1.4, (n) => { if (!gone) m.rod([x, 9.4, z], [x, y - w / 2 + 0.1, z], 1.35, S.fitting, { n: n + 3, ...RING }); m.rod([x, 10.6, z], [x, 11.6, z], 1.75, S.castArmour, { n: n + 3 }); }));
    G.piston(m, [x + 4.6, 11.4, 16.8], gone ? [x + 5, 14, 15.4] : [x + 5.4, y - w / 2 + 0.1, z - 1], 0.42);
    if (!gone) { m.push().move(x, y, z).rotY(-POD.tilt); launcher(m, s); m.pop(); }
}
// The box itself around its middle, tubes towards +X, outer side towards +Y.
function launcher(m, s) {
    const { l, w, h } = POD, front = l / 2, a = w / 2, b = h / 2, plan = (k) => [[-a - k, -b - k], [a + k, -b - k], [a + k, b + k], [-a - k, b + k]];
    const box = (bevel) => m.extrude('x', [[-a, -b + 0.3], [-a + 0.3, -b], [a - 0.3, -b], [a, -b + 0.3], [a, b - 0.3], [a - 0.3, b], [-a + 0.3, b], [-a, b - 0.3]], -front, front - 0.5, S.armour, { bevel });
    bent(m, m.damaged && s > 0 ? 0.35 : isWreck(m) ? 0.6 : 0, () => { m.core(() => m.box(-front, -a, -b, front, a, b, S.armour, { side: S.fitting })); m.detail(() => m.level(() => box(0), () => box(0.12))); }, { size: 4 });
    // Three bands, a lid over the whole length, the number of the tank
    small(m, () => { for (const u of [-front + 1.4, -1.6, front - 3]) m.skin([u - 0.24, u + 0.24].map((x) => plan(0.1).map(([p, q]) => [x, p, q])), S.fitting, { crease: 5 }); });
    G.plate(m, -front + 2.2, -a + 0.4, b - 0.05, front - 3.8, a - 0.4, b + 0.16, S.team, { bevel: 0.08 });
    G.marking(m, '+y', 1.9, a + 0.02, 0.2, 3, { text: '44', color: 'ink:4' });
    for (const x of [-front + 0.7, front - 1.6]) G.eye(m, x, 0, b, [0, 0, 1], 0.42);
    scar(m, '+y', -4, a + 0.03, 1, 2.4, 0.5);
    onto(m, '+x', front - 0.5, 0, 0, () => tubes(m, s));
}
/** Six tubes in two columns. A thin lid closes what is loaded; one stands open, the nose of the rocket looks out. */
function tubes(m, s) {
    const { w, h } = POD, r = 0.88, places = [-1.95, 0, 1.95].flatMap((v) => [-1.02, 1.02].map((u) => [u, v]));
    m.detail(() => m.box(-w / 2 + 0.1, -h / 2 + 0.1, -0.2, w / 2 - 0.1, h / 2 - 0.1, 0.34, S.fitting));
    places.forEach(([u, v], i) => {
        const spent = isWreck(m) || (m.damaged && (s > 0 ? i > 2 : i === 5));
        if (spent || i === 5) openTube(m, u, v, r, !spent);
        else small(m, () => m.level(() => m.lathe(u, v, [[r + 0.08, 0.3], [r + 0.06, 0.62], [0, 0.72]], LID, { n: 7, ...RING, bands: [S.fitting, LID] }), () => m.lathe(u, v, [[r + 0.1, 0.3], [r + 0.1, 0.6], [r - 0.06, 0.62], [0, 0.74]], LID, { n: 10, ...RING, bands: [S.fitting, S.fitting, LID] })));
        m.point('missile', u, v, 0.8);
    });
}
function openTube(m, u, v, r, loaded) {
    m.detail(() => bore(m, oval(u, v, r, r, 2, 9, 0), -0.7, 0.6));
    small(m, () => m.round(r, (n) => {
        m.lathe(u, v, [[r + 0.1, 0.3], [r + 0.1, 0.62], [r, 0.62], [r, -3]], S.gloom, { n: n + 2, ...RING, bands: [S.fitting, S.fitting, S.gloom] });
        m.poly(oval(u, v, r, r, 2, n + 2, -3), [0, 0, 1], S.gloom);
        if (loaded) m.lathe(u, v, [[r * 0.84, -2.4], [r * 0.84, -1], [r * 0.5, 0.1], [0, 0.7]], ROCKET, { n: n + 1, ...RING, smooth: true, bands: [ROCKET, S.redPaint, S.redPaint] });
    }));
    if (loaded) m.fine(() => m.push().move(u - r - 0.15, v, 0.6).rotY(-2.2).lathe(r, 0, [[r, 0], [r, 0.12]], S.fitting, { n: 10 }).pop());
}
const LID = M.paint('cream:3.9', { surface: 'cast' }), ROCKET = M.paint('white:5');

function roof(m) {
    // Commander on the left, loader on the right with the heavy machine gun
    G.hatch(m, -6.6, -4.4, ROOF, 2.25, { name: 'hatch0', blocks: 6, ajar: isWreck(m) ? 1.5 : 0 });
    G.hatch(m, -6.6, 4.4, ROOF, 2.1, { name: 'hatch1', inside: 'ladder', ajar: isWreck(m) ? 1.62 : m.damaged ? 1.7 : 0 });
    G.machineGun(m, -6.6, 4.4, ROOF, { ring: 2.8, yaw: isWreck(m) ? -0.7 : -0.05, up: isWreck(m) ? -0.3 : 0.08, high: 0.75 });
    G.sight(m, 2, 3.7, ROOF - 0.1, { w: 1.8, d: 1.7, h: 1.4 });
    small(m, () => m.round(1.4, (n) => m.lathe(-12.2, 0.2, [[1.25, ROOF - 0.05], [1.25, ROOF + 0.5], [1.6, ROOF + 0.55], [1.5, ROOF + 0.85], [0, ROOF + 1.2]], S.castArmour, { n: n + 2, ...RING })));
    G.aerial(m, -13.4, -3.6, ROOF - 0.05, isWreck(m) ? 3 : m.damaged ? 9 : 19, { lean: m.damaged ? 0.25 : 0.04 });
    if (!isWreck(m)) loudspeaker(m, -13.2, 4.2, ROOF);
    // Head of the commander's sight, it looks around
    m.detail(() => m.level(() => m.cyl(0.4, -3.6, ROOF - 0.05, ROOF + 0.5, 1.5, 1.4, S.fitting, { n: 9, bottom: null }), () => m.lathe(0.4, -3.6, [[1.6, ROOF - 0.05], [1.56, ROOF + 0.24], [1.34, ROOF + 0.3], [1.3, ROOF + 0.55]], S.fitting, { n: 18, bottom: null })));
    G.boltRing(m, 0.4, -3.6, ROOF + 0.24, 1.46, 8, 0.1);
    m.part('scope', { parent: 'turret', pivot: [0.4, -3.6, ROOF] });
    m.push().move(0.4, -3.6, ROOF + 0.5).rotZ(isWreck(m) ? 1.9 : 0);
    m.core(() => m.box(-1, -1, 0, 1.1, 1, 2, S.armour));
    small(m, () => { m.box(-1, -1.05, 0.05, 1, 1.05, 1.9, S.armour, { bevel: 0.24 }); m.box(0.9, -0.8, 0.5, 1.12, 0.8, 1.6, S.fitting, { bevel: 0.06 }); m.poly([[1.17, -0.62, 0.64], [1.17, 0.62, 0.64], [1.17, 0.62, 1.44], [1.17, -0.62, 1.44]], [1, 0, 0], m.damaged ? S.gloom : S.optic); m.fine(() => { m.box(0.9, -1, 1.66, 1.6, 1, 1.78, S.fitting); m.rod([-0.3, 0, 1.9], [-0.3, 0, 2.2], 0.4, S.fitting, { n: 9 }); }); });
    m.pop();
    m.anim('scope', { kind: 'swing', part: 'scope', axis: [0, 0, 1], angle: 0.5, seconds: 9 });
    m.now = m.parts.findIndex((p) => p.name === 'turret');
}
// Horn on a post: the crew likes to be heard before it is seen.
function loudspeaker(m, x, y, z) {
    small(m, () => {
        m.rod([x, y, z - 0.05], [x, y, z + 1.5], 0.16, S.fitting, { n: 5 });
        m.push().move(x - 0.7, y, z + 1.7).rotY(RIGHT - 0.12);
        m.level(() => m.lathe(0, 0, [[0.42, -0.6], [0.42, 0.3], [0.5, 0.9], [1.25, 2.3], [0.4, 0.8]], HORN, { n: 7, bottom: HORN, top: S.gloom, bands: [HORN, HORN, HORN, S.gloom] }), () => m.lathe(0, 0, [[0.44, -0.7], [0.46, 0.3], [0.36, 0.4], [0.5, 0.95], [0.8, 1.6], [1.36, 2.32], [0.64, 1.5], [0.3, 0.8]], HORN, { n: 13, bottom: HORN, top: S.gloom, bands: [HORN, HORN, HORN, HORN, HORN, HORN, S.gloom], smooth: true }));
        m.pop();
    });
    G.hose(m, [[x - 1.3, y, z + 1.5], [x - 1.2, y + 0.4, z + 0.6], [x - 0.4, y + 0.6, z + 0.05]], 0.08, S.hose);
}
const HORN = M.paint('steel:4.6', { surface: 'cast' });
// Rails behind the turret with what the crew lives from.
function basket(m) {
    const x0 = -20.4, x1 = -15.6, z = 15.2, hip = 7.4, wall = (h) => [[x1, -hip - 0.4, z + h], [x0, -hip, z + h], [x0, hip, z + h], [x1, hip + 0.4, z + h]];
    small(m, () => {
        bent(m, m.damaged ? 0.8 : 0, () => { for (const h of [1.6, 3.1]) m.pipe(wall(h), 0.17, S.fitting, { n: 5, open: true }); for (const y of [-7, -3.5, 0, 3.5, 7]) m.beam([x0, y, z - 0.1], [x0, y, z + 3.1], 0.24, 0.24, S.fitting); });
        m.box(x0 - 0.1, -hip, z - 0.1, x1 + 0.8, hip, z + 0.12, S.fitting, { top: S.grate });
        for (const y of [-5, 0, 5]) m.beam([x1 + 0.6, y, z - 1], [x0 + 0.6, y, z - 0.16], 0.4, 0.3, S.fitting);
    });
    if (isWreck(m)) return;
    G.tarpaulin(m, [-18, -6.6, z + 1.25], [-18, 0.4, z + 1.25], 1.15, { straps: 3 });
    small(m, () => m.box(-19.8, 1.2, z + 0.12, -16.4, 3.8, z + 2, S.can, { bevel: 0.14 }));
    accordion(m, -18.1, 5.4, z + 0.12);
}
// Red box with bellows, keys and buttons: somebody in this crew plays on quiet evenings.
function accordion(m, x, y, z) {
    small(m, () => {
        m.push().move(x, y, z).rotZ(0.2);
        for (const s of [-1, 1]) m.box(-1.5, s * 0.85 - 0.42, 0, 1.5, s * 0.85 + 0.42, 2.2, S.redPaint, { bevel: 0.16 });
        m.box(-1.35, -0.45, 0.12, 1.35, 0.45, 2, BELLOWS);
        m.fine(() => { m.box(-1.2, 1.27, 1.2, 1.2, 1.34, 1.9, S.white); m.box(-1.2, 0.5, 2.18, 1.2, 0.8, 2.26, S.bright); });
        m.pop();
    });
}
const BELLOWS = M.make((o, s, t) => M.set(o, M.mod(Math.max(s, t) * 5, 1) < 0.5 ? 'ink:3' : 'cream:4'), { edge: 0, kind: 'none', surface: 'none' });

// ---------------------------------------------------------------- guns
function guns(m) {
    const front = 13.4;
    m.part('barrel', { parent: 'turret', pivot: [6.8, 0, AXIS] });
    G.gaiter(m, front - 0.8, HOUSE - 1.4, 0, AXIS, 10.4, 3.4, { folds: 3, grow: 1.08 });
    onto(m, '+x', front, 0, AXIS, () => {
        const w = 5.5, h = 1.95, d = 1.9, body = (n, rows) => { m.skin(rows.map(([q, k]) => oval(0, 0, w * (1 - (1 - k) * 0.4), h * k, 4, n, q)), S.castArmour, { crease: 50 }); m.poly(oval(0, 0, w * (1 - (1 - rows.at(-1)[1]) * 0.4), h * rows.at(-1)[1], 4, n, rows.at(-1)[0]), [0, 0, 1], S.castArmour); };
        m.oneSided(() => m.surface('cast', () => lod(m, () => body(8, [[-d, 1], [0, 0.8]]), () => body(14, [[-d, 0.95], [-0.7, 1], [0, 0.7]]), () => body(26, [[-d, 0.92], [-d * 0.7, 1], [-0.7, 1], [-0.25, 0.9], [0, 0.72]]))));
        for (const u of [-GUNS, GUNS]) { small(m, () => m.round(1.4, (n) => m.lathe(u, 0, n < 7 ? [[1.72, -0.06], [1.6, 0.36], [1.2, 1.05]] : [[1.75, -0.06], [1.7, 0.26], [1.45, 0.4], [1.42, 1], [1.14, 1.1]], S.castArmour, { n: n + 4, ...RING }))); G.boltRing(m, u, 0, 0.3, 1.58, 8, 0.12); }
    });
    G.coaxGun(m, front, 0, AXIS + 0.5);
    small(m, () => m.push().move(front - 0.1, 0.05, AXIS - 0.7).rotY(RIGHT).lathe(0, 0, [[0.44, -0.3], [0.4, 0.3], [0.28, 0.3], [0.28, 0.05]], S.castArmour, { n: 8, bottom: null, top: S.optic }).pop());
    m.part('tube', { parent: 'barrel', pivot: [front, 0, AXIS] });
    m.both((s) => {
        // The explosion has broken the left one off
        if (isWreck(m) && s < 0) { G.gunBarrel(m, front, BROKEN, GUNS, AXIS, 0.9, { n: 12, root: 1.14, evacuator: 0 }); return tear(m, [BROKEN, GUNS, AXIS]); }
        G.gunBarrel(m, front, MUZZLE, GUNS, AXIS, 0.68, { n: 12, root: 1.14, sleeve: 0.38, evacuator: 0.5, brake: 'double' });
        // White rings: what it has already hit
        if (s < 0) small(m, () => { for (let i = 0; i < 4; i++) m.push().move(33.2 + i * 0.7, GUNS, AXIS).rotY(RIGHT).lathe(0, 0, [[0.83 - i * 0.012, 0], [0.82 - i * 0.012, 0.3]], S.white, { n: 12, ...RING }).pop(); });
    });
}
const MUZZLE = 42.4, BROKEN = 24.6;
// Ragged end of a broken pipe that points along X.
const tear = (m, [x, y, z]) => m.detail(() => { for (let i = 0; i < 6; i++) { const at = (a, r, u) => [x + u, y + r * Math.cos(a), z + r * Math.sin(a)], a = i * 1.05; m.poly([at(a, 0.95, -0.1), at(a + 0.9, 0.95, -0.1), at(a + 0.5, 1.25, 0.7 + (i % 3) * 0.5)], [0.3, Math.cos(a + 0.5), Math.sin(a + 0.5)], S.bright); } });

// ---------------------------------------------------------------- what lies on the ground beside the wreck
// The left belt, the rocket box of that side, the front half of its gun. They belong to the first piece of the belt, which stays where it is when the hull sinks.
function debris(m) {
    m.part('trackL0');
    m.push().move(0, -22.4).rotZ(0.05);
    G.chain(m, [[26, 0.42], [12, 0.42], [-1, 0.42], [-13, 0.42], [-18.6, 0.62], [-20, 1.7], [-18.4, 2.5], [-13, 1.7], [-7, 1.35], [-1, 1.35]], -2.9, 2.9, { horns: 0, pitch: 1.6 });
    m.pop();
    m.push().move(-17, -31.5, 2.2).rotZ(-0.8).rotX(-1.52); launcher(m, -1); m.pop();
    m.push().move(12, -30.6, 1.05 - AXIS).rotZ(0.32);
    G.gunBarrel(m, 0, MUZZLE - BROKEN, 0, AXIS, 0.68, { n: 12, root: 0.9, evacuator: 0.12, brake: 'double' });
    m.pop();
    m.part('body');
}

export function bulwark(m) {
    G.track((m.part('body', { parent: null }), m), { ...TRACK, wheels: 6, r: 3.16, teeth: 13, pitch: 1.6, lift: [0.4, 0.2], returns: 2, carry: 1, skirted: isWreck(m) ? null : [-25, 17.4], horns: 0, dish: 'holes', ...(isWreck(m) && { lost: ['L'], shed: ['L', 'R'] }) });
    if (isWreck(m)) debris(m);
    hull(m);
    turret(m);
    guns(m);
    m.part('body');
    // Hatch of the driver in the middle of the nose: it turns away flat below the guns
    G.hatch(m, 12.6, 0, DECK, [3.4, 4.4], { name: 'hatch2', yaw: Math.PI, swing: true, deep: 7.6, ajar: isWreck(m) ? 1.8 : 0 });
    for (const y of [-1.8, 0, 1.8]) G.periscope(m, 15.3, y, DECK, y * 0.2);
    m.point('smoke', -22.6, 0, 14).point('fire', -20, -4, 14).point('fire', 2, 10, 14).point('wound', 12, 12, 13).point('wound', -10, -14, 13);
    m.both(() => m.point('tow', 27.6, 5, 7).point('tow', -26.8, 8.6, 6.6).point('dust', -24, TRACK.y, 0.2).point('trail', -18, TRACK.y, 0));
}
