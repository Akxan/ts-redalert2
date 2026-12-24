// Mobile yard of the Soviets in the scale of life: 8.6 x 4.1 x 3.6 m, class of the MAZ-543. Eight tyres of 1.4 m carry 40 t. Four men sit in two narrow cabs, two behind each other;
// between the cabs lies the engine, above it the boom of the crane. Behind them stand the crane on its ring, the walls of the yard folded against each other, a mixer for concrete.
// Four jacks take the load before the walls are put up. One knows it by two red roofs with a yellow boom between them and by the striped drum at its stern.
// Order: frame and deck, cabs, engine, crane, folded yard, mixer, generator, what the builders need, the whole.
import { C, axles, cut, doorway, eased, glazed, grille, grip, house, housing, inlaid, lining, moulding, opening, sheets, spot } from '../lib/coach.mjs';
import { G, M, S, facing, lod, onto, small, tiny } from '../lib/gear.mjs';
import { TAU, add, scale } from '../lib/math.mjs';
import { boom, hookBlock, jack, vessel } from '../lib/works.mjs';
import { bent, breach, scar, tongue } from '../lib/wreck.mjs';

const RIGHT = TAU / 4, RING = { open: true, bottom: null };
const AXLES = [{ x: 18.6, steer: true }, { x: 6, steer: true }, -13.6, -26.2], TYRE = { y: 14.1, r: 5.5, w: 4.1 };
const DECK = 13.6, EDGE = 16.4, STERN = -33.4;
const PLATE = M.paint('steel:3.2', { surface: 'tread' }), GREEN = M.paint('teal:4', { kind: 'metal', surface: 'none' }), RIM = M.paint('white:5.4', { surface: 'none' }), YELLOW = M.paint('gold:4.5'), OLIVE = M.paint('olive:3.6');
const RIBBED = M.ribbed('cream:4.7', { pitch: 1.5 }), RIBBED_RED = M.ribbed('team:4.4', { pitch: 1.5 }), FLAG = M.cloth('red:4.4');
const isWreck = (m) => m.state === 'wreck';

// ---------------------------------------------------------------- frame and deck
function frame(m) {
    m.box(STERN, -EDGE, DECK - 0.5, 16.2, EDGE, DECK, S.fitting, { top: PLATE });
    m.both((s) => {
        m.box(-33, 4.2, 8, 31, 5.6, DECK - 0.4, S.fitting);
        m.core(() => m.box(STERN, EDGE - 0.1, DECK - 1.3, 16.1, EDGE + 0.14, DECK + 0.2, S.team));
        small(m, () => {
            bent(m, isWreck(m) ? 0.4 : 0, () => m.box(STERN + 0.1, EDGE - 0.16, DECK - 1.3, 16.1, EDGE + 0.14, DECK + 0.2, S.team, { bevel: 0.12 }), { seed: s });
            m.fine(() => { for (const x of [-31.9, -19.7, 0.4, 12.6]) m.extrude('x', [[5.5, DECK - 0.44], [EDGE - 0.4, DECK - 0.44], [EDGE - 0.4, DECK - 1.2], [5.5, 9]], x - 0.16, x + 0.16, S.fitting); });
        });
        // Between the wheels: fuel on one side, chains and tools on the other
        if (s > 0) G.stowage(m, -7.6, 9.4, 6.6, -3.2, EDGE - 0.3, DECK - 0.5, { mat: S.armour, handles: true, lids: 1 });
        else m.detail(() => vessel(m, [-5.4, 5.6, 10.9], [-5.4, EDGE - 0.2, 10.9], 2.3, { n: 12 }));
        if (!isWreck(m)) for (const x of m.damaged && s < 0 ? [12] : [-32.4, -20, 12]) G.mudFlap(m, x, TYRE.y, DECK - 0.5, 3.8, 6, S.tyreFloor);
        G.tailLamp(m, STERN - 0.9, 13.4, DECK - 1.4, { w: 2.4, h: 1.1 });
        m.point('dust', -31, TYRE.y, 0.4).point('trail', -26.2, TYRE.y, 0).point('tow', 34.4, 5.4, 7.2).point('door', 28.4, 20.4, 0);
        G.towHook(m, 34.4, 5.4, 7.2);
        small(m, () => m.box(34.3, 12.4, 5.9, 34.62, 15.9, 8.6, S.hazard));
    });
    m.detail(() => { for (const x of [-32.2, -20, -7, 0, 12, 27]) m.box(x - 0.6, -4.3, 8.6, x + 0.6, 4.3, 11.6, S.fitting); });
    // Channels as bumpers
    lod(m, () => m.box(32.4, -16.2, 5.6, 34.4, 16.2, 8.9, S.fitting), () => m.extrude('y', [[32.4, 5.4], [34, 5.4], [34.4, 5.8], [34.4, 8.7], [34, 9.1], [32.4, 9.1]], -16.2, 16.2, S.fitting, { bevel: 0.2 }));
    m.box(STERN - 0.9, -15.8, DECK - 2.6, STERN, 15.8, DECK, S.fitting);
    tiny(m, () => { for (const y of [-14.6, -7.4, 7.4, 14.6]) m.box(STERN - 1.12, y - 1.6, DECK - 0.7, STERN - 0.8, y + 1.6, DECK - 0.1, S.hazard); });
    G.numberPlate(m, '+x', 34.4, 0, 7.2, '1-B4', { h: 1.3 });
    G.numberPlate(m, '-x', STERN - 0.9, -7.4, DECK - 1.7, '1-B4', { h: 1 });
    G.towHook(m, STERN - 0.9, 0, 9.4, { side: '-x' });
    m.detail(() => m.box(STERN - 0.9, -1.4, 8, STERN + 2, 1.4, DECK - 2.6, S.fitting));
    m.point('tow', STERN - 1.4, 0, 9.4);
}

// ---------------------------------------------------------------- the two cabs, each drawn around its own middle with the outer side at +Y
const MIDDLE = 10.5, FRONT = [31.4, 0, 17.65], TILT = [0.842, 0, 0.539], FLOOR = 8.4, TOP = 22.9, REACH = { low: -1.5, high: 1 };
const SHELL = [[6.9, 17, 32.6, 5.3, [0.5, 1.3]], [8.3, 17, 33.6, 5.7, [0.5, 1.6]], [13.6, 17, 33.8, 5.7, [0.5, 1.6]], [21.4, 17, 29, 5.2, [0.5, 1.3]], [22.4, 17.3, 28, 4.7, [0.5, 1.1]], [TOP, 18.2, 26.9, 3.9, [0.4, 0.9]]];
const ARCH = [[16.4, 5.6], [25.3, 5.6], [25.1, 8], [24.1, 10.4], [22.2, 12.2], [19.6, 13.1], [16.4, 13.2]], DOOR = [[25.8, 8], [31.5, 8], [31.7, 13.8], [28.2, 20.7], [25.8, 20.7]], HINGE = 31.5;
const PANE = eased([[-3.8, -3.6], [3.8, -3.6], [3.6, 3.3], [-3.6, 3.3]], 0.6, 2), WINDOW = eased([[18, 14.6], [24.6, 14.6], [24.6, 19.9], [18, 19.9]], 0.6, 2), WING = eased([[26.6, 14.6], [30.4, 14.6], [27.8, 19.8], [26.6, 19.8]], 0.4, 2);
function cab(m, s) {
    // After a hit one looks into the left cab, where the door hangs open.
    const isCracked = m.state === 'damaged' && s < 0, clear = isCracked || isWreck(m) ? 1 : 2;
    m.push().move(0, MIDDLE, 0);
    sheets(m, () => housing(m, SHELL, S.armour, { bands: [S.armourDark, S.team], steps: [1, 1, 3] }));
    onto(m, '+y', 0, 5.7, 0, () => { moulding(m, opening(m, ARCH, { low: -1, high: 1, mat: S.armour }), [[0.6, -0.1], [0.5, 0.24], [0, 0.24], [0, 0]], S.armour); small(m, () => m.box(16.86, 13.1, -0.1, 17.06, 13.85, 0.25, S.armour)); cut(m, ARCH, -12, -1); });
    house(m, [[16.9, 13.18], ...ARCH.slice(2, -1).reverse(), [25.2, 6.8]], -5.6, 5.3, C.under, { inner: GREEN });
    facing(m, FRONT, TILT, () => {
        glazed(m, PANE, { low: -1.2, high: 1.2, clear, broken: isCracked ? 'cracked' : undefined });
        m.core(() => m.poly(PANE.coarse.map(([x, y]) => [x, y, 0.08]), [0, 0, 1], S.glassDark));
        small(m, () => m.box(-3.9, 3.5, -0.2, 3.9, 3.7, 1.1, S.armourDark));
        if (!isWreck(m)) tiny(m, () => { m.rod([-1.6, -3.9, 0.12], [0.8, -0.4, 0.24], 0.08, S.black, { n: 4 }); m.beam([-0.4, -2.6, 0.2], [1.6, 1.6, 0.2], 0.13, 0.1, S.tyreFloor); });
    });
    onto(m, '+y', 0, 5.7, 0, () => {
        glazed(m, WINDOW, { ...REACH, clear });
        m.core(() => { for (const line of [WINDOW, WING]) m.poly(line.coarse.map(([x, y]) => [x, y, 0.1 - (y - 13.9) * 0.067]), [0, 0, 1], S.glassDark); });
        doorway(m, s > 0 ? 'doorR' : 'doorL', DOOR, { hinge: HINGE, ...REACH, angle: 1.2, ajar: isCracked ? 0.9 : 0, card: GREEN }, () => {
            glazed(m, WING, { ...REACH, clear });
            G.marking(m, 'here', 28.6, 11.45, 0.09, 2.7, { color: 'white:6' });
            grip(m, 26.9, 12.6, 0.06);
            if (s > 0) scar(m, 'here', 28.8, 9.2, 0.1, 2.6, 0.4);
            small(m, () => { for (const z of [8.9, 12.6]) m.box(30.9, z - 0.35, 0, 31.9, z + 0.35, 0.26, S.fitting, { bevel: 0.05 }); });
            m.fine(() => { m.box(26.6, 11.6, -0.95, 30.6, 12.1, -0.4, S.leather, { bevel: 0.1 }); m.rod([28, 10.4, -0.3], [28, 10.4, -0.95], 0.12, S.bright, { n: 5 }); });
        });
        G.handle(m, [25.2, 13.4, -0.02], [25.2, 17.4, -0.24], [0, 0, 0.5], S.fitting, 0.1);
    });
    // Lamp in the band, a small one that blinks beside it
    inlaid(m, '+x', 33.62, 2.5, 11.4, { r: 1.15, out: 0.36, broken: m.damaged && s < 0 });
    inlaid(m, '+x', 33.62, -1.2, 11.4, { out: 0.36, shape: [1.3, 0.9], ring: S.fitting, lens: S.lensAmber, point: null });
    G.step(m, '+y', 28.4, 5.5, 6.1, 5, 1);
    G.mirror(m, 31.6, 5.2, 15.4, { reach: 1.3, w: 1.1, h: 3.4 });
    G.plate(m, 18.7, -3.3, TOP - 0.2, 26.3, 3.3, TOP + 0.24, S.team, { bevel: 0.2 });
    roof(m, s);
    lining(m, GREEN, { from: clear, within: (x, y) => x > 16 && y * s > 0 });
    if (!m.damaged || clear === 1) inside(m, s);
    m.pop();
}
function roof(m, s) {
    const z = TOP + 0.24;
    if (s > 0) G.hatch(m, 21.6, 0, z, 2.1, { name: 'hatch0', deep: 0.64, inside: 'room', mat: S.armour, angle: 1.7, ajar: m.damaged ? 1.5 : 0 });
    else small(m, () => m.round(1, (n) => m.lathe(21.4, 0.4, [[0.8, z - 0.05], [0.8, z + 0.4], [1.4, z + 0.45], [1.2, z + 0.85], [0.3, z + 1]], S.armour, { n: n + 2, bottom: null })));
    // The hit has knocked off what stood on the left roof.
    if (m.damaged && s < 0) m.part('beacon2', { parent: 'body', pivot: [19.6, 2, z] }).part('body');
    else m.detail(() => G.beacon(m, 19.6, s > 0 ? -2.2 : 2, z, 0.66, s > 0 ? {} : { name: 'beacon2', seconds: 1.3 }));
    if (s > 0 && !isWreck(m)) G.aerial(m, 19.4, 2.4, z, 12, { lean: m.damaged ? 0.3 : 0.05 });
    if (!m.damaged || s > 0) for (const y of [-1.7, 1.7]) spot(m, 25.6, y, z + 1.05, 0.6, { point: y > 0 });
}
// A man in front, one behind him on the box over the wheel
function inside(m, s) {
    small(m, () => {
        m.box(25.2, -5.2, FLOOR - 0.3, 32.8, 5.2, FLOOR, C.floor);
    });
    m[m.damaged ? 'detail' : 'fine'](() => m.oneSided(() => {
        G.seat(m, 27.2, -0.6, FLOOR, { w: 4.4, back: 4.8 });
        m.box(17.6, -4.4, 13.2, 21.8, 4.4, 14, S.leather, { bevel: 0.2 }); m.box(17.5, -4.4, 14.2, 18.4, 4.4, 18.8, S.leather, { bevel: 0.2 });
        m.box(31, -5.1, 11.8, 33.1, 5.1, 13.4, GREEN, { bevel: 0.2 });
        G.dashboard(m, 31, -0.6, 11.8, { w: 5.6, h: 1.4 });
        // The driver sits on the left; on the right they have a wireless set, the plan of the yard and a flask
        if (s < 0) { G.steeringWheel(m, 29.9, -0.6, 13.4, { r: 1.7, lean: 0.55 }); G.lever(m, 29.4, -3.4, FLOOR, 3.4); return; }
        if (!isWreck(m)) { m.box(31.2, 1.4, 13.4, 32.6, 4.2, 14.9, S.can, { bevel: 0.08 }); m.push().move(30.4, -2.4, 13.42).rotZ(0.2).box(-0.4, -1.8, 0, 1.6, 1.4, 0.09, S.white).pop(); }
        m.lathe(32.2, -3.6, [[0.36, 13.4], [0.36, 14.8], [0.24, 14.9], [0.24, 15.3]], S.redPaint, { n: 8, bottom: null });
    }));
}

// ---------------------------------------------------------------- engine between the cabs
function engine(m) {
    const z = 18.4;
    lod(m, () => m.box(16.4, -4.7, 10, 32.6, 4.7, z - 0.6, S.armour), () => m.extrude('y', [[16.4, 12.8], [31, 8.6], [32.7, 8.6], [32.7, 16], [31.4, 17.5], [25, z], [16.4, z]], -4.72, 4.72, S.armour, { bevel: 0.18 }));
    onto(m, '+x', 32.7, 0, 12.6, () => {
        grille(m, eased([[-3.8, -3.2], [3.8, -3.2], [3.8, 2.9], [-3.8, 2.9]], 0.5, 2), { up: 8, lie: 2, bar: 0.26, mat: S.fitting, frame: S.armourDark });
        small(m, () => m.lathe(0, 0, [[1.7, -0.1], [1.7, 0.3], [1.5, 0.4]], S.armour, { n: 14, bottom: null }));
        G.marking(m, 'here', 0, 0, 0.42, 2.7, { color: 'team:4.2' });
    });
    G.engineGrille(m, 17.6, -3.4, 22.6, 3.4, z, { across: 'y', pitch: 1.1, deep: 1.6 });
    // Air comes in by two drums behind the cabs, smoke goes out by two pipes beside them
    m.both((s) => {
        if (!m.damaged || s > 0) m.detail(() => G.exhaust(m, [[17.6, 4.4, 15.4], [15.1, 5.6, 16.2], [15.1, 5.6, 26.4]], 0.66, { clamps: false }));
        m.detail(() => m.level(() => m.lathe(14.2, 9.6, [[1.9, DECK], [1.9, 18.4], [2.2, 18.5], [2.2, 19.4], [1.5, 19.9]], S.armour, { n: 7, bottom: null }), () => m.lathe(14.2, 9.6, [[1.9, DECK], [1.9, 17.8], [1.5, 17.9], [1.5, 18.3], [2.2, 18.5], [2.2, 19.4], [1.9, 19.8], [0.4, 20.1]], S.armour, { n: 15, bottom: null, bands: [S.armour, S.armour, S.gloom] })));
        small(m, () => m.rod([14.2, 7.6, 16.2], [16.2, 4.6, 16.2], 0.7, S.hose, { n: 6 }));
    });
    // Fork on which the boom lies
    m.both(() => m.detail(() => m.beam([28.6, 1.2, 17.6], [28.6, 2, 22.4], 0.5, 0.5, YELLOW)));
    small(m, () => m.box(28.2, -2, 21.3, 29, 2, 21.7, S.tyreFloor));
}

// ---------------------------------------------------------------- crane
const POST = [5.6, 0, 15.2], HEEL = [11, 0, 20.4], LIFT = 0.16, REACHES = 27, RAISED = 0.75;
const TIP = add(HEEL, [REACHES * Math.cos(LIFT), 0, REACHES * Math.sin(LIFT)]);
function crane(m) {
    m.round(3, (n) => m.lathe(POST[0], 0, [[5.6, DECK], [5.6, 14.5], [5.1, 14.6], [5.1, POST[2]]], S.iron, { n: n + 3, bottom: null }));
    m.part('crane', { parent: 'body', pivot: POST, open: { axis: [0, 0, 1], angle: 0.9 } });
    m.box(-2.4, -5.3, POST[2], 12.6, 5.3, 16.2, YELLOW, { bevel: 0.14 });
    // House of the winch with slats at its sides, the weight that holds the balance at its rear
    lod(m, () => m.box(-2.2, -5, 16.2, 5, 5, 22, YELLOW), () => m.extrude('x', [[-5, 16.2], [5, 16.2], [5, 21.2], [4.1, 22.3], [-4.1, 22.3], [-5, 21.2]], -2.2, 5, YELLOW, { bevel: 0.2 }));
    m.box(-4.1, -4.7, 15.4, -2.2, 4.7, 19.4, S.fitting, { back: S.hazard, bevel: 0.2 });
    m.both(() => {
        onto(m, '+y', 0, 5, 0, () => small(m, () => { for (let i = 0; i < 5; i++) { const v = 16.9 + i * 0.8; m.extrude('x', [[v, -0.05], [v + 0.5, -0.05], [v + 0.12, 0.34], [v, 0.34]], -1.2, 3.8, S.fitting); } }));
        m.detail(() => m.extrude('y', [[5, 16.1], [13, 16.1], [12.8, 19], [12, 21.3], [10, 21.3]], 1.9, 2.5, YELLOW));
        // Frame that carries the ropes of the boom
        m.detail(() => { m.beam([0.6, 3, 22.1], [3.4, 1, 27.4], 0.5, 0.5, YELLOW); m.beam([-1.6, 3, 22.1], [3, 1, 27.2], 0.36, 0.36, YELLOW); });
        small(m, () => m.rod([10.4, 1.7, 20.4], [11.6, 1.7, 20.4], 0.3, S.bright, { n: 5 }));
    });
    small(m, () => {
        m.rod([3.4, -1.3, 27.4], [3.4, 1.3, 27.4], 0.44, S.bright, { n: 8 });
        m.push().move(7.2, -1.95, 18.4).rotX(-RIGHT);
        m.round(1.4, (n) => m.lathe(0, 0, [[1.8, 0], [1.8, 0.24], [1.15, 0.3], [1.15, 3.6], [1.8, 3.66], [1.8, 3.9]], S.iron, { n, bands: [S.iron, S.iron, S.cable, S.iron, S.iron] }));
        m.pop();
        m.rod([7.2, 0.4, 19.6], [3.4, 0.4, 27.8], 0.1, S.cable, { n: 4 });
    });
    operator(m);
    m.part('boom', { parent: 'crane', pivot: HEEL, open: { axis: [0, 1, 0], angle: -RAISED } });
    arm(m);
    m.part('body');
}
// Place of the man who works it, on the left beside the boom
function operator(m) {
    const at = [9, -7.85, 0], low = -1.2, clear = isWreck(m) ? 1 : 2;
    m.push().move(...at);
    sheets(m, () => housing(m, [[15, -3.4, 3.3, 2.5, 0.3], [18.2, -3.4, 3.8, 2.6, 0.4], [23, -3.2, 2.8, 2.4, 0.4], [23.6, -2.6, 2.2, 1.9, 0.3]], YELLOW, { steps: [1, 1, 2] }));
    facing(m, [3.32, 0, 20.5], [0.979, 0, 0.204], () => glazed(m, eased([[-1.9, -2], [1.9, -2], [1.8, 2], [-1.8, 2]], 0.3, 1), { low, high: 1, clear }));
    onto(m, '-y', 0, -2.6, 0, () => {
        glazed(m, eased([[-3.2, 16.4], [-0.6, 16.4], [-0.6, 22.4], [-2.4, 22.4]], 0.3, 1), { low, high: 1, clear });
        glazed(m, eased([[0.1, 18.6], [2.8, 18.6], [2.8, 22.4], [0.1, 22.4]], 0.3, 1), { low, high: 1, clear });
        grip(m, 0.6, 17.6, 0.02);
    });
    lining(m, GREEN, { from: clear });
    m.box(-3.2, -2.3, 14.8, 3.1, 2.3, 15.12, C.floor);
    m[isWreck(m) ? 'detail' : 'fine'](() => { G.seat(m, -0.9, 0, 15.2, { w: 3, back: 3.6 }); for (const y of [-1.4, 1.4]) G.lever(m, 1.6, y, 15.2, 2.8); });
    m.pop();
}
function arm(m) {
    m.push().move(...HEEL).rotY(-LIFT);
    boom(m, REACHES, { w: 3, h: 3, tip: 0.44, panels: 8 });
    small(m, () => {
        m.push().move(REACHES - 0.2, -0.62, 0.3).rotX(-RIGHT); m.round(1.2, (n) => m.lathe(0, 0, [[1.15, 0], [0.95, 0.62], [1.15, 1.24]], S.iron, { n: n + 1 })); m.pop();
        // The rope runs along the boom, two others hold it from above
        m.rod([-3, 0, -1.4], [REACHES - 0.2, 0, 1.4], 0.1, S.cable, { n: 4 });
    });
    m.pop();
    small(m, () => {
        for (const y of [-0.8, 0.8]) if (!m.damaged || y > 0) m.rod([3.4, y, 27.6], add(TIP, [-1.6, y, 0.6]), 0.1, S.cable, { n: 4 });
    });
    // Red cloth, because the boom stands out in front
    if (!isWreck(m)) m.detail(() => m.sheer(() => m.poly([add(TIP, [0.4, 0.9, -0.6]), add(TIP, [-0.9, 0.9, -0.8]), add(TIP, [-1.1, 1.3, -3.4]), add(TIP, [0.1, 1.2, -3.1])], [0, 1, 0.1], FLAG)));
    // The hook hangs plumb, however the boom is raised. A rope to the bumper keeps it from swinging on the way.
    m.part('craneHook', { parent: 'boom', pivot: add(TIP, [0.7, 0, 0]), open: { axis: [0, 1, 0], angle: RAISED } });
    small(m, () => {
        for (const y of [-0.35, 0.35]) m.rod(add(TIP, [0.7, y, 0]), [37.6, y, 15.4], 0.08, S.cable, { n: 4 });
        G.hose(m, [[37.4, 0, 11.9], [36.6, 0, 9.6], [34.4, 0, 8.4]], 0.13, S.cable);
    });
    hookBlock(m, 37.6, 0, 14.6, { r: 1 });
}

// ---------------------------------------------------------------- the folded yard
const PACK = { x0: -17.8, x1: -5, low: DECK + 0.4, high: 27 };
// A wall of corrugated sheet in a frame, its waves run upwards. n = waves
function sheetWall(m, x0, x1, y, z0, z1, mat, painted) {
    const n = 8, wave = (x1 - x0) / n;
    m.level(() => m.box(x0, y - 0.3, z0, x1, y, z1, painted), () => { const line = Array.from({ length: n * 4 + 1 }, (_, i) => [x0 + (i >> 2) * wave + [0, 0.24, 0.5, 0.74][i & 3] * wave, y - ([0, 0, 1, 1][i & 3] ? 0.42 : 0)]); m.skin([line.map(([a, b]) => [a, b, z0]), line.map(([a, b]) => [a, b, z1])], mat, { closed: false, crease: 5, flip: true }); });
    for (const [a, b, c, d] of [[x0 - 0.1, x1 + 0.1, z0 - 0.3, z0 + 0.4], [x0 - 0.1, x1 + 0.1, z1 - 0.4, z1 + 0.3], [x0 - 0.3, x0 + 0.4, z0, z1], [x1 - 0.4, x1 + 0.3, z0, z1]]) m.box(a, y - 0.62, c, b, y + 0.14, d, S.team);
}
function foldedYard(m) {
    const { x0, x1, low, high } = PACK, middle = (x0 + x1) / 2;
    m.both((s) => {
        // Three leaves of a wall on their hinges, the outer one can be folded down
        m.detail(() => { for (const [y, mat] of [[13.9, S.armourDark], [15, S.armour]]) m.box(x0, y - 0.7, DECK - 0.1, x1, y - 0.1, high - 0.3, mat); });
        m.part(s > 0 ? 'wallR' : 'wallL', { parent: 'body', pivot: [middle, 15.7, low], open: { axis: [1, 0, 0], angle: -1.5 * s } });
        m.core(() => m.box(x0, 15.1, low, x1, 16, high, S.armour));
        m.detail(() => bent(m, isWreck(m) ? 0.8 : 0, () => sheetWall(m, x0, x1, 15.9, low + 0.3, high - 0.3, S.armour, RIBBED), { seed: 4 + s, size: 7 }));
        onto(m, '+y', middle, 15.95, 0, () => {
            small(m, () => {
                // Window with its shutter, the sign of the yard beside it
                m.box(-5.4, 18.4, -0.5, -0.8, 24.2, 0.3, S.fitting, { bevel: 0.08 });
                if (!isWreck(m)) m.poly([[-4.9, 18.9, 0.38], [-1.3, 18.9, 0.38], [-1.3, 23.7, 0.38], [-4.9, 23.7, 0.38]], [0, 0, 1], m.damaged && s < 0 ? S.gloom : S.optic);
                m.box(-3.2, 18.9, 0.3, -3, 23.7, 0.5, S.fitting);
                m.level(() => m.lathe(3, 21, [[2.5, -0.5], [2.4, 0.34]], S.armour, { n: 10, bottom: null }), () => m.lathe(3, 21, [[2.5, -0.5], [2.5, 0.28], [2.3, 0.36]], S.armour, { n: 16, bottom: null }));
                m.level(() => m.box(-5.9, low - 0.5, -0.5, 5.1, low - 0.2, 0.2, S.fitting), () => { for (const x of [-5.4, -0.4, 4.6]) { m.box(x - 0.5, low - 0.5, 0, x + 0.5, low + 0.9, 0.34, S.fitting); m.box(x - 0.3, high - 0.6, 0, x + 0.3, high + 0.5, 0.3, S.fitting); } });
            });
            G.marking(m, 'here', 3, 21, 0.4, 4, { color: 'team:4.2' });
        });
        m.part('body');
    });
    // Between the walls: the frame of the hall with its floors, on top the plates of the roof and a ventilator
    m.box(x0, -12.8, DECK, x1, 12.8, 24.2, S.armourDark, { top: S.fitting });
    small(m, () => { m.both(() => { for (const x of [x0, x1 - 0.6]) for (const y of [2.6, 7.6, 12.2]) m.box(x - 0.14, y - 0.3, DECK, x + 0.74, y + 0.3, 24.4, S.team); }); for (const x of [x0, x1 - 0.6]) m.box(x - 0.22, -12.7, 23.8, x + 0.82, 12.7, 24.5, S.team); });
    for (let i = 0; i < 3; i++) {
        const [a, b, y0, y1, z] = [x0 + 0.5 + i * 0.4, x1 - 0.5 - i * 0.3, -11.8 + i * 0.4, 4.2 - i * 0.3, 24.3 + i * 0.95];
        if (m.damaged && i === 2) m.push().move(0, 0, 0.5).rotX(0.05);
        lod(m, () => m.box(a, y0, z, b, y1, z + 0.7, i & 1 ? S.team : S.armour), () => m.box(a, y0, z, b, y1, z + 0.7, S.armour, { top: i & 1 ? RIBBED_RED : RIBBED, bevel: 0.08 }), () => {
            const n = 10, wave = (y1 - y0) / n, line = Array.from({ length: n * 4 + 1 }, (_, k) => [y0 + (k >> 2) * wave + [0, 0.24, 0.5, 0.74][k & 3] * wave, z + ([0, 0, 1, 1][k & 3] ? 0.24 : 0.7)]);
            m.box(a, y0, z, b, y1, z + 0.2, S.fitting);
            if (i === 2) m.skin([line.map(([q, h]) => [a, q, h]), line.map(([q, h]) => [b, q, h])], S.armour, { closed: false, crease: 5 });
            else m.box(a, y0, z + 0.2, b, y1, z + 0.7, i & 1 ? S.team : S.armour);
        });
        if (m.damaged && i === 2) m.pop();
    }
    if (!isWreck(m)) small(m, () => { for (const x of [-14.6, -8.6]) { m.box(x - 0.35, -12, 24.2, x + 0.35, -11.9, 27.3, S.strap); m.box(x - 0.35, 4, 24.2, x + 0.35, 4.3, 27.3, S.strap); m.box(x - 0.35, -11.8, 27, x + 0.35, 4.1, 27.24, S.strap); m.box(x - 0.5, 1, 27.1, x + 0.5, 2.2, 27.6, S.bright, { bevel: 0.1 }); } });
    m.box(-16.6, 5.6, 24.2, -9.4, 11.8, 26.6, S.armour, { bevel: 0.2 });
    G.fanGrille(m, -13, 8.7, 26.6, 2.3, { blades: 6, rings: 2 });
    breach(m, [-9.6, -15.9, 18], [0, -1, 0.05], 2.2, { seed: 8 });
}

// ---------------------------------------------------------------- mixer
const DRUM = [-18.8, 0, 18], AXIS = [-0.945, 0, 0.327], SPIRAL = M.swirl(M.paint('team:4.4'), M.paint('white:5.6'), 2, 0.075);
const alongDrum = (t) => add(DRUM, scale(AXIS, t));
function mixer(m) {
    const [bx, , bz] = alongDrum(11.6);
    lod(m, () => { m.box(bx - 1, -5.6, DECK, bx + 1, 5.6, bz - 3, S.fitting); m.box(-19.4, -2.4, DECK, -18, 2.4, 18, S.fitting); }, () => {
        // Bearing with the motor in front, two rollers on a frame behind
        m.extrude('x', [[-3, DECK], [3, DECK], [2, 19.6], [-2, 19.6]], -19.6, -18.4, S.fitting, { bevel: 0.14 });
        m.both(() => { m.beam([bx - 1.4, 5.4, DECK], [bx, 3.9, bz - 4.4], 0.7, 0.7, S.fitting); m.beam([bx + 1.6, 5.4, DECK], [bx, 3.9, bz - 4.4], 0.7, 0.7, S.fitting); });
        m.box(bx - 0.6, -4.4, bz - 5, bx + 0.6, 4.4, bz - 4.2, S.fitting);
        m.oneSided(() => m.both(() => m.along([bx - 0.5, 3.5, bz - 3.9], [bx + 0.6, 3.5, bz - 4.25], (l) => m.cyl(0, 0, 0, l, 1, 1, S.bright, { n: 9 }))));
    });
    m.part('mixer', { parent: 'body', pivot: DRUM });
    m.along(DRUM, alongDrum(15.4), () => {
        const rows = [[2.2, 0], [5.5, 2.4], [6.5, 6.2], [6.4, 9.2], [3.7, 14], [3.6, 15.4]];
        const drum = (n) => m.lathe(0, 0, rows, S.white, { n, ...RING, smooth: true, bands: [S.fitting, SPIRAL, SPIRAL, SPIRAL, S.fitting], bottom: S.fitting });
        lod(m, () => drum(8), () => drum(12), () => drum(24));
        m.oneSided(() => {
            const mouth = (n) => m.lathe(0, 0, [[3.6, 15.4], [3.2, 15.4], [3.2, 11]], S.fitting, { n, open: false, bottom: null, bands: [S.fitting, S.gloom], top: S.gloom });
            m.level(() => m.lathe(0, 0, [[3.6, 15.4], [0, 15]], S.gloom, { n: 8, ...RING }), () => mouth(12), () => mouth(24));
            small(m, () => m.level(() => m.lathe(0, 0, [[5.4, 11.1], [5.75, 11.2], [5.75, 12], [5, 12.1]], S.bright, { n: 12, ...RING }), () => m.lathe(0, 0, [[5.4, 11.1], [5.75, 11.2], [5.75, 12], [5, 12.1]], S.bright, { n: 24, ...RING })));
        });
        // Blades of the screw within
        m.fine(() => { for (const a of [0, Math.PI]) m.push().rotZ(a).box(0.6, -0.1, 13, 3.3, 0.1, 15.1, S.iron).pop(); });
        G.bolts(m, Array.from({ length: 10 }, (_, i) => [3.6 * Math.cos((i * TAU) / 10), 3.6 * Math.sin((i * TAU) / 10), 1]), [0, 0, -1], 0.16);
    });
    m.anim('mixer', { kind: 'spin', part: 'mixer', axis: AXIS, turnsPerSecond: 0.3 });
    m.part('body');
    // Funnel above its mouth, chute below it, a ladder to look into it
    const [ex, , ez] = alongDrum(15.6);
    m.detail(() => {
        const ring = (z, x0, x1, y) => [[x0, -y, z], [x1, -y, z], [x1, y, z], [x0, y, z]];
        m.skin([ring(ez + 1.6, ex - 1.5, ex + 0.8, 1.3), ring(ez + 5.4, ex - 3, ex + 2.4, 3)], YELLOW, { crease: 5 });
        m.skin([ring(ez + 5.4, ex - 2.8, ex + 2.2, 2.8), ring(ez + 1.7, ex - 1.3, ex + 0.6, 1.1)], S.gloom, { crease: 5 });
        m.both(() => { m.beam([STERN + 0.4, 5.4, DECK], [STERN + 0.2, 2.9, ez + 4.6], 0.5, 0.5, S.fitting); });
        const chute = (x, z, w) => [[x, -w, z + w * 0.9], [x, -w * 0.7, z], [x, w * 0.7, z], [x, w, z + w * 0.9]];
        m.skin([chute(ex - 0.6, ez - 3.9, 1.9), chute(ex - 2.4, ez - 6.2, 1.5)], S.fitting, { closed: false, crease: 10 });
    });
    G.ladder(m, '-x', STERN + 0.5, -9, DECK, 2.6, 9.6);
}

// ---------------------------------------------------------------- what stands on the deck
// Generator with its own engine: slats, a desk with meters, sockets whose cables run into the hall
function generator(m) {
    const [x0, x1, y0, y1, z0, z1] = [-2.4, 11.6, 6.8, 15.6, DECK + 0.6, 21.6];
    small(m, () => { for (const y of [y0 + 1, y1 - 1]) m.box(x0 - 0.6, y - 0.4, DECK - 0.05, x1 + 0.6, y + 0.4, z0 + 0.05, S.fitting); });
    lod(m, () => m.box(x0, y0, DECK, x1, y1, z1, OLIVE), () => m.extrude('x', [[y0, z0], [y1, z0], [y1, z1 - 1], [y1 - 0.9, z1], [y0 + 0.9, z1], [y0, z1 - 1]], x0, x1, OLIVE, { bevel: 0.18 }));
    onto(m, '+y', 0, y1, 0, () => {
        grille(m, eased([[4.2, 15.6], [10.6, 15.6], [10.6, 19.8], [4.2, 19.8]], 0.3, 1), { lie: 6, bar: 0.3, mat: OLIVE, frame: OLIVE });
        small(m, () => {
            m.box(-1.6, 15.2, -0.1, 3, 20.2, 0.14, OLIVE, { bevel: 0.06 });
            m.box(-1.1, 17.4, 0.05, 2.5, 19.7, 0.2, S.gloom);
            m.texels(9, () => m.poly([[-0.9, 18.6, 0.28], [2.3, 18.6, 0.28], [2.3, 19.5, 0.28], [-0.9, 19.5, 0.28]], [0, 0, 1], S.gauge));
            for (let i = 0; i < 4; i++) m.rod([-0.6 + i * 0.9, 17.9, 0.15], [-0.6 + i * 0.9, 17.9, 0.45], 0.2, [S.red, S.green, S.amber, S.bright][i], { n: 5 });
            m.fine(() => { for (const x of [-0.6, 0.7, 2]) m.lathe(x, 16.1, [[0.5, 0.1], [0.5, 0.5], [0.36, 0.55]], S.fitting, { n: 7, bottom: null }); });
        });
    });
    for (const [i, x] of [-0.6, 0.7].entries()) G.hose(m, [[x, y1 + 0.5, 16.1], [x - 0.2, y1 + 0.7, 14.9], [-2.6 - i * 0.4, y1 + 0.2, DECK + 0.3], [-4.2, 12.6 - i, DECK + 0.4], [-5.1, 12 - i, 15.4 + i]], 0.2, S.hose);
    G.fanGrille(m, 8, 11.2, z1, 2.1, { blades: 6, rings: 2 });
    small(m, () => { m.round(0.6, (n) => m.lathe(1, 9, [[0.6, z1 - 0.1], [0.6, z1 + 2.4], [0.44, z1 + 2.4]], S.iron, { n, bottom: null, top: S.gloom })); });
    for (const x of [0.4, 10.6]) G.eye(m, x, 13.2, z1, [0, 0, 1], 0.5);
    breach(m, [2.6, 15.5, 20.2], [0, 0.8, 0.6], 1.6, { seed: 5 });
}
// Sack that lies flat, (x, y, z) = middle of its lower side
const sack = (m, x, y, z, yaw) => { m.push().move(x, y, z + 0.62).rotZ(yaw).scale(2.5, 1.55, 0.68); m.level(() => m.ball(0, 0, 0, 1, S.sack, { n: 6, rows: 2 }), () => m.ball(0, 0, 0, 1, S.sack, { n: 8, rows: 4 })); m.pop(); };
function builders(m) {
    // Left: cement on a pallet, a barrow, helmets on their hooks
    small(m, () => { for (const y of [-15.4, -13.4, -11.4]) m.box(-3.6, y - 0.2, DECK - 0.04, 4.4, y + 0.2, DECK + 0.7, S.handle); for (let i = 0; i < 5; i++) m.box(-3.6 + i * 1.7, -15.8, DECK + 0.7, -2.4 + i * 1.7, -11, DECK + 0.9, S.handle); });
    m.core(() => m.box(-3.2, -15.6, DECK, 4, -11.2, DECK + 3.4, S.sack));
    if (!isWreck(m)) small(m, () => { const z = DECK + 0.86; for (const [i, [x, y]] of [[-1.6, -14.6], [-1.5, -12.3], [2.2, -14.6], [2.3, -12.4]].entries()) { sack(m, x, y, z, i * 0.06); if (!m.damaged || i === 2) sack(m, x + 0.1, y + 0.1, z + 1.14, 0.08 - i * 0.07); if (i === 1 && !m.damaged) sack(m, x + 0.1, y - 1.1, z + 2.2, 0.08); } });
    if (!m.damaged) barrow(m, 9.6, -13.6);
    if (!m.damaged) small(m, () => { for (const [i, mat] of [M.paint('orange:4.6'), M.paint('white:5.8'), S.redPaint].entries()) {
        const y = -6 - i * 2.4;
        m.rod([-5.1, y, 22.4], [-4, y, 22.6], 0.1, S.bright, { n: 4 });
        m.push().move(-4.3, y, 21.4).rotY(0.35);
        m.level(() => m.dome(0, 0, 0, 1, 0.95, mat, { n: 6, rows: 2 }), () => { m.dome(0, 0, 0, 0.95, 0.95, mat, { n: 10, rows: 3 }); m.lathe(0.1, 0, [[1.2, -0.04], [0.9, 0.08]], mat, { n: 10, ...RING }); });
        m.pop();
    } });
    // Beside the drum: water on the right, tubes and boards on the left
    vessel(m, [-32.6, 11.6, 17.4], [-20, 11.6, 17.4], 3);
    small(m, () => { for (const x of [-30.4, -22.2]) m.extrude('x', [[8.8, DECK - 0.04], [14.4, DECK - 0.04], [13.6, 15.4], [9.6, 15.4]], x - 0.3, x + 0.3, S.fitting); m.lathe(-28, 11.6, [[0.9, 20.2], [0.7, 20.9]], S.redPaint, { n: 8, bottom: null }); });
    G.hose(m, [[-20.2, 11.6, 16], [-19.2, 10.6, 15], [-19.2, 7, 15.4], [-19.6, 2.4, 16.6]], 0.26);
    small(m, () => {
        for (const x of [-30.6, -20.4]) { m.box(x - 0.3, -15.6, DECK - 0.04, x + 0.3, -10.4, DECK + 0.5, S.fitting); for (const y of [-15.5, -10.7]) m.box(x - 0.3, y - 0.2, DECK, x + 0.3, y + 0.2, 18.4, S.fitting); }
        const pipe = (x0, y, z) => m.push().move(x0, y, z).rotY(RIGHT).cyl(0, 0, 0, 12.6, 0.62, 0.62, S.iron, { n: 5, top: S.gloom, bottom: S.gloom }).pop();
        for (let i = 0; i < 4; i++) pipe(-32.8 + (i % 2) * 0.5, -14.7 + i * 1.12, DECK + 1.15);
        for (let i = 0; i < 3; i++) pipe(-32.4 - (i % 2) * 0.4, -14.1 + i * 1.12, DECK + 2.1);
        for (let i = 0; i < 2; i++) m.box(-33 + i * 0.4, -14.6 + i * 1.7, DECK + 2.8, -19.4 + i * 0.6, -13.1 + i * 1.7, DECK + 3.2, S.handle);
    });
}
// Wheelbarrow with a shovel in it, its wheel to the front
function barrow(m, x, y) {
    const z = DECK, rows = (k) => [[-2.2 + k, -1.6 + k, 3.6], [2.6 - k, -1.6 + k, 3.6], [2.6 - k, 1.6 - k, 3.6], [-2.2 + k, 1.6 - k, 3.6]], low = (k, h) => [[-1.5 + k, -1.1 + k, h], [1.4 - k, -1.1 + k, h], [1.4 - k, 1.1 - k, h], [-1.5 + k, 1.1 - k, h]];
    m.push().move(x, y, z);
    small(m, () => {
        m.skin([low(0, 1.7), rows(0)], S.can, { crease: 5 }); m.skin([rows(0), low(0.14, 1.9)], S.can, { crease: 5 });
        m.poly(low(0.14, 1.9), [0, 0, 1], S.can); m.poly(low(0, 1.7), [0, 0, -1], S.can);
        for (const s of [-1, 1]) { m.rod([-5, s * 1.3, 2.6], [3.2, s * 0.5, 1.2], 0.16, S.handle, { n: 5 }); m.rod([-1.4, s * 1.1, 1.8], [-1.7, s * 1.3, 0], 0.13, S.fitting, { n: 4 }); }
        m.push().move(3.2, 0, 1.2).rotX(RIGHT); m.round(1, (n) => m.lathe(0, 0, [[0.5, -0.24], [1.15, -0.3], [1.25, 0], [1.15, 0.3], [0.5, 0.24]], S.tyreFloor, { n: n + 2 })); m.pop();
        if (!m.damaged) { m.rod([0.6, 0.4, 2], [-3.4, 1.2, 5.6], 0.15, S.handle, { n: 5 }); m.push().move(0.9, 0.35, 2.1).rotY(0.7).box(-0.9, -0.7, -0.05, 0.9, 0.7, 0.06, S.shovel).pop(); }
    });
    m.pop();
}

/** Mobile yard on its way to where it will be put up. */
export function foreman(m) {
    m.part('body', { parent: null });
    frame(m);
    m.both((s) => cab(m, s));
    engine(m);
    foldedYard(m);
    mixer(m);
    generator(m);
    builders(m);
    crane(m);
    for (const [i, [x, y]] of [[-1.4, 15.2], [-1.4, -15.2], [-32, 15.2], [-32, -15.2]].entries()) jack(m, `jack${i}`, x, y, { z: 7, high: i < 2 ? 5.6 : 8, r: 1.3, arm: 10, hold: DECK - 2.55, deck: DECK });
    axles(m, AXLES, { ...TYRE, spring: { y: 5, l: 5 }, disc: S.armourDark, edge: RIM, sunk: isWreck(m) ? SUNK : 0, bare: (id) => isWreck(m) || (m.damaged && id === 'L2') });
    m.point('smoke', 24, 0, 19).point('fire', 20, 2, 19).point('fire', 4, 11, 22).point('fire', -11, -8, 25).point('wound', 5, 15, 18).point('wound', -10, -15, 19);
}
// Without tyres it stands on its rims.
const SUNK = 2.3;
/** How the parts lie once it has burnt out: the boom hangs over the left cab, the drum has rolled off its bearings, a wall lies in the grass. */
export const FOREMAN_LIES = {
    body: { at: [0, 0, -SUNK], turn: [-0.014, 0.012, 0] }, crane: { at: [0, 0, -0.1], turn: [0, 0, -0.34] }, boom: { turn: [0, 0.1, -0.1] }, mixer: { at: [-1.4, 1.6, -0.7], turn: [0, 0.16, 0.2] },
    wallR: { turn: [1.86, 0, 0] }, doorL: { turn: [0, 0, 1] }, doorR: { at: [2, 5.4, -10.9], turn: [-1.5, 0, 0.3] },
};
