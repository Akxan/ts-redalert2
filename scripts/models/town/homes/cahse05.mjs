// CAHSE05, caravan of 1958 that has not moved for thirty years: a wooden frame under aluminium sheet, white above teal, its ends bent like a loaf, on four
// wheels and jacks. The owner came for the waves and stayed: a board at the wall, striped canvas, coloured lamps, two flamingos.
import { H, M, MAT, TAU } from '../../lib/house.mjs';
import { portOf } from './bay.mjs';
import { DECK } from './kit.mjs';
import { ALU, agave, canvasRoof, drawbar, flamingo, foldingChair, kettleGrill, lampString, prop, raggedSheet, roadWheel, roofCooler, stripes, surfboard, twoTone, visor, wetsuit, wheelArch } from './trailer.mjs';

// Plot 40 x 80. The caravan from X0 to X1, its straight part between the bent ends; lower edge, floor, roof, the line between the colours, the axles.
const X0 = 4, X1 = 27, STRAIGHT = [X0, 21, X1, 62], LOW = 3.2, FLOOR = 5.4, TOP = 25.2, LINE = 12.3, AXLES = [42, 48.2];
// Ends: side, where it begins, how deep it is, height of its upright part, window [middle, sill, width, height].
const ENDS = [['S', STRAIGHT[3], 13, 14.6, [12.4, 7.6, 12, 6.4]], ['N', STRAIGHT[1], 13, 15.8, [15.5, 9.4, 12, 5.8]]];
const ribs = (c) => M.ribbed(c, { dir: 1, pitch: 2.4, depth: 0.16, sheet: 40, surface: 'plate' });
const TEAL = ribs('teal:4.3'), BURNT = ribs('teal:3.2'), WHITE = ribs('white:5.8'), COAT = twoTone(LINE, TEAL, WHITE), LINING = H.planks('timber:4.6'), CANVAS = stripes('teal:4.4', 'white:6');
const WOOD = { core: MAT.oak, loose: ALU, tear: { size: [3.4, 0, 1], share: 0.35 } };

export const CAHSE05 = H.structure(1, 2, (m) => {
    H.breach(m, X1, 46, 23, 11);
    m.group('house', 0);
    caravan(m);
    m.group('roof', 0.4);
    roof(m);
    m.group('garden', 0.6);
    canvas(m); garden(m); behind(m);
}, { ruin, garrison: { doors: false } });

function caravan(m) {
    H.storeys(m, STRAIGHT, FLOOR, [TOP - FLOOR], COAT, {
        E: [[['d', 28.6, { kind: 'steel', mat: H.plate('white:5.8'), frame: ALU, stoop: { wide: 11, deep: 4.6, mat: MAT.board, foot: MAT.oak, rail: null } }], ['p', 45]]],
        W: [[['p', 28.4], ['o', 41.6], ['p', 54.4]]], S: null, N: null,
    }, { ...WOOD, t: 1.2, foot: null, lit: 0.4, inside: furniture, floorIn: MAT.lino, lining: LINING, column: MAT.oak, ports: { E: 0, W: 0 }, window: { w: 10.6, h: 7.4, sill: 7.6, bars: [1, 4], mat: ALU, ledge: null, head: 'trim', headMat: ALU, look: 'curtain' } });
    m.box(X0, STRAIGHT[1], LOW, X1, STRAIGHT[3], FLOOR, TEAL, { bottom: MAT.void, open: true });
    for (const end of ENDS) bow(m, ...end);
    for (const side of ['E', 'W']) H.onWall(m, side, STRAIGHT, 0, 0, () => {
        wheelArch(m, ...AXLES, LOW); for (const y of AXLES) roadWheel(m, y);
        m.detail(() => { for (const [a, b] of side === 'E' ? [[9.6, 23.8], [33.4, 73.6]] : [[9.6, 73.6]]) m.box(a, -0.1, LINE - 0.4, b, 0.25, LINE + 0.4, ALU); m.box(STRAIGHT[1], -0.3, TOP - 0.7, STRAIGHT[3], 0.3, TOP + 0.2, ALU); });
        for (const y of side === 'W' ? [28.4, 54.4] : []) visor(m, y - 5.3, y + 5.3, 21, TEAL);
    });
    for (const x of [7, 24]) for (const y of [13, 70]) prop(m, x, y, LOW);
}
// One bent end, in the frame of the wall it replaces: sides, front with its window, the skin that runs over into the roof, the edges in bright metal.
function bow(m, side, at, deep, knee, [mid, sill, w, h]) {
    const letter = H.LETTER[H.sideOf(side)], rx = deep - 2, rz = TOP - knee, hole = { a: mid - w / 2, z: sill, w, h, deep: 1.04, flat: true };
    const profile = (n, o = 0) => [[0, LOW + o], [deep - 2.2, LOW + o], [deep - o, LOW + 2.4], ...Array.from({ length: n + 1 }, (_, i) => { const a = ((TAU / 4) * i) / n; return [2 + (rx - o) * Math.cos(a), knee + (rz - o) * Math.sin(a)]; }), [0, TOP - o]];
    H.on(m, side, at, 0, 0, () => {
        const skin = (line, x0, x1, mats) => { for (const [i, mat] of mats) m.skin(line.slice(...i).map(([y, z]) => [[x0, y, z], [x1, y, z]]), mat, { closed: false, crease: 40 }); };
        const shell = (n) => { const line = profile(n); for (const [x, s] of [[X0, -1], [X1, 1]]) m.poly(line.map(([y, z]) => [x, y, z]), [s, 0, 0], COAT); skin(line, X0, X1, [[[0, 2], MAT.void], [[1, 3], TEAL], [[3], WHITE]]); };
        m.core(() => shell(2)); m.detail(() => m.level(() => shell(4), () => shell(9)));
        H.inner(m, () => m.texels(2, () => { const line = profile(4, 1.2); for (const [x, s] of [[X0 + 1.2, 1], [X1 - 1.2, -1]]) m.poly(line.map(([y, z]) => [x, y, z]), [s, 0, 0], LINING); m.skin(line.slice(3).map(([y, z]) => [[X1 - 1.2, y, z], [X0 + 1.2, y, z]]), LINING, { closed: false, crease: 40 }); m.poly([[X0 + 1.2, -1.2, FLOOR], [X1 - 1.2, -1.2, FLOOR], [X1 - 1.2, deep - 1.2, FLOOR], [X0 + 1.2, deep - 1.2, FLOOR]], [0, 0, 1], MAT.lino); }));
        H.wall(m, 'S', deep, X0, X1, LOW + 2.4, knee, { mat: COAT, t: 1.2, holes: [hole], lining: LINING, ...WOOD });
        m.push().move(hole.a, deep, sill); H.windowIn(m, w, h, { flat: true, t: 1.2, port: portOf(m, letter, w, h, false), bars: [3, 1], mat: ALU, ledge: null, head: 'trim', headMat: ALU, look: 'curtain', lit: side === 'S' }); m.pop();
        m.detail(() => { for (const x of [X0, X1]) m.level(() => m.pipe(profile(4).slice(1).map(([y, z]) => [x, y, z]), 0.3, ALU, { n: 3 }), () => m.pipe(profile(9).slice(1).map(([y, z]) => [x, y, z]), 0.3, ALU, { n: 5 })); });
        if (side === 'N') { m.move(0, deep, 0); return drawbar(m, 15.5, LOW + 0.6); }
        // Lamps, number plate, spare wheel in its cover.
        m.detail(() => { for (const x of [X0 + 1.9, X1 - 1.9]) m.box(x - 0.8, deep - 0.1, 6, x + 0.8, deep + 0.4, 7.1, H.lamp('red')); m.box(X0 + 0.4, deep - 0.4, 4.4, X1 - 0.4, deep + 1, 5.3, ALU, { bevel: 0.2 }); H.sign(m, 9.8, 5.7, 14, 7, 'SURF', { ink: 'ink:4', ground: 'gold:5.4', thick: 0.15, y: deep }); });
        m.push().move(22.2, deep - 0.2, 10).rotX(-TAU / 4); m.detail(() => m.round(3, (n) => { m.lathe(0, 0, [[2.9, 0], [2.9, 1.2], [2.5, 1.7], [0.2, 1.9]], WHITE, { n, smooth: true }); m.lathe(0, 0, [[1.7, 1.75], [1.6, 1.98], [0.1, 2]], TEAL, { n }); })); m.pop();
    });
}
function furniture(m, { rect: [x0, , x1], z, top }) {
    m.at(0, 0, z, () => m.texels(2, () => {
        H.partition(m, 'x', 37.4, x0, 14, 0, top - z, { mat: LINING }); H.partition(m, 'x', 47, x0, 14, 0, top - z, { mat: LINING }); H.partition(m, 'y', 14, 37, 47.4, 0, top - z, { mat: LINING, doors: [{ a: 42.2, w: 6.4 }] });
        H.put(m, 'kitchen', x0 + 0.1, 54, -1, { w: 12 }); H.put(m, 'table', x1 - 3.4, 50, 0, { w: 5, l: 6 }); H.put(m, 'cupboard', x0 + 0.2, 27, -1, { w: 9 });
        H.put(m, 'sofa', 15.5, 73.2, 2, { w: 18, colour: 'orange:4.4' }); H.put(m, 'bed', X0 + 1.5, 14.8, -1, { wide: 9, colour: 'gold:4.8' });
    }));
}

function roof(m) {
    const [x0, y0, x1, y1] = STRAIGHT;
    H.slope(m, [[x1, y0, TOP], [x1, y1, TOP], [x0, y1, TOP], [x0, y0, TOP]], { mat: WHITE, flat: true, thick: 0.6 });
    m.fine(() => { for (let y = y0; y <= y1; y += 8.2) if (!H.isTorn(m, 15, y, TOP, 4)) m.box(x0 + 0.2, y - 0.2, TOP - 0.1, x1 - 0.2, y + 0.2, TOP + 0.15, ALU); });
    roofCooler(m, 15.4, 31, TOP); H.vent(m, 8, 57, TOP, { h: 4.4, r: 0.9 }); H.antenna(m, 23.6, 24, TOP, { kind: 'yagi', h: 15, turn: 0.4 });
    if (m.damaged) return;
    // The long board on its rack, the hatch with its lid open.
    m.detail(() => { for (const y of [37.4, 50]) m.box(20.2, y - 0.3, TOP - 0.1, 26, y + 0.3, TOP + 0.9, ALU); });
    m.push().move(23.2, 57, TOP + 1.2).rotX(TAU / 4); surfboard(m, { l: 25, w: 4.6, c: 'gold:5.2', stripe: 'red:4.4' }); m.pop();
    m.detail(() => { m.box(12, 50.4, TOP - 0.1, 18.4, 56, TOP + 0.8, ALU, { top: MAT.void }); m.push().move(15.2, 50.6, TOP + 0.9).rotX(0.5); m.box(-3.3, 0, 0, 3.3, 5.8, 0.4, H.FROST); m.pop(); });
}
// The canvas and what stands under it.
function canvas(m) {
    m.box(28.3, 53.4, -0.3, 39.4, 74.4, 0.5, DECK);
    H.on(m, 'E', X1, 0, 0, () => canvasRoof(m, 53, 74, 21.4, { out: 12, fall: 3.8, mat: CANVAS, ground: 0.5, torn: m.damaged }));
    if (m.damaged) { H.debris(m, 34, 46, { r: 7, n: 8, mats: [ALU, MAT.oak] }); foldingChair(m, 34, 70, 0.5, 2.2, 'teal:4.2'); return; }
    H.gardenTable(m, 34.6, 63.6, 0.5, { colours: null, chairs: [], r: 2.8 });
    foldingChair(m, 34, 57.4, 0.5, 0.1); foldingChair(m, 34.8, 70.4, 0.5, 2.2, 'teal:4.2');
    m.detail(() => { m.box(28.9, 60, 0.5, 31.7, 64.2, 3.2, H.plate('white:5.6'), { bevel: 0.2 }); m.box(28.7, 59.8, 3.1, 31.9, 64.4, 4, H.plate('red:4.2'), { bevel: 0.3 }); });
    lampString(m, [38.7, 53.6, 17.8], [27.4, 34.4, 23.4], { sag: 1.2 });
}
function garden(m) {
    if (!m.damaged) kettleGrill(m, 34, 44.6);
    m.core(() => m.cyl(33.8, 11.6, -0.2, 1, 5.6, 5.6, H.gravel('sand:5.2'), { n: 7 })); m.detail(() => m.cyl(33.8, 11.6, -0.2, 0.3, 5, 4.7, H.gravel('sand:5.2'), { n: 11 })); H.stoneRow(m, Array.from({ length: 9 }, (_, i) => [33.8 + 5 * Math.cos((TAU * i) / 9), 11.6 + 5 * Math.sin((TAU * i) / 9)]), 0, { closed: true });
    agave(m, 32.4, 10.4, { z: 0.2 }); flamingo(m, 35.4, 14, { turn: 0.6 }); flamingo(m, 35.8, 8.6, { turn: 0.2, low: true });
    H.on(m, 'E', X1, 0, 0, () => { m.push().move(16.4, 3.6, 0).rotX(0.14); surfboard(m); m.pop(); if (!m.damaged) wetsuit(m, 36.2, 19.6); });
    H.pot(m, 31, 24.8, 0, { r: 1.4, plant: 'orange:5' }); H.letterBox(m, 36.8, 77.4, { c: 'teal:4', h: 8 });
}
// Side without sun: post with the electricity, cable, bicycle, flap of the boiler.
function behind(m) {
    m.box(0.4, 15.4, -0.3, 2, 17, 8.4, MAT.oak); m.detail(() => { m.box(0.2, 15, 5.4, 2.2, 17.4, 8.2, H.plate('steel:5'), { bevel: 0.2 }); m.cable([1.4, 16.4, 5.6], [X0 + 0.1, 24, 6.4], 4.4, 0.16, H.rubber('orange:4.6'), { n: 4 }); });
    H.on(m, 'W', X0, 0, 0, () => m.detail(() => { m.box(35.6, -0.1, 7, 38.6, 0.2, 11, ALU, { front: H.louvre('steel:5.4', 0.6) }); m.box(59, -0.1, 6.6, 63, 0.2, 10.4, ALU, { front: TEAL }); }));
    if (!m.damaged) H.bicycle(m, 2, 66, 0, { turn: 1, c: 'red:4' });
}

// Frame and axles, the bent hoops of the roof, ragged sheet, what does not burn: cooker and fridge.
function ruin(m) {
    const hoop = (y, from, to) => m.pipe(Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (from + ((to - from) * i) / 6); return [15.5 - 11 * Math.cos(a), y + 1.5 * Math.sin(a * 2), 4 + 19 * Math.sin(a) ** 0.6]; }), 0.42, MAT.rust, { n: 4 });
    for (const x of [9, 22]) m.box(x - 0.6, 8.6, 2, x + 0.6, 74.4, 3.6, MAT.rust);
    m.box(X0 + 0.4, 9, 3.5, X1 - 0.4, 74, 4.1, MAT.darkwood); m.detail(() => { for (let y = 12; y < 74; y += 9) m.box(X0 + 0.6, y - 0.4, 2.4, X1 - 0.6, y + 0.4, 3.6, MAT.rust); });
    for (const side of ['E', 'W']) H.onWall(m, side, STRAIGHT, 0, 0, () => { raggedSheet(m, 9, 74, 3.4, side === 'E' ? 12 : 15, BURNT, { seed: side === 'E' ? 1 : 5 }); for (const y of AXLES) { m.push().move(y, -1, 2).rotX(-TAU / 4); m.lathe(0, 0, [[1.9, 0], [1.9, 1.5], [0.9, 1]], MAT.rust, { n: 8 }); m.pop(); } });
    for (const [side, at] of [['S', 74.6], ['N', 8.4]]) H.on(m, side, at, 0, 0, () => raggedSheet(m, X0, X1, 3.4, 9, BURNT, { seed: 9 }));
    hoop(18, 0, 1); hoop(33, 0, 0.62); hoop(60, 0.1, 1);
    m.box(6, 50, 4, 11, 55, 15, H.plate('white:4.4')); m.box(6, 56, 4, 11, 61, 11, MAT.iron); m.detail(() => m.box(5.9, 49.8, 11.4, 11.3, 55.2, 11.8, MAT.black));
    H.rubble(m, 17, 26, { z: 4, r: 7, h: 3, kind: 'steel' }); H.rubble(m, 18, 58, { z: 4, r: 8, h: 3.6, kind: 'steel' }); H.debris(m, 33, 44, { r: 7, n: 12, mats: [MAT.rust, MAT.darkwood] });
    m.point('fire', 15, 40, 8).point('smoke', 15, 30, 8); H.scorch(m, 15, 42, 8, 27, 1.1);
}
