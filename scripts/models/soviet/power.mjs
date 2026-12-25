// Tesla reactor and nuclear reactor.
import { K, M, S, TAU, arched, arcs, boiler, brass, brick, chimney, chrome, climb, coil, copper, cream, drums, fence, finish, hall, iron, ironDark, lampPost, lantern, later, medal, oct, sheet, stone, stoneDark, stoneLight, tank, transformer, trefoil, vent, wallLamp } from './kit.mjs';

// Tower of windings with a polished ball; z = middle of the ball.
function teslaTower(m, x, y, z, r = 1) {
    m.prism(oct(x, y, 15.4), 3, 7.4, stoneDark, { taper: 0.93, bevel: 0.6 });
    m.prism(oct(x, y, 12.4), 7.4, 13, S.house, { taper: 0.86, top: ironDark });
    for (let i = 0; i < 4; i++) {
        const a = (TAU * (i + 0.5)) / 4, P = (q, h) => [x + q * Math.cos(a), y + q * Math.sin(a), h];
        m.beam(P(12.2, 4), P(7.4, 32), 2.2, 2.2, iron);
        m.detail(() => { m.beam(P(12.6, 7), P(12.6, 8.6), 3.4, 3.4, S.pipeDark); m.box(...P(6.4, 31).map((v, k) => v - [1.5, 1.5, 0][k]), ...P(7.4, 34).map((v, k) => v + [1.5, 1.5, 0][k]), S.pipeDark); });
    }
    coil(m, x, y, 13, z - 8, 10.4 * r, 6.4 * r, 6);
    m.lathe(x, y, [[3.4, z - 8.4], [6.4, z - 7.6], [6.4, z - 6.4], [3, z - 5.6]], S.steelLight, { n: 12, open: true });
    m.ball(x, y, z, 7.4 * r, chrome, { n: 14, rows: 8 });
}

export function NAPOWR(m) {
    const box = [8, 6, 70, 46];
    m.group('base');
    K.plinth(m, 2, 2, 118, 78, 3);
    m.detail(() => {
        for (const [x, y] of [[73, 20], [73, 60], [40, 48]]) m.box(x, y, 3, x + 5, y + 3, 3.25, S.grille);
        m.box(77, 3.4, 3, 78.4, 76.6, 3.3, S.hazard);
    });

    m.group('hall', 0.06);
    hall(m, box, 3, 26, { blind: { '-x': [1], '+x': true, '+y': [2] }, lit: 0.45 });
    arched(m, 'x', 6, 46, 7, 71, 26, 17, { team: [16, 39, 62], hoops: 8 });
    for (const [x, s] of [[71, 1], [7, -1]]) m.detail(() => {
        for (let i = 1; i < 6; i++) { const a = (Math.PI * i) / 6; m.beam([x + s * 0.2, 26, 26], [x + s * 0.2, 26 + Math.cos(a) * 19, 26 + Math.sin(a) * 16], 0.8, 0.8, S.steelDark); }
        m.box(x - 0.6, 6, 25, x + 0.6, 46, 26.6, stoneLight);
    });
    lantern(m, 21, 21.5, 57, 30.5, 41, 3.6);
    m.detail(() => { for (let x = 24; x < 57; x += 6) for (const y of [21.2, 30.8]) m.box(x - 0.4, y - 0.4, 41, x + 0.4, y + 0.4, 44.6, S.steelDark); });
    for (const x of [13, 65]) vent(m, x, 26, 42, 2.4, 5, S.steel);
    // Back and gable ends
    K.door(m, '-x', 8, 23.4, 3, 5.2, 10);
    medal(m, '-x', 8, 26, 21, 3.6);
    K.shutter(m, '+x', 70, 19.5, 3, 13, 14, sheet);
    wallLamp(m, '+x', 70, 14, 15).detail(() => { for (const [side, x, y] of [['-y', 23.4, 6], ['-y', 54.6, 6], ['+y', 54.6, 46]]) K.downpipe(m, side, x, y, 3, 26, S.pipeDark); });
    climb(m, '-y', 60.6, 6, 3, 27, { cage: false });
    K.fusebox(m, '-y', 34, 6, 6, 5, 6);
    K.tray(m, [[36.5, 5.2, 14], [36.5, 5.2, 23], [50, 5.2, 23]], 2.2);
    K.door(m, '+y', 42.6, 46, 3, 5.2, 10);

    m.group('boilers', 0.2);
    for (const y of [57, 70]) boiler(m, 12, y, 11, 5.8, 42, { ground: 3 });
    K.run(m, [[29.6, 57, 20], [29.6, 57, 23], [29.6, 47, 23]], 1.5, copper);
    K.run(m, [[29.6, 70, 20], [29.6, 70, 22], [36, 70, 22], [36, 60, 22], [36, 47, 22]], 1.5, copper);
    K.valve(m, 36, 63.5, 22, 1.5);
    chimney(m, 63, 63.5, 3, 52, 4.4, { mat: iron, rings: 1, hoops: 3, ladder: '+y' });
    m.box(57.6, 54, 3, 68.4, 73, 6, stoneDark, { bevel: 0.6 });
    for (const y of [57, 70]) K.run(m, [[56, y, 11], [60, y, 11], [63, 63.5, 11]], 1.7, S.pipeDark, { gap: 40 });
    later(m, 'steam', 29.6, 70, 21);

    m.group('coils', 0.42);
    teslaTower(m, 97, 21, 63);
    teslaTower(m, 97, 59, 63);
    arcs(m, 'NAPOWR_A', [97, 25, 64], [97, 55, 64], { count: 5, seconds: 0.55, amp: 6, r: 0.75 });
    arcs(m, 'NAPOWR_AB', [94, 27, 61], [71, 26, 43], { count: 4, seconds: 0.7, amp: 5, r: 0.5 });

    m.group('yard', 0.62);
    const heads = [transformer(m, 105, 27, 3, 9, 8, 8), transformer(m, 105, 45, 3, 9, 8, 8)];
    heads.forEach((list, i) => list.forEach((p, k) => m.detail(() => m.cable(p, [97 + (k - 1) * 3, i ? 52 : 28, 24 + k * 6], 2.4, 0.4, S.black, { sway: 0.3, steps: 4 }))));
    K.run(m, [[70, 40, 9], [84, 40, 9], [84, 36, 9], [104, 36, 9]], 1.3, copper, { gap: 14 });
    m.detail(() => m.box(83, 34.8, 3, 85, 37.2, 8, stoneDark).box(94, 34.8, 3, 96, 37.2, 8, stoneDark));
    fence(m, [[80, 76], [116, 76], [116, 4], [80, 4]], 3, 6);
    m.detail(() => { for (const [x, y] of [[98, 76.4], [98, 3.6]]) m.box(x, y - 0.2, 5, x + 5, y + 0.2, 8.6, S.hazard); });
    lampPost(m, 75, 73, 3, 18, S.pipeDark, { side: '+x' });
    K.crate(m, 8, 50.6, 3, 4.6, 4.6, 4.4);
    drums(m, 5.4, 75, 3, [[0, 0, S.house], [4.2, 0.2]]);
    m.detail(() => { m.push().move(74, 9, 6.2).rotX(TAU / 4); m.lathe(0, 0, [[3.2, -2.4], [3.2, -1.8], [1.6, -1.8], [1.6, 1.8], [3.2, 1.8], [3.2, 2.4]], S.wood, { n: 10, bands: [S.wood, S.wood, copper, S.wood, S.wood] }); m.pop(); });
    finish(m, { fire: [[58, 40, 32], [30, 66, 16], [97, 59, 40]], holes: [[60, 44, 24, 13], [97, 62, 28, 8], [26, 70, 12, 8], [12, 8, 22, 8]] });
}

// ---------------------------------------------------------------- nuclear reactor
// Cooling tower: shell on slanted legs with an open inside, rings in the colour of the player.
function coolingTower(m, x, y, r, h, n = 22) {
    const shell = M.bands(M.concrete('cream:4.7', { px: 9, py: 10, ties: false, kind: 'masonry' }), []), foot = 13, R = (q) => r * (0.66 + 0.34 * ((0.74 - q) / 0.74) ** 2 * (q < 0.74 ? 1 : 1.9)), Z = (q) => foot + (h - foot) * q;
    m.lathe(x, y, [[r + 3.4, 3], [r + 3.4, 5.4], [r + 1, 5.4]], stoneDark, { n, open: true, bottom: null });
    m.poly(oct(x, y, r + 1, n).map(([a, b]) => [a, b, 4.2]), [0, 0, 1], M.paint('teal:2.4', { kind: 'none' }));
    const steps = [0, 0.1, 0.17, 0.34, 0.54, 0.74, 0.88, 0.955, 1], team = [1, 6];
    m.lathe(x, y, steps.map((q) => [R(q), Z(q)]), shell, { n, open: true, smooth: true, bottom: null, bands: steps.slice(1).map((_, i) => (team.includes(i) ? S.house : shell)) });
    m.lathe(x, y, [[R(1), Z(1) - 0.4], [R(1) + 1.2, Z(1)], [R(1) + 1.2, Z(1) + 1.8], [R(1) - 1.6, Z(1) + 1.8], [R(0.88) - 1.6, Z(0.88)], [R(0.7) - 1.6, Z(0.7)]], stone, { n, open: true, bottom: null, bands: [stone, stone, stoneLight, stoneDark, stoneDark] });
    m.poly(oct(x, y, R(0.7) - 1.5, n).map(([a, b]) => [a, b, Z(0.71)]), [0, 0, 1], S.dark);
    m.lathe(x, y, [[R(0) - 1.4, Z(0.06)], [R(0) - 0.8, Z(0)], [R(0), Z(0)]], stoneDark, { n, open: true, bottom: null });
    const legs = Math.round(r / 2.9);
    for (let i = 0; i < legs; i++) { const a = (TAU * i) / legs, b = (TAU * (i + 0.5)) / legs, c = (TAU * (i + 1)) / legs, P = (q, k, z) => [x + k * Math.cos(q), y + k * Math.sin(q), z]; m.beam(P(b, r + 1.6, 5), P(a, R(0) - 0.6, foot + 0.6), 1.9, 1.9, stone); m.detail(() => m.beam(P(b, r + 1.6, 5), P(c, R(0) - 0.6, foot + 0.6), 1.9, 1.9, stone)); }
    m.detail(() => {
        const g = 0.8, q = R(g);
        m.lathe(x, y, [[q - 0.4, Z(g) - 0.5], [q + 2.2, Z(g)], [q + 2.2, Z(g) + 0.5], [q - 0.6, Z(g) + 0.5]], S.grille, { n, open: true, bottom: null });
        m.lathe(x, y, [[q + 2.1, Z(g) + 3.2], [q + 2.4, Z(g) + 3.2], [q + 2.4, Z(g) + 3.7], [q + 2.1, Z(g) + 3.7]], S.yellow, { n, open: true, bottom: null });
        for (let i = 0; i < n; i += 2) { const a = (TAU * i) / n; m.box(x + (q + 2.2) * Math.cos(a) - 0.25, y + (q + 2.2) * Math.sin(a) - 0.25, Z(g) + 0.4, x + (q + 2.2) * Math.cos(a) + 0.25, y + (q + 2.2) * Math.sin(a) + 0.25, Z(g) + 3.4, S.yellow); }
        for (let i = 0; i < 3; i++) { const a = (TAU * i) / 3 + 0.6; m.box(x + (R(1) + 0.6) * Math.cos(a) - 0.8, y + (R(1) + 0.6) * Math.sin(a) - 0.8, Z(1) + 1.8, x + (R(1) + 0.6) * Math.cos(a) + 0.8, y + (R(1) + 0.6) * Math.sin(a) + 0.8, Z(1) + 3.4, S.red); }
    });
    later(m, 'steam', x, y, Z(1) + 2);
}

export function NANRCT(m) {
    const cx = 112, cy = 108, house = [9, 98, 62, 150];
    m.group('base');
    K.plinth(m, 2, 2, 158, 158, 3);
    m.detail(() => {
        for (const [x, y] of [[74, 90], [148, 74], [86, 150], [66, 154]]) m.box(x, y, 3, x + 6, y + 3, 3.25, S.grille);
        m.box(146, 76, 3, 147.6, 156, 3.3, S.hazard).box(82, 142, 3, 146, 143.6, 3.3, S.hazard);
    });

    m.group('tower', 0.18);
    coolingTower(m, 43, 45, 34, 94);
    m.group('tower2', 0.26);
    coolingTower(m, 118, 38, 27, 72, 18);

    m.group('reactor', 0.36);
    m.prism(oct(cx, cy, 34, 12), 3, 21, M.bands(stone, [[2.6, 6.4, S.hazard]]), { taper: 0.95, top: stoneDark });
    m.detail(() => { for (let i = 0; i < 12; i++) { m.push().move(cx, cy, 0).rotZ((TAU * i) / 12); m.extrude('y', [[30, 3], [36.4, 3], [36.4, 6], [32.4, 21], [29, 21]], -1.8, 1.8, stoneLight); m.pop(); } });
    const plate = M.steel('cream:4.8', { px: 11, py: 9, seam: 0.58 });
    m.lathe(cx, cy, [[29.6, 21], [29.6, 25.4]], S.house, { n: 20, top: stoneDark });
    m.dome(cx, cy, 25.4, 28.4, 24, plate, { n: 20, rows: 5 });
    m.lathe(cx, cy, [[8.6, 46.4], [8.6, 50], [7, 52], [4, 53]], ironDark, { n: 12 });
    m.detail(() => {
        for (let i = 0; i < 8; i++) { const a = (TAU * (i + 0.5)) / 8, P = (q) => [cx + 28.7 * Math.cos(q) * Math.cos(a), cy + 28.7 * Math.cos(q) * Math.sin(a), 25.4 + 24.4 * Math.sin(q)]; for (let k = 0; k < 3; k++) m.beam(P(k * 0.41), P((k + 1) * 0.41), 1.5, 1, iron); }
        for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6; m.cyl(cx + 6.6 * Math.cos(a), cy + 6.6 * Math.sin(a), 51.6, 52.6, 0.7, 0.7, S.pipe, { n: 5 }); }
        K.rail(m, Array.from({ length: 9 }, (_, i) => [cx + 31.4 * Math.cos((TAU * i) / 8), cy + 31.4 * Math.sin((TAU * i) / 8)]), 21, 3.6, S.yellow, { gap: 24 });
    });
    // Air lock with a round door towards the yard
    m.box(142, cy - 8, 3, 151, cy + 8, 19, stone, { bevel: 1, top: stoneDark });
    m.push().move(151, cy, 11).rotY(TAU / 4);
    m.lathe(0, 0, [[7, 0], [7, 1], [5.8, 1.2]], S.hazard, { n: 14, open: true, bottom: null }).lathe(0, 0, [[5.8, 0.2], [5.4, 1], [2, 1.4]], iron, { n: 14 });
    m.detail(() => { m.torus(0, 0, 2.4, 2.4, 0.4, brass, { n: 10, k: 4 }); for (const a of [0, TAU / 6, TAU / 3]) m.push().rotZ(a).box(-2.4, -0.3, 2.1, 2.4, 0.3, 2.7, brass).pop(); });
    m.pop();
    wallLamp(m, '+x', 151, cy, 17.6);

    // Light behind thick glass; it breathes while the core is hot
    const eyes = (from) => { for (let i = from; i < 12; i += 2) { const a = (TAU * (i + 0.5)) / 12; m.push().move(cx, cy, 0).rotZ(a).box(28.6, -2.6, 10.4, 32.2, 2.6, 15.4, M.light(from ? 'acid' : 'green')).pop(); } }, home = m.now;
    for (const i of [0, 1]) { m.now = home; m.part(`NANRCT_A${i}`, { casts: false }); eyes(i); m.anim(i ? 'NANRCT_AB' : 'NANRCT_A', { kind: 'blink', part: `NANRCT_A${i}`, seconds: 2.4, on: 0.7, offset: i * 1.2 }); }
    m.now = home;
    m.detail(() => { for (let i = 0; i < 12; i++) { const a = (TAU * (i + 0.5)) / 12; m.push().move(cx, cy, 0).rotZ(a).box(29, -3.2, 9.8, 32, 3.2, 16, S.steelDark).pop(); } });

    m.group('hall', 0.12);
    hall(m, house, 3, 26, { bay: 13.4, blind: { '-y': [1], '+x': [1, 2], '+y': [1, 2] }, lit: 0.4 });
    arched(m, 'y', 8, 63, 97, 151, 26, 17, { team: [106, 142], hoops: 7, end: brick, mat: sheet });
    for (const [y, side] of [[151, '+y'], [97, '-y']]) { m.push().move(35.5, y, 33.4).rotX(side === '+y' ? -TAU / 4 : TAU / 4); m.cyl(0, 0, 0, 0.9, 7.4, 7, trefoil, { n: 16 }); m.pop(); }
    K.shutter(m, '+y', 25, 150, 3, 21, 15, sheet);
    K.door(m, '-y', 25.6, 98, 3, 5.2, 10);
    for (const y of [114, 133]) vent(m, 35.5, y, 42.6, 3, 6);
    m.detail(() => { K.downpipe(m, '-x', 9, 111, 3, 26, S.pipeDark); K.downpipe(m, '-x', 9, 137, 3, 26, S.pipeDark); });
    climb(m, '-x', 9, 122.6, 3, 27, { cage: false });
    K.fusebox(m, '-x', 9, 101.4, 6, 5, 7);

    m.group('pipes', 0.55);
    K.run(m, [[62, 108, 12], [70, 108, 12], [70, 108, 24], [82, 108, 24]], 3.2, copper, { gap: 12, n: 10 });
    K.run(m, [[62, 122, 9], [81, 122, 9]], 3.2, S.pipe, { gap: 9, n: 10 });
    K.valve(m, 71, 122, 12, 2.6);
    K.run(m, [[43, 80, 7], [43, 91, 7], [43, 91, 14], [43, 98, 14]], 3, S.pipe, { n: 10 });
    K.run(m, [[104, 62, 7], [104, 70, 7], [104, 76, 12]], 3, S.pipe, { n: 10 });
    K.run(m, [[78, 40, 6], [91, 40, 6]], 2.6, S.pipeDark, { n: 9 });
    m.detail(() => { m.box(68, 105.6, 3, 72, 110.4, 9, stoneDark); m.box(41, 88.4, 3, 45, 93, 5, stoneDark); });
    // Ventilation stack
    m.prism(oct(82, 78, 7), 3, 8, stoneDark, { bevel: 0.6 });
    chimney(m, 82, 78, 8, 100, 3.6, { mat: S.white, rings: 3, rim: S.steelDark, hoops: 2, ladder: '-x', cage: false, lamps: true, smoke: false });

    m.group('yard', 0.68);
    m.detail(() => drums(m, 134, 147, 3, [[0, 0, S.yellow], [5.4, 2, S.yellow], [2.6, 5.4, S.yellow], [-4, 5.6, S.house]]));
    K.rail(m, [[126, 156.4], [146, 156.4], [146, 145]], 3, 4.6, S.yellow);
    K.sign(m, '+y', 126.4, 157, 3, 7, 7, trefoil, { post: 4 });
    transformer(m, 70, 134, 3, 10, 9, 8);
    transformer(m, 70, 147, 3, 10, 8, 8);
    tank(m, 92, 151, 3, 4.6, 12, S.steelLight, S.house, { n: 12, ladder: null });
    tank(m, 104, 151, 3, 4.6, 12, S.steelLight, S.house, { n: 12, ladder: null });
    m.detail(() => m.pipe([[92, 151, 16], [92, 151, 18.4], [104, 151, 18.4], [104, 151, 16]], 0.9, copper, { n: 6 }));
    K.crate(m, 150, 82, 3, 6, 6, 6);
    lampPost(m, 154, 94, 3, 18, S.pipeDark, { side: '-x' });
    lampPost(m, 118, 155, 3, 18, S.pipeDark, { side: '-y' });
    finish(m, { fire: [[58, 146, 28], [cx + 20, cy + 20, 32], [60, 62, 40]], holes: [[58, 146, 24, 13], [cx + 20, cy + 18, 33, 11], [60, 66, 44, 11], [14, 100, 20, 8]] });
}
