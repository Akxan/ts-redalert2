// Rocket launcher in the scale of life: lorry with eight wheels, 7.8 x 3.1 x 3.3 m, class of the 9P113. Three men sit in a low cab before the first axle, behind it stand two
// petrol engines, one for the wheels of each side. The rocket (7.5 m, 2.3 t) lies on a girder that turns around a shaft at the stern: two rams push it up by 45 degrees, while four
// jacks take the weight off the tyres. One knows it by the white rocket with the chequered bands that reaches from the stern to beyond the windscreen.
// Order: rocket, frame and deck, cab, engines, what stands on the deck, girder and rams, the whole.
import { C, axles, cut, doorway, eased, glazed, grip, house, housing, inlaid, lining, mirrored, roadWheel, sheets } from '../lib/coach.mjs';
import { G, M, S, facing, lod, onto, small, tiny } from '../lib/gear.mjs';
import { TAU, add, norm, scale, sub } from '../lib/math.mjs';
import { circle } from '../lib/Model.mjs';
import { noise3 } from '../lib/noise.mjs';
import { bent, breach, scar, tongue } from '../lib/wreck.mjs';

const RIGHT = TAU / 4, RING = { open: true, bottom: null };
const AXLES = [{ x: 17.6, steer: true }, { x: 3.2, steer: true }, -7.2, -21.6], TYRE = { y: 10.9, r: 4.6, w: 2.56 };
const DECK = 11.7, EDGE = 12.3, STERN = -27.6;
// The girder: its shaft, how far it is raised, the axis of the rocket above the ground.
const SHAFT = [-25.4, 0, 13.4], RAISED = Math.PI / 4, AXIS = 22;
const PLATE = M.paint('steel:3.2', { surface: 'tread' }), GREEN = M.paint('teal:4', { kind: 'metal', surface: 'none' }), WHITE = M.paint('white:5.7'), ORANGE = M.paint('orange:3.7'), RIM = M.paint('white:5.4', { surface: 'none' });
const RIBBON = M.cloth('red:4.4'), COPPER = M.paint('copper:3.4', { surface: 'none' });
const isWreck = (m) => m.state === 'wreck';

// ---------------------------------------------------------------- the rocket
// Radius along its length, from the tail to the tip.
const LONG = 60, SHAPE = [[2.1, 1.2], [2.5, 4], [2.92, 8.6], [3.2, 14.6], [3.3, 21], [3.3, 31], [3.2, 36], [2.86, 43], [2.32, 49], [1.56, 54.4], [0.76, 58.2], [0, 60]];
const radiusAt = (t) => { let i = 0; while (i < SHAPE.length - 2 && SHAPE[i + 1][1] < t) i++; const [a, b] = [SHAPE[i], SHAPE[i + 1]]; return a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1]); };
// Quarters of two colours around the body: from the ground one sees by them how it rolls.
const quarters = (first) => M.make((o, s, t, w, h, X, Y, Z) => M.set(o, (Math.floor((s / w) * 4) & 1) === first ? 'team:4.4' : 'white:5.7', 1 + (noise3(X * 0.3, Y * 0.3, Z * 0.3) - 0.5) * 0.1), { kind: 'metal', surface: 'plate' });
const COAT = [S.fitting, quarters(0), quarters(0), WHITE, WHITE, WHITE, quarters(1), ORANGE, ORANGE, ORANGE, S.fitting], FIN = [[1.9, 1.6], [2.86, 13.4], [6.1, 5.4], [6.3, 1.4], [5.7, 0.3]];
// Place on its skin: t from the tail, angle 0 = below, a quarter = right hand side. Z of the frame points out of the skin.
const onSkin = (m, t, angle, fn) => { const r = radiusAt(t), lean = (radiusAt(t - 1) - radiusAt(t + 1)) / 2; return facing(m, [t, Math.sin(angle) * r, -Math.cos(angle) * r], [lean, Math.sin(angle), -Math.cos(angle)], fn); };

/** Lies along +X of the present frame, its tail at the origin. */
function rocket(m) {
    const some = (list, steps) => steps.map((i) => list[i]);
    m.push().rotY(RIGHT);
    m.oneSided(() => {
        const skin = (n, steps, coats) => m.lathe(0, 0, some(SHAPE, steps), WHITE, { n, ...RING, smooth: true, bands: some(COAT, coats) });
        lod(m, () => { skin(8, [0, 3, 6, 7, 9, 11], [1, 3, 6, 7, 8]); m.poly(circle(0, 0, 2.1, 8, 0).map(([a, b]) => [a, b, 1.2]), [0, 0, -1], S.gloom); }, () => skin(12, [0, 2, 3, 6, 7, 8, 9, 11], [1, 2, 3, 6, 7, 8, 9]), () => skin(18, SHAPE.map((_, i) => i), COAT.map((_, i) => i)));
        // Joints of the sections, held by bolts
        m.fine(() => { for (const t of [14.6, 31, 43]) { const r = radiusAt(t); m.lathe(0, 0, [[r, t - 0.32], [r + 0.1, t - 0.24], [r + 0.1, t + 0.24], [r - 0.02, t + 0.32]], S.fitting, { n: 18, ...RING }); } });
        tiny(m, () => { for (const t of [14.6, 31, 43]) for (let i = 0; i < 12; i++) m.push().rotZ(((i + 0.5) * TAU) / 12).move(radiusAt(t) + 0.08, 0, t).rotY(RIGHT).lathe(0, 0, [[0.14, 0], [0, 0.12]], S.bright, { n: 4, ...RING }).pop(); });
        // Tail plate with the bell of the engine
        const bell = [[0, 0.9], [0.5, 0.9], [1, 0.3], [1.66, -0.5], [1.8, -0.5], [1.06, 1], [2.1, 1.2]], coats = [S.gloom, S.gloom, S.gloom, S.bright, S.iron, S.gloom];
        m.detail(() => m.level(() => m.lathe(0, 0, some(bell, [0, 1, 3, 4, 5, 6]), S.iron, { n: 12, ...RING, bands: some(coats, [0, 1, 3, 4, 5]) }), () => m.lathe(0, 0, bell, S.iron, { n: 16, ...RING, bands: coats })));
    });
    // Four fins with rudders in the stream of the engine
    for (let i = 0; i < 4; i++) {
        const coat = i & 1 ? S.team : WHITE;
        m.push().rotZ((i + 0.5) * RIGHT);
        lod(m, () => m.extrude('y', FIN, -0.16, 0.16, coat), () => m.extrude('y', FIN, -0.17, 0.17, coat), () => m.extrude('y', FIN, -0.2, 0.2, coat, { bevel: 0.13 }));
        small(m, () => {
            m.extrude('y', [[2.2, 1.9], [5.5, 0.44], [5.1, -0.5], [2.4, 0]], -0.09, 0.09, S.fitting);
            m.fine(() => { m.rod([2.4, 0, 0.9], [5.3, 0, 0.05], 0.16, S.bright, { n: 5 }); for (const t of [3, 6, 9]) for (const s of [-1, 1]) m.box(radiusAt(t) - 0.1, s * 0.16, t - 0.4, radiusAt(t) + 0.7, s * 0.34, t + 0.4, coat); });
        });
        m.pop();
    }
    m.pop();
    small(m, () => {
        // Duct for the cables from the warhead to the rudders
        const duct = (list) => m.pipe(list.map((t) => { const r = radiusAt(t) + 0.08; return [t, Math.sin(2.75) * r, -Math.cos(2.75) * r]; }), 0.24, S.fitting, { n: 4 });
        m.level(() => duct([15, 31, 43]), () => duct([10, 14.6, 21, 31, 37, 43.4]));
        // Lids to get at the works, with their handles
        for (const [t, a, w, h] of [[24, 2.1, 3.4, 1.8], [39.6, 2.2, 2.4, 1.5], [26, 4.1, 2.2, 2.2], [10.6, 1.9, 2, 1.3]]) onSkin(m, t, a, () => {
            m.box(-w / 2, -h / 2, -0.3, w / 2, h / 2, 0.09, t === 10.6 ? S.fitting : WHITE);
            G.bolts(m, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [u * (w / 2 - 0.26), v * (h / 2 - 0.26), 0.09]), [0, 0, 1], 0.1);
            if (w > 3) m.fine(() => G.handle(m, [-0.5, 0, 0.09], [0.5, 0, 0.09], [0, 0, 0.3], S.fitting, 0.07));
        });
    });
    // Shoes that run on the rail
    m.detail(() => { for (const t of [18, 36]) m.box(t - 1, -0.45, -3.6, t + 1, 0.45, -radiusAt(t) + 0.2, S.fitting, { bevel: 0.08 }); });
    for (const a of [1.95, -1.95]) {
        onSkin(m, 18.4, a, () => G.marking(m, 'here', 0, 0, 0.02, 1.7, { text: 'V3-17', color: 'ink:4', bend: 3.3 }));
        // What the crew has written on it with chalk
        for (const [text, t] of [['WITH', a > 0 ? 45.4 : 50.4], ['LOVE', a > 0 ? 50.4 : 45.4]]) onSkin(m, t, a, () => { m.push().rotZ(a > 0 ? 0.08 : -0.08); G.marking(m, 'here', 0, 0, 0.03, 1.3, { text, color: 'white:6.4', bend: radiusAt(t) }); m.pop(); });
        onSkin(m, 28.2, a, () => G.marking(m, 'here', 0, 0, 0.02, 2.3, { shape: 'star', color: 'team:3.8', bend: 3.3 }));
    }
}
// What is left of it after the fire: the tail with its fins, torn off behind the first joint.
function stump(m) {
    m.push().rotY(RIGHT);
    m.core(() => m.lathe(0, 0, [SHAPE[0], SHAPE[3], [3.2, 17]], WHITE, { n: 7 }));
    m.detail(() => {
        m.oneSided(() => { m.lathe(0, 0, [...SHAPE.slice(0, 4), [3.22, 17]], WHITE, { n: 12, ...RING, bands: COAT }); m.lathe(0, 0, [[0, 0.9], [1.7, -0.5], [2.1, 1.2]], S.iron, { n: 12, ...RING }); m.lathe(0, 0, [[3.2, 17], [2.9, 15], [0, 14]], S.gloom, { n: 12, ...RING }); });
        for (let i = 1; i < 4; i++) m.push().rotZ((i + 0.5) * RIGHT).extrude('y', FIN, -0.17, 0.17, i & 1 ? S.team : WHITE).pop();
        for (let i = 0; i < 5; i++) m.push().rotZ(i * 1.3).move(3.1, 0, 16.8).rotY(0.3 + i * 0.16).poly([[0, -1.1, 0], [0, 1.1, 0], [0, 0.3 - (i & 1), 2.4 + i * 0.4]], [1, 0, 0], WHITE).pop();
    });
    m.pop();
}

// ---------------------------------------------------------------- frame and deck
function frame(m) {
    m.both((s) => {
        // Rails of the frame, the deck of chequered plate with a painted edge, brackets below it
        m.box(-29.6, 3.3, 7.9, 28.6, 4.5, 10.9, S.fitting);
        const from = m.damaged && s > 0 ? -8.6 : STERN;
        if (from > STERN) { m.box(STERN, 3, DECK - 0.4, from, 8.6, DECK, S.fitting, { top: PLATE }); m.box(STERN, 8.6, DECK - 0.4, -16.6, EDGE, DECK, S.fitting, { top: PLATE }); tongue(m, -16.6, 1, 8.8, EDGE, DECK, 3, [0.4, -2.2], S.team, { seed: 3 }); tongue(m, from, -1, 8.8, EDGE, DECK, 2.4, [0.3, 1.8], S.team, { seed: 5 }); }
        m.box(from, 3, DECK - 0.4, 13.6, EDGE, DECK, S.fitting, { top: PLATE });
        m.core(() => m.box(STERN, EDGE - 0.1, DECK - 1.1, 13.4, EDGE + 0.12, DECK + 0.14, S.team));
        small(m, () => {
            for (const [a, b] of from > STERN ? [[STERN + 0.1, -17], [from + 0.4, 13.4]] : [[STERN + 0.1, 13.4]]) bent(m, isWreck(m) ? 0.4 : 0, () => m.box(a, EDGE - 0.16, DECK - 1.1, b, EDGE + 0.12, DECK + 0.14, S.team, { bevel: 0.1 }), { seed: s });
            for (const x of [-26.6, -14.4, -2, 8, 12.6]) m.extrude('x', [[4.5, DECK - 0.4], [EDGE - 0.3, DECK - 0.4], [EDGE - 0.3, DECK - 0.9], [4.5, 8.4]], x - 0.14, x + 0.14, S.fitting);
        });
        // Between the wheels: batteries on one side, tools on the other
        G.stowage(m, -16.8, 8.7, 6.5, -12, 12, DECK - 0.4, { mat: S.armour, handles: true });
        if (!isWreck(m)) for (const x of [-26.2, -11.8, -2.3]) G.mudFlap(m, x, 10.9, DECK - 0.4, 2.9, 5, S.tyreFloor);
        G.tailLamp(m, STERN, 10.6, DECK - 0.8, { w: 2.2, h: 1 });
        m.point('dust', -26, 10.9, 0.4).point('trail', -21.6, 10.9, 0).point('tow', 31.4, 5.2, 7).point('door', 25.6, 15.4, 0);
    });
    m.detail(() => { for (const x of [-29.2, -14.4, -2, 10.4, 24]) m.box(x - 0.5, -3.3, 8.4, x + 0.5, 3.3, 10.4, S.fitting); });
    // Bow: a channel as bumper on two brackets, hooks, a plate with its number
    lod(m, () => m.box(30, -11.6, 5.4, 31.2, 11.6, 8.5, S.fitting), () => m.extrude('y', [[29.8, 5.3], [30.8, 5.3], [31.2, 5.7], [31.2, 8.1], [30.8, 8.5], [29.8, 8.5]], -11.6, 11.6, S.fitting, { bevel: 0.2 }));
    small(m, () => { for (const y of [-3.9, 3.9]) m.box(28.5, y - 0.5, 6, 30, y + 0.5, 9.6, S.fitting); });
    m.both(() => { G.towHook(m, 31.2, 5.2, 7); small(m, () => m.box(31, 8.6, 5.9, 31.32, 11.2, 7.9, S.hazard)); });
    G.numberPlate(m, '+x', 31.2, 0, 6.9, '3-08', { h: 1.1 });
    // Stern: hook for a trailer, a bent plate that throws the flame of the rocket up
    lod(m, () => m.extrude('y', [[-30.8, 7.4], [-29, 7.4], [-27.6, DECK], [-28.6, DECK + 1.6]], -7.4, 7.4, S.fitting), () => m.extrude('y', [[-30.9, 7.2], [-30.4, 7.2], [-29.2, 8.9], [-28.1, 11.4], [-27.9, 13.6], [-28.3, 13.6], [-28.6, 11.6], [-29.6, 9.3]], -7.4, 7.4, S.fitting, { sides: [S.hazard] }));
    small(m, () => { for (const y of [-6.4, -2.4, 2.4, 6.4]) m.extrude('y', [[-29, 8.6], [-27.6, 8.6], [-27.6, 13], [-28, 13], [-28.7, 10.6]], y - 0.12, y + 0.12, S.fitting); });
    G.towHook(m, -30.4, 0, 8.4, { side: '-x' });
    m.point('tow', -30.8, 0, 8.4);
}
// Jack: cylinder in a bracket on the edge of the deck, a plate as foot that hangs over the ground. It goes down before the launch.
function jack(m, name, x, y) {
    const home = m.now, s = Math.sign(y);
    lod(m, () => m.cyl(x, y, 6.6, 14.4, 1.15, 1.15, S.armour, { n: 5 }), ...[7, 11].map((n) => () => m.lathe(x, y, [[1.2, 6.6], [1.2, 14.2], [0.9, 14.5]], S.armour, { n, bottom: S.gloom })));
    small(m, () => {
        m.box(x - 1.35, y - s * 6.2, 8.4, x + 1.35, y, 10.4, S.fitting);
        m.fine(() => m.lathe(x, y, [[1.2, 7.5], [1.5, 7.56], [1.5, 8.1], [1.2, 8.16]], S.fitting, { n: 11, ...RING }));
        m.round(0.8, (n) => m.lathe(x, y, [[0.86, 14.45], [0.7, 14.95]], S.redPaint, { n, bottom: null }));
        G.hose(m, [[x - 1.1, y, 13.4], [x - 2, y - s * 0.6, 13.7], [x - 2.4, y - s * 1.8, 12.8], [x - 2.4, y - s * 2.4, DECK]], 0.14);
    });
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, 6], open: { way: [0, 0, -5.1] } });
    m.detail(() => {
        // So long that it still ends in the cylinder when the foot stands on the ground
        m.round(0.7, (n) => m.lathe(x, y, [[0.72, 5.9], [0.72, 12.2]], S.bright, { n, ...RING }));
        m.level(() => m.lathe(x, y, [[2, 5.2], [2, 5.5], [0.7, 6.1]], S.fitting, { n: 8, open: true }), () => m.lathe(x, y, [[1.8, 5.15], [2.05, 5.3], [2.05, 5.55], [1, 5.85], [0.72, 6.4]], S.fitting, { n: 11, open: true }));
    });
    m.now = home;
}

// ---------------------------------------------------------------- cab
const FRONT = [28.75, 0, 14.9], TILT = [0.83, 0, 0.56], FLOOR = 7.3, TOP = 18.52, REACH = { low: -1.5, high: 1 };
// Below this line the rear of the cab leaves room for the first wheels; the door before them hangs on the front pillar.
const ARCH = [[15.2, 11.2], [20.4, 11.2], [21.9, 9.4], [22.5, 6.4]], DOOR = [[22.9, 6.9], [28.5, 6.9], [28.6, 12.3], [26, 16.9], [22.9, 16.9]], HINGE = 28.5;
const PANE = eased([[0.5, -2.35], [8.9, -2.35], [8.6, 2.3], [0.5, 2.3]], 0.5, 2), WINDOW = eased([[16.7, 12.6], [21.8, 12.6], [21.8, 16.3], [16.7, 16.3]], 0.6, 2), WING = eased([[23.7, 12.5], [27.5, 12.5], [25.5, 16.2], [23.7, 16.2]], 0.45, 2);
function cab(m) {
    sheets(m, () => housing(m, [[6.4, 15.2, 29.4, 10.9, [0.7, 1.5]], [7.8, 15.2, 30.6, 11.1, [0.7, 1.8]], [12.4, 15.2, 30.5, 11.1, [0.7, 1.8]], [17.3, 15.2, 27.2, 10.4, [0.7, 1.4]], [17.95, 15.5, 26.5, 9.9, [0.6, 1.2]], [18.3, 16.2, 25.7, 9.1, [0.5, 1]]], S.armour, { steps: [1, 1, 3] }));
    onto(m, '+y', 0, 11, 0, () => cut(m, [[14, 5], ...ARCH.slice(1), [22.5, 5], [14, 11.2]].reverse(), -25, 1));
    house(m, ARCH, -11, 11);
    G.plate(m, 16.4, -8.6, 18.2, 25.3, 8.6, TOP, S.team, { bevel: 0.2 });
    facing(m, FRONT, TILT, () => {
        const flat = (outline) => outline.map(([x, y]) => [x, y, 0.08]);
        glazed(m, PANE, { low: -1.2, high: 1.2 });
        glazed(m, mirrored(PANE), { low: -1.2, high: 1.2, broken: m.state === 'damaged' ? 'cracked' : undefined });
        m.core(() => { for (const line of [PANE, mirrored(PANE)]) m.poly(flat(line.coarse), [0, 0, 1], S.glassDark); });
        // Visor over the panes, wipers
        small(m, () => m.box(-9, 2.45, -0.2, 9, 2.62, 1.3, S.armourDark));
        if (!isWreck(m)) tiny(m, () => { for (const k of [-3.2, 5.6]) { m.rod([k, -2.6, 0.12], [k + 2, 0.4, 0.24], 0.07, S.black, { n: 4 }); m.beam([k + 1.1, -1.4, 0.2], [k + 2.7, 1.9, 0.2], 0.12, 0.1, S.tyreFloor); } });
    });
    m.both((s) => side(m, s));
    // Bow: slats that let air to the heater, before them the star
    onto(m, '+x', 30.55, 0, 10.2, () => {
        m.detail(() => m.box(-5.4, -1.5, -0.2, 5.4, 1.5, 0.14, S.fitting, { bevel: 0.08 }));
        tiny(m, () => { for (let i = 0; i < 4; i++) m.box(-5, -1.3 + i * 0.7, 0.1, 5, -0.95 + i * 0.7, 0.24, S.armourDark, { bevel: 0.05 }); });
        small(m, () => m.lathe(0, 0, [[1.6, 0.1], [1.6, 0.34], [1.45, 0.4]], S.armour, { n: 14, bottom: null }));
        G.marking(m, 'here', 0, 0, 0.4, 2.5, { color: 'team:4.2' });
    });
    roof(m);
    lining(m, GREEN);
    inside(m);
}
// Right and left wall with the wheel house, a window, the door, the lamp and what helps to climb in.
function side(m, s) {
    const name = s > 0 ? 'doorR' : 'doorL';
    onto(m, '+y', 0, 11, 0, () => {
        glazed(m, WINDOW, REACH);
        m.core(() => { for (const line of [WINDOW, WING]) m.poly(line.coarse.map(([x, y]) => [x, y, 0.16 - (y - 12.4) * 0.15]), [0, 0, 1], S.glassDark); });
        doorway(m, name, DOOR, { hinge: HINGE, ...REACH, angle: 1.2, ajar: m.state === 'damaged' && s < 0 ? 0.8 : 0, card: GREEN }, () => {
            glazed(m, WING, REACH);
            G.marking(m, 'here', 25.7, 9.7, 0.2, 3.6, { color: 'team:4.2' });
            if (s > 0) scar(m, 'here', 24.6, 8.2, 0.12, 2.4, 0.5);
            grip(m, 24.1, 11.7, 0.12);
            small(m, () => { for (const z of [8.3, 11.4]) m.box(27.9, z - 0.35, 0, 28.8, z + 0.35, 0.28, S.fitting, { bevel: 0.05 }); });
            m.fine(() => { m.box(23.6, 10.6, -0.95, 27.4, 11.1, -0.3, S.leather, { bevel: 0.1 }); m.rod([25, 9.6, -0.2], [25, 9.6, -0.95], 0.12, S.bright, { n: 5 }); });
        });
    });
    inlaid(m, '+x', 30.5, 8.4, 10.3, { r: 1.05, ring: S.fitting, broken: m.damaged && s < 0 });
    G.step(m, '+y', 25.6, 10.9, 5.9, 4.4, 1);
    G.mirror(m, 29.3, 10.1, 13.6, { reach: 1.8, w: 1.1, h: 2.8 });
    G.handle(m, [22.4, 10.7, 14.6], [22.4, 11, 12.2], [0, 0.5, 0], S.fitting, 0.1);
}
function roof(m) {
    G.hatch(m, 20.6, 6.2, TOP, 2.1, { name: 'hatch0', deep: 0.64, inside: 'room', mat: S.armour, angle: 1.7, ajar: m.damaged ? 1.5 : 0 });
    G.beacon(m, 17.6, -7, TOP, 0.62);
    if (!isWreck(m)) G.aerial(m, 17, 8.2, TOP, 13, { lean: m.damaged ? 0.3 : 0.05 });
    small(m, () => m.round(1, (n) => m.lathe(21.6, -5.8, [[0.7, TOP - 0.05], [0.7, TOP + 0.4], [1.2, TOP + 0.45], [1, TOP + 0.8], [0.3, TOP + 0.95]], S.armour, { n: n + 2, bottom: null })));
    m.detail(() => m.both((s) => { if (!m.damaged || s > 0) G.headlamp(m, 24.6, 6.2, TOP + 1.1, 0.6, { point: false, guard: false }); }));
}
// Two seats and a third man between them, the desk with the wheel; behind them, over the wheels, the box that sets off the rocket and what they need for the night.
function inside(m) {
    small(m, () => { m.box(15.6, -10.5, 11.25, 20.4, 10.5, 11.5, C.floor); m.extrude('y', [[20.4, 11.25], [22, 9.4], [22.6, FLOOR], [22.8, FLOOR], [22.2, 9.5], [20.6, 11.5], [20.4, 11.5]], -10.5, 10.5, GREEN); m.box(22.6, -10.4, FLOOR - 0.3, 29.4, 10.4, FLOOR, C.floor); });
    for (const y of [-5.8, 5.8]) G.seat(m, 24.7, y, FLOOR, { w: 4, back: 4.6 });
    m[m.damaged ? 'detail' : 'fine'](() => m.oneSided(() => {
        m.box(27.75, -10, 10.7, 29.7, 10, 12.2, GREEN, { bevel: 0.2 });
        G.dashboard(m, 27.7, -5.6, 10.6, { w: 5, h: 1.4 }); if (!m.damaged) G.dashboard(m, 27.7, 5, 10.6, { w: 3.6, h: 1.4 });
        G.steeringWheel(m, 26.4, -5.6, 12.4, { r: 1.6, lean: 0.5 });
        G.seat(m, 24.7, 0, FLOOR, { w: 3.2, back: 3.6 }); G.lever(m, 26, -2.4, FLOOR, 3);
        // Launch box with its lit buttons, wireless set, a rolled blanket
        m.box(16, 2.4, 11.5, 18.6, 7.4, 14.6, S.fitting, { bevel: 0.12 }); for (let i = 0; i < 6; i++) m.box(18.5, 3 + (i % 3) * 1.3, 12.2 + (i > 2 ? 1.1 : 0), 18.75, 3.8 + (i % 3) * 1.3, 12.9 + (i > 2 ? 1.1 : 0), [S.red, S.amber, S.green][i % 3]);
        if (!isWreck(m)) { m.box(16, -7.2, 11.5, 19, -3, 14, S.can, { bevel: 0.1 }); m.texels(9, () => m.poly([[19.08, -6.6, 12], [19.08, -3.6, 12], [19.08, -3.6, 13.6], [19.08, -6.6, 13.6]], [1, 0, 0], S.gauge)); }
        if (!m.damaged) G.tarpaulin(m, [20.6, -7, 12.2], [20.6, -1.4, 12.2], 0.8, { straps: 2, mat: S.canvasDark });
        // On the desk: the map of the target, a flask
        m.push().move(28.6, 1.2, 12.2).rotZ(0.3).box(-0.9, -1.6, 0, 0.9, 1.6, 0.1, S.white).box(-0.5, -0.9, 0.05, 0.1, 0.4, 0.17, S.redPaint).pop();
        m.lathe(28.8, 8.4, [[0.36, 12.2], [0.36, 13.6], [0.24, 13.7], [0.24, 14.1]], S.can, { n: 8, bottom: null });
    }));
}

// ---------------------------------------------------------------- engines and what stands on the deck
function engines(m) {
    const z = DECK, top = 16.2;
    lod(m, () => m.box(3.8, -9.6, z, 13.6, 9.6, top, S.armour), () => m.extrude('x', [[-9.6, z], [9.6, z], [9.6, top - 1.2], [8.4, top], [-8.4, top], [-9.6, top - 1.2]], 3.8, 13.6, S.armour, { bevel: 0.16 }));
    m.both((s) => {
        G.engineGrille(m, 8.8, 4.2, 13, 8, top, { across: 'y', pitch: 1, bars: 2, deep: 1.8 });
        G.fanGrille(m, 6.3, 6.1, top, 1.75, { blades: 6, rings: 2 });
        G.studs(m, [4.3, 8.2, top], [13, 8.2, top], 7);
        // Slats in its side, the silencer before them with a shield, the pipe goes up behind the cab
        onto(m, '+y', 0, 9.6, 0, () => small(m, () => { for (let i = 0; i < 4; i++) { const v = z + 0.7 + i * 0.75; m.extrude('x', [[v, -0.05], [v + 0.5, -0.05], [v + 0.12, 0.34], [v, 0.34]], 5, 12.4, S.armourDark); } }));
        if (!m.damaged || s > 0) m.detail(() => G.exhaust(m, [[4.6, 9.5, 13], [5.4, 11, 13], [12.7, 11, 13.2], [12.7, 11, 19.6]], 0.62, { shield: false }));
        small(m, () => m.push().move(6.2, 11, 13.02).rotY(RIGHT).lathe(0, 0, [[0.6, 0], [0.92, 0], [0.92, 5.4], [0.6, 5.4]], S.shield, { n: 5, from: RIGHT * 0.4, to: RIGHT * 2.4, ...RING }).pop());
        small(m, () => { for (const x of [6.6, 10.6]) m.extrude('x', [[10.1, DECK], [11.9, DECK], [11.5, 12.6], [10.5, 12.6]], x - 0.14, x + 0.14, S.fitting); });
    });
    breach(m, [7.4, 9.3, 14.6], [0, 0.9, 0.3], 1.9, { seed: 4 });
}
function stores(m) {
    // Right: fuel, the desk of the man who launches with its lid open, two drums of cable
    G.fuelDrum(m, [-7.4, 8.2, 14.2], [2.6, 8.2, 14.2], 2.5, { mat: S.armour, n: 13 });
    small(m, () => { for (const x of [-5.6, 0.8]) m.extrude('x', [[5.8, DECK], [10.6, DECK], [10.2, 13], [8.2, 12.3], [6.2, 13]], x - 0.2, x + 0.2, S.fitting); m.round(0.6, (n) => m.lathe(-2.4, 8.2, [[0.7, 16.6], [0.66, 17], [0.5, 17.1]], S.redPaint, { n: n + 2, bottom: null })); });
    if (isWreck(m)) breach(m, [-3, 10, 15.9], [0, 0.7, 0.7], 1.8, { seed: 6 });
    desk(m, -11.6, 5.8);
    for (const x of [-17.4, -22.4]) drum(m, x, 5.4, 11, 14.35, x < -20 ? S.hose : COPPER);
    small(m, () => { for (const y of [5.8, 10.4]) m.box(-24.4, y, DECK - 0.05, -15.4, y + 0.6, DECK + 0.5, S.fitting); });
    // Left: chest for tools, on it the net, the spare wheel, tools, cans
    G.stowage(m, -5.4, -11.6, DECK, 2.8, -5.8, DECK + 3.4, { side: '-y', lids: 2, mat: S.armour, handles: true, ajar: isWreck(m) ? [1.6, 0] : [] });
    if (!m.damaged) G.tarpaulin(m, [-5, -8.6, DECK + 4.1], [2.4, -8.6, DECK + 4.1], 0.78, { mat: S.canvas });
    m.push().move(-19.3, -7.9, DECK + 1.28);
    roadWheel(m, 4.5, 2.5, { disc: S.armourDark, edge: RIM, nuts: 6 });
    m.pop();
    small(m, () => { m.box(-19.6, -12.2, DECK + 2.5, -19, -3.6, DECK + 2.9, S.fitting); for (const y of [-12.1, -3.7]) m.box(-19.6, y - 0.12, DECK - 0.1, -19, y + 0.12, DECK + 2.6, S.fitting); m.lathe(-19.3, -7.9, [[0.7, DECK + 2.8], [0.6, DECK + 3.3], [0.3, DECK + 3.4]], S.redPaint, { n: 8, bottom: null }); });
    G.tools(m, 'top', -12.6, -6.4, DECK, ['shovel', 'axe'], { gap: 1.2 });
    if (!m.damaged) { tea(m); G.jerrycan(m, -25.4, -5.6, DECK, 1.5); }
    G.jerrycan(m, -25.4, -8.8, DECK, 1.62, S.redPaint);
}
// For the hours of waiting: a samovar with its pot and two glasses on a box, a stool beside it.
function tea(m) {
    const top = DECK + 2.1;
    G.woodenBox(m, -13, -11.6, DECK, -8.4, -8.6, top);
    small(m, () => m.round(0.8, (n) => m.lathe(-11.6, -10.1, [[0.62, top], [0.42, top + 0.3], [0.86, top + 0.9], [0.98, top + 1.8], [0.7, top + 2.1], [0.66, top + 2.4], [0.3, top + 2.5]], S.brass, { n: n + 3, bottom: null })));
    m.fine(() => {
        m.lathe(-11.6, -10.1, [[0.3, top + 2.45], [0.46, top + 2.6], [0.4, top + 3], [0.12, top + 3.15]], S.white, { n: 9, bottom: null });
        m.rod([-10.7, -10.1, top + 0.8], [-10.2, -10.1, top + 0.72], 0.09, S.brass, { n: 5 });
        for (const s of [-1, 1]) G.handle(m, [-11.6, -10.1 + s * 0.9, top + 1.7], [-11.6, -10.1 + s * 0.8, top + 1], [0, s * 0.4, 0], S.brass, 0.08);
        for (const [x, y] of [[-9.6, -10.8], [-9.3, -9.5]]) m.lathe(x, y, [[0.2, top], [0.24, top + 0.55]], M.paint('copper:4.6', { gloss: 1, surface: 'none' }), { n: 7, bottom: null });
    });
    // Folding stool
    small(m, () => { m.sheer(() => m.box(-15.6, -11.3, DECK + 1.9, -13.9, -9.6, DECK + 2, S.canvas)); for (const y of [-11.2, -9.7]) for (const k of [-1, 1]) m.rod([-14.75 - k * 0.8, y, DECK - 0.02], [-14.75 + k * 0.8, y, DECK + 1.95], 0.1, S.handle, { n: 4 }); });
}
// Desk with switches, meters and a telephone; its lid is folded up against the rain.
function desk(m, x, y) {
    const z = DECK, w = 3.2;
    lod(m, () => m.box(x - w, y, z, x + w, y + 4.6, z + 3.8, S.armour), () => m.extrude('x', [[y, z], [y + 4.8, z], [y + 4.8, z + 2.2], [y + 1.4, z + 3.8], [y, z + 3.8]], x - w, x + w, S.armour, { bevel: 0.12 }));
    small(m, () => {
        const n = norm([0, 1.6, 3.4]), at = (u, v, h = 0.06) => add([x + u, y + 1.4 + 3.4 * v, z + 3.8 - 1.6 * v], scale(n, h));
        m.poly([at(-w + 0.4, 0.94), at(w - 0.4, 0.94), at(w - 0.4, 0.08), at(-w + 0.4, 0.08)], n, S.gloom);
        m.texels(9, () => m.poly([at(-2.5, 0.42, 0.12), at(0.6, 0.42, 0.12), at(0.6, 0.12, 0.12), at(-2.5, 0.12, 0.12)], n, S.gauge));
        for (let i = 0; i < 5; i++) { const a = at(-2.2 + i * 0.62, 0.72, 0.05); m.rod(a, add(a, scale(n, 0.36)), 0.15, [S.red, S.amber, S.green, S.bright, S.bright][i], { n: 4 }); }
        const phone = at(1.7, 0.45, 0.05); m.push().move(...phone).rotX(-0.44); m.box(-0.5, -1.1, 0, 0.5, 1.1, 0.5, S.black, { bevel: 0.12 }); m.pop();
        G.hose(m, [add(phone, [0, 1, 0.1]), add(phone, [0.6, 1.9, -0.8]), add(phone, [1.2, 1.5, -2.2]), [x + w, y + 3.4, z + 0.8]], 0.08, S.black);
        // Its lid
        m.push().move(x, y + 1.4, z + 3.8).rotX(-0.36); m.box(-w - 0.05, -0.12, 0, w + 0.05, 0.06, 3.7, S.armour, { bevel: 0.05 }); m.pop();
        for (const s of [-1, 1]) m.rod([x + s * (w - 0.2), y + 2.6, z + 3.2], [x + s * (w - 0.2), y + 2.6, z + 6.4], 0.07, S.bright, { n: 4 });
    });
}
// Drum with wound cable between two discs, on a stand, turned by a crank.
function drum(m, x, y0, y1, z, cable) {
    const wound = M.make((o, s, t) => M.set(o, cable === S.hose ? 'ink:5' : 'copper:4', M.mod(t, 0.34) < 0.13 ? 0.66 : 1.1), { edge: 0.2, kind: 'none', surface: 'none' }), l = y1 - y0 - 0.8;
    m.push().move(x, y0 + 0.4, z).rotX(-RIGHT);
    m.oneSided(() => lod(m, () => m.cyl(0, 0, 0, l, 2, 2, wound, { n: 7 }), () => { m.cyl(0, 0, 0.1, l - 0.1, 1.7, 1.7, wound, { n: 10, ...RING }); for (const q of [0, l - 0.2]) m.cyl(0, 0, q, q + 0.2, 2.15, 2.15, S.armour, { n: 11 }); }, () => {
        m.lathe(0, 0, [[1.68, 0.2], [1.78, l * 0.5], [1.7, l - 0.2]], wound, { n: 12, ...RING });
        for (const q of [0, l - 0.2]) { m.lathe(0, 0, [[2.1, q], [2.24, q + 0.1], [2.1, q + 0.2]], S.armour, { n: 13 }); for (let i = 0; i < 3; i++) m.push().rotZ((i * TAU) / 3).poly(circle(1.15, 0, 0.4, 6).map(([a, b]) => [a, b, q ? q + 0.26 : q - 0.06]), [0, 0, q ? 1 : -1], S.gloom).pop(); }
    }));
    m.pop();
    small(m, () => {
        for (const y of [y0, y1]) m.extrude('y', [[x - 1.7, DECK + 0.4], [x + 1.7, DECK + 0.4], [x + 0.4, z + 0.5], [x - 0.4, z + 0.5]], y - 0.12, y + 0.12, S.fitting);
        m.rod([x, y0 - 0.3, z], [x, y1 + 0.6, z], 0.26, S.bright, { n: 6 });
        m.fine(() => { m.box(x - 0.16, y1 + 0.3, z - 0.1, x + 0.16, y1 + 0.5, z + 1.5, S.fitting); m.rod([x, y1 + 0.4, z + 1.4], [x, y1 + 1.2, z + 1.4], 0.16, S.handle, { n: 6 }); });
    });
}

// ---------------------------------------------------------------- the girder and its rams
// Lower pin of the rams in the frame, and where they push the girder.
const PIN = [-10.4, 0, 9.4], KNEE = [3.6, 0, 16.5];
function girder(m, isLoaded) {
    // The fork behind the cab on which it rests, the bearings of its shaft
    m.both(() => {
        lod(m, () => m.box(13.4, 2.6, DECK - 0.4, 14.4, 3.6, 16, S.fitting), () => m.extrude('x', [[2.4, DECK - 0.5], [4, DECK - 0.5], [3.4, 16.12], [1.2, 16.12]], 13.6, 14.6, S.fitting, { bevel: 0.1 }));
        lod(m, () => m.box(-27, 2.5, 10.6, -23.8, 3.4, 14.6, S.fitting), () => m.extrude('y', [[-28, 10.8], [-22.8, 10.8], [-24.4, 14.4], [-26.4, 14.4]], 2.5, 3.5, S.fitting, { bevel: 0.1 }));
    });
    m.part('cradle', { parent: 'body', pivot: SHAFT, open: { axis: [0, 1, 0], angle: -RAISED } });
    const low = 16.1, high = 17.9, y0 = 1.3, y1 = 2.3;
    m.both(() => {
        m.level(() => m.box(-27, y0, low, 16.4, y1, high, S.armour), () => { for (const [a, b] of [[low, low + 0.3], [high - 0.3, high]]) m.box(-27, y0, a, 16.4, y1, b, S.armour); m.box(-27, 1.66, low + 0.2, 16.4, 1.94, high - 0.2, S.armour); });
        // Arms down to the shaft
        m.extrude('y', [[-27, low + 0.2], [-19.6, low + 0.2], [-24, 12.5], [-26.6, 12.5]], 1.4, 2.2, S.armour);
        m.fine(() => { for (let i = 0; i < 7; i++) m.box(-22.4 + i * 5.4, y0 + 0.08, low + 0.2, -22.2 + i * 5.4, y1 - 0.08, high - 0.2, S.armour); });
        G.studs(m, [-26.4, y1, high - 0.15], [15.8, y1, high - 0.15], 20, [0, 1, 0], 0.11);
    });
    m.push().move(SHAFT[0], -3.9, SHAFT[2]).rotX(-RIGHT); m.round(0.9, (n) => m.cyl(0, 0, 0, 7.8, 0.85, 0.85, S.bright, { n })); m.pop();
    m.detail(() => { for (let i = 0; i < 7; i++) m.box(-24.8 + i * 6.4, -y0, low + 0.3, -24 + i * 6.4, y0, high - 0.4, S.armour); });
    // Rail on which the shoes of the rocket run
    m.box(-22, -0.5, high - 0.5, 16.8, 0.5, 18.45, S.bright);
    m.point('muzzle', 16.8, 0, 18.2);
    for (const x of [-15.6, 4.6]) fork(m, x, high);
    G.hose(m, [[-24, 1, 15.6], [-14, 0.9, 15.9], [-2, 0.9, 15.8], [6, 0.8, 16.2]], 0.15);
    m.point('ram', ...KNEE);
    if (isLoaded) {
        m.part('rocket', { parent: 'cradle', pivot: [0, 0, AXIS] });
        m.push().move(-30.4, 0, AXIS);
        if (isWreck(m)) stump(m); else rocket(m);
        m.pop();
        if (!m.damaged) ribbons(m);
    }
    rams(m);
}
// Fork that holds the rocket at its sides, with a pad below it and a catch on each arm.
function fork(m, x, high) {
    const r = 3.42, bow = (R, n) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI + 0.1 + ((Math.PI - 0.2) * i) / n; return [R * Math.cos(a), AXIS + R * Math.sin(a)]; }), draw = (n, crease) => m.extrude('x', [...bow(r + 0.62, n), ...bow(r, n).reverse()], x - 0.6, x + 0.6, S.team, { crease });
    lod(m, () => draw(4), () => draw(5), () => draw(12, 40));
    small(m, () => {
        m.box(x - 0.9, -2.5, high - 0.05, x + 0.9, 2.5, AXIS - r - 0.2, S.fitting, { bevel: 0.1 });
        m.both(() => { m.box(x - 0.8, r + 0.02, AXIS - 0.4, x + 0.8, r + 0.9, AXIS + 0.4, S.fitting, { bevel: 0.1 }); m.fine(() => G.handle(m, [x - 0.4, r + 0.5, AXIS + 0.4], [x + 0.4, r + 0.5, AXIS + 0.4], [0, 0.2, 0.7], S.redPaint, 0.1)); });
    });
}
// Red ribbons on the pins that have to be drawn before the launch.
function ribbons(m) {
    small(m, () => { for (const [t, y] of [[-14, 3.3], [6.2, 3.4], [6.2, -3.4], [-14, -3.3]]) { const s = Math.sign(y); m.rod([t, y - s * 0.4, AXIS + 0.2], [t, y + s * 0.4, AXIS + 0.2], 0.12, S.bright, { n: 4 }); m.sheer(() => m.poly([[t - 0.3, y + s * 0.4, AXIS + 0.2], [t + 0.3, y + s * 0.4, AXIS + 0.2], [t + 0.4, y + s * 0.62, AXIS - 2], [t - 0.2, y + s * 0.62, AXIS - 2.1]], [0, s, 0.1], RIBBON)); } });
}
// Two rams lie between the rails. `ram` turns around its lower pin, `rod` slides in it.
function rams(m) {
    const d = sub(KNEE, PIN), l = Math.hypot(...d), way = scale(d, 1 / l), [u, , v] = sub(KNEE, SHAFT), [c, s] = [Math.cos(RAISED), Math.sin(RAISED)], e = sub([SHAFT[0] + u * c - v * s, 0, SHAFT[2] + u * s + v * c], PIN), angle = Math.atan2(e[2], e[0]) - Math.atan2(d[2], d[0]), at = (t, y) => add(add(PIN, scale(way, t)), [0, y, 0]);
    m.part('ram', { parent: 'body', pivot: PIN, open: { axis: [0, 1, 0], angle: -angle } });
    m.detail(() => m.both(() => {
        m.along(at(0.5, 0.62), at(l - 1, 0.62), (h) => m.level(() => m.cyl(0, 0, 0, h, 0.58, 0.58, S.armourDark, { n: 6, bottom: null }), () => m.lathe(0, 0, [[0.4, 0], [0.55, 0.2], [0.55, h - 0.4], [0.62, h - 0.36], [0.62, h]], S.armourDark, { n: 9 })));
        small(m, () => m.rod(at(0, 0), at(0, 1.3), 0.5, S.fitting, { n: 7 }));
    }));
    m.part('rod', { parent: 'ram', pivot: PIN, open: { way: scale(way, Math.hypot(...e) - l) } });
    m.detail(() => m.both(() => { m.rod(at(1.4, 0.62), at(l, 0.62), 0.32, S.bright, { n: 8 }); m.rod(at(l, 0), at(l, 1.3), 0.44, S.fitting, { n: 7 }); }));
    m.part('body');
}

/** With its rocket, or as it stands there after the launch. */
export function launcher(m, isLoaded = true) {
    m.part('body', { parent: null });
    frame(m);
    cab(m);
    engines(m);
    stores(m);
    for (const [i, [x, y]] of [[10.4, 10.6], [10.4, -10.6], [-29, 9.3], [-29, -9.3]].entries()) jack(m, `jack${i}`, x, y);
    axles(m, AXLES, { ...TYRE, spring: { y: 3.9, l: 4.4 }, disc: S.armourDark, edge: RIM, sunk: isWreck(m) ? SUNK : 0, bare: (id) => isWreck(m) || (m.damaged && id === 'R2') });
    m.point('smoke', 8, 6, 17).point('fire', 7, -6, 16.6).point('fire', -14, 8, 15).point('wound', 10, 10, 14).point('wound', 24, -11, 12);
    girder(m, isLoaded);
}
// Without tyres it stands on its rims.
const SUNK = 1.95;
/** How the parts lie once it has burnt out: the girder has broken its fork, one door lies in the grass. */
export const LAUNCHER_LIES = {
    body: { at: [0, 0, -SUNK], turn: [0.02, 0.012, 0] }, cradle: { at: [0, 0.6, -0.4], turn: [0.05, 0.05, 0.05] }, rocket: { at: [2, -15.5, -15.6], turn: [0.6, 0.03, 0.5] }, ram: { turn: [0, 0.06, 0] },
    doorL: { at: [-1, -6.4, -8.95], turn: [1.5, 0, 0.4] }, doorR: { turn: [0, 0, -0.9] },
};

/** The same rocket on its way, around its middle. */
export function rocketInFlight(m) {
    m.part('body').push().move(-LONG / 2, 0, 0);
    rocket(m);
    m.point('exhaust', -0.5, 0, 0).point('trail', -10, 0, 0);
    m.part('flame', { parent: 'body', pivot: [0, 0, 0] });
    const pictures = [17, 13.6].map((l, i) => {
        m.part(`flame${i}`, { parent: 'flame', pivot: [0, 0, 0], casts: false });
        m.push().rotY(RIGHT).lathe(0, 0, [[0, -l], [1.2, -l * 0.62], [1.6, -l * 0.14], [1.2, -0.3], [0, 0.2]], M.light('flame'), { n: 9, ...RING, bands: [M.light('flame'), M.light('flame'), M.light('hot'), M.light('hot')] }).pop();
        return `flame${i}`;
    });
    m.anim('flicker', { kind: 'frames', parts: pictures, seconds: 0.12 });
    m.pop();
}
