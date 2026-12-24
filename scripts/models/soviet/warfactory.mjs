// NAWEAP, the tank works of the Soviets, on paper a tractor factory. Two wings of workshops stand along the lane in which the vehicles are put together. Its roof rolls
// apart on cross girders, below it a travelling crane carries turrets, and a gate of three leaves disappears into the gatehouse. At the back the drawing office,
// the round stair tower and the stack of the forge.
import { BRICK, COARSE, H, M, MAT, TAU, TEAM, WARN, banner, bareHull, castStar, climb, cogwheel, drafting, fuelPump, hash, honourBoard, horns, jibCrane, neon, noise3, spareTurret, squareStack, star5, weld, wheelBed } from './own.mjs';

// Plot 200 x 120. The lane x 13..137, y 37..83 and the apron x 137..198, y 30..90 stay free and level with the ground.
const NORTH = [6, 12, 122, 37], SOUTH = [6, 83, 122, 106], HEAD = [6, 12, 34, 106], GATE = [121, 28, 138, 92], TOWER = [20, 104, 11];
const YARD = 0.8, FLOOR = 2.4, EAVES = 49.6, TOP = 72.4, GATETOP = 58, RAIL = 54, RIBS = [36.6, 64.2, 91.8, 119.4], BAYS = [43.4, 60.2, 77, 93.8, 110.6];
const HOLE = { a: 39.2, z: 0.6, w: 41.6, h: 36.8, flush: true };
const steel = H.plate('gun:4.4'), dark = H.plate('gun:3.2'), WALL = H.brick('brick:3.2'), LIGHT = H.plaster('cream:5.2'), LIME = H.plaster('cream:4.4'), YELLOW = H.plate('gold:4.6'), SHEET = H.sheet('steel:4.4', 0, 2.4);
// Rooflight: panes between iron bars, here and there with the light of the hall behind them.
const SKY = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const a = (X - 36.6) / 4.6, b = (Math.abs(Y - 60) - 3.9) / 3.9, k = M.H(Math.floor(a), Math.floor(b), Y < 60 ? 3 : 8);
    if (M.mod(a, 1) < 0.07 || M.mod(b, 1) < 0.08) M.set(o, 'gun:3.4'); else if (k > 0.7) H.LIT.shade(o, s, t, w, h, X, Y, Z, seed); else M.set(o, 'glass:4.2', 0.8 + k * 0.5);
}, { edge: 0, surface: 'glass', place: true });
// The same from near: one looks between the bars down into the hall, over every pane lies a streak of sky, a few are mended with sheet.
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], SKYCLEAR = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const a = (X - 36.6) / 4.6, b = (Math.abs(Y - 60) - 3.9) / 3.9, u = M.mod(a, 1), v = M.mod(b, 1), k = M.H(Math.floor(a), Math.floor(b), Y < 60 ? 3 : 8);
    if (u < 0.07 || v < 0.08) { M.set(o, 'gun:3.4'); return; }
    if (k > 0.93) { M.set(o, 'steel:4', 0.8 + 0.3 * noise3(X * 0.3, Y * 0.3, 2)); return; }
    if (k > 0.86) { H.LIT.shade(o, s, t, w, h, X, Y, Z, seed); return; }
    // A third of the panes hangs so that it mirrors the sky.
    if (k < 0.34) { M.set(o, 'glass:4.2', 0.86 + k * 1.2 + (u + v > 1.05 && u + v < 1.4 ? 0.3 : 0)); return; }
    const band = 1.5 - Math.abs(u * 0.8 + v * 0.6 - 0.35 - k * 0.6) * 7, dirt = (v - 0.84) * 5, i = Math.floor(s / o.px) & 3, j = Math.floor(t / o.px) & 3;
    if (Math.max(band, dirt) > (ORDER[j * 4 + i] + 0.5) / 16) M.set(o, dirt > band ? 'steel:4.2' : 'glass:5.2'); else o.index = 0;
}, { cut: true, edge: 0, surface: 'glass', place: true });
// Oil that has dripped on a floor: dark in the middle, single drops around it.
const OIL = M.make((o, s, t, w, h, X, Y) => {
    const q = Math.hypot(s / w - 0.5, t / h - 0.5) * 2 + (noise3(X * 0.45, Y * 0.45, 9) - 0.5) * 1.5;
    if (q < 0.62 || (q < 0.95 && noise3(X * 1.6, Y * 1.6, 3) > 0.7)) M.set(o, q < 0.4 ? 'ink:4.6' : 'gun:3.6'); else o.index = 0;
}, { cut: true, edge: 0, surface: 'none', kind: 'none', gloss: 0.5, place: true });
// The number of the works on the roofs, for the pilots.
const NUMBER = M.make((o, s, t, w, h) => {
    const u = (s / w) * 2 - 1, v = (t / h) * 2 - 1, q = Math.hypot(u, v), bow = (c, r) => Math.abs(Math.hypot(u, v - c) - r) < 0.085 && (u > -0.06 || Math.abs(v - c) > r * 0.72);
    if (((q > 0.86 && q < 0.97) || bow(0.27, 0.24) || bow(-0.24, 0.29)) && noise3(s * 0.8, t * 0.8, 4) < 0.76) M.set(o, 'white:5.2'); else o.index = 0;
}, { cut: true, edge: 0, surface: 'none', kind: 'none' });
// The star that is painted over all three leaves of the gate.
const LEAF = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const y = Y - 60, z = Z - 20, q = Math.hypot(y, z);
    if (Z < 3.4) { WARN.shade(o, s, t, w, h, X, Y, Z, seed); return; }
    TEAM.shade(o, s, t, w, h, X, Y, Z, seed);
    if (star5(y, z, 12.6) || (q > 14 && q < 15.2)) M.set(o, 'white:5.7');
    if (M.mod(Y - 39.4, 6.87) < 0.2) { M.mul(o, 0.72); M.wear(o, 0.9); }
}, { kind: 'metal', surface: 'plate', edge: 0.7, place: true });

export const warFactory = H.structure(5, 3, (m) => {
    H.breach(m, 77, 106, 38, 13); H.breach(m, 138, 34, 55, 10);
    m.group('base', 0);
    ground(m);
    m.group('halls', 0.08);
    wings(m);
    m.group('inside', 0.16);
    lane(m);
    crane(m);
    m.group('head', 0.24);
    head(m);
    m.group('roof', 0.36);
    halves(m);
    m.group('portal', 0.46);
    gate(m);
    m.group('stacks', 0.6);
    stacks(m);
    m.group('yard', 0.74);
    northPlot(m); southPlot(m);
}, { budget: 'works', garrison: false });

function ground(m) {
    for (const rect of [[1, 1, 136.8, 36.8], [137.2, 1, 199, 29.6], [1, 83.2, 136.8, 119], [137.2, 90.4, 199, 119]]) H.yard(m, rect, YARD);
    m.box(1, 36.9, -1, 13, 83.1, 0.4, H.concrete('stone:4.2')); m.box(12.9, 36.9, -1, 137, 83.1, 0.5, H.concrete('stone:3.5')); m.box(136.6, 29.7, -1, 198.8, 90.3, 0.4, H.concrete('stone:4.5'));
    m.detail(() => {
        for (const y of [38.6, 80.4]) m.box(14, y, 0.4, 120, y + 1, 0.62, H.plate('gold:4.8'));
        for (const y of [35.2, 83.6]) m.box(140, y, 0.3, 197, y + 1.2, 0.52, H.plate('white:5.4'));
        m.box(139, 38, 0.3, 141.6, 82, 0.56, MAT.iron, { top: H.louvre('gun:3.2', 0.7) });
        // The belts of all that has rolled out have left their print.
        const print = H.once('belts', () => M.make((o, s, t) => { if (hash(Math.floor(s * 2.2), Math.floor(t * 2.2), 5) < 0.4 || M.mod(s, 1.3) < 0.5) o.index = 0; else M.set(o, 'stone:3.4'); }, { kind: 'masonry', surface: 'concrete', edge: 0, cut: true }));
        for (const [y, w] of [[48.6, 4.4], [67, 4.4]]) m.poly([[142, y, 0.45], [197, y - 1.4, 0.45], [197, y - 1.4 + w, 0.45], [142, y + w, 0.45]], [0, 0, 1], print);
    });
}

// ---------------------------------------------------------------- the two wings
function wings(m) {
    const style = { ports: 0, lit: 0.42, foot: COARSE, lining: LIME, column: COARSE, band: LIGHT, window: { head: 'none', mat: MAT.steelDark, look: 'open', h: 11 } };
    const low = BAYS.map((x) => ['w', x, { w: 13, h: 13.6, sill: 5.6, bars: [4, 3] }]), high = BAYS.map((x) => ['w', x, { w: 15, sill: 6.4, bars: [5, 2], ledge: null }]);
    H.storeys(m, SOUTH, FLOOR, [24.6, 22.6], [WALL, LIGHT], {
        S: [low, high], N: '.', W: [[], [['w', 93.4, { w: 8, sill: 6.4, bars: [3, 2] }]]],
        E: [[['d', 98.8, { kind: 'steel', mat: TEAM, light: 'white' }]], [['w', 98.8, { w: 8.4, sill: 6.4, bars: [3, 2] }]]],
    }, { ...style, inside: turnery });
    H.storeys(m, NORTH, FLOOR, [24.6, 22.6], [WALL, LIGHT], {
        N: [[['d', 113.6, { kind: 'steel', mat: H.plate('teal:3.6'), light: 'warm' }], ...BAYS.slice(0, 4).map((x) => ['w', x, { w: 11.6, h: 8, sill: 11, bars: [4, 2] }])], [26, ...BAYS].map((x) => ['w', x, { w: 6.6, sill: 6.4, bars: [2, 2] }])],
        S: '.', W: [[['w', 21.6, { w: 11, h: 13.6, sill: 5.6, bars: [3, 3] }]], [['w', 21.6, { w: 13, sill: 6.4, bars: [4, 2] }]]], E: '.',
    }, { ...style, inside: forge });
    for (const [side, rect, list] of [['S', SOUTH, [34.9, 51.8, 68.6, 85.4, 102.2, 119.2]], ['N', NORTH, [9, 34.9, 51.8, 68.6, 85.4, 102.2]]]) H.onWall(m, side, rect, 0, 0, () => { for (const x of list) H.pilaster(m, x, FLOOR, FLOOR + 23.6, { mat: WALL, wide: 2.4, out: 0.8, foot: 2 }); });
    for (const [rect, gaps] of [[[34, 83, 122, 106], ['N', 'W']], [[34, 12, 122, 37], ['S', 'W']]]) {
        H.ring(m, rect, EAVES - 3.8, 3, 0.4, 0.1, TEAM, { inside: false, gaps });
        H.flatRoof(m, rect, EAVES, { parapet: 0, gaps, coping: LIGHT, lightning: false });
    }
    // Kerbs along the opening, below the skirts of the rolling roof.
    for (const [a, b] of [[35.5, 37.1], [82.9, 84.5]]) m.box(34.2, a, EAVES - 0.4, 121, b, EAVES + 1.2, LIGHT);
    H.on(m, 'E', 122, 0, 0, () => H.canopyOver(m, 98.8, 0, FLOOR + 17.6, { kind: 'slab', wide: 12.4, out: 7 }));
    m.detail(() => { for (const [side, at] of [['S', 106], ['N', 12]]) H.on(m, side, at, 121, 0, () => H.pipeDown(m, 0, EAVES - 1, YARD, { from: 1 })); for (const y of [94.8, 25.2]) m.push().move(78, y, EAVES + 0.06).rotZ(-TAU / 8).rotX(TAU / 4).texels(3, () => m.poly([[-7.6, 0, -7.6], [7.6, 0, -7.6], [7.6, 0, 7.6], [-7.6, 0, 7.6]], [0, 1, 0], NUMBER)).pop(); });
}
// What one sees through the panes: lathes below, drawing tables above.
function turnery(m, { rect: [x0, y0, x1, y1], z, top, level }) {
    const grey = H.cast('teal:4');
    if (!level) {
        if (m.damaged) return;
        for (const x of [40, 62, 84]) { m.box(x, y1 - 8.4, z, x + 15, y1 - 4.4, z + 4.6, grey); m.box(x - 0.2, y1 - 8.8, z + 4.5, x + 4.4, y1 - 4, z + 9, grey); m.box(x + 11.6, y1 - 7.8, z + 4.5, x + 14.6, y1 - 5, z + 8, grey); m.push().move(x + 4.3, y1 - 6.4, z + 7).rotY(TAU / 4).cyl(0, 0, 0, 1.2, 1.6, 1.6, MAT.chrome, { n: 10 }).cyl(0, 0, 1.2, 7.4, 0.8, 0.8, MAT.steel, { n: 9 }).pop(); m.box(x + 6.8, y1 - 8, z + 4.5, x + 9.4, y1 - 4.8, z + 6.4, H.plate('gold:4.4')); H.pendant(m, x + 7.4, y1 - 7, top, { drop: 7 }); }
        m.box(x0 + 26, y0 - 0.4, z, x1 - 22, y0 + 3.4, z + 6.6, MAT.oak); for (let x = x0 + 28; x < x1 - 24; x += 4) m.box(x, y0 - 0.2, z + 9, x + 0.6, y0 + 0.4, z + 9 + 2 + 3 * hash(Math.round(x), 2, 9), MAT.steel);
        return;
    }
    for (const x of [42, 58, 74, 90, 106]) if (!m.damaged || Math.abs(x - 77) < 20) { drafting(m, x, y1 - 7, z); H.pendant(m, x + 7, y1 - 9, top, { drop: 6 }); }
}
function forge(m, { rect: [x0, y0, x1, y1], z, top, level }) {
    if (m.damaged) return;
    if (level) { for (const x of [44, 70, 96]) H.pendant(m, x, y0 + 7, top, { drop: 6 }); return; }
    m.box(x0 + 30, y1 - 9, z, x0 + 46, y1, z + 9, BRICK); m.box(x0 + 33, y1 - 9.2, z + 4, x0 + 43, y1 - 8.9, z + 8, H.lamp('hot'));
    m.box(66, 20, z, 74, 27, z + 5, COARSE); m.box(67.4, 21, z + 5, 72.6, 26, z + 7.4, dark); for (const s of [65.6, 73]) m.box(s, 21.6, z, s + 1.6, 25.4, z + 17, dark); m.box(65.2, 21.4, z + 15, 75, 25.6, z + 19.4, dark); m.box(68.6, 22, z + 8.6, 71.4, 25, z + 15.2, MAT.steel);
}

// ---------------------------------------------------------------- the lane
function lane(m) {
    m.detail(() => {
        for (const [y, s] of [[37, 1], [83, -1]]) {
            for (const x of [46, 74, 100]) { m.box(x, Math.min(y - s * 0.5, y + s * 3.6), 0.4, x + 13, Math.max(y - s * 0.5, y + s * 3.6), 6.6, MAT.oak, { top: steel }); m.fine(() => { m.box(x + 1, Math.min(y + s * 0.6, y + s * 3), 6.5, x + 4, Math.max(y + s * 0.6, y + s * 3), 8.6, TEAM); m.box(x + 8, Math.min(y + s * 0.8, y + s * 2.6), 6.5, x + 9.6, Math.max(y + s * 0.8, y + s * 2.6), 8.8, steel); H.on(m, s > 0 ? 'S' : 'N', y, 0, 0, () => { m.box(x + 1, -0.1, 10, x + 12, 0.4, 16.4, MAT.oak); for (let i = 0; i < 7; i++) m.box(x + 2 + i * 1.4, 0.4, 15.4 - 2 - 2.6 * hash(i, x, 4), x + 2.5 + i * 1.4, 0.66, 15.4, MAT.steel); }); }); }
            H.on(m, s > 0 ? 'S' : 'N', y, 0, 0, () => { m.box(38, -0.4, 0.5, 119, 0.12, 13, H.plaster('teal:4.4')); m.fine(() => { for (const x of [66, 94, 116]) m.push().move(0, 0.12, 0), H.extinguisher(m, x, 6), m.pop(); }); });
        }
        H.on(m, 'S', 37, 0, 0, () => H.sign(m, 60, 20, 100, 27, 'WE KEEP THE PLAN', { ground: 'team:4.2', ink: 'white:6', y: 0.05 }));
        // Lamps of the hall on arms, oil on the floor.
        for (const x of [50, 78, 106]) for (const [side, y] of [['S', 37], ['N', 83]]) H.on(m, side, y, 0, 0, () => m.box(x - 5, -0.1, 29.4, x + 5, 0.7, 30.6, MAT.steelDark, { front: H.lamp('white') }));
        for (const [x, y, r] of [[72, 52, 4], [88, 66, 5.4], [104, 55, 3.4]]) m.poly([[x - r * 1.6, y - r, 0.56], [x + r * 1.6, y - r, 0.56], [x + r * 1.6, y + r, 0.56], [x - r * 1.6, y + r, 0.56]], [0, 0, 1], OIL);
    });
    // The next one: hull on trestles, somebody works at its nose.
    bareHull(m, 33, 60, 0.4); weld(m, 'torch', 49, 48, 13.6, { floor: 0.6 });
}
// Runway on brackets, bridge, trolley and a turret that is on its way.
function crane(m) {
    const home = m.now, [cx, z] = [24, 41.6], Y = (y, s, d0, d1) => [Math.min(y + s * d0, y + s * d1), Math.max(y + s * d0, y + s * d1)];
    for (const [y, s] of [[37, 1], [83, -1]]) {
        const [a, b] = Y(y, s, -0.5, 2.4);
        m.box(9, a, z - 3, 120.8, b, z - 0.6, dark);
        m.detail(() => { m.box(9, y + s * 1.4 - 0.3, z - 0.7, 120.8, y + s * 1.4 + 0.3, z, MAT.steel); for (const x of [36, 50, 64, 78, 92, 106]) m.extrude('x', [[y - s * 0.4, z - 9], [y + s * 0.6, z - 9], [y + s * 2.2, z - 2.9], [y - s * 0.4, z - 2.9]], x - 0.5, x + 0.5, dark); });
    }
    m.part('crane', { parent: m.parts[home].name, pivot: [cx, 60, z] });
    for (const x of [cx - 2.8, cx + 2.8]) H.girder(m, [x, 37.6, z + 2.8], [x, 82.4, z + 2.8], { w: 1.7, h: 2.8, mat: YELLOW });
    m.detail(() => {
        for (const y of [38.4, 81.6]) { m.box(cx - 5, y - 0.8, z + 0.5, cx + 5, y + 0.8, z + 2, YELLOW); for (const x of [cx - 3.8, cx + 3.8]) m.push().move(x, y - 0.95, z + 0.95).rotX(-TAU / 4).cyl(0, 0, 0, 1.9, 0.95, 0.95, dark, { n: 10 }).pop(); }
        m.box(cx - 2.2, 74.6, z - 6.4, cx + 2.2, 80, z + 1.6, YELLOW); H.on(m, 'E', cx + 2.2, 0, 0, () => m.box(75.2, 0, z - 4, 79.4, 0.1, z + 0.4, MAT.steelDark, { front: H.LIT }));
    });
    m.anim('crane', { kind: 'slide', part: 'crane', way: [18, 0, 0], seconds: 44 });
    m.part('trolley', { parent: 'crane', pivot: [cx, 60, z] });
    m.box(cx - 3.8, 57.2, z + 4.1, cx + 3.8, 62.8, z + 4.8, dark);
    m.detail(() => {
        m.push().move(cx - 2.6, 60, z + 4.9).rotY(TAU / 4).cyl(0, 0, 0, 5.2, 0.9, 0.9, MAT.steel, { n: 10 }).pop();
        for (const y of [59.4, 60.6]) m.rod([cx, y, z + 4.2], [cx, y, z - 0.2], 0.14, MAT.steelDark, { n: 3 });
        m.box(cx - 0.8, 59, z - 2, cx + 0.8, 61, z, YELLOW, { bevel: 0.2 }); for (const [a, b, c] of [[-7, 0, 5.9], [5, 5.4, 5.5], [5, -5.4, 5.5]]) m.rod([cx, 60, z - 1.8], [cx + a, 60 + b, z - 10.4 + c], 0.14, MAT.black, { n: 3 });
    });
    spareTurret(m, cx, 60, z - 10.6, { gun: 38, star: false });
    m.now = home;
    m.anim('trolley', { kind: 'slide', part: 'trolley', way: [0, 11, 0], seconds: 27 });
}

// ---------------------------------------------------------------- the back
// The board of small stones on the rear wall: a tractor in the morning sun, seen as people see it who are not told what is made here.
const MOSAIC = M.make((o, s, t, w, h) => {
    const i = Math.floor(s / 0.42), j = Math.floor(t / 0.42), u = (i + 0.5) * 0.42 - w / 2, v = (j + 0.5) * 0.42, k = hash(i, j, 77);
    if (M.mod(s, 0.42) < 0.06 || M.mod(t, 0.42) < 0.06) { M.set(o, 'stone:4'); return; }
    const sun = Math.hypot(u + 2, v - 13), ray = Math.floor((Math.atan2(v - 13, u + 2) / TAU) * 28), wheel = (x, r) => { const q = Math.hypot(u - x, v - r - 6.4) / r; return q > 1 ? 0 : q > 0.78 ? 1 : q > 0.66 ? 2 : q < 0.2 ? 1 : M.mod(Math.atan2(v - r - 6.4, u - x) * (8 / TAU), 1) < 0.24 ? 2 : 3; };
    let c = sun < 6.4 ? 'gold:5.6' : ray & 1 ? 'red:4.2' : 'gold:4.8';
    if (v < 6.6 + Math.sin(u * 0.5) * 0.5) c = M.mod(u + v * 0.5, 2.2) < 1.1 ? 'field:4.4' : 'field:3.6';
    const body = (u > -7 && u < 8 && v > 11.4 && v < 16) || (u > -6.4 && u < -0.6 && v > 11 && v < 22.4) || (u > 3.8 && u < 4.8 && v > 15 && v < 20.6), glass = u > -5.4 && u < -1.6 && v > 16.8 && v < 21.4;
    if (body) c = glass ? 'glass:5' : 'teal:3.8';
    const a = wheel(-5.4, 4.6), b = wheel(6.2, 2.9), q = a || b; if (q) c = ['', 'ink:4.4', 'white:5.6', 'red:3.6'][q];
    const wheat = Math.abs(Math.abs(u) - w / 2 + 2.2) + 0.3 * Math.abs(M.mod(v, 2.6) - 1.3); if (wheat < 0.9 && v > 6 && v < h - 3) c = 'gold:5.2';
    if (star5(u, v - h + 5, 3.4)) c = 'white:6';
    M.set(o, c, 0.86 + k * 0.28);
}, { kind: 'masonry', surface: 'none', gloss: 0.4, edge: 0 });
function head(m) {
    m.box(8.2, 36.9, 48.3, 33.9, 83.1, 49.5, COARSE);
    H.wall(m, 'W', 6, 37, 83, -1, EAVES, { mat: WALL, lining: LIME });
    m.box(5.5, 37.2, -1, 6.3, 82.8, FLOOR + 0.1, COARSE);
    H.on(m, 'W', 6, 0, 0, () => { H.frame(m, 43, 7.4, 77, 43.6, 1.6, -0.1, 0.9, LIGHT); m.texels(6, () => m.box(44.4, -0.1, 8.8, 75.6, 0.4, 42.2, COARSE, { front: MOSAIC })); });
    const wide = { w: 15, sill: 6.4, bars: [5, 2], ledge: null }; H.storeys(m, HEAD, EAVES, [TOP - EAVES], LIGHT, { S: '.', N: [[['w', 20, wide]]], W: [[21.4, 40.2, 59, 77.8, 96.6].map((y) => ['w', y, wide])], E: [[['w', 25, { ...wide, w: 13 }], ['w', 95.6, { ...wide, w: 13 }]]] }, { inside: drawingOffice, ports: 0, lit: 0.5, foot: null, column: COARSE, lining: LIME, window: { head: 'none', mat: MAT.steelDark, look: 'open', h: 11 } });
    m.detail(() => H.ring(m, HEAD, EAVES - 0.9, 1.5, 0.62, 0.2, WALL, { drop: 0.2, inside: false }));
    H.ring(m, HEAD, TOP - 3.4, 3, 0.4, 0.1, TEAM, { inside: false });
    H.flatRoof(m, HEAD, TOP, { parapet: 5, mat: LIGHT, coping: MAT.light, lightning: !m.damaged, hatch: [27, 80], drains: [['W', 30.8], ['W', 87.2]] });
    tower(m);
}
// Tables at the windows, cupboards with plans at the other wall, in the middle a long table for the talks.
function drawingOffice(m, { rect: [x0, , x1], z, top }) {
    if (m.damaged) return;
    for (const y of [21.4, 40.2, 59, 77.8, 96.6]) { drafting(m, x0 + 6, y, z, { turn: 1 }); H.pendant(m, x0 + 9, y, top, { drop: 6, colour: 'white' }); }
    m.push().move(0, 0, z); for (const y of [40, 56, 72]) H.put(m, 'shelf', x1 - 0.2, y, 1, { w: 13 });
    H.put(m, 'table', x1 - 8, 56, 1, { w: 18, l: 6 }); m.pop();
}
// Round stair tower with a strip of glass over its full height, behind it the flights; flag on the top.
function tower(m) {
    const [x, y, r] = TOWER, z1 = 84, [g0, g1] = [0.9, 2.24], at = (a, q) => [x + q * Math.cos(a), y + q * Math.sin(a)], part = (a, b, z0, z, q, mat, full, opt) => m.round(r, (n) => m.lathe(x, y, Array.isArray(z0) ? z0 : [[q, z0], [q, z]], mat, { from: a, to: b, n: Math.max(1, Math.round(((b - a) / TAU) * n)), open: true, bottom: null, ...opt }));
    const STAIR = H.once('stair', () => M.make((o, s, t, w, h, X, Y, Z) => { const v = M.mod(Z - 2.4, 24) / 24, u = s / w, up = v < 0.5 ? v * 2 : 2 - v * 2, d = Math.abs(u - (0.1 + up * 0.8)); if (d < 0.05) M.set(o, 'gun:3'); else if (v < 0.06) M.set(o, 'stone:4'); else if (M.H(Math.floor((Z - 2.4) / 24), 1, 4) > 0.3) H.LIT.shade(o, s, t, w, h, X, Y, Z, 1); else M.set(o, 'cream:4'); }, { kind: 'masonry', surface: 'none', edge: 0, place: true }));
    part(0.16, g0, -1, TOP, r, WALL); part(g1, Math.PI - 0.16, -1, TOP, r, WALL); part(0, TAU, TOP, z1, r, WALL); part(g0, g1, -1, 5, r, WALL);
    m.level(() => part(g0, g1, 5, TOP, r - 0.7, STAIR), () => { part(g0, g1, 5, TOP, r - 0.7, H.clear(0, 0.3)); part(g0, g1, 5, TOP, r - 3, STAIR); for (let z = 14.4; z < TOP - 4; z += 12) part(g0, g1, [[r - 3.1, z], [r - 0.9, z], [r - 0.9, z + 0.6], [r - 3.1, z + 0.6]], 0, 0, COARSE); });
    m.detail(() => {
        for (const a of [g0, g1]) { const s = a === g0 ? 1 : -1, [c, d] = at(a, r - 0.4); m.push().move(c, d, 5).rotZ(a).box(-0.5, s > 0 ? -0.1 : -0.7, 0, 0.5, s > 0 ? 0.7 : 0.1, TOP - 5, COARSE).pop(); }
        for (let i = 1; i < 6; i++) { const [c, d] = at(g0 + ((g1 - g0) * i) / 6, r - 0.5); m.box(c - 0.2, d - 0.2, 5, c + 0.2, d + 0.2, TOP, MAT.steelDark); }
        for (let z = 11; z < TOP - 1; z += 6.1) part(g0, g1, [[r - 0.8, z - 0.2], [r - 0.3, z - 0.2], [r - 0.3, z + 0.2], [r - 0.8, z + 0.2]], 0, 0, MAT.steelDark);
        part(g0, g1, [[r - 0.8, 5], [r + 0.5, 4.8], [r + 0.5, 4], [r, 4]].reverse(), 0, 0, LIGHT);
    });
    part(0, TAU, [[r, z1 - 2.6], [r + 0.45, z1 - 2.5], [r + 0.45, z1], [r, z1]], 0, 0, TEAM);
    part(0, TAU, [[r - 0.1, z1 - 0.1], [r + 1, z1 + 0.2], [r + 1, z1 + 1.8], [r - 0.6, z1 + 2.2]], 0, 0, LIGHT, true, { top: MAT.felt, open: false });
    H.flagpole(m, x, y, z1 + 2.3, { h: 30, w: 15, d: 9.4 });
}
function stacks(m) {
    squareStack(m, 19, 24.5, TOP, 124, { w0: 10.4, w1: 7.6, mat: BRICK, trim: LIGHT, band: [[106, 110, LIGHT], [113, 117, LIGHT]] });
    climb(m, 'E', 19 + 4.9, 24.5, TOP, 118, { off: 1.6 });
    // Three pipes of the cells in which the engines run in.
    for (const [i, h] of [22, 17, 12].entries()) { const y = 48 + i * 6.4; m.core(() => m.cyl(15, y, TOP - 0.2, TOP + h, 1.6, 1.6, H.plate('steel:4'), { n: 5 })); m.detail(() => m.level(() => m.lathe(15, y, [[1.7, TOP - 0.2], [1.5, TOP + 1], [1.5, TOP + h - 1.6], [1.8, TOP + h - 1.4], [1.8, TOP + h]], H.plate('steel:4'), { n: 8, top: MAT.void, bottom: null }), () => H.vent(m, 15, y, TOP, { kind: 'stack', r: 1.5, h, mat: H.plate('steel:4'), point: null }))); m.point(i ? 'vent' : 'chimney', 15, y, TOP + h + 0.4); }
    m.detail(() => { m.box(12.6, 45, TOP + 6, 17.4, 63.6, TOP + 6.8, dark); for (const y of [45.4, 63.2]) for (const x of [12.9, 17.1]) m.box(x - 0.3, y - 0.3, TOP - 0.1, x + 0.3, y + 0.3, TOP + 6.1, dark); });
    H.vent(m, 24, 70, TOP, { kind: 'louvre', r: 3, h: 6 });
}

// ---------------------------------------------------------------- the roof that rolls apart
// k = 0 over the middle of the lane, 1 at the outer edge: distance from the middle, height of the skin.
const arch = (k) => [23.4 * k, 56.4 + 6.4 * Math.cos((k * TAU) / 4)];
function halves(m) {
    const home = m.now, x0 = RIBS[0], x1 = RIBS[3];
    for (const x of RIBS) H.girder(m, [x, 14.2, 51.9], [x, 103.8, 51.9], { w: 2.2, h: 4.2, mat: dark });
    m.detail(() => { for (const x of RIBS) { m.box(x - 0.3, 14.2, RAIL - 0.02, x + 0.3, 103.8, RAIL + 0.3, MAT.steel); for (const y of [14.4, 103.6]) m.box(x - 1, y - 0.5, RAIL - 0.1, x + 1, y + 0.5, RAIL + 2, WARN); } });
    for (const [name, s, anim] of [['roofL', -1, 'NAWEAP_4'], ['roofR', 1, 'NAWEAP_4B']]) {
        m.now = home; m.part(name, { parent: m.parts[home].name, pivot: [78, 60 + s * 12, RAIL] });
        const P = (k, x, low = 0) => { const [d, z] = arch(k); return [x, 60 + s * d, z - low]; }, box = (a, b, d0, d1, z0, z1, mat, opt) => m.box(a, Math.min(60 + s * d0, 60 + s * d1), z0, b, Math.max(60 + s * d0, 60 + s * d1), z1, mat, opt);
        const skin = (n) => { for (let i = 0; i < n; i++) { const [k0, k1] = [i / n, (i + 1) / n], [[a, z0], [b, z]] = [arch(k0), arch(k1)], v = [0, s * (z0 - z), b - a], glass = k0 > 0.1 && k1 < 0.7, both = (mat) => { m.poly([P(k0, x0), P(k0, x1), P(k1, x1), P(k1, x0)], v, mat); m.poly([P(k0, x0, 0.5), P(k0, x1, 0.5), P(k1, x1, 0.5), P(k1, x0, 0.5)], v.map((c) => -c), mat); }; if (!glass) both(SHEET); else if (n < 6) both(SKY); else m.level(() => both(SKY), () => m.poly([P(k0, x0), P(k0, x1), P(k1, x1), P(k1, x0)], v, SKYCLEAR)); } };
        const rib = (x, n) => { const K = Array.from({ length: n + 1 }, (_, i) => i / n), up = K.map((k) => P(k, 0, -0.4).slice(1)), low = K.map((k) => P(k, 0, 2.4).slice(1)); m.extrude('x', [...up, ...low.reverse()], x - 0.6, x + 0.6, TEAM); };
        m.core(() => { skin(3); rib(x0, 3); rib(x1, 3); });
        m.detail(() => {
            skin(6); for (const x of RIBS) rib(x, 6);
            for (const x of RIBS) for (const d of [4, 21.2]) { const y = 60 + s * d, z = arch(d / 23.4)[1] - 2; m.box(x - 0.35, y - 0.9, RAIL + 1.2, x + 0.35, y + 0.9, z, dark); m.push().move(x - 0.8, y, RAIL + 1.3).rotY(TAU / 4); m.level(() => m.cyl(0, 0, 0, 1.6, 1.05, 1.05, MAT.steel, { n: 6 }), () => m.cyl(0, 0, 0, 1.6, 1.05, 1.05, MAT.steel, { n: 11 })); m.pop(); }
            for (let i = 0; i < 3; i++) box(RIBS[i] + 1.8, RIBS[i + 1] - 1.8, 23, 23.3, 51, 55.4, SHEET);
            for (const x of [RIBS[1], RIBS[2]]) box(x + 0.7, x + 3.6, 20.4, 22.8, 54.6, 57, YELLOW);
            m.fine(() => { for (let x = x0 + 4.6; x < x1 - 1; x += 4.6) if (RIBS.every((q) => Math.abs(q - x) > 0.8)) for (let i = 1; i < 4; i++) m.beam(P(i / 6, x, -0.12), P((i + 1) / 6, x, -0.12), 0.24, 0.3, MAT.steelDark); for (let i = 1; i <= 4; i++) m.beam(P(i / 6, x0, -0.1), P(i / 6, x1, -0.1), 0.36, 0.36, MAT.steelDark); });
        });
        box(x0 - 0.5, x1 + 0.5, 0.1, 1.5, 60.4, 63.5, TEAM); box(x0 - 0.5, x1 + 0.5, 22.7, 23.7, 54.9, 57.4, dark);
        m.anim(anim, { kind: 'slide', part: name, way: [0, s * 22, 0], seconds: 6 });
    }
    m.now = home;
}

// ---------------------------------------------------------------- the gate
function gate(m) {
    const [x0, y0, x1, y1] = GATE, home = m.now, face = { mat: WALL, lining: COARSE, reveal: COARSE };
    H.wall(m, 'E', x1, y0, y1, 0.4, GATETOP, { ...face, holes: [HOLE] }); H.wall(m, 'W', x0, y0, y1, 0.4, GATETOP, { ...face, holes: [HOLE] });
    H.wall(m, 'S', y1, x0, x1, 0.4, GATETOP, face); H.wall(m, 'N', y0, x0, x1, 0.4, GATETOP, face);
    m.box(x0 + 0.2, y0 + 0.2, GATETOP - 1.4, x1 - 0.2, y1 - 0.2, GATETOP - 0.1, COARSE);
    for (const [a, b] of [[37.6, 39.3], [80.7, 82.4]]) m.box(128.4, a, 0.4, 134.8, b, 51.4, dark);
    H.flatRoof(m, GATE, GATETOP, { parapet: 4, mat: TEAM, coping: LIGHT, lightning: !m.damaged, hatch: [129, 82], drains: [['S', 126]] });
    H.ring(m, GATE, GATETOP - 2.6, 2.4, 1, 0.3, LIGHT, { drop: 0.4, inside: false });
    H.on(m, 'E', x1, 0, 0, () => {
        for (const x of [29.4, 37.4, 82.6, 90.6]) H.pilaster(m, x, 0.5, GATETOP - 2.6, { mat: WALL, wide: 2, out: 0.9, foot: 3 });
        H.frame(m, HOLE.a - 1.1, 0.5, HOLE.a + HOLE.w + 1.1, HOLE.z + HOLE.h + 1.2, 1.3, -0.3, 0.7, LIGHT, 'lrt');
        m.detail(() => { for (const x of [38.6, 81.4]) m.box(x - 0.9, 0.6, 0.4, x + 0.9, 1.3, 11, WARN); });
        cogwheel(m, 60, 47.4, 9, { teeth: 14, y: 0.02, thick: 1.1, mat: dark, core: TEAM }); castStar(m, 60, 47.4, 6.2, { y: 1.2, high: 1.5 });
        H.sign(m, 71, 44, 81, 50.8, 'WORKS', { ground: 'cream:5.2', ink: 'team:3.6', y: 0.02 }); H.sign(m, 39, 44, 49, 50.8, 'NO 3', { ground: 'cream:5.2', ink: 'team:3.6', y: 0.02 });
        banner(m, 33.3, 53.4, { w: 5.8, h: 30 }); banner(m, 86.7, 53.4, { w: 5.8, h: 30 });
        for (const x of [47, 73]) H.wallLamp(m, x, 40.4, { reach: 4 });
    });
    H.on(m, 'E', x1 - 1, 0, 0, () => neon(m, 37, GATETOP + 5.6, 83, GATETOP + 15.4, 'TRACTORS', { feet: GATETOP + 4.4, roof: GATETOP }));
    H.post(m, 126, 33, GATETOP - 0.1, GATETOP + 17, 0.45, MAT.steelDark); horns(m, 126, 33, GATETOP + 14, [40, -70, 160]);
    for (const [y, turn] of [[31, 0.2], [89, -0.2]]) if (!H.isTorn(m, 137, y, 60)) H.floodlight(m, 136.6, y, GATETOP + 4.6, { turn: -1 + turn, size: 1.3 });
    // The leaves hang in three planes; the lowest one goes three times as far as the upper one, so that all end above the lintel.
    for (const [i, [name, anim, x, z, up]] of [['door', 'NAWEAP_2', 132.8, 0.7, 37.1], ['doorB', 'NAWEAP_2B', 131.1, 12.8, 25], ['doorC', 'NAWEAP_2C', 129.4, 24.9, 12.9]].entries()) {
        m.now = home; m.part(name, { parent: m.parts[home].name, pivot: [x, 60, z + 6] });
        m.texels(4, () => m.box(x, 39.2, z, x + 1.1, 80.8, z + 12.7, LEAF));
        m.detail(() => {
            m.fine(() => { for (let k = 0; k < 7; k++) m.box(x - 0.3, 39.6 + k * 6.7, z + 0.3, x + 0.1, 40.4 + k * 6.7, z + 12.4, dark); });
            H.on(m, 'E', x + 1.1, 0, 0, () => { for (const q of [z + 0.1, z + 12]) m.box(39.3, -0.1, q, 80.7, 0.2, q + 0.6, TEAM); if (i === 2) for (let k = 0; k < 6; k++) { const a = 42 + k * 6.3; m.fine(() => H.frame(m, a, z + 4.6, a + 4.6, z + 9.6, 0.5, -0.05, 0.24, dark)); m.poly([[a + 0.4, 0.09, z + 5], [a + 4.2, 0.09, z + 5], [a + 4.2, 0.09, z + 9.2], [a + 0.4, 0.09, z + 9.2]], [0, 1, 0], k % 3 ? H.LIT : H.PANE); } });
        });
        m.anim(anim, { kind: 'slide', part: name, way: [0, 0, up], seconds: 5 });
    }
    for (const [name, y, anim, offset] of [['beacon0', 36.4, 'NAWEAP_A', 0], ['beacon1', 83.6, 'NAWEAP_AB', 0.6]]) {
        m.now = home; m.box(x1 - 0.1, y - 1.2, 41.4, x1 + 2, y + 1.2, 42.2, MAT.steelDark);
        m.part(name, { parent: m.parts[home].name, casts: false }); m.round(0.9, (n) => m.lathe(x1 + 1, y, [[0.9, 42.1], [0.9, 43.8], [0.5, 44.5]], H.lamp('amber'), { n: Math.max(7, n), smooth: true, top: H.lamp('amber') }));
        m.anim(anim, { kind: 'blink', part: name, seconds: 1.2, on: 0.5, offset });
    }
    m.now = home; m.point('exit', 138, 60, 0.6);
}

// ---------------------------------------------------------------- the two plots beside the apron
function northPlot(m) {
    jibCrane(m, 160, 8, YARD, { h: 38, reach: 28, a: 0.34, swing: 0.3, at: 0.9, low: 16 });
    spareTurret(m, 187, 16.4, YARD + 3, { turn: 2, timbers: 3, gun: 38 });
    // Gun barrels on trestles, plates of armour on edge in their rack.
    const olive = H.cast('olive:3.8');
    for (const x of [150, 176]) m.detail(() => { for (const y of [24.4, 28]) m.beam([x, y, YARD], [x, y + (y < 26 ? 1.4 : -1.4), 7], 0.5, 0.6, MAT.oak); m.box(x - 0.4, 24, 6.4, x + 0.4, 28.4, 7.1, MAT.oak); });
    for (const [i, y] of [25, 27.3].entries()) m.core(() => m.rod([144 + i * 3, y, 8.1], [184 + i * 3, y, 8.1], 1.1, olive, { n: 4 })), m.detail(() => m.push().move(144 + i * 3, y, 8.1).rotY(TAU / 4).lathe(0, 0, [[1.5, 0], [1.35, 6], [1.05, 7], [0.98, 24], [1.4, 24.4], [1.4, 31], [0.9, 31.6], [0.84, 40]], olive, { n: 9, top: MAT.void, bottom: MAT.void }).pop());
    m.box(141, 4, 0, 153, 5, 9, dark); m.detail(() => { for (const [i, w] of [10, 11.4, 9].entries()) { m.push().move(147, 6.4 + i * 1.7, YARD).rotX(0.12).box(-w / 2, -0.5, 0, w / 2, 0.5, 8.4 - i * 0.8, steel).pop(); } for (const x of [142, 152]) m.box(x - 0.4, 4.9, YARD, x + 0.4, 13, YARD + 1, dark); });
    // Tank with the oil for hardening and its pipe into the forge, along the north wall.
    m.core(() => m.box(56, 3, 2, 76, 9.4, 8, H.plate('steel:4.2'))); m.detail(() => { H.tank(m, 66, 6.2, YARD, { r: 3.6, l: 20, mat: H.plate('steel:4.2'), ladder: false }); H.pipe(m, [[75, 6.2, 4.6], [82, 6.2, 4.6], [82, 6.2, 18], [82, 12.4, 18]], 0.6, { mat: MAT.copper, saddles: 0, flanges: 0 }); });
    m.detail(() => { for (let i = 0; i < 4; i++) { const c = i & 1 ? 'teal:4' : 'white:5', x = 92 + i * 2.1; m.level(() => m.cyl(x, 9.4, YARD - 0.1, YARD + 10.6, 0.95, 0.8, H.plate(c), { n: 6 }), () => H.gasBottle(m, x, 9.4, YARD, { c })); } H.on(m, 'N', 12, 0, 0, () => m.box(90, 0.1, 8, 100, 0.4, 8.6, MAT.steelDark)); });
}
function southPlot(m) {
    honourBoard(m, 166, 106, YARD, { n: 5 });
    wheelBed(m, 147, 114.6, YARD, { n: 6 });
    fuelPump(m, 187, 97, YARD, { turn: 2 });
    m.detail(() => { for (const [x, y, c] of [[193, 96, 'olive:4'], [195.4, 101, 'red:3.8'], [191.4, 102.4, 'olive:4']]) H.drum(m, x, y, YARD, { c }); });
    H.bench(m, 152, 101, YARD, { turn: 0 });
    // Shelter for the bicycles of the shift.
    for (const x of [58, 77, 96]) m.box(x - 0.4, 116.4, 0.4, x + 0.4, 117.2, 16.4, steel);
    m.extrude('x', [[108.6, 19], [118, 16.4], [118, 16.9], [108.6, 19.5]], 56, 98, H.sheet('steel:4.6', 1, 2.4)); m.detail(() => { for (const x of [58, 77, 96]) m.beam([x, 109, 18.6], [x, 117.6, 16.2], 0.5, 0.8, steel); m.box(57, 116.6, 8, 97, 117, 8.6, steel); for (const x of [58, 96]) m.box(x - 0.4, 109, 0.4, x + 0.4, 109.8, 18.8, steel); });
    m.fine(() => { for (const [i, x] of [62, 66, 70, 82, 91].entries()) H.bicycle(m, x, 112.4, YARD, { turn: 1, lean: 0.08, c: ['teal:3.6', 'gun:3.4', 'red:3.8', 'olive:3.8', 'gun:3'][i] }); });
}
