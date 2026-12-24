// Transport helicopter of the blue side, 15.2 m long with a rotor of 16.4 m: a flat, wide cabin for eleven soldiers behind a cockpit for two, both engines on its roof, a long tail
// that is folded up into a swept fin with the tail rotor on its right side. One knows it by the flat body on wide-set wheels, the thin tail and the swept tips of the rotor.
// Order: body with its openings, cockpit, cabin, roof and engines, wheels, tail, rotors, what hangs outside.
import { G, S, facing, small, tiny, upon } from '../lib/gear.mjs';
import { add, lerp, scale, sub } from '../lib/math.mjs';
import { breach, scar } from '../lib/wreck.mjs';
import { Hull, M, RIGHT, RING, Wing, brokenOff, isWreck, letterOf, livery, onPart, opening, rivets, row, spread, strip } from './kit.mjs';
import { benchSeat, crewSeat, instruments, sitting, stick } from './crew.mjs';
import { fin, fuelCap, landingLamp, navLamp, pitot, railAerial, recessedStep, smallTyre, whip, wicks } from './fittings.mjs';
import { bladePaint, mainRotor, tailRotor } from './rotor.mjs';

const { PI } = Math, FLOOR = 5.5, HUB = [0, 30], BREAK = -31, TAIL_HUB = [-82.6, 1.4, 30.4];
const BODY = new Hull([
    [-70.6, 0.7, 13.9, 16.2, 15, 2.2], [-68, 1.9, 12.6, 17.2, 15, 2.3], [-50, 2.9, 11, 17.7, 14.6, 2.3], [-36, 4.2, 9, 18.2, 14, 2.5], [-27, 6.4, 6.4, 18.5, 12.8, 2.9, 3], [-19.5, 9, 3.9, 18.6, 11.4, 3.5, 4.6], [-13, 9.45, 3.6, 18.6, 11, 3.8, 6], [12, 9.45, 3.6, 18.6, 11, 3.8, 6],
    [20, 9.25, 3.6, 18.5, 10.8, 3.5, 5.6], [23.6, 9, 3.65, 18.3, 10.6, 3.4, 5], [24.6, 8.95, 3.7, 17.8, 10.5, 3.4, 5], [30.8, 8.3, 4, 12.9, 8.7, 3.2, 4], [32, 8, 4.2, 12.35, 8.4, 3, 3.6], [36, 6.5, 5, 11.4, 8.1, 2.6, 3], [39, 4.2, 6.2, 10.3, 8.1, 2.3], [40.4, 2.4, 7, 9.5, 8.1, 2.2], [41, 0.9, 7.6, 8.7, 8.1, 2],
]);
// Fairing on the roof: gear box, oil coolers, small turbine; housings of both engines beside it
const ROOF = new Hull([[-41, 1.6, 16.6, 17.9, 17, 2.4], [-33, 2.8, 16.6, 20.4, 17, 2.5], [-22, 4.2, 16.6, 22.8, 17, 2.8], [-10, 5, 16.6, 23.7, 17, 3], [4, 5.4, 16.6, 23.6, 17, 3], [11, 5.4, 16.6, 22, 17, 2.9], [17, 4.6, 16.6, 19.9, 17, 2.7], [20.6, 3.2, 16.6, 18.6, 17, 2.5]]);
const ENGINE = new Hull([[-19.5, 2.2, 18.2, 22.6, 20.3, 2.2], [-15, 2.8, 17.6, 23.2, 20.3, 2.5], [-7, 3.1, 17.2, 23.5, 20.3, 2.7], [0, 3, 17.3, 23.4, 20.3, 2.6], [2.6, 2.7, 17.7, 23, 20.3, 2.4], [3.6, 2.35, 18.1, 22.6, 20.3, 2.2]]);
const ENGINE_Y = 7.6;
const FIN = new Wing([[13.4, -63.5, 18.5, 0, 2.5], [18, -67.4, 15.5, 0, 2.2], [32.6, -80.2, 9.4, 0, 1.4]], { bend: 0 }), STABILISER = new Wing([[0.6, -73.6, 8.6, 14.6, 1.1], [17.2, -75, 6.6, 14.6, 0.75]], { bend: -0.01 });

// Slate blue above, light grey below, black before the wind screen so that nothing dazzles the pilots; the owner has the doors, a belt around the tail and the fin.
const DARK = 'steel:3.2', LIGHT = 'steel:4.4', TEAM = 'team:4.6';
const PAINT = livery((X, Y, Z) => (X > 30.4 && Z > 10.2 && Y < 6.4 ? 'ink:5' : X > -52 && X < -45.4 ? TEAM : (X > -52.7 && X < -44.7) ? 'white:5' : Z < (X < -20 ? 13.4 + (X + 20) * 0.02 : 7) ? LIGHT : DARK), [
    { on: 'y', x: -38.8, at: 14.5, size: 3.4, text: 'OWLS', color: 'white:5' },
    // Small stars below the window of the pilot, one for each flight behind the lines
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ on: 'y', x: 22 + i * 1.3, at: 8.4, size: 1.1, star: true, color: 'white:5', side: 1 })),
]);
const DOOR = livery(() => TEAM, [{ on: 'y', x: -2, at: 7.7, size: 3.6, star: true, color: 'white:6' }, { on: 'y', x: 4.6, at: 7.7, size: 3.4, text: '27', color: 'white:6' }]);
const COWL = livery((X, Y, Z) => (Z > 22.6 && X < -8 && Y < 2.2 ? 'ink:5.4' : 'steel:3.3')), NACELLE = livery((X) => (X > 2.4 ? 'steel:5' : TEAM));
const RUDDER = livery((X, Y, Z) => (Z > 29.4 || Z < 17.4 ? DARK : TEAM), [{ on: 'y', x: -76.6, at: 22.6, size: 4, text: '27', color: 'white:6' }]), TIPS = livery((X, Y) => (Y > 12.6 ? TEAM : DARK)), BELOW = M.paint(LIGHT);

const GLASS = { windscreen: [[25.2, 0.6], [25.2, 6.4], [30.4, 6.2], [30.4, 0.6]], brow: [[20.2, 2], [20.2, 6], [23.3, 6], [23.3, 2]], side: [[20.6, 10], [29.4, 10], [28.8, 12], [25, 15.6], [20.6, 15.7]], chin: [[32.6, 9], [36.6, 8.9], [36, 6.6], [32.7, 5.9]], gunner: [[11.8, 9.9], [18.2, 9.9], [18.2, 15.7], [11.8, 15.7]] };
const GATE = [[-5.6, 5.2], [8.6, 5.2], [8.6, 16.6], [-5.6, 16.6]], GATE_GLASS = [[[-4.5, 10.4], [0.9, 10.4], [0.9, 15.3], [-4.5, 15.3]], [[2.1, 10.4], [7.5, 10.4], [7.5, 15.3], [2.1, 15.3]]];
const GUN = [15, 11.6, 11.2];

function body(m) {
    m.part('body', { parent: null });
    BODY.draw(m, PAINT, { from: isWreck(m) ? BREAK : -70.6, torn: isWreck(m) ? BREAK : 0, start: isWreck(m) ? S.hollow : PAINT, keep: [-19.5, 23.6, 24.6, 30.8, 32] });
    BODY.liner(m, -19, 38, S.inside, { all: m.damaged });
    m.both((s) => {
        const hit = m.damaged && s < 0;
        BODY.pane(m, GLASS.windscreen, { side: 'z', mirror: s > 0 ? 3 : 1, rim: 0.5, broken: hit || isWreck(m) });
        BODY.pane(m, GLASS.brow, { side: 'z', mirror: 0, broken: isWreck(m) });
        BODY.pane(m, GLASS.side, { mirror: s > 0 ? 1 : 2, broken: isWreck(m) });
        BODY.pane(m, GLASS.chin, { mirror: 0, rim: 0.32, broken: hit });
        BODY.pane(m, GLASS.gunner, { mirror: 2, glass: s < 0, broken: isWreck(m) });
        gates(m, s);
        seams(m, s);
    });
    // Post between the panes of the wind screen, wipers
    small(m, () => bar(m, BODY.line([[24.8, 0], [30.8, 0]], 'z'), 0.8, 0.16, S.seal));
    m.both(() => tiny(m, () => { const [p, n] = BODY.line([[30.9, 2.6], [30.9, 2.6]], 'z')[0], tip = BODY.line([[26.2, 1.4], [26.2, 1.4]], 'z')[0]; m.rod(add(p, scale(n, 0.16)), add(tip[0], scale(tip[1], 0.24)), 0.09, S.black, { n: 4 }); m.lathe(p[0], p[1], [[0.3, p[2]], [0.24, p[2] + 0.35]], S.fitting, { n: 7, bottom: null }); }));
}
// Bar that lies on the skin along some places, w wide and h high
const bar = (m, line, w, h, mat) => m.loft(line.map(([p, n]) => [[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]].map(([v, u]) => add(p, [n[0] * u, v, n[2] * u]))), mat, { crease: 20 });

// Sliding door of the cabin with its rails; the crew gets in through a door in front that has no window of its own
function gates(m, s) {
    const gone = m.damaged && s < 0;
    BODY.door(m, `door${letterOf(s)}`, GATE, { way: [-14.4, 0.2, 0], lift: 0.44, t: 0.38, mat: DOOR, panes: GATE_GLASS, pane: { mirror: s > 0 ? 1 : 3, broken: isWreck(m) }, gone });
    small(m, () => { for (const z of [5, 16.95]) m.pipe(BODY.grown(0.16).line([[-19.4, z], [8.8, z]], 'y', 8).map(([p]) => p), 0.17, S.alloy, { n: 4 }); });
    onPart(m, `door${letterOf(s)}`, null, () => { if (!gone) G.handle(m, [6.9, 9.95, 9.6], [8, 9.95, 9.6], [0, 0.35, 0], S.alloy, 0.1); });
    // Door of the cockpit: gap, hinges in front, handle, step below it
    BODY.outline(m, [[19.6, 5], [30.2, 5], [30.2, 11.4], [25.4, 16.9], [19.6, 17]], { r: 0.8, pitch: 1.8 });
    tiny(m, () => { for (const z of [6.4, 10]) { const [p, n] = BODY.line([[30.5, z], [30.5, z]])[0]; m.rod(add(p, [0, 0.1, -0.5]), add(p, [0, 0.1, 0.5]), 0.2, S.alloy, { n: 6 }); } });
    small(m, () => { const [p] = BODY.line([[20.4, 8.8], [20.4, 8.8]])[0]; m.box(p[0], p[1] - 0.1, p[2] - 0.16, p[0] + 1.1, p[1] + 0.2, p[2] + 0.16, S.alloy, { bevel: 0.06 }); });
    { const [p, n] = BODY.line([[23.6, 4.9], [23.6, 4.9]])[0]; facing(m, p, n, () => G.step(m, 'here', 0, 0, 0, 2.6, 0.9)); }
    recessedStep(m, BODY.line([[14.8, 7], [14.8, 7]])[0]);
}
// Gaps between the plates with their rivets, covers of what one has to get at
function seams(m, s) {
    for (const x of [-27, -19.4, 10.4]) strip(m, BODY.around(x, -PI / 2, PI / 2, 30), 0.1);
    strip(m, BODY.line([[-27, 13.2], [-19.5, 12], [-14, 12]]), 0.1);
    strip(m, BODY.line([[32.1, 4.6], [32.1, 12]], 'y', 1), 0.12);
    rivets(m, spread(BODY.around(-26.2, -PI / 2, PI / 2, 24), 1.8));
    BODY.outline(m, [[-18, 5.6], [-13.6, 5.6], [-13.6, 9.8], [-18, 9.8]], { pitch: 2 });
    BODY.outline(m, [[33, 9.6], [37.4, 9.4], [36.6, 10.9], [33, 11.7]], { r: 0.3, pitch: 1.6 });
    if (s > 0) fuelCap(m, BODY.line([[-16, 14.2], [-16, 14.2]])[0]);
    else BODY.outline(m, [[-25.4, 9], [-20.4, 8], [-20.4, 14], [-25.4, 14]], { pitch: 2 });
    for (const x of [-10, 14]) band(m, x, 17.2);
}
// Band of light that only the comrades behind see at night
const band = (m, x, z) => BODY.plate(m, [[x, z - 0.35], [x + 3, z - 0.35], [x + 3, z + 0.35], [x, z + 0.35]], 0.09, S.glowBand, { r: 0 });
S.glowBand = M.make((o, s, t, w, h) => { if (t > h * 0.25 && t < h * 0.75 && s > w * 0.08 && s < w * 0.92) M.set(o, 'leaf:6'); else M.set(o, 'ink:4'); }, { edge: 0, kind: 'none', surface: 'none' });

// Cockpit for two behind the wide panel, lever between them, radio above; cabin with two benches on a floor of ribbed sheet
function inside(m) {
    m.fine(() => {
        m.oneSided(() => m.box(-18.6, -8.7, FLOOR - 0.4, 30, 8.7, FLOOR, S.floorSheet));
        m.box(-18.7, -8.6, FLOOR, -18.2, 8.6, 17.8, S.inside);
        // Bulkheads behind the gunners, ribs behind the pilots
        for (const y of [-6.2, 6.2]) m.box(10.8, y - 2.4, FLOOR, 11.2, y + 2.4, 17.4, S.inside);
        for (const y of [-8.1, 8.1]) m.box(18.4, y - 0.6, FLOOR, 18.8, y + 0.6, 16.6, S.inside);
    });
    benchSeat(m, -17.6, -7, 1, FLOOR + 3.4, 1, { floor: FLOOR, n: 3 });
    benchSeat(m, -4.6, 7.4, 0.08, FLOOR + 3.4, 1, { floor: FLOOR, n: 3 });
    benchSeat(m, -4.6, 7.4, -0.08, FLOOR + 3.4, -1, { floor: FLOOR, n: 3 });
    // Crate under a net and a helmet that hangs from the roof
    tiny(m, () => { m.box(-4, -7.6, FLOOR, 1.4, -4.4, FLOOR + 3.2, S.can, { bevel: 0.2 }); for (const x of [-2.8, 0.2]) m.box(x - 0.2, -7.7, FLOOR, x + 0.2, -4.3, FLOOR + 3.3, S.belt); });
    if (isWreck(m)) return;
    instruments(m, 30.2, 0, FLOOR + 2.4, 13, 3.4);
    tiny(m, () => { m.box(22.4, -1, FLOOR, 30, 1, FLOOR + 3.2, S.panelBlack, { bevel: 0.2 }); m.texels(9, () => m.poly([[23, -0.8, FLOOR + 3.24], [29.4, -0.8, FLOOR + 3.24], [29.4, 0.8, FLOOR + 3.24], [23, 0.8, FLOOR + 3.24]], [0, 0, 1], S.dials)); m.box(19.6, -1.4, 16.2, 23.4, 1.4, 17.3, S.panelBlack); });
    m.both((s) => {
        crewSeat(m, 22.6, 4.1, FLOOR + 3, { floor: FLOOR });
        stick(m, 26.6, 4.1, FLOOR, [26, 4.1, FLOOR + 4.6]);
        sitting(m, 22.6, 4.1, FLOOR + 3, { helmet: s > 0 ? S.helmetTeam : S.helmetWhite, gaze: s > 0 ? 0.1 : 0.55, hands: s > 0 ? [[3.4, 0.2, 1.7], [2.6, -2.4, 0.9]] : [[3.3, 0.7, 2.9], [3.2, -0.6, 3]], feet: [[6, 0.9, -2.2], [6, -0.9, -2.2]] });
    });
    // A map lies on the knees of the left one
    tiny(m, () => m.push().move(25.2, -4.1, FLOOR + 5.2).rotY(-0.5).box(-1, -1.3, 0, 1, 1.3, 0.08, S.paper).pop());
}
S.cells = M.make((o, s, t, w, h) => { const u = M.mod(s, w / 6) / (w / 6), v = M.mod(t, h / 5) / (h / 5); M.set(o, u > 0.28 && v > 0.28 ? 'gold:3.4' : 'gun:3'); }, { edge: 0.4, kind: 'metal', surface: 'none', density: 9 });
S.floorSheet = M.paint('steel:3', { surface: 'tread' });
S.paper = M.make((o, s, t) => M.set(o, M.H(s * 2.4, t * 2.4, 3) > 0.7 ? 'leaf:6' : 'white:6'), { edge: 0, kind: 'none', surface: 'none' });

// Gun with six barrels in the open window on the right, locked to fire ahead, and the man behind it
function gunner(m) {
    const [x, y, z] = GUN, end = 22.8;
    m.push().move(0, y, z);
    small(m, () => {
        m.push().rotY(RIGHT);
        m.level(() => m.lathe(0, 0, [[0.5, x + 1.6], [0.5, end]], S.iron, { n: 6, top: S.gloom }), () => {
            for (let i = 0; i < 6; i++) { const a = (i * PI) / 3; m.lathe(0.34 * Math.cos(a), 0.34 * Math.sin(a), [[0.15, x + 1.6], [0.15, end - 0.02]], S.iron, { n: 5, bottom: null, top: S.gloom }); }
            for (const q of [x + 4, end - 0.8]) m.lathe(0, 0, [[0.56, q], [0.56, q + 0.35]], S.fitting, { n: 12 });
        });
        m.round(0.9, (n) => m.lathe(0, 0, [[0.62, x - 2.6], [0.95, x - 2.2], [0.95, x + 0.6], [0.7, x + 1.7]], S.fitting, { n }));
        m.pop();
        m.box(x - 1.6, -0.5, 0.6, x + 0.4, 0.5, 1.5, S.iron, { bevel: 0.15 });
        m.beam([x - 1, -0.2, -0.6], [x - 1.4, -2.6, -1.6], 0.6, 0.7, S.fitting); m.beam([x - 1.4, -2.6, -1.6], [x - 1.4, -3.4, -1.6], 1.6, 1.2, S.fitting);
        m.pipe([[x - 0.6, -0.6, 1.1], [x - 1, -1.8, 2], [x - 2, -3.6, 1.2], [x - 2.4, -4.6, -2]], 0.42, S.jacket, { n: 6 });
        for (const v of [-0.7, 0.7]) m.rod([x - 2.6, v * 0.4, 0], [x - 4.2, v, -0.2], 0.16, S.black, { n: 5 });
    });
    m.pop();
    m.point('muzzle', end, y, z).point('missile', end, y, z);
    if (!isWreck(m)) sitting(m, 12.4, 6.2, FLOOR + 3.4, { yaw: 1, helmet: S.helmetDark, suit: S.overallRed, gaze: -0.7, lean: -0.12, hands: [[3.4, 0.9, 2.5], [4, -0.6, 2.4]], feet: [[1.4, 1, -2.8], [1.4, -1, -2.8]] });
}

// Roof: fairing with covers and steps, mouths of the engines, their pipes
function roof(m) {
    ROOF.draw(m, COWL, { n: [8, 16, 22] });
    const hole = [[-13, -1.6], [-13, 1.6], [-19, 1.5], [-19, -1.5]];
    ROOF.plate(m, hole, 0.16, S.fitting, { side: 'z' });
    small(m, () => { for (const x of row(5, -13.8, -18.2)) { const [p] = ROOF.line([[x, 0], [x, 0]], 'z')[0]; m.box(p[0] - 0.34, -1.3, p[2] + 0.1, p[0] + 0.1, 1.3, p[2] + 0.42, S.gloom); } });
    for (const x of [-26, -4.6, 5, 13]) strip(m, ROOF.around(x, 0.1, PI - 0.1, 24), 0.12);
    strip(m, ROOF.line([[-38, 0.02], [-20, 0.02]], 'z'), 0.1); strip(m, ROOF.line([[5, 0.02], [19.6, 0.02]], 'z'), 0.1);
    G.beacon(m, -24, 0, ROOF.at(-24)[2] - 0.1, 0.55, { name: 'beacon', light: 'tail', glass: 'red:4', seconds: 1.3 });
    // Oil runs down behind the gear box: nobody wipes there
    m.both((s) => {
        rivets(m, spread(ROOF.line([[5.4, 3.4], [16.4, 3]], 'z'), 1.3));
        ROOF.outline(m, [[-3, 1], [4, 1], [4, 4.4], [-3, 4.2]], { side: 'z', pitch: 1.8 });
        G.handle(m, [7.6, 4.5, 21.3], [9.8, 4.3, 20.9], [0, 0.5, 0.5]);
        m.push().move(0, ENGINE_Y, 0);
        ENGINE.draw(m, NACELLE, { n: [8, 14, 20], end: S.gloom, start: S.gloom });
        intake(m, s);
        for (const x of [-14, -2.4]) strip(m, ENGINE.around(x, -0.5, PI + 0.3, 26), 0.12);
        strip(m, ENGINE.line([[-14, 19.4], [-2.4, 19.4]]), 0.1);
        tiny(m, () => { for (const x of [-11, -8, -5]) { const [p, n] = ENGINE.line([[x, 19.4], [x, 19.4]])[0]; upon(m, p, n, () => m.box(-0.45, -0.3, 0, 0.45, 0.3, 0.16, S.alloy)); } });
        ENGINE.outline(m, [[-6, 0.4], [-0.4, 0.4], [-0.4, 2], [-6, 2]], { side: 'z', pitch: 1.2 });
        exhaust(m, s);
        m.pop();
        if (m.damaged && s < 0) breach(m, [-7, ENGINE_Y + 1.6, 23], [0, 0.4, 1], 1.9, { seed: 3 });
    });
    // Aerials, blade that cuts wires, tubes for the speed
    fin(m, ROOF.line([[-31, 0], [-31, 0]], 'z')[0], 2.2, 2.4); whip(m, BODY.line([[-37.6, 1.6], [-37.6, 1.6]], 'z')[0], 9);
    small(m, () => { m.extrude('y', [[19.4, 18.4], [23, 18.2], [21.6, 21.6], [20.8, 21.8]], -0.12, 0.12, S.panelBlack); });
    m.both(() => pitot(m, [[22.4, 3.4, 18], [22.6, 3.4, 19.6], [24.8, 3.4, 19.7]]));
}
// Ring of bright metal, behind it the cone that throws out the sand, vanes and darkness
function intake(m) {
    const x = 3.6, z = 20.3;
    m.push().move(x, 0, z).rotY(RIGHT);
    small(m, () => {
        m.round(2.3, (n) => m.lathe(0, 0, [[2.75, -0.9], [2.6, 0.1], [2.3, 0.4], [2, 0.1], [1.9, -1]], S.alloy, { n: n + 2, ...RING }));
        m.round(2, (n) => m.lathe(0, 0, [[1.95, -0.6], [1.75, -2.6]], S.cavity, { n, ...RING }));
        m.round(1, (n) => m.lathe(0, 0, [[1.15, -2.6], [0.95, -0.6], [0.4, 0.3], [0, 0.5]], S.fitting, { n, smooth: true, ...RING }));
        tiny(m, () => { for (let i = 0; i < 7; i++) m.push().rotZ((i * PI * 2) / 7).box(1, -0.06, -2.2, 1.9, 0.06, -0.8, S.alloy).pop(); });
    });
    m.pop();
}
// Wide pipe turned outwards, brown and blue from the heat, in a cooling jacket
function exhaust(m) {
    const way = [[-18.2, 0.1, 20.4], [-20.6, 0.6, 20.5], [-23.6, 1.8, 20.9]];
    m.round(2, (n) => m.pipe(way, 1.95, S.soot, { n, r1: 2.25, open: true }));
    small(m, () => m.along(way[1], way[2], (l) => { m.round(2, (n) => { m.lathe(0, 0, [[2.25, l - 0.1], [2, l], [1.75, l - 0.2], [1.6, l - 3.4]], S.hot, { n, ...RING }); m.lathe(0, 0, [[1.75, l - 2.6], [0, l - 2.5]], S.cavity, { n, ...RING }); m.lathe(0, 0, [[2, 0.35], [2.4, 0.5], [2, 1.1]], S.alloy, { n, ...RING }); }); tiny(m, () => m.lathe(0, 0, [[0.9, l - 2.6], [0.55, l - 1.5], [0, l - 1.1]], S.hot, { n: 10, smooth: true, ...RING })); }));
    m.point('exhaust', way[2][0] - 0.2, way[2][1], way[2][2]);
}

// Main wheel on a long beam that swings, held by an oleo strut; brake hose; small tail wheel on a leg that turns
function wheels(m) {
    const hub = [10.8, 10.9, 2.65];
    m.both(() => {
        if (isWreck(m)) return;
        smallTyre(m, hub, 0.9, { n: 18, nuts: 6 });
        const axle = [hub[0], 9.4, hub[2]], front = [18.4, 8, 5.2], top = [9.4, 9.2, 13.4], half = lerp(axle, top, 0.42);
        m.rod(axle, front, 0.62, S.fitting, { n: 7, r1: 0.8 }); m.rod(half, top, 0.68, S.fitting, { n: 8 }); m.rod(axle, half, 0.42, S.chrome, { n: 7, ...RING });
        small(m, () => {
            m.rod([hub[0], 9, hub[2]], [hub[0], 10.4, hub[2]], 0.5, S.iron, { n: 8 }); m.box(8.2, 8.4, 12.8, 10.6, 9.9, 14.2, S.fitting, { bevel: 0.3 }); m.box(17, 7.2, 4.4, 19.6, 9.1, 6, S.fitting, { bevel: 0.3 });
        });
        G.hose(m, [[hub[0] - 0.4, 9.2, 3], [12.4, 9.5, 4.4], [15.4, 8.9, 5], [17.6, 8.6, 6]], 0.13);
        tiny(m, () => m.along(half, top, () => m.lathe(0, 0, [[0.8, 0], [0.8, 0.4]], S.alloy, { n: 12 })));
    });
}
// All of the tail is one part: in the wreck it has broken off
function tail(m) {
    if (isWreck(m)) BODY.draw(m, PAINT, { to: BREAK, torn: BREAK, end: S.hollow });
    // The fin: its paint is what one sees of it from both sides
    m.push().rotX(RIGHT); FIN.draw(m, RUDDER, {}); for (const [a, b] of [[17.4, 0], [29.4, 0]]) for (const up of [1, -1]) strip(m, FIN.line([[a, 0.03], [a, 0.97]], up), 0.1); m.pop();
    m.both((s) => {
        STABILISER.draw(m, TIPS, { low: BELOW, to: m.damaged && s < 0 ? 12 : 17.2 });
        if (!m.damaged || s > 0) navLamp(m, [[-77.6, 17.4, 14.6], [0, 1, 0]], s > 0 ? 'green' : 'red');
        for (const y of [6, 11.6]) strip(m, STABILISER.line([[y, 0.04], [y, 0.95]]), 0.1);
        wicks(m, [8, 11, 14].map((y) => STABILISER.point(y, 1)));
    });
    navLamp(m, [[-86.8, 0, 27], [-1, 0, 0]], 'white', 0.28);
    // Drive shaft on the back of the tail under its cover, with the bearings one can see
    small(m, () => { m.level(() => m.rod([-40, 0, 18.3], [-66, 0, 17.6], 0.62, S.fitting, { n: 6 }), () => m.rod([-40, 0, 18.3], [-66, 0, 17.6], 0.62, S.fitting, { n: 10 })); for (const x of [-44, -51, -58, -65]) m.box(x - 0.4, -0.85, 17.2, x + 0.4, 0.85, 18.9 - (x + 44) * -0.026, S.alloy, { bevel: 0.2 }); });
    small(m, () => m.push().move(-67.6, 0, 18.2).rotY(-0.7) && m.box(-1.6, -1.2, -1.4, 1.8, 1.2, 1.5, S.fitting, { bevel: 0.5 }) && m.pop());
    // Leg of the tail wheel
    if (!isWreck(m)) {
        const x = -60.4, r = 1.62;
        smallTyre(m, [x, 0, r], 0.55);
        m.rod([x + 1.2, 0, r + 2.4], [x + 3, 0, 12.6], 0.6, S.fitting, { n: 7 });
        small(m, () => { for (const s of [-1, 1]) m.beam([x, s * 0.85, r], [x + 1.2, s * 0.6, r + 2.7], 0.3, 0.7, S.fitting); m.rod([x, -1, r], [x, 1, r], 0.3, S.chrome, { n: 6 }); m.rod([x + 1.8, 0, 6], [x + 7, 0, 11.6], 0.34, S.chrome, { n: 6 }); });
    }
    // Its plates, long aerial on posts along the left side, two blades below
    m.both(() => { for (const x of [-60, -40]) strip(m, BODY.around(x, -PI / 2, PI / 2, 20), 0.1); strip(m, BODY.line([[-66, 14.4], [-31, 13.3]], 'y', 5), 0.1); rivets(m, spread(BODY.line([[-58, 15], [-33, 14.2]], 'y', 5), 1.8)); band(m, -38, 16.4); });
    railAerial(m, BODY.line([[-62, 14.6], [-52, 14.4], [-40, 14], [-34, 13.8]], 'y', 7).map(([p, n]) => [[p[0], -p[1], p[2]], [n[0], -n[1], n[2]]]));
    fin(m, BODY.line([[-44, 0], [-44, 0]], 'low')[0], 1.8, 2); fin(m, BODY.line([[-33, 0], [-33, 0]], 'low')[0], 1.5, 1.4);
    const [x, y, z] = TAIL_HUB, paints = [[0.62, 0.72, 'red:4'], [0.72, 0.82, 'white:6'], [0.86, 1.1, 'gold:4']];
    tailRotor(m, { x, y, z, r: 13.4, chord: 2, lean: 0.35, arm: 2.6, paint: bladePaint(x, y + 2.4, z + 0.9, 13.4, paints), lost: m.damaged ? { 1: 0.55 } : {} });
}
// Winch above the right door with its hook, blade below the chin that cuts wires, lamp to search with, small bombs of light against rockets
function outfit(m) {
    small(m, () => {
        m.beam([7, 7.6, 16.4], [7, 12.4, 18.7], 1, 1.1, S.fitting);
        m.push().move(7, 12.6, 18.6).rotX(RIGHT); m.round(1.1, (n) => m.lathe(0, 0, [[0.9, -1], [1.15, -0.8], [1.15, 0.8], [0.9, 1]], S.fitting, { n })); m.pop();
        m.rod([7, 12.8, 17.6], [7, 12.8, 16.3], 0.08, S.cable, { n: 4 }); m.rod([7, 12.8, 16.6], [7, 12.8, 15.9], 0.3, S.redPaint, { n: 6 });
        m.pipe([[7, 12.8, 15.9], [7, 12.4, 15.4], [7, 12.8, 15], [7, 13.2, 15.4]], 0.1, S.chrome, { n: 5 });
        m.extrude('y', [[33.6, 4.6], [36.6, 5.2], [35, 2.4], [34.2, 2.2]], -0.12, 0.12, S.panelBlack);
    });
    landingLamp(m, [29.6, 0, 2.6], { r: 0.95, down: 0.42, arm: 0.6, broken: isWreck(m) });
    m.both((s) => small(m, () => m.push().move(-31, 5.1, 10.6).rotZ(-0.28) && m.box(-1.6, 0, -1.2, 1.6, 1, 1.2, S.fitting, { front: S.cells }) && m.pop()));
    fin(m, BODY.line([[2, 0], [2, 0]], 'low')[0], 1.9, 1.6);
    for (const x of [-12, 12]) navLamp(m, [[x, 0, 3.6], [0, 0, -1]], 'white', 0.24);
}

export function nighthawk(m) {
    body(m); inside(m); gunner(m); roof(m); wheels(m); onPart(m, 'tail', {}, () => tail(m)); outfit(m);
    if (m.damaged) { breach(m, [-10, BODY.spot(-10, 9)[1], 9], '+y', 2, { seed: 5 }); breach(m, [-46, BODY.spot(-46, 15.6)[1] - 0.1, 15.6], [0, 1, 0.3], 1.5, { seed: 8 }); scar(m, '+y', 26, 8.95, 7.4, 2.6, 0.2); }
    mainRotor(m, { x: HUB[0], z: HUB[1], r: 65.4, chord: 4.2, dir: -1, deck: 23.4, sweep: 0.35, droop: 2.6, cap: 'pendulums', paint: bladePaint(HUB[0], 0, HUB[1], 65.4, [[0.935, 0.965, 'gold:4']]), lost: isWreck(m) ? { 0: 0.3, 2: 0.62 } : m.damaged ? { 1: 0.86 } : {} });
    m.point('smoke', -8, 7, 23.6).point('fire', -2, 0, 23.8).point('hatch', 2, 9.6, 11).point('dust', 0, 0, 0.5);
}
export const nighthawkDown = { body: { at: [0, 0, -2.6], turn: [0.13, 0.02, 0] }, tail: brokenOff([BREAK, 0, 12], [0.3, -0.17, -0.34], [-1.5, -2, -1.4]), rotor: { at: [0, 0, -1.4], turn: [0.1, 0.06, 0.4] } };
