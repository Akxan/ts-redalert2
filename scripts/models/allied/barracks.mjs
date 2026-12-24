// GAPILE, field barracks of the Allies: a rendered house of two storeys for thirty men with mess and arms room below and bunks above, a flat roof with
// machines from which a bridge leads to the steel watch tower, a mess corner under canvas, stores and a punching bag below the tower, a post of sandbags.
import { H, M, MAT, TEAM } from '../lib/house.mjs';

// Plot 120 x 80. House, its floor, its roof; tower, its deck; the middle of the portal.
const HOUSE = [6, 8, 80, 48], FLOOR = 4.9, ROOF = FLOOR + 48, TOWER = [88, 8, 114, 34], DECK = 62.6, YARD = 0.8, PORTAL = 56.5;
const olive = H.canvas('olive:4.4'), frames = H.plate('gun:4.4'), board = H.planks('steel:5.4'), blue = H.plate('steel:4');

export const barracks = H.structure(3, 2, (m) => {
    H.breach(m, 20, 48, 36, 15.5); H.breach(m, 104, 34, 78, 7);
    m.group('base', 0);
    H.yard(m, [1, 1, 119, 79], YARD);
    m.group('house', 0.08);
    house(m);
    m.group('roof', 0.3);
    roof(m);
    m.group('tower', 0.35);
    tower(m);
    m.group('yard', 0.5);
    yard(m);
}, { budget: 'works', garrison: { doors: false } });

function house(m) {
    const w = 'w', a = H.storeys(m, HOUSE, FLOOR, [24, 24], MAT.white, {
        S: [[[w, 13.4], [w, 27], [w, 41], ['D', PORTAL, { transom: 3.4, light: false, canopy: undefined, stoop: { wide: 23, deep: 10, cheeks: true, rail: MAT.steelDark }, surround: MAT.light }], [w, 72]], [[w, 13.4], [w, 27], [w, 41], [w, PORTAL], [w, 72]]],
        E: [[[w, 18], ['d', 41, { stoop: { side: '+', deep: 8 } }]], [[w, 18], [w, 37]]],
        N: [[[w, 14], [w, 34], ['o', 51], [w, 71]], [[w, 14], [w, 34], ['o', 48], ['o', 55], [w, 71]]],
        W: ['w w', 'w w'],
    }, { inside: 'barracks', band: MAT.light, lit: 0.34, ports: { S: 3, N: 2, W: 1, E: 0 }, window: { mat: frames, bars: [2, 3], head: 'lintel' }, door: { kind: 'steel', mat: TEAM, canopy: 'slab' } });
    // Pillars at the corners and between the windows, a cornice under the roof, the painted band of the regiment.
    H.piers(m, HOUSE, FLOOR, a.top - 2);
    for (const [side, at] of [['S', [20, 34, 47.6, 65.2]], ['N', [24, 42, 62]], ['W', [28]], ['E', [28]]]) H.onWall(m, side, HOUSE, 0, 0, () => { for (const x of at) H.pilaster(m, x, FLOOR, a.top - 2, { foot: 1.4 }); });
    H.ring(m, HOUSE, a.top - 2.2, 1.8, 1.3, 0.2, MAT.light, { drop: 0.4, inside: false });
    H.ring(m, HOUSE, a.top + 1.6, 3.8, 0.14, 0, H.plaster('team:4.2'), { inside: false });
    portal(m);
    // A blanket airs at a window of the bunks.
    if (!m.damaged) H.on(m, 'S', HOUSE[3], 36.2, FLOOR + 31.2, () => H.blanket(m, 1.4, 7.4));
    // Behind the house: power, gas for the kitchen, bins. On the west side the wood for the stoves.
    H.on(m, 'N', HOUSE[1], 0, YARD, () => { H.switchbox(m, 24, 5, { w: 5, to: 0 }); H.meter(m, 42, 6); H.wallLamp(m, 51, 24); });
    for (const x of [57, 59.4, 61.8]) H.gasBottle(m, x, 5, YARD, { c: 'team:4' });
    H.bin(m, 27, 4.2, YARD, { turn: 2 }); H.bin(m, 33.4, 4.2, YARD, { turn: 2, c: 'steel:3.6' });
    H.logs(m, 3.5, 28, YARD, { l: 4, n: 6, rows: 4 });
}
// Landing with a heavy slab on two pipes, the name of the house, lamps, a stepped parapet with the star.
function portal(m) {
    const [x0, x1, y] = [PORTAL - 12.4, PORTAL + 12.4, HOUSE[3]], z = FLOOR + 22.4;
    m.box(x0, y - 0.2, z, x1, y + 10.4, z + 1.7, MAT.light, { top: MAT.felt });
    m.detail(() => { m.box(x0 - 0.15, y + 10.3, z + 0.3, x1 + 0.15, y + 10.6, z + 1.95, TEAM); for (const x of [x0, x1]) m.box(x - 0.15, y, z + 0.3, x + 0.15, y + 10.4, z + 1.95, TEAM); });
    for (const x of [PORTAL - 10.6, PORTAL + 10.6]) { H.post(m, x, y + 8.9, FLOOR - 0.2, z + 0.2, 0.75, blue); m.detail(() => { m.box(x - 1.3, y + 7.6, FLOOR - 0.1, x + 1.3, y + 9.9, FLOOR + 0.3, MAT.steelDark); m.box(x - 1.2, y + 7.7, z - 0.5, x + 1.2, y + 10, z + 0.1, MAT.steelDark); }); }
    H.on(m, 'S', y, 0, 0, () => {
        for (const x of [PORTAL - 10.2, PORTAL + 10.2]) H.wallLamp(m, x, FLOOR + 14.6, { size: 1.2 });
        m.detail(() => { for (const x of [PORTAL - 7, PORTAL + 7]) m.box(x - 0.3, 8.8, z + 1.6, x + 0.3, 9.3, z + 3.2, MAT.steelDark); });
        H.sign(m, PORTAL - 9.6, z + 2.7, PORTAL + 9.6, z + 7.1, 'BARRACKS', { y: 9.3, thick: 0.4, ground: 'team:3.4', ink: 'white:6.4' });
        H.extinguisher(m, PORTAL + 14.6, FLOOR + 5);
    });
}

function roof(m) {
    H.flatRoof(m, HOUSE, ROOF, { mat: MAT.white, drains: [['N', 26], ['W', 28]], hatch: [70, 39] });
    // The middle of the front stands higher and carries the star.
    H.on(m, 'S', HOUSE[3], 0, ROOF, () => {
        const [a, b] = [PORTAL - 9, PORTAL + 9], mid = PORTAL;
        m.box(a, -2.2, 7, b, 0.5, 14.4, MAT.white); m.box(a - 0.5, -2.7, 14.4, b + 0.5, 1, 15.2, MAT.light);
        H.star(m, mid, 7.6, 5.6, H.plate('white:6.2'), { y: 0.5, thick: 0.3 });
    });
    H.roundel(m, 23, 28, ROOF, 11);
    H.chimney(m, 71, 15, ROOF, ROOF + 13, { roof: ROOF });
    H.aircon(m, 44, 17, ROOF, { part: 'fanA' }); H.aircon(m, 56, 17, ROOF, { part: 'fanB' });
    m.anim('_FANA', { kind: 'spin', part: 'fanA', axis: [0, 0, 1], turnsPerSecond: 1.1 }); m.anim('_FANB', { kind: 'spin', part: 'fanB', axis: [0, 0, 1], turnsPerSecond: -0.9 });
    H.vent(m, 39, 40, ROOF, { kind: 'mushroom' }); H.vent(m, 46, 40, ROOF, { kind: 'cowl' });
    H.washLine(m, [40, 30], [60, 30], { z: ROOF });
}

function tower(m) {
    const [x0, y0, x1, y1] = TOWER, c = [[x0 + 1.4, y0 + 1.4], [x1 - 1.4, y0 + 1.4], [x0 + 1.4, y1 - 1.4], [x1 - 1.4, y1 - 1.4]], half = 31;
    H.platform(m, [x0 - 1, y0 - 1, x1 + 1, y1 + 1], DECK, { legs: c, ground: YARD, size: 2, foot: 1.6, mat: blue, gaps: [{ side: 'W', a: 17, w: 8 }, { side: 'E', a: 12, w: 4.4 }] });
    for (const [a, b] of [[c[0], c[1]], [c[2], c[3]], [c[0], c[2]], [c[1], c[3]]]) m.detail(() => m.beam([...a, half], [...b, half], 1, 1.4, blue));
    for (const [a, b, low] of [[c[0], c[1], 1], [c[2], c[3], 0], [c[0], c[2], 1], [c[1], c[3], 1]]) { if (low) H.brace(m, [...a, 3], [...b, 3], half - 4); H.brace(m, [...a, half + 1], [...b, half + 1], DECK - half - 4); }
    H.ladder(m, 'E', x1 + 0.4, 14.2, YARD, DECK);
    // Cabin of boards with windows all round under a roof of sheet.
    const R = [x0 + 4, y0 + 4, x1 - 4, y1 - 4], cabin = H.storeys(m, R, DECK, [17], board, { S: [['p', 101, { w: 13 }]], E: [['p', 21, { w: 13 }]], N: [['p', 101, { w: 13 }]], W: [['d', 21, { entrance: false, kind: 'glazed', mat: board, light: false, canopy: undefined, stoop: false, lobby: false, w: 7 }]] }, { t: 0.96, foot: null, lit: 0, margin: 1, ports: 1, drift: false, window: { h: 7.4, sill: 7.6, bars: [3, 1], mat: MAT.trim, ledge: MAT.trim, head: 'none', look: 'open' }, inside: watch, lining: board });
    m.detail(() => { H.ring(m, R, DECK + 1.2, 4.4, 0.14, 0, TEAM, { inside: false, gaps: ['W'] }); H.onWall(m, 'W', R, 0, DECK + 1.2, () => { for (const [a, b] of [[R[1] - 0.14, 16.6], [25.4, R[3] + 0.14]]) m.poly([[a, 0.14, 0], [b, 0.14, 0], [b, 0.14, 4.4], [a, 0.14, 4.4]], [0, 1, 0], TEAM); }); });
    const r = H.hip(m, R, cabin.top, { pitch: 30, over: 3, mat: H.tile('team:4.2'), trim: MAT.trim, gutters: false });
    m.ball((x0 + x1) / 2, (y0 + y1) / 2, r.ridge + 1.2, 1, MAT.brass, { n: 8, rows: 5 });
    H.antenna(m, x0 + 1, y0 + 1, DECK, { h: 26, beacon: true });
    // Searchlight on the corner of the railing.
    const X = x1 - 0.6, Y = y1 - 0.6;
    H.post(m, X, Y, DECK - 0.2, DECK + 9.2, 0.6, blue);
    m.part('searchlight', { parent: 'tower', pivot: [X, Y, DECK + 9.2] });
    H.stand(m, X, Y, DECK + 9.2, -0.5, () => {
        m.cyl(0, 0, 0, 0.5, 1.1, 1.1, MAT.steelDark, { n: 9 }); m.detail(() => { for (const s of [-1, 1]) m.box(s * 2.3 - 0.2, -0.5, 0.3, s * 2.3 + 0.2, 0.5, 3.6, MAT.steelDark); m.box(-2.5, -0.5, 0.2, 2.5, 0.5, 0.6, MAT.steelDark); });
        m.push().move(0, 0, 3).rotX(-Math.PI / 2 - 0.32); m.round(2, (n) => m.lathe(0, 0, [[0.9, -2.2], [1.7, -1.7], [2, -0.6], [2, 1.6], [2.2, 1.6], [2.2, 2.1]], blue, { n, top: H.lamp('white') })); m.fine(() => { for (const q of [-1, 0, 1]) m.box(q - 0.08, -1.9, 2.1, q + 0.08, 1.9, 2.25, MAT.steelDark); }); m.pop();
        m.point('lamp', 0, 3.4, 2.2);
    });
    m.part('tower');
    m.anim('GAPILE_A', { kind: 'swing', part: 'searchlight', axis: [0, 0, 1], angle: 0.6, seconds: 8 });
    // From the roof of the house one goes up and over the parapet.
    H.stairsUp(m, 'W', 78.4, 21, ROOF, DECK, { wide: 7 });
    H.platform(m, [78.4, 17, x0 - 1, 25], DECK, { legs: null, rails: ['N', 'S'], mat: blue });
    // Below: generator, stores, the bag of the boxers.
    H.generator(m, 101, 13.6, YARD, { l: 16, w: 6.8, mat: H.plate('olive:4') });
    H.drum(m, 93, 21, YARD); H.drum(m, 93, 26.4, YARD, { c: 'team:4' }); H.crate(m, 107, 24, YARD, { turn: 1, text: 'TOOLS' });
    m.detail(() => { m.beam([x0 + 1.4, 27, half], [x1 - 1.4, 27, half], 0.8, 1, blue); m.rod([100, 27, half], [100, 27, 17], 0.12, MAT.black, { n: 4 }); m.round(1.7, (n) => m.lathe(100, 27, [[0.5, 17.4], [1.7, 16.6], [1.75, 8.6], [1.5, 7.8]], H.cloth('brick:3.6'), { n: Math.min(n, 10), smooth: true })); });
}
// Cabin of the watch: stool, desk with the telephone at the window.
function watch(m, { rect: [x0, y0, x1, y1], z }) {
    H.floor(m, [x0, y0, x1, y1], z + 0.1, { mat: MAT.board, under: null, t: 0.3 });
    m.box(x0 + 2, y1 - 5, z + 0.1, x0 + 2.6, y1 - 0.2, z + 6.4, MAT.oak); m.box(x1 - 5, y1 - 5, z + 0.1, x1 - 4.4, y1 - 0.2, z + 6.4, MAT.oak); m.box(x0 + 1.6, y1 - 5.2, z + 6.4, x1 - 4, y1 - 0.1, z + 6.9, MAT.oak);
    m.box(x0 + 3, y1 - 4, z + 6.9, x0 + 5.6, y1 - 2, z + 8, MAT.black); m.cyl((x0 + x1) / 2, y1 - 8.4, z + 0.1, z + 4.4, 1.3, 1.3, MAT.pine, { n: 8 });
}

function yard(m) {
    // Mess corner: table laid under canvas, the field kitchen beside it.
    H.awning(m, [5, 55, 27, 77], YARD, { mat: olive, h: 18, guys: 3 });
    H.mess(m, 16, 66, YARD, { l: 16, turn: 1, laid: true });
    H.kitchen(m, 34.6, 67, YARD, { turn: 1 });
    H.crate(m, 39, 53.6, YARD, { w: 7, d: 5, h: 5, text: 'FOOD' }); H.jerrycan(m, 40.6, 60, YARD, { turn: 1 }); H.jerrycan(m, 40.6, 63.2, YARD, { turn: 1 });
    H.flagpole(m, 29.8, 76, YARD);
    H.stoneRow(m, Array.from({ length: 6 }, (_, i) => [29.8 - 3.9 * Math.cos((i * Math.PI) / 5), 76 - 3.9 * Math.sin((i * Math.PI) / 5)]), YARD);
    if (!m.damaged) H.bed(m, [8.6, 48.9, 30.6, 52.3], ['red:4.6'], { z: YARD, border: MAT.kerb, h: 1 });
    // Post at the way out: sandbags, chest, stool.
    H.sandbags(m, [[86, 58], [86, 75], [114, 75], [114, 60]], YARD, { rows: 5 });
    H.crate(m, 106, 66, YARD, { turn: 0.15, text: 'AMMO' }); H.crate(m, 106.4, 65.6, YARD + 6.75, { w: 6, d: 4.4, h: 3.4, turn: 0.4 });
    H.bench(m, 73, 50.8, YARD, { l: 12 }); H.stand(m, 72, 63, YARD, 1, () => H.noticeBoard(m, 0, 6, { posts: 0 })); H.bicycle(m, 37, 49.6, YARD);
    if (m.damaged) H.rubble(m, 17, 51.4, { z: YARD, r: 6, h: 2.4 });
    // Way to the door marked on the slab, cover of the sewer, drain at the kerb.
    for (const x of [48, 64.4]) H.marking(m, x, 63.6, x + 0.7, 77.4, YARD);
    H.manhole(m, 76, 66, YARD); H.gully(m, 80, 76, YARD);
}
