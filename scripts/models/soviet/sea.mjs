// Naval yard: quays around a basin that opens to the sea.
import { K, M, S, TAU, brass, brick, chimney, climb, copper, drums, finish, flagstaff, girdle, hall, iron, ironDark, lampPost, lattice, oct, saw, stone, stoneDark, stoneLight, tank, vent, wallStar, welder } from './kit.mjs';

const DECK = 5, SEABED = -10, rope = M.paint('sand:3.4');
// Quay wall with weed along the water line, which lies at z = 0.
const quay = M.bands(stone, [[0, 9.4, M.paint('teal:1.6', { kind: 'masonry', grain: 0.3 })], [9.4, 10.8, M.paint('leaf:2.4', { kind: 'masonry', grain: 0.4 })], [-2.2, 0, stoneDark]]);
// Tyre hung over the edge of a quay.
const fender = (m, side, x, y) => { const s = side[0] === '+' ? 1 : -1; m.push().move(x, y, 1.4)[side[1] === 'x' ? 'rotY' : 'rotX']((side[1] === 'x' ? s : -s) * (TAU / 4)); m.lathe(0, 0, [[3.2, 0], [3.4, 1], [3, 2], [1.4, 1.8]], S.rubber, { n: 8, open: true, bottom: null }); return m.pop(); };
const lifebuoy = (m, x, y, z) => m.detail(() => { m.box(x - 0.4, y - 0.4, z, x + 0.4, y + 0.4, z + 6, S.white); m.push().move(x, y + 0.8, z + 5).rotX(TAU / 4); for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8, b = (TAU * (i + 1)) / 8; m.beam([1.6 * Math.cos(a), 1.6 * Math.sin(a), 0], [1.6 * Math.cos(b), 1.6 * Math.sin(b), 0], 0.8, 0.8, i & 1 ? S.red : S.white); } m.pop(); });

export function NAYARD(m) {
    const dock = [6, 8, 54, 108], cx = 124, cy = 128;
    m.group('base');
    for (const [x0, y0, x1, y1] of [[2, 2, 58, 158], [58, 2, 158, 26], [58, 100, 158, 158]]) m.box(x0, y0, SEABED, x1, y1, DECK, quay, { top: M.concrete('stone:4.3', { px: 19, py: 19, ties: false }) });
    // Slipway with rails from the gate into the water
    m.extrude('y', [[56, DECK], [82, -7], [82, SEABED], [56, SEABED]], 40, 86, stoneDark);
    for (const y of [48, 76]) m.beam([57, y, DECK + 0.3], [82, y, -6.4], 1.8, 1.4, S.steelLight);
    m.detail(() => {
        for (let i = 0; i < 5; i++) { const q = 60 + i * 4; m.beam([q, 45, DECK - (q - 56) * 0.4615], [q, 79, DECK - (q - 56) * 0.4615], 1.6, 1, S.timber); }
        // Painted edges, tyres, ladders and bollards
        m.box(58, 23.4, DECK, 158, 25.6, DECK + 0.25, S.hazard).box(58, 100.4, DECK, 158, 102.6, DECK + 0.25, S.hazard).box(154.6, 2, DECK, 157, 26, DECK + 0.25, S.hazard).box(154.6, 100, DECK, 157, 158, DECK + 0.25, S.hazard);
        for (const x of [94, 122, 148]) { fender(m, '+y', x, 26); fender(m, '-y', x, 100); }
        for (const y of [112, 130, 148, 14]) fender(m, '+x', 158, y);
        for (const x of [70, 96, 134]) fender(m, '+y', x, 158);
        climb(m, '+y', 122, 26, -4, DECK, { cage: false });
        climb(m, '-y', 122, 100, -4, DECK, { cage: false });
    });
    for (const [x, y] of [[88, 19], [116, 19], [144, 19], [92, 107], [152, 107], [152, 152]]) m.lathe(x, y, [[1.5, DECK], [1.3, DECK + 2.6], [2.1, DECK + 3], [2.1, DECK + 4]], S.house, { n: 8 });

    m.group('dock', 0.1);
    hall(m, dock, DECK, 42, { bay: 14.3, win: { w: 7.4, h: 14, z: 13 }, blind: { '+x': true, '-x': [3], '-y': [1] }, lit: 0.4, crown: 4, wide: 3.2,
        extra: { '+x': [{ a: 42, z: DECK + 0.4, w: 42, h: 29, depth: 20, frame: stone, sill: false, fill: M.fields(S.dark, [[0.06, 0.55, 0.2, 0.62, S.warm], [0.4, 0.55, 0.6, 0.62, S.warm], [0.8, 0.55, 0.94, 0.62, S.warm]]) }] } });
    girdle(m, dock, 35, 2.4, 0.8, S.house);
    saw(m, 'x', 8, 108, 6, 54, 42, 13, 5, { team: [1, 3] });
    // Leaves of the gate rolled to both sides, hoist beam above
    m.box(54.4, 27, DECK + 0.4, 57, 41.4, 35, M.steel('steel:3.6', { px: 12, py: 10 })).box(54.4, 84.6, DECK + 0.4, 57, 99, 35, M.steel('steel:3.6', { px: 12, py: 10 }));
    m.box(54, 24, 35, 58.6, 102, 38, iron).box(54, 60, 37.6, 78, 66, 41.4, S.house, { bevel: 0.6 });
    m.box(54, 54, 41.4, 57, 72, 53, stoneDark, { bevel: 0.8 });
    wallStar(m, '+x', 57, 63, 47, 5, S.houseLight, 1);
    m.detail(() => {
        for (const y of [34.2, 91.8]) { wallStar(m, '+x', 57, y, 21, 4.6, S.house, 0.6); m.box(57, y - 6.8, DECK + 1, 57.4, y + 6.8, DECK + 4.4, S.hazard); }
        m.rod([74, 63, 37.6], [74, 63, 18], 0.4, S.black, { n: 4 });
        m.box(72.4, 61.4, 14, 75.6, 64.6, 18, S.hazard);
        for (const [side, x, y] of [['-x', 6, 22.3], ['-x', 6, 65.2], ['-x', 6, 93.8], ['-y', 38, 8]]) K.downpipe(m, side, x, y, DECK, 42, S.pipeDark);
        K.fusebox(m, '-x', 6, 55, DECK + 3, 6, 8);
    });
    K.door(m, '-x', 6, 29, DECK, 5.6, 10.6);
    K.door(m, '-y', 27, 8, DECK, 5.6, 10.6);
    climb(m, '-x', 6, 78, DECK, 44);

    m.group('boilerhouse', 0.22);
    hall(m, [8, 114, 50, 150], DECK, 23, { bay: 12, win: { w: 6.4, h: 8, z: 5 }, blind: { '-y': true, '+x': [1] }, crown: 2.6, lit: 0.8 });
    K.parapet(m, 8, 114, 50, 150, 23, 1.8, 1.8, stoneLight);
    K.door(m, '+x', 50, 129.4, DECK, 5.6, 10.4);
    for (const [x, y, r, h] of [[20, 126, 6, 86], [38, 133, 5, 70]]) { m.box(x - 8, y - 8, 23, x + 8, y + 8, 28, stoneDark, { bevel: 0.8 }); chimney(m, x, y, 28, h, r, { mat: brick, rings: 2, hoops: 3, ladder: x < 30 ? '-x' : undefined, lamps: true, stump: x < 30 ? 1 : 0.5 }); }
    vent(m, 40, 119, 23, 2, 5);
    vent(m, 14, 143, 23, 2, 5);
    K.run(m, [[29, 114, 17], [29, 108, 17]], 2.4, copper, { gap: 60 });

    // Harbour master: brick shaft with a glass lantern
    m.group('office', 0.32);
    m.prism(oct(78, 142, 13), DECK, 9, stoneDark, { bevel: 0.6 });
    m.prism(oct(78, 142, 11), 9, 40, M.bands(brick, [[14, 16.4, S.house], [-3, 0, stone]]), { taper: 0.92 });
    m.detail(() => { for (let i = 0; i < 8; i++) if (i !== 1) for (const z of [14, 29]) { m.push().move(78, 142, 0).rotZ((TAU * (i + 0.5)) / 8 + TAU / 16).box(z < 20 ? 9.4 : 9, -1.9, z, z < 20 ? 10.4 : 10, 1.9, z + 6.4, S.glass, { side: S.cream, front: i % 3 ? S.glassDark : S.warm }).pop(); } });
    K.door(m, '+y', 75.2, 152, DECK + 3, 5.6, 10);
    m.prism(oct(78, 142, 13.4), 40, 42.4, stoneLight, { bevel: 0.5 });
    m.prism(oct(78, 142, 11), 42.4, 51, M.glass('glass:3.2', { px: 5, py: 9, frame: 'steel:2.2', lit: 0.5 }), { taper: 1.06 });
    m.prism(oct(78, 142, 14), 51, 53.4, stoneLight, { bevel: 0.5 });
    m.prism(oct(78, 142, 13), 53.4, 64, S.house, { taper: 0.12 });
    m.rod([78, 142, 63], [78, 142, 72], 0.8, brass, { n: 6 });
    m.ball(78, 142, 72, 1.6, S.red, { n: 7, rows: 5 });
    m.detail(() => K.rail(m, Array.from({ length: 9 }, (_, i) => [78 + 13 * Math.cos((TAU * (i + 0.5)) / 8), 142 + 13 * Math.sin((TAU * (i + 0.5)) / 8)]), 42.4, 3.4, S.yellow, { gap: 6 }));

    // Harbour crane on a portal
    m.group('portal', 0.42);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { m.beam([cx + sx * 15, cy + sy * 15, DECK], [cx + sx * 7, cy + sy * 7, 29], 3.4, 3.4, S.yellow); m.box(cx + sx * 15 - 3.4, cy + sy * 15 - 2.6, DECK, cx + sx * 15 + 3.4, cy + sy * 15 + 2.6, DECK + 4, iron, { bevel: 0.6 }); }
    m.detail(() => { for (const s of [-1, 1]) { m.beam([cx + s * 12, cy - 12, 14], [cx + s * 12, cy + 12, 14], 1.8, 1.8, S.yellow).beam([cx - 12, cy + s * 12, 14], [cx + 12, cy + s * 12, 14], 1.8, 1.8, S.yellow); m.box(90, cy + s * 15 - 0.6, DECK, 156, cy + s * 15 + 0.6, DECK + 0.7, S.steelDark); } });
    m.lathe(cx, cy, [[11, 28], [11, 31], [8, 31]], iron, { n: 14, bottom: iron });
    const home = m.now;
    m.part('jib', { pivot: [cx, cy, 31] });
    m.push().move(cx, cy, 31).rotZ(-1.62);
    m.cyl(0, 0, 0, 2, 8.4, 8, S.steelDark, { n: 14 });
    m.box(-17, -6.4, 2, 5, 6.4, 15, S.house, { bevel: 1 });
    m.box(-18, -5, 3, -16.4, 5, 9.4, stoneDark, { bevel: 0.6 });
    m.box(1, 6.4, 3, 9, 12, 12, S.yellow, { bevel: 0.8, side: S.glass, front: S.glass });
    lattice(m, [3, 0, 8], [60, 0, 41], 4.4, S.yellow, { card: M.truss('gold:4'), r: 0.6 });
    m.beam([-7, -3, 15], [-3, 0, 32], 1.6, 1.6, S.yellow).beam([-7, 3, 15], [-3, 0, 32], 1.6, 1.6, S.yellow);
    m.beam([-3, 0, 32], [48, 0, 36], 0.8, 0.8, S.pipeDark).beam([-3, 0, 32], [-15, 0, 15], 0.8, 0.8, S.pipeDark);
    m.cyl(60, 0, 39.4, 42.4, 1.6, 1.6, S.steelDark, { n: 8 });
    m.rod([60, 0, 40], [60, 0, 4], 0.45, S.black, { n: 4 });
    m.box(58, -1.6, 0, 62, 1.6, 4, S.hazard, { bevel: 0.6 });
    m.detail(() => { m.box(-14, -6.8, 5, -4, -6.4, 11, S.louvreDark).box(-14, 6.4, 5, -4, 6.8, 11, S.louvreDark); m.pipe([[60, 0, 0], [60, 0, -2.4], [61.6, 0, -3.4], [62.4, 0, -2]], 0.6, S.pipe, { n: 5 }); K.rail(m, [[-16, -5.4], [2, -5.4]], 15, 3, S.yellow); });
    m.pop();
    m.now = home;
    m.anim('NAYARD_A', { kind: 'swing', part: 'jib', axis: [0, 0, 1], angle: 0.13, seconds: 9 });
    m.anim('NAYARD_D', { kind: 'swing', part: 'jib', axis: [0, 0, 1], angle: 0.5, seconds: 5 });

    // Repair arm on the other quay, lamps at the mouth of the basin
    m.group('pillar', 0.5);
    m.lathe(134, 13, [[6, DECK], [6, DECK + 2], [4.4, DECK + 3], [4.4, 21], [5.4, 22], [5.4, 24]], S.house, { n: 12, bands: [stoneDark, iron, S.house, iron, iron] });
    welder(m, 'arm', 134, 13, 24, TAU / 4 + 0.1, 'NAYARD_S1');
    m.anim('NAYARD_S', { kind: 'swing', part: 'arm', axis: [0, 0, 1], angle: 0.3, seconds: 3 });
    for (const [i, y] of [[0, 20], [1, 106]]) {
        m.now = m.parts.findIndex((p) => p.name === 'pillar');
        m.lathe(152, y, [[2, DECK], [1.6, DECK + 9]], stoneLight, { n: 8, bands: [i ? S.house : S.white], top: iron });
        m.part(`beacon${i}`, { casts: false });
        m.ball(152, y, DECK + 10.6, 1.9, i ? S.green : S.red, { n: 8, rows: 5 });
        m.anim(i ? 'NAYARD_BB' : 'NAYARD_B', { kind: 'blink', part: `beacon${i}`, seconds: 1.8, on: 0.55, offset: i * 0.5 });
    }

    m.group('yard', 0.64);
    // Screw of a ship, anchor and chain, crates and fuel on the quay
    m.push().move(76, 15, DECK + 1).rotZ(0.4);
    m.cyl(0, 0, 0, 3.4, 2, 1.4, brass, { n: 9 });
    for (let i = 0; i < 4; i++) m.push().rotZ((TAU * i) / 4).move(4.6, 0, 1.6).rotX(0.5).prism([[-3, -1], [1, -2.8], [4, -1.6], [4.2, 1.2], [1, 2.6], [-3, 1]], -0.4, 0.4, brass).pop();
    m.pop();
    m.push().move(104, 14, DECK + 0.8).rotZ(0.3).box(-6, -0.7, 0, 5, 0.7, 1.4, ironDark).box(4, -3, 0, 5, 3, 1.4, ironDark).extrude('z', [[-6, 0], [-3, 5], [-1, 6.4], [-2.4, 3], [-4, 0], [-2.4, -3], [-1, -6.4], [-3, -5]], 0, 1.4, ironDark).pop();
    K.crate(m, 100, 146, DECK, 7, 7, 7);
    K.crate(m, 109, 148, DECK, 5.4, 5.4, 5.4);
    K.crate(m, 101, 147, DECK + 7, 5, 5, 5);
    drums(m, 92, 150, DECK, [[0, 0, S.house], [4.4, 0.4, S.olive], [2, -4, S.olive]]);
    tank(m, 146, 146, DECK, 6, 14, S.steelLight, S.house, { n: 12, ladder: null });
    lifebuoy(m, 128, 22, DECK);
    lifebuoy(m, 104, 104.6, DECK);
    flagstaff(m, 152, 156, DECK, 34, 15, 9);
    lampPost(m, 100, 5, DECK, 20, S.pipeDark, { side: '+y' });
    lampPost(m, 60, 30, DECK, 18, S.pipeDark, { side: '+x' });
    lampPost(m, 104, 155, DECK, 20, S.pipeDark, { side: '-y' });
    m.detail(() => m.cable([144, 19, DECK + 3.4], [116, 19, DECK + 3.4], 2.6, 0.5, rope).cable([92, 107, DECK + 3.4], [104, 104.6, DECK + 1], 1, 0.5, rope));
    finish(m, { fire: [[44, 90, 46], [30, 142, 26], [78, 142, 44]], holes: [[50, 98, 42, 14], [46, 146, 20, 9], [80, 150, 34, 8], [10, 12, 34, 9]] });
}
