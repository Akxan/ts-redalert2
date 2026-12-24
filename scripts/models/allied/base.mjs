// Heart of an Allied base: construction yard, power plant, barracks.
import { cutRect, circle } from '../lib/Model.mjs';
import { oct } from '../lib/parts.mjs';
import { K, M, S, TAU, alongJib, archedRoof, banner, beacon, block, buttress, canopy, container, cooler, deckPlate, facade, forklift, frames, gangway, glazing, plate, row, tallWall, towerCrane, transformer, turn, wall } from './common.mjs';

// ---------------------------------------------------------------- construction yard
export function constructionYard(m) {
    const cx = 114, cy = 108;
    m.group('base');
    K.plinth(m, 2, 2, 158, 158, 3);
    m.detail(() => {
        for (const [x, y] of [[146, 60], [60, 150], [148, 150]]) m.box(x, y, 3, x + 8, y + 4, 3.3, S.grille);
        for (const [x, y] of [[155, 84], [155, 108], [155, 132], [90, 155], [114, 155], [138, 155]]) K.bollard(m, x, y, 3, 4.4);
    });

    m.group('hall', 0.05);
    const big = (a) => ({ a, z: 13, w: 9, h: 10 });
    block(m, 8, 8, 3, 92, 80, 31, wall, {
        parapet: false, roof: S.steelDark,
        '-x': [15, 28, 54].map(big), '-y': [16, 62, 75].map(big),
        '+y': [big(14), { a: 30, z: 13, w: 24, h: 10, bars: [4, 2] }, big(62)],
    });
    K.ledge(m, 8, 8, 92, 80, 31, 2, 1.2, S.concreteLight);
    archedRoof(m, 'y', 11, 89, 8.4, 79.6, 33, 17);
    m.extrude('y', [[43, 48], [57, 48], [57, 53.6], [50, 56.6], [43, 53.6]], 16, 72, S.steelDark, { sides: [S.steelDark, S.louvre, S.steelLight, S.steelLight, S.louvre] });
    m.detail(() => { for (const y of [20, 36, 52, 68]) m.box(42.4, y, 48, 57.6, y + 1.2, 54.4, S.steelLight); });
    for (const [side, x, y] of [['-x', 8, 22], ['-y', 50, 8], ['+y', 58, 80]]) K.downpipe(m, side, x, y, 3, 31);
    for (const x of [9.4, 90.6]) K.gutter(m, [x, 9, 34.4], [x, 79, 34.4], S.pipe, 1);
    for (const y of [10, 38, 66]) buttress(m, '-x', 8, y, 3, 28, 5, 4);
    K.ladder(m, '-y', 38, 8, 3, 34, { cage: false });
    K.shutter(m, '+x', 92, 57, 3, 19, 20, S.steel);
    m.box(92, 55, 26, 94, 78, 30, S.house, { bevel: 0.6 });
    K.door(m, '-y', 48, 8, 3, 6, 10);
    K.fusebox(m, '+y', 84, 80, 7);
    m.point('door', 96, 66.5, 3).point('fire', 70, 78, 36).point('fire', 26, 40, 44).point('steam', 50, 24, 57);

    m.group('office', 0.3);
    block(m, 98, 8, 3, 152, 50, 31, tallWall, {
        '+x': row(13, 45, 4, 6, 12, 6), '-y': [...row(104, 146, 5, 6, 12, 6)],
        '+y': [...row(120, 148, 3, 7, 12, 6)],
    });
    m.box(92, 14, 3, 98, 46, 24, M.bands(plate, [[2, 6.4, S.house]]), { top: S.roof });
    K.door(m, '+y', 104, 50, 3, 7, 10.5);
    canopy(m, '+y', 102, 50, 17, 11, 6);
    m.group('dish', 0.5);
    m.lathe(118, 26, [[8, 31], [8, 33], [6, 35], [5, 39]], S.steelLight, { n: 12 });
    m.part('radar', { pivot: [118, 26, 39] });
    m.box(114, 23, 39, 122, 29, 43, S.steelDark, { bevel: 0.8 });
    K.dish(m, 118, 26, 45, 13, 0.7, 0.62);
    m.anim('radar', { kind: 'swing', part: 'radar', axis: [0, 0, 1], angle: 0.8, seconds: 14 });
    m.group('roofs', 0.55);
    K.antenna(m, 144, 16, 31, 28, { bars: 3, guys: 5 });
    K.antenna(m, 104, 44, 31, 15, { bars: 1 });
    cooler(m, 133, 32, 31, 10, 8, 5.4, 1.2);
    cooler(m, 120, 40, 31, 9, 7, 5, 0.9);
    K.vent(m, 147, 44, 31, 2, 5);
    K.hatch(m, 131, 14, 31);
    K.duct(m, [[140, 40, 33.4], [140, 47, 33.4], [140, 52, 33.4], [140, 52, 20]], 3.6, 3.6);
    K.downpipe(m, '+x', 152, 11, 3, 31);
    K.downpipe(m, '-y', 100, 8, 3, 31);
    K.spotlight(m, 151, 49, 33.6, [0.4, 1, -0.7]);

    m.group('yard', 0.42);
    m.prism(oct(cx, cy, 40, 16), 3, 4.6, S.hazard, { top: S.hazard });
    m.prism(oct(cx, cy, 36.6, 16), 4.6, 5.6, S.steelDark, { top: deckPlate });
    m.prism(oct(cx, cy, 14, 12), 5.6, 6.6, S.house, { top: S.grille });
    // Rails that carry finished parts from the hall onto the plate
    for (const y of [61, 72]) m.box(94, y, 3, 114, y + 1.4, 4.6, S.steel);
    frames(m, 'GACNST_A', 3, 0.9, (k) => {
        for (let i = k; i < 12; i += 3) { const [x, y] = turn(cx, cy, 38.4, (TAU * i) / 12); m.detail(() => m.ball(x, y, 5.4, 1.3, S.amber, { n: 6, rows: 4 })); }
    });
    m.detail(() => { for (let i = 0; i < 12; i++) { const [x, y] = turn(cx, cy, 38.4, (TAU * i) / 12); m.cyl(x, y, 4.6, 5.4, 1.3, 1.1, S.steelDark, { n: 6 }); } });
    // Half finished wall frame on the plate
    m.push().move(cx + 4, cy + 10, 5.6).rotZ(0.4);
    m.box(-14, -0.4, 1.4, -6, 0.6, 7.6, S.house); m.box(-4, -0.4, 1.4, 4, 0.6, 7.6, S.cream);
    m.detail(() => {
        for (const x of [-15, -5, 5, 15]) m.box(x - 0.8, -0.8, 0, x + 0.8, 0.8, 16, S.primer);
        for (const z of [0, 7.6, 15.2]) m.box(-15.8, -0.9, z, 15.8, 0.9, z + 1.4, S.primer);
        for (const x of [-11, 11]) m.beam([x, 0, 14], [x, 9, 0], 0.7, 0.7, S.yellow);
    });
    m.pop();

    m.group('crane', 0.2);
    const yaw = 0.35;
    towerCrane(m, 'jib', 69, 92, 3, yaw, { h: 60, len: 56, drop: 26, out: 0.86, load: (q) => {
        q.box(-7, -1, -7, 7, 1, 0, S.cream); q.box(-7.2, -1.2, -3, 7.2, 1.2, -1.6, S.house);
        q.detail(() => { for (const s of [-6, 6]) q.beam([0, 0, 5], [s, 0, 0], 0.3, 0.3, S.black); });
    } });
    m.anim('GACNST_B', { kind: 'swing', part: 'jib', axis: [0, 0, 1], angle: 0.42, seconds: 9 });
    m.anim('GACNST_B.hook', { kind: 'slide', part: 'jibHook', way: alongJib(yaw, -22), seconds: 7 });

    m.group('workshop', 0.36);
    block(m, 8, 92, 3, 56, 122, 18, wall, { roof: S.roofDark, '-x': row(96, 118, 2, 7, 8.4, 5.4), '+x': [], '+y': row(12, 34, 2, 8, 8.4, 5.4) });
    K.shutter(m, '+x', 56, 95, 3, 11, 11);
    K.shutter(m, '+x', 56, 109, 3, 11, 11, S.house);
    K.door(m, '+y', 44, 122, 3, 5, 9.4);
    K.aircon(m, 14, 98, 18, 9, 7, 5);
    K.ventilator(m, null, 32, 100, 18, 2.8);
    K.ventilator(m, null, 40, 100, 18, 2.8);
    K.skylight(m, 28, 108, 48, 116, 18);
    K.downpipe(m, '-x', 8, 94, 3, 18);
    K.tools(m, '+y', 30, 122, 6);
    K.tank(m, 18, 138, 3, 7.4, 17, S.steelLight, S.house, { n: 12, ladder: '+y' });
    K.run(m, [[25, 137, 6], [34, 137, 6], [34, 122, 6]], 1.1, S.copper, { n: 6 });
    K.valve(m, 34, 130, 6, 1.1);

    m.group('stores', 0.6);
    m.detail(() => {
        for (let i = 0; i < 3; i++) m.box(60, 134 + i * 3.2, 4, 92, 136.4 + i * 3.2, 6.4, i === 1 ? S.primer : S.steel);
        for (let i = 0; i < 2; i++) m.box(61, 135.6 + i * 3.2, 6.8, 90, 138 + i * 3.2, 9.2, S.primer);
        for (const x of [64, 86]) m.box(x, 132, 3, x + 2, 145, 4, S.timber);
        for (const [y, z] of [[147, 5], [151, 5], [149, 8.4]]) m.rod([62, y, z], [86, y, z], 1.9, S.steelLight, { n: 8, top: S.dark, bottom: S.dark });
    });
    container(m, 126, 149, 3, 22, S.house);
    m.detail(() => {
        K.pallet(m, 141, 58, 3, 11, 9);
        K.crate(m, 142, 59, 4.3, 5, 6, 5); K.crate(m, 147, 60, 4.3, 4.4, 4.4, 4.4);
        K.crate(m, 6, 146, 3, 8, 8, 6.4);
        K.drums(m, 134, 60, 3, [[0, 0, S.house]]);
        forklift(m, 104, 63, 3, 0.2, (q) => q.box(5, -2.6, 0.9, 9.4, 2.6, 4.8, S.wood));
        K.sign(m, '+x', 154, 60, 3, 11, 5, S.house, { post: 5 });
    });
    K.lamp(m, 154, 152, 3, 22, S.pipeDark, { side: '-x', reach: 6 });
    K.lamp(m, 62, 128, 3, 22, S.pipeDark, { side: '+x', reach: 6 });
    banner(m, 96, 54, 3, 44);
    if (m.damaged) m.detail(() => { m.cable([140, 52, 24], [152, 40, 14], 7, 0.4, S.black, { sway: 0.5 }); m.beam([60, 80, 4], [74, 90, 16], 1.4, 1.4, S.primer); });
    for (const hole of [[84, 74, 40, 14], [128, 48, 26, 9], [52, 122, 14, 7], [18, 10, 30, 10]]) m.hole(...hole);
}

// ---------------------------------------------------------------- power plant
export function powerPlant(m) {
    m.group('base');
    K.plinth(m, 1, 1, 79, 79, 3);
    m.detail(() => {
        for (const [x, y] of [[4, 73], [71, 40]]) m.box(x, y, 3, x + 5, y + 3, 3.3, S.grille);
        for (const y of [10, 38, 62]) K.bollard(m, 76.4, y, 3, 4);
    });

    m.group('hall', 0.08);
    const window = (a, w = 7) => ({ a, z: 13, w, h: 8 });
    block(m, 7, 8, 3, 50, 70, 29, wall, { '+x': [28, 38, 48, 58].map((a) => window(a)), '-x': [15, 26, 46, 57].map((a) => window(a)), '-y': [window(35, 9)] });
    K.door(m, '+x', 50, 14, 3, 7, 10);
    canopy(m, '+x', 50, 12, 16.4, 11, 5);
    K.shutter(m, '-y', 12, 8, 3, 16, 14, S.steel);
    glazing(m, '+y', 14, 70, 5.4, 29, 16, 4, 2);
    for (const [side, x, y] of [['+x', 50, 24], ['-x', 7, 41], ['-x', 7, 9.4]]) K.downpipe(m, side, x, y, 3, 28);
    K.ladder(m, '-x', 7, 34, 3, 31);
    K.fusebox(m, '-y', 30, 8, 6);
    cooler(m, 10, 11, 29, 10, 8, 5.4, 1.2);
    cooler(m, 23, 11, 29, 10, 8, 5.4, 0.9);
    K.vent(m, 43, 14, 29, 2, 5);
    K.hatch(m, 41, 60, 29);

    m.group('turbine', 0.3);
    for (const y of [32, 46, 60]) m.extrude('y', [[18, 29], [40, 29], [38, 34], [20, 34]], y - 2.4, y + 2.4, S.steelDark, { bevel: 0.6 });
    m.push().move(29, 24, 40).rotX(-Math.PI / 2);
    m.lathe(0, 0, [[4, 0], [8.4, 3], [9.4, 8], [9.4, 33], [10.8, 34], [10.8, 40], [10.2, 41.4], [8.8, 41.4], [8.6, 34]], S.steelLight, { n: 20, open: true, bands: [S.steelDark, S.steelDark, M.steel('white:5', { px: 10, py: 8 }), S.house, S.house, S.houseLight, S.steelDark, S.dark] });
    m.poly(circle(0, 0, 8.6, 20).map(([x, y]) => [x, y, 34.4]), [0, 0, 1], S.dark);
    m.detail(() => {
        for (const z of [12, 20, 28]) m.lathe(0, 0, [[9.4, z - 0.5], [10, z], [10, z + 0.8], [9.4, z + 1.3]], S.steelDark, { n: 20, open: true, bottom: null });
        // Oil line along the casing with its valve
        m.pipe([[7.4, 6.4, 10], [7.8, 6.8, 13], [7.8, 6.8, 30]], 0.7, S.copper, { n: 5 });
    });
    m.pop();
    m.part('rotor', { pivot: [29, 62, 40] });
    m.push().move(29, 62, 40).rotX(-Math.PI / 2);
    for (let i = 0; i < 9; i++) m.push().rotZ((i * TAU) / 9).poly([[1.6, -0.6, 0.3], [8.3, -1.9, 1], [8.3, 1.7, -0.6], [1.6, 0.8, -0.3]], [0, 0.35, 1], S.chrome).pop();
    m.lathe(0, 0, [[2.6, -0.6], [2.4, 1], [1.2, 2.6], [0, 3]], S.house, { n: 10, smooth: true, open: true });
    m.pop();
    m.anim('GAPOWR_A', { kind: 'spin', part: 'rotor', axis: [0, 1, 0], turnsPerSecond: 0.5 });

    m.group('stacks', 0.5);
    for (const y of [22, 51]) {
        m.prism(cutRect(53, y - 11, 75, y + 11, 5), 3, 9, S.concreteDark, { bevel: 1 });
        K.chimney(m, 64, y, 9, 62, 9, { mat: S.concreteLight, rings: 2, hoops: 2, n: 16, ladder: y === 22 ? '-y' : '+y' });
        m.point('chimney', 64, y, 63);
    }
    beacon(m, 'lamp0', 71.6, 22, 62.4, { r: 1, seconds: 2 });
    beacon(m, 'lamp1', 71.6, 51, 62.4, { r: 1, seconds: 2, offset: 0.5 });
    gangway(m, [64, 29, 36], [64, 44, 36], 8);
    for (const y of [22, 51]) K.run(m, [[50, y, 22], [56, y, 22]], 2.6);
    K.run(m, [[50, 34, 8], [57, 34, 8], [57, 39, 8], [50, 39, 8]], 1.2, S.copper, { n: 6 });
    K.valve(m, 57, 36.5, 8, 1.2, [1, 0, 0]);

    m.group('yard', 0.65);
    transformer(m, 54, 66, 3, { wires: [[50, 64.6, 24], [50, 66.4, 24]] });
    transformer(m, 65, 66, 3, { wires: [[59, 70, 14], [61, 70, 14]] });
    K.rail(m, [[52.4, 77.4], [76.4, 77.4], [76.4, 64.6]], 3, 5, S.yellow);
    m.detail(() => { K.crate(m, 53, 5, 3, 6, 6, 5); K.drums(m, 70, 5, 3, [[0, 0, S.house], [4.4, 0.6]]); });
    K.lamp(m, 4, 4, 3, 16, S.pipeDark, { side: '+x' });
    m.point('fire', 46, 64, 29).point('fire', 20, 71, 14).point('door', 54, 17.5, 3);
    for (const hole of [[48, 66, 27, 13], [64, 51, 60, 9], [18, 72, 13, 7], [9, 20, 24, 8]]) m.hole(...hole);
}

// ---------------------------------------------------------------- barracks
export function barracks(m) {
    const brick = M.bands(M.plaster('cream:5'), [[0, 3.4, S.concreteDark], [-2.4, -1, S.house]]), shingles = M.tiles('steel:3.4', { pitch: 3, tw: 4, kind: 'metal' }), glass = { frame: S.white, bars: [2, 2] };
    m.group('base');
    m.box(2, 2, 0, 118, 78, 2.4, S.slab, { bevel: 0.8 });
    m.box(12, 46, 2.4, 92, 74, 2.8, M.paint('sand:4', { grain: 0.4, spread: 2, density: 1 }));
    m.detail(() => { m.box(11, 45, 2.4, 93, 46, 3.2, S.timber); m.box(11, 74, 2.4, 93, 75, 3.2, S.timber); m.box(11, 46, 2.4, 12, 74, 3.2, S.timber); m.box(92, 46, 2.4, 93, 74, 3.2, S.timber); });

    m.group('house', 0.08);
    m.box(10, 8, 2.4, 92, 38, 19, brick, { top: S.steelDark, skip: '+x -x +y -y' });
    const panes = (list) => list.map((a) => ({ a, z: 8, w: 5.6, h: 6.6, ...glass }));
    facade(m, '+y', 38, 10, 92, 2.4, 19, brick, panes([14, 23, 32, 66, 75, 84]));
    facade(m, '-y', 8, 10, 92, 2.4, 19, brick, panes([14, 24, 34, 44, 64, 74, 84]));
    facade(m, '-x', 10, 8, 38, 2.4, 19, brick, panes([12, 28]));
    facade(m, '+x', 92, 8, 38, 2.4, 19, brick, []);
    m.gable(10, 8, 92, 38, 19, 14, 'x', shingles, brick, 3, 1.6);
    for (const x of [26, 50, 74]) m.box(x, 21.4, 32.6, x + 3, 24.6, 35.4, S.house, { bevel: 0.5 });
    m.detail(() => m.extrude('x', [[21, 33], [25, 33], [25, 34.6], [23, 35.6], [21, 34.6]], 7, 95, S.steelDark));
    // Dormers bring light under the roof on both sides
    for (const [y, side, s] of [[33, '+y', 1], [13, '-y', -1]]) for (const x of [20, 72]) {
        m.box(x, y - 6 * (s > 0 ? 1 : 0), 21, x + 9, y + 6 * (s > 0 ? 0 : 1), 29, S.house, { top: S.steelDark });
        K.window(m, side, x + 1.6, y, 22.6, 5.8, 4.6);
        m.gable(x, y - 7 * (s > 0 ? 1 : 0), x + 9, y + 7 * (s > 0 ? 0 : 1), 29, 3.4, 'y', S.steelDark, S.house, 0.8, 0.8);
    }
    K.gutter(m, [8, 41, 17.4], [94, 41, 17.4]);
    K.gutter(m, [8, 5, 17.4], [94, 5, 17.4]);
    for (const [side, x, y] of [['+y', 12, 38], ['+y', 90, 38], ['-y', 12, 8], ['-y', 56, 8]]) K.downpipe(m, side, x, y, 2.4, 17);
    m.box(60, 12, 24, 67, 18, 41, S.brick, { top: S.concreteDark });
    for (const x of [61.6, 64.4]) m.cyl(x + 0.4, 15, 41, 43.4, 1.1, 0.9, S.steelDark, { n: 8, top: S.dark });
    m.point('chimney', 63.5, 15, 44);
    // Porch
    m.box(42, 38, 2.4, 60, 47, 17, brick, { top: S.house, skip: '+y' });
    facade(m, '+y', 47, 42, 60, 2.4, 17, brick, []);
    m.gable(42, 38, 60, 47, 17, 7, 'y', S.house, S.cream, 1.6, 1.2);
    K.emblem(m, 51, 42, 17, 0.1);
    K.door(m, '+y', 46.6, 47, 2.4, 8.8, 10.5, S.house, { frame: S.white });
    m.detail(() => { m.box(46, 47, 2.4, 56, 52, 3.2, S.concrete); m.push().move(51, 47.2, 19.6).rotX(-Math.PI / 2).lathe(0, 0, [[2.4, 0], [2.4, 0.7], [1.6, 0.9]], S.yellow, { n: 10 }).pop(); });
    K.door(m, '-y', 54.6, 8, 2.4, 6, 10);
    K.fusebox(m, '-y', 36.6, 8, 5);
    m.point('door', 51, 54, 2.4);

    m.group('tower', 0.35);
    const shaft = M.bands(plate, [[2.4, 7, S.house], [-1.6, 0, S.steelDark]]), slit = (a) => [{ a, z: 14, w: 4, h: 7 }, { a, z: 27, w: 4, h: 7 }];
    m.box(94, 10, 2.4, 114, 34, 40, shaft, { skip: '+x -x +y -y' });
    facade(m, '+x', 114, 10, 34, 2.4, 40, shaft, [...slit(14), ...slit(26)]);
    facade(m, '-x', 94, 10, 34, 2.4, 40, shaft, [{ a: 20, z: 27, w: 4, h: 7 }]);
    facade(m, '+y', 34, 94, 114, 2.4, 40, shaft, slit(102));
    facade(m, '-y', 10, 94, 114, 2.4, 40, shaft, slit(102));
    m.box(91, 7, 40, 117, 37, 42, S.concreteLight, { bevel: 0.6 });
    K.rail(m, [[91.6, 7.6], [116.4, 7.6], [116.4, 36.4], [91.6, 36.4], [91.6, 7.6]], 42, 4, S.white, { gap: 5 });
    m.box(95, 11, 42, 113, 33, 51, S.steelDark, { side: M.glass('glass:3.2', { px: 7, py: 9 }), front: M.glass('glass:3.2', { px: 6, py: 9 }), back: M.glass('glass:3.2', { px: 6, py: 9 }) });
    m.detail(() => { for (const [x, y] of [[95, 11], [113, 11], [95, 33], [113, 33], [104, 33], [104, 11]]) m.box(x - 0.7, y - 0.7, 42, x + 0.7, y + 0.7, 51, S.white); });
    m.hip(93, 9, 115, 35, 51, 9, S.house, 2);
    m.ball(104, 22, 60.8, 1.4, S.yellow, { n: 8, rows: 5 });
    K.antenna(m, 109, 14, 52, 15, { bars: 1 });
    K.spotlight(m, 116, 35.6, 42, [0.6, 1, -0.9], 1.7);
    K.ladder(m, '-x', 94, 13, 2.4, 40);
    K.downpipe(m, '+y', 96.4, 34, 2.4, 40);

    m.group('yard', 0.5);
    banner(m, 104, 48, 2.4, 52, { w: 20, tall: 12, yaw: 2.7 });
    m.part('searchlight', { parent: 'yard', pivot: [108, 72, 20] });
    m.box(106.6, 70.6, 20, 109.4, 73.4, 21.4, S.steelDark);
    m.rod([108, 72.4, 22.6], [105.4, 75, 21.4], 1.5, S.steelDark, { n: 8, r1: 1.9 });
    m.along([105.2, 75.2, 21.3], [104.6, 75.8, 21], () => m.poly(circle(0, 0, 1.6, 8).map(([a, b]) => [a, b, 0]), [0, 0, 1], S.lamp));
    m.part('yard');
    m.anim('GAPILE_A', { kind: 'swing', part: 'searchlight', axis: [0, 0, 1], angle: 0.6, seconds: 8 });
    m.mast(108, 72, 2.4, 20, 4, 2.4, S.steelDark, { r: 0.45, bays: 3 });
    K.sandbags(m, [[14, 77], [38, 77]], 2.4, 2);
    K.sandbags(m, [[66, 77], [96, 77]], 2.4, 2);
    K.sandbags(m, [[115, 44], [115, 66]], 2.4, 2);
    // Drill ground: straw men on a rack, targets, hurdles
    for (const x of [64, 74, 84]) {
        m.box(x + 2.4, 57.6, 2.8, x + 3.6, 58.8, 13, S.timber);
        m.lathe(x + 3, 58.2, [[1.7, 6.4], [2.3, 8.4], [2.1, 11.4], [1, 12.4]], S.sack, { n: 7 });
        m.ball(x + 3, 58.2, 14, 1.6, S.sack, { n: 7, rows: 4 });
        m.detail(() => { m.beam([x - 0.4, 58.2, 11], [x + 6.4, 58.2, 11], 1, 1, S.timber); m.lathe(x + 3, 58.2, [[1.8, 14.6], [1.6, 15.4], [0, 16]], S.house, { n: 7, open: true }); });
    }
    for (const x of [20, 32, 44]) { m.box(x, 60, 2.8, x + 0.8, 60.8, 8, S.timber); m.box(x + 7.2, 60, 2.8, x + 8, 60.8, 8, S.timber); m.box(x - 0.4, 59.8, 7, x + 8.4, 61, 8, S.wood); }
    m.detail(() => { for (const x of [22, 34]) { m.box(x, 69, 2.8, x + 6, 69.8, 8.4, S.white); m.push().move(x + 3, 69.9, 5.6).rotX(-Math.PI / 2).cyl(0, 0, 0, 0.15, 2, 2, M.flat('red:4'), { n: 8 }).pop(); } });
    m.detail(() => {
        K.crate(m, 97, 40, 2.4, 7, 7, 5.6); K.crate(m, 98, 41, 8, 5, 5, 4.4);
        K.crate(m, 4, 48, 2.4, 6, 8, 5.6, S.house, S.steelDark);
        K.drums(m, 6, 62, 2.4, [[0, 0], [0.6, 4.2, S.house]]);
    });
    K.lamp(m, 7, 74, 2.4, 19, S.pipeDark, { side: '-y' });
    K.hydrant(m, 114, 40, 2.4);
    m.point('fire', 86, 30, 26).point('fire', 104, 30, 46);
    if (m.damaged) m.detail(() => m.cable([92, 24, 30], [94, 30, 12], 5, 0.4, S.black, { sway: 0.5 }));
    for (const hole of [[86, 36, 24, 12], [106, 34, 46, 9], [28, 38, 14, 7], [12, 14, 22, 9], [58, 9, 24, 7]]) m.hole(...hole);
}
