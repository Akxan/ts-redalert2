// Allied industry: refinery, war factory, ore purifier, service depot.
import { hash } from '../lib/noise.mjs';
import { boulder, oct, pylon } from '../lib/parts.mjs';
import { K, M, S, TAU, archedRoof, beacon, block, buttress, canopy, container, cooler, curtain, facade, facing, frames, glazing, plate, ringRail, row, shell, tallWall, transformer, turn, wall } from './common.mjs';

const ore = M.paint('gold:4.6', { grain: 0.5, spread: 3, kind: 'none' }), oreLight = M.paint('gold:6', { grain: 0.3, spread: 3, kind: 'none' });
const marked = (paint, props = {}) => M.apron('stone:3', { density: 1, mark: paint, ...props });
// Heap of ore lumps on a plane.
function heap(m, x0, y0, x1, y1, z, n, seed = 1, size = 1.6) {
    m.oneSided(() => { for (let i = 0; i < n; i++) boulder(m, x0 + hash(i, 1, seed) * (x1 - x0), y0 + hash(i, 2, seed) * (y1 - y0), z, size * (0.7 + hash(i, 3, seed) * 0.8), { seed: i + seed, mat: i % 3 ? ore : oreLight, n: 5, high: 1 }); });
}

// ---------------------------------------------------------------- refinery
export function refinery(m) {
    m.group('base');
    K.plinth(m, 2, 2, 118, 118, 3);
    m.box(118, 30, 0, 158, 92, 0.8, marked((s, t, w, h) => ((Math.abs(t - 9) < 0.8 || Math.abs(t - h + 9) < 0.8) && s % 8 < 5.4 ? 'gold:4.6' : null)));
    m.detail(() => {
        for (const y of [30, 92]) for (const x of [124, 140, 156]) K.bollard(m, x, y, 0.8, 4);
        m.box(118, 40, 0.8, 121, 82, 1.4, S.hazard);
        for (const [x, y] of [[92, 88], [72, 6]]) m.box(x, y, 3, x + 7, y + 4, 3.3, S.grille);
    });

    m.group('hall', 0.08);
    const pane = (a, w = 7) => ({ a, z: 14, w, h: 9, bars: [2, 2] });
    block(m, 8, 8, 3, 70, 60, 33, tallWall, { '-x': [13, 24, 42, 52].map((a) => pane(a, 6)), '-y': [pane(14), pane(26), pane(54)], '+x': [pane(13), pane(25)] });
    glazing(m, '+y', 13, 60, 8, 34, 17, 5, 2);
    K.door(m, '+y', 56, 60, 3, 7, 10.5);
    canopy(m, '+y', 54, 60, 16.4, 11, 5);
    K.door(m, '-y', 42, 8, 3, 6, 10);
    for (const y of [20, 36]) buttress(m, '-x', 8, y - 2, 3, 29, 4, 4);
    for (const [side, x, y] of [['-x', 8, 11], ['+y', 11, 60], ['-y', 68, 8]]) K.downpipe(m, side, x, y, 3, 32);
    K.ladder(m, '-y', 36, 8, 3, 35, { cage: false });
    block(m, 13, 13, 33, 41, 35, 45, M.bands(S.white, [[2.4, 5.4, S.house]]), { roof: S.roofDark, '+y': row(16, 38, 3, 5, 38.8, 4), '+x': row(16, 32, 2, 5, 38.8, 4) });
    cooler(m, 18, 18, 45, 10, 8, 5.4, 1.1);
    cooler(m, 46, 13, 33, 10, 8, 5.4, 0.8);
    for (const x of [48, 57]) { K.vent(m, x, 28, 33, 2.4, 6); m.point('steam', x, 28, 40); }
    K.duct(m, [[41, 28, 37], [46, 28, 37], [46, 40, 37], [20, 40, 37], [20, 46, 37]], 4, 4);
    K.skylight(m, 26, 46, 44, 55, 33, 3);
    K.hatch(m, 58, 48, 33);

    m.group('dock', 0.3);
    const bay = M.bands(S.white, [[-5.4, -1.6, S.house], [2, 5, S.steelDark]]);
    m.box(74, 38, 3, 112, 84, 27, bay, { top: S.steelDark, skip: '+x' });
    facade(m, '+x', 112, 38, 84, 3, 27, bay, [{ a: 44, z: 3.6, w: 34, h: 16.4, depth: 20, fill: S.louvreDark, frame: S.steelDark, sill: false, bars: [1, 1] }]);
    for (const y of [41, 78]) m.box(112, y, 3, 114.4, y + 3, 21.6, S.hazard);
    m.box(112, 41, 20, 114.4, 81, 23, S.hazard);
    // Belt that carries the ore into the tower
    m.extrude('y', [[92, 4], [112, 4], [112, 5.4], [92, 13]], 52, 70, M.ribbed('ink:5', { pitch: 3, dir: 1, kind: 'none' }));
    for (const y of [51, 70]) m.box(92.4, y, 4, 112, y + 1, 7, S.yellow);
    m.detail(() => { heap(m, 97, 54, 110, 68, 7, 6, 3, 1.8); for (const y of [48, 61, 74]) m.box(93, y - 2, 18.6, 111, y + 2, 19.6, S.lamp); });
    m.box(79, 42, 27, 107, 80, 45, S.white, { top: S.steelDark, bevel: 1.4 });
    for (const side of ['+x', '-x', '+y', '-y']) {
        const y = side[1] === 'y', w = y ? 24 : 34;
        glazing(m, side, y ? 81 : side === '+x' ? 107 : 79, y ? (side === '+y' ? 80 : 42) : 44, 31.4, w, 8, y ? 4 : 5, 1, { out: 1.2, glass: M.glass('glass:3.2', { px: 6, py: 9 }) });
    }
    m.box(78, 41, 41.4, 108, 81, 44, S.house, { bevel: 0.6 });
    m.prism([[84, 48], [102, 48], [102, 74], [84, 74]], 45, 52.6, S.steelDark, { taper: 1.26, top: ore });
    m.prism([[82.6, 45.6], [103.4, 45.6], [103.4, 76.4], [82.6, 76.4]], 52.4, 54, S.house, { taper: 1.14, open: true });
    m.detail(() => { heap(m, 86, 50, 100, 72, 52, 7, 7, 2.6); K.rail(m, [[79.6, 42.6], [106.4, 42.6], [106.4, 46]], 45, 4); K.rail(m, [[79.6, 79.4], [106.4, 79.4], [106.4, 76]], 45, 4); });
    // Hood over the harvester with its hoist
    m.extrude('y', [[110, 25], [127, 23], [128, 24.4], [127, 26.6], [110, 29.4]], 40, 82, S.house, { bevel: 0.8 });
    for (const y of [44, 60, 76]) m.box(111, y - 0.8, 27, 127, y + 0.8, 28.6, S.white);
    m.detail(() => {
        for (const y of [41.4, 80.6]) m.beam([112, y, 16], [125, y, 24], 1.2, 1.2, S.steelDark);
        m.box(118, 46, 21.6, 121, 76, 23.6, S.steelDark);
        for (const y of [50, 72]) { m.beam([119.5, y, 21.6], [119.5, y, 17], 0.4, 0.4, S.black); m.box(118.4, y - 1, 15.6, 120.6, y + 1, 17, S.hazard); }
    });
    K.ladder(m, '-y', 84, 38, 3, 28, { cage: false });
    K.fusebox(m, '-x', 74, 66, 8);
    m.point('door', 114, 61, 3).point('dock', 140, 60, 0.8);
    beacon(m, 'GAREFNL1', 125.4, 42.4, 26, { mat: S.amber, seconds: 1.2 });
    beacon(m, 'GAREFNL2', 125.4, 79.6, 26, { mat: S.amber, seconds: 1.2, offset: 0.5 });
    // Lumps that jump up the belt while a harvester unloads
    frames(m, 'GAREFNOR', 4, 0.5, (k) => {
        for (let i = 0; i < 6; i++) { const q = ((i * 5 + k * 1.5) % 6) / 6, x = 128 - q * 24, y = 53 + ((i * 7) % 15); m.box(x - 1.2, y, 3 + q * 9, x + 1.2, y + 2.4, 5.2 + q * 9, i % 2 ? ore : oreLight); }
    });

    m.group('silos', 0.45);
    for (const [x, y, top] of [[24, 88, 34], [57, 97, 40]]) {
        m.cyl(x, y, 3, 6, 15.4, 14.6, S.concreteDark, { n: 18 });
        m.lathe(x, y, [[13.4, 6], [13.4, 14], [13.4, 20], [13.4, top], [9, top + 4.4], [2.6, top + 6]], S.white, { n: 16, bands: [S.white, S.house, S.white, S.steelLight, S.steelLight], open: true });
        m.detail(() => { for (const z of [13.6, top - 0.6]) m.lathe(x, y, [[13.4, z], [14, z + 0.4], [14, z + 1], [13.4, z + 1.4]], S.steelDark, { n: 18, open: true, bottom: null }); });
        m.cyl(x, y, top + 5, top + 8.4, 2.6, 2.6, S.steelDark, { n: 10 });
        ringRail(m, x, y, top + 2, 11.6, { h: 4.4, mat: S.yellow });
    }
    K.ladder(m, '-x', 10.6, 86.5, 4, 36, { cage: false });
    K.ladder(m, '+y', 55.5, 110.4, 4, 42, { cage: false });
    K.run(m, [[24, 88, 42], [24, 88, 48.4], [57, 97, 48.4]], 1.6, S.pipe, { n: 6 });
    K.run(m, [[57, 97, 48], [57, 97, 52], [80, 66, 52]], 1.6, S.pipe, { n: 6 });
    K.run(m, [[24, 73, 8], [24, 66, 8], [24, 66, 20], [24, 61, 20]], 1.5, S.copper, { n: 6 });
    K.valve(m, 24, 69, 8, 1.5);
    K.run(m, [[70, 97, 9], [77, 97, 9], [77, 84, 9]], 1.5, S.steelLight, { n: 6 });
    K.valve(m, 77, 91, 9, 1.4);
    beacon(m, 'GAREFNL4', 57, 100.4, 46, { seconds: 1.8 });

    m.group('plant', 0.55);
    // Pressure vessel on saddles and a column with rings behind the tower
    for (const x of [82, 104]) m.box(x - 2, 9, 3, x + 2, 21, 9, S.concreteDark);
    m.push().move(76, 15, 13).rotY(Math.PI / 2);
    m.lathe(0, 0, [[0, -1.6], [4, -0.6], [6.6, 2], [6.6, 12], [6.6, 18], [6.6, 32], [4, 34.6], [0, 35.6]], S.white, { n: 14, bands: [S.steelLight, S.steelLight, S.white, S.house, S.white, S.steelLight, S.steelLight], open: true });
    m.pop();
    m.detail(() => { for (const x of [81, 97, 106]) m.push().move(x, 15, 13).rotY(Math.PI / 2).lathe(0, 0, [[6.6, -0.6], [7.1, 0], [7.1, 0.8], [6.6, 1.4]], S.steelDark, { n: 14, open: true, bottom: null }).pop(); });
    K.run(m, [[88, 15, 19.4], [88, 15, 25], [88, 30, 25], [88, 38, 25]], 1.2, S.pipe, { n: 6 });
    m.lathe(108, 29, [[4.6, 3], [4.6, 5], [3.6, 6], [3.6, 24], [3, 26], [3, 45], [1.4, 47.4]], S.steelLight, { n: 12, bands: [S.steelDark, S.steelDark, S.white, S.house, S.steelLight, S.steelDark] });
    for (const z of [34]) { m.cyl(108, 29, z, z + 0.8, 7, 7, S.grille, { n: 10 }); ringRail(m, 108, 29, z + 0.8, 6.6, { n: 10, h: 3.8, mat: S.yellow }); }
    K.ladder(m, '+x', 111.8, 27.5, 3, 34, { cage: false });
    K.run(m, [[100, 18, 9], [108, 18, 9], [108, 25, 9]], 1, S.copper, { n: 6 });

    m.group('flare', 0.65);
    pylon(m, 104, 101, 3, 60, 11, 4, S.steelDark, { card: M.truss('steel:3'), frames: 2 });
    m.rod([104, 101, 3], [104, 101, 64], 1.3, S.pipe, { n: 6 });
    m.lathe(104, 101, [[1.6, 61], [3, 64], [3, 67.4], [2, 67.4], [1.6, 64]], S.house, { n: 10, open: true });
    K.run(m, [[104, 101, 5], [84, 101, 5], [84, 84, 5]], 1.2, S.pipe, { n: 6 });
    frames(m, 'GAREFNL3', 3, 0.45, (k) => {
        const s = [1, 1.25, 0.85][k];
        m.lathe(104 + (k - 1) * 0.5, 101, [[1, 66], [2.6 * s, 69], [1.8 * s, 73], [0, 73 + 5 * s]], M.light('fire'), { n: 7, open: true });
        m.lathe(104, 101, [[1.9, 67], [1.5, 70], [0, 72 + 2 * s]], M.light('hot'), { n: 6, open: true });
    });
    m.point('flame', 104, 101, 70);

    m.group('yard', 0.7);
    m.detail(() => { K.drums(m, 80, 110, 3, [[0, 0, S.house]]); K.crate(m, 88, 108, 3, 7, 7, 5.6); });
    K.lamp(m, 115, 114, 3, 24, S.pipeDark, { side: '-y', reach: 6 });
    K.lamp(m, 115, 8, 3, 24, S.pipeDark, { side: '+y', reach: 6 });
    K.rail(m, [[84, 116.4], [116.4, 116.4], [116.4, 94]], 3, 4.6, S.yellow, { gap: 8 });
    K.hydrant(m, 74, 114, 3);
    m.point('fire', 66, 54, 34).point('fire', 100, 78, 44).point('fire', 30, 92, 30);
    if (m.damaged) m.detail(() => m.cable([79, 60, 40], [70, 52, 24], 9, 0.45, S.black, { sway: 0.5 }));
    for (const hole of [[68, 56, 30, 13], [100, 80, 42, 10], [28, 98, 26, 8], [10, 30, 24, 9]]) m.hole(...hole);
}

// ---------------------------------------------------------------- war factory
export function warFactory(m) {
    const X0 = 6, X1 = 132, L0 = 38, L1 = 82, LOW = 32, TOP = 44, panes = M.glass('glass:3', { px: 7, py: 7, frame: 'steel:2.4', lit: 0.12 });
    const high = M.bands(plate, [[2, 7, S.house], [-1.8, -0.6, S.steelDark]]), upper = M.bands(plate, [[-8.4, -2.4, panes]]);
    m.group('base');
    K.plinth(m, 2, 2, 134, L0, 3);
    K.plinth(m, 2, L1, 134, 118, 3);
    m.box(2, L0, 0, 134, L1, 1, M.apron('asphalt:4', { density: 1, slab: 22, mark: (s, t, w, h) => (Math.abs(t - 5) < 0.7 || Math.abs(t - h + 5) < 0.7 ? 'gold:4.6' : null) }));
    m.box(134, 32, 0, 198, 88, 0.8, marked((s, t, w, h) => (Math.abs(t - h / 2) < 0.9 && s % 11 < 7 ? 'cream:6' : (Math.abs(t - 6) < 0.9 || Math.abs(t - h + 6) < 0.9) ? 'gold:4.6' : null), { slab: 22 }));
    m.detail(() => { for (const y of [33, 87]) for (const x of [140, 158, 176, 194]) K.bollard(m, x, y, 0.8, 4); for (const x of [146, 170]) m.box(x, 58, 0.8, x + 3, 62, 1, S.grille); });

    m.group('halls', 0.08);
    const big = (a) => ({ a, z: 13, w: 13, h: 12, bars: [3, 2], depth: 2 }), bays = [12, 30, 48, 66, 84, 102].map(big);
    // Low side halls lean on the walls of the assembly hall, which has a band of windows above their roofs
    m.box(X0, 8, 3, X1, L0 - 3, LOW, high, { top: S.roof, skip: '-y +x' });
    facade(m, '-y', 8, X0, X1, 3, LOW, high, bays); facade(m, '+x', X1, 8, L0 - 3, 3, LOW, high, [big(15)]);
    m.box(X0, L1 + 3, 3, X1, 112, LOW, high, { top: S.roof, skip: '+y +x' });
    facade(m, '+y', 112, X0, X1, 3, LOW, high, bays.slice(0, 5)); facade(m, '+x', X1, L1 + 3, 112, 3, LOW, high, [big(94)]);
    for (const y of [L0 - 3, L1]) m.box(X0, y, 1, X1, y + 3, TOP, upper, { top: S.concreteLight });
    m.box(X0, L0, 1, 13, L1, TOP, high);
    for (const y of [8, 110.4]) m.box(X0, y, LOW, X1, y + 1.6, LOW + 2.4, S.concreteLight);
    for (const x of [X0, X1 - 1.6]) for (const [y0, y1] of [[9.6, L0 - 3], [L1 + 3, 110.4]]) m.box(x, y0, LOW, x + 1.6, y1, LOW + 2.4, S.concreteLight);
    for (const x of [26.4, 44.4, 62.4, 80.4, 98.4]) for (const [side, y] of [['-y', 8], ['+y', 112]]) buttress(m, side, x, y, 3, 30, 2.6, 3.4);
    K.door(m, '-y', 119, 8, 3, 7, 10.5);
    K.shutter(m, '+y', 105, 112, 3, 14, 13);
    K.door(m, '+y', 123, 112, 3, 6, 10);
    for (const [side, x, y] of [['-y', 8, 8], ['-y', 129.6, 8], ['+y', 8, 112], ['+x', X1, 11], ['+x', X1, 109]]) K.downpipe(m, side, x, y, 3, LOW);
    // Back wall: exhaust fans, duct, ladder
    for (const [y, n] of [[20, 'exhaust0'], [100, 'exhaust1']]) {
        m.push().move(X0, y, 19).rotY(-Math.PI / 2);
        m.lathe(0, 0, [[8, 0], [8, 2.4], [7, 2.4], [7, 0.4]], S.steelDark, { n: 14, open: true, bottom: null });
        m.poly(oct(0, 0, 7, 14).map(([a, b]) => [a, b, 0.5]), [0, 0, 1], S.dark);
        K.fan(m, n, 0, 0, 1.4, 6.6, { blades: 5 });
        m.pop();
        m.anim(n, { kind: 'spin', part: n, axis: [1, 0, 0], turnsPerSecond: 0.7 });
    }
    m.box(4.4, 46, 12, X0, 74, 34, S.louvre);
    K.ladder(m, '-x', X0, 40, 3, TOP + 2);
    K.fusebox(m, '-x', X0, 76, 8, 4, 6);
    K.run(m, [[3.4, 86, 3], [3.4, 86, 14], [3.4, 112, 14]], 1.2, S.copper, { n: 6 });
    K.valve(m, 3.4, 94, 14, 1.2, [0, 0, 1]);

    m.group('inside', 0.14);
    m.box(13, L0, 1, 13.4, L1, TOP, M.bands(S.ribbedDark, [[4, 9, S.hazard], [22, 36, S.louvreDark]]));
    m.detail(() => {
        // Benches, lights and welding robots along both sides of the way
        for (const [y, s] of [[L0, 1], [L1, -1]]) {
            for (const x of [20, 50, 80]) {
                m.box(x, y, 1, x + 20, y + s * 4, 7, S.steelDark, { top: S.steelLight });
                m.box(x + 1, y, 13, x + 19, y + s * 1, 20, M.fields(S.steel, [[0.08, 0.2, 0.3, 0.8, S.house], [0.4, 0.2, 0.6, 0.8, S.yellow], [0.7, 0.2, 0.92, 0.8, S.dark]]));
                m.box(x + 2, y + s * 2, 36, x + 18, y + s * 3, 37, S.lamp);
            }
            for (const x of [45, 75]) {
                m.cyl(x, y + s * 3, 1, 9, 2, 1.8, S.steelDark, { n: 8 });
                m.beam([x, y + s * 3, 8], [x + 3, y + s * 6, 17], 1.8, 2, S.yellow);
                m.beam([x + 3, y + s * 6, 17], [x + 1, y + s * 11, 13], 1.4, 1.6, S.yellow);
                m.rod([x + 1, y + s * 11, 13.4], [x + 0.6, y + s * 12, 11], 0.6, S.steelDark, { n: 5 });
            }
        }
        // Bridge crane under the roof
        for (const x of [94, 98]) m.box(x, L0, 38, x + 1.6, L1, 41, S.yellow);
        m.box(92, 57, 36.6, 101.6, 63, 40, S.steelDark);
        m.beam([97, 60, 36.6], [97, 60, 28], 0.5, 0.5, S.black);
        m.box(95.6, 58.6, 25.6, 98.4, 61.4, 28, S.hazard);
    });

    m.group('portal', 0.25);
    m.box(125, L0 - 4, 1, 136, L0 + 2, 40, S.house, { bevel: 0.8 });
    m.box(125, L1 - 2, 1, 136, L1 + 4, 40, S.house, { bevel: 0.8 });
    m.box(125, L0 - 4, 37, 136, L1 + 4, 47, S.white, { bevel: 1, bottom: S.steelDark });
    m.box(136, L0, 37.6, 136.6, L1, 41, S.hazard);
    m.detail(() => {
        for (const y of [L0 - 4, L1 - 2]) { m.box(136, y + 0.8, 3, 136.8, y + 5.2, 13, S.hazard); for (const z of [18, 25, 32]) m.box(136, y + 1.4, z, 136.5, y + 4.6, z + 4, S.houseLight); }
        m.box(136, 50, 42, 136.8, 70, 46, S.steelDark);
        for (const y of [L0 - 1, L1 + 1]) { m.box(134, y - 1.4, 47, 137, y + 1.4, 49, S.steelDark); }
    });
    frames(m, 'GAWEAP_A', 5, 1.5, (k) => {
        m.box(136.8, 51.4 + k * 3.6, 42.8, 137.4, 54 + k * 3.6, 45.2, S.amber);
    });
    beacon(m, 'GAWEAP_B', 131, L0 - 1, 47, { mat: S.amber, seconds: 1, r: 1.6 });
    beacon(m, 'GAWEAP_B.1', 131, L1 + 1, 47, { mat: S.amber, seconds: 1, r: 1.6, offset: 0.5 });
    // Two leaves that slide into the walls beside the gate
    for (const [k, s] of [[0, -1], [1, 1]]) {
        const y0 = s < 0 ? 40 : 60;
        m.part(`gate${k}`, { parent: 'portal', pivot: [129, 60, 1] });
        m.box(128, y0, 1, 130.6, y0 + 20, 37, S.steel);
        for (const z of [5, 14, 23, 31]) m.box(130.6, y0 + 1, z, 131.6, y0 + 19, z + 4, S.steelLight, { bevel: 0.4 });
        m.box(130.6, s < 0 ? 57 : 60.4, 1.4, 131.4, s < 0 ? 59.6 : 63, 36.6, S.hazard);
        m.detail(() => K.bolts(m, [130.6, y0 + 10, 11.6], [130.6, y0 + 10, 29], 3, [1, 0, 0], 0.6));
        m.part('portal');
        m.anim(`GAWEAP_2${k ? '.1' : ''}`, { kind: 'slide', part: `gate${k}`, way: [0, s * 19.4, 0], seconds: 6 });
    }
    m.point('door', 136, 60, 1);

    m.group('roof', 0.4);
    const mid = (L0 + L1) / 2, half = 24, rise = 15;
    const arc = (r, h, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const q = Math.PI * (from + ((to - from) * i) / n); return [mid - Math.cos(q) * r, TOP + 0.4 + Math.sin(q) * h]; });
    // The ends stand still, the middle opens for aircraft and runs out on rails above the sheds
    for (const [a, b] of [[X0, 28.4], [111.6, X1]]) archedRoof(m, 'x', mid - half, mid + half, a, b, TOP + 0.4, rise, { ribs: 0 });
    for (const y of [mid - half - 2, mid + half]) m.box(28, y, TOP, 112, y + 2, TOP + 1.4, S.steelDark);
    for (const x of [31, 109.6]) for (const [a, b, post] of [[10, 36, 11.4], [84, 110, 108.6]]) {
        m.box(x - 0.9, a, TOP - 1.4, x + 0.9, b, TOP, S.steel); m.box(x - 0.9, post - 0.9, LOW, x + 0.9, post + 0.9, TOP - 1.4, S.steel);
        m.detail(() => m.beam([x, post + (post < 60 ? 0.9 : -0.9), LOW + 4], [x, post + (post < 60 ? 8 : -8), TOP - 1.4], 0.9, 0.9, S.steelDark));
    }
    for (const [y0, y1] of [[12, 33.4], [86.6, 108]]) for (let x = 33; x < 105; x += 15) m.extrude('y', [[x, LOW], [x + 14.6, LOW], [x + 14.6, LOW + 7.4], [x + 12, LOW + 7.4], [x, LOW + 1]], y0, y1, S.white, { sides: [S.steelDark, panes, S.house, shell, S.steelDark] });
    [[0, 0.5, -1], [0.5, 1, 1]].forEach(([from, to, s], k) => {
        const sheet = (r, h) => arc(r, h, from, to, 5), ring = (list, x) => list.map(([y, z]) => [x, y, z]), outer = sheet(half, rise), inner = sheet(half - 1.6, rise - 1.6);
        m.part(`lid${k}`, { parent: 'roof', pivot: [70, mid, TOP] });
        m.loft([ring([...outer, ...[...inner].reverse()], 28.4), ring([...outer, ...[...inner].reverse()], 111.6)], shell, { crease: 40 });
        for (const x of [40, 68, 97]) { const a = sheet(half + 0.8, rise + 0.9), b = sheet(half - 0.4, rise - 0.4); m.loft([ring([...a, ...[...b].reverse()], x), ring([...a, ...[...b].reverse()], x + 3)], S.house, { crease: 40 }); }
        m.detail(() => { for (const x of [34, 54, 84, 105]) { const [y, z] = outer[s < 0 ? 1 : 4]; m.box(x - 1.6, y - 1, z - 0.6, x + 1.6, y + 1, z + 1.6, S.steelDark); } });
        m.part('roof');
        m.anim(`GAWEAP_3${k ? '.1' : ''}`, { kind: 'slide', part: `lid${k}`, way: [0, s * 23, 1.4], seconds: 8 });
    });
    cooler(m, 11, 13, LOW, 11, 8, 6, 1);
    cooler(m, 11, 24, LOW, 11, 8, 6, 0.8);
    for (const y of [92, 102]) { K.vent(m, 14, y, LOW, 2.6, 7); m.point('steam', 14, y, LOW + 8); }
    K.vent(m, 23, 97, LOW, 2, 5);
    K.skylight(m, 114, 13, 128, 31, LOW, 3);

    m.group('cabin', 0.55);
    const room = LOW + 20;
    m.box(113, 87, LOW, 131, 109, room, S.white, { top: S.roofDark, bevel: 1 });
    m.box(112.4, 86.4, LOW + 4, 131.6, 109.6, LOW + 7, S.house);
    for (const [side, x, y, w, c] of [['+x', 131, 88.5, 19, 3], ['-x', 113, 88.5, 19, 3], ['+y', 115, 109, 14, 2], ['-y', 115, 87, 14, 2]]) glazing(m, side, x, y, LOW + 10, w, 6, c, 1, { out: 0.8 });
    m.box(112, 86, room - 2.2, 132, 110, room + 0.4, S.house, { bevel: 0.6 });
    K.antenna(m, 117, 91, room + 0.4, 22, { bars: 2 });
    K.dish(m, 126, 104, room + 4, 4, 0.6, 0.5);
    m.rod([126, 104, room + 0.4], [126, 104, room + 4], 0.8, S.steelDark, { n: 6 });

    m.group('yard', 0.7);
    for (const y of [28, 92]) K.lamp(m, 145, y, 0.8, 22, S.pipeDark, { side: y < 60 ? '+y' : '-y', reach: 7 });
    container(m, 140, 102, 0, 26, S.house);
    container(m, 142, 111, 0, 24, S.steel);
    m.detail(() => {
        K.crate(m, 138, 16, 0, 8, 8, 6.4); K.crate(m, 147, 18, 0, 7, 6, 5); K.crate(m, 139.4, 17, 6.4, 6, 6, 5);
        K.drums(m, 172, 106, 0, [[0, 0], [4, 1, S.house], [1.4, 4.4, S.primer]]);
        for (let i = 0; i < 4; i++) m.lathe(172, 16, [[2, i * 2.2], [4.4, i * 2.2 + 0.4], [4.4, i * 2.2 + 1.8], [2, i * 2.2 + 2.2]], S.rubber, { n: 12 });
        K.hydrant(m, 160, 22, 0);
    });
    m.point('fire', 124, 104, room + 1).point('fire', 60, 30, LOW + 8).point('fire', 20, 100, LOW + 2);
    for (const hole of [[126, 106, 46, 11], [56, 12, 28, 12], [132, 44, 44, 7], [34, 110, 24, 9], [8, 58, 30, 9]]) m.hole(...hole);
}

// ---------------------------------------------------------------- ore purifier
export function orePurifier(m) {
    m.group('base');
    K.plinth(m, 2, 2, 118, 118, 3);
    m.detail(() => { for (const [x, y] of [[64, 6], [108, 72]]) m.box(x, y, 3, x + 7, y + 4, 3.3, S.grille); });

    m.group('hall', 0.08);
    const pane = (a, w = 7) => ({ a, z: 13, w, h: 8 });
    block(m, 8, 8, 3, 58, 112, 30, wall, { '-x': [16, 28, 40, 66, 78, 90, 100].map((a) => pane(a)), '-y': [pane(14), pane(26), pane(44)], '+y': [pane(12), pane(24)] });
    glazing(m, '+x', 58, 74, 7, 32, 15, 5, 2);
    K.shutter(m, '+y', 38, 112, 3, 14, 13, S.house);
    K.door(m, '-x', 8, 54, 3, 6, 10);
    canopy(m, '-x', 8, 52, 16, 10, 5);
    for (const [side, x, y] of [['-x', 8, 12], ['-x', 8, 109], ['+y', 35, 112], ['-y', 40, 8]]) K.downpipe(m, side, x, y, 3, 29);
    for (const y of [36, 86]) buttress(m, '-x', 8, y - 0.8, 3, 27, 2.6, 3.6);
    K.ladder(m, '-y', 34, 8, 3, 32);
    cooler(m, 12, 13, 30, 10, 8, 5.4, 1.1);
    cooler(m, 12, 27, 30, 10, 8, 5.4, 0.8);
    for (const y of [16, 27]) K.vent(m, 46, y, 30, 2.4, 6);
    // Sorting house on the roof with the head of the belt
    block(m, 20, 46, 30, 48, 74, 47, M.bands(S.white, [[-5, -2, S.house]]), { roof: S.steelDark, '+y': row(23, 45, 3, 5, 35, 5), '-x': row(49, 71, 3, 5, 35, 5), '-y': row(23, 45, 3, 5, 35, 5) });
    K.antenna(m, 24, 50, 47, 14, { bars: 1 });

    m.group('drums', 0.3);
    // Two washing drums turning on rollers in heavy yokes
    [[27, 0.32], [60, 0.24]].forEach(([y, turns], k) => {
        m.box(66, y - 12, 3, 114, y + 12, 7, S.steelDark, { bevel: 0.8 });
        for (const x of [74, 104]) for (const s of [-1, 1]) { m.extrude('x', [[y + s * 13, 7], [y + s * 6, 7], [y + s * 8.4, 13], [y + s * 12, 13]], x - 2.4, x + 2.4, S.concreteDark); m.rod([x - 3, y + s * 9, 12.4], [x + 3, y + s * 9, 12.4], 2, S.steel, { n: 8 }); }
        m.part(`drum${k}`, { parent: 'drums', pivot: [90, y, 20.6] });
        m.push().move(68, y, 20.6).rotY(Math.PI / 2);
        m.lathe(0, 0, [[6, 0], [10, 2], [10, 14], [10, 30], [10, 41], [7, 44], [5, 44], [5, 40]], S.white, { n: 16, bands: [S.steelDark, S.white, S.house, S.white, S.steelDark, S.steelDark, S.dark], open: true });
        m.poly(oct(0, 0, 5, 12).map(([a, b]) => [a, b, 41]), [0, 0, 1], ore);
        for (const z of [5, 35]) m.lathe(0, 0, [[10, z - 0.4], [11, z], [11, z + 2.4], [10, z + 2.8]], S.steel, { n: 16, open: true, bottom: null });
        m.detail(() => { for (let i = 0; i < 8; i++) m.push().rotZ((i * TAU) / 8).box(9.6, -0.6, 8.4, 11, 0.6, 34, S.steelDark).pop(); for (let i = 0; i < 16; i++) m.push().rotZ((i * TAU) / 16).box(10.8, -0.5, 20.4, 12, 0.5, 22, S.gun).pop(); });
        m.pop();
        m.part('drums');
        m.anim(k ? 'GAOREP_A.1' : 'GAOREP_A', { kind: 'spin', part: `drum${k}`, axis: [1, 0, 0], turnsPerSecond: turns });
        // Motor with a gear in the middle of each drum
        m.box(86, y + 11, 7, 95, y + 17, 13, S.house, { bevel: 0.8 });
        m.detail(() => { m.rod([88, y + 12, 9], [93, y + 12, 9], 2.6, S.gun, { n: 10 }); for (const x of [87.4, 89.4, 91.4, 93]) m.box(x, y + 17, 7.6, x + 0.7, y + 17.8, 12, S.steelDark); });
    });
    m.point('steam', 113, 27, 24).point('steam', 113, 60, 24);

    m.group('pit', 0.36);
    m.box(64, 80, 3, 114, 114, 12, S.steelDark, { top: S.dark, open: true });
    m.box(66, 82, 3, 112, 112, 8.6, ore, { top: ore });
    m.box(63, 79, 10.6, 115, 81, 13, S.hazard); m.box(63, 113, 10.6, 115, 115, 13, S.hazard); m.box(63, 81, 10.6, 65, 113, 13, S.hazard); m.box(113, 81, 10.6, 115, 113, 13, S.hazard);
    m.detail(() => { for (const x of [72, 84, 96, 106]) m.box(x, 115, 3, x + 1.6, 116.6, 11, S.steelDark); for (const y of [88, 97, 106]) m.box(115, y, 3, 116.6, y + 1.6, 11, S.steelDark); });
    heap(m, 72, 88, 106, 106, 8, 9, 5, 4.4);
    m.detail(() => heap(m, 68, 84, 110, 110, 8.6, 16, 9, 2.4));
    // Belt from the pit up to the sorting house
    const from = [84, 96, 15], to = [46, 60, 42];
    m.beam(from, to, 8, 1.6, M.ribbed('ink:5', { pitch: 3, dir: 1, kind: 'none' }));
    const way = [to[0] - from[0], to[1] - from[1]], len = Math.hypot(...way), n = [-way[1] / len, way[0] / len];
    for (const s of [-4.6, 4.6]) m.beam([from[0] + n[0] * s, from[1] + n[1] * s, from[2] + 0.8], [to[0] + n[0] * s, to[1] + n[1] * s, to[2] + 0.8], 1.2, 3.4, S.yellow);
    for (const q of [0.24, 0.6]) { const p = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * q), z = q > 0.5 ? 30 : 3; for (const s of [-4, 4]) m.beam([p[0] + n[0] * s, p[1] + n[1] * s, z], [p[0] + n[0] * s, p[1] + n[1] * s, p[2]], 1.4, 1.4, S.steelDark); }
    frames(m, 'GAOREP_A.2', 4, 0.8, (k) => {
        m.oneSided(() => { for (let i = 0; i < 3; i++) { const q = (i + k / 4) / 3, p = [0, 1, 2].map((c) => from[c] + (to[c] - from[c]) * q); boulder(m, p[0] + n[0] * (i % 2 ? 1.4 : -1.2), p[1] + n[1] * (i % 2 ? 1.4 : -1.2), p[2] + 0.8, 1.7, { seed: i + 2, mat: i % 2 ? ore : oreLight, n: 5, high: 1 }); } });
    });

    m.group('stack', 0.5);
    K.chimney(m, 24, 94, 30, 66, 7.4, { mat: S.concreteLight, rings: 2, hoops: 2, n: 14, ladder: '+x' });
    m.point('chimney', 24, 94, 67);
    beacon(m, 'lamp0', 30.4, 94, 66.4, { r: 1, seconds: 2 });
    K.run(m, [[31, 94, 36], [44, 94, 36], [44, 94, 30]], 2.2, S.steelLight);
    K.run(m, [[62, 14, 6], [62, 14, 16], [62, 66, 16], [58, 66, 16]], 1.6, S.pipe, { n: 6 });
    K.run(m, [[64.6, 18, 5], [64.6, 18, 10], [64.6, 66, 10]], 1.1, S.copper, { n: 6 });
    K.valve(m, 62, 40, 16, 1.6); K.valve(m, 64.6, 46, 10, 1.1);
    K.run(m, [[62, 27, 16], [68, 27, 20.6]], 1.6, S.pipe, { n: 6 }); K.run(m, [[62, 60, 16], [68, 60, 20.6]], 1.6, S.pipe, { n: 6 });

    m.group('yard', 0.7);
    transformer(m, 98, 5, 3, { wires: [[100, 14, 11]] });
    m.detail(() => { K.crate(m, 110, 73, 3, 6, 6, 5); K.drums(m, 70, 74, 3, [[0, 0, S.house]]); });
    K.lamp(m, 115.4, 44, 3, 22, S.pipeDark, { side: '-x', reach: 6 });
    K.rail(m, [[116.4, 8], [116.4, 40]], 3, 4.6);
    m.point('fire', 50, 104, 32).point('fire', 98, 27, 28).point('door', 6, 57, 3);
    if (m.damaged) m.detail(() => m.cable([48, 74, 44], [58, 80, 26], 6, 0.45, S.black, { sway: 0.5 }));
    for (const hole of [[56, 104, 24, 12], [34, 72, 42, 8], [10, 72, 24, 9], [20, 92, 62, 6]]) m.hole(...hole);
}

// ---------------------------------------------------------------- service depot
export function serviceDepot(m) {
    const c = 60, floor = 2, slab = M.steel('steel:3.6', { px: 22, py: 22 });
    m.group('base');
    m.prism(oct(c, c, 60), 0, 1, S.slab, { taper: 0.985 });
    m.prism(oct(c, c, 50), 1, floor - 0.4, S.hazard, { taper: 0.95, top: S.hazard });
    m.prism(oct(c, c, 45), 1, floor, S.steelDark, { top: slab });
    m.prism(oct(c, c, 23, 12), floor, floor + 0.4, S.house, { top: S.house });
    m.prism(oct(c, c, 19, 12), floor + 0.4, floor + 0.6, S.steelDark, { top: S.grille });
    m.detail(() => {
        // Ramps with yellow arrows and drains
        for (let i = 0; i < 4; i++) m.push().move(c, c, floor).rotZ((i * TAU) / 4).poly([[41, 0, 0.12], [34, 5, 0.12], [34, 2, 0.12], [28, 2, 0.12], [28, -2, 0.12], [34, -2, 0.12], [34, -5, 0.12]], [0, 0, 1], S.yellow).pop();
        for (let i = 0; i < 8; i++) { const [x, y] = turn(c, c, 47.5, (TAU * i) / 8); m.cyl(x, y, 1.6, 2.6, 1.2, 1, S.steelDark, { n: 6 }); }
    });
    frames(m, 'GADEPT_B', 2, 0.8, (k) => {
        for (let i = k; i < 8; i += 2) { const [x, y] = turn(c, c, 47.5, (TAU * i) / 8); m.ball(x, y, 2.8, 1.2, S.amber, { n: 6, rows: 4 }); }
    });
    m.point('pad', c, c, floor);

    m.group('bay', 0.2);
    const pane = (a, w = 6) => ({ a, z: 9, w, h: 6 });
    block(m, 6, 6, 1, 46, 21, 21, wall, { '-y': [pane(11), pane(20), pane(36)], '+x': [pane(10)] });
    block(m, 6, 21, 1, 21, 47, 21, wall, { '-x': [pane(25), pane(37)], '+y': [pane(10)] });
    K.shutter(m, '+y', 27, 21, 1, 13, 12, S.house);
    K.shutter(m, '+x', 21, 27, 1, 13, 12, S.house);
    K.door(m, '-x', 6, 10, 1, 6, 10);
    cooler(m, 10, 9, 21, 9, 7, 5, 1);
    K.vent(m, 34, 13, 21, 2.2, 5); K.vent(m, 40, 13, 21, 1.8, 4.4);
    K.skylight(m, 9, 30, 18, 43, 21);
    K.downpipe(m, '-y', 31, 6, 1, 20); K.downpipe(m, '-x', 6, 34, 1, 20);
    K.ladder(m, '-y', 8, 6, 1, 23);
    K.antenna(m, 43, 9, 21, 20, { bars: 2 });
    K.tools(m, '+y', 28, 21.4, 14.6);
    K.fusebox(m, '+x', 46, 15, 6);

    // Three arms that bow over the pad and weld
    m.group('arms', 0.45);
    [[102, 20, 2.36], [20, 102, -0.79], [100, 100, -2.36]].forEach(([x, y, yaw], k) => {
        m.prism(oct(x, y, 9, 8), 0.6, 4, S.concreteDark, { bevel: 0.8 });
        m.prism(oct(x, y, 6.4, 8), 4, 13, S.white, { taper: 0.86, sides: [S.white, S.house] });
        m.cyl(x, y, 13, 15, 5.6, 5, S.steelDark, { n: 10 });
        m.detail(() => { const p = turn(x, y, 8, yaw + 2.2); K.fusebox(m, '+x', p[0], p[1] - 2, 4, 4, 5); K.run(m, [[x, y, 4.6], [...turn(x, y, 7.6, yaw + Math.PI), 4.6], [...turn(x, y, 7.6, yaw + Math.PI), 1]], 0.7, S.copper, { gap: 9, n: 6 }); });
        const name = `arm${k}`;
        m.part(name, { parent: 'arms', pivot: [x, y, 15] });
        m.push().move(x, y, 15).rotZ(yaw);
        m.box(-3.4, -3.4, 0, 3.4, 3.4, 4.6, S.yellow, { bevel: 0.8 });
        m.box(-7.4, -2.6, 0.6, -3.4, 2.6, 5, S.steelDark, { bevel: 0.6 });
        const elbow = [15, 0, 21], hand = [27, 0, 8];
        for (const s of [-1.6, 1.6]) m.beam([0, s, 3], [elbow[0], s, elbow[2]], 1.4, 3, S.yellow);
        m.rod([elbow[0], -3, elbow[2]], [elbow[0], 3, elbow[2]], 2.2, S.steelDark, { n: 8 });
        m.beam(elbow, hand, 2.4, 2.8, S.yellow);
        m.detail(() => {
            m.rod([4, 0, 4], [12, 0, 15], 0.9, S.chrome, { n: 6 });
            m.pipe([[2, 2.6, 5], [10, 2.8, 17], [17, 2.4, 21], [25, 1.8, 11]], 0.4, S.black, { n: 4 });
            for (const q of [0.3, 0.7]) m.push().move(elbow[0] * q, 0, 3 + (elbow[2] - 3) * q).rotY(-0.88).box(-0.6, -2.4, -1.8, 0.6, 2.4, 1.8, S.house).pop();
        });
        m.lathe(hand[0], 0, [[0.4, 3.4], [1.4, 5], [1.4, 8.6]], S.steelDark, { n: 7 });
        m.point(`spark${k}`, hand[0], 0, 3).pop();
        m.part('arms');
        m.anim(`GADEPT_A${k ? `.${k}` : ''}`, { kind: 'swing', part: name, axis: [0, 0, 1], angle: 0.35, seconds: 3.4 + k });
    });

    m.group('yard', 0.7);
    m.detail(() => {
        K.crate(m, 84, 6, 1, 7, 7, 5.6); K.crate(m, 92, 9, 1, 5, 5, 4.4, S.house, S.steelDark);
        K.drums(m, 74, 9, 1, [[0, 0, S.house], [4, 1], [1, 4.2, S.primer]]);
        for (let i = 0; i < 3; i++) m.lathe(66, 10, [[2, 1 + i * 2.2], [4, 1.4 + i * 2.2], [4, 2.8 + i * 2.2], [2, 3.2 + i * 2.2]], S.rubber, { n: 10 });
        // Tracks and road wheels waiting to be fitted
        for (let i = 0; i < 3; i++) K.links(m, 8, 70 + i * 4.4, 1, 6, 3.4);
        for (const y of [84, 89]) m.push().move(10, y, 3.6).rotY(Math.PI / 2).cyl(0, 0, -1, 1, 2.6, 2.6, S.steelDark, { n: 10, top: S.hub, bottom: S.hub }).pop();
    });
    K.lamp(m, 116, 44, 1, 22, S.pipeDark, { side: '-x', reach: 6 });
    K.lamp(m, 44, 116, 1, 22, S.pipeDark, { side: '-y', reach: 6 });
    m.point('fire', 40, 14, 22).point('fire', 14, 40, 22);
    for (const hole of [[44, 18, 18, 9], [14, 44, 18, 8], [100, 98, 10, 5], [80, 74, 2, 8]]) m.hole(...hole);
}
export { curtain, facing };
