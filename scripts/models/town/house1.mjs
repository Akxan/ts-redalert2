// HOUSE_2x2_1, a family's house in the country: rendered below, half-timbered above and a little wider there, roof of tiles with a dormer. In front a path between
// kitchen garden and lawn, on the east side the back door with a terrace. The south wall carries a sundial.
import { H, MAT } from '../lib/house.mjs';

// Plot 80 x 80. Walls below and above, floor, height of a storey; the middle of the front door, the back door.
const LOW = [4, 6, 60, 46], UP = [2.4, 4.4, 61.6, 47.6], FLOOR = 4.1, STOREY = 22, MID = FLOOR + STOREY, DOOR = 32, BACK = 34, TERRACE = 0.5;
const teal = H.wood('teal:3.4'), shutters = H.slats('teal:3.4'), tiles = H.tile('brick:4.2'), rubble = H.stone('stone:4.2'), flags = H.stone('sand:4.8'), boards = H.planks('timber:4.6');

export const cottage = H.structure(2, 2, (m) => {
    H.breach(m, 57, 48, 43, 15.5); H.breach(m, 15, 38, 58, 7);
    m.group('base', 0);
    ground(m);
    m.group('house', 0.1);
    house(m);
    m.group('roof', 0.45);
    roof(m);
    m.group('garden', 0.7);
    garden(m);
}, { ruin: fallen, garrison: { doors: false } });

function ground(m) {
    H.yard(m, [60.4, 7, 75, 50.4], TERRACE, { mat: flags, kerb: rubble, field: 0 });
    H.path(m, [[DOOR, 59], [DOOR, 78.6]], { wide: 8.4 });
    const d = H.dice(m, 'stones');
    m.detail(() => { for (const [x, y] of [[39.4, 62.6], [44.4, 61.4], [49.4, 60.4], [54.4, 58.8], [59.2, 56.4], [63.6, 53.2]]) H.stand(m, x, y, -0.4, d(-0.2, 0.2), () => m.box(-1.9, -1.6, 0, 1.9, 1.6, 0.8, flags, { bevel: 0.2 })); });
}

function house(m) {
    const w = 'w', kind = { inside: 'home', foot: null, column: MAT.beam, lit: 0.34 };
    H.storeys(m, LOW, FLOOR, [STOREY], MAT.white, {
        S: [[w, 15], ['d', DOOR, { transom: 2.6, canopy: 'gable', canopyMat: tiles, stoop: { wide: 13, deep: 8, cheeks: true, rail: null }, surround: MAT.beam }], [w, 49]],
        E: [[w, 16.5], ['d', BACK, { kind: 'glazed', canopy: 'glass', stoop: { side: '+', deep: 7.6 } }]],
        N: [['o', 13], [w, 30], [w, 48]], W: [[w, 27]],
    }, { ...kind, foot: rubble, footOut: 0.6, ports: { S: 2, E: 1, N: 1, W: 1 }, window: { shutters, headMat: MAT.beam }, door: { kind: 'panel', mat: teal } });
    H.jetty(m, LOW, MID, 1.6);
    const up = H.storeys(m, UP, MID, [STOREY], H.plaster('cream:5.7'), {
        S: [[w, 11.4, { box: true }], [w, 22.6], [w, 41.4], [w, 52.6, { box: true }]], E: [[w, 14.6], [w, 37.4]], N: [[w, 11.6], ['o', 27], [w, 41], [w, 52]], W: [[w, 14.6], [w, 37.4]],
    }, { ...kind, ports: { S: 1, E: 1, N: 1, W: 0 }, drift: false, window: { w: 8.4, h: 10.2, sill: 7.4, ledge: null, head: 'none' } });
    H.timbers(m, up, 0, { pattern: (side, x) => (side === '+y' && Math.abs(x - DOOR) < 4 ? 'free' : side[1] === 'y' ? 'brace' : x < 26 ? 'rise' : 'fall'), under: (side, x) => (side === '+y' && Math.abs(x - DOOR) > 14 ? 'post' : side === '-y' ? 'plain' : 'cross') });
    if (!H.isTorn(m, DOOR, UP[3], MID + 12)) H.on(m, 'S', UP[3], DOOR, MID + 13, () => H.sundial(m, 0, 0, 3));
    H.on(m, 'N', LOW[1], 0, 0, () => { H.meter(m, 21, 7); H.tools(m, 36.6, 0); });
    H.onWall(m, 'W', LOW, 0, 0, () => H.ivy(m, 13, 0, { w: 14, h: 24, holes: [[21.4, 10, 33, 24]] }));
}

function roof(m) {
    const top = MID + STOREY, r = H.gable(m, UP, top, { axis: 'x', pitch: 46, over: 3, end: 2.2, mat: tiles, wall: boards, window: [6.4, 7.2, 4.6], windowStyle: { shutters: null, headMat: MAT.trim, head: 'trim' }, jog: [MID - 0.4, 1.6], pipes: { S: [[57.4, { ground: 8.4, block: false }]], N: [6] } });
    const k = Math.tan((46 * Math.PI) / 180), rise = (y) => r.low + (UP[3] + 3 - y) * k;
    H.on(m, 'S', 42, DOOR, rise(42), () => H.dormer(m, { w: 10, h: 10.4, k, roof: tiles, wall: boards }));
    H.chimney(m, 47, 30, top + 12, r.ridge + 8, { roof: (x, y) => rise(y) });
    H.vane(m, 8, 26, r.ridge + 0.6);
    // Above the door the snow is held back; the sweep climbs out of his window and up to the chimney.
    const south = r.slopes['+y'], x0 = UP[0] - 2.2;
    if (!m.damaged) { H.snowGuard(m, south, 20 - x0, 44 - x0, 2.6); H.roofWindow(m, south, 50 - x0, 10, 5.6, 7.6); H.roofSteps(m, south, 48.2 - x0, 11, 25); H.roofWindow(m, r.slopes['-y'], 16 - x0, 13, 5.6, 7.6); }
}

function garden(m) {
    // To the street: fence, gate, letter box, the apple tree; on the east side the hedge.
    H.fence(m, [[1.6, 51], [1.6, 78.2], [26.8, 78.2]]); H.fence(m, [[37.2, 78.2], [78.4, 78.2]]); H.gate(m, 28, 78.2, 0, { open: -1 });
    H.hedge(m, [77, 5], [77, 76], { wide: 3.4, h: 10 });
    H.letterBox(m, 24.4, 75.6); H.tree(m, 7.6, 72.4, { h: 43, r: 7.4, fruit: 'red:4.8', share: 0.2 });
    // Kitchen garden and what is needed for it, flowers along the wall.
    H.bed(m, [5.4, 53, 25, 62.4], ['cabbage', 'beans', 'cabbage']); H.wheelbarrow(m, 20.4, 68, 0, { turn: 0.6 });
    H.bed(m, [5.4, 47, 23.8, 50.6], ['red:4.6'], { border: rubble }); H.sunflowers(m, 4.6, 56, 0, { r: 1.4, n: 4 });
    // The bench below the window, where the cat sleeps; pots on the steps, butt under the pipe.
    H.bench(m, 48, 49.2, 0, { l: 11 }); H.cat(m, 50.6, 49.4, 3.7, { turn: 0.4 }); for (const x of [26.8, 37.2]) H.pot(m, x, 47.8, FLOOR, { r: 0.95, plant: 'bush' });
    H.barrel(m, 57.4, 49.9, 0);
    // Lawn with washing, kennel and a forgotten ball; the terrace.
    H.washLine(m, [71.4, 55], [71.4, 75.4], { items: m.damaged ? 2 : 5 }); H.kennel(m, 60, 71, 0, { turn: 1.2 }); m.ball(46.6, 65.4, 1.1, 1.1, H.rubber('red:4.6'), { n: 9, rows: 6 });
    H.gardenTable(m, 68.6, 17.6, TERRACE, m.damaged ? { colours: null, chairs: [0.6] } : {}); H.pot(m, 73, 47.6, TERRACE, { plant: 'red:4.6' }); H.pot(m, 73, 43.4, TERRACE, { r: 1.2, plant: 'herbs' });
    H.logs(m, 50, 3, 0, { turn: 1, l: 3.6, n: 9, rows: 5, r: 0.75 }); H.bin(m, 25.6, 3, 0, { turn: 2 });
    if (m.damaged) { H.rubble(m, 54, 54.4, { r: 5.2, h: 2.2, kind: 'wood' }); H.debris(m, 58, 60, { r: 13, n: 14, mats: [H.brick('brick:4'), tiles, MAT.oak] }); }
}

// What is left: stumps of the walls, beams, the chimney, the garden behind its fence.
function fallen(m) {
    ground(m);
    H.ruins(m, LOW, FLOOR, { kind: 'wood', foot: rubble });
    H.chimney(m, 45, 21.6, FLOOR, 44);
    H.fence(m, [[1.6, 51], [1.6, 78.2], [26.8, 78.2]]); H.fence(m, [[37.2, 78.2], [78.4, 78.2]]); H.hedge(m, [77, 5], [77, 76], { wide: 3.4, h: 9 });
    H.letterBox(m, 24.4, 75.6); H.barrel(m, 57.4, 49.9, 0); H.kennel(m, 60, 71, 0, { turn: 1.2 });
}
