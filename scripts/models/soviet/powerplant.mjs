// NAPOWR, coal power station of the Soviets: turbine hall of brick with two sets of machines behind tall windows, boiler house of riveted sheet in a frame
// of concrete, a brick stack, the coal yard with the skip that climbs to the bunkers, and the switch yard, where two columns of porcelain with polished
// balls keep the high tension apart, not always with success.
import { BRICK, BRICKDARK, COARSE, GILT, H, M, MAT, TAU, TEAM, arc, banner, barrow, bushing, castStar, cat, cooler, flash, heap, shovel, sparkColumn, stack, turboset } from './own.mjs';

// Plot 120 x 80: turbine hall, boiler house, foot of the stack, coal yard, switch yard with its columns and the height of their balls.
const HALL = [5, 38, 75, 75], BOILER = [24, 5, 57, 40], STACK = [67.4, 15.6], COAL = [2, 3, 21, 36], GRID = [79.6, 3, 118, 77], COLUMNS = [[97, 21], [97, 59]], BALL = 62;
const YARD = 0.8, FLOOR = 3.5, EAVES = FLOOR + 31, TOP = FLOOR + 60, X = [12.4, 26.2, 40, 53.8, 67.6];
const steel = H.plate('gun:4.4'), skin = H.sheet('gun:4.2', 0, 2.4), roofing = H.sheet('gun:4.6', 0, 2.4), frames = H.plate('steel:3.4'), black = M.paint('ink:5', { kind: 'masonry', surface: 'gravel', grain: 0.5, spread: 3 });

export const powerplant = H.structure(3, 2, (m) => {
    H.breach(m, 73, 75, 27, 14); H.breach(m, 56, 20, 56, 9.5);
    m.group('base', 0);
    H.yard(m, [1, 1, 119, 79], YARD);
    m.group('boiler', 0.06);
    boilerHouse(m);
    m.group('hall', 0.16);
    hall(m);
    m.group('stack', 0.3);
    chimney(m);
    m.group('coal', 0.45);
    coalYard(m);
    m.group('grid', 0.55);
    grid(m);
}, { budget: 'works', garrison: { doors: false } });

function hall(m) {
    const big = { w: 9, h: 19, sill: 6.6, bars: [3, 5], head: 'arch', headMat: COARSE, mat: frames, look: 'open' }, warm = { ...big, lit: true, look: 'blind' }, a = H.storeys(m, HALL, FLOOR, [31], BRICK, {
        S: [X.map((x) => (x === X[3] ? ['D', x, { transom: 5, kind: 'steel', mat: TEAM, light: false, stoop: { wide: 19, deep: 3.6, side: '-' }, surround: COARSE }] : ['w', x, x === X[0] || x === X[4] ? warm : big]))],
        E: [[['w', 45.6, { ...big, w: 7 }], ['w', 67.4, { ...warm, w: 7 }]]], W: [[['w', 47, { ...warm, w: 7 }], ['w', 66, { ...big, w: 7 }]]], N: [[['w', 14.4, big], ['w', 66.4, { ...big, w: 7 }]]],
    }, { inside: machines, ports: { S: 3, W: 1, N: 1, E: 0 }, lit: 0, foot: COARSE, lining: H.plaster('white:5') });
    H.piers(m, HALL, FLOOR, a.top, { mat: BRICKDARK, wide: 3, out: 0.8, foot: 1.6 });
    H.onWall(m, 'S', HALL, 0, 0, () => { for (const x of [19.3, 33.1, 46.9, 60.7]) H.pilaster(m, x, FLOOR, a.top, { mat: BRICKDARK, wide: 2.8, out: 0.8, foot: 1.6 }); });
    for (const side of ['W']) H.onWall(m, side, HALL, 0, 0, () => H.pilaster(m, 56.5, FLOOR, a.top, { mat: BRICKDARK, wide: 2.8, out: 0.8, foot: 1.6 }));
    H.ring(m, HALL, a.top - 2.4, 2.2, 1.15, 0.2, COARSE, { drop: 0.5, inside: false });
    const r = H.gable(m, HALL, a.top, { axis: 'x', pitch: 23, over: 2, end: 1.4, mat: roofing, wall: BRICK, trim: steel, course: 99, window: null, pipes: { S: [], N: [60] } });
    // The pipes of the south eaves run down on the corner piers.
    H.on(m, 'S', HALL[3] + 1.02, 0, 0, () => { for (const x of [6.2, 73.8]) H.pipeDown(m, x, a.top - 0.3, YARD, { from: 1.2 }); });
    lantern(m, r.ridge);
    // The gable over the switch yard: star, name, the bushings through which the current leaves.
    H.on(m, 'E', HALL[2], 0, 0, () => { m.detail(() => { m.push().move(56.5, 0, a.top + 2).rotX(-TAU / 4); m.lathe(0, 0, [[4.6, 0], [4.6, 0.7], [3.9, 1], [3.9, 0.5]], COARSE, { n: 18, bottom: null, top: TEAM }); m.pop(); }); castStar(m, 56.5, a.top + 2, 3.2, { y: 0.5 }); });
    H.on(m, 'S', HALL[3], 0, 0, () => { m.box(X[3] - 6.9, -0.2, FLOOR + 24, X[3] + 6.9, 1, FLOOR + 28.2, steel); H.sign(m, X[3] - 6.6, FLOOR + 24.3, X[3] + 6.6, FLOOR + 27.9, 'POWER 1', { ground: 'team:3.4', ink: 'white:6.4', y: 0.95 }); });
}
// Lantern on the ridge: it lets the heat of the machines out.
function lantern(m, ridge) {
    const R = [15, 51.6, 65, 61.4], z = ridge - 2.6, top = ridge + 3.2, glass = H.once('lantern', () => M.glass('glass:3.4', { px: 3.2, py: 6, frame: 'steel:3.4', lit: 0.35 }));
    m.box(R[0], R[1], z, R[2], R[3], top, steel, { front: glass, back: glass, side: steel, skip: '-z +z' });
    m.detail(() => { for (let x = R[0]; x <= R[2]; x += 6.25) m.box(x - 0.35, R[1] - 0.25, z, x + 0.35, R[3] + 0.25, top + 0.1, steel); });
    m.gable(R[0], R[1], R[2], R[3], top, 2.6, 'x', H.sheet('team:4.2', 0, 2.4), steel, 1.2, 0.6);
    // The cat has found the warmest place of the works.
    m.push().move(41.6, 60.4, top + 0.88).rotX(-0.42); cat(m, 0, 0, 0.1, { turn: 0.7 }); m.pop();
    for (const x of [27, 53]) H.vent(m, x, 56.5, top + 2, { kind: 'cowl', r: 1.7, h: 6, point: 'steam' });
}
// Two turbines on a floor of tiles, a crane under the roof, lamps, the board with the gauges on the north wall.
function machines(m, { rect: [x0, y0, x1, y1], z }) {
    m.at(0, 0, z, () => {
        for (const [i, x] of [22, 53].entries()) turboset(m, x, 52.4, 0.1, { l: 25, mat: i ? H.plate('teal:4.4') : TEAM });
        m.box(38, y0 + 5, 20.6, 40.4, y1 - 0.4, 23.4, H.plate('gold:4.4')); for (const y of [y0 + 1, y1 - 1]) m.beam([x0, y, 19.8], [x1, y, 19.8], 1.2, 1.6, MAT.steel);
        m.box(37.4, 60, 23.4, 41, 65, 25.4, H.plate('gold:4.4')); m.rod([39.2, 62.4, 23.6], [39.2, 62.4, 13.8], 0.14, MAT.black, { n: 4 }); m.box(38.6, 62, 12.6, 39.8, 62.8, 14, MAT.steelDark);
        for (const x of [16, 31, 47, 62]) H.pendant(m, x, 60, 28.9, { colour: 'warm', drop: 5 });
        m.box(28, y0 + 0.2, 0, 50, y0 + 1.8, 14, H.plate('teal:4.4')); m.fine(() => { for (let i = 0; i < 7; i++) { m.push().move(30 + i * 3, y0 + 1.8, 10).rotX(-TAU / 4).cyl(0, 0, 0, 0.2, 0.8, 0.8, H.plate('white:5.6'), { n: 9 }).pop(); } });
    });
}

// Tall and dark: riveted sheet between posts of concrete, long windows full of soot, the bunkers under the roof.
function boilerHouse(m) {
    const tall = { w: 7, h: 17, sill: 4, bars: [2, 5], head: 'none', ledge: COARSE, mat: frames, frost: true }, row = (list) => list.map((c) => ['w', c, tall]), a = H.storeys(m, BOILER, FLOOR, [22, 24, 14], [BRICK, skin, skin], {
        S: ['.', '.', '.'], N: [[['w', 32, { ...tall, h: 12, sill: 6 }], ['D', 48.4, { floor: FLOOR - YARD, kind: 'steel', mat: TEAM, stoop: { side: '-', deep: 3.7, wide: 17 }, light: 'warm' }]], row([32, 48.4]), '.'],
        E: [[['w', 32.6, { ...tall, h: 12, sill: 6 }]], row([13, 32.6]), '.'], W: ['.', row([29.4]), '.'],
    }, { inside: 'empty', ports: 0, lit: 0.5, foot: COARSE, lining: MAT.plasterIn, core: MAT.steelDark });
    // The frame of concrete that carries it.
    H.piers(m, BOILER, YARD, a.top - 0.4, { mat: COARSE, wide: 3, out: 0.9, foot: 0 });
    for (const [side, list] of [['N', [40.4]], ['E', [22.8]], ['W', [16, 22.6]]]) H.onWall(m, side, BOILER, 0, 0, () => { for (const x of list) H.pilaster(m, x, YARD, a.top - 0.4, { mat: COARSE, wide: 2.6, out: 0.9 }); });
    for (const z of [FLOOR + 21, FLOOR + 45]) H.ring(m, BOILER, z, 1.8, 0.7, 0.2, COARSE, { drop: 0.3, inside: false });
    H.flatRoof(m, BOILER, a.top, { parapet: 5, mat: COARSE, drains: [['N', 27.4]], hatch: [51, 34], lightning: true });
    // Head of the hoist with the pulley, two big ventilators, the flue that leads to the stack.
    const z = a.top;
    m.box(20.4, 7.6, z - 11, 33.6, 21.4, z + 15, skin, { top: MAT.felt }); m.detail(() => { H.ring(m, [20.4, 7.6, 33.6, 21.4], z + 14, 1.3, 0.5, 0.3, steel, { inside: false }); m.box(20.1, 9.6, z - 9, 20.5, 19.4, z + 11, MAT.void); H.onWall(m, 'E', [20.4, 7.6, 33.6, 21.4], 0, 0, () => { m.box(11.9, -0.1, z + 5.4, 17.1, 0.14, z + 10.6, H.FROST); H.frame(m, 11.5, z + 5, 17.5, z + 11, 0.5, -0.1, 0.45, frames); m.box(14.3, 0, z + 5.2, 14.7, 0.36, z + 10.8, frames); }); });
    for (const y of [13, 27]) { m.box(41.6, y - 4, z, 49.6, y + 4, z + 3, steel); H.vent(m, 45.6, y, z + 2.6, { kind: 'turbine', r: 2.6, h: 6.4, point: 'vent' }); }
    H.onWall(m, 'E', BOILER, 0, 0, () => banner(m, 22.8, z - 3.4, { w: 7.4, h: 34 }));
    H.on(m, 'N', BOILER[1], 0, YARD, () => { H.switchbox(m, 36.6, 5, { w: 5, to: 0 }); });
}
function chimney(m) {
    const [x, y] = STACK;
    m.box(x - 7.6, y - 7.6, -2, x + 7.6, y + 7.6, 13, BRICKDARK); m.box(x - 8.1, y - 8.1, 13, x + 8.1, y + 8.1, 14.6, COARSE, { bevel: 0.6 });
    m.detail(() => { m.box(x - 8, y - 8, 0, x + 8, y + 8, 3, COARSE); H.on(m, 'S', y + 7.6, 0, 0, () => { m.box(x - 2.6, -0.1, 3.4, x + 2.6, 0.3, 9, MAT.iron); m.fine(() => { for (const z of [4.4, 7.8]) m.box(x - 2.9, 0.25, z, x - 1.4, 0.5, z + 0.5, MAT.steelDark); m.box(x + 1.4, 0.3, 5.8, x + 1.9, 0.8, 7, MAT.zinc); }); }); });
    stack(m, x, y, 14.4, 111, { r0: 6.2, r1: 4, mat: BRICK, head: BRICKDARK, hoops: 8, climb: 0, rungsFrom: 22, band: [[88, 94, H.plate('team:4.2')], [94, 100, H.plate('white:5.4')], [100, 106, H.plate('team:4.2')]] });
    // Cooler for the water of the condensers, two pipes to the hall.
    cooler(m, 68, 29.4, YARD, { w: 15, d: 8.4, h: 11, part: 'cooler' });
    m.detail(() => { for (const q of [64.6, 71.4]) H.tube(m, [[q, 33.2, 5], [q, 35.4, 5], [q, 35.4, 9.6], [q, 38.4, 9.6]], 0.8, H.plate(q > 68 ? 'teal:4.2' : 'steel:4.6')); });
    H.duct(m, [[56, y, 30], [x, y, 30]], 7, 8, { mat: H.plate('steel:3.6'), ground: 14.6, feet: 0 });
}

// Coal yard: a wall of sleepers on two sides, the heap, the skip on its rails.
function coalYard(m) {
    const [x0, y0, x1, y1] = COAL, board = MAT.darkwood;
    for (const [a, b, c, d] of [[x0, y0, x1, y0 + 1.2], [x0, y0 + 1.2, x0 + 1.2, y1]]) m.box(a, b, 0, c, d, 7.6, board);
    m.detail(() => { for (let y = y0 + 0.4; y < y1; y += 8) m.box(x0 - 0.5, y, 0, x0 + 1.8, y + 1.3, 8.8, MAT.oak); for (let x = x0 + 8; x < x1; x += 8) m.box(x, y0 - 0.5, 0, x + 1.3, y0 + 1.8, 8.8, MAT.oak); });
    heap(m, 10.6, 26, YARD, 8.2, 9, 8.4, { mat: black, seed: 4, lumps: 34 });
    // Pit, two rails up to the bunkers on trestles, the skip that travels on them.
    const a = [6.6, 14.5, 2.4], b = [22, 14.5, 72], way = b.map((v, i) => v - a[i]);
    m.box(2.6, 9.6, -1.4, 13, 19.4, YARD + 1, COARSE, { top: MAT.void }); H.ring(m, [2.6, 9.6, 13, 19.4], YARD, 1.6, 0.3, 0.8, COARSE, {});
    for (const s of [-1, 1]) { m.beam([a[0], a[1] + s * 3.2, a[2]], [b[0], b[1] + s * 3.2, b[2]], 1, 1.4, steel); }
    m.detail(() => { for (let i = 0; i <= 11; i++) { if (i === 10) continue; const t = i / 11, p = a.map((v, k) => v + way[k] * t); m.beam([p[0], p[1] - 3.2, p[2]], [p[0], p[1] + 3.2, p[2]], 0.5, 0.5, steel); if (i < 11) { const q = a.map((v, k) => v + way[k] * (i + 1) / 11), s = i & 1 ? 1 : -1; m.beam([p[0], p[1] + s * 3.2, p[2]], [q[0], q[1] - s * 3.2, q[2]], 0.35, 0.35, steel); } } });
    for (const t of [0.32, 0.66]) { const p = a.map((v, k) => v + way[k] * t); for (const s of [-1, 1]) m.beam([p[0], p[1] + s * 3.2, p[2] - 0.4], [23.6, p[1] + s * 3.2, p[2] - 5], 0.8, 0.8, steel); }
    m.part('skip', { parent: 'coal', pivot: [a[0], a[1], a[2] + 3] });
    m.push().move(a[0] - 0.4, a[1], a[2] + 2.6).rotY(-0.22);
    m.loft([[[-3.4, -2.7, 0], [0.4, -2.7, 0], [0.4, 2.7, 0], [-3.4, 2.7, 0]], [[-4.6, -2.7, 6.6], [0.4, -2.7, 6.6], [0.4, 2.7, 6.6], [-4.6, 2.7, 6.6]]], TEAM, { crease: 1, end: black });
    m.detail(() => { H.ring(m, [-4.6, -2.7, 0.4, 2.7], 6, 0.7, 0.2, 0.2, steel, { inside: false }); for (const s of [-1, 1]) for (const z of [0.8, 5.4]) m.push().move(0.6, s * 3.2, z).rotX(TAU / 4).cyl(0, 0, -0.4, 0.4, 0.8, 0.8, MAT.steelDark, { n: 9 }).pop(); m.beam([0.2, 0, 6.6], [0.9, 0, 9], 0.4, 0.4, steel); });
    m.pop();
    m.part('coal');
    m.anim('NAPOWR_SKIP', { kind: 'slide', part: 'skip', way: way.map((v) => v * 0.86), seconds: 26 });
    m.detail(() => m.rod([a[0] + 0.9 + way[0] * 0.13, a[1], a[2] + 9 + way[2] * 0.02], [b[0] + 0.6, b[1], b[2] + 1], 0.12, MAT.black, { n: 3 }));
    barrow(m, 17.6, 33.4, YARD, { turn: 0.12, load: black }); m.push().move(2.9 + 0.8, 32.4, YARD).rotY(-0.14).rotZ(0.4); m.detail(() => shovel(m)); m.pop();
}

// Switch yard behind a fence: gravel, two columns with balls, the transformer, a portal that carries the lines from the hall.
function grid(m) {
    const [x0, y0, x1, y1] = GRID, z = YARD + 0.3;
    m.detail(() => m.box(x0 + 0.6, y0 + 0.6, YARD - 0.2, x1 - 0.6, y1 - 0.6, z, MAT.gravel));
    for (const [x, y] of COLUMNS) sparkColumn(m, x, y, YARD, BALL);
    H.transformer(m, 97.4, 40, z, { w: 17, d: 11, h: 14, mat: TEAM, turn: 1 });
    // The lines: bushings in the gable, strings of insulators on the portal, down to the transformer and up to the balls.
    const lines = [53, 56.5, 60];
    H.on(m, 'E', HALL[2], 0, 0, () => { for (const y of lines) bushing(m, y, FLOOR + 19.8); });
    for (const y of [47, 66]) H.column(m, 84.4, y, z, 32, { size: 2, mat: steel, foot: 1.4, axis: 'y' });
    H.truss(m, [84.4, 47, 32], [84.4, 66, 32], { h: 3.4, n: 5, mat: steel });
    m.detail(() => { for (const [i, y] of lines.entries()) { H.insulator(m, 84.4, y, 23.2, 5.6, { r: 0.9 }); m.cable([81.9, y, FLOOR + 22.4], [84.4, y, 23.3], 0.4, 0.16, MAT.black, { steps: 5, n: 3 }); m.cable([84.4, y, 23.3], [94.76, 40 + (i - 1) * 3.06, z + 16.2], 1, 0.16, MAT.black, { steps: 7, n: 3 }); } });
    m.detail(() => { for (const [i, [x, y]] of COLUMNS.entries()) m.cable([99.38, i ? 44.6 : 35.4, z + 17.8], [x, y + (i ? -5.8 : 5.8), BALL - 5.4], 1.2, 0.18, MAT.black, { steps: 7, n: 3 }); });
    arc(m, 'NAPOWR_A', [97, 24.8, BALL + 1.6], [97, 55.2, BALL + 1.6], { knob: [97, 21, BALL + 4.2], seconds: 0.9 });
    arc(m, 'NAPOWR_AB', [93, 60, BALL], [76.4, 56.5, EAVES + 17], { knob: [97, 59, BALL + 4.2], amp: 2.8, steps: 8, seconds: 0.7, count: 4 });
    // Rod on the gable that catches what jumps off.
    H.bar(m, [75.6, 56.5, EAVES + 8], [76.2, 56.5, EAVES + 16], 0.3, MAT.copper); m.ball(76.4, 56.5, EAVES + 17, 1.1, GILT, { n: 8, rows: 6 });
    H.fence(m, [[102, y1], [x1, y1], [x1, y0], [x0, y0], [x0, 26]], { kind: 'mesh', z: YARD, h: 15 }); H.fence(m, [[x0, 77], [88, y1]], { kind: 'mesh', z: YARD, h: 15 });
    m.detail(() => { for (const [a, b] of [[88.4, 94.8], [95.2, 101.6]]) { H.frame(m, a, YARD + 0.6, b, YARD + 14.6, 0.4, y1 - 0.2, y1 + 0.2, MAT.galvanised); } });
    m.detail(() => { for (const [a, b] of [[88.8, 94.4], [95.6, 101.2]]) m.poly([[a, y1, YARD + 1], [b, y1, YARD + 1], [b, y1, YARD + 14.2], [a, y1, YARD + 14.2]], [0, 1, 0], MAT.wire); });
    H.on(m, 'S', y1 + 0.2, 0, 0, () => { flash(m, 91.6, YARD + 9.4, 2.2); H.sign(m, 105, YARD + 7, 113, YARD + 11.4, '6000 V|KEEP OUT', { ground: 'gold:4.6', ink: 'ink:4' }); });
    H.on(m, 'E', x1 + 0.2, 0, 0, () => { flash(m, 58, YARD + 9, 2.4); m.box(20.4, 0, YARD + 5.2, 32.6, 0.5, YARD + 12.8, MAT.oak); H.sign(m, 20.9, YARD + 5.6, 32.1, YARD + 12.4, 'DAYS WITHOUT|ACCIDENT|0', { ground: 'white:5.8', ink: 'red:4', y: 0.45 }); });
    // Cubicle with the switches, a lamp over it.
    m.box(108, 63, YARD, 115.4, 72.4, YARD + 13, H.plate('steel:4.2'), { top: steel }); m.detail(() => { m.box(107.6, 62.6, YARD + 13, 115.8, 72.8, YARD + 13.7, steel); H.on(m, 'W', 108, 0, YARD, () => { for (const y of [64, 68.4]) { m.box(y, -0.1, 1, y + 3.6, 0.2, 12, H.plate('steel:4.6')); m.box(y + 0.5, 0.2, 9, y + 3.1, 0.3, 11, H.louvre('gun:4', 0.6)); m.box(y + 2.8, 0.2, 5.6, y + 3.2, 0.5, 7, MAT.black); } }); });
    H.streetLamp(m, 114.6, 7, { z: YARD, h: 40, turn: 1.5 });
    if (m.damaged) m.detail(() => { H.rubble(m, 70, 71.6, { z: YARD, r: 5, h: 2.6 }); });
}
