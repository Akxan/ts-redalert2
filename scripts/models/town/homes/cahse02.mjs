// CAHSE02, brick house of 1935 with a wing to the street: bay windows over two storeys under a gable of their own, a stair window of coloured glass, a glass
// house against the south wall. An old couple lives here; the garden is their work: roses, tomatoes, a pond with a gnome that fishes.
import { H, M, MAT } from '../../lib/house.mjs';
import { bay } from './bay.mjs';
import { birdBath, gardenWall, glassHouse, gnome, ironGate, milkBottles, pond, standardRose, wateringCan } from './garden.mjs';
import { hedge, lonelyStack, shrub, splinters, tree } from './kit.mjs';

// Plot 120 x 80. Main house and the wing before it, floor, eaves; middle, width and depth of the bay; front door; glass house and terrace.
const MAIN = [10, 13, 62, 45], WING = [62, 9, 108, 62], FLOOR = 2.9, EAVES = FLOOR + 48, BAY = { mid: 77, wide: 24, deep: 7 }, DOOR = 99.2, GLASS = [13, 45, 41, 59], TERRACE = [42.4, 45.4, 61.6, 63];
const PITCH = 48, K = Math.tan((PITCH * Math.PI) / 180);
const brick = H.brick('brick:3.9'), tiles = H.tile('wood:3.7'), boards = H.planks('cream:5.4'), green = H.wood('conifer:3.4'), shutter = H.slats('conifer:3.4'), flags = H.stone('sand:4.6');
const WINDOW = { w: 9.2, h: 11.6, shutters: shutter, head: 'lintel', headMat: MAT.light, ledge: MAT.light };

export const CAHSE02 = H.structure(3, 2, (m) => {
    H.breach(m, 107, 60, 45, 14); H.breach(m, 34, 41, 57, 8, { fire: false });
    m.group('house', 0);
    H.yard(m, TERRACE, 0.5, { mat: flags, kerb: brick, field: 0 });
    house(m); wing(m);
    m.group('roof', 0.35);
    roof(m);
    m.group('garden', 0.6);
    front(m); garden(m);
}, { ruin, garrison: { doors: 1 } });

const STYLE = { inside: 'home', lit: 0.3, foot: brick, footOut: 0.5, column: brick, window: WINDOW, door: { mat: green } };
function house(m) {
    H.storeys(m, MAIN, FLOOR, [24, 24], brick, {
        S: [[['D', 52, { kind: 'glazed', mat: H.wood('white:5.8'), light: null, stoop: { deep: 5, wide: 17 } }]], [['p', 20.4, { box: true }], ['w', 44]]],
        E: null,
        N: [[['p', 21, { shutters: null }], ['d', 38, { kind: 'glazed', hinge: 'r', stoop: { side: '+', deep: 7.4 } }], ['o', 53]], [['w', 21, { shutters: null }], ['o', 37], ['w', 52, { shutters: null }]]],
        W: [[['p', 27]], [['w', 20, { shutters: null }], ['w', 35, { shutters: null }]]],
    }, { ...STYLE, ports: { S: 0, N: 0, W: 0 } });
}
function wing(m) {
    const behind = { gone: true, entrance: false, w: 15, h: 18.4, stoop: false, light: null, lobby: false }, [, , x1, y1] = WING;
    H.storeys(m, WING, FLOOR, [24, 24], brick, {
        S: [[['d', BAY.mid, behind], ['d', DOOR, { kind: 'panel', canopy: 'gable', canopyMat: tiles, stoop: { deep: 5.6, wide: 13 }, surround: MAT.light }]], [['d', BAY.mid, behind], ['w', DOOR, { w: 7.4, shutters: null, box: true }]]],
        E: [[['w', 21, { shutters: null }], ['p', 47]], [['w', 20], ['w', 34.6, { w: 6.6, h: 17, sill: 3.4, bars: [1, 1], shutters: null, frost: true, head: 'arch', headMat: brick }], ['p', 50]]],
        N: [[['p', 85]], [['w', 74, { shutters: null }], ['w', 96, { shutters: null }]]],
        W: [[['o', 53]], '.'],
    }, { ...STYLE, ports: { S: 0, E: 0, N: 0, W: 0 } });
    bay(m, 'S', y1, BAY.mid, FLOOR, [24, 24], brick, { ...BAY, ports: [0, 1], apron: tiles, lit: [[0, 1], [0, 2]], foot: brick });
    if (!H.isTorn(m, x1, 34.6, FLOOR + 36)) H.on(m, 'E', x1, 34.6 - 3.3, FLOOR + 27.4, () => m.detail(() => m.texels(5, () => m.poly([[0.62, -0.5, 0.62], [5.98, -0.5, 0.62], [5.98, -0.5, 16.38], [0.62, -0.5, 16.38]], [0, 1, 0], STAINED))));
}
// A rising sun in coloured glass between strips of lead, as it was the fashion: green hills, rays, a rim of red.
const STAINED = M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h * 0.22, r = Math.hypot(x, y * 0.7), a = Math.atan2(x, Math.max(0.01, y * 0.7)), step = 0.36, ray = Math.round(a / step), rim = Math.min(s, t, w - s, h - t), lead = 0.13;
    const hill = y < 0.9 - x * x * 0.12;
    M.set(o, rim < 0.55 ? 'red:4' : hill ? 'leaf:4.4' : r < 1.7 ? 'gold:6.2' : ray & 1 ? 'glass:6' : 'gold:5');
    if (Math.abs(rim - 0.55) < lead || (rim > 0.55 && (Math.abs(y - 0.9 + x * x * 0.12) < lead || (!hill && Math.abs(r - 1.7) < lead) || (!hill && r > 1.7 && Math.abs(a - (Math.round(a / step - 0.5) + 0.5) * step) * r < lead * 0.8)))) M.set(o, 'gun:2.6');
}, { edge: 0, surface: 'glass' });

function roof(m) {
    // The ridge of the main house runs into the slope of the wing, the gable of the bays stands before that of the wing.
    const [x0, y0, x1, y1] = WING, front = y1 + BAY.deep + 0.9, half = BAY.wide / 2 + 0.9;
    H.gable(m, [MAIN[0], MAIN[1], x0 + 17, MAIN[3]], EAVES, { axis: 'x', pitch: PITCH, over: 2.2, mat: tiles, wall: boards, ends: ['a'], window: [6.4, 7.2, 3.4], windowStyle: { head: 'trim', headMat: MAT.trim }, pipes: { S: [60.7], N: [11.6] } });
    const main = H.gable(m, WING, EAVES, { axis: 'y', pitch: PITCH, mat: tiles, wall: boards, window: null, pipes: { E: [12], W: [60] } });
    const bays = H.gable(m, [BAY.mid - half, y1 - 6, BAY.mid + half, front], EAVES, { axis: 'y', pitch: PITCH, over: 1.6, mat: tiles, wall: boards, ends: ['b'], window: [6, 6, 3], windowStyle: { head: 'trim', headMat: MAT.trim, lit: true }, pipes: { E: [], W: [] } });
    m.poly([[BAY.mid - half, y1, EAVES], [BAY.mid + half, y1, EAVES], [BAY.mid + half, front, EAVES], [BAY.mid - half, front, EAVES]], [0, 0, -1], MAT.trim);
    H.on(m, 'S', y1, 0, 0, () => H.pipeDown(m, 91.2, bays.low - 1.2, 0, { from: 3 }));
    // A louvre in the big gable, the stacks of the kitchen and of the parlour.
    H.on(m, 'S', y1, 85, EAVES + 17.4, () => m.detail(() => { m.box(-2, -0.1, 0, 2, 0.3, 4.4, MAT.trim); m.poly([[-1.5, 0.36, 0.5], [1.5, 0.36, 0.5], [1.5, 0.36, 3.9], [-1.5, 0.36, 3.9]], [0, 1, 0], H.louvre('white:5')); }));
    H.chimney(m, 85, 19, EAVES + 14, main.ridge + 8, { w: 8.4, d: 4.8, mat: brick, pots: m.damaged ? 1 : 2, roof: (x) => main.ridge - Math.abs(x - 85) * K });
    H.chimney(m, 17, 29, EAVES + 8, main.ridge + 2, { w: 4.8, d: 7.6, mat: brick, pots: m.damaged ? 1 : 2, roof: (x, y) => EAVES + 1.9 + (16 - Math.abs(y - 29)) * K });
}
// What one meets on the way from the street to the door.
function front(m) {
    const gate = 78.2;
    H.path(m, [[DOOR, 73], [DOOR, 80]], { wide: 8.4, mat: flags });
    gardenWall(m, [[46, gate], [DOOR - 5.6, gate]], { piers: [1] }); gardenWall(m, [[DOOR + 5.6, gate], [117.6, gate], [117.6, 44]], { piers: [0] });
    ironGate(m, DOOR - 3.7, gate, 0, { open: -1.25 });
    m.detail(() => H.letterBox(m, DOOR + 7.6, 74.6, { z: 0, h: 8, c: 'conifer:3.4' }));
    m.detail(() => m.box(DOOR - 2.8, 62.6, FLOOR, DOOR + 2.8, 65.4, FLOOR + 0.16, H.cloth('wood:3.4')));
    if (!m.damaged) milkBottles(m, DOOR + 4.6, 65.2, FLOOR);
    // Roses under the bay, pink and red, each on its stake.
    H.bed(m, [63.4, 71, 91.4, 75.4], [], { border: brick, h: 0.8 });
    for (const [x, c, h] of [[66.4, 'red:4.6', 7.8], [71.8, 'blossom:5.6', 5.4], [77.2, 'white:6.2', 7.8], [82.8, 'blossom:5.6', 5.4], [88.2, 'red:4.6', 7.8]]) if (!m.damaged || x < 80) standardRose(m, x, 73, { c, h });
    shrub(m, 113.4, 38.4, 3.4, { flowers: 'violet:5.8', tips: 'violet:5.8' });
    H.on(m, 'E', WING[2], 0, 0, () => H.ivy(m, 59.4, 0, { w: 4.8, h: m.damaged ? 15 : 24, c: 'leaf:5', flowers: 'blossom:5.6', trellis: true, holes: [[40, 8, 53, 24]] }));
}
function garden(m) {
    glassHouse(m, GLASS, 0.5, {});
    H.gardenTable(m, 25.4, 69, 0, { colours: m.damaged ? null : ['conifer:4', 'white:6'], chairs: m.damaged ? [0.6] : [0.5, 2.6] });
    pond(m, 50.6, 71, { rx: 5.6, ry: 4 }); gnome(m, 57.4, 71.4, 0, { turn: 1.05, rod: !m.damaged }); birdBath(m, 38.4, 73.6);
    if (!m.damaged) wateringCan(m, 44.8, 60, 0.5, { turn: 2.2 });
    if (!m.damaged) H.pot(m, 60, 61.2, 0.5, { r: 1.5, plant: 'red:4.6' });
    tree(m, 9.4, 68.6, 'cherry', { h: 42, w: 10, seed: 3, r: 1.5, size: 1.5, big: 5, small: m.damaged ? 1 : 3, tuft: 0.3 });
    hedge(m, [2.6, 6], [2.6, 56], { h: 9.4 }); hedge(m, [2, 78], [43, 78], { h: 7.4, w: 3.6 });
    // Behind the house: butt under the pipe, coal, bins, the barrow.
    H.bin(m, 28, 9.4, 0, { turn: 2, c: 'steel:4.4', wheels: false });
    H.on(m, 'N', MAIN[1], 0, 0, () => H.meter(m, 47.4, 7));
    if (!m.damaged) { H.barrel(m, 11.8, 8.4, 0); H.wheelbarrow(m, 66, 4.4, 0, { turn: 1.1, c: 'conifer:3.4' }); H.on(m, 'N', WING[1], 0, 0, () => H.tools(m, 92.6, 0, { kinds: ['spade', 'broom'] })); }
    if (m.damaged) { H.rubble(m, 112, 66, { r: 5, h: 2.4 }); H.debris(m, 106, 70, { r: 11, n: 14, mats: [brick, tiles, MAT.oak] }); splinters(m, 28, 62, { n: 5 }); }
}

// The stacks stand, the walls lie in the garden.
function ruin(m) {
    H.ruins(m, MAIN, FLOOR, { mat: brick, foot: brick }); H.ruins(m, WING, FLOOR, { mat: brick, foot: brick, high: 21 });
    lonelyStack(m, 85, 17, FLOOR, 66, { w: 8.4, d: 4.8, face: 'S', mat: brick }); lonelyStack(m, 17.4, 29, FLOOR, 52, { w: 4.8, d: 7.6, face: 'E', mat: brick });
    H.rubble(m, 78, 68, { r: 7, h: 3 }); H.rubble(m, 28, 52, { r: 8, h: 2.4, kind: 'steel' }); H.debris(m, 60, 66, { r: 16, n: 18, mats: [brick, tiles, MAT.oak] });
    gardenWall(m, [[46, 78.2], [DOOR - 5.6, 78.2]], { piers: [1] }); gardenWall(m, [[DOOR + 5.6, 78.2], [117.6, 78.2], [117.6, 44]], { piers: [0] });
    pond(m, 50.6, 71, { rx: 5.6, ry: 4, lilies: 0 }); gnome(m, 57.4, 71.4, 0, { turn: 1.05 });
    hedge(m, [2.6, 6], [2.6, 56], { h: 8, leaf: 'field:2.4', tips: 'soot:4' }); H.scorch(m, 60, 34, FLOOR + 6, 26, 1.2);
}
