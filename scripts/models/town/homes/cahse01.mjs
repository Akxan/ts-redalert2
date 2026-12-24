// CAHSE01, wooden house of a family with small children, built around 1925: 7.5 x 5 m, two storeys and an attic behind two dormers, a porch along the whole
// front, a brick chimney up the west gable. The garage came later, the car does not fit: father has the bonnet open in the drive.
import { H, MAT } from '../../lib/house.mjs';
import { burntCar, car } from './car.mjs';
import { DECK, cornerBoards, den, hangingPot, hedge, hoop, picketFence, porch, rocker, shrub, sideTable, splinters, swinging, toyBall, tree, tricycle, tyreSwing, workBench } from './kit.mjs';

// Plot 120 x 80. House, floor, eaves; garage, its eaves; depth of the porch; middle of door and drive.
const MAIN = [12, 10, 72, 50], FLOOR = 4.9, EAVES = FLOOR + 48, GARAGE = [76, 10, 106, 47], LOW = 21.5, PORCH = 13, DOOR = 42, DRIVE = 91;
const siding = H.planks('cream:5.7'), slate = H.tile('cloth:3.2'), red = H.wood('red:3.7'), brick = H.brick('brick:3.8'), shutter = H.slats('red:3.7');
const WINDOW = { shutters: shutter, bars: [2, 2], head: 'hood', headMat: MAT.trim, ledge: MAT.trim }, PLAIN = { shutters: null, head: 'trim' };

export const CAHSE01 = H.structure(3, 2, (m) => {
    H.breach(m, 69, 49, 42, 13); H.breach(m, 20, 57, 26, 6, { fire: false });
    m.group('house', 0);
    house(m); garage(m);
    m.group('roof', 0.35);
    roof(m);
    m.group('garden', 0.6);
    front(m); garden(m);
}, { ruin, garrison: { doors: 1 } });

function house(m) {
    H.storeys(m, MAIN, FLOOR, [24, 24], siding, {
        S: [[['p', 22.7], ['d', DOOR, { stoop: { deep: PORCH, wide: 11, mat: DECK, foot: MAT.trim, rail: null } }], ['p', 61.3]], [['w', 22.7], ['w', DOOR, { shutters: null, bars: [2, 2], box: true }], ['w', 61.3]]],
        E: [['.'], [['w', 20], ['p', 38]]],
        N: [[['w', 21, PLAIN], ['d', 40, { kind: 'glazed', surround: undefined, mat: H.wood('white:5'), stoop: { side: '-', deep: 7.6 } }], ['o', 53], ['w', 64, PLAIN]], [['w', 21, PLAIN], ['o', 42], ['w', 62, PLAIN]]],
        W: [[['w', 19, PLAIN], ['w', 42]], [['w', 19, PLAIN], ['w', 42]]],
    }, { ...H.SPLINTER, ports: { S: 3, E: 1, N: 2, W: 2 }, lit: 0.34, foot: brick, window: WINDOW, door: { mat: red, surround: MAT.trim } });
    cornerBoards(m, MAIN, FLOOR, EAVES - 0.4);
    H.ring(m, MAIN, FLOOR - 0.2, 1.4, 0.55, 0, MAT.trim, { drop: 0.3, inside: false });
    H.on(m, 'S', MAIN[3], 0, 0, () => porch(m, MAIN[0], MAIN[2], PORCH, FLOOR, { posts: [13, 32.4, 51.6, 71], steps: [DOOR - 5.5, DOOR + 5.5], pier: brick }));
    H.shed(m, [MAIN[0], MAIN[3] - 0.15, MAIN[2], MAIN[3] + PORCH], FLOOR + 18.6, FLOOR + 23, 'S', { mat: slate, tiles: true, over: 1.2, trim: MAT.trim, thick: 1, pipes: [13] });
    // Chimney breast of the open fire: outside of the wall, narrower above the ground floor.
    m.texels(3, () => { m.box(6.4, 24.4, -2.4, 12.3, 36.6, 30, brick); m.loft([[[6.4, 24.4], [12.3, 24.4], [12.3, 36.6], [6.4, 36.6]].map((p) => [...p, 30]), [[7.2, 27.2], [12.3, 27.2], [12.3, 33.8], [7.2, 33.8]].map((p) => [...p, 36])], brick); });
    m.detail(() => m.box(6.1, 24.1, -0.5, 12, 36.9, 1.4, MAT.foot));
}
// Wooden garage with its door lifted under the ceiling: bench, shelves, the tail of the car.
function garage(m) {
    const [x0, y0, x1, y1] = GARAGE, gate = { a: DRIVE - 10, z: 0.5, w: 20, h: 17 };
    H.storeys(m, GARAGE, 0.5, [LOW - 0.5], siding, { S: null, E: [[['w', 30]]], N: [[['w', 90, PLAIN]]], W: ['.'] }, { ...H.SPLINTER, ports: { E: 1 }, lit: 0, inside: null, foot: MAT.foot, window: { ...WINDOW, look: 'blind' }, lining: H.planks('timber:3.8') });
    H.wall(m, 'S', y1, x0, x1, 0.5, LOW, { mat: siding, lining: H.planks('timber:3.8'), holes: [{ ...gate, flush: true }] });
    den(m, [x0 + 2.5, y0 + 2.5, x1 - 2.5, y1 - 2.3], 0.6, LOW - 2.1, '+y');
    cornerBoards(m, GARAGE, 0.5, LOW - 0.3, MAT.trim, 'NE SE');
    H.on(m, 'S', y1, gate.a, gate.z, () => {
        m.detail(() => H.frame(m, -1.3, 0, gate.w + 1.3, gate.h + 1.3, 1.3, 0, 0.35, MAT.trim, 'lrt'));
        // The leaf in one piece, with the springs and the handle.
        m.box(0.3, -13, gate.h - 0.8, gate.w - 0.3, 4.6, gate.h - 0.2, red); m.detail(() => { for (const x of [0.2, gate.w - 0.2]) m.rod([x, -0.6, 4], [x, 2.6, gate.h - 0.8], 0.2, MAT.zinc, { n: 5 }); m.box(gate.w / 2 - 1.4, 4.6, gate.h - 0.9, gate.w / 2 + 1.4, 5, gate.h - 0.4, MAT.zinc); });
        H.wallLamp(m, -3, 14.4, { reach: 2.2 });
        hoop(m, gate.w / 2, 24);
    });
    workBench(m, DRIVE, y0 + 2.6, 0.6, 0, { w: 20 });
}

function roof(m) {
    const main = H.gable(m, MAIN, EAVES, { axis: 'x', pitch: 45, mat: slate, wall: siding, window: [7.2, 8, 3.6], windowStyle: { head: 'trim', headMat: MAT.trim, bars: [2, 2] }, pipes: { S: [], N: [70.4] } });
    // The gutter of the front leads round the corner boards to the ground beside the porch.
    H.on(m, 'S', MAIN[3], 0, 0, () => H.pipeDown(m, 71.2, main.low - 1.2, FLOOR + 24.2, { from: 3 }));
    for (const [x, lit] of [[27, true], [57, false]]) H.on(m, 'S', 46.4, x, main.low + 5.4, () => H.dormer(m, { w: 10.4, h: 10.2, k: 1, wall: siding, roof: slate, windowStyle: { lit, bars: [2, 2] } }));
    H.gable(m, GARAGE, LOW, { axis: 'y', pitch: 36, mat: slate, wall: siding, window: null, pipes: { E: [45.4], W: [12] } });
    H.chimney(m, 9.65, 30.5, 35.8, main.ridge + 7, { w: 4.9, d: 6.6, mat: brick });
    H.antenna(m, 48, 30, main.ridge - 0.4, { kind: 'yagi', h: 14 });
}

// What one meets on the way from the street to the door.
function front(m) {
    const y = MAIN[3] + PORCH;
    H.path(m, [[DOOR, 69.8], [DOOR, 80]], { wide: 8 });
    picketFence(m, [[1.6, 78], [DOOR - 5.3, 78]]); picketFence(m, [[DOOR + 5.3, 78], [71, 78]]);
    m.detail(() => {
        H.gate(m, DOOR - 4, 78, 0, { open: -1.35 }); H.letterBox(m, DOOR + 7.4, 79.2, { z: 0, h: 8 });
        for (const [a, b, c] of [[15.4, 32, 'red:4.6'], [52.2, 67.8, 'gold:5.4']]) H.bed(m, [a, y + 0.3, b, y + 3.3], [c], { border: null, h: 0.7 });
    });
    shrub(m, 10.4, y + 2.4, 3.6, { flowers: 'blossom:5.6' }); shrub(m, 74, y + 1.6, 3, { flowers: 'blossom:5.6' });
    rocker(m, 19.6, 54.8, FLOOR, 0.1);
    m.detail(() => m.box(DOOR - 2.6, MAIN[3] + 0.8, FLOOR, DOOR + 2.6, MAIN[3] + 3.4, FLOOR + 0.16, H.cloth('brick:3')));
    if (m.damaged) { splinters(m, 63, 71, { n: 8 }); return; }
    rocker(m, 59.4, 54.8, FLOOR, -0.12, { cushion: H.cloth('teal:4.4') }); sideTable(m, 24.4, 54.6, FLOOR); toyBall(m, 27.4, 72); tricycle(m, 57, 72.4, 0.4);
    for (const x of [27.6, 56.4]) hangingPot(m, x, y - 1.4, FLOOR + 16.7);
}
function garden(m) {
    // Two strips of concrete for the wheels, tools beside the open bonnet.
    for (const x of [DRIVE - 6, DRIVE + 6]) m.box(x - 2.4, GARAGE[3] - 0.1, -1, x + 2.4, 79.8, 0.5, MAT.light);
    car(m, DRIVE, 60, 0.5, { turn: 1, hood: true, c: 'teal:4.2' });
    H.stand(m, DRIVE + 9.6, 71, 0, 0.2, () => m.detail(() => { m.box(-1.4, -2.6, 0, 1.4, 2.6, 2.2, H.plate('red:4'), { bevel: 0.2 }); m.rod([0, -1.8, 2.9], [0, 1.8, 2.9], 0.14, MAT.zinc, { n: 4 }); for (const q of [-1.8, 1.8]) m.rod([0, q, 2.1], [0, q, 2.9], 0.12, MAT.zinc, { n: 4 }); }));
    H.jerrycan(m, DRIVE + 10, 65, 0, { turn: 1, c: 'red:4.2' });
    picketFence(m, [[107.4, 78], [118, 78], [118, 34]]);
    // Maple with the swing, washing behind the garage, bins at the kitchen door, wood for the fire.
    tree(m, 112, 15, 'broad', { h: 66, w: 9, seed: 4, r: 1.5, big: 5, small: m.damaged ? 2 : 6, lump: 0.52, leaf: 'leaf:4.3', tips: 'gold:5.6' });
    m.detail(() => m.rod([112, 15, 28], [112, 25.4, 34], 0.8, H.wood('wood:3.4'), { n: 6, r1: 0.5 }));
    tyreSwing(m, 112, 24.4, 33.4); m.anim('CAHSE01_SWING', swinging('swing', [1, 0, 0]));
    m.detail(() => H.washLine(m, [80, 4], [102, 4], { items: m.damaged ? 2 : 5 }));
    H.bin(m, 57.6, 7, 0, { turn: 2 }); if (!m.damaged) H.bin(m, 63, 7, 0, { turn: 2, c: 'steel:4' });
    H.on(m, 'N', MAIN[1], 0, 0, () => { H.meter(m, 48, 9); H.wallLamp(m, 32, 22); });
    H.logs(m, 8.6, 42.6, 0, { l: 4, n: 3, rows: 2 });
    hedge(m, [3.4, 4], [3.4, 74]);
}

// Wooden houses burn down: the chimney stands, the sills of the walls, the car.
function ruin(m) {
    H.ruins(m, MAIN, FLOOR, { mat: siding, core: MAT.darkwood, kind: 'wood', high: 15, foot: brick });
    m.box(GARAGE[0], GARAGE[1], -1, GARAGE[2], GARAGE[3], 0.5, MAT.slab); H.rubble(m, 92, 26, { z: 0.5, r: 11, h: 4, kind: 'wood' });
    m.box(6.4, 24.4, -2.4, 12.1, 36.6, 30, brick); m.box(7.2, 27.2, 29.9, 12, 33.8, 56, brick); H.rubble(m, 10, 44, { r: 6, h: 2.6, mats: [brick, MAT.light] });
    burntCar(m, DRIVE, 60, 0, { turn: 1 }); H.scorch(m, 42, 30, FLOOR + 6, 22, 1.2);
    picketFence(m, [[1.6, 78], [30, 78]]); hedge(m, [3.4, 4], [3.4, 74], { leaf: 'field:2.4', tips: 'soot:4' });
}
