// Barracks, radar tower, battle lab and cloning vats.
import { K, M, S, TAU, aircon, banner, brass, brick, chimney, climb, copper, cream, dish, drums, facing, finish, girdle, hall, iron, ironDark, lampPost, later, medal, oct, onion, sheet, speakers, spotlight, star, starOn, stone, stoneDark, stoneLight, tank, teamCloth, teamSwirl, teeth, transformer, vent, wallLamp } from './kit.mjs';

// ---------------------------------------------------------------- barracks
const bronze = M.paint('copper:3.7', { grain: 0.16 }), bronzeDark = M.paint('copper:2.7');
// Soldier in a greatcoat who raises a flag; x = where he looks, 27 high before scaling.
function statue(m, x, y, z, k, yaw) {
    const oval = (h, rx, ry, ox = 0) => Array.from({ length: 10 }, (_, i) => { const a = (TAU * (i + 0.5)) / 10; return [ox + rx * Math.cos(a), ry * Math.sin(a), h]; });
    m.push().move(x, y, z).rotZ(yaw).scale(k);
    m.rod([1.6, -2.2, 1], [0.5, -1.8, 9], 1.45, bronzeDark, { r1: 2, n: 7 }).rod([-1.6, 2.3, 1], [-0.4, 1.8, 9], 1.45, bronzeDark, { r1: 2, n: 7 });
    m.box(0, -3.5, 0, 5, -0.9, 2, bronzeDark, { bevel: 0.7 }).box(-3.2, 1, 0, 1.8, 3.6, 2, bronzeDark, { bevel: 0.7 });
    m.loft([oval(4.6, 4.8, 5.1, -0.7), oval(8.4, 3.9, 4.3, -0.4), oval(12.6, 2.7, 3.3), oval(17, 3.2, 4.2, 0.1), oval(19.6, 2.9, 4.7), oval(21.2, 1.9, 2.8), oval(22, 1.2, 1.3, 0.1)], bronze, { crease: 50 });
    m.ball(0.4, 0, 23.9, 1.95, bronze, { n: 9, rows: 6 });
    m.lathe(0.2, 0, [[2.1, 24.4], [2.55, 24.8], [2.6, 26.3], [2.2, 27], [0, 27.2]], bronzeDark, { n: 9 });
    m.rod([0, 4.4, 19.6], [2.7, 6.5, 22.4], 1.55, bronze, { r1: 1.35, n: 7 }).rod([2.7, 6.5, 22.4], [5.2, 5.3, 26.8], 1.35, bronze, { r1: 1.1, n: 7 }).ball(5.3, 5.2, 27.3, 1.35, bronze, { n: 7, rows: 4 });
    m.rod([0, -4.4, 19.6], [0.6, -6.1, 15.4], 1.55, bronze, { r1: 1.3, n: 7 }).rod([0.6, -6.1, 15.4], [3.6, -3, 14.4], 1.3, bronze, { r1: 1, n: 7 });
    m.detail(() => {
        m.push().scale(1, 1.2, 1).lathe(0, 0, [[2.75, 12], [3, 12.2], [3, 13.3], [2.75, 13.5]], bronzeDark, { n: 10, open: true, bottom: null }).pop();
        m.box(2.7, -0.8, 12, 3.4, 0.8, 13.6, brass);
        for (const s of [-1, 1]) { m.box(-1.2, s * 4.6 - 1, 20.2, 1.2, s * 4.6 + 1, 20.8, brass); m.box(-1.4, s * 2.2 - 0.3, 22.8, 1, s * 2.2 + 0.3, 25, bronzeDark); }
        m.extrude('x', [[-0.3, 13.6], [0.3, 13.6], [0.3, 20.4], [-0.3, 20.4]], 3, 3.5, bronzeDark);
        m.ball(2.5, 0, 23.6, 0.55, bronze, { n: 5, rows: 3 });
        star(m, 2.7, 0, 25.6, 1.1, brass, 0);
    });
    // Submachine gun across the chest
    m.beam([3.7, -5.2, 12.6], [3.7, 1.2, 16.4], 1.1, 1.5, bronzeDark).rod([3.7, 1.2, 16.4], [3.7, 5, 18.7], 0.5, bronzeDark, { n: 6 });
    m.push().move(3.7, -0.6, 14).rotY(TAU / 4).cyl(0, 0, -0.6, 0.6, 1.6, 1.6, bronzeDark, { n: 9 }).pop();
    m.rod([4.1, 5.3, 3], [6.4, 5.1, 45], 0.45, brass, { n: 6 });
    star(m, 6.5, 5.1, 46.4, 1.7, brass, 0);
    m.push().move(6.3, 5.1, 44).rotZ(Math.PI * 0.86).flag(0, 0, 0, 21, 12.4, starOn(teamCloth, 'gold:5', { r: 0.3 }), { steps: 8, depth: 1.8, waves: 1.3 }).pop();
    m.pop();
}

export function NAHAND(m) {
    const long = [5, 5, 75, 29], wing = [5, 29, 29, 75], plaster = M.bands(M.plaster('cream:4.5'), [[0, 12, brick], [12, 13, stone]]);
    const look = { mat: plaster, bay: 11.6, rows: 2, floor: 12.4, win: { w: 5.6, h: 7, z: 4.2 }, foot: 2.4, crown: 1.6, lit: 0.35, wide: 2.4, deep: 0.9 };
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.prism([[31, 31], [77, 31], [77, 77], [31, 77]], 3, 3.6, M.concrete('stone:4.9', { px: 8, py: 8, ties: false }), { taper: 0.99 });
    m.detail(() => { m.box(31, 31, 3.6, 77, 33, 3.8, S.house).box(31, 33, 3.6, 33, 77, 3.8, S.house); });

    m.group('house', 0.08);
    hall(m, long, 3, 29, { ...look, blind: { '+y': [0, 1, 4], '-y': [103], '+x': [100, 101] }, sides: ['+x', '-x', '+y', '-y'] });
    hall(m, wing, 3, 29, { ...look, blind: { '+x': [2], '+y': true }, sides: ['+x', '-x', '+y'] });
    m.gable(5, 5, 75, 29, 29, 10, 'x', sheet, plaster, 1.8, 1.4);
    m.gable(5, 16, 29, 75, 29, 10, 'y', sheet, plaster, 1.8, 1.4);
    m.detail(() => {
        for (let x = 9; x < 75; x += 6) for (const s of [-1, 1]) if (s < 0 || x > 27) m.beam([x, 17 + s * 13.6, 28.9], [x, 17, 40.6], 0.7, 0.7, sheet);
        for (let y = 33; y < 75; y += 6) for (const s of [-1, 1]) m.beam([17 + s * 13.6, y, 28.9], [17, y, 40.6], 0.7, 0.7, sheet);
        for (const [a, b] of [[[3.6, 3.2, 28.6], [76.6, 3.2, 28.6]], [[30.8, 30.8, 28.6], [66, 30.8, 28.6]], [[30.8, 32, 28.6], [30.8, 66, 28.6]], [[3.2, 3.6, 28.6], [3.2, 76, 28.6]]]) K.gutter(m, a, b, S.pipeDark);
    });
    m.box(13, 16, 39.6, 76.4, 18, 41.6, S.house).box(16, 18, 39.6, 18, 76.4, 41.6, S.house);
    // Dormers towards the square, brick chimneys behind the ridge
    for (const x of [38, 52]) { m.box(x - 3, 20, 33, x + 3, 28, 37, S.cream, { side: S.steelDark }); m.gable(x - 3, 20, x + 3, 28, 37, 2.6, 'y', S.house, S.cream, 0.7, 0.7); K.window(m, '+y', x - 1.8, 28, 33.6, 3.6, 3, { bars: [2, 1], sill: false }); }
    for (const [x, y] of [[34, 11], [60, 11], [11, 58]]) { m.box(x - 2.2, y - 2.2, 31, x + 2.2, y + 2.2, 44, brick, { top: stoneDark }); m.box(x - 2.8, y - 2.8, 43, x + 2.8, y + 2.8, 44.4, stone); m.detail(() => { for (const s of [-1, 1]) m.cyl(x + s, y, 44.4, 46.4, 0.8, 0.8, M.paint('terracotta:3.4'), { n: 6, top: S.dark }); }); }
    // Gate towers at the ends of both wings
    for (const [x, y] of [[74, 28], [28, 74]]) {
        m.box(x - 5, y - 5, 3, x + 4, y + 4, 34, stone, { bevel: 0.6 });
        m.box(x - 6, y - 6, 31.6, x + 5, y + 5, 34, stoneLight, { bevel: 0.7 });
        m.prism([[x - 5, y - 5], [x + 4, y - 5], [x + 4, y + 4], [x - 5, y + 4]], 34, 42, S.house, { taper: 0.1 });
        star(m, x - 0.5, y - 0.5, 45.4, 2.8, brass);
        medal(m, x > 60 ? '+y' : '+x', x > 60 ? x - 0.5 : x + 4, x > 60 ? y + 4 : y - 0.5, 25, 3);
    }
    // Entrances: porch, steps, canopy
    for (const [side, x, y] of [['+y', 57, 29], ['+x', 29, 58]]) facing(m, side, x, y, 3, () => {
        m.box(-7, 0, 0, -4.6, 3, 14, stone, { bevel: 0.4 }).box(4.6, 0, 0, 7, 3, 14, stone, { bevel: 0.4 }).box(-8, 0, 14, 8, 4.4, 16.4, S.house, { bevel: 0.6 });
        m.box(-4.6, 0, 0, 4.6, 0.8, 14, S.wood);
        m.detail(() => { for (const a of [-4, 0.4]) m.box(a, 0.8, 1, a + 3.6, 1.2, 12, S.timber); m.box(-0.8, 1, 5.4, -0.3, 1.7, 6.4, brass).box(0.3, 1, 5.4, 0.8, 1.7, 6.4, brass); });
        m.box(-6, 0, 0, 6, 5.6, 1, stoneDark, { bevel: 0.4 });
        m.extrude('y', Array.from({ length: 10 }, (_, i) => { const a = TAU / 4 + (i * Math.PI) / 5, q = i & 1 ? 1 : 2.4; return [q * Math.cos(a), 18.2 + q * Math.sin(a)]; }), 0, 1.2, brass);
        later(m, 'door', 0, 6, 0);
    });
    // Back: doors, pipes, ladder, coal hatch
    K.door(m, '-y', 41.2, 5, 3, 5, 10);
    K.door(m, '-x', 5, 49, 3, 5, 10);
    m.detail(() => { for (const [side, x, y] of [['-y', 5.8, 5], ['-y', 52, 5], ['-x', 5, 28], ['-x', 5, 74]]) K.downpipe(m, side, x, y, 3, 28, S.pipeDark); K.fusebox(m, '-y', 48, 5, 6, 4, 5); });
    climb(m, '-y', 29, 5, 3, 30, { cage: false });
    m.push().move(14, 2.4, 3).extrude('x', [[2.4, 0], [2.4, 5], [-0.2, 2.2], [-0.2, 0]], 0, 7, S.steelDark).pop();

    m.group('statue', 0.36);
    for (const [r, z0, z1] of [[17.4, 3.6, 5.4], [14.8, 5.4, 7.2]]) m.box(56 - r, 56 - r, z0, 56 + r, 56 + r, z1, stoneDark, { bevel: 0.4 });
    const granite = M.concrete('brick:2.5', { px: 9, py: 7, ties: false });
    m.prism([[45, 45], [67, 45], [67, 67], [45, 67]], 7.2, 25, granite, { taper: 0.84 });
    m.box(45.4, 45.4, 25, 66.6, 66.6, 28, stoneLight, { bevel: 0.8 });
    for (const [side, x, y] of [['+x', 66.4, 56], ['+y', 56, 66.4], ['-x', 45.6, 56], ['-y', 56, 45.6]]) facing(m, side, x, y, 16, () => { m.box(-5.4, -1, -4.4, 5.4, 0, 4.6, brass); m.extrude('y', Array.from({ length: 10 }, (_, i) => { const a = TAU / 4 + (i * Math.PI) / 5, q = i & 1 ? 1.5 : 3.6; return [q * Math.cos(a), q * Math.sin(a)]; }), 0, 0.7, S.houseLight); });
    statue(m, 56, 56, 28, 2, TAU / 8);

    m.group('yard', 0.6);
    // Sentry box with slanted stripes
    const stripes = M.hazard({ a: 'white:5.4', b: 'red:3.6', pitch: 6, kind: 'wood' });
    m.box(70.4, 38, 3, 76, 43.6, 14, stripes, { side: M.fields(stripes, [[0.2, 0, 0.8, 0.84, S.dark]]) });
    m.prism([[69.6, 37.2], [76.8, 37.2], [76.8, 44.4], [69.6, 44.4]], 14, 17.6, S.house, { taper: 0.1 });
    lampPost(m, 74, 74, 3.6, 17, S.pipeDark, { side: '-x' });
    lampPost(m, 34, 36, 3.6, 17, S.pipeDark, { side: '+y' });
    m.rod([36, 74, 3.6], [36, 74, 25], 0.7, S.pipeDark, { n: 6 });
    speakers(m, 36, 74, 22.4, [0.3, 2.4, 4.5], 1.9);
    for (const [x, y] of [[34, 48], [34, 60]]) m.detail(() => m.box(x, y, 5.2, x + 3, y + 8, 6, S.timber).box(x + 0.4, y + 0.8, 3.6, x + 2.6, y + 1.6, 5.2, iron).box(x + 0.4, y + 6.4, 3.6, x + 2.6, y + 7.2, 5.2, iron));
    K.crate(m, 64, 34, 3.6, 5, 5, 4.6);
    finish(m, { fire: [[66, 27, 32], [24, 66, 30]], holes: [[66, 24, 33, 10], [24, 64, 26, 10], [8, 14, 26, 7], [60, 60, 22, 6]] });
}

// ---------------------------------------------------------------- radar tower
export function NARADR(m) {
    const box = [6, 6, 74, 74], cx = 38, cy = 38;
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.group('hall', 0.08);
    hall(m, box, 3, 19, { bay: 13.6, win: { w: 7, h: 6.4, z: 5 }, blind: { '+y': [3], '-x': [2], '-y': [1], '+x': [0] }, lit: 0.4, crown: 2.8 });
    K.parapet(m, 6, 6, 74, 74, 19, 2, 2, stone);
    for (const [a, b] of [[[9, 73], [71, 73]], [[73, 9], [73, 71]], [[9, 7], [71, 7]], [[7, 9], [7, 71]]]) teeth(m, a, b, 21, { gap: 10.4 });
    K.door(m, '+y', 57.6, 74, 3, 6.4, 10.6);
    banner(m, '+y', 47, 75.4, 18.6, 6, 13);
    K.shutter(m, '+x', 74, 9.6, 3, 9.4, 11, sheet);
    K.door(m, '-x', 6, 44, 3, 5, 10);
    climb(m, '-y', 28, 6, 3, 21, { cage: false });
    m.detail(() => { K.downpipe(m, '-y', 47, 6, 3, 19, S.pipeDark); K.downpipe(m, '-x', 6, 20, 3, 19, S.pipeDark); K.fusebox(m, '-x', 6, 52, 5, 6, 7); K.tray(m, [[4.8, 55, 12], [4.8, 55, 18]], 2.4); });

    m.group('tower', 0.28);
    m.prism(oct(cx, cy, 24), 19, 30, M.bands(stone, [[2.4, 6.4, S.house]]), { taper: 0.84, top: stoneDark });
    m.prism(oct(cx, cy, 15), 30, 45, M.bands(brick, [[-3, 0, stone]]), { taper: 0.86 });
    for (let i = 0; i < 8; i++) {
        const a = (TAU * i) / 8, P = (r, z) => [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
        m.beam(P(20.6, 25), P(13.4, 45), 2.6, 2.6, stoneLight);
        if (i % 2) continue;
        m.push().move(cx, cy, 0).rotZ(a).box(21.8, -2, 19, 25, 2, 28.6, stoneLight, { bevel: 0.8 }).pop();
    }
    // Look-out with slanted panes all around
    const glazed = M.glass('glass:3.2', { px: 6, py: 9, frame: 'steel:2.2', lit: 0.3 });
    m.prism(oct(cx, cy, 17), 45, 47.4, stone, { taper: 1.04, bevel: 0 });
    m.prism(oct(cx, cy, 15.4), 47.4, 54, glazed, { taper: 1.12 });
    m.prism(oct(cx, cy, 19.4), 54, 57, S.house, { taper: 0.92, top: ironDark, bevel: 0.6 });
    m.detail(() => {
        for (let i = 0; i < 8; i++) { const a = (TAU * (i + 0.5)) / 8, P = (r, z) => [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; m.beam(P(15.6, 47.2), P(17.4, 54), 1.1, 1.1, S.cream); }
        K.rail(m, Array.from({ length: 9 }, (_, i) => [cx + 19.4 * Math.cos((TAU * (i + 0.5)) / 8), cy + 19.4 * Math.sin((TAU * (i + 0.5)) / 8)]), 30, 3.6, S.yellow, { gap: 8 });
        for (let i = 0; i < 4; i++) spotlight(m, cx + 18 * Math.cos((TAU * i) / 4 + 0.4), cy + 18 * Math.sin((TAU * i) / 4 + 0.4), 57, [Math.cos((TAU * i) / 4 + 0.4), Math.sin((TAU * i) / 4 + 0.4), -0.5], 1.2);
    });

    // The turning head: machine house on a slewing ring, dish with ribs, counterweights
    m.part('dish', { pivot: [cx, cy, 57] });
    m.cyl(cx, cy, 57, 59.4, 9.6, 9, S.gun, { n: 16 });
    m.push().move(cx, cy, 59.4).rotZ(0.6);
    m.box(-9, -6, 0, 5, 6, 8, cream, { bevel: 0.9 });
    m.box(-15.4, -5, 1.6, -9, 5, 8.6, S.house, { bevel: 0.9 });
    m.detail(() => { m.box(-15.8, -3.6, 2.8, -15.3, 3.6, 7.4, S.louvreDark); K.hatch(m, -7, -3, 8, 5, 5, S.steel); m.box(-4, 6, 1.4, 1, 6.5, 6.4, S.louvre).box(-4, -6.5, 1.4, 1, -6, 6.4, S.louvre); });
    for (const s of [-1, 1]) m.extrude('y', [[-1, 0], [5, 0], [6, 15], [2, 15]], s * 7 - 1, s * 7 + 1, iron, { bevel: 0.3 });
    m.rod([4, -9, 14], [4, 9, 14], 1.7, S.steelDark, { n: 8 });
    m.push().move(5.4, 0, 14).rotY(TAU / 4 - 0.5);
    const R = 22.5, bowl = (q) => [R * q, R * 0.38 * q * q], skin = M.steel('cream:4.6', { px: 9, py: 8, rivets: false }), face = M.steel('cream:5.4', { px: 8, py: 7, rivets: false, seam: 0.72 });
    m.lathe(0, 0, [0, 0.35, 0.7, 1].map(bowl), skin, { n: 20, smooth: true, open: true });
    m.lathe(0, 0, [[R, bowl(1)[1]], [R + 0.7, bowl(1)[1] + 0.8], [R - 0.5, bowl(1)[1] + 0.9], ...[0.84, 0.6, 0.3, 0].map((q) => { const [a, b] = bowl(q); return [a, b + 0.9]; })], face, { n: 20, smooth: true, open: true, bottom: null, bands: [S.house, S.house, S.house, face, face, face] });
    m.detail(() => {
        for (let i = 0; i < 10; i++) { const a = (TAU * i) / 10, P = (q, up) => { const [r, z] = bowl(q); return [r * Math.cos(a), r * Math.sin(a), z - up]; }; m.beam(P(0.16, 1.6), P(0.6, 1), 0.7, 1.4, iron); m.beam(P(0.6, 1), P(0.96, 0.6), 0.6, 1.1, iron); }
        m.torus(0, 0, bowl(0.6)[1] - 1.2, R * 0.6, 0.6, iron, { n: 20, k: 4 });
    });
    for (let i = 0; i < 3; i++) { const a = (TAU * i) / 3; m.rod([R * 0.72 * Math.cos(a), R * 0.72 * Math.sin(a), bowl(0.72)[1]], [0, 0, 18], 0.55, S.pipeDark, { n: 5 }); }
    m.lathe(0, 0, [[1, 14.4], [2.2, 15.4], [2.2, 18], [1, 19]], S.house, { n: 8 });
    m.ball(0, 0, 19.6, 0.9, S.red, { n: 6, rows: 4 });
    m.pop().pop();
    m.anim('NARADR_A', { kind: 'spin', part: 'dish', axis: [0, 0, 1], turnsPerSecond: 0.12 });

    m.group('roof', 0.6);
    K.antenna(m, 67, 13, 19, 36, { guys: 6, bars: 3 });
    K.antenna(m, 13, 67, 19, 30, { guys: 6, bars: 3 });
    dish(m, 65, 64, 26, 5, 0.9, 0.6, S.steel, S.cream);
    m.cyl(65, 64, 19, 25, 1.5, 1, iron, { n: 7 });
    aircon(m, 56, 9, 19, 9, 7, 5, { turn: 'cooler' });
    m.anim('cooler', { kind: 'spin', part: 'cooler', axis: [0, 0, 1], turnsPerSecond: 1 });
    transformer(m, 9, 9, 19, 8, 8, 6);
    vent(m, 24, 67, 19, 1.8, 4.6);
    m.rod([68, 48, 19], [68, 48, 33], 0.7, S.pipeDark, { n: 6 });
    speakers(m, 68, 48, 31, [0, 1.6, 4.7], 1.9);
    m.detail(() => m.cable([13, 67, 43], [cx - 13, cy + 13, 52], 3, 0.35, S.black, { sway: 0.4 }).cable([67, 13, 47], [cx + 14, cy - 12, 54], 3, 0.35, S.black, { sway: 0.4 }));

    m.group('yard', 0.7);
    wallLamp(m, '+y', 60.8, 74, 16.6);
    lampPost(m, 76, 76, 3, 15, S.pipeDark, { side: '-x', reach: 3 });
    finish(m, { fire: [[62, 66, 20], [44, 54, 32]], holes: [[64, 72, 14, 10], [48, 52, 38, 9], [12, 8, 14, 7]] });
}

// ---------------------------------------------------------------- battle lab
const patina = M.paint('copper:4.4', { grain: 0.14 }), seamed = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    patina.shade(o, s, t, w, h, X, Y, Z, seed);
    const u = M.mod(s, w / 18), v = M.mod(t, 6);
    if (u < o.px) { M.mul(o, 0.6); M.wear(o, 0.9); }
    else if (u < o.px * 2) M.mul(o, 1.14);
    else if (v < o.px) { M.mul(o, 0.8); M.wear(o, 0.7); }
});
// Round tower with arcade, cornice and onion dome.
function cornerTower(m, x, y, h, cap, n = 10) {
    m.prism(oct(x, y, 11), 4, 14, stoneDark, { taper: 0.93, bevel: 0.6 });
    m.lathe(x, y, [[9.4, 14], [9, h - 9]], M.bands(brick, [[0, 1.4, stone], [h * 0.46, h * 0.46 + 3, S.house], [-1.4, 0, stone]]), { n, open: true, bottom: null });
    m.lathe(x, y, [[9, h - 9], [10.6, h - 7.2], [9.2, h - 4.8], [9.2, h - 1.6], [11, h], [11, h + 1.4], [6.8, h + 2.4]], stoneLight, { n, open: true, bottom: null });
    m.detail(() => {
        for (let i = 0; i < 8; i++) { const a = (TAU * (i + 0.5)) / 8; if (Math.cos(a) * (60 - x) + Math.sin(a) * (60 - y) > 25) continue; m.push().move(x, y, 0).rotZ(a); m.extrude('x', [[-1.5, h - 24], [1.5, h - 24], [1.5, h - 14.6], [0, h - 12.6], [-1.5, h - 14.6]], 8.7, 9.5, S.glassDark, { end: i % 3 ? S.glassDark : S.warm }); m.box(8.6, -2, h - 25, 10.2, 2, h - 24, stoneLight); m.pop(); }
    });
    onion(m, x, y, h + 1.6, 10, 25, cap, { n: 10, tip: brass });
}
export function NATECH(m) {
    const box = [20, 20, 100, 100];
    m.group('base');
    m.box(3, 3, 0, 117, 117, 4, stoneDark, { bevel: 0.8 });
    m.box(9, 9, 4, 111, 111, 9, stone, { bevel: 0.8 });

    m.group('hall', 0.07);
    hall(m, box, 9, 50, { bay: 13.4, rows: 2, floor: 18, win: { w: 6, h: 10.4, z: 6.4 }, blind: { '+y': [2, 3], '+x': [2, 3], '-x': [1, 4], '-y': [0, 5] }, lit: 0.42, crown: 5 });
    girdle(m, box, 25.6, 3, 0.9, S.house);
    K.parapet(m, 20, 20, 100, 100, 50, 2.4, 2, stoneLight);
    m.detail(() => { for (const [a, b] of [[[33, 99], [87, 99]], [[99, 33], [99, 87]], [[33, 21], [87, 21]], [[21, 33], [21, 87]]]) teeth(m, a, b, 52.4, { gap: 9 }); });
    // Porches with stairs, columns and a gable of rounded arches
    for (const [side, x, y] of [['+y', 60, 100], ['+x', 100, 60]]) facing(m, side, x, y, 9, () => {
        m.box(-14, 0, 0, 14, 6, 27, stone, { bevel: 0.6 });
        m.detail(() => { for (const a of [-11, 7.4]) m.lathe(a + 1.8, 8.4, [[2.5, 0], [2.5, 1.4], [1.7, 2], [1.5, 20], [2.4, 21.4], [2.4, 23]], stoneLight, { n: 8 }); });
        m.box(-14, 5, 23, 14, 11, 27, stoneLight, { bevel: 0.7 });
        m.extrude('y', [[-14, 27], [14, 27], [11, 33], [6, 38], [0, 42], [-6, 38], [-11, 33]], 0, 10, S.house, { end: M.plaster('cream:5') });
        m.extrude('y', Array.from({ length: 10 }, (_, i) => { const a = TAU / 4 + (i * Math.PI) / 5, q = i & 1 ? 1.9 : 4.6; return [q * Math.cos(a), 32.6 + q * Math.sin(a)]; }), 10, 11, S.house);
        m.box(-6, 5.8, 0, 6, 6.6, 18, S.wood);
        m.detail(() => { for (const a of [-5.4, 0.4]) { m.box(a, 6.6, 1.4, a + 5, 7.1, 16.4, S.timber); for (const z of [4, 9, 14]) m.box(a + 0.5, 7.1, z, a + 4.5, 7.4, z + 0.8, iron); } m.box(-7.4, 5.9, 0, -6, 7.4, 19.4, stoneLight).box(6, 5.9, 0, 7.4, 7.4, 19.4, stoneLight).box(-7.4, 5.9, 18, 7.4, 7.6, 19.6, stoneLight); });
        for (let i = 0; i < 5; i++) m.box(-13 + i * 0.2, 11 + i * 1.7, -9, 13 - i * 0.2, 12.7 + i * 1.7, -1.4 - i * 1.8, stoneLight);
        for (const s of [-1, 1]) { m.box(s * 13 - 1.4, 11, -9, s * 13 + 1.4, 19, 1, stoneLight, { bevel: 0.6 }); m.detail(() => m.ball(s * 13, 17, 2.2, 1.7, brass, { n: 7, rows: 4 })); }
        later(m, 'door', 0, 20, -9);
        later(m, 'lamp', 0, 9, 20);
    });
    for (const [side, x, y] of [['+y', 32.8, 101], ['+y', 87.2, 101], ['+x', 101, 32.8], ['+x', 101, 87.2]]) banner(m, side, x, y, 46, 7, 22);

    m.group('corner', 0.28);
    for (const [x, y] of [[20, 20], [100, 20], [20, 100], [100, 100]]) cornerTower(m, x, y, 58, teamSwirl(7, 0.07));

    m.group('dome', 0.46);
    m.prism(oct(60, 60, 33, 12), 50, 56, stoneLight, { taper: 0.97, bevel: 0.6 });
    // Drum with a ring of lit windows between half columns
    m.lathe(60, 60, [[25.4, 56], [25.4, 74]], M.plaster('cream:4.8'), { n: 20, open: true, bottom: null });
    for (let i = 0; i < 12; i++) {
        const a = (TAU * (i + 0.5)) / 12;
        m.push().move(60, 60, 0).rotZ(a);
        m.extrude('x', [[-3, 58], [3, 58], [3, 67], [1.8, 69.6], [0, 70.8], [-1.8, 69.6], [-3, 67]], 24.6, 25.7, M.glass('glass:2.8', { px: 3, py: 4, frame: 'cream:5', lit: 0.6 }));
        m.pop().push().move(60, 60, 0).rotZ((TAU * i) / 12).box(24.8, -1.3, 56, 27.4, 1.3, 73, stoneLight).pop();
        m.detail(() => m.push().move(60, 60, 0).rotZ(a).box(24.8, -3.6, 57, 27, 3.6, 58, stoneLight).pop());
    }
    m.lathe(60, 60, [[25.4, 73], [28.6, 74.6], [28.6, 77], [26, 78], [21, 78]], stoneLight, { n: 20, open: true, bottom: null, bands: [stoneLight, S.house, stoneLight, stoneLight] });
    onion(m, 60, 60, 77.4, 28, 60, seamed, { n: 20, tip: brass });
    star(m, 60, 60, 153, 5, brass);

    // The working side: vents, coolers, tanks and cables at the back
    m.group('works', 0.6);
    K.duct(m, [[31, 14, 9], [31, 14, 40], [31, 20, 40]], 5, 5, S.steelLight);
    K.duct(m, [[14, 72, 9], [14, 72, 34], [20, 72, 34]], 5, 5, S.steelLight);
    aircon(m, 40, 10.4, 9, 11, 8.4, 6.4, { turn: 'cooler0' });
    aircon(m, 54, 10.4, 9, 11, 8.4, 6.4, { turn: 'cooler1' });
    m.anim('coolers', { kind: 'spin', part: 'cooler0', axis: [0, 0, 1], turnsPerSecond: 1.1 }).anim('coolers1', { kind: 'spin', part: 'cooler1', axis: [0, 0, 1], turnsPerSecond: 0.9 });
    m.detail(() => { tank(m, 78, 14.4, 9, 4.6, 16, S.steelLight, S.house, { n: 12, ladder: null }); tank(m, 88, 14.4, 9, 3.6, 13, S.cream, S.cream, { n: 10, ladder: null }); });
    K.run(m, [[78, 14.4, 26], [78, 14.4, 30], [78, 20, 30]], 1.2, copper);
    K.run(m, [[14, 34, 13], [14, 62, 13]], 1.6, copper);
    K.run(m, [[14, 34, 13], [14, 34, 19], [20, 34, 19]], 1.6, copper);
    K.valve(m, 14, 48, 13, 1.7, [-1, 0, 0]);
    K.door(m, '-x', 20, 57.4, 9, 5.4, 10.4);
    K.stairs(m, 9.4, 56, 4, 9, 8, '-x', stoneDark);
    climb(m, '-y', 66, 20, 9, 52);
    K.fusebox(m, '-x', 20, 82, 12, 6, 8);
    K.tray(m, [[18.8, 85, 20], [18.8, 85, 46]], 2.6);
    K.antenna(m, 87, 33, 50, 24, { bars: 3 });
    dish(m, 33, 87, 58, 6, 2.4, 0.7, S.steel, S.cream);
    m.cyl(33, 87, 50, 57.4, 1.4, 1, iron, { n: 6 });
    lampPost(m, 113, 113, 4, 18, S.pipeDark, { side: '-x' });
    lampPost(m, 113, 22, 4, 18, S.pipeDark, { side: '-x' });
    lampPost(m, 22, 113, 4, 18, S.pipeDark, { side: '-y' });
    finish(m, { fire: [[96, 84, 52], [42, 98, 40], [72, 72, 92]], holes: [[94, 90, 42, 12], [42, 100, 32, 10], [76, 74, 96, 12], [22, 60, 40, 9]] });
}

// ---------------------------------------------------------------- cloning vats
const VATS = [[24, 57], [59, 57], [59, 22]];
const fluid = { ...M.make((o, s, t, w, h) => { const q = t / h; o.index = M.GLOW.acid; if (q < 0.1 || M.mod(s * 1.3 + t * 0.5, 9) < 1) o.index = M.LAMP.green; }), cut: true, edge: 0, casts: false };
// Shine of the glass: slanted streaks with nothing between them.
const gleam = M.make((o, s, t) => { const u = M.mod(s + t * 0.4, 17); o.index = u < 1 || (u > 2 && u < 2.6) ? M.LAMP.white : 0; }, { cut: true, edge: 0, casts: false });
// Sleeper floating in a vat: arms and legs hang, the head is bent.
function sleeper(m, k) {
    const skin = M.paint('skin:4.6', { casts: false }), low = M.paint('skin:3.6', { casts: false });
    m.rod([0, 0, 4], [0.3, 0, 11.4], 1.9, skin, { r1: 2.7, n: 7 });
    m.ball(0.9, 0, 14.6, 1.8, skin, { n: 7, rows: 5 });
    for (const s of [-1, 1]) {
        m.rod([0.2, s * 2.7, 10.8], [1.2, s * 3.8, 6.4], 0.95, low, { n: 5 }).rod([1.2, s * 3.8, 6.4], [2.6, s * 3, 3], 0.8, low, { n: 5 });
        m.rod([0, s * 1.1, 4.4], [1.6, s * 1.6, -1.6], 1.3, low, { n: 5 }).rod([1.6, s * 1.6, -1.6], [-0.6 + k * 0.4, s * 1.4, -7.4], 1, low, { n: 5 });
    }
    m.detail(() => { m.pipe([[2.4, 0, 14.4], [4.2, 0, 15], [3, 0, 21]], 0.45, S.black, { n: 4 }); m.box(1.8, -0.9, 13.4, 3, 0.9, 14.9, S.black); });
}
export function NACLON(m) {
    const house = [8, 8, 43, 41];
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.box(5, 5, 3, 72, 72, 11, M.bands(iron, [[2.4, 5.4, S.house]]), { top: M.steel('gun:4', { px: 11, py: 11 }), bevel: 0.8 });
    m.detail(() => { K.rail(m, [[43.6, 41.6], [43.6, 43]], 11, 4, S.yellow); K.rail(m, [[34, 71], [7, 71]], 11, 4, S.yellow, { gap: 8 }); K.rail(m, [[46, 71], [71, 71], [71, 7]], 11, 4, S.yellow, { gap: 8 }); K.stairs(m, 36, 72, 3, 11, 8, '+y', S.grille); });

    m.group('house', 0.1);
    hall(m, house, 11, 42, { bay: 11.4, rows: 2, floor: 13, win: { w: 5.4, h: 6.6, z: 5 }, blind: { '+y': [1], '+x': [1] }, lit: 0.5, crown: 3 });
    girdle(m, house, 25.2, 2, 0.8, S.house);
    K.parapet(m, 8, 8, 43, 41, 42, 2.4, 1.8, stoneLight);
    K.door(m, '+y', 22.6, 41, 11, 5.4, 10);
    K.door(m, '+x', 43, 21.8, 11, 5.4, 10);
    climb(m, '-x', 8, 14, 11, 44);
    K.fusebox(m, '-y', 28, 8, 14, 6, 8);
    m.detail(() => { K.downpipe(m, '-y', 19.6, 8, 11, 42, S.pipeDark); K.downpipe(m, '-x', 8, 30, 11, 42, S.pipeDark); });
    aircon(m, 11, 11, 42, 10, 8, 5.4, { turn: 'cooler0' });
    m.anim('cooler', { kind: 'spin', part: 'cooler0', axis: [0, 0, 1], turnsPerSecond: 1.1 });
    vent(m, 28, 14, 42, 2, 5);
    vent(m, 35, 14, 42, 2, 5);
    chimney(m, 13, 34, 42, 68, 3.6, { mat: iron, rings: 1, hoops: 2, n: 10 });
    m.box(24, 24, 42, 38, 36, 49, sheet, { top: S.house, bevel: 0.6 });

    m.group('vats', 0.36);
    for (const [x, y] of VATS) {
        m.lathe(x, y, [[13.4, 11], [13.4, 13.4], [12, 15], [12, 18.6], [11, 19.4], [10.2, 19.4]], ironDark, { n: 16, bands: [stoneDark, ironDark, iron, ironDark, S.steelLight], open: true, bottom: null });
        m.poly(oct(x, y, 10.6, 16).map(([a, b]) => [a, b, 19.2]), [0, 0, 1], M.light('green'));
        m.lathe(x, y, [[10.4, 51.4], [12, 52.4], [12, 58], [9, 62], [5, 64], [5, 66.6]], S.house, { n: 16, bands: [ironDark, ironDark, S.house, S.house, ironDark], top: ironDark });
        m.poly(oct(x, y, 10.6, 16).map(([a, b]) => [a, b, 51.6]), [0, 0, -1], ironDark);
        m.oneSided(() => m.lathe(x, y, [[10.2, 51.6], [10.2, 19.2]], fluid, { n: 16, open: true, bottom: null }));
        m.oneSided(() => m.lathe(x, y, [[10.6, 19.2], [10.6, 51.6]], gleam, { n: 16, open: true, bottom: null }));
        for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6 + 0.26; m.push().move(x, y, 0).rotZ(a).box(10.4, -0.7, 18.6, 11.8, 0.7, 52.6, iron).pop(); }
        m.detail(() => { for (const z of [30, 41]) m.lathe(x, y, [[10.7, z], [11.7, z], [11.7, z + 0.9], [10.7, z + 0.9]], iron, { n: 16, open: true, bottom: null }); for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8; m.box(x + 11.4 * Math.cos(a) - 0.5, y + 11.4 * Math.sin(a) - 0.5, 57.4, x + 11.4 * Math.cos(a) + 0.5, y + 11.4 * Math.sin(a) + 0.5, 58.8, S.pipe); } });
    }
    const home = m.now;
    VATS.forEach(([x, y], i) => {
        m.now = home;
        m.part(`clone${i}`, { pivot: [x, y, 34], casts: false });
        m.push().move(x, y, 31).rotZ(TAU / 8 + i * 0.5).rotY(0.08);
        sleeper(m, i);
        m.pop();
        m.anim(i ? `NACLON_A${i}` : 'NACLON_A', { kind: 'slide', part: `clone${i}`, way: [0, 0, 3], seconds: 4 + i });
    });
    m.now = home;
    K.run(m, [[24, 57, 66], [24, 57, 72], [59, 57, 72], [59, 22, 72], [59, 22, 66]], 1.9, copper, { gap: 14 });
    K.run(m, [[59, 57, 66], [59, 57, 72]], 1.9, copper);
    K.run(m, [[31, 30, 49], [31, 30, 56], [31, 57, 72]], 1.6, S.pipe, { gap: 60 });
    K.valve(m, 42, 57, 72, 1.8);
    for (const [x, y] of [[24, 43.4], [45.4, 22]]) K.run(m, x < 40 ? [[x, 41, 16], [x, 45, 16]] : [[43, y, 16], [47, y, 16]], 2.2, S.pipeDark, { gap: 9 });

    m.group('yard', 0.7);
    tank(m, 41.6, 68, 11, 3.6, 13, S.steelLight, S.steelLight, { n: 10, ladder: null });
    m.box(63, 36, 11, 70, 43.4, 18, iron, { bevel: 0.6, side: M.fields(iron, [[0.12, 0.3, 0.88, 0.86, S.glassDark]]) });
    m.detail(() => { for (let i = 0; i < 4; i++) m.box(70, 36.6 + i * 1.6, 12.4, 70.4, 37.6 + i * 1.6, 13.4, [S.red, S.green, S.amber, S.green][i]); drums(m, 68, 68.6, 11, [[0, 0, S.olive], [-4.4, 0.4, S.house]]); });
    wallLamp(m, '+y', 25.3, 41, 23.4);
    wallLamp(m, '+x', 43, 24.5, 23.4);
    finish(m, { fire: [[38, 36, 44], [70, 70, 14]], holes: [[42, 40, 34, 10], [70, 70, 12, 8], [12, 10, 34, 7]] });
}
