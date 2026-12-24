// Everything that flies (see lib/plane.mjs). Front = +X, wheels on z = 0, `gear` is drawn in by its animation, `ammo0` and `ammo1`
// are the weapons that are gone after the attack.
import { A, G, H, M, RING, S, TAU, circle, row, skin, small } from '../lib/plane.mjs';

const RIGHT = Math.PI / 2, { abs, cos, sin } = Math, T = 'team:5';
const wingOf = (s, name) => name + (s > 0 ? 'R' : 'L');
// Missile on its pylon below a wing. 130
const hung = (m, x0, x1, y, z, wing, r = 0.7, opt = {}) => { m.detail(() => A.pylon(m, x0 + (x1 - x0) * 0.3, x0 + (x1 - x0) * 0.72, y, z + r * 0.8, wing)); return A.missile(m, x0, x1, y, z, r, opt); };
const ammo = (m, i, fn) => { const home = m.now; m.part(`ammo${i}`, { parent: 'body', pivot: [0, 0, 0] }); fn(); m.now = home; return m; };

// ---------------------------------------------------------------- Harrier: fat fuselage, big mouths at its sides, four nozzles that turn down
function harrier(m) {
    m.part('body');
    const top = 'white:4.8', mat = A.livery({ top, belly: 'steel:4', at: 5.4, fields: [[13.4, 16, 0, 9, T], [-13, -10, 5, 9.6, T]], text: [[-6.4, 6.9, 1.9, '37', 'ink:6']] }), plate = skin(top), dark = skin('steel:3.4');
    const list = [[-20, 0.5, 6.6, 7.8], [-14, 1.5, 5.4, 8.7], [-7, 2.5, 4, 9.2], [0, 3, 3, 9.4], [6, 2.9, 2.9, 9.2], [11, 2.1, 3.3, 8.2], [15.4, 1.3, 4.1, 7.2], [19.4, 0.4, 5.2, 6.2]];
    A.body(m, list, mat, { k: 0.85, n: 12, mats: (r) => (r === 6 ? S.steelDark : mat) });
    A.needle(m, [19, 0, 5.7], [23, 0, 5.7]); A.needle(m, [15.6, 0.4, 7], [16.4, 0.4, 8.2], 0.14);
    A.canopy(m, [[4.4, 1.2, 8.8, 9.6], [6.6, 1.7, 8, 11.6], [9.4, 1.6, 7.6, 11.4], [12.6, 0.9, 6.8, 9], [13.6, 0.3, 6.6, 7.6]], { hoops: [6.4, 10.6], crew: [8] });
    m.loft([[[-6, -1, 9], [-6, 1, 9], [5, 1.4, 9], [5, -1.4, 9]], [[-4, -0.5, 9.8], [-4, 0.5, 9.8], [4.6, 0.9, 10.6], [4.6, -0.9, 10.6]]], plate, { crease: 1 });
    // High wing that hangs down, tail, fin
    m.both((s) => {
        A.intake(m, 0.4, 6.4, 3, 6, 1.5, 2.2, plate, { sweep: 0.3, k: 0.8 });
        A.wing(m, [-9.6, 2.6, 1.2, 9], [-10.8, -5.8, 17.6, 6.8], { t: 1.4, tt: 0.6, mat: plate, cuts: [[0.42, plate], [0.68, H], [1, plate]], surfaces: [[0.14, 0.5, wingOf(s, 'flap')], [0.58, 0.96, wingOf(s, 'aileron')]] });
        A.wing(m, [-20, -14.2, 0.8, 7], [-22.4, -18.4, 7.4, 5.6], { t: 0.8, tt: 0.4, mat: plate, cuts: [[0.6, plate], [1, H]], surfaces: [[0.2, 0.95, wingOf(s, 'elevator')]] });
        A.tipLamp(m, s, -8.4, 17.6, 6.8);
        small(m, () => {
            m.loft([[[-9.4, 11, 8], [-5, 11, 8], [-5, 11.7, 8]], [[-9, 11.2, 7], [-5.6, 11.2, 7], [-5.6, 11.5, 7]]], plate, { crease: 1 });
            m.box(-1.6, 2.86, 4.6, 0.2, 3.1, 5.4, S.louvreDark); m.box(-13, 1.6, 7.2, -11.4, 1.9, 7.9, S.louvreDark);
            for (let i = 0; i < 4; i++) m.box(2 + i * 0.9, 2.6, 7.9, 2.5 + i * 0.9, 3.5, 8.2, S.black);
        });
        G.marking(m, 'top', -4.8, 5.4, 9.42, 3, { shape: 'star', color: T });
    });
    A.upright(m, 0, 0, 0, 0, () => A.wing(m, [-19.4, -11, 8, 0], [-22, -18, 15.6, 0], { t: 0.9, tt: 0.5, mat: plate, cuts: [[0.5, plate], [1, H]], surfaces: [[0.15, 0.92, 'rudder']] }));
    small(m, () => { m.loft([[[-17, -0.14, 6], [-12, -0.14, 5.6], [-12, 0.14, 5.6], [-17, 0.14, 6]], [[-17, -0.1, 3.9], [-14.4, -0.1, 3.9], [-14.4, 0.1, 3.9], [-17, 0.1, 3.9]]], dark, { crease: 1 }); m.box(-2.4, -1.4, 2.4, 3, 1.4, 3.1, S.steelDark, { bevel: 0.3 }); });
    A.blade(m, 2, 0, 10, 1.4, 1.2); A.lamp(m, -20.4, 0, 7.2, 'white', 0.35); A.lamp(m, -1, 0, 10, 'red', 0.4);
    // Four nozzles on two axles: the parts nozzle0 and nozzle1 turn about y to blow downwards
    for (const [i, x] of [[0, 2.4], [1, -5.6]]) {
        const r = i ? 1.1 : 1.2, y = i ? 2.7 : 3.4;
        m.part(`nozzle${i}`, { parent: 'body', pivot: [x, 0, 5] });
        m.both(() => { m.push().move(x, y, 5).rotX(-RIGHT).lathe(0, 0, [[r + 0.25, -1], [r + 0.2, 0.4], [r * 0.6, 0.8]], S.steelDark, { n: 9 }).pop(); A.turned(m, [[x - 3.2, r * 0.7], [x - 2.8, r * 0.95], [x, r]], S.burnt, { n: 8, y: y + 0.5, z: 5, bottom: S.dark, open: true }); small(m, () => { for (const d of [-0.4, 0.4]) m.box(x - 3.1, y + 0.4, 5 + d - 0.08, x - 0.8, y + 0.6, 5 + d + 0.08, S.steelLight); }); });
        m.now = 0;
        m.both(() => m.point('exhaust', x - 3.4, y + 0.5, 5));
    }
    A.gear(m, [[8.4, 0, 1.3], [-4.6, 0, 1.4, { twin: true }], [-8.6, 11.4, 0.85, { door: 0, h: 7 }]], 3.6, { mat: plate });
    ammo(m, 0, () => m.both(() => { hung(m, -7.4, 1.8, 6.6, 6.6, 8.2, 0.75, { nose: S.tubeRed }); hung(m, -9, -1.4, 9.6, 6.4, 7.7, 0.55, { band: H }); }));
    m.point('missile', 2.4, 6.6, 6.4).point('missile', 2.4, -6.6, 6.4).point('muzzle', 6, 0, 2.6).point('lamp', 9, 0, 3).point('smoke', -10, 0, 9).point('fire', -3, 0, 9.4).point('hatch', 8, 0, 11.4);
    m.hole(-3, 2.4, 7.6, 2.8); m.hole(-8, -9, 8, 3.2); m.hole(-19, 0, 12, 2.4);
}

// ---------------------------------------------------------------- Black Eagle: black twin-jet with canards, two leaning fins
function blackEagle(m) {
    m.part('body');
    const top = 'ink:6.4', mat = A.livery({ top, belly: 'ink:5.4', at: 4.6, seam: 0.7, fields: [[13, 15.6, 0, 9, T], [15.6, 16.2, 0, 9, 'gold:5']], text: [[8.6, 6, 1.7, '07', 'gold:5']] }), plate = skin(top, 7, 5, 0.66), gold = M.paint('gold:5');
    A.body(m, [[-18.6, 3.3, 4, 7.2], [-12, 3.7, 3.4, 7.8], [-3, 3.5, 3.2, 8.2], [4, 2.5, 3.4, 8.4], [9.6, 1.9, 3.8, 8], [14.6, 1.3, 4.3, 7], [19.4, 0.7, 4.9, 6.2], [22.6, 0.3, 5.3, 5.9]], mat, { k: 0.6, n: 12, mats: (r) => (r === 6 ? S.steelDark : mat) });
    A.needle(m, [22, 0, 5.6], [25.6, 0, 5.6]);
    A.canopy(m, [[1.4, 0.6, 8, 8.8], [4.6, 1.5, 7.6, 11.2], [8.4, 1.5, 7.2, 11.2], [11.8, 0.9, 6.6, 9.2], [13.4, 0.2, 6.4, 7.4]], { hoops: [4, 9.4], crew: [7.2, 4.4], helmet: S.gun });
    m.loft([[[-16, -1.2, 7], [-16, 1.2, 7], [2, 1.1, 8], [2, -1.1, 8]], [[-14, -0.5, 8.3], [-14, 0.5, 8.3], [1.6, 0.8, 9.4], [1.6, -0.8, 9.4]]], plate, { crease: 1 });
    m.both((s) => {
        // Square mouths with a ramp, engine tunnels, double nozzles
        m.loft([[-12, 0], [-2, 0.1], [6.2, 0]].map(([x, d]) => [[x, 2, 3.2 + d], [x, 4.6, 3.2 + d], [x + (x > 0 ? 1.2 : 0), 4.6, 7.2], [x + (x > 0 ? 1.2 : 0), 2, 7.4]]), mat, { crease: 1, end: S.dark });
        m.detail(() => { m.box(6.1, 2.1, 3.1, 6.8, 4.7, 3.5, plate); m.poly([[5.6, 2.3, 3.5], [5.6, 4.4, 3.5], [6.6, 4.4, 7], [6.6, 2.3, 7]], [1, 0, 0], S.fanBlades); });
        A.nozzle(m, -21, 1.8, 5.6, 1.55, { l: 3.4 });
        A.wing(m, [-14, 3.4, 3.2, 6.6], [-14.6, -9.6, 20.6, 6.2], { t: 1.3, tt: 0.5, mat: plate, cuts: [[0.5, plate], [0.56, gold], [0.86, H], [1, plate]], surfaces: [[0.12, 0.5, wingOf(s, 'flap')], [0.56, 0.94, wingOf(s, 'aileron')]] });
        A.wing(m, [4, 8.6, 2, 7.4], [2.6, 5, 7.6, 7.8], { t: 0.7, tt: 0.35, mat: plate, cuts: [[0.6, plate], [1, H]] });
        A.wing(m, [-22.4, -15.4, 3.4, 5.4], [-25, -21, 9.6, 5.2], { t: 0.8, tt: 0.4, mat: plate, cuts: [[0.66, plate], [1, H]], surfaces: [[0.2, 0.95, wingOf(s, 'elevator')]] });
        A.upright(m, 0, 2.9, 6.6, 0.26, () => A.wing(m, [-21, -12.4, 0, 0], [-24, -19.4, 9.6, 0], { t: 0.8, tt: 0.4, mat: plate, cuts: [[0.45, plate], [0.55, gold], [1, H]], surfaces: [[0.12, 0.92, wingOf(s, 'rudder')]] }));
        A.tipLamp(m, s, -12, 20.6, 6.2);
        G.marking(m, 'top', -7, 9, 7.2, 3.4, { shape: 'star', color: 'gold:5' });
        small(m, () => { m.box(-9, 3.9, 6.9, -6.6, 5, 7.15, S.louvreDark); m.box(4.2, 2.2, 6.2, 6.4, 2.6, 6.6, S.black); });
    });
    A.blade(m, -4, 0, 9, 1.6, 1.4); A.blade(m, 12, 0, 3.7, 1.2, -1.1); A.lamp(m, -16, 0, 7.6, 'red', 0.4);
    A.gear(m, [[10, 0, 1.15, { twin: true }], [-6.4, 4.2, 1.5, { h: 3.8 }]], 4, { mat: plate });
    ammo(m, 0, () => m.both(() => hung(m, -9, 2.4, 7.4, 4, 6.1, 0.95, { nose: gold, mat: S.steelLight, band: H })));
    ammo(m, 1, () => m.both(() => hung(m, -10.4, -1.6, 12, 4.4, 5.9, 0.62, { nose: S.tubeRed })));
    m.point('missile', 3, 7.4, 4).point('missile', 3, -7.4, 4).point('muzzle', 7, 2.4, 6.4).point('lamp', 11, 0, 3).point('smoke', -14, 0, 8).point('fire', -8, 0, 8).point('hatch', 6, 0, 11);
    m.hole(-8, -3, 7, 3); m.hole(-9, 12, 6.4, 3.4); m.hole(-20, 4, 12, 2.4);
}

// ---------------------------------------------------------------- Jet of the carrier: single seat, leading edges that run far forward
function hornet(m) {
    m.part('body');
    const top = 'steel:4.8', mat = A.livery({ top, belly: 'white:4.8', at: 3.4, px: 4, fields: [[8.6, 9.8, 0, 9, T]], text: [[5.6, 3.6, 1.3, '71', 'ink:6']] }), plate = skin(top, 5, 4);
    A.body(m, [[-9.6, 2, 2.4, 4.6], [-5, 2.2, 2, 5], [0.6, 2, 2, 5.2], [5, 1.2, 2.2, 4.9], [9.4, 0.8, 2.6, 4.2], [12.6, 0.3, 3, 3.6]], mat, { k: 0.7, n: 12, mats: (r) => (r === 4 ? S.steelDark : mat) });
    A.needle(m, [12.4, 0, 3.3], [14.6, 0, 3.3], 0.14);
    A.canopy(m, [[1, 0.4, 5, 5.4], [3, 1, 4.6, 7], [5.6, 0.95, 4.3, 6.8], [7.8, 0.5, 4, 5.4], [8.6, 0.15, 3.9, 4.4]], { hoops: [3, 6.2], crew: [4.8], size: 0.74 });
    m.both((s) => {
        A.intake(m, -2.6, 1.4, 2.5, 3, 0.8, 0.95, plate, { k: 0.6, sweep: 0.3, deep: 1 });
        A.nozzle(m, -11.4, 1, 3.4, 1, { l: 2.2, n: 8 });
        m.loft([[[-3, 1.6, 4.5], [7.4, 0.9, 4.5], [-3, 1.6, 4.1]], [[-3, 3.2, 4.4], [1.6, 3, 4.4], [-3, 3.2, 4.1]]], plate, { crease: 1 });
        A.wing(m, [-6.4, 0.8, 2, 4.3], [-6.4, -3, 10.4, 4], { t: 0.8, tt: 0.4, mat: plate, cuts: [[0.6, plate], [1, H]], surfaces: [[0.12, 0.5, wingOf(s, 'flap')], [0.56, 0.95, wingOf(s, 'aileron')]] });
        A.wing(m, [-11.6, -8, 1.7, 3.4], [-13.4, -11, 5.8, 3.2], { t: 0.5, tt: 0.3, mat: plate, surfaces: [[0.2, 0.95, wingOf(s, 'elevator')]] });
        A.upright(m, 0, 1.5, 4.4, 0.36, () => A.wing(m, [-9.6, -4.6, 0, 0], [-11.4, -9, 5.2, 0], { t: 0.6, tt: 0.3, mat: plate, cuts: [[0.4, plate], [1, H]], surfaces: [[0.15, 0.92, wingOf(s, 'rudder')]] }));
        A.tipLamp(m, s, -4.6, 10.4, 4, { l: 1 }); G.marking(m, 'top', -3.4, 5, 4.75, 2, { shape: 'star' });
    });
    small(m, () => {
        m.rod([-10.6, 0, 2.2], [-5.4, 0, 2], 0.16, S.steelLight, { n: 4 }); m.box(-10.9, -0.4, 2, -10.4, 0.4, 2.4, S.steelLight);
        A.tank(m, -5.4, 4, 0, 1.3, 0.62, plate); m.box(-2.4, -0.16, 1.7, 1, 0.16, 2.3, S.steel);
        for (const y of [-0.24, 0.24]) m.box(9, y - 0.14, 4.1, 10.6, y + 0.14, 4.36, S.black);
        m.box(6.5, -0.3, 1.3, 7, 0.3, 1.8, S.head); m.box(-8.4, -0.5, 4.5, -5.6, 0.5, 5.1, S.steelDark, { bevel: 0.2 });
    }); A.lamp(m, -2, 0, 5.4, 'red', 0.3); A.blade(m, -3.4, 0, 5, 1, 0.8);
    A.gear(m, [[6.4, 0, 0.7, { twin: true }], [-3.2, 2.4, 0.95]], 2.4, { mat: plate });
    ammo(m, 0, () => m.both(() => { hung(m, -5.4, 0.8, 5, 2.4, 4, 0.52, { nose: S.tubeRed }); A.missile(m, -7, -1.6, 10.7, 4, 0.34, { band: H }); }));
    m.point('missile', 1.4, 5, 2.4).point('missile', 1.4, -5, 2.4).point('muzzle', 11, 0, 4.4).point('smoke', -6, 0, 5).point('fire', -4, 0, 5).point('lamp', 7, 0, 2).point('hatch', 5, 0, 7);
    m.hole(-3, 1.6, 4.4, 2); m.hole(-3, -6, 4.2, 2.2);
}

// ---------------------------------------------------------------- Osprey: tilting engines at the ends of a high wing
function osprey(m) {
    m.part('body');
    const top = 'white:4.8', mat = A.livery({ top, belly: 'steel:4', at: 4, fields: [[-10.4, -7.6, 0, 12, T]], text: [[-3.4, 6.4, 2, '204', 'ink:6']], ports: [[2, 8, 6.6, 3, 0.7, 0.5]] }), plate = skin(top);
    A.body(m, [[-20, 1, 6.8, 8.6], [-15, 2, 4.8, 9.4], [-9, 3.2, 2.4, 10], [8, 3.3, 2, 10], [8.6, 3.2, 2, 6.8], [13, 2.7, 2.3, 6.4], [16, 1.8, 2.8, 5.8], [17.8, 0.9, 3.5, 5]], mat, { k: 0.62, n: 12 });
    // Glazed nose: one sees the two pilots
    A.canopy(m, [[8, 3.1, 5.4, 9.8], [10.4, 2.9, 5.4, 9.5], [13.4, 2.3, 5.2, 8], [16, 1.3, 5, 6.2]], { hoops: [9.6, 12.6], k: 0.62 }); for (const y of [-1.1, 1.1]) A.pilot(m, 10.4, y, 6.4, { k: 0.86 });
    A.needle(m, [17.4, 0.8, 4.4], [21, 0.8, 4.4]); m.detail(() => m.ball(16.6, 0, 2.8, 0.9, S.gun, { n: 7, rows: 5 }));
    m.loft([[[-5, -3, 9.6], [-5, 3, 9.6], [4, 3, 9.6], [4, -3, 9.6]], [[-3.6, -2.4, 11.4], [-3.6, 2.4, 11.4], [3, 2.4, 11.4], [3, -2.4, 11.4]]], plate, { crease: 1 });
    m.both((s) => {
        A.wing(m, [-3.6, 3.2, 1.4, 11.2], [-2.6, 3.6, 17.6, 11.8], { t: 1.9, tt: 1.6, mat: plate, cuts: [[0.5, plate], [0.86, H], [1, plate]], surfaces: [[0.2, 0.92, wingOf(s, 'flap')]] });
        // Engine with its rotor: the part tilts about y
        m.part(wingOf(s, 'nacelle'), { parent: 'body', pivot: [0.4, 19.4, 11.8] });
        m.push().move(0.4, 19.4, 11.8);
        m.loft([[-6.4, 1.3, 1.2], [-3.6, 1.9, 1.8], [1.6, 1.9, 1.9], [4.4, 1.3, 1.3]].map(([z, a, b]) => circle(0, 0, 1, 10, 0.5).map(([u, v]) => [u * a, v * b, z])), plate, { crease: 40, mats: (r) => (r === 1 ? H : plate), start: S.dark });
        m.cyl(0, 0, -7.6, -6, 0.8, 1, S.burnt, { n: 8, open: true });
        small(m, () => { m.box(1.7, -0.7, -1.6, 2.2, 0.7, 1.4, S.louvreDark); m.box(-2.2, -0.6, 1.6, -1.6, 0.6, 3, S.black); });
        G.rotor(m, 0, 0, 6.4, 9.6, { name: wingOf(s, 'rotor'), blades: 3, chord: 1.7, droop: 0.2, turnsPerSecond: s * 6.5 });
        m.pop(); m.now = 0;
        A.wing(m, [-20.4, -16.4, 1, 8.4], [-20.2, -17, 7.4, 8.8], { t: 0.8, tt: 0.6, mat: plate, surfaces: [[0.1, 0.95, wingOf(s, 'elevator')]] });
        A.upright(m, 0, 7.6, 5.6, 0, () => A.wing(m, [-20.6, -16.4, 0, 0], [-21.6, -18, 8.4, 0], { t: 0.7, tt: 0.4, mat: plate, cuts: [[0.4, plate], [1, H]], surfaces: [[0.1, 0.95, wingOf(s, 'rudder')]] }));
        // Sponsons with the main wheels, doors, steps
        m.loft([[-8, 0.6], [-5.6, 1.5], [1, 1.5], [4.4, 0.5]].map(([x, w]) => [[x, 2.8, 1.8], [x, 3 + w, 2.1], [x, 3.1 + w, 3.8], [x, 2.9, 4.8]]), plate, { crease: 40 });
        small(m, () => { m.box(3.4, 3.24, 2.8, 6, 3.44, 7.8, S.steelLight, { bevel: 0.2 }); m.box(5.2, 3.4, 5.2, 5.6, 3.6, 5.6, S.black); }); A.lamp(m, 0.4, 21.6, 11.8, s > 0 ? 'green' : 'red', 0.45);
        G.marking(m, '+y', -13, 2.7, 7.6, 2, { shape: 'star' });
        m.point('trail', 0.4, 21, 11.8).point('exhaust', 0.4, 19.4, 3.8);
    });
    // Tail ramp a hand's breadth open, search radar, rescue hoist
    small(m, () => { m.push().move(-9.4, 0, 2.6).rotY(0.42); m.box(-6.4, -2.2, -0.2, 0, 2.2, 0.2, S.steelDark, { bevel: 0.1 }); m.pop(); m.box(4, 3.2, 8.6, 5, 4.6, 9.2, S.steelDark); m.rod([4.5, 4.3, 8.6], [4.5, 4.3, 6.6], 0.1, S.black, { n: 3 }); });
    A.blade(m, 7, 0, 10, 1.6, 1.2); A.lamp(m, -20.6, 0, 7.8, 'white', 0.4); A.lamp(m, 4, 0, 10.4, 'red', 0.4);
    A.gear(m, [[12, 0, 0.95, { twin: true }], [-4, 3.2, 1.1, { twin: true, door: 0 }]], 2.6, { mat: plate });
    ammo(m, 0, () => m.both(() => { m.detail(() => A.pylon(m, -2.4, 1.4, 4.6, 3.4, 4.6)); A.turned(m, [[-4.4, 0.4], [-3.4, 0.66], [2.6, 0.66], [3.6, 0.3], [3.8, 0]], S.steelLight, { n: 8, y: 5.4, z: 2.6, open: true, bands: [S.gun, S.steelLight, H, S.tubeRed] }); }));
    m.point('missile', 3.8, 5.4, 2.4).point('missile', 3.8, -5.4, 2.4).point('muzzle', 16.6, 0, 2.4).point('smoke', 0, 0, 11).point('fire', -4, 0, 10).point('lamp', 14, 0, 2.4).point('hatch', -12, 0, 3);
    m.hole(-5, 3, 6.4, 2.8); m.hole(0, -11, 11.6, 3); m.hole(-19, 7, 11, 2);
}
// ---------------------------------------------------------------- Kirov: riveted envelope on ribs, gondola with a bridge, bomb bay with open doors
// Is (u, v) inside a star with the outer radius R?
const inStar = (u, v, R) => { const r = Math.hypot(u, v), q = abs(M.mod(Math.atan2(u, v) + TAU / 10, TAU / 5) - TAU / 10), x = r * cos(q) - R, y = r * sin(q), bx = R * 0.382 * cos(TAU / 10) - R, by = R * 0.382 * sin(TAU / 10); return bx * y - by * x >= 0; };
const AXIS = 26.4, HIDE = A.patchy(M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const v = Z - AXIS, r = Math.hypot(Y, v), a = Math.atan2(v, abs(Y)), arc = a * r, i = Math.floor(X / 6.6), j = Math.floor(a / (TAU / 20)), u = M.mod(X, 6.6), e = M.mod(a, TAU / 20) * r;
    const team = (X > 39.6 && X < 60) || (X > -26.4 && X < -13.2), light = !team && ((X > 38.2 && X < 39.6) || (X > -27.8 && X < -26.4) || (X > -13.2 && X < -11.8));
    M.set(o, team ? T : light ? 'cream:6' : v < -11 ? 'stone:3.6' : 'stone:4.8', 1 + (M.H(i, j, seed) - 0.5) * 0.14);
    if (abs(X - 8) < 9 && inStar(X - 8, v - 1, 7.4)) M.set(o, inStar(X - 8, v - 1, 5.8) ? T : 'cream:6.4');
    if (u < o.px) { M.mul(o, 0.6); M.wear(o, 1); }
    else if (e < o.px && r > 4) { M.mul(o, 0.74); M.wear(o, 0.7); }
    else if (((u > o.px * 2 && u < o.px * 3) || u > 6.6 - o.px * 2) && M.mod(arc, 1.34) < o.px) { M.mul(o, 1.3); M.wear(o, 0.8); }
}, { edge: 0.3, kind: 'metal', place: true }));

function kirov(m) {
    m.part('body');
    const ring = [[-52, 1.4], [-47, 5.6], [-38, 10.8], [-26, 15], [-10, 17.6], [8, 18], [24, 17], [37, 13.8], [46, 9.2], [51.6, 4.4], [53.8, 1.6]], metal = skin('steel:3.8', 6, 4), house = M.steel('steel:4.6', { px: 5, py: 4, seam: 0.72 }), belly = M.steel('gun:4', { px: 5, py: 4 });
    A.body(m, ring.map(([x, r]) => [x, r, AXIS - r, AXIS + r]), HIDE, { k: 1, n: 16, crease: 40 });
    // Ribs that stand out of the skin, mooring cone in front, end cap
    for (const [x, r] of [[-38.2, 11], [-13, 17.7], [24, 17.3], [37, 14.1]]) m.detail(() => A.turned(m, [[x - 0.7, r - 0.4], [x - 0.6, r + 0.35], [x + 0.6, r + 0.35], [x + 0.7, r - 0.4]], metal, { n: 16, z: AXIS, ...RING }));
    A.turned(m, [[53, 2.4], [54.6, 2], [56, 0.9], [58, 0.5]], S.steelDark, { n: 8, z: AXIS, bottom: null }); m.detail(() => { m.push().move(58.4, 0, AXIS).rotX(RIGHT).torus(0, 0, 0, 0.8, 0.26, S.steelLight, { n: 8, k: 3 }).pop(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; m.rod([53.6, cos(a) * 1.8, AXIS + sin(a) * 1.8], [47, cos(a) * 9, AXIS + sin(a) * 9], 0.3, metal, { n: 4, ...RING }); } });
    A.lamp(m, -52.6, 0, AXIS, 'white', 1); A.lamp(m, 0, 0, AXIS + 18.8, 'red', 0.7); A.lamp(m, -20, 0, AXIS + 16.6, 'red', 0.6);
    // On its back: catwalk with ropes, gas valves under their hoods, hatch, nest with a pair of guns
    const WALK = [[-24, -10, 15.6, 17.8], [-10, 8, 17.8, 18.2], [8, 24, 18.2, 17.3], [24, 33, 17.3, 15.3]];
    m.detail(() => { for (const [a, b, z0, z1] of WALK) for (const y of [-1.3, 1.3]) m.poly([[a, y, AXIS + z0 + 0.3], [b, y, AXIS + z1 + 0.3], [b, y, AXIS + z1 + 2.2], [a, y, AXIS + z0 + 2.2]], [0, 1, 0], S.cage, [[0, 0], [b - a, 0], [b - a, 1.9], [0, 1.9]], [b - a, 1.9]); });
    small(m, () => {
        for (const [a, b, z0, z1] of WALK) m.beam([a, 0, AXIS + z0 + 0.1], [b, 0, AXIS + z1 + 0.1], 2.4, 0.5, S.steelDark);
        for (const [x, z] of [[-17, 16.6], [-2, 17.8], [16, 17.6]]) for (const y of [-4.4, 4.4]) { const top = AXIS + z - 0.7; m.cyl(x, y, top - 0.6, top + 0.9, 1, 1, S.steelDark, { n: 7, bottom: null }); m.lathe(x, y, [[1.5, top + 0.7], [1.2, top + 1.3], [0, top + 1.6]], S.steelLight, { n: 8, bottom: null, open: true }); }
        m.box(1.4, -1.1, AXIS + 18, 4.6, 1.1, AXIS + 19, S.steel, { bevel: 0.3 });
    });
    m.cyl(33, 0, AXIS + 13.6, AXIS + 16.4, 3, 2.8, house, { n: 10, bottom: null, top: S.dark }); m.detail(() => m.lathe(33, 0, [[2.7, AXIS + 16.4], [3.1, AXIS + 16.4], [3.1, AXIS + 16.9], [2.7, AXIS + 16.9]], S.steelDark, { n: 10, ...RING }));
    A.pilot(m, 32.4, 0, AXIS + 16.4, { k: 1.4, helmet: S.gun }); small(m, () => { for (const y of [-0.5, 0.5]) m.rod([33.6, y, AXIS + 18.4], [38.6, y, AXIS + 19.2], 0.26, S.gun, { n: 5, top: S.dark }); m.box(33.4, -0.9, AXIS + 17.9, 35, 0.9, AXIS + 18.8, S.gun); });
    // Four fins with rudders and braces
    for (let i = 0; i < 4; i++) {
        m.push().move(0, 0, AXIS).rotX(i * RIGHT);
        A.wing(m, [-50, -31, 5.4, 0], [-53, -42, 22.6, 0], { t: 2.2, tt: 1, mat: house, cuts: [[0.42, house], [0.5, S.steelDark], [1, H]], surfaces: [[0.14, 0.94, ['elevatorR', 'rudder', 'elevatorL', 'rudderLow'][i]]], hinge: 0.66 });
        small(m, () => { for (const s of [-1, 1]) m.rod([-40, 13, s * 0.6], [-37, 9, s * 7], 0.18, S.black, { n: 3 }); G.studs(m, [-37, 9, 1], [-44, 18, 0.8], 6, [0, 0, 1], 0.36); });
        m.pop();
    }
    // Keel that joins the gondola to the envelope, struts, cables
    m.loft([[[-24, -3, 7.4], [-24, 3, 7.4], [22, 3, 7.4], [22, -3, 7.4]], [[-28, -5.4, 12.6], [-28, 5.4, 12.6], [28, 5.4, 12.6], [28, -5.4, 12.6]]], belly, { crease: 1 });
    // Gondola: bridge with windows all around in front, riveted walls, portholes, long hold behind
    const wall = A.livery({ top: 'steel:4.6', belly: 'gun:4', at: 2.4, px: 4.4, pz: 2.8, fields: [[8.4, 11, 0, 9, T], [-22, -19.4, 0, 9, T]], ports: [[-6, 8, 5.6, 3.5, 0.75, 0.6]] });
    m.loft([[[-23, -2, 2.6], [-23, 2, 2.6], [-20, 3.4, 1.4], [13, 4, 0.8], [17, 2.4, 1.4], [17, -2.4, 1.4], [13, -4, 0.8], [-20, -3.4, 1.4]], [[-24, -2.6, 7.6], [-24, 2.6, 7.6], [-20.4, 4.4, 7.6], [14, 5, 7.6], [19.4, 3, 7.6], [19.4, -3, 7.6], [14, -5, 7.6], [-20.4, -4.4, 7.6]]], wall, { crease: 1 });
    m.loft([[[8, 4.55, 4], [14.2, 4.6, 4], [18.6, 2.8, 4], [18.6, -2.8, 4], [14.2, -4.6, 4], [8, -4.55, 4]], [[8, 5, 6.8], [14.6, 5.1, 6.8], [19.6, 3.2, 6.8], [19.6, -3.2, 6.8], [14.6, -5.1, 6.8], [8, -5, 6.8]]], S.bridgeGlass, { crease: 1 });
    m.detail(() => { m.loft([[[7.6, 5.2, 6.8], [14.8, 5.3, 6.8], [20, 3.4, 6.8], [20, -3.4, 6.8], [14.8, -5.3, 6.8], [7.6, -5.2, 6.8]], [[7.6, 5.4, 7.6], [14.9, 5.5, 7.6], [20.4, 3.5, 7.6], [20.4, -3.5, 7.6], [14.9, -5.5, 7.6], [7.6, -5.4, 7.6]]], house, { crease: 1 }); });
    m.both((s) => {
        // Engine on its outrigger: radiator, exhaust, great propeller that pushes
        m.beam([-15, 4, 5.4], [-15, 9.6, 6.2], 2.2, 1, house); m.detail(() => { m.beam([-18, 3.8, 7], [-16, 9.6, 6.8], 0.5, 0.5, S.pipeDark); m.beam([-11.4, 4.2, 3.6], [-14, 9.6, 5.4], 0.5, 0.5, S.pipeDark); });
        A.turned(m, [[-21.4, 1], [-20, 2.1], [-13, 2.4], [-10, 1.9], [-9.4, 1.4]], house, { n: 10, y: 10.4, z: 6.4, top: S.louvreDark, bands: [S.gun, H, house, S.steelDark] });
        small(m, () => { for (const z of [7.6, 6.4]) G.exhaust(m, [[-12.4 - (z - 6) * 2, 12.4, z], [-13.4 - (z - 6) * 2, 13.6, z], [-15.4 - (z - 6) * 2, 13.9, z]], 0.5, { shield: false }); m.box(-18, 10, 8.4, -13, 10.8, 9.2, S.steelDark, { bevel: 0.2 }); });
        A.propeller(m, wingOf(s, 'prop'), -22.4, 10.4, 6.4, 7.4, { blades: 4, front: -1, turnsPerSecond: 5 * s, chord: 0.2 });
        // Gun blister, door with a ladder, sand bags, cables
        m.detail(() => m.ball(3.6, 4.8, 3.2, 1.5, S.glassDark, { n: 8, rows: 5 })); small(m, () => { m.rod([3.8, 5.6, 3.2], [7, 7.4, 2.4], 0.26, S.gun, { n: 6, top: S.dark }); m.torus(3.6, 4.8, 3.2, 1.55, 0.2, S.steelDark, { n: 8, k: 3 }); });
        small(m, () => { m.box(-17.2, 3.9, 2.4, -14.6, 4.6, 6.8, S.steelDark, { bevel: 0.2 }); m.box(-15.4, 4.4, 4.4, -15, 4.8, 4.8, S.brass); for (const x of [-10, -8.4, -6.8, 0, 1.4]) m.ball(x, 4.3, 1.6, 0.85, S.sack, { n: 6, rows: 4 }); for (const x of [-20, -8, 4, 16]) m.rod([x, 4.4, 7.6], [x * 1.3, 13.4, 14.4], 0.14, S.black, { n: 3 }); m.rod([-12, 4.3, 1.5], [2.4, 4.6, 1.4], 0.16, S.pipe, { n: 4 }); });
        G.headlamp(m, 18.6, 1.6, 2.8, 0.85); A.lamp(m, 12, 5.4, 6.2, s > 0 ? 'green' : 'red', 0.5);
        // Doors of the bomb bay hang open
        m.part(wingOf(s, 'bay'), { parent: 'body', pivot: [-7, 2.6, 1.2] }); m.push().move(-7, 2.6, 1.3).rotX(-0.5).box(-6, -0.1, -2.6, 6, 0.2, 0, H, { back: S.steelDark, bevel: 0.1 }).pop(); m.now = 0;
        m.point('exhaust', -16, 13.9, 7).point('smoke', -20, 9, 9);
    });
    m.box(-13, -2.5, 1.02, -1, 2.5, 1.7, S.dark);
    // Bombs in the bay: the next one hangs lowest
    for (const [i, x] of [[0, -4], [1, -7.2], [2, -10.4]]) small(m, () => { m.push().move(x, 0, 1.6 - (i === 0 ? 0.5 : 0)); m.lathe(0, 0, [[0.2, -2.2], [0.9, -1.4], [1.1, -0.4], [0.8, 0.8], [0.4, 1.2]], S.gun, { n: 8, open: true, bands: [S.tubeRed, S.gun, S.yellow, S.gun] }); m.pop(); });
    A.spot(m, 14.6, 0, 0.2); m.detail(() => G.aerial(m, -21, 0, 1.6, -6)); G.marking(m, '-x', -23.5, 0, 5.2, 2.6, { shape: 'star' }); G.numberPlate(m, '+x', 18.1, 0, 3, '1928', { h: 1.5 });
    m.point('muzzle', -7.8, 0, 0).point('lamp', 19, 0, 2.6).point('fire', -4, 0, AXIS + 16).point('fire', 22, 0, AXIS + 14).point('hatch', -16, 5, 3).point('trail', -52, 0, AXIS);
    m.hole(-4, 13, 32, 8); m.hole(30, -11, 26, 7); m.hole(-34, -6, 32, 6); m.hole(10, 4.6, 5, 2.6);
}

// ---------------------------------------------------------------- helicopters
// Tail: boom, fin with its rotor on the right, stabiliser. at = [x of the root, x of the end, z of the end]
function tail(m, [x0, x1, z], mat, plate, { r = 6, w = 2.4, high = 8, span = 7, blades = 4, turnsPerSecond = 14 } = {}) {
    A.body(m, [[x1, 0.8, z - 1, z + 1], [x1 + (x0 - x1) * 0.5, w * 0.55, z - 1.8, z + 1.2], [x0, w, z - 3.6, z + 1.6]], mat, { k: 0.8, n: 10 });
    A.upright(m, 0, 0, z, 0, () => A.wing(m, [x1 - 1, x1 + 6, 0, 0], [x1 - 4.4, x1 - 0.4, high, 0], { t: 1.2, tt: 0.7, mat: plate, cuts: [[0.4, plate], [1, H]] }));
    m.both(() => A.wing(m, [x1 + 3, x1 + 7, 0.6, z], [x1 + 3, x1 + 6, span, z], { t: 0.7, tt: 0.4, mat: plate, cuts: [[0.6, plate], [1, H]] }));
    m.push().move(x1 - 1.4, 1, z + high * 0.72).rotX(-RIGHT); m.cyl(0, 0, -0.6, 0.6, 0.8, 0.6, S.steelDark, { n: 8 }); G.rotor(m, 0, 0, 1.4, r, { name: 'tailrotor', blades, chord: 0.95, droop: 0, turnsPerSecond }); m.pop();
    A.lamp(m, x1 - 4.2, 0, z + high, 'red', 0.45); small(m, () => m.rod([x1 + 0.4, 0, z - 1], [x1 - 1.6, 0, z - 3.6], 0.24, S.steelLight, { n: 5 }));
}
// Two turbines on the roof with mouths in front and pipes that blow aside, gear box and mast between them
function turbines(m, x0, x1, y, z, r, plate, mast, { cowl = H } = {}) {
    m.both(() => {
        A.turned(m, [[x0, r * 0.7], [x0 + 1.6, r], [x1 - 1.6, r], [x1, r * 0.86]], plate, { n: 9, y, z, bands: [plate, cowl, S.steelLight], top: S.fanBlades, bottom: S.dark });
        G.exhaust(m, [[x0 + 1.4, y + r * 0.4, z], [x0 + 0.2, y + r * 1.1, z + 0.2], [x0 - 1.8, y + r * 1.4, z + 0.3]], r * 0.62, { shield: false, mat: S.burnt });
        small(m, () => { for (const x of row(3, x0 + 2.4, x1 - 2.6)) m.box(x - 0.25, y + r * 0.86, z - r * 0.4, x + 0.25, y + r * 1.04, z + r * 0.4, S.black); });
        m.point('exhaust', x0 - 2, y + r * 1.4, z);
    });
    const [a, , c] = mast;
    m.loft([[[a - 5, -y * 0.8, z - r], [a - 5, y * 0.8, z - r], [a + 4, y * 0.8, z - r], [a + 4, -y * 0.8, z - r]], [[a - 2.4, -1.1, c - 2.2], [a - 2.4, 1.1, c - 2.2], [a + 1.8, 1.1, c - 2.2], [a + 1.8, -1.1, c - 2.2]]], plate, { crease: 1 });
}
function nighthawk(m) {
    m.part('body');
    const top = 'olive:3.7', mat = A.livery({ top, belly: 'olive:2.7', at: 4.4, px: 5, fields: [[-29, -24, 0, 20, T], [-11.4, -7, 0, 20, T]], text: [[-18.4, 10.2, 1.9, 'A47']] }), plate = skin(top);
    A.body(m, [[-13, 2.2, 6.2, 12.6], [-9, 4, 3, 13.6], [-2, 4.7, 2.2, 14.2], [8.4, 4.7, 2.2, 14], [9, 4.6, 2.2, 8.4], [13, 3.8, 2.6, 8], [16.4, 2.4, 3.2, 7], [18.6, 0.9, 4.2, 5.8]], mat, { k: 0.62, n: 12 });
    A.canopy(m, [[8.4, 4.5, 6.4, 13.8], [11, 4.2, 6.4, 13.2], [14.4, 3.2, 6.2, 10], [16.8, 1.9, 6, 7.6]], { hoops: [9.8, 13.2], k: 0.62, frame: plate }); for (const y of [-1.8, 1.8]) A.pilot(m, 11, y, 7.6, { helmet: S.gun });
    tail(m, [-11, -36, 11], mat, plate, { r: 6.4, high: 9.4, span: 8 });
    turbines(m, -7, 5.4, 2.7, 15.2, 1.7, plate, [-2, 0, 19.4]);
    G.rotor(m, -2, 0, 19.4, 27, { blades: 4, chord: 2.3, droop: 1.2 });
    m.both((s) => {
        // Sliding door on rails: open on the right, where soldiers sit and a gun looks out
        if (s > 0) {
            m.box(-4.4, 4.3, 3.4, 4, 4.82, 11.6, S.dark); m.detail(() => m.box(-11, 4.8, 3.6, -4.6, 5.16, 11.4, H, { bevel: 0.2 })); small(m, () => m.box(-9.4, 5.1, 7.6, -6.4, 5.24, 10.2, S.glassDark, { bevel: 0.1 }));
            for (const x of [-2.6, 0]) { m.push().move(x, 5.1, 4.4).rotZ(RIGHT); A.pilot(m, 0, 0, 0.6, { k: 1.15, helmet: S.can, panel: false }); m.pop(); } small(m, () => { for (const x of [-2.6, 0]) m.box(x - 0.6, 5.2, 2, x + 0.6, 6.4, 4.6, S.suit, { bevel: 0.2 }); });
            m.push().move(3, 4.9, 5.4).rotZ(0.8); small(m, () => { m.box(-1, -0.4, 0, 1, 0.4, 0.9, S.gun); m.rod([1, 0, 0.5], [4.4, 0, 0.4], 0.26, S.gun, { n: 6, top: S.dark }); m.box(-0.4, 0.4, -0.4, 0.8, 1.2, 0.8, S.can); m.rod([0, 0, 0], [0, 0, -2.4], 0.24, S.steelDark, { n: 5 }); }); m.pop();
        } else { m.box(-4.8, 4.4, 3.4, 4.2, 4.98, 11.8, H, { bevel: 0.3 }); small(m, () => { for (const x of [-3.8, 0.4]) m.box(x, 4.9, 7.4, x + 3.2, 5.12, 10.4, S.glassDark, { bevel: 0.15 }); m.box(3.2, 4.9, 6, 3.8, 5.3, 6.6, S.black); }); }
        small(m, () => { m.box(-11, 4.7, 11.8, 4.6, 5.1, 12.2, S.steelLight); m.box(-10, 4.5, 2.9, 4, 4.9, 3.3, S.steelLight); m.box(9.2, 4.2, 3.6, 11.6, 4.75, 8, plate, { bevel: 0.2 }); m.box(9, 2, 2.2, 11, 5.4, 2.5, S.steelDark); });
        G.headlamp(m, 16.4, 1.3, 3.8, 0.7); A.lamp(m, -2, 5, 12.6, s > 0 ? 'green' : 'red', 0.45);
        // Fixed wheels on their struts
        m.push().move(7, 5.8, 1.5).rotX(-RIGHT).lathe(0, 0, [[1.1, -0.55], [1.5, -0.3], [1.5, 0.3], [1.1, 0.55]], S.rubber, { n: 9, top: S.hub, bottom: S.hub }).pop(); m.beam([7, 5.4, 1.5], [3.4, 4.4, 4.4], 0.7, 0.8, plate); m.detail(() => m.rod([7, 5.2, 1.5], [7.4, 4.4, 6.4], 0.32, S.chrome, { n: 5 }));
    });
    m.push().move(-29, 0, 1.1).rotX(-RIGHT).lathe(0, 0, [[0.8, -0.4], [1.1, -0.2], [1.1, 0.2], [0.8, 0.4]], S.rubber, { n: 9, top: S.hub, bottom: S.hub }).pop(); m.beam([-29, 0, 1.2], [-26, 0, 8.8], 0.5, 0.6, S.steelLight);
    // Winch above the door, search ball below the nose, refuelling probe, aerials
    small(m, () => { m.rod([2.8, 4.4, 13.4], [2.8, 6.6, 13.4], 0.42, S.steelLight, { n: 6 }); m.rod([2.8, 6.4, 13.4], [2.8, 6.4, 11], 0.1, S.black, { n: 3 }); m.ball(15.4, 0, 2.7, 1.1, S.gun, { n: 8, rows: 5 }); m.rod([6, -4.2, 3.4], [22, -4.2, 3.8], 0.36, S.steelLight, { n: 6 }); m.rod([20.6, -4.2, 3.76], [22.6, -4.2, 3.82], 0.6, S.gun, { n: 6 }); });
    A.blade(m, -15, 0, 12.4, 1.8, 1.4); A.blade(m, 5, 0, 2.1, 1.6, -1.1); A.lamp(m, -18, 0, 12.8, 'red', 0.45);
    m.point('muzzle', 6, 8, 5.8).point('missile', 18, 0, 3).point('lamp', 17, 0, 3.6).point('smoke', -7, 0, 16).point('fire', -3, 0, 14.6).point('hatch', 0, 6, 3).point('dust', 0, 0, 0);
    m.hole(-6, -4, 9, 3.4); m.hole(3, 2.4, 14.6, 2.8); m.hole(-25, 1, 11, 2.2);
}
function hind(m) {
    m.part('body');
    const top = 'sand:3.8', mat = A.livery({ top, belly: 'steel:4', at: 4.4, px: 5, fields: [[-15, -10.6, 0, 20, T], [-30, -26, 0, 20, T]], text: [[-20, 9.8, 1.9, '24', 'white:6']] }), plate = skin(top);
    A.body(m, [[-14, 2, 6.4, 11.6], [-8, 3.8, 3, 12.6], [2, 4.2, 2.2, 13], [8, 3.4, 2.4, 11.4], [9, 2.6, 2.4, 9], [15, 2.4, 2.6, 7], [18, 1.6, 3, 6], [20, 0.6, 3.6, 5]], mat, { k: 0.7, n: 12 });
    // Two bubbles, one above and behind the other
    A.canopy(m, [[4.6, 1.2, 10, 11.6], [6.6, 2.1, 9, 14], [9.4, 2, 8.4, 13.4], [11.4, 1, 8, 10]], { hoops: [6.4, 9.6], crew: [8] });
    A.canopy(m, [[11, 1.2, 6.4, 8.8], [12.8, 1.8, 6, 10.6], [15.4, 1.6, 5.6, 9.6], [17.6, 0.7, 5.4, 6.8]], { hoops: [12.6, 15.4], crew: [14] });
    tail(m, [-12, -36, 10.4], mat, plate, { r: 5.6, high: 8.6, span: 7, blades: 3 }); turbines(m, -7, 5, 2.4, 14.2, 1.6, plate, [-2, 0, 18]);
    G.rotor(m, -2, 0, 18, 25, { blades: 5, chord: 2.2, droop: 1.6 });
    m.both((s) => {
        A.wing(m, [-6, 1, 3.8, 8.4], [-5.4, -0.6, 14, 6], { t: 1.2, tt: 0.8, mat: plate, cuts: [[0.55, plate], [0.94, H], [1, plate]] });
        for (const y of [8, 11.2]) { m.detail(() => A.pylon(m, -5, -0.6, y, 5.6 - (y - 8) * 0.4, 7.2 - (y - 8) * 0.6)); A.pod(m, -7.6, 1.8, y, 4.4 - (y - 8) * 0.5, 1.35, y === 8 ? S.steelDark : plate); }
        m.detail(() => m.box(-5.4, 13.8, 4.4, -0.4, 14.4, 6.4, plate)); for (const z of [4.6, 5.8]) A.missile(m, -6.4, 0.6, 14.9, z, 0.36, { nose: S.tubeRed });
        small(m, () => { m.box(-6, 3.8, 3.4, -1.4, 4.35, 8.2, H, { bevel: 0.2 }); for (const x of [-5.4, -3.4]) m.box(x, 4.25, 5.8, x + 1.4, 4.45, 7.4, S.glassDark, { bevel: 0.1 }); m.box(4.6, 3.1, 3.4, 6.8, 3.7, 7.6, plate, { bevel: 0.2 }); });
        A.lamp(m, -3, 14.6, 6.6, s > 0 ? 'green' : 'red', 0.45); m.point('missile', 2, 8, 4.4).point('missile', 2, 11.2, 2.9);
    });
    // Gun under the chin with four barrels
    m.part('turret', { parent: 'body', pivot: [15, 0, 2.6] }); m.detail(() => m.ball(15, 0, 2.4, 1.3, S.steelDark, { n: 8, rows: 5 })); small(m, () => { for (const [y, z] of [[-0.24, 0.24], [0.24, 0.24], [-0.24, -0.24], [0.24, -0.24]]) m.rod([15.8, y, 2 + z], [20.6, y, 1.8 + z], 0.17, S.gun, { n: 5, top: S.dark }); m.rod([18.4, 0, 1.9], [19, 0, 1.87], 0.6, S.steelDark, { n: 7 }); }); m.point('muzzle', 21, 0, 1.8); m.now = 0;
    A.needle(m, [18.4, 1, 5.2], [23.4, 1, 5.2]); A.lamp(m, -9, 0, 12.8, 'red', 0.45); A.blade(m, -12, 0, 11.8, 1.6, 1.3);
    A.gear(m, [[12.4, 0, 1.1, { twin: true, h: 3 }], [-3.6, 4, 1.4, { h: 3.6 }]], 3, { mat: plate });
    m.point('lamp', 19, 0, 3).point('smoke', -7, 0, 15).point('fire', -3, 0, 13.6).point('hatch', -3.6, 5, 3).point('dust', 0, 0, 0);
    m.hole(-6, -3.4, 8, 3); m.hole(3, 2.2, 13.8, 2.6); m.hole(-26, 1, 10, 2.2);
}

// Siege chopper: great gun below the belly. In the air it lies along the body, on the ground four legs brace against the recoil.
function siegeChopper(m, { landed = false } = {}) {
    m.part('body');
    const top = 'steel:4', lift = landed ? 5.4 : 3.4, mat = A.livery({ top, belly: 'steel:2.8', at: 3.4 + lift, px: 5, fields: [[-13, -9, 0, 30, T], [-32, -28, 0, 30, T]], text: [[-20, 9.2 + lift, 1.9, '66', 'white:6']] }), plate = skin(top);
    m.push().move(0, 0, lift);
    A.body(m, [[-14, 2, 5.4, 10.6], [-8, 4, 2.4, 11.6], [2, 4.6, 1.8, 12], [7.6, 4.2, 1.8, 11.4], [8.6, 4, 1.8, 7], [13, 3.2, 2.2, 6.4], [16.6, 1.6, 3, 5.4]], mat, { k: 0.55, n: 12 });
    A.canopy(m, [[7.6, 3.6, 5.4, 11.2], [10, 3.4, 5.4, 10.8], [13.4, 2.6, 5, 8], [15.8, 1.3, 4.8, 6]], { hoops: [9, 12.4], k: 0.55, frame: plate }); for (const y of [-1.5, 1.5]) A.pilot(m, 10, y, 6.2, { helmet: S.gun });
    tail(m, [-12, -35, 9.4], mat, plate, { r: 5.8, high: 8.6, span: 7.4, blades: 3, turnsPerSecond: landed ? 0 : 14 }); turbines(m, -7, 5, 2.7, 13.2, 1.8, plate, [-1, 0, 17.4]);
    G.rotor(m, -1, 0, 17.4, 25, { blades: 5, chord: 2.6, droop: landed ? 3.4 : 1.4, turnsPerSecond: landed ? 0 : 4.3 });
    m.both((s) => {
        // Shoulder with ammunition drums, armour in the colour of the player
        m.loft([[[-6, 4, 4], [-6, 6.4, 4.4], [4, 6.4, 4.4], [4, 4, 4]], [[-6, 3.6, 8.4], [-5.4, 5.6, 8], [3.4, 5.6, 8], [4, 3.6, 8.4]]], H, { crease: 1 });
        A.turned(m, [[-5.4, 1.4], [-5, 1.9], [2, 1.9], [2.4, 1.4]], S.steelDark, { n: 9, y: 7.4, z: 4.8, top: S.steel }); small(m, () => { for (const x of [-3.4, 0]) A.turned(m, [[x - 0.4, 1.85], [x - 0.4, 2.05], [x + 0.4, 2.05], [x + 0.4, 1.85]], S.steelLight, { n: 9, y: 7.4, z: 4.8, ...RING }); G.studs(m, [-4.6, 5.6, 7.9], [2.6, 5.6, 7.9], 5); m.box(4.6, 4.2, 3, 7, 4.75, 8.4, plate, { bevel: 0.2 }); m.box(5, 4.6, 5.8, 6.6, 4.9, 7.8, S.glassDark, { bevel: 0.1 }); });
        A.lamp(m, -2, 6.6, 7, s > 0 ? 'green' : 'red', 0.45); G.headlamp(m, 14.6, 1.1, 3, 0.7);
    });
    A.blade(m, -13, 0, 10.8, 1.8, 1.4); A.lamp(m, -10, 0, 11.8, 'red', 0.45);
    m.pop();
    // Gun: breech with springs in its cradle, long barrel with a muzzle brake
    m.part('turret', { parent: 'body', pivot: [-2, 0, lift + 1] });
    m.cyl(-2, 0, lift + 0.4, lift + 2.4, 3.2, 3.4, S.steelDark, { n: 12 });
    m.part('barrel', { parent: 'turret', pivot: [-2, 0, lift] });
    m.push().move(-2, 0, lift - 0.4).rotY(landed ? -0.12 : 0);
    m.box(-7, -1.9, -1.9, 4.4, 1.9, 1.5, plate, { bevel: 0.5 });
    m.push().rotY(RIGHT); m.lathe(0, 0, [[1.7, 4], [1.7, 8.6], [1.15, 9.4], [1, 23]], S.gun, { n: 10, top: S.dark, bands: [H, S.gun, S.gun] });
    small(m, () => { m.lathe(0, 0, [[1, 20.6], [1.7, 21], [1.7, 22], [1.2, 22.3], [1.7, 22.8], [1.7, 24], [0.9, 24], [0.8, 22]], S.brake, { n: 10, ...RING }); m.lathe(0, 0, [[1.05, 14.4], [1.45, 14.6], [1.45, 16.6], [1.05, 16.8]], S.steelDark, { n: 10, ...RING }); }); m.pop();
    small(m, () => { for (const y of [-1, 1]) m.rod([3, y, 1.7], [11, y, 1.6], 0.42, S.chrome, { n: 6 }); m.box(-8.2, -1.2, -1.2, -6.8, 1.2, 0.9, S.steelDark, { bevel: 0.3 }); G.handle(m, [-7.6, 1.2, 0.2], [-7.6, 2.4, 0.2], [0, 0, 0.6]); });
    m.point('muzzle', 24.4, 0, 0);
    m.pop(); m.now = 0;
    if (landed) for (const [x, y, d] of [[8, 4, 1], [-8, 4, -1]]) m.both(() => {
        m.beam([x, y, lift + 3], [x + d * 4, y + 6.4, 5], 1.3, 1.5, H); m.beam([x + d * 4, y + 6.4, 5.4], [x + d * 5.4, y + 8.6, 0.8], 0.9, 1.1, S.steelLight);
        m.cyl(x + d * 5.4, y + 8.6, 0, 0.8, 2, 1.5, S.steelDark, { n: 8 }); small(m, () => { m.ball(x + d * 4, y + 6.4, 5.1, 1.1, S.steelDark, { n: 7, rows: 4 }); G.piston(m, [x + d, y + 1.4, lift + 1.4], [x + d * 4.4, y + 7, 3.6], 0.5); });
    });
    else A.gear(m, [[10, 0, 1.1, { twin: true, h: lift + 2 }], [-9, 4.6, 1.5, { h: lift + 3 }]], lift + 2, { mat: plate });
    m.point('lamp', 16, 0, lift + 2.4).point('smoke', -7, 0, lift + 14).point('fire', -3, 0, lift + 12.4).point('hatch', 5.6, 5, lift + 2).point('dust', 0, 0, 0);
    m.hole(-6, -4, lift + 8, 3.2); m.hole(4, 2.4, lift + 13, 2.6); m.hole(-25, 1, lift + 9, 2.2);
}

// ---------------------------------------------------------------- Transport with four propellers: brings paratroopers and cargo
function cargoPlane(m, { jump = true } = {}) {
    m.part('body');
    const top = jump ? 'olive:4' : 'steel:4.8', mat = A.livery({ top, belly: jump ? 'steel:3.8' : 'steel:3.6', at: 6, px: 6.6, pz: 4.2, fields: [[-22, -17, 0, 30, T], [27, 29.6, 0, 30, T]], text: [[-28, 10.4, 2.8, jump ? '26' : 'C5', 'white:6']], ports: [[-6, 24, 11, 6, 0.85, 0.5]] }), plate = skin(top, 9, 6);
    A.body(m, [[-46, 1, 11.4, 13.6], [-36, 3.4, 8, 15], [-24, 5.8, 3, 15.6], [-10, 6.4, 2.2, 16], [22, 6.4, 2.2, 16], [30, 5.8, 2.4, 15.2], [35, 4.6, 3, 10.4], [39, 2.8, 4.2, 9], [42, 0.8, 5.8, 7.8]], mat, { k: 0.75, n: 14, crease: 40, mats: (r) => (r === 7 ? S.steelDark : mat) });
    // Cockpit: windows all around the brow
    m.loft([[[30, -5.4, 11.4], [34.4, -3.8, 10.6], [36.8, -1.6, 10], [36.8, 1.6, 10], [34.4, 3.8, 10.6], [30, 5.4, 11.4]], [[29.4, -4.2, 14.8], [32, -2.9, 14.2], [33, -1.2, 13.8], [33, 1.2, 13.8], [32, 2.9, 14.2], [29.4, 4.2, 14.8]]], S.bridgeGlass, { crease: 1, end: plate });
    m.both((s) => {
        A.wing(m, [-6.4, 8, 4, 16.6], [-3.6, 4, 49, 18.4], { t: 2.4, tt: 0.9, mat: plate, cuts: [[0.62, plate], [0.68, S.white], [0.94, H], [1, plate]], surfaces: [[0.06, 0.56, wingOf(s, 'flap')], [0.62, 0.96, wingOf(s, 'aileron')]] });
        A.tipLamp(m, s, 0, 49, 18.4, { l: 2 });
        // Engines, their exhausts and the tank between them
        for (const [y, z] of [[16, 15.4], [31, 16]]) {
            A.turned(m, [[-5, 0.6], [-1, 1.9], [8, 2.3], [11.6, 1.8]], plate, { n: 9, y, z, bands: [plate, plate, H], open: true, bottom: null, top: S.dark });
            m.detail(() => m.box(8, y - 1.1, z - 3.4, 11.8, y + 1.1, z - 1.6, S.steelDark, { bevel: 0.3, side: S.dark })); small(m, () => { G.exhaust(m, [[4, y + 1.6, z - 1], [1.6, y + 2.6, z - 1.2], [-0.4, y + 2.9, z - 1.2]], 0.55, { shield: false, mat: S.burnt }); });
            A.propeller(m, wingOf(s, y < 20 ? 'propA' : 'propB'), 12.4, y, z, 6.6, { blades: 4, turnsPerSecond: 14 * s });
            m.point('exhaust', 0, y + 2.6, z - 1);
        }
        m.detail(() => { A.tank(m, -8, 9, 23.6, 13.4, 1.6, plate); A.pylon(m, -2, 4, 23.6, 14.6, 16.4, plate); });
        A.wing(m, [-46, -37, 1.6, 13.4], [-45, -40.4, 17.6, 13.8], { t: 1.4, tt: 0.7, mat: plate, cuts: [[0.62, plate], [1, H]], surfaces: [[0.08, 0.95, wingOf(s, 'elevator')]] });
        // Sponsons of the wheels, door of the jumpers with its light and step, star
        m.loft([[-10, 0.4], [-6.6, 2], [6, 2.2], [10.6, 0.4]].map(([x, w]) => [[x, 5.8, 1.8], [x, 6 + w, 2.2], [x, 6.2 + w, 5], [x, 6, 6.6]]), plate, { crease: 40 });
        small(m, () => {
            m.box(-16, 5.6, 4.4, -12.6, jump ? 5.9 : 6.2, 10.4, jump ? S.dark : plate, { bevel: 0.1 }); m.box(-16.4, 5.9, 4, -12.2, 7, 4.4, S.steelDark); m.box(-14.8, 6.1, 10.8, -13.8, 6.6, 11.6, jump ? S.green : S.red);
            m.box(23, 5.9, 5, 26, 6.5, 10.4, plate, { bevel: 0.2 }); m.box(23.4, 6.4, 7.6, 24, 6.7, 8.2, S.black);
        });
        G.marking(m, '+y', 14, 6.46, 7, 4.4, { shape: 'star' }); G.marking(m, 'top', 0, 11, 17.9, 5, { shape: 'star' }); G.headlamp(m, 38, 1.4, 4.8, 0.8);
    });
    if (jump) { m.push().move(-14.2, 5.4, 5).rotZ(RIGHT); A.pilot(m, 0, 0, 1.6, { k: 1.5, helmet: S.can, panel: false }); m.pop(); }
    A.upright(m, 0, 0, 14, 0, () => { A.wing(m, [-45, -33, 0, 0], [-49, -41, 19, 0], { t: 1.7, tt: 0.8, mat: plate, cuts: [[0.45, plate], [0.52, S.white], [0.9, H], [1, plate]], surfaces: [[0.1, 0.94, 'rudder']] }); });
    m.loft([[[-34, -0.4, 14.8], [-34, 0.4, 14.8], [-20, 0.4, 15.6], [-20, -0.4, 15.6]], [[-40, -0.3, 18], [-40, 0.3, 18], [-36, 0.3, 17.4], [-36, -0.3, 17.4]]], plate, { crease: 1 });
    // Ramp in the tail: down when somebody jumps
    m.push().move(-24, 0, 3.4).rotY(jump ? 0.1 : -0.62); m.box(-12, -3.6, -0.3, 0, 3.6, 0.3, S.steelDark, { bevel: 0.15 }); small(m, () => { for (const x of row(6, -11, -1)) m.box(x - 0.2, -3.2, 0.3, x + 0.2, 3.2, 0.6, S.steelLight); }); m.pop();
    A.needle(m, [41.6, 0.4, 6.6], [45, 0.4, 6.6]); A.blade(m, 12, 0, 16, 2.4, 1.8); A.lamp(m, 4, 0, 16.4, 'red', 0.55); A.lamp(m, -48, 0, 33.2, 'red', 0.5); A.lamp(m, -46.4, 0, 12.4, 'white', 0.6);
    A.gear(m, [[30, 0, 1.5, { twin: true }], [0, 6.6, 1.9, { tandem: 2.4 }]], 3.4, { mat: plate });
    m.point('hatch', -14, 7, 5).point('muzzle', -36, 0, 4).point('lamp', 40, 0, 4.6).point('smoke', -8, 0, 17).point('fire', -4, 0, 17).point('fire', 4, 20, 17.6);
    m.hole(-8, -5, 11, 4.6); m.hole(2, 24, 17, 4.4); m.hole(-40, 0, 24, 4);
}

// ---------------------------------------------------------------- Spy plane: long black needle with sharp edges, two great engines in its wings
function spyPlane(m) {
    m.part('body');
    const top = 'ink:6', mat = A.livery({ top, belly: 'ink:5', at: 4.2, px: 7, seam: 0.7, fields: [[21, 23, 0, 9, T], [-22, -18, 0, 9, T]], text: [[10, 5.6, 1.7, '964', 'red:4.4']] }), plate = skin(top, 8, 6, 0.66), red = M.paint('red:4');
    A.body(m, [[-31, 0.6, 5.2, 6.2], [-22, 2.2, 4, 7.2], [-6, 3.6, 3.6, 7.6], [8, 3.8, 3.7, 7.6], [18, 3, 4, 7.4], [26, 1.8, 4.5, 6.5], [33, 0.2, 5.2, 5.6]], mat, { k: 0.95, n: 12 });
    m.both((s) => {
        // Sharp chine along the nose, delta wing around the engine, leaning fin
        m.loft([[[-8, 3, 5.6], [32, 0.2, 5.6], [-8, 3, 5]], [[-8, 5.6, 5.3], [26, 2.6, 5.3], [-8, 5.6, 5.2]]], plate, { crease: 1 });
        A.wing(m, [-27, 0, 3, 5.4], [-28, -21, 19.6, 5], { t: 1.2, tt: 0.4, mat: plate, cuts: [[0.3, plate], [0.62, plate], [0.94, H], [1, plate]], surfaces: [[0.02, 0.26, wingOf(s, 'flap')], [0.64, 0.95, wingOf(s, 'aileron')]] });
        A.turned(m, [[-25, 1.9], [-21, 2.5], [-6, 2.6], [2, 2.1]], mat, { n: 10, y: 9.6, z: 5.4, top: S.dark, bottom: S.dark, bands: [S.steelDark, plate, plate] });
        A.turned(m, [[1.6, 1.4], [6.4, 0]], S.steelDark, { n: 8, y: 9.6, z: 5.4, open: true, bottom: null }); A.nozzle(m, -27.6, 9.6, 5.4, 1.9, { l: 3 });
        A.upright(m, 0, 9.6, 7.4, -0.24, () => A.wing(m, [-26, -15, 0, 0], [-27, -22, 7.6, 0], { t: 0.9, tt: 0.4, mat: plate, cuts: [[0.4, plate], [1, H]], surfaces: [[0.2, 0.95, wingOf(s, 'rudder')]] }));
        A.tipLamp(m, s, -24, 19.6, 5);
        m.detail(() => { m.poly([[-14, 5, 5.96], [-4, 5, 5.8], [-4, 5.3, 5.8], [-14, 5.3, 5.96]], [0, 0, 1], red); m.poly([[-18, 14.4, 5.48], [-12, 13.05, 5.5], [-12, 13.35, 5.5], [-18, 14.7, 5.48]], [0, 0, 1], red); });
    });
    A.canopy(m, [[15.4, 0.6, 6.8, 7.8], [18, 1.4, 6.2, 9], [21, 1.3, 5.8, 8.6], [23.6, 0.7, 5.6, 7], [24.4, 0.2, 5.6, 6]], { hoops: [17.6, 21.4], crew: [19.6], helmet: M.paint('orange:4', { kind: 'none' }) });
    // Spikes with their rings, auxiliary doors, bleed slots, refuelling port, star trackers
    m.both(() => small(m, () => {
        for (const x of [-4, -12]) A.turned(m, [[x - 0.3, 2.62], [x + 0.3, 2.62]], S.steelDark, { n: 10, y: 9.6, z: 5.4, ...RING });
        A.turned(m, [[1.4, 2.12], [1.7, 2.3], [2.2, 2.2], [2.2, 1.9]], S.steelLight, { n: 10, y: 9.6, z: 5.4, ...RING });
        for (let i = 0; i < 5; i++) { m.push().move(-1.4, 9.6, 5.4).rotX(i * 0.5 - 0.6).box(-0.7, -0.3, 2.35, 0.7, 0.3, 2.7, S.black).pop(); m.push().move(-19, 9.6, 5.4).rotX(i * 0.5 - 0.6).box(-0.9, -0.3, 2.45, 0.6, 0.3, 2.8, S.burnt).pop(); }
        m.box(1.4, 1.4, 7.1, 4.4, 2.3, 7.55, S.glassDark, { bevel: 0.15 }); m.box(-1.6, 3.4, 5.5, 5, 3.9, 5.8, S.steelDark);
    }));
    small(m, () => { m.lathe(10.4, 0, [[0.8, 7.4], [0.8, 7.75], [0.4, 7.75]], S.steelLight, { n: 8, top: S.dark }); m.box(-20, -0.5, 6.9, -13, 0.5, 7.6, plate, { bevel: 0.2 }); });
    // Eyes of the plane: camera windows in the belly, radome, sensors on the back
    small(m, () => { for (const x of [4, 8, 12]) m.push().move(x, 0, 3.7).lathe(0, 0, [[1.3, 0.2], [1.3, -0.3], [0.9, -0.3], [0.8, 0]], S.steelLight, { n: 8, bottom: S.glassDark }).pop(); m.box(-10, -0.8, 7.4, -3, 0.8, 8.1, S.steelDark, { bevel: 0.3 }); });
    A.needle(m, [32.6, 0, 5.4], [37.6, 0, 5.4]); A.lamp(m, -31.4, 0, 5.7, 'white', 0.4); A.lamp(m, 0, 0, 8, 'red', 0.4);
    A.gear(m, [[16, 0, 1, { twin: true }], [-9, 6, 1.4, { twin: true }]], 4.4, { mat: plate });
    m.point('muzzle', 8, 0, 3).point('lamp', 17, 0, 3).point('smoke', -16, 0, 8).point('fire', -8, 0, 8).point('hatch', 19, 0, 8.6);
    m.hole(-10, -2, 7, 3.2); m.hole(-14, 10, 7.4, 3.4); m.hole(-24, -10, 11, 2.4);
}

// ---------------------------------------------------------------- Attack jet of the Soviets: mouth in the nose, wings swept far back
function mig(m) {
    m.part('body');
    const top = 'steel:4.8', mat = A.livery({ top, belly: 'steel:3.8', at: 4.6, px: 4.8, fields: [[14, 17, 0, 12, T], [-14, -10.6, 0, 12, T]], text: [[8, 6, 2, '17', 'red:4.4']] }), plate = skin(top, 6, 4);
    A.body(m, [[-20, 1.6, 4.2, 7.6], [-12, 2.4, 3.4, 8.2], [0, 2.7, 3, 8.6], [10, 2.3, 3.2, 8.2], [18.4, 1.8, 3.8, 7.2]], mat, { k: 0.95, n: 12, end: S.dark });
    m.oneSided(() => A.turned(m, [[18.2, 1.86], [19, 1.74], [17.6, 1.55]], S.steelLight, { n: 12, z: 5.5, ...RING })); A.turned(m, [[17.4, 1], [21.6, 0]], S.tubeRed, { n: 9, z: 5.5, open: true, bottom: null }); A.nozzle(m, -22.4, 0, 5.9, 1.8, { l: 3.2 });
    A.canopy(m, [[1.4, 0.6, 8.2, 9], [4, 1.5, 7.6, 11.2], [7.4, 1.4, 7.4, 10.9], [10.4, 0.8, 7, 8.8], [11.4, 0.2, 7, 7.6]], { hoops: [3.6, 7.8], crew: [6], helmet: S.gun });
    m.loft([[[-15, -0.6, 7.6], [-15, 0.6, 7.6], [2, 1, 8.2], [2, -1, 8.2]], [[-13, -0.2, 8.8], [-13, 0.2, 8.8], [1.8, 0.6, 9.8], [1.8, -0.6, 9.8]]], plate, { crease: 1 });
    m.both((s) => {
        A.wing(m, [-9, 3.4, 2.2, 5.6], [-17.4, -13.4, 18.4, 5], { t: 1.3, tt: 0.5, mat: plate, cuts: [[0.45, plate], [0.9, H], [1, plate]], surfaces: [[0.12, 0.5, wingOf(s, 'flap')], [0.56, 0.95, wingOf(s, 'aileron')]] });
        A.wing(m, [-21, -15.6, 1.6, 7], [-25, -22, 8.4, 7], { t: 0.8, tt: 0.4, mat: plate, cuts: [[0.6, plate], [1, H]], surfaces: [[0.2, 0.95, wingOf(s, 'elevator')]] });
        m.detail(() => { for (const y of [6.4, 11]) m.box(-9 - (y - 6.4) * 0.5, y - 0.12, 5.8, -1 - (y - 6.4) * 0.62, y + 0.12, 6.8, plate); }); A.tipLamp(m, s, -15.4, 18.4, 5); G.marking(m, 'top', -7, 8, 6.32, 3.6, { shape: 'star', color: 'gold:5' });
        A.tank(m, -9, 3, 11.4, 3.2, 0.95, S.steelLight); m.detail(() => A.pylon(m, -5, -1, 11.4, 3.8, 5.2, plate));
    });
    A.upright(m, 0, 0, 7.6, 0, () => A.wing(m, [-20.6, -11, 0, 0], [-26, -21, 10.4, 0], { t: 1, tt: 0.5, mat: plate, cuts: [[0.34, plate], [1, H]], surfaces: [[0.12, 0.92, 'rudder']] }));
    // Guns below the nose, air brakes, belly fin, intakes for cooling, chute housing, bolts along the spine
    small(m, () => {
        for (const y of [-1.3, 1.3]) { m.box(6, y - 0.6, 2.7, 13, y + 0.6, 3.6, S.steelDark, { bevel: 0.3 }); m.rod([13, y, 3.1], [18.6, y, 3.4], 0.3, S.gun, { n: 6, top: S.dark }); }
        m.both(() => { m.push().move(-13, 2.2, 5).rotZ(0.3).box(-3, 0, -1.4, 0, 0.24, 1.4, S.steelDark, { front: H }).pop(); m.box(-3.4, 2.1, 7.4, -1.4, 2.7, 8, S.louvreDark); for (let i = 0; i < 3; i++) m.box(3.4 + i, 1.9, 7.4, 3.9 + i, 2.5, 7.7, S.black); });
        m.loft([[[-19, -0.16, 4.4], [-13, -0.16, 3.8], [-13, 0.16, 3.8], [-19, 0.16, 4.4]], [[-20, -0.1, 2.6], [-16.4, -0.1, 2.5], [-16.4, 0.1, 2.5], [-20, 0.1, 2.6]]], plate, { crease: 1 });
        A.turned(m, [[-24, 0.3], [-23, 0.8], [-20, 0.8]], S.steelDark, { n: 7, z: 9 }); G.studs(m, [-12, 0, 8.9], [0, 0, 9.6], 7);
    });
    A.needle(m, [14, 1.8, 6.8], [23, 1.8, 6.8]); A.blade(m, -2, 0, 9.4, 1.4, 1.2); A.lamp(m, -24, 0, 17.8, 'red', 0.35); A.gear(m, [[12, 0, 1.1], [-4.4, 4.2, 1.4]], 3.8, { mat: plate });
    ammo(m, 0, () => m.both(() => hung(m, -7, 3.4, 6.6, 3.4, 5.4, 0.8, { nose: S.tubeRed, band: H })));
    m.point('missile', 4, 6.6, 3.4).point('missile', 4, -6.6, 3.4).point('muzzle', 18, 1.6, 3.6).point('lamp', 14, 0, 3).point('smoke', -12, 0, 8).point('fire', -6, 0, 8.6).point('hatch', 6, 0, 11);
    m.hole(-6, -2, 7, 2.8); m.hole(-9, 9, 5.6, 3); m.hole(-22, 0, 13, 2.2);
}

// ---------------------------------------------------------------- Floating disc: saucer in rings, glowing below, a dome with its crew on top
function disc(m) {
    m.part('body');
    const R = 18, plates = M.make((o, s, t, w, h, X, Y, Z, seed) => {
        const r = Math.hypot(X, Y), a = M.mod(Math.atan2(Y, X) / TAU, 1) * 12, i = Math.floor(a), arc = (M.mod(a, 1) * TAU * r) / 12;
        M.set(o, r > 8.6 && r < 14.4 && i % 3 === 1 ? T : r < 8.6 ? 'steel:3.6' : 'steel:4.8', 1 + (M.H(i, Math.floor(r / 6), seed) - 0.5) * 0.1);
        if (arc < o.px * 1.5 || abs(r - 8.6) < 0.3 || abs(r - 14.4) < 0.3) { M.mul(o, 0.62); M.wear(o, 1); }
        else if (M.mod(r - 9.6, 4) < o.px * 2 && M.mod(arc, 1.67) < o.px) M.mul(o, 1.3);
    }, { edge: 0.5, kind: 'metal', place: true });
    const glow = M.make((o, s, t, w, h, X, Y) => { const r = Math.hypot(X, Y), a = M.mod((Math.atan2(Y, X) / TAU) * 16 + r * 0.05, 1); if (r < 4 || (a < 0.36 && r < 12)) o.index = M.GLOW.plasma; else M.set(o, 'ink:5', a < 0.42 ? 1.3 : 1); }, { edge: 0, place: true });
    m.lathe(0, 0, [[6.4, 5], [13, 5.8], [16.4, 7.2]], S.steelDark, { n: 24, open: true, bottom: glow, bands: [glow, S.steelDark] });
    m.lathe(0, 0, [[17.4, 9.4], [14.6, 11.6], [8.6, 13.4], [6.6, 13.8]], plates, { n: 24, bottom: null, top: S.steelDark });
    // Rim that turns, with windows and lamps
    m.part('ring', { parent: 'body', pivot: [0, 0, 8.2] });
    const rim = M.make((o, s, t, w, h, X, Y, Z) => { const a = M.mod(Math.atan2(Y, X) / TAU, 1) * 24, u = M.mod(a, 1); if (Z > 7.6 && Z < 9 && u > 0.24 && u < 0.76) { if (Math.floor(a) % 3) M.set(o, 'glass:2.4'); else o.index = M.GLOW.plasma; } else M.set(o, u < 0.08 ? 'gun:3' : 'steel:5.4'); }, { edge: 0.3, kind: 'metal', place: true });
    m.lathe(0, 0, [[16.2, 7], [R, 7.6], [R, 9], [17.2, 9.6]], rim, { n: 24, ...RING }); m.now = 0;
    m.anim('ring', { kind: 'spin', part: 'ring', axis: [0, 0, 1], turnsPerSecond: 0.25 });
    // Dome one can look into, pilot at his desk, collar, hatches, aerials
    m.lathe(0, 0, [[7, 13.6], [7, 14.6], [6.2, 15]], H, { n: 16, bottom: null, top: S.cabin }); m.detail(() => m.lathe(0, 0, [[6, 14.8], [5.6, 17], [3.8, 19.2], [0, 20.4]], S.bubble, { n: 14, ...RING, smooth: true }));
    small(m, () => { for (let i = 0; i < 4; i++) { m.push().rotZ((i * TAU) / 4 + TAU / 8); m.pipe([[6.1, 0, 14.8], [5.8, 0, 17], [4, 0, 19.3], [0, 0, 20.6]], 0.24, S.steelDark, { n: 4 }); m.pop(); } });
    m.push().move(0.6, 0, 15.6); A.pilot(m, 0, 0, 0, { k: 1.5, helmet: M.paint('violet:5', { kind: 'none' }) }); m.pop();
    for (let i = 0; i < 3; i++) { m.push().rotZ((i * TAU) / 3 + 0.5); small(m, () => { m.box(9.4, -1.6, 12.6, 12.6, 1.6, 13.4, S.steelDark, { bevel: 0.4, top: S.louvreDark }); }); m.point('exhaust', 11, 0, 13.6); m.pop(); }
    for (let i = 0; i < 6; i++) { m.push().rotZ((i * TAU) / 6); A.lamp(m, 15.8, 0, 10.9, i % 2 ? 'red' : 'green', 0.5); small(m, () => G.studs(m, [9.4, 1.2, 13.1], [13.6, 1.8, 11.9], 3)); m.pop(); }
    // Second row of plates that stand off, conduits to the collar, sensors, two gun blisters, seams of glowing gas
    for (let i = 0; i < 12; i++) { m.push().rotZ((i * TAU) / 12); small(m, () => { m.pipe([[7, 0, 14], [8.4, 0, 14.1], [9.4, 0, 13.5]], 0.34, i % 2 ? S.copper : S.pipeDark, { n: 5 }); m.box(14.7, -0.22, 11, 17, 0.22, 11.5, S.steelDark); m.box(16.2, -0.5, 6.4, 17.4, 0.5, 7.4, S.steelDark, { bevel: 0.2 }); }); m.pop(); }
    for (let i = 0; i < 4; i++) { m.push().rotZ((i * TAU) / 4 + 0.2).move(12.6, 0, 11.9); m.detail(() => { m.lathe(0, 0, [[1.7, -0.6], [1.5, 0.8], [0.8, 1.5], [0, 1.6]], i % 2 ? S.glassDark : S.steelLight, { n: 9, bottom: null, open: true, smooth: true }); m.torus(0, 0, 0.1, 1.6, 0.22, S.steelDark, { n: 9, k: 3 }); if (i % 2) for (const y of [-0.35, 0.35]) m.rod([0.8, y, 0.5], [4.2, y, 0.3], 0.2, S.gun, { n: 5, top: S.dark }); }); m.pop(); }
    m.detail(() => { m.torus(0, 0, 14.4, 6.9, 0.36, S.steelLight, { n: 18, k: 4 }); m.torus(0, 0, 6.6, 14.4, 0.36, M.light('plasma'), { n: 24, k: 3 }); A.spot(m, 7.4, 3, 5.6, 0.9); });
    small(m, () => { for (const [a, h] of [[2.4, 5], [2.9, 3.6]]) m.rod([cos(a) * 8, sin(a) * 8, 13.4], [cos(a) * 9, sin(a) * 9, 13.4 + h], 0.2, S.steelLight, { n: 4 }); });
    // Weapon below: ring of coils around a lens; three legs folded against the hull
    m.lathe(0, 0, [[2.2, 1.8], [3.4, 2.6], [3.4, 3.8], [5, 5.2]], S.steelDark, { n: 12, bottom: M.light('plasma'), open: false, top: S.steelDark }); small(m, () => { for (const z of [2.8, 3.8]) m.torus(0, 0, z, 3.6, 0.4, S.copper, { n: 12, k: 4 }); });
    m.part('gear', { parent: 'body', pivot: [0, 0, 0] }); for (let i = 0; i < 3; i++) { m.push().rotZ((i * TAU) / 3); m.beam([9, 0, 6], [13.4, 0, 1], 0.9, 1.1, S.steelLight); m.cyl(13.8, 0, 0, 0.9, 1.9, 1.2, S.steelDark, { n: 8 }); m.detail(() => m.rod([6.4, 0, 5], [11.6, 0, 3], 0.4, S.chrome, { n: 5 })); m.pop(); } m.now = 0;
    m.anim('gear', { kind: 'slide', part: 'gear', way: [0, 0, 5], seconds: 4 });
    m.point('muzzle', 0, 0, 1.4).point('lamp', 17, 0, 8).point('smoke', -6, 0, 13).point('fire', -9, 0, 13).point('fire', 8, 6, 12).point('hatch', 0, 0, 20);
    m.hole(-11, 5, 12, 4); m.hole(9, -9, 12, 3.8);
}

export const models = {
    FALC: { kind: 'aircraft', states: ['damaged'], build: harrier },
    BEAG: { kind: 'aircraft', states: ['damaged'], build: blackEagle },
    HORNET: { kind: 'aircraft', states: ['damaged'], build: hornet },
    ASW: { kind: 'aircraft', states: ['damaged'], build: osprey },
    ZEP: { kind: 'aircraft', states: ['damaged'], build: kirov },
    SHAD: { kind: 'aircraft', states: ['damaged'], build: nighthawk },
    HIND: { kind: 'aircraft', states: ['damaged'], build: hind },
    SCHP: { kind: 'aircraft', states: ['damaged'], build: siegeChopper },
    SCHD: { kind: 'aircraft', states: ['damaged'], build: (m) => siegeChopper(m, { landed: true }) },
    PDPLANE: { kind: 'aircraft', states: ['damaged'], build: cargoPlane },
    CARGOPLANE: { kind: 'aircraft', states: ['damaged'], build: (m) => cargoPlane(m, { jump: false }) },
    SPYP: { kind: 'aircraft', states: ['damaged'], build: spyPlane },
    BPLN: { kind: 'aircraft', states: ['damaged'], build: mig },
    DISK: { kind: 'aircraft', states: ['damaged'], build: disc },
};
