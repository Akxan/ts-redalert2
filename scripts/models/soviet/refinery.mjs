// NAREFN, ore works of the Soviets. The miner backs up to a bunker and tips, a jaw crusher breaks the lumps, a belt lifts them into two silos, a car on rails
// brings them to the pit, two skips climb in turn to the mouth of a blast furnace, and in the casting house the metal runs into its moulds. What is left of
// the gas burns off at the top, the ingots wait beside the dock.
import { COARSE, GILT, H, M, MAT, ORE, TAU, TEAM, WARN, castStar, chess, circle, climb, conveyor, fireBoard, flame, gallery, hash, heap, lattice, lettered, lunette, mushroom, stack, track, vessel } from './own.mjs';

// Plot 160 x 120. The dock x 111..160, y 34..86 stays free: the miner, 59 x 30 units, stands at (140, 60), its bin ends at x 111 and tips out 12 units high.
const CAST = [33, 37, 77, 74], F = [92, 27], STOVES = [17, 37], DUST = [57, 18], SILOS = [52, 82], SILO = 17.5, HEAD = [6.5, 41, 28.5, 93], BUNKER = [98.6, 44.6, 109.4, 75.4], CRUSH = [104.5, 99], CABIN = [118, 6.2, 140, 25], TANK = [150.4, 16];
const YARD = 0.8, FLOOR = 2.4, EAVES = 34.4, WHEEL = [92, 44, 76], PIT = [92, 86, 3], MOUTH = [92, 45, 69];
const steel = H.plate('gun:4.2'), dark = H.plate('gun:3.2'), shell = H.plate('gun:3.6'), OCHRE = H.plaster('gold:5'), WHITE = H.concrete('cream:5.2'), SKIN = H.sheet('cream:4.6', 0, 2.4), REDSHEET = H.sheet('team:4.2', 1, 2.4), HOT = H.lamp('hot'), FIRE = H.lamp('fire'), INGOT = H.plate('gold:5.4', { gloss: 0.8 });
// Stack of ingots as it looks from afar: bars side by side, layer over layer.
const BARS = M.make((o, s, t, w, h, X, Y, Z, seed) => { INGOT.shade(o, s, t, w, h, X, Y, Z, seed); if (M.mod(s, 1.64) < 0.3 || M.mod(t, 1.05) < 0.16) M.mul(o, 0.66); }, { kind: 'metal', surface: 'plate', gloss: 0.8, edge: 0.6 });
// What one sees of a furnace through a dirty pane: bright below, dark under the roof.
const GLOW = M.make((o, s, t, w, h, ...at) => { const q = t / h + 0.12 * Math.sin(s * 0.9); if (q < 0.3) HOT.shade(o, s, t, w, h, ...at); else if (q < 0.62) FIRE.shade(o, s, t, w, h, ...at); else M.set(o, 'copper:2'); }, { edge: 0 });

// Column that is a plain post in the core.
const column = (m, x, y, z0, z1, opt) => { const s = opt.size / 2; m.core(() => m.box(x - s, y - s, z0, x + s, y + s, z1, opt.mat, { skip: '-z' })); return m.detail(() => m.level(() => { m.box(x - s, y - s, z0, x + s, y + s, z1, opt.mat, { skip: '-z' }); m.box(x - s * 1.8, y - s * 1.8, z0, x + s * 1.8, y + s * 1.8, z0 + (opt.foot ?? 1), MAT.foot, { skip: '-z' }); }, () => H.column(m, x, y, z0, z1, opt))); };

export const refinery = H.structure(4, 3, (m) => {
    H.breach(m, 75, 73, 33, 12); H.breach(m, 28, 91, 55, 9);
    m.group('base', 0);
    ground(m);
    m.group('stoves', 0.05);
    stoves(m);
    m.group('furnace', 0.14);
    furnace(m);
    m.group('cast', 0.24);
    castingHouse(m);
    m.group('silos', 0.36);
    silos(m);
    m.group('dock', 0.5);
    dock(m);
    crusher(m);
    m.group('hoist', 0.6);
    hoist(m);
    m.group('cabin', 0.7);
    cabin(m);
    m.group('yard', 0.8);
    stores(m);
}, { budget: 'works', garrison: false });

// Three paved strips around the dock, whose slab lies at the height of the ground, between two striped kerbs with the lamps that show the way in.
function ground(m) {
    for (const rect of [[1, 1, 110.6, 119], [110.9, 1, 159, 31], [110.9, 89, 159, 119]]) H.yard(m, rect, YARD);
    m.box(110.9, 31.2, -1, 158.8, 88.8, 0.4, H.concrete('stone:4.6'));
    for (const y of [31.5, 86.1]) m.box(114, y, 0, 158, y + 2.4, 2.2, WARN);
    m.detail(() => { for (const y of [44.6, 74.4]) m.box(115, y, 0.3, 158, y + 1, 0.5, H.plate('white:5.4')); m.extrude('z', [[116, 60], [124, 53.4], [124, 57.6], [136, 57.6], [136, 62.4], [124, 62.4], [124, 66.6]], 0.3, 0.5, TEAM); });
    const home = m.now;
    for (const [name, y, offset] of [['NAREFNL1', 32.7, 0], ['NAREFNL2', 87.3, 0.7]]) {
        const spots = [[129, y], [146, y]], part = name.toLowerCase();
        m.detail(() => { for (const [x] of spots) m.box(x - 1.1, y - 1.1, 2, x + 1.1, y + 1.1, 3.2, MAT.steelDark); });
        m.part(part, { parent: m.parts[home].name, casts: false });
        for (const [x] of spots) m.level(() => m.box(x - 0.8, y - 0.8, 2.1, x + 0.8, y + 0.8, 4.8, H.lamp('amber')), () => m.box(x - 0.8, y - 0.8, 3.1, x + 0.8, y + 0.8, 4.8, H.lamp('amber'), { bevel: 0.2 }));
        m.now = home;
        m.anim(name, { kind: 'blink', part, seconds: 1.4, on: 0.5, offset });
    }
    track(m, [9, 82, YARD], [84.6, 82, YARD]);
}

// Hot blast stoves with their stack, the dust catcher, the pipes that tie all of it together.
function stoves(m) {
    for (const x of STOVES) {
        vessel(m, x, 19, [[9.8, 0], [9.8, 3.4], [9, 3.8], [9, 46]], shell, { core: [[9.2, 0], [9, 46]], hoops: [15, 26, 37], hoop: dark });
        vessel(m, x, 19, [[9, 46], [8.1, 51], [5.4, 54.8], [1.8, 56.4], [1.8, 59], [2.4, 59], [2.4, 60]], TEAM, { core: [[9, 46], [8, 51.4], [2, 56.4], [2, 60]], hoops: [46.2], hoop: dark, top: dark });
        m.detail(() => H.on(m, 'S', 28, x, 0, () => { m.push().move(0, -0.4, 9).rotX(-TAU / 4).cyl(0, 0, 0, 1.1, 2.6, 2.6, dark, { n: 10 }).cyl(0, 0, 1, 1.5, 0.8, 0.8, MAT.zinc, { n: 6 }).pop(); }));
        m.detail(() => { H.pipe(m, [[x, 27, 20], [x, 30.4, 20]], 1.8, { mat: MAT.copper, saddles: 0, flanges: 0 }); H.pipe(m, [[x, 11, 8], [x, 3, 8]], 1.3, { mat: steel, saddles: 0, flanges: 0 }); });
    }
    for (const x of [9.4, 27, 44.6]) column(m, x, 31.6, YARD, 43, { size: 1.6, mat: MAT.steel, foot: 1.2 }); H.platform(m, [8, 27.4, 46, 33], 44.4, { legs: null, rails: ['S', 'E', 'W'], gaps: [{ side: 'W', a: 28.6, w: 3.6 }] });
    climb(m, 'W', 8, 30.4, YARD, 44.4);
    stack(m, 27, 8.6, YARD, 104, { r0: 3.7, r1: 2.7, mat: H.plate('steel:3.8'), head: dark, hoops: 7, climb: 180, band: [[84, 94, TEAM]] });
    // Hot blast to the furnace, cold blast from the blower along the back, clean gas over the walkway.
    H.pipe(m, [[17, 30.4, 20], [70, 30.4, 20], [79, 28.4, 21]], 2.2, { mat: MAT.copper, saddles: 0, flanges: 18 });
    H.pipe(m, [[17, 3, 8], [119, 3, 8], [119, 9, 8]], 1.5, { mat: steel, saddles: 34, ground: YARD, flanges: 34 });
    H.pipe(m, [[17, 30.6, 47], [17, 30.6, 50.4], [48, 30.6, 50.4], [48, 18, 50.4], [54, 18, 50.4]], 1.7, { mat: steel, saddles: 0, flanges: 20 });
    m.detail(() => { H.pipe(m, [[37, 30.6, 50.4], [37, 30.6, 46], [37, 27, 46]], 1.3, { mat: steel, saddles: 0, flanges: 0 }); for (const x of [27, 44]) m.box(x - 0.4, 30.2, 44, x + 0.4, 31, 48.9, dark); });
    const [x, y] = DUST;
    vessel(m, x, y, [[1.3, 8], [1.3, 13], [7.4, 23], [7.4, 44], [3, 51.6], [3, 54]], shell, { core: [[1.3, 12], [7.4, 23], [7.4, 44], [3, 53]], hoops: [23.4, 33, 43.4], hoop: dark, bottom: dark });
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) column(m, x + i * 6.4, y + j * 6.4, YARD, 29, { size: 1.8, mat: dark, foot: 1.2 });
    m.detail(() => { for (const s of [-1, 1]) { for (const [p, q] of [[1, -1], [-1, 1]]) H.bar(m, [x + s * 6.4, y + p * 6.4, 2], [x + s * 6.4, y + q * 6.4, 20], 0.25, dark); m.beam([x + s * 6.4, y - 6.4, 28.2], [x + s * 6.4, y + 6.4, 28.2], 1.2, 1.5, dark); m.beam([x - 6.4, y + s * 6.4, 28.2], [x + 6.4, y + s * 6.4, 28.2], 1.2, 1.3, dark); } });
}

// The blast furnace: hearth with the ring of nozzles, belly, shaft, bell, four pipes for the gas, two galleries.
function furnace(m) {
    const [x, y] = F, at = (r, a, z) => [x + r * Math.cos(a), y + r * Math.sin(a), z];
    m.prism(circle(15.4, 8, 0.5).map(([a, b]) => [x + a, y + b]), 0, 4, COARSE);
    m.texels(3, () => {
        vessel(m, x, y, [[9.4, 4], [9.4, 16], [10.8, 23], [10.8, 27]], H.cast('gun:3.4'), { core: [[9.4, 4], [9.4, 16], [10.8, 27]], hoops: [8, 12, 16], hoop: MAT.copper });
        vessel(m, x, y, [[10.8, 27], [7.4, 57], [7.4, 61], [5.4, 63], [5.4, 65], [9, 70.6], [9, 72], [8.4, 72], [6.4, 67.4]], shell, { core: [[10.8, 27], [7.4, 59], [5.4, 64], [9, 71.6], [6.4, 67.4]], hoops: [33, 39, 45, 51], hoop: dark, top: ORE });
    });
    // Columns, the ring that brings the hot air, its nozzles.
    for (let i = 0; i < 6; i++) { const [a, b] = at(14.3, (TAU * (i + 0.5)) / 6, 0); m.box(a - 0.9, b - 0.9, 3.8, a + 0.9, b + 0.9, 26.4, dark); }
    m.detail(() => { m.level(() => m.torus(x, y, 21, 12.5, 1.5, MAT.copper, { n: 14, k: 4 }), () => m.torus(x, y, 21, 12.5, 1.5, MAT.copper, { n: 32, k: 8 })); for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8; m.round(0.8, (n) => m.pipe([at(12.6, a, 20), at(12.4, a, 15.6), at(9.2, a, 13)], 0.75, steel, { n: Math.min(8, n) })); m.fine(() => m.along(at(12.4, a, 15.8), at(9.2, a, 13), () => m.cyl(0, 0, 0.4, 0.9, 1.15, 1.15, dark, { n: 8 }))); } });
    gallery(m, x, y, 27.6, 10.9, 15.6, { gaps: [11], drop: 1.4, foot: 14.2, brackets: 6 });
    gallery(m, x, y, 57.4, 7.6, 13, { gaps: [2, 11], drop: 6, foot: 8 });
    climb(m, 'E', x + 15.4, y - 4, YARD, 27.6, { off: 1.4 });
    m.detail(() => m.along([x + 12.6, y - 3, 27.6], [x + 10.2, y - 3, 58.4], (l) => { for (const s of [-1.4, 1.4]) m.box(s - 0.15, -0.15, 0, s + 0.15, 0.15, l + 8, MAT.galvanised); m.fine(() => { for (let z = 1.2; z < l; z += H.SIZE.rung) m.box(-1.4, -0.1, z - 0.1, 1.4, 0.1, z + 0.1, MAT.galvanised); }); }));
    // Gas: two pipes rise, one of them with the flame on its top, the other one bends down to the dust catcher.
    const P = (list, r, more = {}) => H.pipe(m, list, r, { mat: shell, saddles: 0, flanges: 16, ...more });
    P([[96.6, 24, 60], [100.6, 21, 65], [100.6, 21, 87]], 1.8); P([[87.4, 24, 60], [83.4, 21, 65], [83.4, 21, 79]], 2.6, { flanges: 13 }); m.core(() => m.pipe([[83.4, 21, 79], [80.6, 20.7, 84], [66, 19, 71], [57, 18, 53]], 2.6, shell, { n: 6 })); m.detail(() => H.pipe(m, [[83.4, 21, 79], [83, 20.95, 82], [81.4, 20.8, 84.2], [79, 20.5, 84.8], [76.6, 20.2, 83.4], [65.4, 18.9, 70.4], [58.6, 18.1, 59.6], [57, 18, 55.4], [57, 18, 53]], 2.6, { mat: shell, saddles: 0, flanges: 15 })); 
    m.detail(() => { P([[100.6, 21, 78], [83.4, 21, 78]], 1.6, { flanges: 0 }); m.round(2.6, (n) => m.lathe(100.6, 21, [[1.7, 86.4], [2.7, 87.4], [2.7, 90], [2.2, 90], [2.2, 88]], dark, { n, top: MAT.void })); m.beam([97, 23.8, 62], [100.6, 21, 74], 0.5, 0.5, dark); m.beam([87, 23.8, 62], [83.4, 21, 74], 0.5, 0.5, dark); });
    m.core(() => m.cyl(100.6, 21, 86, 90, 2.7, 2.7, dark, { n: 5 }));
    flame(m, 'NAREFNL3', 100.6, 21, 87.9, { r: 2.1, h: 13 });
    // Tap hole and the channel in which the metal runs into the casting house.
    m.box(80.6, 29, 5, 84.6, 34, 11, dark); m.detail(() => m.box(80.3, 30.2, 5.4, 80.7, 32.8, 8.2, HOT));
    const way = [[80.6, 31.5, 5.2], [78.6, 45, 4.4], [70, 53, 3.7], [40, 55, 3.2]];
    way.slice(1).forEach((b, i) => m.along(way[i], b, (l) => { m.core(() => m.box(-2.2, -1.6, -0.4, 2.2, 0.8, l + 0.4, MAT.foot, { back: HOT })); m.detail(() => { for (const s of [-1, 1]) m.box(s * 1.7 - 0.5, -1.6, -0.4, s * 1.7 + 0.5, 0.9, l + 0.4, MAT.foot); m.box(-1.3, -0.6, 0, 1.3, 0.1, l, HOT); }); }));
}

// Two silos on columns, over them the house where the belt ends.
function silos(m) {
    const [x0, y0, x1, y1] = HEAD, z = 42.6;
    for (const [i, y] of SILOS.entries()) {
        for (let k = 0; k < 6; k++) { const a = (TAU * (k + 0.5)) / 6, [p, q] = [SILO + 9.3 * Math.cos(a), y + 9.3 * Math.sin(a)]; m.box(p - 1.1, q - 1.1, 0, p + 1.1, q + 1.1, 14.6, COARSE, { skip: '-z +z' }); }
        m.detail(() => m.round(9, (n) => m.lathe(SILO, y, [[2.2, 7], [2.2, 8.4], [10, 15]], steel, { n, bottom: MAT.void, open: true }))); m.core(() => m.lathe(SILO, y, [[2.2, 7], [10, 15]], steel, { n: 6, open: true, bottom: null }));
        const skin = lettered(WHITE, [SILO, y, 10.6], [TAU / 8, (TAU * 5) / 8].map((a) => ({ text: `${2 - i}`, a, z0: 21.4, z1: 33.4, w: 10, ink: 'team:3.8' })));
        vessel(m, SILO, y, [[11.2, 14.2], [11.2, 16.4], [10.6, 16.8], [10.6, z]], skin, { core: [[10.7, 14.2], [10.6, z]], hoops: [19.4, 40], hoop: dark, bottom: COARSE });
        vessel(m, SILO, y, [[10.74, 34.6], [10.74, 38.6]], TEAM);
        m.detail(() => m.box(SILO - 2.6, y - 2.6, 5.6, SILO + 2.6, y + 2.6, 7.2, dark));
    }
    m.box(x0 + 0.4, y0 + 0.4, z - 1.2, x1 - 0.4, y1 - 0.4, z + 0.1, COARSE);
    const a = H.storeys(m, HEAD, z, [14], SKIN, { E: [[['w', 48], ['w', 58], ['w', 68]]], S: 'w w', N: '.', W: 'w . w' }, { inside: () => {}, foot: null, ports: 0, lit: 0.5, window: { w: 6, h: 6.4, sill: 4.2, bars: [2, 2], head: 'none', ledge: null, mat: MAT.steelDark }, lining: SKIN });
    m.detail(() => H.ring(m, HEAD, a.top - 1.6, 1.6, 0.4, 0.2, steel, { inside: false })); m.fine(() => m.box(x0 + 0.2, 66, a.top - 0.4, x1 - 0.2, 67.2, a.top + 1, MAT.oak));
    const cover = H.sheet('gun:4.6', 0, 2.4), ridge = a.top + 5.9; m.core(() => { m.loft([y0 - 1.2, y1 + 1.2].map((y) => [[x1 + 1.8, y, a.top - 0.8], [SILO, y, ridge], [x0 - 1.8, y, a.top - 0.8]]), cover, { crease: 1, start: SKIN, end: SKIN }); });
    m.detail(() => H.gable(m, HEAD, a.top, { axis: 'y', pitch: 27, over: 1.8, end: 1.2, mat: cover, wall: SKIN, trim: TEAM, window: null, course: 99, pipes: { E: [], W: [42.6] }, ground: YARD }));
    m.box(SILO - 2.8, 52.2, a.top + 3, SILO + 2.8, 57.8, a.top + 7.6, steel); H.vent(m, SILO, 55, a.top + 7.6, { kind: 'turbine', r: 2, h: 5.4, point: 'vent' });
    // The hood through which the belt comes in, the ladder up to the hatch.
    m.box(x1 - 0.1, 82.4, z + 0.4, x1 + 0.3, 92, z + 11, MAT.void);
    m.extrude('y', [[x1 - 0.2, z + 10.4], [x1 + 7, z + 9.2], [x1 + 7, z + 9.8], [x1 - 0.2, z + 11.4]], 82, 92.4, steel); m.detail(() => { for (const y of [82, 91.8]) m.extrude('y', [[x1 - 0.2, z + 1], [x1 + 6.8, z + 9.3], [x1 - 0.2, z + 10.5]], y + 0.1, y + 0.5, SKIN); });
    H.platform(m, [10, y1, 25, y1 + 5], z, { legs: null, consoles: 'S', rails: ['S', 'E', 'W'], gaps: [{ side: 'S', a: 15.7, w: 3.6 }] }); climb(m, 'S', y1 + 5, SILO, YARD, z);
    conveyor(m, [94.4, 100.8, 4.6], [x1 + 0.6, 87.4, z + 4], { w: 5.4, load: ORE, legs: [0.28, 0.62], walk: 1, ground: YARD });
}

// Bunker behind the dock under a roof that hangs from two masts; ore on its grid, buffers for the miner.
function dock(m) {
    const [x0, y0, x1, y1] = BUNKER, side = [[x0, 5], [x1 - 2.2, 5], [x1 - 2.2, 10], [x0 + 3, 20], [x0, 20]];
    m.box(x0, y0, 0, x1, y1, 5, COARSE); m.box(x1 - 2.2, y0 + 0.1, 4.9, x1 - 0.1, y1 - 0.1, 10, COARSE);
    for (const y of [y0, y1 - 2]) m.extrude('y', side, y, y + 2, COARSE);
    m.box(x0 + 0.1, y0 + 1.9, 4.9, x0 + 2.2, y1 - 1.9, 20.4, MAT.darkwood); m.box(x0 + 2, y0 + 1.9, 4.9, x1 - 2, y1 - 1.9, 7.4, ORE);
    heap(m, 103.6, 60, 6.6, 4.2, 12.4, 4.6, { mat: ORE, lumps: 46, seed: 3, spill: 0.9, size: 1.3 });
    m.detail(() => {
        for (let y = y0 + 3.4; y < y1 - 2; y += 2.9) m.beam([x1 - 2.4, y, 10.2], [x0 + 1.6, y, 14.4], 0.4, 0.9, dark);
        m.box(x1 - 0.2, y0 + 0.4, 8.2, x1 + 0.3, y1 - 0.4, 9.9, WARN);
        for (const y of [51, 66]) { m.box(x1 - 0.1, y - 0.4, 2.6, x1 + 0.5, y + 3.4, 7.6, dark); m.box(x1 + 0.4, y, 3, x1 + 1.5, y + 3, 7.2, MAT.rubber, { bevel: 0.3 }); }
        m.box(x0 - 0.2, y0 + 1, 20.2, x0 + 2.5, y1 - 1, 21, dark);
    });
    // Masts, ties, the roof with the name of the place.
    for (const y of [y0 - 2, y1 + 2]) { column(m, x0 + 1.4, y, YARD, 52, { size: 2.2, mat: steel, foot: 1.6 }); m.detail(() => m.beam([x0 - 2.4, y, 39.4], [x0 + 21.4, y, 41.6], 1, 1.8, steel)); m.core(() => m.beam([x0 + 1.4, y, 51.4], [x0 + 19.4, y, 42.4], 0.7, 0.7, dark)); m.detail(() => { H.bar(m, [x0 + 1.4, y, 51.4], [x0 + 19.4, y, 42.4], 0.36, dark); H.bar(m, [x0 + 1.4, y, 51.4], [x0 - 2, y, 40.4], 0.36, dark); }); }
    m.poly([[x0 - 3, y0 - 4, 40.4], [x0 + 22, y0 - 4, 42.8], [x0 + 22, y1 + 4, 42.8], [x0 - 3, y1 + 4, 40.4]], [-0.1, 0, 1], H.sheet('team:4.2', 1, 2.4)); m.poly([[x0 - 3, y0 - 4, 40], [x0 + 22, y0 - 4, 42.4], [x0 + 22, y1 + 4, 42.4], [x0 - 3, y1 + 4, 40]], [0.1, 0, -1], SKIN);
    m.detail(() => { for (const x of [x0 + 4, x0 + 12, x0 + 20]) { const z = 39.6 + (x - x0 + 3) * 0.096; m.beam([x, y0 - 3.6, z], [x, y1 + 3.6, z], 0.6, 1, steel); } });
    m.box(x0 + 21.8, y0 - 4.2, 41, x0 + 22.6, y1 + 4.2, 43.4, steel); m.box(x0 - 3.4, y0 - 4.2, 38.8, x0 - 2.8, y1 + 4.2, 41, steel);
    H.on(m, 'E', x0 + 22.5, 0, 0, () => { m.box(48.6, -0.1, 38.6, 71.4, 0.5, 44.6, steel); H.sign(m, 49, 39, 71, 44.2, 'ORE DOCK', { ground: 'team:3.4', ink: 'white:6.2', y: 0.4 }); });
    m.detail(() => { for (const y of [51, 69]) H.pendant(m, x0 + 12, y, 40.6, { colour: 'warm', drop: 4 }); });
    // What falls out of the miner.
    const home = m.now, parts = ['NAREFNOROff'];
    m.part(parts[0], { parent: 'dock', casts: false }); m.ball(104.2, 59.4, 12.8, 0.6, ORE, { n: 5, rows: 3 });
    for (let i = 0; i < 4; i++) { m.now = home; parts.push(`pour${i}`); m.part(`pour${i}`, { parent: 'dock', casts: false }); const lump = (k, n) => { const q = ((k + i / 4) % 12) / 12, r = 0.5 + hash(k, i, 3) * 0.7; m.push().move(112.6 - q * 7.4, 60 + (hash(k, 2, 7) - 0.5) * 15, 13.4 - q * q * 3 + Math.sin(q * 3) * 0.6).rotZ(k + i).rotX(k * 1.7); if (n) m.lathe(0, 0, [[r * 0.6, -r * 0.6], [r, 0], [r * 0.5, r * 0.7]], ORE, { n }); else m.box(-r * 1.3, -r, -r * 0.8, r * 1.3, r, r * 0.8, ORE); m.pop(); }; m.core(() => { for (let k = 0; k < 12; k += 6) lump(k, 0); }); m.detail(() => m.level(() => { for (let k = 0; k < 12; k += 3) lump(k, 0); }, () => { for (let k = 0; k < 14; k++) lump(k, 5); })); }
    m.now = home;
    m.anim('NAREFNOR', { kind: 'frames', parts, seconds: 0.5 });
}

// Jaw crusher on its block: the feeder lifts the lumps into its mouth, two flywheels keep the jaw going.
function crusher(m) {
    const [x, y] = CRUSH, iron = H.cast('teal:3.6'), home = m.now;
    m.box(x - 7.4, y - 7.4, 0, x + 7.4, y + 14, 5, COARSE, { bevel: 0.4 });
    m.extrude('x', [[y - 5.4, 4.9], [y + 6, 4.9], [y + 7.2, 12], [y + 5.4, 19.6], [y - 4, 19.6], [y - 6.4, 13]], x - 3.9, x + 3.9, iron);
    m.detail(() => { for (const s of [-1, 1]) for (const q of [-3, 1, 4.6]) m.beam([x + s * 4, y + q * 1.1, 5], [x + s * 4, y + q, 19.4], 0.9, 0.7, iron); m.box(x - 4.6, y - 5, 18.8, x + 4.6, y + 6.4, 19.8, iron); });
    m.loft([[[x - 3.4, y - 3, 19.6], [x + 3.4, y - 3, 19.6], [x + 3.4, y + 4, 19.6], [x - 3.4, y + 4, 19.6]], [[x - 5.4, y - 5.4, 24.6], [x + 5.4, y - 5.4, 24.6], [x + 5.4, y + 6.4, 24.6], [x - 5.4, y + 6.4, 24.6]]], steel, { crease: 1, end: ORE });
    m.detail(() => H.ring(m, [x - 5.4, y - 5.4, x + 5.4, y + 6.4], 24, 0.9, 0.3, 0.3, dark, {}));
    const c = [x, y - 0.6, 14];
    m.part('crusher', { parent: m.parts[home].name, pivot: c });
    m.push().move(...c).rotY(TAU / 4);
    for (const s of [-1, 1]) {
        const rim = [[6, s * 5.8 - 0.9], [6, s * 5.8 + 0.9], [4.9, s * 5.8 + 0.9], [4.9, s * 5.8 - 0.9], [6, s * 5.8 - 0.9]], tyre = (n) => m.lathe(0, 0, rim, TEAM, { n, open: true, bottom: null });
        m.core(() => m.cyl(0, 0, s * 5.8 - 0.8, s * 5.8 + 0.8, 6, 6, TEAM, { n: 8 })); m.detail(() => m.level(() => tyre(11), () => tyre(24)));
        m.detail(() => { for (let i = 0; i < 3; i++) m.push().rotZ((TAU * i) / 6).box(-5.2, -0.6, s * 5.8 - 0.3 - i * 0.1, 5.2, 0.6, s * 5.8 + 0.3 + i * 0.1, dark).pop(); });
    }
    m.cyl(0, 0, -7.2, 7.2, 1.1, 1.1, MAT.chrome, { n: 8 }); m.pop();
    m.now = home;
    m.anim('NAREFN_CRUSHER', { kind: 'spin', part: 'crusher', axis: [1, 0, 0], turnsPerSecond: 0.9 });
    // Motor with the guard over its belt.
    m.push().move(x - 4, y + 10.4, 8.4).rotY(TAU / 4).cyl(0, 0, 0, 8.4, 2.6, 2.6, H.plate('steel:4.2'), { n: 10 }).pop();
    m.detail(() => { m.box(x - 3.4, y + 8.2, 4.9, x + 3.8, y + 12.6, 6.4, dark); m.extrude('x', [[y - 2.8, 12.4], [y - 0.6, 11.4], [y + 9.4, 6.4], [y + 12, 7.4], [y + 12, 9.6], [y + 0.8, 16], [y - 2, 16.2]], x - 8.4, x - 7.2, H.plate('gold:4.4')); m.fine(() => { for (let i = 0; i < 7; i++) m.push().move(x - 1 + i * 0.8, y + 10.4, 8.4).rotY(TAU / 4).cyl(0, 0, 0, 0.24, 2.85, 2.85, dark, { n: 12 }).pop(); }); });
    conveyor(m, [x, BUNKER[3] - 0.6, 6], [x, y - 1.8, 26.6], { w: 5, load: ORE, legs: [0.6], walk: 0, ground: YARD });
    m.beam([x - 4, y + 1.8, 7.2], [x - 9.4, y + 1.8, 6], 4.6, 2.6, steel);
}

// The bridge from the pit to the mouth of the furnace, two skips, one goes up while the other comes down, and the wheel over which their rope runs.
function hoist(m) {
    const [x, y0] = PIT, y1 = MOUTH[1], way = PIT.map((v, i) => MOUTH[i] - v), at = (t) => PIT.map((v, i) => v + way[i] * t), home = m.now;
    m.box(x - 6.6, y0 - 6, 0, x + 6.6, y0 + 5, 2.8, COARSE, { top: MAT.void }); H.ring(m, [x - 6.6, y0 - 6, x + 6.6, y0 + 5], 2, 1.4, 0.3, 0.9, COARSE, {});
    lattice(m, PIT, MOUTH, { w: 11.4, h: 4.6, n: 9, mat: dark, chord: 1, lace: 0.4 });
    m.detail(() => { for (const q of [-4.7, -1.7, 1.7, 4.7]) m.beam([x + q, y0, PIT[2] + 1], [x + q, y1, MOUTH[2] + 1], 0.4, 0.6, steel); });
    for (const s of [-1, 1]) {
        for (const [t, spread] of [[0.55, 6], [0.93, 5.8]]) { const p = at(t); m.beam([x + s * spread, p[1], YARD], [x + s * 5.7, p[1] - 1.4, p[2] - 3], 1.5, 1.5, dark); m.detail(() => m.box(x + s * spread - 1.4, p[1] - 1.4, 0.6, x + s * spread + 1.4, p[1] + 1.4, 1.8, MAT.foot)); }
        m.beam([x + s * 5.7, y1, MOUTH[2]], [x + s * 5.7, F[1] + 8, 72.4], 1.1, 1.2, dark); m.beam([x + s * 5.7, y1 + 7, MOUTH[2] - 11.4], [x + s * 5.7, WHEEL[1], WHEEL[2]], 0.8, 0.8, dark); m.beam([x + s * 5.7, y1 - 6, 71], [x + s * 5.7, WHEEL[1], WHEEL[2]], 0.6, 0.7, dark);
    }
    m.detail(() => { const p = at(0.55); m.beam([x - 6, p[1], 2], [x + 6, p[1] - 0.6, 22], 0.5, 0.5, dark); m.beam([x + 6, p[1], 2], [x - 6, p[1] - 0.6, 22], 0.5, 0.5, dark); m.beam([x - 6, p[1] - 0.6, 22], [x + 6, p[1] - 0.6, 22], 0.6, 0.6, dark); });
    m.beam([x, y1 - 0.4, 69.4], [x, F[1] + 7.4, 71.4], 10.4, 0.5, steel);
    m.push().move(x - 6.6, WHEEL[1], WHEEL[2]).rotY(TAU / 4).cyl(0, 0, 0, 13.2, 0.6, 0.6, MAT.steel, { n: 7 }).pop();
    const skip = (name, dx, from, share) => {
        const p = at(from); p[0] += dx;
        m.part(name, { parent: 'hoist', pivot: p });
        m.along(p, [MOUTH[0] + dx, MOUTH[1], MOUTH[2]], () => { m.box(-1.9, 1.5, 0, 1.9, 6.2, 7.8, TEAM); m.box(-1.6, 6.1, 0.6, 1.6, 6.8, 5.6, ORE); m.detail(() => { for (const z of [0.4, 7.2]) m.box(-2.1, 1.3, z - 0.3, 2.1, 6.4, z + 0.3, dark); for (const z of [1.6, 6.2]) for (const s of [-1.5, 1.5]) m.round(0.75, (n) => m.push().move(s - 0.35, 1.42, z).rotY(TAU / 4).cyl(0, 0, 0, 0.7, 0.75, 0.75, dark, { n: n < 9 ? 5 : n }).pop()); }); });
        m.now = home;
        m.anim(`NAREFN_${name.toUpperCase()}`, { kind: 'slide', part: name, way: way.map((v) => v * share), seconds: 30 });
    };
    skip('skipA', -3.2, 0.03, 0.82); skip('skipB', 3.2, 0.85, -0.82);
    m.detail(() => m.rod([x, WHEEL[1] + 6, WHEEL[2] + 3], [x, y0 - 4, 9], 0.14, MAT.black, { n: 3 }));
    m.part('wheel', { parent: 'hoist', pivot: WHEEL });
    m.push().move(...WHEEL).rotY(TAU / 4);
    m.core(() => m.lathe(0, 0, [[7.1, -0.7], [7.1, 0.7], [5.6, 0.7], [5.6, -0.7], [7.1, -0.7]], TEAM, { n: 8, open: true, bottom: null })); m.detail(() => m.level(() => m.torus(0, 0, 0, 6.4, 0.75, TEAM, { n: 14, k: 4 }), () => m.torus(0, 0, 0, 6.4, 0.75, TEAM, { n: 26, k: 8 }))); m.cyl(0, 0, -1.2, 1.2, 1.5, 1.5, dark, { n: 9 });
    m.detail(() => { for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6; m.beam([0, 0, 0], [6.2 * Math.cos(a), 6.2 * Math.sin(a), 0], 0.8, 0.6, steel); } });
    m.pop(); m.now = home;
    m.anim('NAREFNL4', { kind: 'spin', part: 'wheel', axis: [1, 0, 0], turnsPerSecond: 0.3 });
    // The car that brings the ore from under the silos.
    const c = [SILO, 82, YARD + 1.2];
    m.part('car', { parent: 'hoist', pivot: c });
    m.push().move(...c);
    m.loft([[[-3, -1.6, 2.6], [3, -1.6, 2.6], [3, 1.6, 2.6], [-3, 1.6, 2.6]], [[-4.4, -2.7, 3.7], [4.4, -2.7, 3.7], [4.4, 2.7, 3.7], [-4.4, 2.7, 3.7]].map(([a, b]) => [a, b, 5.8])], TEAM, { crease: 1, end: ORE });
    m.box(-4.4, -1.9, 1.4, 4.4, 1.9, 2.5, dark); m.detail(() => { for (const a of [-2.8, 2.8]) for (const s of [-1, 1]) m.push().move(a, s * 1.9 - 0.3, 0.9).rotX(-TAU / 4).cyl(0, 0, 0, 0.6, 0.95, 0.95, MAT.steelDark, { n: 10 }).pop(); H.ring(m, [-4.4, -2.7, 4.4, 2.7], 5.2, 0.7, 0.25, 0.2, dark, {}); for (const s of [-1, 1]) m.box(s * 4.8 - 0.5, -0.5, 1.5, s * 4.8 + 0.5, 0.5, 2.3, MAT.steelDark); });
    m.pop(); m.now = home;
    m.anim('NAREFN_CAR', { kind: 'slide', part: 'car', way: [62, 0, 0], seconds: 34 });
}

// Arch of nine cut stones over an opening w x h in the frame of a window.
function arch(m, w, h) {
    const n = 9, r = w * 0.72, c = Math.sqrt(r * r - (w * w) / 4), q = Math.asin(w / 2 / r), at = (R, i) => { const a = q * (1 - (2 * i) / n); return [w / 2 - R * Math.sin(a), h - c + R * Math.cos(a)]; };
    for (let i = 0; i < n; i++) m.extrude('y', [at(r, i), at(r, i + 0.95), at(r + 2.1, i + 0.95), at(r + 2.1, i)], -0.1, i === 4 ? 0.5 : 0.24, WHITE);
}
// The casting house: ochre plaster between white pillars under a round roof, open towards the furnace; moulds, ladle and crane inside.
function castingHouse(m) {
    const [x0, y0, x1, y1] = CAST, gate = { a: 37, z: FLOOR, w: 15.6, h: 22, flush: true }, panes = [57, 67.6].map((a) => ({ a, z: 9, w: 7, h: 17, deep: 1, flat: true })), door = { a: 42, z: FLOOR, w: 26, h: 25, flush: true }, back = [38, 51.5, 65].map((a) => ({ a, z: 13, w: 7, h: 13, deep: 1, flat: true })), style = { t: 2.4, lining: H.plaster('cream:4.4'), reveal: WHITE };
    m.box(x0 + 0.1, y0 + 0.1, -1, x1 - 0.1, y1 - 0.1, FLOOR, H.earth('sand:3.6'));
    H.ring(m, CAST, -2, FLOOR + 1.6, 0.5, 0.4, COARSE, { drop: 0.3, inside: false, gaps: ['S', 'E'] }); for (const [a, b] of [[x0, gate.a - 0.8], [gate.a + gate.w + 0.8, x1 - 0.1]]) m.box(a, y1 - 0.4, -2, Math.min(b, x1 - 0.2), y1 + 0.5, FLOOR - 0.2, COARSE); for (const [a, b] of [[y0 + 0.3, door.a - 0.8], [door.a + door.w + 0.8, y1 - 0.3]]) m.box(x1 - 0.4, a, -2, x1 + 0.5, b, FLOOR - 0.2, COARSE);
    H.wall(m, 'S', y1, x0, x1, FLOOR, EAVES, { mat: OCHRE, holes: [gate, ...panes], ...style }); H.wall(m, 'N', y0, x0, x1, FLOOR, EAVES, { mat: OCHRE, holes: back, ...style });
    H.wall(m, 'E', x1, y0, y1, FLOOR, EAVES, { mat: OCHRE, holes: [door], ...style }); H.wall(m, 'W', x0, y0, y1, FLOOR, EAVES, { mat: OCHRE, ...style });
    for (const [side, at, list] of [['S', y1, panes], ['N', y0, back]]) for (const o of list) H.on(m, side, at, o.a, o.z, () => { H.windowIn(m, o.w, o.h, { bars: [2, 4], depth: 0.9, mat: MAT.steelDark, head: 'none', headMat: WHITE, look: 'open', flat: true }); m.detail(() => m.level(() => m.extrude('y', [[-1, o.h - 1], [o.w + 1, o.h - 1], [o.w + 1, o.h + 1], [o.w / 2, o.h + 2.4], [-1, o.h + 1]], -0.1, 0.24, WHITE), () => arch(m, o.w, o.h))); m.detail(() => m.poly([[0, -2.2, 0], [o.w, -2.2, 0], [o.w, -2.2, o.h], [0, -2.2, o.h]], [0, 1, 0], GLOW)); m.point('window', o.w / 2, 0.6, 6); });
    H.piers(m, CAST, FLOOR, EAVES, { mat: WHITE, wide: 3, out: 0.8, foot: 2 });
    H.onWall(m, 'S', CAST, 0, 0, () => { for (const x of [54.8, 65.8]) H.pilaster(m, x, FLOOR, EAVES, { mat: WHITE, wide: 2.2, out: 0.7, foot: 2 }); });
    H.onWall(m, 'N', CAST, 0, 0, () => { for (const x of [48.2, 61.8]) H.pilaster(m, x, FLOOR, EAVES, { mat: WHITE, wide: 2.2, out: 0.7, foot: 2 }); });
    H.ring(m, CAST, EAVES - 2.2, 2.4, 1.2, 0.3, WHITE, { drop: 0.5, inside: false });
    // Shutter rolled up over the gate, posts beside it.
    H.on(m, 'S', y1, gate.a, FLOOR, () => { m.box(-1, 0, gate.h - 0.6, gate.w + 1, 2.6, gate.h + 3, steel); m.box(0, -1.2, gate.h - 3.4, gate.w, -0.7, gate.h + 0.2, H.louvre('steel:4.4', 1.2)); m.detail(() => { H.frame(m, -0.7, 0, gate.w + 0.7, gate.h, 0.8, -0.1, 0.4, dark, 'lr'); for (const x of [-2.4, gate.w + 2.4]) H.post(m, x, 2.6, YARD - FLOOR - 0.2, 6.4, 0.8, WARN); }); for (const x of [2, gate.w - 2]) H.wallLamp(m, x, gate.h + 5, { reach: 2.6 }); });
    H.vault(m, CAST, EAVES, { axis: 'x', h: 11, over: 1.6, mat: REDSHEET, end: steel, ribs: 11 });
    for (const side of ['E', 'W']) lunette(m, side, CAST, EAVES, 11, 1.6, OCHRE);
    H.on(m, 'E', x1, 0, 0, () => castStar(m, (y0 + y1) / 2, EAVES + 4.4, 3.8, { y: 0.1 }));
    // Outlet for the smoke along the ridge.
    m.box(41, 52, EAVES + 9, 69, 59, EAVES + 15, dark, { front: H.louvre('gun:4', 1.2), back: H.louvre('gun:4', 1.2) }); m.gable(41, 52, 69, 59, EAVES + 15, 2, 'x', steel, dark, 1, 0.8); m.point('steam', 55, 55.5, EAVES + 18);
    // Crane with the ladle, moulds full of metal, the lamp of the foreman.
    m.detail(() => {
        for (const y of [y0 + 4, y1 - 4]) m.beam([x0 + 2, y, 29], [x1 - 1, y, 29], 1.2, 1.8, dark); m.box(60, y0 + 3, 30, 64, y1 - 3, 33, H.plate('gold:4.4'));
        m.rod([62, 56, 30], [62, 56, 17], 0.3, MAT.black, { n: 4 }); m.round(3.6, (n) => m.lathe(62, 56, [[2.8, 8], [3.2, 9], [3.9, 15.4], [3.4, 15.4], [3.2, 14.6]], dark, { n, top: HOT })); m.beam([62, 52, 15], [62, 60, 15], 0.7, 0.7, dark); for (const s of [-1, 1]) m.beam([62, 56 + s * 4, 15], [62, 56, 20], 0.5, 0.5, dark);
        for (let i = 0; i < 4; i++) for (const y of [46, 63.6]) { const a = 37.4 + i * 4.6; m.box(a, y - 3.4, FLOOR - 0.1, a + 3.4, y + 3.4, FLOOR + 1.4, dark, { top: i === 1 ? FIRE : i === 3 ? HOT : INGOT }); }
    });
}

// In the lower room the blower, in the upper one the desk with the levers of the works.
function works(m, { rect: [x0, y0, x1, y1], z, top, level }) {
    if (!level) { m.box(x0 + 0.6, y0 + 0.4, z, x0 + 9, y1 - 1.4, z + 1.4, COARSE); m.push().move(x0 + 4.6, y0 + 1.4, z + 5.6).rotX(-TAU / 4).cyl(0, 0, 0, 5.4, 3.9, 3.9, H.cast('teal:3.8'), { n: 16 }).cyl(0, 0, 5.4, 9.4, 2, 2, H.plate('steel:4.2'), { n: 12 }).pop(); H.pendant(m, x0 + 4.6, y0 + 8, top, { drop: 3 }); return; }
    m.extrude('x', [[y1 - 6.4, z], [y1 - 1.4, z], [y1 - 1.4, z + 5.6], [y1 - 3.4, z + 6.4], [y1 - 6.4, z + 5.2]], x0 + 2, x1 - 2, H.plate('teal:4.4'));
    for (let x = x0 + 3; x < x1 - 3; x += 2.2) m.rod([x, y1 - 4.6, z + 5.8], [x + (hash(Math.round(x), 1, 2) - 0.5), y1 - 5.2, z + 7.6], 0.12, MAT.chrome, { n: 4 });
    H.put(m, 'chair', (x0 + x1) / 2 + 2, y1 - 9, 2); H.pendant(m, (x0 + x1) / 2, (y0 + y1) / 2, top, { drop: 4 });
}
// Below the blower that feeds the stoves, above the room of the man who watches the dock; beside it the round basin in which the water of the works clears.
function cabin(m) {
    const [x0, y0, x1, y1] = CABIN, a = H.storeys(m, CABIN, FLOOR + 0.2, [18.4, 18], [H.brick('brick:3'), OCHRE], {
        S: [[['d', 134.4, { kind: 'steel', mat: TEAM, light: 'warm', stoop: { side: '-' } }], ['w', 124, { frost: true }]], [['W', 129, { w: 10.4, bars: [5, 1] }]]], E: [[], [['W', 15.6, { w: 7.4, bars: [3, 1] }]]], W: [[], [['W', 15.6, { w: 7.4, bars: [3, 1] }]]], N: ['w', '.'],
    }, { inside: works, ports: 0, lit: 0.7, foot: COARSE, band: WHITE, window: { sill: 5, h: 9, w: 7.4, bars: [2, 2], head: 'none', mat: MAT.steelDark, look: 'open' } });
    m.box(x0 - 1.6, y0 - 1.6, a.top, x1 + 1.6, y1 + 3.4, a.top + 1.8, TEAM, { top: MAT.felt }); m.detail(() => { H.ring(m, [x0 - 1.6, y0 - 1.6, x1 + 1.6, y1 + 3.4], a.top + 1.4, 1, 0.2, 0.5, steel, {}); H.on(m, 'E', x1, 0, FLOOR, () => { m.box(9.8, -0.1, 2.8, 22.2, 0.24, 13.2, H.louvre('gun:4', 1.2)); H.frame(m, 9.4, 2.4, 22.6, 13.6, 0.6, -0.1, 0.5, dark); }); });
    H.floodlight(m, x1 - 2, y1 + 2, a.top + 1.8, { turn: 0.2, size: 1.2 }); H.antenna(m, x0 + 3, y0 + 3, a.top + 1.8, { kind: 'whip', h: 18 }); H.vent(m, x0 + 12, y0 + 5, a.top + 1.6, { kind: 'mushroom', r: 1.6, h: 3.4 });
    const [x, y] = TANK, water = M.make((o, s, t, w, h, X, Y) => { const q = Math.hypot(X - x, Y - y); M.set(o, q % 2.4 < 0.3 ? 'teal:5' : 'teal:4', 1 - q * 0.02); }, { kind: 'none', surface: 'none', gloss: 0.6, place: true }), home = m.now;
    m.core(() => m.lathe(x, y, [[8.4, 0], [8.4, 6.4]], COARSE, { n: 8, bottom: null, top: water })); m.detail(() => m.round(8, (n) => m.lathe(x, y, [[8.2, 0], [8.2, 7], [7.5, 7], [7.5, 5.4]], COARSE, { n: Math.max(12, n), bottom: null, top: water })));
    m.part('rake', { parent: 'cabin', pivot: [x, y, 6.2] });
    m.detail(() => { m.box(x - 7, y - 0.3, 5.9, x + 7, y + 0.3, 6.3, dark); for (let q = -6; q <= 6; q += 2.4) if (Math.abs(q) > 1) m.beam([x + q - 0.5, y - 0.7, 5.6], [x + q + 0.5, y + 0.7, 5.6], 0.2, 0.9, dark); }); m.cyl(x, y, 5.3, 8, 0.6, 0.6, dark, { n: 6 });
    m.now = home; m.anim('NAREFN_RAKE', { kind: 'spin', part: 'rake', axis: [0, 0, 1], turnsPerSecond: 0.06 });
    H.platform(m, [x - 8.4, y - 1.6, x + 8.4, y + 1.6], 8.6, { legs: null, rails: ['N', 'S'] }); m.detail(() => { m.box(x - 1.4, y - 1.2, 8.5, x + 1.4, y + 1.2, 10.6, H.plate('gold:4.4')); m.cyl(x, y, 10.5, 13, 0.9, 0.9, H.plate('steel:4.4'), { n: 9 }); });
}

// The heap that waits, the platform with the finished ingots.
function stores(m) {
    for (const [a, b, c, d] of [[36.6, 98.6, 38.4, 117.4], [38.3, 98.7, 64.7, 100.3], [64.6, 98.6, 66.4, 117.4]]) m.box(a, b, 0, c, d, 7, COARSE);
    m.detail(() => { for (const x of [47, 56]) m.box(x - 0.2, 98.4, 0.8, x + 0.2, 100.6, 7.1, dark); });
    heap(m, 51.5, 108.6, YARD, 11.4, 7.4, 9.4, { mat: ORE, lumps: 90, seed: 7, size: 1.4, spill: 1.12 });
    m.box(116, 95, 0, 156, 114, 5.6, COARSE, { bevel: 0.3 }); m.detail(() => { m.box(115.8, 113.8, 3.4, 156.2, 114.4, 5.2, WARN); for (const x of [120, 136, 152]) m.box(x - 0.8, 114.2, 1.4, x + 0.8, 115, 3.2, MAT.rubber); });
    rest(m);
    for (const [x, y, k] of [[122, 101, 5], [133, 101.6, 4], [144, 100.6, 5], [127, 109, 3]]) ingots(m, x, y, 5.6, k);
}
// Pallet with k layers of ingots, laid crosswise.
function ingots(m, x, y, z, k) {
    m.detail(() => H.pallet(m, x, y, z));
    const top = z + 1.2;
    m.level(() => { m.core(() => m.box(x - 4, y - 3, z, x + 4, y + 3, top + k * 1.05, BARS)); m.detail(() => m.box(x - 4, y - 3, top - 0.1, x + 4, y + 3, top + k * 1.05, BARS)); }, () => { for (let j = 0; j < k; j++) for (let i = 0; i < 5; i++) { const along = j & 1, u = (i - 2) * (along ? 1.24 : 1.64), w = along ? 0.54 : 0.72, l = along ? 3.9 : 2.95, at = (a, b, h) => (along ? [x + a, y + u + b, h] : [x + u + b, y + a, h]), q = (s, h) => [at(-l * s, -w * s, h), at(l * s, -w * s, h), at(l * s, w * s, h), at(-l * s, w * s, h)], p = top + j * 1.05; m.loft([q(1, p - 0.02), q(0.86, p + 1.02)].map((r) => (along ? r : [...r].reverse())), INGOT, { crease: 1, end: INGOT }); } });
}
// The corner of the shift: the red mushroom, a game of chess, the bicycles, the board with the plan.
function rest(m) {
    mushroom(m, 13.4, 107.6, YARD);
    chess(m, 27.4, 109.6, YARD, { turn: 0.3 });
    H.stand(m, 4.6, 101, 0, -1, () => H.noticeBoard(m, 0, YARD + 8, { w: 11, h: 8, posts: YARD }));
    H.on(m, 'S', 98.6, 0, 0, () => fireBoard(m, 59, 0.2, { ground: YARD }));
    m.fine(() => { for (const [x, y] of [[26.4, 99.4], [31.4, 100]]) H.bicycle(m, x, y, YARD, { turn: -1, c: x < 30 ? 'teal:3.6' : 'red:3.8', lean: 0.1 }); });
}
