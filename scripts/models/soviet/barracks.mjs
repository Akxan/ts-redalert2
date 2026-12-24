// NAHAND, garrison house of the Soviets: sleeping quarters of two storeys in brick and coarse concrete, a tower with the stairs, the duty room and the
// clock, a bath house with its boiler and stack, all around a small drill yard. In its middle stands the night watchman, a guard cast in bronze, two
// and a half times as large as life, whose lantern burns when it is dark.
import { BRICK, BRICKDARK, BRONZE, COARSE, GRANITE, GILT, H, INK, M, MAT, TAU, TEAM, banner, barrow, boots, bucket, castStar, chains, clock, coalBin, drillFrame, finial, fireBoard, horns, porch, sentryBox, shovel, stack, strawMan, tent, weights } from './own.mjs';

// Plot 80 x 80. The tower, the wing with the bunks, the bath house; the door of each; the middle of the monument.
const TOWER = [5, 5, 35, 35], WING = [32.6, 7, 75, 34], BATH = [7, 35, 32, 75], YARD = 0.8, FLOOR = 4.9, LOW = 2.2, DOOR = 55.5, BATHDOOR = 56, STATUE = [59, 61.8];
const EAVES = FLOOR + 48, CLOCK = FLOOR + 68, TENT = CLOCK + 14;
const frames = H.wood('white:5.6'), slate = H.tile('gun:4.4');
const windows = { mat: frames, w: 8, h: 12, bars: [2, 2], head: 'lintel', headMat: COARSE, ledge: COARSE };

export const barracks = H.structure(2, 2, (m) => {
    H.breach(m, 74, 33, 45, 14.5); H.breach(m, 11, 74, 31, 8);
    m.group('base', 0);
    H.yard(m, [1, 1, 79, 79], YARD);
    m.group('tower', 0.06);
    tower(m);
    m.group('wing', 0.14);
    wing(m);
    m.group('bath', 0.2);
    bath(m);
    m.group('monument', 0.55);
    monument(m);
    m.group('yard', 0.72);
    yard(m);
}, { budget: 'works', garrison: { doors: false } });

// Stairs and duty room. Its upper storey rises above the roofs, over it the box of the clock and the steep tent of sheet with the star.
function tower(m) {
    const slit = { w: 4.8, h: 14, bars: [1, 3], frost: true, sill: 5 }, a = H.storeys(m, TOWER, FLOOR, [24, 24, 20], BRICK, {
        N: [[['d', 13.4, { floor: FLOOR - YARD, stoop: { side: '-', deep: 3.8 }, kind: 'steel', mat: TEAM }], ['w', 27]], [['w', 13.4], ['w', 27]], [['w', 13.4], ['w', 27]]],
        W: [[['w', 25]], [['w', 12, { ...slit, sill: 2.6, h: 13 }], ['w', 25]], [['w', 12, { ...slit, h: 12, sill: 2.6 }], ['w', 25]]],
        S: ['.', '.', [['w', 11.4, { w: 5.6 }], ['w', 28.6, { w: 5.6 }]]],
        E: ['.', '.', '.'],
    }, { inside: stairs, ports: { N: 1, W: 1 }, lit: 0.4, window: windows, foot: COARSE });
    H.piers(m, TOWER, FLOOR, a.top - 0.2, { mat: BRICKDARK, wide: 3.2, out: 0.6, foot: 0 });
    for (const [z, h, out] of [[FLOOR + 23, 1.8, 0.9], [FLOOR + 47, 1.8, 0.9], [CLOCK - 1.4, 2.2, 1.6]]) H.ring(m, TOWER, z, h, out, 0.2, COARSE, { drop: 0.35, inside: false });
    // The box of the clock: coarse concrete with a dial on the two sides that look into the land and onto the yard, louvres on the others.
    const B = [6, 6, 34, 34], mid = 20, up = CLOCK + 7.2;
    m.box(B[0], B[1], CLOCK, B[2], B[3], TENT, COARSE);
    m.detail(() => { for (const [x, y] of [[6, 6], [34, 6], [6, 34], [34, 34]]) m.box(x - 0.8, y - 0.8, CLOCK + 0.6, x + 0.8, y + 0.8, TENT + 0.1, COARSE); });
    for (const [side, axis] of [['S', [0, 1, 0]], ['E', [1, 0, 0]]]) H.onWall(m, side, B, 0, 0, () => clock(m, mid, up, 5.2, `clock${side}`, axis));
    for (const side of ['N', 'W']) H.onWall(m, side, B, 0, 0, () => { m.box(mid - 6, -0.1, CLOCK + 2.4, mid + 6, 0.12, CLOCK + 11, H.louvre('gun:4', 1.4)); m.detail(() => H.frame(m, mid - 6.4, CLOCK + 2, mid + 6.4, CLOCK + 11.4, 0.7, -0.1, 0.5, COARSE)); });
    H.ring(m, B, TENT - 1.5, 1.6, 1.4, 0.3, COARSE, { drop: 0.5, inside: false });
    finial(m, mid, mid, tent(m, B, TENT, 25), { r: 4.4, turn: -0.5 });
    H.onWall(m, 'S', TOWER, 0, 0, () => banner(m, mid, CLOCK - 3, { w: 7, h: 27 }));
    horns(m, 36.4, 36.4, FLOOR + 62, [45, 100, -10], { s: 1.1 });
    m.detail(() => { m.beam([34.6, 34.6, FLOOR + 62], [36.6, 36.6, FLOOR + 62], 0.6, 0.6, MAT.steelDark); m.beam([34.8, 34.8, FLOOR + 58], [36.4, 36.4, FLOOR + 61.8], 0.4, 0.4, MAT.steelDark); });
}

// What one sees of the inside through the windows: a flight of steps along the west wall, a desk with a chair, a locker.
function stairs(m, { rect: [x0, y0, x1, y1], z, level }) {
    H.inner(m, () => m.at(0, 0, z + 0.1, () => {
        if (level < 2) { H.flight(m, x1 - 6.2, y0 + 2, 0, 12, { wide: 6, mat: MAT.board, side: -1 }); m.box(x1 - 12.8, y0 + 22.2, 11.4, x1, y1, 12, MAT.board); m.push().move(x1 - 12.8, y0 + 22.2, 12).scale(1, -1, 1); H.flight(m, 0, 0, 0, 11, { wide: 6, mat: MAT.board }); m.pop(); }
        H.put(m, level ? 'locker' : 'radiator', x0 + 3.4, y1 - 0.2, 2, level ? { n: 2 } : {});
    }));
}

function wing(m) {
    const row = [['w', 42.8], ['w', DOOR], ['w', 68.2]], a = H.storeys(m, WING, FLOOR, [24, 24], BRICK, {
        S: [[['w', 42.8], ['d', DOOR, { w: 8.6, stoop: { wide: 18.4, deep: 6 }, transom: 3, light: false }], ['w', 68.2]], row.map(([, x]) => ['p', x])],
        N: [[['w', 42.8], ['w', 68.2]], row.map(([, x]) => ['p', x])], E: [[['w', 13], ['w', 28]], [['w', 13], ['w', 28]]], W: null,
    }, { inside: 'barracks', ports: { S: 3, N: 3, E: 1 }, lit: 0.34, window: windows, door: { kind: 'steel', mat: TEAM }, foot: COARSE });
    H.piers(m, WING, FLOOR, a.top, { mat: BRICKDARK, wide: 2.4, out: 0.6, foot: 0, corners: 'NE SE' });
    for (const [side, at] of [['S', [49.2, 61.8]], ['N', [49.2, 61.8]]]) H.onWall(m, side, WING, 0, 0, () => { for (const x of at) H.pilaster(m, x, FLOOR + (side === 'S' ? 24 : 0), a.top, { mat: BRICKDARK, wide: 2.4, out: 0.6 }); });
    H.ring(m, WING, FLOOR + 23, 1.6, 0.9, 0.2, COARSE, { drop: 0.3, inside: false, gaps: ['W'] });
    H.gable(m, WING, a.top, { axis: 'x', pitch: 41, mat: slate, wall: BRICK, trim: frames, ends: ['b'], window: [4.8, 5.6, 3], windowStyle: { bars: [1, 1], frost: true, mat: frames, head: 'none' }, pipes: { S: [38], N: [74.3] } });
    H.chimney(m, 62, 20.5, a.top + 8, a.top + 22, { w: 7, d: 5, mat: BRICKDARK, roof: a.top + 11 });
    portal(m);
    if (!m.damaged) H.onWall(m, 'E', WING, 0, 0, () => banner(m, 20.5, FLOOR + 45, { w: 6, h: 34 }));
    // On the north side the heating pipe from the boiler of the bath steps over the door of the duty room.
    H.onWall(m, 'N', WING, 0, YARD, () => { H.switchbox(m, 65, 5, { w: 5, to: 0 }); H.meter(m, 71.4, 6); });
    H.on(m, 'N', WING[1], 0, 0, () => fireBoard(m, DOOR, YARD + 9.6, { ground: YARD }));
}
// Two blunt pillars with balls of glass and a heavy beam with the star before the door of the quarters.
function portal(m) {
    H.on(m, 'S', WING[3], 0, 0, () => {
        const z = FLOOR + 22;
        for (const s of [-1, 1]) {
            const x = DOOR + s * 7.4;
            m.box(x - 1.7, -0.1, YARD - 0.1, x + 1.7, 4.4, z, COARSE);
            m.detail(() => { m.box(x - 2.1, 0, YARD, x + 2.1, 4.8, FLOOR + 1.2, GRANITE); m.box(x - 1.95, 0, z - 6, x + 1.95, 4.65, z - 4.8, COARSE); });
            m.push().move(x, 5.1, z - 8.4); m.detail(() => { m.box(-0.4, -0.8, -1.4, 0.4, 0.3, -1, MAT.steelDark); m.cyl(0, 0.2, -1.2, -0.8, 0.7, 0.8, MAT.steelDark, { n: 8 }); m.ball(0, 0.2, 0.2, 1.1, H.lamp('warm'), { n: 9, rows: 6 }); }); m.point('lamp', 0, 1.6, 0.2); m.pop();
        }
        m.box(DOOR - 10.2, -0.1, z, DOOR + 10.2, 6, z + 3.4, COARSE, { bevel: 0.4 });
        m.box(DOOR - 6.6, -0.1, z + 3.4, DOOR + 6.6, 5.2, z + 5, COARSE, { bevel: 0.4 });
        m.detail(() => m.box(DOOR - 10.35, 5.8, z + 0.7, DOOR + 10.35, 6.15, z + 2.6, TEAM));
        castStar(m, DOOR, z + 7.6, 4, { y: 2.6, back: true, high: 0.8 });
        m.detail(() => m.box(DOOR - 0.5, 2, z + 4.8, DOOR + 0.5, 3.2, z + 5.8, MAT.steelDark));
    });
}

// Steam bath: low, small windows of frosted glass, the boiler at the west side under a lean-to, wood and coal for it.
function bath(m) {
    const o = { w: 6.4, h: 5.6, sill: 13, bars: [2, 1], frost: true, head: 'lintel', headMat: COARSE, ledge: COARSE }, a = H.storeys(m, BATH, LOW, [25], BRICK, {
        E: [[['w', 44, o], ['d', BATHDOOR, { stoop: { wide: 13, deep: 6 }, hinge: 'r' }], ['w', 68, o]]], S: [[['w', 13.4, o], ['w', 25.6, o]]], W: [[['w', 42, o]]], N: null,
    }, { inside: 'empty', ports: 0, lit: 0.5, window: windows, door: { kind: 'plank', mat: H.planks('team:3.8'), light: false }, foot: COARSE });
    H.piers(m, BATH, LOW, a.top, { mat: BRICKDARK, wide: 2.4, out: 0.6, foot: 0, corners: 'SE SW' });
    H.gable(m, BATH, a.top, { axis: 'y', pitch: 40, mat: slate, wall: BRICK, trim: frames, ends: ['b'], window: null, pipes: { E: [37.4], W: [72] } });
    H.on(m, 'S', BATH[3], 0, 0, () => {
        const x = 19.5; m.detail(() => { H.sign(m, x - 5.4, a.top - 1.4, x + 5.4, a.top + 3.4, 'BATHS', { ground: 'team:3.4', ink: 'white:6.4', y: 0.1 }); m.push().move(x, 0, a.top + 6.6).rotX(-TAU / 4); m.lathe(0, 0, [[1.9, 0], [1.9, 0.5], [1.4, 0.6], [1.4, 0.2]], COARSE, { n: 14, top: H.louvre('gun:3.4', 0.7), bottom: null }); m.pop(); });
        H.wallLamp(m, x, LOW + 19.6);
    });
    H.on(m, 'E', BATH[2], 0, 0, () => { porch(m, BATHDOOR, LOW + 19.4); H.wallLamp(m, BATHDOOR - 8.2, LOW + 15); });
    // Two turbines on the ridge draw the steam out.
    for (const y of [48, 60]) m.detail(() => H.vent(m, 19.5, y, a.top + 10, { kind: 'turbine', h: 5, r: 1.5, point: 'steam' }));
    // The stack stands on its own foot outside; the flue and the hot pipe come out of the boiler house beside it.
    m.box(1.5, 56, -1, 9, 64, 6.4, BRICKDARK);
    stack(m, 5, 60, 6.2, 72, { r0: 3.2, r1: 2.3, mat: BRICK, head: BRICKDARK, climb: 180 });
    m.detail(() => { m.box(1.1, 58, 1.6, 1.6, 61.6, 5, MAT.iron); m.fine(() => m.box(0.9, 58.4, 3, 1.2, 58.7, 3.8, MAT.zinc)); H.tube(m, [[7.2, 66.4, 16], [4.8, 66.4, 16], [4.8, 64.4, 16], [4.8, 61.4, 18.6]], 1, MAT.zinc); });
    hotPipe(m);
    coalBin(m, 3.9, 70.5, YARD, { w: 8, d: 5.4, h: 5.4, turn: 1, seed: 3 });
    H.logs(m, 4.1, 46.6, YARD, { l: 4.4, n: 6, rows: 4, turn: 0 });
    m.push().move(1.9, 55.4, YARD).rotX(0.16).rotZ(0.3); m.detail(() => shovel(m)); m.pop();
    // What the bathers leave at the door.
    H.on(m, 'E', BATH[2], 0, YARD, () => { H.stand(m, 65.8, 2.6, 0, 0, () => H.bench(m, 0, 0, 0, { l: 9 })); boots(m, 63, 1, 3.7, { turn: 0.06 }); boots(m, 68.4, 4.9, 0, { turn: 0.2 }); bucket(m, 72.6, 2.2, 0, { full: MAT.oak }); });
}

// Hot water for the radiators: a pipe in silver wrapping on brackets, from the boiler to the tower.
function hotPipe(m) {
    const wrap = H.plate('steel:5.8', { gloss: 0.4 }), z = 11.4;
    H.tube(m, [[7.2, 54, z], [3.6, 54, z], [3.6, 37.4, z], [3.6, 33.4, z], [5.4, 33.4, z]], 0.95, wrap);
    m.detail(() => { for (const y of [51, 45, 39]) { m.cyl(3.6, y, z - 1.1, z + 1.1, 0.16, 0.16, MAT.steelDark, { n: 4 }); m.push().move(3.6, y - 0.3, z).rotX(-TAU / 4); m.round(1.1, (n) => m.cyl(0, 0, 0, 0.6, 1.08, 1.08, MAT.steelDark, { n: Math.max(8, n) })); m.pop(); m.box(3.4, y - 0.25, z - 1.5, 7.2, y + 0.25, z - 0.95, MAT.steelDark); } });
    m.fine(() => { m.push().move(3.6, 48, z); m.cyl(0, 0, 0.8, 2.4, 0.28, 0.28, MAT.steelDark, { n: 6 }); m.torus(0, 0, 2.4, 0.9, 0.14, H.plate('red:4.2'), { n: 10, k: 4 }); m.box(-0.9, -0.08, 2.32, 0.9, 0.08, 2.48, H.plate('red:4.2')); m.pop(); });
}

// The night watchman on his plinth of granite, chains around it, a tablet of bronze.
function monument(m) {
    const [x, y] = STATUE, z = YARD;
    m.push().move(x, y, z);
    m.box(-8.8, -8.8, -0.1, 8.8, 8.8, 1.4, GRANITE); m.box(-7.4, -7.4, 1.4, 7.4, 7.4, 2.8, GRANITE);
    m.prism([[-5.8, -5.8], [5.8, -5.8], [5.8, 5.8], [-5.8, 5.8]], 2.8, 14.4, GRANITE, { taper: 0.93 });
    m.box(-6.2, -6.2, 14.4, 6.2, 6.2, 16.2, GRANITE, { bevel: 0.5 });
    m.detail(() => { m.box(-6.2, -6.2, 2.7, 6.2, 6.2, 4, GRANITE, { bevel: 0.4 }); });
    for (const [side, words] of [['S', 'NIGHT|WATCH'], ['E', 'NIGHT|WATCH']]) H.on(m, side, 5.72, 0, 0, () => { m.push().rotX(0.034); H.sign(m, -3.6, 5, 3.6, 9.2, words, { ground: 'copper:2.6', ink: 'gold:5', y: 0.06 }); castStar(m, 0, 11.6, 1.9, { y: 0.1, mat: BRONZE }); m.pop(); });
    // A wreath leans at the foot.
    m.detail(() => { m.push().move(0.6, 7.6, 2.9).rotX(TAU / 4 - 0.22).move(0, 1.7, 0); m.torus(0, 0, 0, 1.7, 0.42, M.leaves('leaf:3.4'), { n: 12, k: 5 }); for (let i = 0; i < 5; i++) { const a = 1 + i * 0.9; m.ball(1.7 * Math.cos(a), 1.7 * Math.sin(a), -0.35, 0.3, H.cloth('red:4.6'), { n: 5, rows: 3 }); } m.pop(); });
    chains(m, [[-10.2, -10.2], [10.2, -10.2], [10.2, 10.2], [-10.2, 10.2]], -0.1, { h: 5 });
    m.push().move(0, 0, 16.2).rotZ(-TAU / 8).scale(2.4);
    watchman(m);
    m.pop().pop();
}
// Guard in long coat and cape who lifts a lantern, in the sizes of life, looking along +y. The coat hangs in deep folds.
function watchman(m) {
    const ring = (n, z, a, b, fold = 0, dy = 0) => Array.from({ length: n }, (_, i) => { const q = (TAU * i) / n, r = 1 + (i & 1 ? -fold : fold); return [a * r * Math.cos(q), b * r * Math.sin(q) + dy, z]; });
    m.box(-2.9, -2.5, -0.1, 2.9, 2.6, 0.45, BRONZE, { bevel: 0.2 });
    for (const s of [-1, 1]) { m.box(s * 0.95 - 0.55, -0.9, 0.4, s * 0.95 + 0.55, 1.9 + (s > 0 ? 0.3 : 0), 1.4, BRONZE, { bevel: 0.35 }); m.box(s * 0.95 - 0.5, -0.8, 1.3, s * 0.95 + 0.5, 0.5, 3, BRONZE); }
    m.round(3, (n) => {
        const k = Math.max(12, Math.min(20, n & ~1)), rows = [[2.2, 2.6, 2.1, 0.1, -0.1], [4.6, 2.25, 1.75, 0.075], [7.2, 1.72, 1.3, 0.03], [7.9, 1.6, 1.2, 0], [8.4, 1.62, 1.22, 0], [9.8, 1.85, 1.32, 0], [11.3, 2.05, 1.26, 0], [12.2, 1.7, 1, 0], [12.7, 0.85, 0.8, 0]].map(([z, a, b, f, dy = 0]) => ring(k, z, a, b, f, dy));
        m.detail(() => m.loft(rows, BRONZE, { crease: 24 }));
    });
    m.core(() => m.loft([[2.2, 2.6, 2.1], [7.6, 1.66, 1.25], [11.3, 2.05, 1.26], [12.7, 0.85, 0.8]].map(([z, a, b]) => ring(8, z, a, b)), BRONZE, { crease: 24 }));
    // Cape over the back, open in front.
    const cape = (n) => { const row = (z, a, b, fold, dy) => Array.from({ length: n + 1 }, (_, i) => { const q = Math.PI * (0.94 + (1.12 * i) / n), r = 1 + (i & 1 ? -fold : fold); return [a * r * Math.cos(q), b * r * Math.sin(q) + dy, z]; }), out = [[1.4, 3.3, 2.9, 0.09, -0.5], [5, 2.9, 2.4, 0.07, -0.3], [9, 2.45, 1.8, 0.035, -0.1], [11.6, 2.25, 1.45, 0, 0], [12.5, 1.5, 1.1, 0, 0], [13, 1.02, 0.98, 0, 0]].map((v) => row(...v)); m.skin(out, BRONZE, { closed: false, crease: 24 }); m.skin(out.map((r) => r.map(([a, b, c]) => [a * 0.95, b * 0.95, c])), BRONZE, { closed: false, crease: 24, flip: true }); m.poly([...out[0], ...out[0].map(([a, b, c]) => [a * 0.95, b * 0.95, c]).reverse()], [0, 0, -1], BRONZE); };
    m.level(() => { m.core(() => cape(4)); m.detail(() => cape(8)); }, () => cape(16));
    // Belt with its buckle, the edge of the coat, buttons.
    m.detail(() => { m.round(1.6, (n) => m.lathe(0, 0, [[1.66, 0], [1.66, 0.55]], BRONZE, { n: Math.max(10, n), open: true, bottom: null })); });
    m.detail(() => { m.push().move(0, 0, 7.85).scale(1, 0.78, 1); m.round(1.7, (n) => m.lathe(0, 0, [[1.55, 0], [1.76, 0.05], [1.76, 0.6], [1.55, 0.65]], BRONZE, { n: Math.max(12, n), open: true, bottom: null })); m.pop(); m.box(-0.38, 1.25, 7.8, 0.38, 1.46, 8.56, GILT); m.box(-0.12, 1.1, 2.4, 0.16, 1.62, 7.6, BRONZE); });
    m.fine(() => { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) m.ball(s * (0.55 + i * 0.07), 1.2 + (i > 2 ? -0.06 : 0.02), 9.1 + i * 0.75, 0.13, GILT, { n: 5, rows: 3 }); for (const s of [-1, 1]) m.box(s * 1.5 - 0.45, 0.75, 5.6, s * 1.5 + 0.45, 1.5, 5.9, BRONZE); });
    // Head: collar, face, fur cap with the star.
    m.round(1, (n) => { const k = Math.max(9, n); m.lathe(0, 0, [[1, 12.1], [1.12, 12.86], [0.8, 12.95]], BRONZE, { n: k, open: true, bottom: null }); });
    m.push().move(0, 0.12, 13.8).scale(0.86, 0.94, 1.08).ball(0, 0, 0, 1, BRONZE, { n: 9, rows: 7 }).pop();
    m.loft([ring(10, 14.3, 1.02, 1.06, 0, 0.02), ring(10, 15.2, 1.18, 1.24, 0, 0), ring(10, 15.65, 1.04, 1.08, 0, 0)], BRONZE, { crease: 30 });
    m.detail(() => { m.prism([[-0.17, 0.85], [0.17, 0.85], [0.1, 1.36], [-0.1, 1.36]], 13.56, 14.1, BRONZE); m.box(-0.56, 0.84, 13.26, 0.56, 1.18, 13.52, BRONZE, { bevel: 0.1 }); m.box(-0.66, 0.78, 14.1, 0.66, 1.12, 14.3, BRONZE); m.box(-0.3, 0.8, 12.86, 0.3, 1.05, 13.14, BRONZE, { bevel: 0.08 }); for (const s of [-1, 1]) m.box(s * 0.36 - 0.13, 0.9, 13.86, s * 0.36 + 0.13, 0.99, 14.02, INK); m.box(-0.84, 0.92, 14.36, 0.84, 1.27, 15.26, BRONZE, { bevel: 0.15 }); castStar(m, 0, 14.82, 0.42, { y: 1.28, high: 0.12 }); });
    // The right arm lifts the lantern, the left one holds the rifle at his side.
    const sleeve = (points, r, r1) => { m.core(() => m.pipe(points, r, BRONZE, { n: 4, r1 })); m.detail(() => m.round(0.8, (n) => m.pipe(points, r, BRONZE, { n: Math.max(6, n), r1 }))); };
    sleeve([[-1.7, 0, 11.5], [-3, 0.7, 11.9], [-3.3, 1.9, 13.4]], 0.82, 0.62); m.ball(-3.32, 2.2, 13.9, 0.52, BRONZE, { n: 7, rows: 5 });
    sleeve([[1.7, 0, 11.5], [2.7, 0.2, 9.6], [2.5, 1.35, 8.3]], 0.82, 0.6); m.ball(2.45, 1.7, 8.1, 0.5, BRONZE, { n: 7, rows: 5 });
    m.rod([2.75, 1.85, 0.4], [2.75, 1.85, 4.4], 0.42, BRONZE, { n: 5, r1: 0.3 }); m.rod([2.75, 1.85, 4.2], [2.35, 1.85, 10.6], 0.24, BRONZE, { n: 6, r1: 0.14 }); m.detail(() => m.rod([2.35, 1.85, 10.4], [2.18, 1.85, 13], 0.12, BRONZE, { n: 4, r1: 0.02 }));
    // The lantern: roof, four bars, glass that burns.
    m.push().move(-3.34, 2.5, 10.7).rotZ(TAU / 8);
    m.box(-0.78, -0.78, 0, 0.78, 0.78, 0.3, INK); m.box(-0.62, -0.62, 0.3, 0.62, 0.62, 1.9, H.lamp('warm'));
    m.lathe(0, 0, [[1.12, 1.85], [0.4, 2.45], [0.4, 2.7]], INK, { n: 4, from: TAU / 8, to: TAU * 1.125 });
    m.detail(() => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(a * 0.66 - 0.1, b * 0.66 - 0.1, 0.2, a * 0.66 + 0.1, b * 0.66 + 0.1, 2, INK); m.push().move(0, 0, 2.9).rotX(TAU / 4).torus(0, 0, 0, 0.42, 0.1, INK, { n: 9, k: 4 }).pop(); });
    m.point('lamp', 0, 0, 1);
    m.pop();
}

function yard(m) {
    // Drill: beam with rope and rings over the sand, weights, a dummy of straw for the bayonet.
    drillFrame(m, 45.6, 75.6, YARD);
    weights(m, 41.4, 66.4, YARD, { turn: 0.94 });
    strawMan(m, 74.8, 57, YARD, { turn: -1 });
    // The post at the way out, whitewashed stones along the kerb.
    sentryBox(m, 73.6, 41.6, YARD, { turn: -1 });
    H.stoneRow(m, [[77.6, 50], [77.6, 77.4], [60, 77.4]], YARD);
    H.bench(m, 41.6, 38.4, YARD, { l: 9 });
    barrow(m, 36, 3.6, YARD, { turn: 0.02, load: M.paint('ink:5', { kind: 'masonry', surface: 'gravel' }) });
    H.manhole(m, 42, 52, YARD); H.gully(m, 34.6, 77, YARD);
    if (m.damaged) m.detail(() => { H.rubble(m, 71, 40, { z: YARD, r: 6, h: 2.6 }); H.rubble(m, 14, 77, { z: YARD, r: 3, h: 1.6 }); });
}
