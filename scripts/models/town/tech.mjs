// Structures worth taking, bunkers, industry, petrol station and diner.
import {
    FELT, IRON, K, M, OAK, PAVE, S, TAU, bench, bicycle, bin, board, boards, brick, bush, car, dish, flatRoof, gabled, hedge, ledge, lime, lit, metal, parasol, path, place, quoins, script, slopes, smallTree,
    storeys, stripes, structure, tin, tub, wall, wood,
} from './kit.mjs';
import { oct, pylon, vault } from '../lib/parts.mjs';
import { cutRect } from '../lib/Model.mjs';

const white = metal('white:5.4'), RED = metal('red:3.8'), yellow = metal('gold:4.4'), cross = (ground, ink = 'white:6.4') => M.make((o, s, t, w, h) => {
    const x = Math.abs(s - w / 2), y = Math.abs(t - h / 2), k = Math.min(w, h); M.set(o, (x < k * 0.13 && y < k * 0.36) || (y < k * 0.13 && x < k * 0.36) ? ink : ground);
}, { kind: 'metal' });
// Flag of the owner on a pole, for structures that can be taken.
export function ownersFlag(m, name, x, y, z, h, w = 17) {
    m.rod([x, y, z], [x, y, z + h], 0.7, S.pipe, { n: 6 });
    m.ball(x, y, z + h + 0.6, 1.1, S.yellow, { n: 6, rows: 4 });
    m.detail(() => m.cyl(x, y, z, z + 1, 1.8, 1.4, S.steelDark, { n: 6 }));
    m.part(name, { pivot: [x, y, z + h - 6], casts: false });
    m.push().move(x + 0.4, y, 0).rotZ(-TAU / 8).flag(0, 0, z + h - 0.4, w, w * 0.6, S.house, { depth: 1.8 }).pop();
}
// Circle with an H on a pad.
const helipad = (c = 'stone:2.8') => M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h / 2, d = Math.hypot(x, y), r = Math.min(w, h) / 2;
    M.set(o, Math.abs(d - r * 0.8) < 0.9 ? 'gold:5' : (Math.abs(Math.abs(x) - r * 0.26) < r * 0.08 && Math.abs(y) < r * 0.42) || (Math.abs(y) < r * 0.08 && Math.abs(x) < r * 0.3) ? 'white:6' : c);
}, { kind: 'masonry' });
// Ambulance, nose to +x.
function ambulance(m, x, y, z, yaw) {
    const c = metal('white:5.8');
    m.push().move(x, y, z).rotZ(yaw);
    m.box(-15, -6, 3, 8, 6, 17, c, { bevel: 1 });
    m.extrude('y', [[8, 3], [16, 3], [16.4, 7], [14.4, 9.4], [11, 14], [8, 14]], -5.6, 5.6, c, { sides: [c, c, c, S.glassDark, c, c] });
    m.both(() => {
        m.box(-15.1, 5.8, 7, 15.8, 6.3, 9.2, metal('red:4')); m.poly([[-8, 6.4, 9.8], [-2, 6.4, 9.8], [-2, 6.4, 15.8], [-8, 6.4, 15.8]], [0, 1, 0], cross('white:5.8', 'red:4'));
        m.detail(() => m.box(8.8, 5.4, 9.6, 12, 5.9, 12.8, S.glassDark));
    });
    for (const a of [-9.4, 10.4]) for (const s of [-1, 1]) m.oneSided(() => m.push().move(a, s * 4.8, 2.8).rotX(-s * TAU / 4).lathe(0, 0, [[2.8, 0], [2.8, 1.7]], S.rubber, { n: 8, bottom: null, top: S.hub }).pop());
    m.box(4.6, -4, 17, 7.4, 4, 18.6, lit('blue'));
    m.detail(() => {
        for (const s of [-1, 1]) { m.box(16, s * 3.8 - 1, 4.8, 16.9, s * 3.8 + 1, 6.4, S.lamp); m.box(-15.5, s * 4.4 - 0.7, 4.6, -14.8, s * 4.4 + 0.7, 6.6, metal('red:3.6')); }
        m.box(-15.4, -4.4, 5, -14.9, 4.4, 15.4, metal('white:4.8')); m.box(16, -5, 3, 17, 5, 4.4, S.steelDark);
    });
    m.pop();
}
// Shipping container, ribbed on all sides; doors at the +x end.
export function container(m, x, y, z, c = 'teal:3.6', { l = 26, w = 10, h = 10.5, yaw = 0 } = {}) {
    const skin = M.ribbed(c, { pitch: 2, depth: 0.34, sheet: 99, kind: 'metal' }), frame = metal(c);
    m.push().move(x, y, z).rotZ(yaw).box(0.3, 0.3, 0.3, l - 0.3, w - 0.3, h - 0.3, skin);
    for (const [a, b] of [[0, 0], [l - 1, 0], [0, w - 1], [l - 1, w - 1]]) m.box(a, b, 0, a + 1, b + 1, h, frame);
    m.detail(() => {
        for (const q of [0, h - 0.8]) { m.box(1, 0, q, l - 1, 0.5, q + 0.8, frame); m.box(1, w - 0.5, q, l - 1, w, q + 0.8, frame); m.box(l - 0.5, 1, q, l, w - 1, q + 0.8, frame); }
        for (const q of [2, 4, 5.4, 7.6]) m.box(l - 0.3, q, 0.8, l + 0.3, q + 0.5, h - 0.8, S.pipe);
    });
    return m.pop();
}
// Propeller aircraft standing on its wheels, nose to +x.
function smallPlane(m, x, y, z, yaw) {
    const w = metal('white:5.8'), r = metal('red:4');
    m.push().move(x, y, z).rotZ(yaw);
    m.push().move(0, 0, 6).rotY(TAU / 4).lathe(0, 0, [[0.6, -21], [2.2, -15], [3.6, -6], [3.8, 6], [3.2, 14], [1.8, 18]], w, { smooth: true, n: 10, bands: [r, w, w, w, r], top: S.steelDark }).pop();
    m.loft([[[-3, -27, 8.6], [4, -27, 8.6], [5, 0, 8.4], [-4, 0, 8.4]], [[-3, -27, 9.4], [4, -27, 9.4], [5, 0, 9.8], [-4, 0, 9.8]]], w, { crease: 1 });
    m.loft([[[-3, 27, 8.6], [4, 27, 8.6], [5, 0, 8.4], [-4, 0, 8.4]], [[-3, 27, 9.4], [4, 27, 9.4], [5, 0, 9.8], [-4, 0, 9.8]]], w, { crease: 1 });
    m.both(() => {
        m.box(-3.2, 21, 8.5, 4.2, 27.2, 9.5, r); m.detail(() => { m.rod([0, 14, 8.6], [0, 3, 4], 0.4, S.pipe, { n: 4 }); m.box(-3.6, 8, 8.3, -2.8, 20, 9, S.steelDark); });
        m.rod([2, 2, 4], [2, 5.4, 1.8], 0.5, S.pipeDark, { n: 4 }); m.push().move(2, 5, 1.8).rotX(-TAU / 4).cyl(0, 0, 0, 1.2, 1.8, 1.8, S.rubber, { n: 8, top: S.hub }).pop();
    });
    m.box(-20, -8, 6.6, -15, 8, 7.4, w); m.extrude('y', [[-20.6, 6.8], [-14, 6.8], [-17, 15], [-20.6, 15]], -0.5, 0.5, r);
    m.extrude('y', [[-1.6, 9], [8.6, 8.8], [6, 12.2], [-0.4, 12.2]], -2.8, 2.8, S.glassDark, { sides: [w, S.glass, w, S.glassDark], bevel: 0.4 });
    m.part('propeller', { pivot: [18.6, 0, 6] }); m.box(18.4, -6.6, 5.4, 19, 6.6, 6.6, S.steelDark); m.push().move(18, 0, 6).rotY(TAU / 4).cyl(0, 0, 0, 2.2, 1.4, 0.4, r, { n: 8 }).pop();
    m.pop();
}

// Fuel pump with its hose, red on a lit board
const PUMP = M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h / 2, within = (a, b, c, d) => x > a && x < b && y > c && y < d;
    if ((within(-5, 1, -5, 5) && !within(-3.8, -0.2, 1.4, 3.8)) || within(-6, 2, -6, -4.6) || within(1, 4.4, -2.6, -1.4) || within(3.4, 4.6, -2.6, 3) || within(2.4, 4, 2.4, 4.4)) M.set(o, 'red:3.6');
    else o.index = M.LAMP.warm;
}, { edge: 0, kind: 'metal' });
export const tech = {
    // Oil derrick with a walking beam pump
    CAOILD: structure(2, 2, (m) => {
        const paint = metal('red:3.4'), lattice4 = M.truss('red:3.4', { kind: 'metal' }), dark = S.steelDark;
        m.group('base');
        m.box(3, 3, 0, 77, 77, 2, M.apron('stone:3.4', { slab: 18, density: 1 }), { bevel: 0.6 });
        m.group('derrick', 0.1);
        m.box(12, 12, 2, 40, 40, 5, S.concreteDark, { bevel: 0.8 });
        pylon(m, 26, 26, 5, 70, 24, 7, paint, { card: lattice4, r: 0.75, frames: 5 });
        // Drill floor with a railing, crown with pulleys
        m.box(14, 14, 17, 38, 38, 18.4, S.grille); K.rail(m, [[14.6, 14.6], [37.4, 14.6], [37.4, 37.4], [14.6, 37.4], [14.6, 14.6]], 18.4, 4.4, S.yellow);
        m.box(19, 19, 69, 33, 33, 71, dark, { bevel: 0.4 }); K.rail(m, [[19.6, 19.6], [32.4, 19.6], [32.4, 32.4], [19.6, 32.4], [19.6, 19.6]], 71, 4, S.yellow, { gap: 7 });
        for (const y of [23, 28]) m.push().move(26, y, 75).rotX(TAU / 4).lathe(0, 0, [[3.4, -0.8], [2.6, 0], [3.4, 0.8]], S.steel, { n: 10 }).pop(); m.box(22.4, 22, 71, 23.4, 30, 76, dark); m.box(28.6, 22, 71, 29.6, 30, 76, dark);
        m.ball(26, 26, 79, 1.3, S.red, { n: 6, rows: 4 }); m.rod([26, 26, 75], [26, 26, 78.4], 0.4, dark, { n: 4 });
        m.rod([26, 26, 5], [26, 26, 68], 1, S.pipe, { n: 6 }); m.lathe(26, 26, [[3, 18.4], [3, 21], [1.6, 22], [1.6, 25], [2.4, 25.6], [2.4, 27.4]], S.steel, { n: 8 });
        m.detail(() => { m.box(24.4, 24.4, 40, 27.6, 27.6, 46, S.hazard); for (const s of [-0.8, 0.8]) m.rod([26 + s, 26, 46], [26 + s, 26, 72], 0.25, S.black, { n: 3 }); });
        K.ladder(m, '+x', 37.6, 24.5, 5, 17, { cage: false }); K.stairs(m, 40, 28, 2, 5, 7, '+x', S.steelDark);
        m.group('tanks', 0.3);
        for (const [x, y, r, h, l] of [[61, 17, 10, 21, '+x'], [62, 38, 8, 16, '+x']]) K.tank(m, x, y, 2, r, h, white, S.house, { n: 16, ladder: l });
        m.detail(() => { m.box(56, 14, 25.6, 65, 40, 26.2, S.grille); K.rail(m, [[56.4, 14.4], [56.4, 40]], 26.2, 3.6, S.yellow); });
        K.run(m, [[33, 26, 7], [44, 26, 7], [44, 17, 7], [52, 17, 7]], 1.3, S.pipe); K.run(m, [[44, 26, 7], [44, 38, 7], [55, 38, 7]], 1.3, S.pipe); K.valve(m, 44, 26, 7, 1.7); K.valve(m, 48, 38, 7, 1.4);
        m.lathe(61, 17, [[12.6, 2], [12.6, 4.4], [11.8, 4.4], [11.8, 2.2]], S.concreteLight, { n: 16, open: true, bottom: null });
        m.group('pump', 0.45);
        m.box(8, 53, 2, 68, 67, 4.4, S.concreteDark, { bevel: 0.6 }); m.box(26, 55.4, 4.4, 66, 64.6, 6, dark);
        for (const y of [56.4, 63.6]) {
            m.beam([30, y, 6], [37, 60 + (y - 60) * 0.3, 27], 1.5, 1.5, yellow); m.beam([46, y, 6], [37, 60 + (y - 60) * 0.3, 27], 1.5, 1.5, yellow);
            m.detail(() => m.beam([33.4, y * 0.86 + 8.4, 16], [41.4, y * 0.86 + 8.4, 16], 0.9, 0.9, yellow));
        }
        m.box(34, 58, 25.6, 40, 62, 28, dark);
        m.box(52, 55.6, 6, 66, 64.4, 13, metal('teal:3.4'), { bevel: 1, side: S.louvreDark }); K.exhaust(m, [[63, 58, 13], [63, 58, 18], [65, 58, 20]], 0.9);
        m.lathe(14, 60, [[3, 4.4], [3, 6], [1.8, 6.4], [1.8, 10], [2.6, 10.4], [2.6, 12]], S.steel, { n: 8 }); K.run(m, [[14, 60, 7], [14, 48, 7], [26, 41, 7]], 1.2, S.pipe); K.valve(m, 14, 50, 7, 1.5);
        // Beam, crank and polished rod: beam and rod swing in time, the crank turns twice as calm
        m.part('beam', { pivot: [37, 60, 28.4], casts: false });
        m.box(15, 58.2, 27, 57, 61.8, 30.4, yellow, { bevel: 0.5 }); m.extrude('y', [[16, 21], [18, 24], [18.4, 33], [15, 35], [12, 33], [11, 28], [12, 23]], 57.6, 62.4, RED, { bevel: 0.5 });
        m.box(53, 57.6, 26, 59, 62.4, 31.4, dark, { bevel: 0.6 }); m.rod([37, 57, 28.4], [37, 63, 28.4], 1.6, S.steel, { n: 8 });
        m.part('rod', { pivot: [14, 60, 12], casts: false }); m.rod([13.6, 60, 9], [13.6, 60, 24], 0.6, S.chrome, { n: 5 }); m.box(11.6, 58.6, 20, 15.6, 61.4, 21.4, dark);
        m.part('crank', { pivot: [55, 60, 15], casts: false });
        for (const s of [-1, 1]) {
            const y = 60 + s * 5.4; m.push().move(55, y, 15); m.extrude('y', [[-3, -8], [3, -8], [4.6, -4], [1.4, 2.6], [-1.4, 2.6], [-4.6, -4]], -0.9, 0.9, RED, { bevel: 0.3 }); m.pop();
            m.beam([55, y + s * 1.2, 17], [56, 60 + s * 2.6, 27], 1, 1, S.steel);
        }
        m.rod([55, 54.4, 15], [55, 65.6, 15], 1.2, dark, { n: 6 });
        m.part('pump'); m.anim('CAOILD_A', { kind: 'swing', part: 'beam', axis: [0, 1, 0], angle: 0.24, seconds: 3.2 }); m.anim('CAOILD_A1', { kind: 'slide', part: 'rod', way: [0, 0, 7], seconds: 3.2 });
        m.anim('CAOILD_A2', { kind: 'spin', part: 'crank', axis: [0, 1, 0], turnsPerSecond: 0.3125 });
        m.group('yard', 0.6);
        K.drums(m, 70, 52, 2, [[0, 0, metal('gold:4')], [0, 4.4, RED], [3.8, 2, metal('teal:4')], [3.6, 6.6, RED]]); m.push().move(72, 68, 3.9).rotZ(0.6).rotX(TAU / 4).lathe(0, 0, [[1.8, -2.6], [1.8, 2.6]], RED, { n: 10 }).pop();
        K.crate(m, 6, 42, 2, 7, 6, 5); K.sign(m, '+y', 66, 74, 2, 9, 5, S.hazard, { post: 5 }); K.lamp(m, 6, 74, 2, 17, S.pipeDark, { side: '+x' }); K.fusebox(m, '+x', 66, 57.6, 7, 4, 5); K.links(m, 44, 71, 2, 5, 3);
        for (const y of [6, 26, 46]) K.bollard(m, 74.6, y, 2, 4);
        m.group('flag', 0.75); ownersFlag(m, 'CAOILD_F', 8, 8, 2, 34, 15);
        m.point('oil', 26, 26, 72);
        m.hole(62, 24, 20, 9).hole(31, 31, 40, 7).hole(60, 60, 10, 6);
    }, { ruin: 'steel' }),
    // Hospital with a helipad and two ambulances
    CAHOSP: hospital(),
    // Radio station: offices, a large dish that turns on the roof, a red and white mast, small dishes on the lawn
    CATECH01: structure(3, 3, (m) => {
        const w = lime('cream:5.6'), rect = [10, 10, 76, 62], blue = metal('teal:4'), white = metal('white:6'), lattice = [metal('red:4'), white];
        m.group('base'); m.box(1, 1, 0, 119, 119, 0.8, M.grass('field:4.4')); path(m, 6, 6, 80, 78, PAVE, 1.4); path(m, 34, 78, 48, 118, PAVE, 1.2); m.box(82, 66, 0, 117, 117, 1.3, M.apron('asphalt:4', { slab: 14, density: 1 }));
        m.group('house', 0.08);
        const top = storeys(m, rect, 1.4, [15, 14], w, { '+y': ['W w D w W', 'W W W W'], '-y': ['w d w w w', 'W W W W'], '+x': ['w d w w', 'W W W'], '-x': ['w w w w', 'W W W'] }, { frame: white, band: blue, foot: S.concreteDark, canopy: blue, door: metal('teal:3') });
        flatRoof(m, rect, top, { cap: S.concreteLight, h: 3.4 });
        wall(m, '+y', rect, 43, top - 1.6, () => { for (const x of [-15, 13]) m.box(x, 0, 0, x + 2, 1.6, 9, S.steelDark); board(m, -17, 17, 3, 9.4, script('white:6.4', 'teal:3', { size: 2.6 }), 1.6); });
        K.aircon(m, 13, 13, top, 10, 7, 5, { turn: 'cooler' }); K.vent(m, 28, 16, top, 1.8, 4); K.duct(m, [[14, 26, top + 1], [14, 50, top + 1], [22, 50, top + 1]], 3.4, 3); K.hatch(m, 64, 14, top);
        K.downpipe(m, '+x', 76, 14, 1.4, top - 3);
        m.group('dish', 0.4); m.prism(oct(48, 38, 10.4), top, top + 6, S.concrete, { taper: 0.9 }); m.lathe(48, 38, [[7.4, top + 6], [7, top + 9], [5, top + 11]], S.steelDark, { n: 12 });
        K.ladder(m, '+y', 47, 48, top, top + 7, { cage: false });
        m.part('CATECH01_A', { pivot: [48, 38, top + 11] }); K.dish(m, 48, 38, top + 11, 16, TAU / 8, 0.72, S.steelLight, S.white);
        m.anim('CATECH01_A', { kind: 'spin', part: 'CATECH01_A', axis: [0, 0, 1], turnsPerSecond: 0.05 });
        m.group('mast', 0.5); m.box(90, 16, 0, 110, 36, 2, S.concrete, { bevel: 0.6 });
        const side = (z) => 13 - (z - 2) * 0.095, step = 17; for (let i = 0; i < 6; i++) { const z = 2 + i * step; m.mast(100, 26, z, z + step, side(z), side(z + step), lattice[i & 1], { r: 0.75, bays: 1 }); }
        m.box(94, 20, 70, 106, 32, 71, S.steelDark); K.rail(m, [[94, 20], [106, 20], [106, 32], [94, 32], [94, 20]], 71, 3.4, S.yellow, { gap: 6 }); K.antenna(m, 100, 26, 104, 16, { bars: 2 });
        for (const [a, z, r] of [[0.7, 48, 4], [2.6, 56, 3.4], [-0.8, 62, 3.4], [1.6, 82, 2.8]]) {
            const q = side(z) / 2 + 2.4; m.push().move(100 + Math.cos(a) * q, 26 + Math.sin(a) * q, z).rotZ(a).rotY(TAU / 4); m.lathe(0, 0, [[r * 0.6, -1.4], [r, 0], [r, 1.6]], white, { n: 10, top: S.steelLight }); m.pop();
        }
        m.detail(() => { for (const [x, y] of [[84, 8], [116, 12], [112, 50]]) { m.cable([x, y, 1], [100, 26, 90], 0.6, 0.22, S.black, { steps: 3, n: 3 }); m.box(x - 1.4, y - 1.4, 0, x + 1.4, y + 1.4, 1.8, S.concreteDark); } });
        m.group('yard', 0.65); m.box(86, 42, 0.8, 108, 58, 11, brick('brick:4'), { top: S.roofDark }); m.box(85, 41, 11, 109, 59, 12.4, S.concreteLight, { bevel: 0.4 }); K.shutter(m, '+y', 88, 58, 1, 10, 8.6, blue);
        K.fusebox(m, '+y', 101, 58, 3); m.box(107.8, 45, 3, 108.4, 55, 8, S.louvre); K.exhaust(m, [[104, 46, 12], [104, 46, 17], [105, 46, 18]], 0.8, S.gun);
        for (const [x, y, r] of [[18, 98, 8], [62, 100, 6.4]]) { m.lathe(x, y, [[r * 0.6, 0.6], [r * 0.5, 2.4]], S.concrete, { n: 8 }); K.dish(m, x, y, 2.4, r, TAU * 0.15, 0.66, S.steelLight, S.white); }
        car(m, 92, 98, -TAU / 4, 'cloth:4', 'van', 1.3); car(m, 107, 97, TAU / 4, 'red:4', 'sedan', 1.3); hedge(m, 4, 113, 32, 117, 5); hedge(m, 50, 113, 78, 117, 5); smallTree(m, 8, 84, 22, 7); smallTree(m, 74, 108, 20, 6.4);
        bench(m, 29, 88, 0.8, TAU / 4); K.lamp(m, 52, 82, 0.8, 17, S.pipeDark, { side: '-x' }); ownersFlag(m, 'CATECH01_F', 30, 84, 0.8, 38, 16);
        m.hole(76, 44, 22, 12).hole(24, 62, 24, 11).hole(100, 58, 8, 7);
    }, { men: 10, ruin: 'stone' }),
    // Small airport: terminal, tower, plane, helipad
    CAAIRP: structure(3, 3, (m) => {
        const w = lime('cream:5.6'), rect = [8, 8, 64, 50];
        m.group('base');
        m.box(2, 2, 0, 118, 118, 1.6, M.apron('asphalt:4.4', { slab: 20, density: 1, mark: (s, t) => (Math.abs(t - 62) < 0.9 && s % 12 < 7 && s < 62) || (Math.abs(s - 64) < 0.8 && t > 60) ? 'gold:5' : (s > 5 && s < 16 && t > 112) ? 'white:5' : null }), { bevel: 0.6 });
        m.group('terminal', 0.1);
        storeys(m, rect, 1.6, [17], w, { '+y': ['s s D s s'], '-y': ['w w d w w'], '-x': ['W W W'], '+x': ['w w w'] }, { foot: S.concreteDark, shop: M.glass('glass:3.4', { px: 5, py: 14, frame: 'white:5', lit: 0.3 }), w: 6, h: 7, sill: 5, frame: metal('white:5.6'), door: S.glassDark });
        ledge(m, 8, 8, 64, 50, 17, 1.8, 1.4, S.house);
        const sheet = tin('steel:5.2', 5);
        m.extrude('x', [[6, 18.6], [52, 18.6], [52, 20], [46, 25.6], [38, 29.4], [29, 30.8], [20, 29.4], [12, 25.6], [6, 20]], 6, 66, sheet, { sides: [OAK, S.house, sheet, sheet, sheet, sheet, sheet, sheet, S.house], end: S.house });
        for (const s of ['-x', '+x']) wall(m, s, [6, 6, 66, 52], 29, 19.6, () => m.extrude('y', [[-18, 0.6], [18, 0.6], [12, 5.6], [5, 8.4], [-5, 8.4], [-12, 5.6]], 0, 0.4, M.glass('glass:3', { px: 5, py: 5, frame: 'white:5', lit: 0.4 })));
        for (const x of [20, 36, 52]) K.ventilator(m, x === 36 ? 'fan' : undefined, x, 29, 30.4, 2.4); m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 0.8 });
        wall(m, '+y', rect, 36, 13, () => { m.box(-14, 0, 0, 14, 8, 1.4, S.steelLight, { bevel: 0.3 }); for (const x of [-13, 12]) m.box(x, 6.4, -11.4, x + 1, 7.4, 0, S.pipe); }); K.aircon(m, 12, 54, 1.6, 9, 6, 6);
        K.downpipe(m, '-x', 8, 12, 2, 17); K.downpipe(m, '-x', 8, 46, 2, 17);
        m.group('tower', 0.3);
        const shaft = M.concrete('cream:5', { px: 10, py: 12, ties: false, kind: 'masonry' });
        m.prism(oct(88, 28, 11), 1.6, 57, shaft, { taper: 0.84 }); m.detail(() => { for (const z of [16, 30, 44]) m.push().move(88, 28, z).rotZ(TAU / 8).box(8, -1.6, 0, 11 - z * 0.03, 1.6, 6, M.light('window')).pop(); });
        m.prism(oct(88, 28, 12.6), 55, 58, S.concreteDark); m.lathe(88, 28, [[15.4, 58], [15.4, 59.4], [12, 59.4]], S.concreteLight, { n: 8, from: TAU / 16, to: TAU * 17 / 16 });
        K.rail(m, oct(88, 28, 15).concat([oct(88, 28, 15)[0]]), 59.4, 4, S.yellow, { gap: 7 });
        m.prism(oct(88, 28, 11.6), 59.4, 70, M.glass('glass:3.6', { px: 9.4, py: 10.6, frame: 'white:5.6', lit: 0.4 }), { taper: 1.16 }); m.prism(oct(88, 28, 15.4), 70, 73, S.house, { bevel: 0.6, top: S.roofDark });
        K.antenna(m, 93, 23, 73, 17); m.box(82, 22, 73, 87, 27, 75.4, S.steelDark); K.ladder(m, '-y', 86.5, 18.4, 1.6, 56);
        m.part('CAAIRP_A', { pivot: [88, 30, 73] }); m.rod([88, 30, 73], [88, 30, 78], 0.9, S.steelDark, { n: 6 }); m.extrude('y', [[-10, 76], [10, 76], [9, 82], [-9, 82]].map(([a, z]) => [a + 88, z]), 29.4, 30.2, metal('red:4'));
        m.detail(() => {
            for (const q of [-6, -2, 2, 6]) m.box(88 + q - 0.3, 28.6, 76.4, 88 + q + 0.3, 29.4, 81.6, S.steelLight); m.box(87.4, 24, 77, 88.6, 29.4, 77.8, S.steelDark); m.box(86.6, 23, 76.4, 89.4, 24.4, 79, S.steelDark);
        });
        m.part('tower'); m.anim('CAAIRP_A', { kind: 'spin', part: 'CAAIRP_A', axis: [0, 0, 1], turnsPerSecond: 0.35 });
        m.box(76, 38, 1.6, 100, 52, 13, w, { top: FELT }); K.parapet(m, 76, 38, 100, 52, 13, 2.2, 1.2); K.door(m, '+x', 100, 42, 1.6, 5, 9.4, metal('red:3.6')); K.window(m, '+y', 80, 52, 6, 7, 5);
        K.window(m, '+y', 90, 52, 6, 7, 5); K.aircon(m, 80, 40, 13, 8, 7, 4.4);
        m.group('apron', 0.55);
        m.lathe(92, 88, [[23, 1.6], [22.4, 2.4]], S.concreteDark, { n: 24, top: helipad() });
        m.detail(() => { for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; m.cyl(92 + 22.6 * Math.cos(a), 88 + 22.6 * Math.sin(a), 1.6, 3.4, 0.9, 0.7, lit('green'), { n: 6 }); } });
        smallPlane(m, 36, 90, 1.6, -0.3); m.anim('propeller', { kind: 'spin', part: 'propeller', axis: [Math.cos(-0.3), Math.sin(-0.3), 0], turnsPerSecond: 2.4 });
        m.part('apron');
        for (const [x, y] of [[8, 60], [8, 108]]) { m.rod([x, y, 1.6], [x, y, 14], 0.5, S.pipe, { n: 5 }); }
        m.push().move(8, 108, 13).rotZ(0.4).rotY(TAU / 4 + 0.2).sway(0.4).lathe(0, 0, [[1.9, 0], [1.2, 8]], stripes('red:4', 'white:6', 2), { n: 8, open: true, bottom: null }).sway(0).pop();
        K.crate(m, 68, 58, 1.6, 8, 7, 7); K.crate(m, 77, 57, 1.6, 7, 7, 6); K.crate(m, 70, 58.6, 8.6, 6, 6, 5); K.drums(m, 106, 54, 1.6, [[0, 0, RED], [4, 1, RED], [1, 5, yellow]]);
        // Tug with a trolley
        m.box(60, 104, 3, 70, 111, 6.4, yellow, { bevel: 0.6 }); m.box(61, 105, 6.4, 64, 110, 9, S.black);
        for (const x of [62, 68]) for (const y of [103.6, 110.2]) m.push().move(x, y, 3.2).rotX(-TAU / 4).cyl(0, 0, 0, 1.2, 1.6, 1.6, S.rubber, { n: 8, top: S.hub }).pop();
        K.lamp(m, 114, 62, 1.6, 20, S.pipe, { side: '-x' }); K.lamp(m, 114, 112, 1.6, 20, S.pipe, { side: '-x' });
        m.group('flag', 0.75); ownersFlag(m, 'CAAIRP_F', 70, 14, 1.6, 40, 17);
        m.hole(40, 44, 22, 12).hole(88, 38, 40, 8).hole(60, 20, 14, 9);
    }, { ruin: 'stone' }),
    // Outpost: workshop with a lift, radar and a missile launcher that turns
    CAOUTP: structure(4, 3, (m) => {
        const w = M.bands(M.steel('cream:5', { px: 16, py: 12 }), [[2, 5, S.house], [-2.6, -1, S.steelDark]]), rect = [10, 10, 76, 58];
        m.group('base');
        m.box(3, 3, 0, 157, 117, 2.4, M.apron('stone:4', { slab: 20, density: 1, mark: (s, t) => (s > 62 && s < 150 && t > 64 && t < 112 && (Math.min(s - 62, 150 - s, t - 64, 112 - t) < 1.4) && (s + t) % 8 < 4 ? 'gold:5' : null) }), { bevel: 0.8 });
        m.group('hall', 0.1);
        storeys(m, rect, 2.4, [15, 12], w, { '+y': ['g . w', '. w w w'], '+x': ['d w w', 'w w w'], '-x': ['w w w', '. w .'], '-y': ['w w . w w', 'w w w w w'] }, { garage: S.steel, frame: metal('steel:5.6'), door: S.house, w: 7, h: 6, sill: 6, lit: 0.36, margin: 3 });
        flatRoof(m, rect, 29.4, { cap: S.steelLight, cornice: false, h: 3.4 });
        vault(m, 'x', 16, 52, 26, 70, 29.4, 8, tin('steel:4.4', 4), { end: S.louvreDark }); K.aircon(m, 12, 14, 29.4, 9, 9, 5, { turn: 'fan' }); K.aircon(m, 12, 27, 29.4, 9, 9, 5); K.vent(m, 16, 46, 29.4, 2, 5);
        m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 1.1 });
        K.ladder(m, '-x', 10, 50, 2.4, 30); K.fusebox(m, '-y', 40, 10, 6); K.downpipe(m, '-y', 62, 10, 2.4, 28); K.run(m, [[10, 20, 10], [6, 20, 10], [6, 40, 10], [6, 40, 2.4]], 1.2, S.copper);
        m.group('radar', 0.35);
        m.box(12, 66, 2.4, 40, 94, 22, w, { top: FELT }); K.parapet(m, 12, 66, 40, 94, 22, 2.6, 1.4, S.steelLight); K.door(m, '+y', 22, 94, 2.4, 7, 10, S.steelDark); K.window(m, '+x', 40, 72, 9, 7, 6);
        K.window(m, '+x', 40, 83, 9, 7, 6);
        m.cyl(26, 80, 22, 30, 5.6, 4.4, S.steelDark, { n: 10 }); m.part('CAOUTP_C', { pivot: [26, 80, 30] }); m.cyl(26, 80, 30, 33, 3.4, 3, S.steel, { n: 8 }); K.dish(m, 26, 80, 38, 11, TAU / 8, 0.6);
        m.box(24.4, 78.4, 32, 27.6, 81.6, 39, S.steelDark); m.part('radar'); m.anim('CAOUTP_C', { kind: 'spin', part: 'CAOUTP_C', axis: [0, 0, 1], turnsPerSecond: 0.12 });
        K.antenna(m, 16, 70, 22, 26, { bars: 3 });
        // Repair bay with a lift, arm and lamps
        m.group('bay', 0.45);
        m.box(74, 70, 2.4, 138, 106, 3.4, S.grille, { bevel: 0.3, side: S.hazard, front: S.hazard, back: S.hazard }); for (const x of [84, 116]) m.box(x, 72, 3.4, x + 12, 104, 4.4, S.steel, { bevel: 0.3 });
        for (const y of [66, 110]) { m.box(102, y - 3, 2.4, 110, y + 3, 6, S.steelDark, { bevel: 0.6 }); m.box(104, y - 1.6, 6, 108, y + 1.6, 34, yellow); } m.box(103, 62, 34, 109, 114, 38, yellow, { bevel: 0.6 });
        m.detail(() => { m.box(102.6, 63, 38, 109.4, 113, 38.6, S.grille); for (const y of [74, 88, 102]) m.box(104.6, y - 2, 33, 107.4, y + 2, 34, S.lamp); });
        m.part('CAOUTP_A', { pivot: [106, 88, 34] }); m.box(102.6, 84, 31, 109.4, 92, 33.8, S.steelDark, { bevel: 0.5 }); m.rod([106, 88, 31], [106, 88, 20], 0.9, S.pipe, { n: 6 });
        m.box(104, 86.6, 16, 108, 89.4, 20.6, RED, { bevel: 0.4 }); m.part('bay'); m.anim('CAOUTP_A', { kind: 'slide', part: 'CAOUTP_A', way: [0, 14, 0], seconds: 5 });
        m.group('launcher', 0.55);
        m.prism(oct(116, 32, 20), 2.4, 14, S.concrete, { taper: 0.86, bevel: 1 }); m.prism(oct(116, 32, 14), 14, 18, S.steelDark, { bevel: 0.6 });
        m.detail(() => { for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4; m.push().move(116, 32, 5).rotZ(a).box(17, -3, 0, 18.4, 3, 6, S.louvreDark).pop(); } }); K.stairs(m, 112, 50, 2.4, 9, 8, '+y', S.steelDark);
        m.part('turret', { pivot: [116, 32, 18] });
        m.cyl(116, 32, 18, 21, 9, 8, S.steelDark, { n: 12 }); m.prism(cutRect(108, 25, 122, 39, 3), 21, 28, S.house, { taper: 0.86, bevel: 0.8 });
        m.part('barrel', { parent: 'turret', pivot: [115, 32, 30] });
        for (const s of [-1, 1]) {
            m.box(105, 32 + s * 8 - 4.4, 25, 127, 32 + s * 8 + 4.4, 35, M.steel('cream:5', { px: 11, py: 10 }), { bevel: 0.8 }); m.box(107, 32 + s * 8 - 4.6, 28, 111, 32 + s * 8 + 4.6, 32, S.house);
            for (const y of [-2, 2]) for (const z of [27.6, 32.4]) m.rod([126.6, 32 + s * 8 + y, z], [127.6, 32 + s * 8 + y, z], 1.6, S.steelDark, { n: 6, top: metal('red:4') });
        }
        m.rod([115, 24, 30], [115, 40, 30], 2, S.steelDark, { n: 8 });
        m.point('muzzle', 128, 24, 30).point('muzzle', 128, 40, 30);
        m.group('yard', 0.65);
        K.sandbags(m, [[140, 12], [150, 20], [150, 48], [142, 54]], 2.4, 2); container(m, 88, 8, 2.4, 'olive:4', { l: 9, w: 24, h: 10 });
        K.crate(m, 144, 60, 2.4, 8, 8, 7, M.planks('olive:4', { pw: 2 }), metal('olive:5')); K.crate(m, 142, 104, 2.4, 9, 8, 7); K.drums(m, 146, 94, 2.4, [[0, 0, S.house], [4, 0.6, S.house], [1.4, 4.2]]);
        m.push().move(48, 104, 2.4); for (const [x, y, z] of [[0, 0, 0], [0, 0, 2.4], [6.4, 1, 0]]) m.lathe(x, y, [[1.6, z], [3.2, z + 0.4], [3.2, z + 2], [1.6, z + 2.4]], S.rubber, { n: 10, top: S.dark }); m.pop();
        K.tank(m, 51, 72, 2.4, 6, 13, white, S.house, { n: 12, ladder: '-x' }); K.lamp(m, 152, 112, 2.4, 22, S.pipeDark, { side: '-x' }); K.lamp(m, 62, 112, 2.4, 22, S.pipeDark, { side: '-y' });
        for (const x of [70, 142]) for (const y of [68, 108]) K.bollard(m, x, y, 2.4, 4);
        m.group('flag', 0.8); ownersFlag(m, 'CAOUTP_F', 82, 14, 2.4, 44, 18);
        m.hole(70, 44, 26, 12).hole(34, 88, 18, 9).hole(16, 20, 22, 10);
    }, { ruin: 'steel' }),
    // Laboratory in an old villa: dome of glass, coils on the roof, lightning rods
    CALAB: structure(3, 4, (m) => {
        const w = brick('brick:4'), front = [12, 60, 108, 124], back = [24, 14, 96, 60], cap = S.concreteLight, st = { lintel: cap, foot: S.concreteDark, footHigh: 3, frame: metal('cream:5.6'), door: wood('conifer:3.4'), band: cap, lit: 0.4, h: 8, sill: 5 };
        m.group('base'); path(m, 3, 3, 117, 157, PAVE, 1.6);
        m.group('house', 0.1);
        storeys(m, front, 1.6, [17, 15], w, { '+y': ['v w D w v', 'w w W w w'], '+x': ['w w w w', 'w w w w'], '-x': ['w w w w', 'w w w w'], '-y': ['. . . . .'] }, { ...st, canopy: metal('copper:4') });
        storeys(m, back, 1.6, [17], w, { '-y': ['w w d w w'], '+x': ['w w w'], '-x': ['w w w'] }, st);
        quoins(m, front, 4.6, 33.6, cap);
        m.group('roof', 0.3);
        flatRoof(m, front, 33.6, { cap, h: 3.4, teeth: 6 }); flatRoof(m, back, 18.6, { cap, h: 3 });
        // Dome of glass over the middle
        m.lathe(60, 92, [[25, 33.4], [25, 38], [24, 38.6]], cap, { n: 20 }); m.dome(60, 92, 38, 23, 21, M.glass('glass:3.8', { px: 7.2, py: 7, frame: 'copper:4.6', lit: 0.36 }), { n: 20, rows: 5 });
        m.detail(() => { for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU, P = (t) => [60 + Math.cos(a) * 23.3 * Math.cos(t), 92 + Math.sin(a) * 23.3 * Math.cos(t), 38 + 21.3 * Math.sin(t)];
            for (const [s, t] of [[0, 0.52], [0.52, 1.04], [1.04, 1.5]]) m.beam(P(s), P(t), 0.8, 0.8, S.copper);
        } });
        m.lathe(60, 92, [[4, 58.4], [4, 60], [1.6, 62], [1.6, 64]], S.copper, { n: 10 }); m.ball(60, 92, 66, 2.6, lit('tesla'), { n: 8, rows: 5 });
        // Coils
        for (const [x, y] of [[24, 72], [96, 72], [24, 112], [96, 112]]) {
            m.cyl(x, y, 33.6, 36, 4, 3.4, S.concreteDark, { n: 8 }); m.lathe(x, y, [[1.3, 36], [1.3, 50]], M.paint('orange:3', { kind: 'none' }), { n: 6, open: true });
            m.detail(() => { for (let z = 37; z < 49; z += 2.4) m.lathe(x, y, [[1.3, z], [2.8, z + 0.6], [2.8, z + 1.2], [1.3, z + 1.8]], S.copper, { n: 8, open: true, bottom: null }); });
            m.ball(x, y, 52, 3, S.chrome, { n: 8, rows: 5 });
        }
        m.group('annex', 0.5);
        m.lathe(38, 36, [[9, 18.6], [9, 30], [7, 34], [0, 36]], tin('copper:4.4', 4), { n: 14, smooth: true, open: true }); K.run(m, [[47, 36, 26], [58, 36, 26], [58, 60, 26]], 1.8, S.copper); K.valve(m, 58, 44, 26, 1.8);
        K.chimney(m, 82, 34, 18, 56, 4.4, { mat: brick('brick:3.6'), rings: 0, rim: cap, hoops: 2, n: 10 }); place(m, 'chimney', 82, 34, 58); K.skylight(m, 62, 22, 74, 46, 18.6, 3);
        m.group('garden', 0.65);
        K.stairs(m, 52, 124, 0, 1.6, 16, '+y', cap); hedge(m, 4, 150, 46, 154); hedge(m, 74, 150, 116, 154); hedge(m, 4, 128, 8, 150); hedge(m, 112, 128, 116, 150);
        for (const x of [18, 32, 88, 102]) bush(m, x, 132, 3.4, { c: x < 50 ? 'red:4.6' : 'white:6', z: 1.6 });
        for (const x of [46, 74]) { tub(m, x, 134, 1.6, 3, { tree: true }); K.lamp(m, x, 148, 1.6, 17, IRON, { side: x < 60 ? '+x' : '-x', reach: 3 }); }
        car(m, 98, 142, 0, 'ink:7', 'sedan', 1.6); K.crate(m, 8, 20, 1.6, 8, 8, 7); K.crate(m, 8, 30, 1.6, 7, 7, 6); K.drums(m, 104, 18, 1.6, [[0, 0, metal('violet:4')], [4, 1, metal('violet:4')], [1, 5]]);
        K.tank(m, 107, 40, 1.6, 6, 16, white, metal('teal:4'), { n: 12, ladder: '+x' }); smallTree(m, 12, 48, 24, 7);
        m.hole(100, 116, 28, 13).hole(20, 70, 16, 11).hole(66, 108, 52, 10);
    }, { men: 10, ruin: 'brick' }),
    // Armoury: concrete halls in a yard behind sandbags, a big star of the training ground
    CAARMR: structure(4, 4, (m) => {
        const c = M.concrete('olive:4.6', { kind: 'masonry', px: 18, py: 12 }), rect = [16, 14, 96, 76];
        m.group('base'); m.box(3, 3, 0, 157, 157, 2, M.apron('stone:4', { slab: 20, density: 1, mark: (s, t) => (Math.abs(t - 100) < 1 && s % 14 < 8 && s > 20 && s < 140) ? 'white:5' : null }), { bevel: 0.7 });
        m.group('hall', 0.1);
        storeys(m, rect, 2, [18], c, { '+y': ['g w g'], '+x': ['w d w w'], '-x': ['w w w w'], '-y': ['w w w w w'] }, { garage: metal('olive:3.6'), frame: S.steel, door: S.house, sill: 7, h: 6, foot: S.concreteDark });
        vault(m, 'x', 12, 78, 14, 98, 20, 18, tin('olive:4.4', 5), { n: 10, end: c });
        for (const s of ['+x', '-x']) wall(m, s, [14, 12, 98, 78], 45, 24, () => { m.box(-9, 0, 0, 9, 0.6, 8, S.steelDark); m.box(-8, 0.6, 1, 8, 0.8, 7, S.louvre); });
        for (const x of [32, 56, 80]) K.ventilator(m, x === 56 ? 'fan' : undefined, x, 45, 37.6, 3); m.anim('CAARMR_A', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 0.7 });
        m.box(30, 74, 26, 82, 79, 34, S.steelDark, { front: script('gold:5.4', 'olive:3', { size: 4 }) });
        m.group('tower', 0.35);
        m.box(104, 18, 2, 134, 48, 34, c, { top: FELT }); K.parapet(m, 104, 18, 134, 48, 34, 3.4, 1.8, S.concreteLight); m.box(103.6, 17.6, 24, 134.4, 48.4, 27, S.house);
        for (const y of [23, 35]) K.window(m, '+x', 134, y, 10, 8, 6); for (const x of [109, 121]) K.window(m, '+y', x, 48, 10, 8, 6); K.door(m, '-y', 116, 18, 2, 7, 10, S.steelDark); K.antenna(m, 112, 26, 34, 24, { bars: 3 });
        K.spotlight(m, 128, 42, 36.6, [0.6, 0.6, -0.5], 2); K.hatch(m, 118, 24, 34);
        m.group('yard', 0.55);
        for (const run of [[[10, 104], [10, 148], [60, 148]], [[100, 148], [148, 148], [148, 104]]]) { K.sandbags(m, run, 2, 1); m.detail(() => K.sandbags(m, run, 3.8, 1)); }
        for (let i = 0; i < 3; i++) {
            const x = 30 + i * 18; m.box(x - 0.7, 128, 2, x + 0.7, 129.4, 12, OAK);
            m.box(x - 5, 127.4, 6, x + 5, 128, 16, M.make((o, s, t, w, h) => {
                const d = Math.hypot(s - w / 2, t - h / 2) / (w / 2); M.set(o, d < 0.22 ? 'red:4' : d < 0.5 ? 'white:6' : d < 0.76 ? 'red:4' : 'white:6');
            }, { kind: 'wood' }));
        }
        container(m, 108, 58, 2, 'olive:3.6'); container(m, 108, 70, 2, 'teal:3'); container(m, 109, 64, 12.6, 'brick:3.6'); K.crate(m, 138, 58, 2, 9, 9, 8, M.planks('olive:4', { pw: 2 }), metal('olive:5'));
        K.crate(m, 138, 69, 2, 8, 8, 7, M.planks('olive:4', { pw: 2 }), metal('olive:5')); K.crate(m, 139, 60, 10, 7, 7, 6, M.planks('olive:4', { pw: 2 }), metal('olive:5'));
        // Wall to climb over, tyres to run through
        m.box(100, 118, 2, 103, 138, 20, boards('timber:3.6', 3)); for (const y of [120, 135]) m.beam([112, y, 2], [102, y, 17], 1.4, 1.4, OAK);
        for (let i = 0; i < 5; i++) for (const s of [0, 1]) m.lathe(116 + i * 6, 124 + s * 6 + (i & 1) * 2, [[1.8, 2], [3.2, 2.4], [3.2, 3.8], [1.8, 4.2]], S.rubber, { n: 9, open: true, bottom: null });
        K.lamp(m, 152, 90, 2, 24, S.pipeDark, { side: '-x' }); K.lamp(m, 8, 90, 2, 24, S.pipeDark, { side: '+x' }); K.drums(m, 142, 24, 2, [[0, 0, metal('olive:4')], [4, 0, metal('olive:4')], [0, 4.2, RED], [4, 4.4]]);
        m.group('flag', 0.8); ownersFlag(m, 'CAARMR_F', 146, 44, 2, 44, 18);
        m.hole(84, 70, 24, 15).hole(110, 44, 26, 11).hole(24, 20, 20, 12);
    }),
    // Hut of the engineers who mend bridges
    CABHUT: structure(1, 1, (m) => {
        const y = metal('gold:4.4'), w = M.bands(y, [[2, 5, S.hazard]]), rect = [8, 8, 30, 30];
        m.group('base'); m.box(3, 3, 0, 37, 37, 1.6, S.slab, { bevel: 0.5 });
        m.group('hut', 0.2);
        storeys(m, rect, 1.6, [15], w, { '+y': ['W'], '+x': ['d .'], '-x': ['w'], '-y': ['w w'] }, { sill: 7, h: 5.6, w: 6, door: S.steelDark, frame: metal('white:5.6'), corner: S.steelDark });
        gabled(m, rect, 16.6, 7, 'x', { roof: tin('steel:4', 3), wall: y, trim: S.steelDark, over: 2, end: 2, thick: 1.2, z0: 1.6 }); m.box(13, 17, 21, 14.6, 18.6, 31, metal('steel:3.6')); K.antenna(m, 26, 19, 23, 9, { bars: 1 });
        m.group('yard', 0.5);
        m.rod([34, 34, 0], [34, 34, 18], 0.7, S.pipeDark, { n: 6 }); m.push().move(34, 34, 18).rotZ(TAU / 8); m.prism([[-0.5, -5], [0.5, -5], [0.5, 5], [-0.5, 5]], -4.6, 4.6, S.steelDark);
        m.poly([[0.6, 0, -4.4], [0.6, 4.4, 0], [0.6, 0, 4.4], [0.6, -4.4, 0]], [1, 0, 0], M.make((o, s, t, w2, h) => {
            const x = s - w2 / 2, z = t - h / 2; M.set(o, Math.abs(x) + Math.abs(z) > w2 / 2 - 1 || (Math.abs(x) < 0.8 && z > -2 && z < 2.6) || (Math.abs(x) < 2 && Math.abs(z + 2) < 0.6) ? 'ink:3' : 'gold:5');
        }, { kind: 'metal' }));
        m.pop();
        for (const [i, c] of [[0, OAK], [1, OAK], [2, OAK]]) m.beam([8, 33 + i * 1.6, 2.2], [27, 33 + i * 1.6, 2.2], 1.4, 1.1, c); m.beam([9, 34, 3.4], [26, 35, 3.4], 1.4, 1.1, OAK);
        K.drums(m, 34, 11, 1.6, [[0, 0, RED], [0, 4.4, y]]); K.tools(m, '-x', 7.6, 12, 3); K.crate(m, 31.4, 20, 1.6, 5, 5, 4);
        // Cones and a barrier with a lamp
        for (const [q, r] of [[29, 36.4], [6, 36]]) { m.box(q - 1.4, r - 1.4, 1.6, q + 1.4, r + 1.4, 2, S.black); m.lathe(q, r, [[1.1, 2], [0.3, 5.6]], M.bands(metal('orange:4.4'), [[1.2, 2.2, white]]), { n: 6 }); }
        m.hole(26, 28, 14, 7);
    }, { ruin: undefined }),
    CABUNK01: structure(2, 2, (m) => {
        const c = M.concrete('stone:4', { px: 20, py: 10 }), low = [[10, 10], [70, 10], [70, 70], [10, 70]], net = M.leaves('olive:4', { size: 2.2, gaps: 0.34 });
        m.group('bunker');
        m.box(5, 5, 0, 75, 75, 2, S.concreteDark, { bevel: 0.8 });
        m.prism(low, 2, 11, c, { taper: 0.93 }); m.prism(low.map(([x, y]) => [40 + (x - 40) * 0.8, 40 + (y - 40) * 0.8]), 11, 16, S.dark);
        m.prism(low.map(([x, y]) => [40 + (x - 40) * 1.02, 40 + (y - 40) * 1.02]), 16, 24, c, { taper: 0.84, bevel: 1.4, top: S.slab });
        // Slits between piers, with sandbags in them
        for (const s of ['+x', '-x', '+y', '-y']) wall(m, s, [12, 12, 68, 68], 40, 11, () => {
            for (const x of [-26.6, -3.4, 20]) m.box(x, -4, 0, x + 6.8, 1.4, 5.4, c);
            m.detail(() => { for (const x of [-15, -9.6, 9.4, 14.8]) m.push().move(x, 0, 0.9).scale(2.8, 1.6, 1.1).ball(0, 0, 0, 1, S.sack, { n: 7, rows: 4 }).pop(); m.rod([12, -2, 3.2], [12, 6, 2.8], 0.6, S.gun, { n: 5 }); });
            for (const x of [-12, 12]) place(m, 'window', x, 5, 3);
        });
        m.group('roof', 0.4);
        m.prism(cutRect(24, 24, 56, 56, 5), 24, 30, c, { taper: 0.86, bevel: 1, top: S.slab }); m.lathe(40, 40, [[6, 30], [6, 32.4], [4.6, 33.4], [0, 34]], S.steelDark, { n: 10 }); K.vent(m, 28, 52, 30, 1.8, 4.6);
        K.antenna(m, 30, 30, 30, 18); m.box(48, 28, 30, 53, 33, 33, S.steelDark, { side: S.glassDark });
        m.push().move(56, 26, 24.6).rotZ(0.3); m.poly([[-14, -12, 0.4], [14, -12, 0.4], [16, 12, 0.6], [-13, 11, 0.6]], [0, 0, 1], net); m.pop();
        m.group('yard', 0.6); K.sandbags(m, [[14, 77], [52, 77]], 0, 3); K.sandbags(m, [[77, 14], [77, 54]], 0, 3); K.crate(m, 60, 71, 2, 7, 6, 5, M.planks('olive:4', { pw: 2 }), metal('olive:5'));
        wall(m, '-y', [0, 7, 80, 80], 36, 2, () => { m.box(-4, 0, 0, 12, 6, 11, c, { bevel: 0.8 }); K.door(m, '+y', 0.6, 6, 0, 6.6, 8.6, S.steelDark, { step: false }); });
        m.hole(56, 64, 16, 12).hole(16, 22, 18, 9);
    }, { ruin: 'stone', men: 0 }),
    CABUNK02: structure(2, 2, (m) => {
        const c = M.concrete('sand:4.4', { px: 16, py: 9, kind: 'masonry' });
        m.group('bunker');
        m.prism(oct(40, 40, 38), 0, 2, S.concreteDark, { bevel: 0.6 }); m.prism(oct(40, 40, 36), 2, 11, c, { taper: 0.95 }); m.prism(oct(40, 40, 30), 11, 15.6, S.dark);
        m.prism(oct(40, 40, 36), 15.6, 20, c, { taper: 0.92, bevel: 1.2 });
        m.lathe(40, 40, [[30, 20], [29, 23], [22, 28], [11, 31.4], [0, 32.4]], c, { n: 16, smooth: true });
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU; m.push().move(40, 40, 0).rotZ(a + TAU / 16).box(29, -3.4, 11, 34.6, 3.4, 15.8, c).pop();
            if (i % 2 === 0) m.push().move(40, 40, 11).rotZ(a).detail(() => {
                for (const y of [-6, -1.4, 5.6]) m.push().move(32, y, 0.8).scale(1.5, 2.6, 1).ball(0, 0, 0, 1, S.sack, { n: 7, rows: 4 }).pop(); m.rod([30, 2, 3], [38.4, 2, 2.6], 0.6, S.gun, { n: 5 });
            }).pop();
            m.push().move(40, 40, 13.4).rotZ(a); place(m, 'window', 37, 2, 0); m.pop();
        }
        m.group('roof', 0.4);
        m.lathe(40, 40, [[6.4, 31], [6.4, 34], [5, 35.4], [0, 36]], S.steelDark, { n: 10 }); m.detail(() => { for (const a of [0.4, 2, 3.6, 5.2]) m.push().move(40, 40, 33).rotZ(a).box(6, -1, 0, 6.8, 1, 1.4, S.glassDark).pop(); });
        K.antenna(m, 27, 32, 26, 16); K.vent(m, 52, 52, 26, 1.8, 5);
        for (const [x, y, r] of [[60, 26, 3.6], [22, 58, 3.2], [30, 20, 3]]) bush(m, x, y, r, { z: 21.6 });
        m.group('yard', 0.6); K.sandbags(m, Array.from({ length: 5 }, (_, i) => [40 + 44 * Math.cos(0.36 + i * 0.22), 40 + 44 * Math.sin(0.36 + i * 0.22)]).filter(([x, y]) => x < 78 && y < 78), 0, 3);
        m.push().move(40, 40, 0).rotZ(-TAU * 3 / 8); m.box(30, -7, 0, 40, 7, 13, c, { bevel: 0.8 }); m.box(39.8, -4, 1, 40.6, 4, 11, S.steelDark); m.box(40.6, 1.8, 5.4, 41.2, 3, 6.4, S.chrome); m.pop();
        m.hole(60, 60, 14, 11).hole(20, 30, 20, 9);
    }, { ruin: 'stone' }),
    // Factory with a saw-tooth roof
    CAIND01: structure(4, 4, (m) => {
        const w = brick('brick:3.8'), hall = [12, 12, 112, 116], side = [112, 12, 148, 66], cap = S.concreteLight, st = { frame: metal('gun:3.6'), lintel: cap, foot: S.concreteDark, footHigh: 3, w: 11, h: 12, sill: 8, bars: [3, 3], lit: 0.36, margin: 3, garage: S.steel, doorFrame: S.steelDark, door: metal('teal:3.4') };
        m.group('base'); m.box(3, 3, 0, 157, 157, 2, M.apron('asphalt:4.6', { slab: 22, density: 1, mark: (s, t) => (t > 118 && t < 150 && s > 108 && (s % 15 < 1.2)) ? 'white:5' : null }), { bevel: 0.7 });
        m.group('hall', 0.08);
        storeys(m, hall, 2, [30], w, { '+y': ['w g w g w'], '-y': ['w w w w w'], '-x': ['w w w w w w'], '+x': ['. . . w d w'] }, st);
        m.detail(() => {
            for (const s of ['+y', '-y']) wall(m, s, hall, 0, 2, () => { for (let i = 0; i <= 5; i++) m.box(12 + i * 20 - (i === 5 ? 3 : i ? 1.5 : 0), 0, 0, 12 + i * 20 + (i === 0 ? 3 : i === 5 ? 0 : 1.5), 1.2, 29, w); });
            wall(m, '-x', hall, 0, 2, () => { for (let i = 0; i <= 6; i++) m.box(12 + i * 17.33 - 1.5, 0, 0, 12 + i * 17.33 + 1.5, 1.2, 29, w); });
        });
        ledge(m, ...hall, 30, 2.4, 1.6, cap);
        for (let i = 0; i < 5; i++) {
            const x = 12 + i * 20;
            m.extrude('y', [[x, 32], [x + 20, 32], [x + 20, 47], [x + 19, 47.8], [x, 33.4]], 12, 116, tin('steel:4', 5), { end: w, sides: [w, M.glass('glass:3.4', { px: 8, py: 14, frame: 'gun:3.6', lit: 0.3 }), S.steelDark, tin('steel:4', 5), w] });
        }
        m.group('wing', 0.25);
        storeys(m, side, 2, [14, 12], w, { '+x': ['w w w', 'w w w'], '+y': ['. .', 'w w'], '-y': ['w d w', 'w w w'] }, { ...st, w: 7, h: 7, sill: 4.4, bars: [2, 2] }); flatRoof(m, side, 28, { cap, h: 3 });
        K.aircon(m, 118, 18, 28, 10, 9, 5, { turn: 'fan' }); K.aircon(m, 118, 32, 28, 10, 9, 5); m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 1 });
        K.duct(m, [[134, 22, 30], [134, 50, 30], [134, 50, 24]], 4, 4); K.skylight(m, 118, 46, 128, 60, 28, 3);
        m.group('stacks', 0.4);
        for (const y of [80, 102]) {
            m.prism(oct(130, y, 9), 2, 8, S.concreteDark, { bevel: 1 });
            K.chimney(m, 130, y, 8, y === 80 ? 124 : 112, 7, { mat: brick('brick:3.6'), band: M.paint('cream:5.4', { kind: 'masonry' }), rings: 2, hoops: 3, n: 14, ladder: y === 80 ? '-y' : '+y', lamps: true, rim: S.steelDark });
            m.point('chimney', 130, y, y === 80 ? 126 : 114);
        }
        K.run(m, [[112, 80, 16], [123, 80, 16]], 2.4, S.steelLight); K.run(m, [[112, 102, 16], [123, 102, 16]], 2.4, S.steelLight);
        m.group('yard', 0.6);
        // Loading ramp with a roof along the gates
        m.box(30, 116, 2, 94, 126, 6, S.concrete, { front: S.hazard }); K.stairs(m, 94, 118, 2, 6, 6, '+x', S.concreteDark);
        m.extrude('x', [[116, 24], [130, 20], [130, 21.4], [116, 26]], 28, 96, tin('teal:3.6', 5), { end: S.steelDark }); for (const x of [30, 62, 93]) m.rod([x, 128, 2], [x, 128, 20.6], 0.8, S.pipe, { n: 6 });
        container(m, 14, 134, 2, 'orange:3.6'); container(m, 14, 145, 2, 'teal:3.6'); container(m, 16, 139, 12.6, 'conifer:3.6'); container(m, 46, 144, 2, 'red:3.4'); K.crate(m, 34, 118, 6, 6, 6, 5);
        K.crate(m, 66, 118, 6, 7, 6, 6); K.pallet(m, 78, 132, 2); m.box(79, 133, 3.3, 86, 139, 8, S.sack, { bevel: 0.8 }); K.drums(m, 96, 132, 2, [[0, 0, RED], [4, 0, yellow], [0, 4.2, metal('teal:4')], [4, 4.2, RED]]);
        car(m, 120, 134, TAU / 4, 'gold:4.2', 'pickup', 2); car(m, 136, 134, TAU / 4, 'white:5', 'van', 2); K.lamp(m, 152, 112, 2, 22, S.pipeDark, { side: '-x' }); K.lamp(m, 8, 128, 2, 22, S.pipeDark, { side: '+x' });
        // Flatbed crane on a post
        m.lathe(84, 148, [[3, 2], [2.4, 4], [2, 30]], yellow, { n: 8 }); m.part('jib', { pivot: [84, 148, 30] }); m.box(80, 146.6, 30, 114, 149.4, 33, yellow, { bevel: 0.4 });
        m.beam([84, 148, 40], [112, 148, 33], 0.8, 0.8, S.steelDark); m.box(82.6, 146.6, 33, 85.4, 149.4, 40, yellow); m.rod([106, 148, 30], [106, 148, 16], 0.35, S.black, { n: 4 });
        m.box(104, 146.4, 13, 108, 149.6, 16, S.hazard); m.part('yard'); m.anim('jib', { kind: 'swing', part: 'jib', axis: [0, 0, 1], angle: 0.7, seconds: 12 });
        m.hole(96, 112, 26, 14).hole(24, 20, 28, 13).hole(144, 60, 18, 10);
    }, { men: 8, ruin: 'brick' }),
    // Petrol station
    CAGAS01: structure(3, 3, (m) => {
        const shell = metal('white:5.6'), shop = [10, 8, 78, 42], c = 'red:3.8';
        m.group('base'); m.box(2, 2, 0, 118, 118, 1, M.apron('asphalt:5', { slab: 20, density: 1, mark: (s, t) => ((Math.abs(t - 46) < 0.8 || Math.abs(t - 104) < 0.8) && s > 24 && s < 100 ? 'gold:5' : null) }));
        m.group('shop', 0.1);
        storeys(m, shop, 1, [17], M.bands(lime('white:5.4'), [[0, 3, S.concreteDark]]), { '+y': ['s s D s'], '+x': ['s .'], '-x': ['w w'], '-y': ['w d w w w'] }, { door: S.glassDark, frame: shell, foot: null, margin: 2 });
        m.box(8, 6, 16.4, 80, 44, 21, metal(c), { top: FELT, bevel: 0.6 }); m.box(7.7, 5.7, 18, 80.3, 44.3, 19.2, shell);
        wall(m, '+y', [8, 6, 80, 44], 42, 20, () => board(m, -17, 17, 0, 7, script('white:6', 'red:3.6', { size: 3.4 }))); K.aircon(m, 16, 14, 21, 11, 9, 5, { turn: 'fan' }); K.vent(m, 40, 18, 21); K.vent(m, 48, 18, 21, 1.6, 4);
        m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 1 }); dish(m, 70, 14, 21, 0.8);
        wall(m, '+x', shop, 34, 1, () => { m.box(-5, 0, 0, 1, 4.4, 9, metal('glass:4.6'), { front: M.fields(metal('glass:4.6'), [[0.1, 0.3, 0.9, 0.92, S.lamp]]) }); m.box(2, 0, 0, 6, 3.4, 5, white); });
        K.crate(m, 82, 12, 1, 7, 6, 6); bin(m, 84, 24, 1);
        m.group('roof', 0.35);
        for (const x of [24, 86]) for (const y of [64, 86]) { m.box(x - 1.6, y - 1.6, 1, x + 1.6, y + 1.6, 25, shell); m.box(x - 2.6, y - 2.6, 1, x + 2.6, y + 2.6, 4, S.hazard); }
        m.box(12, 54, 25, 98, 96, 30.6, shell, { top: tin('white:5', 8), bevel: 0.8 }); m.box(11.6, 53.6, 26.6, 98.4, 96.4, 29, metal(c));
        m.detail(() => { for (const x of [28, 46, 64, 82]) for (const y of [66, 84]) m.box(x - 3, y - 2, 24.6, x + 3, y + 2, 25.1, S.lamp); });
        m.group('pumps', 0.5);
        for (const x of [36, 74]) {
            m.box(x - 7, 70, 1, x + 7, 80, 2.4, S.concreteLight, { bevel: 0.5 });
            for (const s of [-1, 1]) {
                const q = x + s * 3.4; m.box(q - 2.4, 73, 2.4, q + 2.4, 77, 11.4, metal(c), { bevel: 0.4 });
                for (const f of [1, -1]) m.poly([[q - 1.8, 75 + f * 2.25, 6.4], [q + 1.8, 75 + f * 2.25, 6.4], [q + 1.8, 75 + f * 2.25, 10.4], [q - 1.8, 75 + f * 2.25, 10.4]], [0, f, 0], M.fields(shell, [[0.12, 0.3, 0.88, 0.9, S.glassDark]]));
                m.detail(() => { m.pipe([[q + 2.4 * s, 75, 9], [q + 4 * s, 75, 7], [q + 3.6 * s, 75, 4.4], [q + 2.5 * s, 75, 5.4]], 0.35, S.black, { n: 4 }); });
            }
        }
        // Sign on a pole
        m.rod([106, 106, 1], [106, 106, 46], 1.4, S.steelLight, { n: 8 }); m.part('sign', { pivot: [106, 106, 48] }); m.push().move(106, 106, 50).rotZ(-TAU / 8); m.box(-11, -1.6, -8, 11, 1.6, 8, metal(c), { bevel: 0.6 });
        for (const f of [1, -1]) m.poly([[-9.4, 1.85 * f, -6.6], [9.4, 1.85 * f, -6.6], [9.4, 1.85 * f, 6.6], [-9.4, 1.85 * f, 6.6]], [0, f, 0], PUMP); m.pop(); m.part('pumps');
        m.anim('sign', { kind: 'spin', part: 'sign', axis: [0, 0, 1], turnsPerSecond: 0.08 });
        m.group('yard', 0.6);
        car(m, 52, 63, 0, 'teal:4', 'sedan', 1); car(m, 40, 107, 0.05, 'gold:4.6', 'pickup', 1); m.box(100, 14, 1, 114, 36, 10, S.steelLight, { bevel: 1, side: S.louvre });
        K.drums(m, 92, 12, 1, [[0, 0, metal(c)], [4, 0, yellow], [0, 4.2, metal('teal:4')]]); K.hydrant(m, 112, 60, 1); for (const y of [44, 52, 98]) K.bollard(m, 114, y, 1, 4); m.push().move(86, 38, 1);
        for (const z of [0, 2.4, 4.8]) m.lathe(0, 0, [[1.8, z], [3.4, z + 0.4], [3.4, z + 2], [1.8, z + 2.4]], S.rubber, { n: 10, top: S.dark }); m.pop();
        m.hole(50, 38, 18, 12).hole(76, 84, 28, 13);
    }, { men: 6, ruin: 'steel' }),
    // Diner with a burger on a pole
    CAMSC10: structure(4, 4, (m) => {
        const w = M.bands(lime('cream:5.6'), [[0, 4, metal('red:3.8')]]), rect = [14, 14, 88, 74], bun = M.paint('orange:4.4', { kind: 'none', gloss: 0.3 });
        m.group('base'); m.box(2, 2, 0, 158, 158, 1.4, M.apron('asphalt:4.6', { slab: 40, density: 1, mark: (s, t) => (t > 104 && t < 134 && Math.abs((s % 20) - 10) < 0.8 && s > 10 ? 'white:5.4' : null) }));
        m.box(6, 6, 1.4, 100, 92, 2.4, S.slab, { bevel: 0.4 });
        m.group('house', 0.1);
        storeys(m, rect, 2.4, [16], w, { '+y': ['s s D s s'], '+x': ['s s s s'], '-x': ['w w . w'], '-y': ['w d w . w'] }, { shop: M.glass('glass:3.4', { px: 7, py: 11, frame: 'red:4', lit: 0.6 }), door: S.glassDark, frame: metal('white:6'), margin: 2 });
        m.box(10, 10, 18, 92, 78, 20, metal('white:6'), { bevel: 0.4 }); slopes(m, [9, 9, 93, 79], 20, 31, 9, M.tiles('red:3.8', { pitch: 3, tw: 3, kind: 'masonry' })); m.box(17.4, 17.4, 30, 84.6, 70.6, 31.4, FELT);
        K.parapet(m, 17.4, 17.4, 84.6, 70.6, 30.4, 2, 1.2, metal('white:6'));
        for (const s of ['+y', '+x']) wall(m, s, [14, 14, 88, 74], s === '+y' ? 51 : 44, 24, () => m.box(-14, -2, 0, 14, 3.4, 9, metal('gold:4.8'), { front: script('red:3.8', 'gold:5', { size: 3.4 }), bevel: 0.4 }));
        K.aircon(m, 24, 26, 31.4, 13, 10, 6, { turn: 'fan' }); m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 1 }); K.aircon(m, 24, 42, 31.4, 11, 9, 5);
        for (const x of [58, 66]) K.vent(m, x, 34, 31.4, 2.4, 6); place(m, 'chimney', 62, 34, 39); K.duct(m, [[48, 54, 33.4], [72, 54, 33.4], [72, 44, 33.4]], 4, 4); K.hatch(m, 44, 24, 31.4);
        m.group('burger', 0.4);
        m.lathe(122, 42, [[4, 1.4], [4, 3], [2.2, 4], [2.2, 58]], S.steelLight, { n: 10 }); m.lathe(122, 42, [[14, 57], [17, 58], [17, 61], [16, 62]], bun, { n: 20 });
        m.lathe(122, 42, Array.from({ length: 2 }, (_, i) => [18.8 - i * 0.6, 62 + i * 1.8]), M.leaves('leaf:5', { size: 1.4 }), { n: 20 });
        m.lathe(122, 42, [[17, 63.6], [17.6, 64.6], [17.6, 66.6], [16.6, 67.6]], M.paint('wood:2.8', { kind: 'none', grain: 0.4 }), { n: 20 });
        m.prism([[106, 26], [138, 26], [138, 58], [106, 58]], 67.4, 68.6, M.paint('gold:5.4', { kind: 'none' })); m.lathe(122, 42, [[17.4, 68.4], [17, 72], [13.6, 77.4], [7.6, 80.8], [0, 82]], bun, { n: 20, smooth: true });
        m.detail(() => { for (let i = 0; i < 16; i++) {
            const a = i * 2.4, q = 3 + (i % 5) * 2.7;
            m.push().move(122 + q * Math.cos(a), 42 + q * Math.sin(a), 68.4 + 13.4 * Math.sqrt(Math.max(0, 1 - (q / 17.4) ** 2))).scale(1.3, 0.8, 0.7).rotZ(a).ball(0, 0, 0, 1, M.paint('cream:6.6', { kind: 'none' }), { n: 5, rows: 3 }).pop();
        } });
        m.group('yard', 0.6);
        for (const [x, y, c] of [[108, 72, 'red:4'], [124, 78, 'gold:4.8'], [140, 72, 'red:4']]) parasol(m, x, y, 1.4, c);
        for (const [x, c, k] of [[20, 'teal:4', 'sedan'], [40, 'white:5', 'van'], [80, 'red:3.6', 'sedan'], [120, 'conifer:4', 'pickup']]) car(m, x, 119, k === 'van' ? -TAU / 4 : TAU / 4, c, k, 1.4);
        hedge(m, 8, 148, 70, 153); hedge(m, 92, 148, 152, 153); hedge(m, 148, 92, 153, 146); for (const [x, y] of [[34, 87], [68, 87], [96, 30]]) tub(m, x, y, 2.4, 2.6, { c: 'red:4.6' });
        K.lamp(m, 146, 142, 1.4, 22, S.pipeDark, { side: '-x' }); K.lamp(m, 74, 142, 1.4, 22, S.pipeDark, { side: '-y' }); bin(m, 92, 84, 2.4, 'red:3.6');
        K.sign(m, '+y', 100, 94, 1.4, 8, 10, script('gold:5.4', 'conifer:3'), { post: 3 });
        m.hole(72, 68, 22, 13).hole(22, 24, 18, 10);
    }, { men: 8, ruin: 'steel' }),
};
function hospital() {
    return structure(6, 4, (m) => {
        const w = lime('white:5.6'), green = metal('conifer:4.4'), A = [14, 14, 150, 80], B = [150, 24, 226, 126], C = [14, 80, 66, 138], cap = S.concreteLight, st = { w: 7, h: 6.6, sill: 5, frame: metal('steel:5.4'), lit: 0.36, bars: [2, 1], foot: S.concreteDark, footHigh: 3, margin: 3, door: S.glassDark, band: green };
        m.group('base'); m.box(3, 3, 0, 237, 157, 2, M.apron('stone:4.6', { slab: 20, density: 1, mark: (s, t) => (t > 126 && s > 146 && s < 230 && (s - 146) % 14 < 1.2 ? 'white:6' : null) }), { bevel: 0.7 });
        m.group('house', 0.08);
        storeys(m, A, 2, [15, 14, 14, 14], w, { '+y': ['. . . . . w w w', '. . . . . w w w', 'w w w w . w w w', 'w w w w . w w w'], '-y': ['w w w w d w w w w w'], '+x': ['. . . .', '. . . .', 'w w w w', 'w w w w'], '-x': ['w w w w'] }, st);
        storeys(m, B, 2, [15, 14], w, { '+y': ['w w w w w'], '+x': ['w w w d w w w', 'w w w w w w w'], '-y': ['w w w w w'], '-x': ['. . . . w w w', '. . . . w w w'] }, st);
        storeys(m, C, 2, [15, 14], w, { '+y': ['W W W'], '-x': ['w w w w'], '+x': ['w w w w'] }, st);
        m.group('roof', 0.35);
        for (const [r, z] of [[A, 59], [B, 31], [C, 31]]) flatRoof(m, r, z, { cap, h: 3.4, out: 1.2 });
        // Tower of the stairs with the cross
        m.box(96, 72, 2, 126, 88, 78, w, { top: FELT }); K.parapet(m, 96, 72, 126, 88, 78, 3, 1.6, cap); m.poly([[100, 88.2, 54], [122, 88.2, 54], [122, 88.2, 76], [100, 88.2, 76]], [0, 1, 0], cross('conifer:4.4'));
        m.poly([[126.2, 74, 60], [126.2, 86, 60], [126.2, 86, 74], [126.2, 74, 74]], [1, 0, 0], cross('conifer:4.4')); m.box(106, 88, 20, 116, 89, 50, M.glass('glass:3.4', { px: 5, py: 6, frame: 'steel:5', lit: 0.4 }));
        // Helipad on the wing
        m.prism(oct(188, 72, 29), 31, 36, S.concrete, { bevel: 0.8, top: S.slab }); m.lathe(188, 72, [[25, 36], [25, 36.5]], S.concreteDark, { n: 28, top: helipad('conifer:3.6') });
        K.stairs(m, 184, 100, 31, 36, 8, '+y', S.steelDark);
        m.detail(() => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; m.beam([188 + 27 * Math.cos(a), 72 + 27 * Math.sin(a), 32], [188 + 33 * Math.cos(a), 72 + 33 * Math.sin(a), 34.6], 0.6, 2.4, S.mesh); } });
        m.part('CAHOSP_A'); m.detail(() => { for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; m.cyl(188 + 26.6 * Math.cos(a), 72 + 26.6 * Math.sin(a), 36, 37.8, 1, 0.7, lit('green'), { n: 6 }); } });
        m.ball(134, 26, 90, 1.6, S.red, { n: 6, rows: 4 }); m.part('roof'); m.anim('CAHOSP_A', { kind: 'blink', part: 'CAHOSP_A', seconds: 1.6, on: 0.9 });
        K.antenna(m, 134, 26, 59, 30, { bars: 3, light: null, guys: 10 }); K.tank(m, 30, 58, 59, 8, 11, white, green, { n: 14, ladder: '-x' });
        for (const [x, y, n] of [[24, 22, 'fan0'], [44, 22], [64, 22, 'fan1'], [84, 22]]) K.aircon(m, x, y, 59, 13, 10, 6, { turn: n });
        for (const n of ['fan0', 'fan1']) m.anim(n, { kind: 'spin', part: n, axis: [0, 0, 1], turnsPerSecond: 1.1 }); K.duct(m, [[58, 44, 61.4], [90, 44, 61.4], [90, 34, 61.4]], 5, 4.4);
        m.box(108, 40, 59, 126, 58, 68, w, { top: S.roofDark, side: S.louvre }); K.aircon(m, 24, 104, 31, 13, 10, 6); K.aircon(m, 24, 88, 31, 13, 10, 6); K.vent(m, 50, 126, 31); K.aircon(m, 156, 108, 31, 13, 10, 6);
        K.vent(m, 212, 34, 31); K.skylight(m, 44, 96, 58, 118, 31, 3);
        // Entrance with a canopy for the ambulances
        m.group('entrance', 0.5);
        wall(m, '+y', A, 82, 2, () => { m.box(-13, 0, 0, 13, 1.2, 13, metal('steel:5'), { front: M.glass('glass:3.6', { px: 6.5, py: 13, frame: 'steel:6', lit: 0.4 }) }); });
        m.box(68, 80, 17, 128, 112, 21, green, { bevel: 0.8, top: FELT }); for (const [x, y] of [[71, 109], [98, 109], [125, 109]]) m.box(x - 1.4, y - 1.4, 2, x + 1.4, y + 1.4, 17, S.steelLight);
        wall(m, '+y', [68, 80, 128, 112], 98, 20, () => m.box(-17, -1.4, 0.6, 17, 0, 8, metal('red:3.8'), { front: script('white:6', 'red:3.8', { size: 3.4 }) }));
        m.detail(() => { for (const x of [80, 98, 116]) m.box(x - 3, 94, 16.6, x + 3, 98, 17, S.lamp); });
        ambulance(m, 86, 104, 2, 0); ambulance(m, 118, 144, 2, 0);
        m.group('yard', 0.6);
        for (const [x, c, k] of [[160, 'teal:4', 'sedan'], [188, 'white:5', 'sedan'], [216, 'red:3.6', 'van']]) car(m, x - 0.3, 141, TAU / 4, c, k, 2);
        for (const x of [24, 40, 56]) bush(m, x, 144, 3.4, { c: x === 40 ? 'gold:5.4' : 'red:4.6', z: 2 }); hedge(m, 14, 150, 66, 154); smallTree(m, 76, 134, 26, 8); smallTree(m, 230, 14, 26, 7);
        for (const [x, y] of [[74, 118], [140, 118]]) K.lamp(m, x, y, 2, 20, S.pipeDark, { side: '+y' }); bench(m, 48, 140.6, 2, 0); K.tank(m, 160, 13, 2, 7, 16, white, green, { n: 12, ladder: '+x' }); K.hydrant(m, 140, 150, 2);
        bicycle(m, 70, 88, 2, TAU / 4); K.crate(m, 180, 12, 2, 8, 8, 7); bin(m, 196, 16, 2, 'conifer:4'); bin(m, 202, 16, 2, 'conifer:4');
        m.group('flag', 0.8); ownersFlag(m, 'CAHOSP_F', 20, 74, 59, 30, 18);
        m.hole(76, 78, 52, 15).hole(200, 124, 20, 13).hole(40, 134, 20, 12).hole(146, 60, 48, 11);
    }, { ruin: 'stone' });
}
