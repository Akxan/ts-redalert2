// CAHSE04, villa of a doctor, built around 1905 of sandstone: three axes, a portico of paired columns that carries the balcony, a pediment above it, a hipped
// roof with two stacks. The coach house became a garage with a terrace on top. Fountain, clipped trees, an open car in the drive.
import { H, MAT, TAU } from '../../lib/house.mjs';
import { burntCar, car } from './car.mjs';
import { STONE, balusters, column, cypress, dentils, fallenDrum, fountain, lounger, topiary, urn } from './stone.mjs';
import { hedge, lonelyStack, sideTable } from './kit.mjs';

// Plot 120 x 80. House and coach house, floor, floor of the upper storey, eaves; portico: middle, half width, depth; middle of the drive.
const MAIN = [12, 8, 82, 52], SIDE = [82, 9.4, 114, 46], FLOOR = 4.2, UPPER = FLOOR + 24, EAVES = UPPER + 24, MID = 47, HALF = 14, DEEP = 10, DRIVE = 98;
const PITCH = 34, K = Math.tan((PITCH * Math.PI) / 180), COLUMNS = [-12.2, -7.9, 7.9, 12.2];
const sand = H.stone('sand:5.6'), tiles = H.tile('terracotta:4.5'), walnut = H.wood('wood:2.8'), flags = H.stone('stone:5.2'), shutter = H.slats('cloth:3.4'), fine = H.gravel('sand:5');
const TALL = { w: 8.4, h: 13.4, sill: 5.2, shutters: shutter, head: 'hood', headMat: STONE, ledge: STONE }, WIDE = { w: 13, bars: [3, 2], shutters: null }, PLAIN = { shutters: null, head: 'trim' };

export const CAHSE04 = H.structure(3, 2, (m) => {
    H.breach(m, 81, 50, 49, 15); H.breach(m, 25, 47, 58, 8.5, { fire: false });
    m.group('house', 0);
    H.yard(m, [84, 46.4, 112.6, 79.6], 0.4, { mat: fine, kerb: STONE, field: 0 });
    house(m); coachHouse(m);
    m.group('roof', 0.35);
    roof(m);
    m.group('portico', 0.5);
    portico(m);
    m.group('garden', 0.65);
    terrace(m); garden(m);
}, { ruin, garrison: { doors: false } });

const STYLE = { lit: 0.3, foot: flags, footOut: 0.7, column: sand, window: TALL, door: { mat: walnut } };
function house(m) {
    const glass = { kind: 'glazed', entrance: false, stoop: false, light: null, mat: H.wood('white:5.8') };
    H.storeys(m, MAIN, FLOOR, [24, 24], sand, {
        S: [[['p', 22.8, WIDE], ['D', MID, { kind: 'panel', transom: 3, stoop: { deep: DEEP + 1, wide: HALF * 2 + 2, mat: flags, foot: STONE }, surround: STONE }], ['p', 71.2, WIDE]], [['p', 22.8], ['D', MID, glass], ['w', 71.2]]],
        E: [[['.', 40]], [['w', 18], ['d', 33, glass]]],
        N: [[['p', 21, PLAIN], ['d', 40, { kind: 'glazed', stoop: { side: '-', deep: 6.4 } }], ['o', 53], ['w', 70, PLAIN]], [['w', 21, PLAIN], ['o', 40], ['p', 55, PLAIN], ['w', 72, PLAIN]]],
        W: [[['w', 19], ['p', 41]], [['p', 19], ['w', 41]]],
    }, { ...STYLE, inside: 'home', ports: { S: 0, N: 0, W: 0 } });
    // String course, quoins at the corners, the cornice with its teeth.
    m.detail(() => H.ring(m, MAIN, UPPER - 1.1, 1.5, 0.6, 0.1, STONE, { drop: 0.3, inside: false }));
    H.quoins(m, [MAIN[0] - 0.1, MAIN[1] - 0.1, MAIN[2] + 0.1, MAIN[3] + 0.1], FLOOR, EAVES - 2.4, STONE, { high: 4.6, out: 0.35 });
    H.ring(m, MAIN, EAVES - 2.3, 1.8, 1.1, 0.1, STONE, { drop: 0.4, inside: false });
    for (const side of ['S', 'N']) H.onWall(m, side, MAIN, 0, 0, () => dentils(m, MAIN[0], MAIN[2], EAVES - 2.4));
}
function coachHouse(m) {
    H.storeys(m, SIDE, 0.5, [UPPER - 1.2], sand, {
        S: [[['g', DRIVE]]], E: [[['p', 18, { shutters: null }], ['w', 34, { shutters: null }]]], N: [[['w', DRIVE, { shutters: null }]]], W: null,
    }, { ...STYLE, inside: null, ports: { E: 0 }, garage: { w: 21, h: 17.6, kind: 'swing', mat: walnut, posts: false } });
    H.on(m, 'S', SIDE[3], DRIVE, 0.5, () => arch(m, 10.5, 17.6));
    H.ring(m, SIDE, UPPER - 2.4, 1.6, 0.9, 0.1, STONE, { drop: 0.4, inside: false, gaps: ['-x'] });
}
// Fan of glass over the gate, its rim of stone.
function arch(m, r, z) {
    const n = 8, at = (q, i, y) => { const a = (Math.PI * i) / n; return [q * Math.cos(a), y, z + 0.6 + q * 0.52 * Math.sin(a)]; };
    m.detail(() => {
        m.poly([[-r, 0.1, z + 0.6], [r, 0.1, z + 0.6], ...Array.from({ length: n - 1 }, (_, i) => at(r, i + 1, 0.1))], [0, 1, 0], H.PANE);
        for (let i = 0; i < n; i++) m.extrude('y', [at(r, i, 0), at(r + 1.7, i, 0), at(r + 1.7, i + 0.97, 0), at(r, i + 0.97, 0)].map((p) => [p[0], p[2]]), -0.1, i === 3 || i === 4 ? 0.8 : 0.5, STONE);
        for (let i = 2; i < n; i += 2) m.beam([0, 0.2, z + 0.7], at(r, i, 0.2), 0.3, 0.3, MAT.trim);
        m.box(-r - 1.7, -0.2, z, r + 1.7, 0.7, z + 0.8, STONE);
    });
}

function roof(m) {
    const [x0, y0, x1, y1] = MAIN, front = y1 + 1.5, main = H.hip(m, MAIN, EAVES, { pitch: PITCH, over: 2.6, mat: tiles, pipes: { S: [x0 + 1.4, x1 - 1.4], N: [x0 + 1.4, x1 - 1.4] } }), mid = (y0 + y1) / 2;
    for (const x of [36, 58]) H.chimney(m, x, mid, EAVES + 9, main.ridge + 7.4, { w: 4.6, d: 7.6, mat: sand, crown: STONE, pots: 1, roof: (_, y) => main.ridge - Math.abs(y - mid) * K });
    // Pilasters, beam and pediment before the middle axis.
    H.on(m, 'S', y1, 0, 0, () => { for (const s of [-1, 1]) H.pilaster(m, MID + s * 12.2, UPPER, EAVES - 3, { wide: 2.8, out: 0.9, mat: STONE, foot: 1.2, head: 1.2 }); });
    m.box(MID - HALF, y1 - 1, EAVES - 3.1, MID + HALF, front + 0.3, EAVES + 0.1, STONE);
    H.gable(m, [MID - HALF, mid + 4, MID + HALF, front], EAVES, { axis: 'y', pitch: 27, over: 1.2, end: 1.4, mat: tiles, wall: H.plaster('white:5.8'), trim: STONE, ends: ['b'], window: null, pipes: { E: [], W: [] } });
    H.on(m, 'S', front, MID, EAVES + 4, () => m.detail(() => { m.push().rotX(-TAU / 4); m.round(2, (n) => { m.lathe(0, 0, [[2.2, -0.1], [2.2, 0.5], [1.6, 0.5], [1.6, 0.1]], STONE, { n: Math.min(n + 2, 16), bottom: null, open: true }); m.cyl(0, 0, -0.1, 0.12, 1.65, 1.65, H.PANE, { n: Math.min(n + 2, 16) }); }); m.pop(); }));
}
function portico(m) {
    const y = MAIN[3] + DEEP - 1.6, top = UPPER - 3.6, x0 = MID - HALF, x1 = MID + HALF, y0 = MAIN[3], y1 = MAIN[3] + DEEP;
    for (const [i, dx] of COLUMNS.entries()) column(m, MID + dx, y, FLOOR, top, { high: m.damaged && i === 0 ? 0.42 : 1 });
    if (m.damaged) { fallenDrum(m, 27.4, 68.4, { l: 8, turn: 0.5 }); fallenDrum(m, 31.8, 62.4, { l: 3.6, turn: -0.7 }); }
    m.box(x0, y0 - 0.1, top, x1, y1, UPPER - 1.4, STONE); m.box(x0 - 0.8, y0 - 0.2, UPPER - 1.5, x1 + 0.8, y1 + 0.8, UPPER - 0.3, STONE, { top: flags });
    H.on(m, 'S', y1, 0, 0, () => dentils(m, x0, x1, UPPER - 1.5, { pitch: 2.8 }));
    balusters(m, [[x0 + 1, y0 + 1.2], [x0 + 1, y1 - 0.8], [x1 - 1, y1 - 0.8], [x1 - 1, y0 + 1.2]], UPPER - 0.3, { piers: [1, 2] });
    // Lantern on its chain, urns beside the steps.
    m.detail(() => { m.rod([MID, y - 3, top], [MID, y - 3, top - 2], 0.08, MAT.black, { n: 3 }); m.lathe(MID, y - 3, [[0.5, top - 4.8], [0.95, top - 4.4], [1.1, top - 2.6], [0.2, top - 1.9]], H.WARM, { n: 6 }); }); m.point('lamp', MID, y - 3, top - 3.6);
}
// Terrace over the garage: two couches for the sun, table, dish, the machine that cools the house.
function terrace(m) {
    const [x0, y0, x1, y1] = SIDE, z = UPPER;
    m.box(x0 + 0.1, y0 - 0.25, z - 0.8, x1 + 0.25, y1 + 0.25, z, flags);
    balusters(m, [[x0 + 1.2, y1 - 1], [(x0 + x1) / 2 + 0.6, y1 - 1], [x1 - 1, y1 - 1], [x1 - 1, (y0 + y1) / 2], [x1 - 1, y0 + 1], [x0 + 1.2, y0 + 1]], z);
    if (m.damaged) { H.debris(m, 90, 40, { z, r: 7, n: 10, mats: [sand, tiles, MAT.oak] }); lounger(m, 104, 27, z, -1); return; }
    lounger(m, 103, 23, z, -1, { towel: 'red:4.6' }); lounger(m, 103, 38.6, z, -1); sideTable(m, 107.4, 30.6, z, { r: 1.6, h: 3.6 });
    H.gardenTable(m, 92, 40, z, { colours: ['gold:5.2', 'white:6'], chairs: [], r: 2.4, h: 18 });
    for (const y of [y0 + 5.4, y1 - 4.6]) topiary(m, x1 - 4.8, y, z, { kind: 'ball', h: 6, r: 2 });
}
function garden(m) {
    const edge = 78;
    H.path(m, [[MID, 69.6], [MID, 80]], { wide: 11, mat: flags });
    for (const s of [-1, 1]) { const x = MID + s * 8.2; m.box(x - 1.7, edge - 1.7, -1, x + 1.7, edge + 1.7, 7.6, sand); m.box(x - 2.1, edge - 2.1, 7.6, x + 2.1, edge + 2.1, 8.4, STONE); urn(m, x, edge, 8.3, { plant: 'blossom:5.4' }); if (!m.damaged) topiary(m, MID + s * 17.4, 65.4, 0, { h: 11 }); }
    hedge(m, [2, edge], [36.6, edge], { h: 5.6, w: 3.2 }); hedge(m, [57.4, edge], [82, edge], { h: 5.6, w: 3.2 }); hedge(m, [2.4, 22], [2.4, 74], { h: 7, w: 3.2 });
    fountain(m, 17.6, 66.4, { r: 6.8, dry: m.damaged });
    m.push().move(DRIVE + 0.4, 63.2, 0.4).scale(0.93); car(m, 0, 0, 0, { turn: 1.04, kind: 'cabrio', c: 'cream:5.8', seats: 'red:3.8' }); m.pop();
    for (const [y, h] of m.damaged ? [[55, 58], [12, 46]] : [[55, 58], [44, 52], [12, 46]]) cypress(m, 6.6, y, { h });
    H.bed(m, [63.4, 55, 79, 58.6], m.damaged ? [] : ['red:4.6'], { border: null, h: 0.7 });
    if (!m.damaged) { H.on(m, 'N', MAIN[1], 0, 0, () => H.meter(m, 60, 6)); H.bin(m, 66, 4, 0, { turn: 2 }); H.letterBox(m, 60.4, 73.6, { h: 8, c: 'cloth:3.4' }); }
}

// The columns stand longest.
function ruin(m) {
    H.yard(m, [84, 46.4, 112.6, 79.6], 0.4, { mat: fine, kerb: STONE, field: 0 });
    H.ruins(m, MAIN, FLOOR, { mat: sand, core: H.stone('sand:4.4'), foot: flags, high: 24, heaps: 3 }); H.ruins(m, SIDE, 0.6, { mat: sand, core: H.stone('sand:4.4'), foot: flags, high: 15 });
    lonelyStack(m, 36, 30, FLOOR, 58, { w: 4.6, d: 7.6, face: 'W', mat: sand });
    const y = MAIN[3] + DEEP - 1.6, [x0, x1] = [MID - HALF - 1, MID + HALF + 1];
    m.box(x0, MAIN[3], -1, x1, MAIN[3] + DEEP + 1, FLOOR, STONE, { top: flags }); for (const i of [0, 1, 2]) m.box(x0, MAIN[3] + DEEP + 1, -1, x1, MAIN[3] + DEEP + 1 + (i + 1) * 2.2, FLOOR - (i + 1) * 1.4 + (i === 2 ? 0.2 : 0), flags);
    COLUMNS.forEach((dx, i) => column(m, MID + dx, y, FLOOR, UPPER - 3.6, { high: [0.55, 0.3, 1, 1][i] })); m.box(MID + 5.6, y - 2, UPPER - 3.7, MID + 14.4, y + 2, UPPER - 0.6, STONE);
    fallenDrum(m, 30, 70, { l: 9, turn: 0.4 }); fallenDrum(m, 40, 74.6, { l: 5, turn: -0.3 }); H.rubble(m, 70, 60, { r: 8, h: 3, mats: [sand, STONE, tiles] }); H.debris(m, 50, 66, { r: 13, n: 20, mats: [sand, tiles, MAT.oak] });
    fountain(m, 17.6, 66.4, { r: 6.8, dry: true }); burntCar(m, DRIVE, 63, 0.4, { turn: 1.04 }); hedge(m, [2, 78], [36.6, 78], { h: 5, w: 3.2, leaf: 'field:2.6', tips: 'soot:4' });
    H.scorch(m, 60, 30, FLOOR + 6, 26, 1.2);
}
