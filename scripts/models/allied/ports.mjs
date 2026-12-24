// Allied airfield, radar station and naval yard.
import { hull, lattice, oct, pylon } from '../lib/parts.mjs';
import { K, M, S, TAU, archedRoof, banner, beacon, block, buttress, canopy, container, cooler, curtain, facade, frames, gangway, plate, ribbedLight, ringRail, row, tallWall, transformer, wall } from './common.mjs';

// ---------------------------------------------------------------- airfield
const PADS = [[60, 20], [60, 60], [100, 20], [100, 60]], DECK = 5;
// Four landing squares in the colour of the owner around a golden cross.
const landing = M.make((o, s, t) => {
    const x = s < 38 ? s - 18 : s - 58, y = t < 39 ? t - 19 : t - 59, r = Math.hypot(x, y), far = Math.max(Math.abs(x), Math.abs(y)), a = Math.abs(s - 38), b = Math.abs(t - 39);
    if (a < 1.5 || b < 1.5) { M.set(o, 'gold:4.8'); return; }
    if (a < 2 || b < 2) { M.set(o, 'ink:4'); M.wear(o, 0.8); return; }
    if (Math.abs(x) + Math.abs(y) < 3) { M.set(o, 'gold:5'); return; }
    if (r < 13) { M.set(o, (M.mod(x, 6.5) < o.px || M.mod(y, 6.5) < o.px) ? 'steel:2.4' : 'steel:3.6'); if (M.mod(x, 6.5) < o.px) M.wear(o, 0.7); return; }
    if (r < 14.6) { M.set(o, 'white:6'); return; }
    if (far < 16.5) { const corner = Math.abs(x) + Math.abs(y) > 25; M.set(o, corner ? 'team:5.2' : 'team:3.8'); return; }
    if (far < 17) { M.set(o, 'ink:4'); M.wear(o, 0.8); return; }
    M.set(o, 'steel:4.6');
}, { kind: 'metal' });
export function airfield(m) {
    m.group('base');
    K.plinth(m, 1, 1, 43, 79, 3);

    m.group('deck', 0.08);
    m.box(44, 3, 0, 117, 77, DECK - 1.6, S.steelDark);
    m.box(42, 1, DECK - 1.6, 119, 79, DECK, S.house, { top: landing });
    // Trusses, vents and steps under the edge of the deck
    for (const x of [50, 66, 82, 98, 112]) for (const [y, s] of [[1.4, 1], [78.6, -1]]) m.extrude('x', [[y, DECK - 1.6], [y + s * 2, DECK - 1.6], [y + s * 2, 0], [y + s * 1.2, 0]], x, x + 2, S.steel);
    for (const y of [8, 24, 40, 56, 70]) m.box(117, y, 0, 118.6, y + 2, DECK - 1.6, S.steel);
    m.detail(() => {
        for (const y of [13, 45]) m.box(117, y, 0.6, 117.6, y + 8, 3, S.louvreDark);
        for (const x of [55, 87]) m.box(x, 77, 0.6, x + 8, 77.6, 3, S.louvreDark);
        // Low lamps and studs along the rim, well below the wings
        for (const x of [46, 62, 78, 94, 110]) for (const y of [2.2, 77.8]) m.box(x - 0.9, y - 0.9, DECK, x + 0.9, y + 0.9, DECK + 0.7, S.steelLight);
        for (const y of [18, 34, 50, 66]) m.box(117, y - 0.9, DECK, 118.8, y + 0.9, DECK + 0.7, S.steelLight);
        for (const y of [38.6, 41.4]) m.pipe([[44, y, DECK + 0.4], [70, y, DECK + 0.4]], 0.35, y < 40 ? S.black : S.copper, { n: 4 });
    });
    for (const x of [70, 86]) K.ladder(m, '+y', x, 78.6, 0, DECK, { cage: false });
    frames(m, 'GAAIRC_A', 4, 1.6, (k) => {
        for (const [x, y] of [[43.4, 2.4], [117.6, 2.4], [117.6, 77.6], [43.4, 77.6]].map((p, i, all) => { const q = all[(i + 1) % 4], f = k / 4; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; })) m.box(x - 1.1, y - 1.1, DECK, x + 1.1, y + 1.1, DECK + 1.3, S.green, { bevel: 0.3 });
    });
    for (const [x, y] of PADS) m.point('pad', x, y, DECK);

    m.group('hall', 0.15);
    const pane = (a, w = 6) => ({ a, z: 12, w, h: 7 });
    block(m, 4, 5, 3, 38, 75, 26, wall, { '-x': [9, 19, 29, 45, 55, 65].map((a) => pane(a)), '-y': row(8, 34, 3, 6, 12, 7), '+x': [pane(9), pane(18), pane(60), pane(68, 5)], '+y': [pane(8), pane(27)] });
    K.shutter(m, '+x', 38, 32, DECK, 16, 13, S.house);
    K.door(m, '+x', 38, 51, DECK, 6, 9.6);
    K.door(m, '+y', 17, 75, 3, 6, 10);
    canopy(m, '+y', 15, 75, 16, 10, 4);
    K.ladder(m, '-x', 4, 39, 3, 28);
    for (const [side, x, y] of [['-x', 4, 7], ['-x', 4, 73], ['-y', 6, 5], ['+y', 36, 75]]) K.downpipe(m, side, x, y, 3, 25);
    // Radar dome in panels on a ring
    m.cyl(20, 21, 26, 29, 12.4, 12, S.house, { n: 16 });
    m.lathe(20, 21, [[9.6, 29], [11.6, 32], [12.2, 36], [10.8, 41], [7.2, 45], [0, 47]], M.steel('white:5.4', { px: 7, py: 5, rivets: false, seam: 0.74 }), { n: 14, open: true, smooth: true });
    m.detail(() => m.ball(20, 21, 47.6, 1, S.red, { n: 6, rows: 4 }));
    cooler(m, 24, 64, 26, 9, 7, 5, 1.1);
    K.vent(m, 10, 69, 26, 2, 5);

    m.group('tower', 0.32);
    const shaft = M.bands(plate, [[4, 9, S.house], [21, 23, S.steelDark], [-9, -5, S.house]]);
    m.prism(oct(20, 50, 10.4), 26, 76, shaft, { taper: 0.86, top: S.steelDark });
    for (let i = 0; i < 8; i += 2) { const a = TAU * (i / 8), p = (r) => [20 + r * Math.cos(a), 50 + r * Math.sin(a)]; m.beam([...p(10.8), 26], [...p(8.6), 76], 2.6, 1.8, S.white); }
    m.detail(() => { for (const [z, a] of [[38, 1], [50, 3], [62, 1], [38, 5], [56, 7]]) { const q = TAU * (a / 8), r = 9.8 - (z - 26) * 0.028; m.push().move(20 + r * Math.cos(q), 50 + r * Math.sin(q), z).rotZ(q).box(-0.6, -1.6, 0, 0.5, 1.6, 5.4, S.white, { side: S.pane }).pop(); } });
    m.cyl(20, 50, 57, 58, 13.6, 13.6, S.grille, { n: 12 });
    ringRail(m, 20, 50, 58, 13.2);
    m.group('cab', 0.5);
    m.prism(oct(20, 50, 10), 76, 80, S.house, { taper: 1.36 });
    m.prism(oct(20, 50, 13), 80, 90, M.glass('glass:3.4', { px: 5, py: 12, frame: 'cream:5.6', lit: 0.12 }), { taper: 1.14 });
    m.detail(() => { for (let i = 0; i < 8; i++) { const a = TAU * ((i + 0.5) / 8); m.beam([20 + 13.1 * Math.cos(a), 50 + 13.1 * Math.sin(a), 80], [20 + 14.9 * Math.cos(a), 50 + 14.9 * Math.sin(a), 90], 1.2, 1.2, S.white); } });
    m.prism(oct(20, 50, 17), 90, 93, S.white, { taper: 0.92, bevel: 0.8 });
    m.prism(oct(20, 50, 12), 93, 95, S.house, { taper: 0.9 });
    K.rail(m, [...oct(20, 50, 14.4), oct(20, 50, 14.4)[0]], 93, 3.6, S.white);
    K.antenna(m, 13, 44, 93, 17, { light: null, bars: 2 });
    beacon(m, 'GAAIRC_C', 13, 44, 110, { r: 1.1, seconds: 2 });
    m.lathe(22, 52, [[4, 95], [3, 97], [2, 100]], S.steelLight, { n: 10 });
    m.part('scanner', { pivot: [22, 52, 100] });
    m.box(20, 50, 100, 24, 54, 102, S.steelDark, { bevel: 0.5 });
    // Bowed mesh of the turning radar
    const bow = (r, z) => Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - 0.5) * 1.5; return [22 + 4 - Math.cos(a) * r + r * 0.72, 52 + Math.sin(a) * r, z]; });
    m.skin([bow(15, 101.4), bow(16, 105), bow(15, 108.6)], M.steel('steel:5.4', { px: 4, py: 3, rivets: false }), { closed: false, crease: 60 });
    for (const z of [101.4, 108.6]) m.pipe(bow(15.2, z), 0.6, S.house, { n: 4 });
    m.detail(() => { m.beam([22, 52, 102], [31, 52, 105], 0.7, 0.7, S.steelDark); m.box(29.6, 50.8, 104, 31.6, 53.2, 106, S.house); });
    m.anim('GAAIRC_B', { kind: 'spin', part: 'scanner', axis: [0, 0, 1], turnsPerSecond: 0.3 });

    m.group('yard', 0.7);
    banner(m, 7, 77, 3, 34, { w: 11, tall: 8, yaw: -1.2 });
    K.drums(m, 40, 73, DECK, [[4.6, 0, S.house], [4.6, -4.2]]);
    K.crate(m, 42.6, 3, DECK, 5, 5, 4.4);
    K.fusebox(m, '-y', 30, 5, 5);
    K.spotlight(m, 37, 6.4, 28.6, [1, 0.6, -0.7]); K.spotlight(m, 37, 73, 28.6, [1, -0.6, -0.7]);
    m.point('fire', 32, 70, 28).point('fire', 24, 54, 84).point('door', 40, 40, DECK);
    if (m.damaged) m.detail(() => { m.beam([106, 70, 4], [121, 76, 3.4], 5, 0.8, S.houseDark); m.cable([30, 52, 78], [36, 60, 27], 8, 0.4, S.black, { sway: 0.5 }); });
    for (const hole of [[34, 70, 24, 11], [28, 56, 86, 8], [80, 60, 4, 8], [114, 74, 4, 8], [8, 24, 22, 8]]) m.hole(...hole);
}

// ---------------------------------------------------------------- radar station
export function radarStation(m) {
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.group('hall', 0.1);
    const pane = (a, w = 6) => ({ a, z: 11, w, h: 7 });
    block(m, 7, 7, 3, 73, 50, 24, wall, { '-x': [pane(12), pane(23), pane(36)], '-y': [12, 24, 36, 58].map((a) => pane(a)), '+x': [pane(12), pane(23), pane(36)], '+y': [pane(12), pane(24), pane(62)] });
    K.door(m, '+y', 40, 50, 3, 7, 10.5);
    canopy(m, '+y', 38, 50, 16.4, 11, 6);
    K.shutter(m, '-y', 46, 7, 3, 9, 11);
    m.detail(() => { m.box(38, 52, 3, 49, 58, 3.8, S.concrete); });
    for (const [side, x, y] of [['-x', 7, 9], ['-x', 7, 48], ['+x', 73, 48], ['-y', 70, 7]]) K.downpipe(m, side, x, y, 3, 23);
    K.ladder(m, '+x', 73, 30.4, 3, 26);
    cooler(m, 60, 11, 24, 9, 7, 5, 1.2); cooler(m, 60, 21, 24, 9, 7, 5, 0.9);
    K.vent(m, 67, 42, 24, 2, 5); K.hatch(m, 58, 38, 24);
    K.duct(m, [[60, 34, 26.4], [50, 34, 26.4], [50, 30, 26.4]], 3.4, 3.4);

    m.group('tower', 0.35);
    m.prism(oct(32, 28, 17), 24, 30, S.concreteLight, { taper: 0.94 });
    m.prism(oct(32, 28, 13.4), 30, 52, M.bands(S.white, [[3, 8, S.house], [-4, -1.6, S.steelDark]]), { taper: 0.74, top: S.steelDark });
    for (let i = 0; i < 4; i++) { const a = TAU * (i / 4) + Math.PI / 4; m.beam([32 + 15 * Math.cos(a), 28 + 15 * Math.sin(a), 29], [32 + 9 * Math.cos(a), 28 + 9 * Math.sin(a), 53], 2.4, 2, S.steelLight); }
    m.cyl(32, 28, 52, 53.4, 14, 14, S.grille, { n: 14 });
    ringRail(m, 32, 28, 53.4, 13.6, { mat: S.yellow });
    m.cyl(32, 28, 53.4, 58, 6.4, 5.4, S.steelLight, { n: 12 });
    K.ladder(m, '+y', 30.4, 41, 24, 52, { cage: false });
    // Great bowed antenna, wide and low, with its horn on a boom and a counterweight behind
    m.part('antenna', { pivot: [32, 28, 58] });
    m.cyl(32, 28, 58, 60, 7, 7, S.house, { n: 12 });
    m.box(27, 23.6, 60, 37, 32.4, 66, S.steelDark, { bevel: 1 });
    const bow = (z, r, back = 0) => Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * 1.7; return [32 + 27 - Math.cos(a) * 32 + back - Math.abs(z - 73) * -0.1, 28 + Math.sin(a) * r, z]; });
    m.skin([bow(63, 29), bow(68, 32), bow(73, 33), bow(78, 32), bow(83, 29)], M.mesh('steel:5.6', { pitch: 4, py: 4 }), { closed: false, crease: 70 });
    for (const [z, r] of [[63, 29], [73, 33], [83, 29]]) m.pipe(bow(z, r, -0.7), z === 73 ? 0.9 : 1.1, z === 73 ? S.steelLight : S.house, { n: 5 });
    m.detail(() => { for (const i of [0, 2, 4, 6, 8, 10]) m.pipe([[63, 29], [68, 32], [73, 33], [78, 32], [83, 29]].map(([z, r]) => bow(z, r, -0.7)[i]), 0.6, S.steelLight, { n: 4 }); });
    for (const y of [-9, 9]) m.beam([29, 28 + y * 0.4, 63], [27.6, 28 + y, 73], 1.4, 1.4, S.steelDark);
    for (const s of [-1, 1]) m.beam([34, 28 + s * 3, 62], [57, 28 + s * 1, 72], 1, 1, S.steelDark);
    m.lathe(57, 28, [[2, 70], [2.8, 71], [2.8, 74], [1.2, 75]], S.house, { n: 8 });
    m.box(17, 24, 61, 27, 32, 65, S.concreteDark, { bevel: 0.8 });
    m.anim('GARADR_A', { kind: 'spin', part: 'antenna', axis: [0, 0, 1], turnsPerSecond: 0.16 });

    m.group('yard', 0.6);
    pylon(m, 64, 64, 3, 46, 7, 3, S.steelLight, { frames: 3 });
    for (const [z, a] of [[34, 0.6], [40, 3.4]]) K.dish(m, 64 + Math.cos(a) * 3.4, 64 + Math.sin(a) * 3.4, z, 4.4, a, 0.2);
    m.rod([64, 64, 46], [64, 64, 56], 0.6, S.pipeDark, { n: 5 });
    beacon(m, 'lamp0', 64, 64, 56, { r: 1.1, seconds: 1.8 });
    transformer(m, 7, 60, 3, { wires: [[16, 50, 20], [18, 50, 20]] });
    transformer(m, 18, 60, 3, { wires: [[20, 50, 20], [22, 50, 20]] });
    K.rail(m, [[5, 71], [30, 71], [30, 57]], 3, 5);
    K.tray(m, [[60, 60, 4], [60, 51, 4]]);
    K.crate(m, 42, 66, 3, 7, 7, 5.6);
    K.drums(m, 73, 74, 3, [[0, 0, S.house], [-4.4, 0.4]]);
    K.lamp(m, 38, 75, 3, 18, S.pipeDark, { side: '-y' });
    m.point('fire', 66, 44, 26).point('fire', 36, 32, 50).point('door', 43.5, 56, 3);
    for (const hole of [[68, 46, 22, 10], [38, 34, 46, 7], [10, 14, 20, 8], [30, 48, 12, 6]]) m.hole(...hole);
}

// ---------------------------------------------------------------- naval yard, standing in water: z = 0 is its level
export function navalYard(m) {
    const top = 7, low = -7, quay = M.concrete('stone:3.8', { px: 20, py: 7 }), deck = M.apron('stone:4.2', { slab: 20, density: 1 });
    m.group('base');
    for (const [x0, y0, x1, y1] of [[2, 2, 158, 26], [2, 26, 58, 100], [2, 100, 158, 158]]) m.box(x0, y0, low, x1, y1, top, quay, { top: deck, bevel: 0.8 });
    m.box(57, 25, top, 158, 27.4, top + 1, S.hazard); m.box(57, 98.6, top, 158, 101, top + 1, S.hazard);
    m.detail(() => {
        // Piles, tyres as fenders, ladders down to the water, mooring posts
        for (let x = 68; x < 156; x += 17) for (const y of [26.4, 99.6]) m.rod([x, y, low], [x, y, top + 0.4], 1.3, S.timber, { n: 6 });
        for (let y = 112; y < 156; y += 14) m.rod([158.6, y, low], [158.6, y, top + 1.4], 1.4, S.timber, { n: 6 });
        for (const x of [10, 40, 70, 100, 130]) m.rod([x, 158.6, low], [x, 158.6, top + 1.4], 1.4, S.timber, { n: 6 });
        for (let y = 20; y < 150; y += 26) m.rod([1.4, y, low], [1.4, y, top + 1.4], 1.4, S.timber, { n: 6 });
        for (const x of [76, 110, 144]) for (const [y, s] of [[26.6, 1], [99.4, -1]]) m.push().move(x, y + s * 0.6, 2.6).rotX(Math.PI / 2).torus(0, 0, 0, 2, 0.9, S.rubber, { n: 8, k: 5 }).pop();
        for (const [x, y] of [[90, 21], [124, 21], [152, 21], [90, 105], [152, 105]]) { m.cyl(x, y, top, top + 2.4, 1, 1, S.gun, { n: 8 }); m.box(x - 1.8, y - 0.5, top + 2, x + 1.8, y + 0.5, top + 3, S.gun); }
    });
    for (const x of [84, 134]) for (const [side, y] of [['+y', 26], ['-y', 100]]) K.ladder(m, side, x, y, low + 2, top, { cage: false });

    m.group('hall', 0.1);
    const face = M.bands(plate, [[3, 9, S.house], [-1.8, -0.6, S.steelDark]]), big = (a) => ({ a, z: 26, w: 12, h: 11, bars: [3, 2] });
    m.box(6, 8, top, 54, 108, 44, face, { top: S.steelDark, skip: '+x -x +y -y' });
    facade(m, '+x', 54, 8, 108, top, 44, face, [{ a: 32, z: top + 0.02, w: 62, h: 30, depth: 34, fill: S.dark, frame: S.steelDark, sill: false, bars: [1, 1] }]);
    facade(m, '-x', 6, 8, 108, top, 44, face, [14, 31, 48, 65, 82].map(big));
    facade(m, '-y', 8, 6, 54, top, 44, face, [big(12), big(36)]);
    facade(m, '+y', 108, 6, 54, top, 44, face, [big(12)]);
    archedRoof(m, 'y', 6, 54, 8, 108, 44, 17);
    for (const [y0, y1] of [[28, 32], [94, 98]]) m.box(52, y0, top, 57, y1, 42, S.white, { bevel: 0.8 });
    m.box(52, 28, 37, 57, 98, 43, S.white, { bevel: 0.8 });
    m.box(57, 32, 37.4, 57.6, 94, 40.4, S.hazard);
    for (const y of [27, 44, 61, 78]) buttress(m, '-x', 6, y, top, 40, 3, 3);
    m.group('slip', 0.2);
    // Bow of the next ship in the hall, on blocks, with lights above
    m.push().move(28, 63, 0);
    hull(m, [[-8, 15], [6, 14], [18, 8], [25, 0]], 9, 25, S.steel, S.steelLight, { water: S.primer, line: 0.34, wall: 1.4 });
    m.pop();
    m.detail(() => {
        for (const y of [52, 63, 74]) m.box(24, y - 2, top, 44, y + 2, 9.6, S.timber);
        for (const y of [38, 86]) { for (const x of [26, 38, 50]) m.box(x, y - 0.5, top, x + 1, y + 0.5, 30, S.yellow); for (const z of [15, 24]) m.box(24, y - 3, z, 53, y + 3, z + 0.8, S.wood); }
        for (const y of [44, 60, 76]) m.box(40, y, 35.4, 42, y + 8, 36.4, S.lamp);
    });

    m.group('gantry', 0.4);
    // Portal crane that runs on rails along the basin
    for (const y of [14, 112]) m.box(62, y - 0.8, top, 154, y + 0.8, top + 1, S.steel);
    m.part('portal', { pivot: [128, 63, top] });
    const card = M.truss('gold:4');
    for (const y of [14, 112]) {
        m.box(114, y - 2.4, top + 0.6, 142, y + 2.4, top + 5, S.steelDark, { bevel: 0.8 });
        for (const x of [118, 138]) m.beam([x, y, top + 4], [128 + (x - 128) * 0.45, y, 66], 3.4, 3.4, S.yellow);
        m.beam([121, y, 36], [135, y, 36], 2, 2, S.yellow);
        m.detail(() => { for (const x of [117, 123, 133, 139]) m.push().move(x, y, top + 1.6).rotX(Math.PI / 2).cyl(0, 0, -1.6, 1.6, 1.5, 1.5, S.gun, { n: 8 }).pop(); });
    }
    lattice(m, [124, 4, 70], [124, 124, 70], 5, S.yellow, { card }); lattice(m, [132, 4, 70], [132, 124, 70], 5, S.yellow, { card });
    m.box(119, 104, 60, 126, 112, 67, S.white, { bevel: 0.8, side: S.pane, front: S.pane, back: S.pane });
    m.box(121, 8, 72.6, 135, 118, 73.4, S.grille);
    K.rail(m, [[121.4, 8], [121.4, 118]], 73.4, 4); K.rail(m, [[134.6, 8], [134.6, 118]], 73.4, 4);
    m.box(121, 2, 66, 135, 8, 74, S.house, { bevel: 0.8 }); m.box(121, 118, 66, 135, 124, 74, S.house, { bevel: 0.8 });
    m.part('trolley', { parent: 'portal', pivot: [128, 80, 70] });
    m.box(122.6, 75, 73.4, 133.4, 85, 77, S.steelDark, { bevel: 0.6 });
    m.box(125, 77, 77, 131, 83, 80, S.house, { bevel: 0.6 });
    for (const [x, y] of [[126, 78], [130, 78], [126, 82], [130, 82]]) m.beam([x, y, 74], [128 + (x - 128) * 0.6, 80 + (y - 80) * 0.6, 52], 0.35, 0.35, S.black);
    m.box(125, 77.6, 48.6, 131, 82.4, 52, S.hazard);
    m.detail(() => m.pipe([[128, 80, 48.6], [128, 80, 46], [129.6, 80, 44.8], [128, 80, 43.6], [126.6, 80, 44.6]], 0.6, S.steelDark, { n: 5 }));
    m.part('gantry');
    m.anim('GAYARD_D', { kind: 'slide', part: 'trolley', way: [0, -36, 0], seconds: 9 });
    m.anim('GAYARD_D.1', { kind: 'slide', part: 'portal', way: [-44, 0, 0], seconds: 16 });

    m.group('tower', 0.45);
    m.prism(oct(26, 134, 13), top, 40, tallWall, { taper: 0.86 });
    m.prism(oct(26, 134, 11.4), 40, 43, S.house, { taper: 1.24 });
    m.prism(oct(26, 134, 13.4), 43, 52, M.glass('glass:3.4', { px: 5, py: 12, frame: 'cream:5.6', lit: 0.12 }), { taper: 1.1 });
    m.detail(() => { for (let i = 0; i < 8; i++) { const a = TAU * ((i + 0.5) / 8); m.beam([26 + 13.5 * Math.cos(a), 134 + 13.5 * Math.sin(a), 43], [26 + 14.9 * Math.cos(a), 134 + 14.9 * Math.sin(a), 52], 1.2, 1.2, S.white); } });
    m.prism(oct(26, 134, 16.6), 52, 55, S.white, { taper: 0.92, bevel: 0.8 });
    K.rail(m, [...oct(26, 134, 14), oct(26, 134, 14)[0]], 55, 3.6, S.white);
    K.antenna(m, 21, 129, 55, 20, { bars: 2, light: null });
    K.dish(m, 31, 138, 60, 4.6, 0.8, 0.4); m.rod([31, 138, 55], [31, 138, 60], 0.8, S.steelDark, { n: 6 });
    beacon(m, 'GAYARD_C', 21, 129, 75, { r: 1.2, seconds: 2 });
    K.door(m, '+x', 37.6, 131, top, 6, 10);
    K.ladder(m, '-x', 14.6, 132.6, top, 40);

    m.group('stores', 0.34);
    block(m, 50, 122, top, 88, 150, 22, M.bands(S.white, [[2, 5.4, S.house]]), { roof: S.roofDark, '+x': row(126, 146, 2, 7, 13, 5), '-x': row(126, 146, 2, 7, 13, 5) });
    K.shutter(m, '-y', 54, 122, top, 12, 10.6, S.house); K.shutter(m, '-y', 71, 122, top, 12, 10.6);
    K.door(m, '+y', 66, 150, top, 6, 10);
    cooler(m, 56, 130, 22, 9, 7, 5, 1.1);
    K.ventilator(m, null, 76, 132, 22, 2.8); K.skylight(m, 70, 138, 84, 146, 22);

    m.group('yard', 0.65);
    container(m, 98, 128, top, 24, S.house); container(m, 98, 137, top, 24, S.steel); container(m, 99, 132.6, top + 7.6, 22, S.house);
    container(m, 128, 138, top, 22, S.steel);
    K.crate(m, 98, 6, top, 8, 8, 6.4); K.crate(m, 108, 7, top, 6, 6, 5); K.crate(m, 132, 148, top, 7, 7, 5.6);
    K.drums(m, 146, 106, top, [[0, 0], [4, 1, S.house], [1, 4.4]]);
    m.detail(() => {
        // Anchor and chain, coils of rope, life buoys
        for (let i = 0; i < 6; i++) m.torus(70 + i * 2.6, 10 + (i % 2) * 0.6, top + 0.8, 1.4, 0.5, S.gun, { n: 6, k: 4 });
        m.beam([88, 6, top + 1], [88, 15, top + 1], 1.2, 1.2, S.gun); m.beam([84, 14.6, top + 1], [92, 14.6, top + 1], 1.2, 1.2, S.gun);
        for (const [x, y] of [[78, 20], [118, 104]]) for (const z of [0.6, 1.6]) m.torus(x, y, top + z, 2, 0.6, S.timber, { n: 8, k: 4 });
        m.push().move(66, 121.4, top + 5).rotX(Math.PI / 2).torus(2.6, 0, 0, 1.6, 0.6, M.paint('red:4.6'), { n: 8, k: 4 }).pop();
    });
    K.rail(m, [[60, 3.4], [156.6, 3.4]], top, 4.4, S.white); K.rail(m, [[60, 156.6], [156.6, 156.6], [156.6, 104]], top, 4.4, S.white); K.rail(m, [[156.6, 3.4], [156.6, 22]], top, 4.4, S.white);
    K.lamp(m, 62, 18, top, 24, S.pipeDark, { side: '+y', reach: 6 }); K.lamp(m, 62, 108, top, 24, S.pipeDark, { side: '-y', reach: 6 }); K.lamp(m, 150, 118, top, 24, S.pipeDark, { side: '-y', reach: 6 });
    beacon(m, 'GAYARD_C.1', 157, 24, top + 1, { mat: S.green, r: 1.5, seconds: 2 }); beacon(m, 'GAYARD_C.2', 157, 102, top + 1, { mat: S.red, r: 1.5, seconds: 2 });
    banner(m, 46, 152, top, 40, { w: 14, tall: 9, yaw: 0.6 });
    // Arm that welds ships lying in the basin
    m.group('welder', 0.6);
    m.box(135, 101.6, top, 143, 109, top + 6, S.house, { bevel: 0.8 });
    m.part('welderArm', { pivot: [139, 105, top + 6] });
    m.box(136.4, 102.6, top + 6, 141.6, 107.4, top + 10, S.yellow, { bevel: 0.7 });
    m.beam([139, 104, top + 9], [139, 98, top + 20], 2, 2.6, S.yellow); m.rod([137, 98, top + 20], [141, 98, top + 20], 1.7, S.steelDark, { n: 8 });
    m.beam([139, 98, top + 20], [139, 84, top + 13], 1.7, 2, S.yellow); m.rod([139, 84, top + 13.6], [139, 83, top + 9.6], 0.8, S.steelDark, { n: 6 });
    m.point('spark', 139, 82.8, top + 9);
    m.anim('GAYARD_S2', { kind: 'swing', part: 'welderArm', axis: [0, 0, 1], angle: 0.5, seconds: 4 });
    m.part('yard');
    m.point('fire', 48, 96, 50).point('fire', 28, 128, 48).point('door', 60, 63, 0);
    for (const hole of [[50, 98, 48, 13], [84, 128, 20, 9], [36, 130, 34, 7], [100, 12, 6, 8], [8, 36, 34, 10]]) m.hole(...hole);
}
export { S, curtain, gangway, ribbedLight };
