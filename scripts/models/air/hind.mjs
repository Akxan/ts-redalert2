// Attack helicopter of the red side, 17.5 m long with a rotor of 17.3 m: a flying tank that also carries eight soldiers. One knows it by its two bubbles of glass, one above and behind
// the other, by the drooping wings full of rockets and the two round dust filters over its forehead.
// Order: body, canopies with their crew, cabin with doors, engines, wings with weapons, gun, tail, rotors, landing gear.
import { G, S, facing, lod, small, tiny } from '../lib/gear.mjs';
import { add } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';
import { breach, scar } from '../lib/wreck.mjs';
import { Hull, M, RIGHT, RING, Wing, brokenOff, isWreck, letterOf, livery, onPart, rivets, spread, strip } from './kit.mjs';
import { benchSeat, crewSeat, instruments, sitting, stick } from './crew.mjs';
import { fin, fuelCap, landingLamp, navLamp, pitot, wicks } from './fittings.mjs';
import { bubble, gearPart, leg, pit } from './jet.mjs';
import { bladePaint, mainRotor, tailRotor } from './rotor.mjs';
import { pylon, rocketPod, spindle } from './weapons.mjs';

const { PI, cos, sin } = Math, BREAK = -34, TAIL_HUB = [-79, 1.5, 36], ENGINE_Y = 4.7;
const BODY = new Hull([
    [-67, 0.9, 18.2, 20.6, 19.4, 2.2], [-62, 2.1, 15.8, 21.4, 18.8, 2.2], [-44, 3.3, 13.4, 21.8, 17.8, 2.3], [-30, 4.9, 10, 22, 16.6, 2.6], [-20, 6.4, 7, 22, 15, 3], [-12, 7.1, 5.6, 21.8, 14, 3.4, 3.8], [14, 7.1, 5.4, 21.4, 13.4, 3.4, 3.8],
    [20, 6.9, 5.5, 20.6, 13, 3.2, 3.6], [26, 6.3, 5.7, 18.2, 12.2, 2.8, 3.2], [32, 5.6, 6, 15.2, 11, 2.5, 3], [36, 5.2, 6.2, 13.6, 10.2, 2.4, 2.8], [44, 4.6, 6.7, 11.8, 9.4, 2.4, 2.6], [49, 3.6, 7.3, 11, 9.2, 2.2], [52, 2.2, 7.9, 10.3, 9.1, 2.1], [53.4, 0.8, 8.6, 9.6, 9.1, 2],
]);
const PILOT = new Hull([[19.2, 3, 14, 20.5, 17, 2.2], [22, 4.7, 13, 24.2, 17, 2.3], [26, 5, 12, 25.2, 16.4, 2.3], [30, 4.9, 11, 24, 15.6, 2.3], [33.4, 4.3, 10.5, 20.2, 14.4, 2.4], [35.6, 3.4, 10, 16.4, 13, 2.4], [36.8, 2.4, 10, 13, 12, 2.4]]);
const GUNNER = new Hull([[34.8, 2.8, 9.5, 14, 12, 2.2], [37.4, 4.4, 9, 18, 12.2, 2.3], [41, 4.6, 8.8, 18.9, 12, 2.3], [44.6, 4.2, 8.6, 17.2, 11.4, 2.3], [47.4, 3.3, 8.6, 13.8, 10.8, 2.4], [49.8, 1.8, 8.8, 10.6, 9.8, 2.3]]);
const HUMP = new Hull([[-37, 0.9, 19.4, 22.6, 21, 2.3], [-26, 2.8, 19, 26, 21, 2.5], [-16, 4.2, 19, 28.6, 21, 2.7], [-4, 4.8, 19, 30, 21, 3], [6, 4.4, 19, 29.8, 21, 2.9], [14, 3, 19, 28.6, 21, 2.6], [19.6, 1.8, 19.6, 25.6, 21, 2.4]]);
const ENGINE = new Hull([[-12, 1.8, 22.8, 27, 24.9, 2.2], [-7, 2.6, 21.7, 28.2, 25, 2.3], [2, 3, 21.4, 28.6, 25, 2.5], [13, 3.05, 21.4, 28.6, 25, 2.5], [18, 2.7, 21.9, 28, 25, 2.3], [20, 2.3, 22.5, 27.4, 25, 2.2]]);
const BULGE = new Hull([[-20, 0.6, 9, 11.4, 10.2, 2.2], [-14.5, 2.1, 6.4, 13.4, 9.8, 2.6], [-6, 2.1, 6.2, 13.4, 9.8, 2.6], [-1, 0.6, 8.6, 11.4, 10, 2.2]]);
// Stub wing: nose up, tips down. It carries a fifth of the weight in fast flight.
const WING = new Wing([[5.4, 4.6, 19, 18.6, 2, -0.2], [26, -1.6, 11, 12.9, 1.2, -0.2]], { bend: 0.02 }), FIN = new Wing([[17.4, -56.6, 19.4, 0, 2.6], [22.4, -61, 15.6, 0, 2.3], [39.6, -76.2, 9.6, 0, 1.2]], { bend: 0 }), STABILISER = new Wing([[1.2, -59.6, 9.6, 19.8, 1.2], [13.8, -62.6, 6.4, 19.8, 0.8]], { bend: -0.01 });

// Two greens and sand in soft fields above, light blue-grey below; the owner has the foreheads of the engines, the wings, a belt around the tail and the head of the fin.
const SAND = 'sand:3.3', GREEN = 'olive:2.8', TEAM = 'team:4.4', BELOW = 'steel:4.6';
const camouflage = (X, Y, Z, s) => (noise3(X * 0.055 + 3, Y * 0.1 * s + 9, Z * 0.09) + noise3(X * 0.13, Y * 0.2 * s, Z * 0.2 + 5) * 0.25 > 0.61 ? SAND : GREEN);
const PAINT = livery((X, Y, Z, s) => (X < -45 && X > -51 ? TEAM : Z < (X < -14 ? 7.6 - (X + 14) * 0.2 : 7.6) ? BELOW : X > 45.6 && Z > 9.6 ? 'ink:5' : camouflage(X, Y, Z, s)), [
    { on: 'y', x: 18.8, at: 11.4, size: 4.4, text: '24', color: 'white:5.8' }, { on: 'y', x: -39.4, at: 17.2, size: 4, star: true, color: 'white:5.4' }, { on: 'y', x: -39.4, at: 17.2, size: 3.2, star: true, color: 'red:4.4' },
]);
const DOOR = livery(camouflage), COWL = livery((X, Y, Z, s) => (X > 9 ? TEAM : camouflage(X, Y, Z, s))), WINGS = livery((X, Y, Z, s) => (Y > 15 && Y < 24.6 ? TEAM : camouflage(X, Y, Z, s)), [{ on: 'z', x: -7.6, y: 19.8, size: 5.4, star: true, color: 'white:5.6' }]), UNDER = M.paint(BELOW);
const FIN_PAINT = livery((X, Y, Z, s) => (Z > 28 && Z < 36.4 ? TEAM : camouflage(X, Y, Z, s)), [{ on: 'y', x: -72.6, at: 32, size: 5, star: true, color: 'white:5.6' }]);
S.podGreen = M.paint('olive:3.4', { surface: 'none' }); S.tubeDark = M.paint('olive:2.2', { surface: 'none' }); S.frameGreen = M.paint('olive:2.4', { edge: 0.6, surface: 'none' });

const UPPER = [[4.6, 12.3], [14.6, 12.3], [14.6, 17.9], [4.6, 17.9]], LOWER = [[4.6, 6.7], [14.6, 6.7], [14.6, 12.1], [4.6, 12.1]], PORTHOLES = [[-3, 0.8], [-8, -4.2]];
const spot = (hull, x, v, side) => hull.line([[x, v], [x, v]], side)[0];

function body(m) {
    m.part('body', { parent: null });
    const wreck = isWreck(m);
    BODY.draw(m, PAINT, { from: wreck ? BREAK : -67, torn: wreck ? BREAK : 0, start: wreck ? S.hollow : PAINT, keep: [-20, 20, 36], off: [0.8, 0.18, 0.1], n: [8, 16, 20] });
    BODY.liner(m, -11, 17.6, S.inside, { all: m.damaged });
    HUMP.draw(m, COWL, { n: [6, 14, 18] });
    m.both((s) => {
        cabin(m, s);
        for (const x of [-26, -13, 17, 24, 36]) strip(m, BODY.around(x, -PI / 2, x > 20 ? 0.5 : 1.1, 30), 0.11);
        rivets(m, spread(BODY.line([[-32, 19.4], [-12, 19.8]], 'y', 5), 2.5)); rivets(m, spread(BODY.line([[-24.6, 10], [-24.6, 20]]), 2)); rivets(m, spread(BODY.line([[24.8, 7], [24.8, 15]]), 2));
        BODY.outline(m, [[26, 7], [33, 7.2], [33, 10], [26, 10]], { pitch: 1.8 });
        BODY.outline(m, [[-24, 12], [-15.4, 12], [-15.4, 17.4], [-24, 17.4]], { pitch: 2 });
        // Doors of the wheels, bulged because the wheels are thicker than the wall
        m.push().move(0, 6.5, 0); small(m, () => BULGE.draw(m, PAINT, { n: [6, 9, 14] })); m.pop();
        HUMP.outline(m, [[-24, 1], [-16, 1], [-16, 3], [-24, 2.2]], { side: 'z', pitch: 1.8 });
        // Grips and steps to the pilots
        small(m, () => { for (const [x, z] of [[27.6, 9.2], [30.4, 12.4], [38.2, 8.6]]) { const [p, n] = spot(BODY, x, z); facing(m, p, n, () => m.box(-0.9, -0.3, -0.35, 0.9, 0.3, 0.05, S.cavity)); } });
    });
    fuelCap(m, spot(BODY, -16.6, 19.2), 0.7);
    for (const x of [-20, -8, 9]) strip(m, HUMP.around(x, 0.25, PI - 0.25, 22), 0.12);
    // Mouth of the oil cooler between the engines, lantern that confuses the noses of missiles
    m.push().move(16.4, 0, 27.4).rotY(RIGHT); small(m, () => { m.round(1.6, (n) => m.lathe(0, 0, [[1.7, -3], [1.85, 0], [1.6, 0.25], [1.4, 0], [1.3, -1.6]], S.fitting, { n, ...RING })); m.round(1.4, (n) => m.lathe(0, 0, [[1.32, -1]], S.gloom, { n, bottom: null })); }); m.pop();
    small(m, () => { const z = HUMP.at(-21)[2]; m.round(1.2, (n) => { m.lathe(-21, 0, [[1.3, z - 0.6], [1.3, z + 0.4]], S.fitting, { n, bottom: null }); m.lathe(-21, 0, [[1, z + 0.4], [1, z + 1.9]], S.lantern, { n, bottom: null }); m.lathe(-21, 0, [[1.25, z + 1.9], [1.1, z + 2.4]], S.fitting, { n }); }); });
    G.beacon(m, -31, 0, HUMP.at(-31)[2] - 0.1, 0.5, { name: 'beacon', light: 'tail', glass: 'red:4', seconds: 1.4 });
}
S.lantern = M.make((o, s, t) => M.set(o, M.mod(s, 0.7) < 0.3 ? 'copper:4.4' : 'copper:2'), { edge: 0.4, kind: 'metal', surface: 'none' });

// Cabin: the upper half of its door swings up, the lower one down and is the stair; portholes one can fire through; soldiers back to back
function cabin(m, s) {
    const wreck = isWreck(m), torn = m.damaged && s < 0, side = letterOf(s);
    BODY.door(m, `doorHigh${side}`, UPPER, { hinge: 'top', angle: 1.9, lift: 0.1, mat: DOOR, gone: wreck && torn, panes: [[[5.6, 13.6], [9.1, 13.6], [9.1, 16.6], [5.6, 16.6]], [[10.1, 13.6], [13.6, 13.6], [13.6, 16.6], [10.1, 16.6]]], pane: { r: 1, broken: wreck } });
    BODY.door(m, `doorLow${side}`, LOWER, { hinge: 'low', angle: 2.1, lift: 0.1, mat: DOOR, gone: torn });
    onPart(m, `doorLow${side}`, null, () => tiny(m, () => { if (!torn) for (const z of [8.4, 10.4]) m.box(5.6, 6.05, z - 0.12, 13.6, 6.75, z + 0.12, S.grip); }));
    for (const [i, [a, b]] of PORTHOLES.entries()) BODY.pane(m, [[a, 12.4], [b, 12.4], [b, 15.2], [a, 15.2]], { r: 1.1, mirror: i + 1, broken: torn });
}
function crew(m) {
    const wreck = isWreck(m), hit = m.damaged;
    pit(m, BODY, [[21.4, -3.5], [32.8, -3.3], [32.8, 3.3], [21.4, 3.5]], 10); pit(m, BODY, [[37.8, -3], [47, -2.4], [47, 2.4], [37.8, 3]], 7.8);
    bubble(m, PILOT, { mat: S.frameGreen, hoops: [[22.4, 0.9], [32.6, 0.7]], rails: [[[22.4, 15.2], [27, 14.6], [32.6, 13.4], [36, 12]]], broken: hit });
    bubble(m, GUNNER, { mat: S.frameGreen, hoops: [[37.4, 0.8], [44, 0.7]], rails: [[[37.4, 12.6], [42, 12.2], [44.8, 11.8], [49, 10]]], broken: wreck });
    if (hit) return;
    crewSeat(m, 24.6, 0, 13.6, { floor: 10, sides: false }); instruments(m, 31.4, 0, 9.9, 5.4, 5.2, { hood: 1 }); stick(m, 28, 0, 10, [27.4, 0, 14.6]);
    sitting(m, 24.6, 0, 13.6, { helmet: S.helmetWhite, gaze: 0.35, hands: [[3, 0.2, 1.2], [2.2, -1.8, 0.8]], feet: [[5.6, 0.9, -2.4], [5.6, -0.9, -2.4]], suit: S.overallRed });
    crewSeat(m, 39.6, 0, 9.4, { floor: 7.8, sides: false }); instruments(m, 45.4, 0, 7.7, 4.4, 3.5, { hood: 0.8 });
    sitting(m, 39.6, 0, 9.4, { helmet: S.helmetDark, gaze: -0.4, hands: [[3.2, 0.7, 2.2], [3.2, -0.7, 2.2]], feet: [[4.4, 0.8, -1.2], [4.4, -0.8, -1.2]] });
    // Soldiers in the cabin, seen through the door and the portholes
    tiny(m, () => m.box(-10.6, -6.4, 6.4, 17, 6.4, 6.8, S.grip));
    m.both((s) => { if (s > 0) benchSeat(m, 2, 13.4, 0.08, 10, 1, { floor: 6.8, n: 3 }); if (s > 0) sitting(m, 11, 2.2, 10, { yaw: RIGHT, suit: S.overall, helmet: S.helmetTeam, gaze: 0.3, hands: [[2.6, 0.7, 0.9], [2.4, -0.7, 1.6]], feet: [[3.6, 0.8, -2.6], [3.6, -0.8, -2.6]] }); });
}

// Turbines with their dust filters, pipes that blow to the sides
function engines(m) {
    m.both((s) => {
        m.push().move(0, ENGINE_Y, 0);
        ENGINE.draw(m, COWL, { n: [6, 12, 18], end: S.gloom });
        m.push().move(20, 0, 25);
        spindle(m, [[-0.2, 1.8], [1, 1.8], [1, 1.8], [1.1, 3], [1.9, 3.3], [3.4, 3], [4.8, 2], [5.5, 0.8], [5.7, 0]], S.filter, { mid: [[-0.2, 1.8], [1, 1.8], [1.1, 3], [2, 3.3], [4.4, 2.3], [5.7, 0]], far: [[0, 2.6], [2.4, 3.2], [5.7, 0.2]], bands: [S.gloom, null, S.filter, S.filter, S.filter, S.filter, S.filter, S.filter].map((v) => v ?? S.filter), n: [5, 11, 14], ...RING });
        m.pop();
        for (const x of [-6, 9]) strip(m, ENGINE.around(x, -0.2, PI, 24), 0.12);
        ENGINE.outline(m, [[-3, 0.6], [7, 0.6], [7, 2.4], [-3, 2.4]], { side: 'z', pitch: 1.8 });
        small(m, () => { for (const x of [-1.6, 5.4]) { const [p, n] = spot(ENGINE, x, 25.4); facing(m, p, n, () => m.box(-0.5, -0.24, -0.1, 0.5, 0.24, 0.16, S.alloy)); } });
        const way = [[-6.4, 1.2, 25], [-8.6, 3.2, 25.2], [-10, 5.6, 25.4]];
        small(m, () => m.round(2, (n) => m.pipe(way, 1.8, S.soot, { n, r1: 2.1, open: true })));
        small(m, () => m.along(way[1], way[2], (l) => { m.round(2, (n) => { m.lathe(0, 0, [[2.12, l - 0.1], [1.9, l], [1.65, l - 0.2], [1.5, l - 2.6]], S.hot, { n, ...RING }); m.lathe(0, 0, [[1.52, l - 2.2]], S.cavity, { n, bottom: null }); }); }));
        m.point('exhaust', ...way[2]);
        m.pop();
        if (m.damaged && s < 0) breach(m, [4, ENGINE_Y + 1.8, 28], [0, 0.5, 1], 1.8, { seed: 4 });
    });
}
S.filter = M.paint('steel:3.6', { surface: 'none' });

// Rocket pods below the wings, tubes with guided missiles on the plates at their ends
function wings(m) {
    m.both((s) => {
        const lost = m.damaged && s < 0, end = isWreck(m) && lost ? 16.6 : 26;
        WING.draw(m, WINGS, { low: UNDER, to: end, tip: false });
        for (const y of [9.4, 16.4, 23]) if (y < end) strip(m, WING.line([[y, 0.04], [y, 0.95]]), 0.11);
        if (end > 20) { for (const c of [0.3, 0.66]) rivets(m, spread(WING.line([[8, c], [25, c]]), 2.2)); }
        for (const [i, y, z, top] of [[0, 13.2, 10.5, [14.6, 16.2]], [1, 19.8, 9, [13.2, 14.5]]]) {
            if (y > end || (lost && i)) continue;
            m.push().move(0, y, 0); pylon(m, -8.6, -0.8, z + 1.8, top, UNDER, { t: 0.6, sweep: 0.6 }); m.pop();
            m.push().move(-5, y, z); rocketPod(m, { l: 14, r: 1.95, mat: S.podGreen, nose: S.bandYellow }); m.pop();
        }
        if (lost) m.point('missile', 2, 19.8, 9);
        if (end < 26) return;
        small(m, () => m.extrude('y', [[-13.4, 10], [-12.2, 13.6], [-2, 15.2], [0.6, 14], [2, 9], [-1, 6.8], [-11.4, 6.8]], 26, 26.34, WINGS));
        for (const z of [8.6, 11.8]) {
            small(m, () => { for (const x of [-9, -1.6]) m.beam([x, 26.2, z], [x, 27.4, z], 1.2, 0.4, S.fitting); });
            m.push().move(-5, 27.5, z); spindle(m, [[-7.4, 0.8], [6.7, 0.8], [6.8, 0.9], [7.2, 0.9], [7.6, 0.5]], S.tubeDark, { mid: [[-7.4, 0.8], [6.8, 0.84], [7.6, 0.5]], far: [[-7.4, 0.8], [7.4, 0.8]], bands: [S.tubeDark, S.tubeDark, S.bandRed, S.bandRed], smooth: false, n: [4, 8, 9] }); m.pop();
        }
        navLamp(m, [[-3.4, 26.34, 14.2], [0, 1, 0.2]], s > 0 ? 'green' : 'red');
    });
}

// Gun with four barrels that turns below the chin; eye and radio of the missiles, tube with vanes that measures the wind, comb of aerials
function nose(m) {
    const [x, z] = [43.4, 6.3], end = 54.4;
    onPart(m, 'turret', { pivot: [x, 0, z] }, () => {
        m.push().move(x, 0, z);
        lod(m, () => m.lathe(0, 0, [[1.4, -2.5], [2.6, 0.7]], S.podGreen, { n: 5 }), ...[9, 14].map((n) => () => m.lathe(0, 0, [[0.6, -2.7], [1.9, -2], [2.6, -0.4], [2.6, 0.7]], S.podGreen, { n, smooth: true })));
        small(m, () => { m.box(1, -0.9, -1.4, 3.6, 0.9, 0.5, S.fitting, { bevel: 0.3 }); m.pipe([[0.4, 1.9, 0.2], [1.6, 2, -0.9], [3, 1, -0.6]], 0.36, S.jacket, { n: 6 }); });
        m.push().move(0, 0, -0.5).rotY(RIGHT);
        const l = end - x;
        m.level(() => m.lathe(0, 0, [[0.48, 3], [0.48, l]], S.iron, { n: 6, top: S.gloom }), () => { for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; m.lathe(0.36 * cos(a), 0.36 * sin(a), [[0.17, 3], [0.17, l]], S.iron, { n: 6, bottom: null, top: S.gloom }); } for (const q of [5.6, l - 0.9]) m.lathe(0, 0, [[0.62, q], [0.62, q + 0.4]], S.fitting, { n: 10 }); });
        m.pop().pop();
        m.point('muzzle', end, 0, z - 0.5);
    });
    m.push().move(36.4, -3.4, 5.2); spindle(m, [[-4, 0.4], [-2.6, 1.2], [2.6, 1.2], [2.6, 1.2], [3.6, 0.9], [4, 0]], S.podGreen, { bands: [S.podGreen, S.podGreen, S.podGreen, S.eye, S.eye], n: [6, 10, 16] }); small(m, () => m.box(-1.6, -0.3, 0.9, 1.6, 0.3, 2.4, S.podGreen)); m.pop();
    small(m, () => { m.box(34.6, 2.2, 4.4, 38.6, 4.6, 6.8, S.podGreen, { bevel: 0.4 }); m.box(38.5, 2.6, 4.8, 38.7, 4.2, 6.2, S.eye); });
    // Probe on the right of the gunner
    const foot = [46.6, 3.3, 12];
    pitot(m, [foot, [47.6, 4.6, 13.2], [57, 4.6, 13.2]], 0.16);
    tiny(m, () => { for (const a of [0, RIGHT]) m.push().move(54.8, 4.6, 13.2).rotX(a).box(-0.7, -0.9, -0.03, 0.3, 0.9, 0.03, S.alloy).pop(); });
    small(m, () => { for (const y of [-0.7, 0, 0.7]) m.beam([47.9, y, 11.4], [47.3, y * 1.6, 14], 0.1, 0.34, S.panelBlack); m.box(47.2, -1.1, 11, 48.8, 1.1, 11.5, S.fitting); });
    if (!m.damaged) tiny(m, () => { const [p] = spot(GUNNER, 47.6, 0.6, 'z'), [q] = spot(GUNNER, 45.4, 0.2, 'z'); m.rod(add(p, [0, 0, 0.12]), add(q, [0.2, 0, 0.16]), 0.09, S.black, { n: 4 }); });
    landingLamp(m, [40.6, 1.4, 4.4], { r: 0.85, down: 0.35, arm: 1.6, broken: isWreck(m) });
    fin(m, spot(BODY, 28, 0, 'low'), 2, 1.6); fin(m, spot(BODY, 2, 1.6, 'low'), 1.6, 1.4);
}

function tail(m) {
    if (isWreck(m)) BODY.draw(m, PAINT, { to: BREAK, torn: BREAK, end: S.hollow });
    m.push().rotX(RIGHT); FIN.draw(m, FIN_PAINT); for (const a of [23, 30, 36]) for (const up of [1, -1]) strip(m, FIN.line([[a, 0.03], [a, 0.97]], up), 0.11); m.pop();
    m.both((s) => {
        STABILISER.draw(m, WINGS, { low: UNDER, to: m.damaged && s > 0 ? 9 : 13.8 }); strip(m, STABILISER.line([[7, 0.04], [7, 0.95]]), 0.11);
        for (const x of [-60, -51, -40]) strip(m, BODY.around(x, -PI / 2, PI / 2, 18), 0.1);
        rivets(m, spread(BODY.line([[-58, 19.8], [-36, 19.6]], 'y', 6), 2.2));
        strip(m, BODY.line([[-60, 17.4], [-36, 16.4]], 'y', 5), 0.1);
        wicks(m, [8, 11].map((y) => STABILISER.point(y, 1)));
        // Boxes with bombs of light
        small(m, () => m.push().move(-40.6, 2.6, 14.4).rotX(-0.6) && m.box(-2.4, 0, -1.2, 2.4, 1.1, 1.2, S.fitting, { front: S.cells }) && m.pop());
    });
    // Skid that saves the tail rotor, lamp, wire from the fin to the roof
    m.rod([-62.6, 0, 16.4], [-69.4, 0, 11.6], 0.36, S.fitting, { n: 5 }); small(m, () => { m.rod([-68.4, 0, 18.4], [-69, 0, 12], 0.24, S.chrome, { n: 6 }); m.box(-71, -0.9, 11, -68.4, 0.9, 11.6, S.fitting, { bevel: 0.2 }); });
    navLamp(m, [[-85.5, 0, 38.4], [-1, 0, 0]], 'white', 0.3);
    small(m, () => m.cable([-76, 0.4, 38.6], [-37, 0.4, 21.9], 0.7, 0.07, S.cable, { steps: 4, n: 3 }));
    const [x, y, z] = TAIL_HUB, r = 15.6;
    m.push().scale(1, -1, 1);
    tailRotor(m, { x, y, z, r, chord: 2.3, blades: 3, arm: 2.8, turns: 15, paint: bladePaint(x, -y - 2.8, z, r, [[0.6, 0.72, 'red:4'], [0.72, 0.84, 'white:6'], [0.84, 1.1, 'red:4']]), lost: m.damaged ? { 2: 0.6 } : {} });
    m.pop();
}
function legs(m) {
    gearPart(m, 5.4, () => {
        if (isWreck(m)) return;
        leg(m, { x: 31, r: 1.9, w: 0.55, twin: 0.95, side: 0, top: [32.2, 0, 8.6], thick: 0.5, brace: [36, 0, 7.4], mat: S.fitting, disc: S.discGreen, n: 11, nuts: 4, door: { at: 1.9, l: 4.4, h: 2.2, z: 6.8, dx: 1, mat: UNDER } });
        m.both(() => leg(m, { x: -10, y: 7.7, r: 2.9, w: 0.95, side: 1, top: [-8.6, 5.6, 9.6], thick: 0.72, brace: [-3.4, 5.6, 8.4], mat: S.fitting, disc: S.discGreen, n: 16 }));
    });
}
S.discGreen = M.paint('olive:4', { surface: 'none' });

export function hind(m) {
    body(m); crew(m); engines(m); wings(m); nose(m); legs(m); onPart(m, 'tail', {}, () => tail(m));
    if (m.damaged) { breach(m, [-18, spot(BODY, -18, 14)[0][1] - 0.1, 14], '+y', 2.1, { seed: 6 }); breach(m, spot(BODY, -28, 2, 'z')[0], 'top', 1.6, { seed: 2 }); scar(m, '+y', 22, 6.7, 15, 3, 0.4); }
    const paint = bladePaint(0, 0, 33.6, 69.2, [[0.94, 0.97, 'gold:4.4']], 'gun:2.6');
    mainRotor(m, { x: 0, z: 33.6, r: 69.2, blades: 5, chord: 4.6, dir: 1, deck: 29.7, turns: 4, droop: 3.2, arm: 5.8, cap: 'dome', paint, lost: isWreck(m) ? { 0: 0.45, 1: 0.7, 3: 0.28 } : m.damaged ? { 3: 0.9 } : {} });
    m.point('smoke', -6, 5.4, 28).point('fire', 3, 0, 30).point('hatch', 9.6, 8.4, 9.4).point('dust', 0, 0, 0.5);
}
export const hindDown = { body: { at: [0, 0, -4.4], turn: [-0.09, 0.03, 0] }, tail: brokenOff([BREAK, 0, 14], [-0.35, -0.13, 0.3], [-1, 1, -1]), rotor: { at: [0, 0, -1.8], turn: [-0.12, 0.05, 0.3] } };
