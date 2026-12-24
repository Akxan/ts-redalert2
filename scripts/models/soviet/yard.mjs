// Construction yard.
import { K, M, S, aircon, arched, banner, brass, brick, chimney, climb, copper, crane, drums, facing, finish, girdle, hall, heap, iron, lampPost, later, medal, saw, sheet, speakers, star, stone, stoneDark, stoneLight, tank, vent, wallLamp } from './kit.mjs';

const glazed = M.glass('glass:3.2', { px: 6.6, py: 10, frame: 'steel:2.2', lit: 0.45 });
// Stack of steel beams on wooden bearers, along y.
function girders(m, x, y, z, len, rows = 3) {
    m.box(x - 1, y + 3, z, x + rows * 3.4, y + 5, z + 1.2, S.wood).box(x - 1, y + len - 5, z, x + rows * 3.4, y + len - 3, z + 1.2, S.wood);
    for (let k = 0; k < rows; k++) for (let i = 0; i < rows - k; i++) { const a = x + i * 3.4 + k * 1.7, b = z + 1.2 + k * 3; m.box(a, y, b, a + 2.8, y + len, b + 0.8, S.house).box(a, y, b + 2, a + 2.8, y + len, b + 2.8, S.house).box(a + 1, y + 0.2, b + 0.8, a + 1.8, y + len - 0.2, b + 2, S.steelDark); }
    return m;
}
export function NACNST(m) {
    const works = [8, 8, 92, 88], tower = [106, 10, 142, 46], shop = [8, 118, 56, 151], cx = 112, cy = 104;
    m.group('base');
    K.plinth(m, 2, 2, 158, 158, 3);
    m.detail(() => {
        m.box(97, 56, 3, 98.4, 156, 3.3, S.hazard).box(98.4, 56, 3, 156, 57.4, 3.3, S.hazard);
        for (const [x, y] of [[146, 88], [104, 150], [64, 97]]) m.box(x, y, 3, x + 6, y + 3, 3.25, S.grille);
        for (let x = 59; x < 95; x += 5) m.box(x, 127, 3, x + 2, 142, 3.3, S.wood);
        for (const y of [129, 139]) m.box(56, y, 3, 95, y + 1, 3.9, S.steel);
    });

    m.group('works', 0.06);
    hall(m, works, 3, 35, { bay: 16, win: { w: 9, h: 13, z: 9 }, blind: { '+x': [2], '-x': [1], '-y': [4] }, lit: 0.42, crown: 4, wide: 3.6 });
    girdle(m, works, 27.6, 2.6, 0.8, S.house);
    saw(m, 'y', 8, 92, 8, 88, 35, 14, 4, { team: [0, 2] });
    // Portal between striped buttresses
    facing(m, '+x', 92, 48, 3, () => {
        for (const s of [-1, 1]) m.box(s * 10.4 - 2.2, 0, 5, s * 10.4 + 2.2, 5, 27, stone, { bevel: 0.6 }).box(s * 10.4 - 2.4, 0, 0, s * 10.4 + 2.4, 5.4, 5, S.hazard);
        m.box(-13, 0, 21.4, 13, 6.4, 27.4, S.house, { bevel: 0.7 });
        m.box(-9, 0, 27.4, 9, 3.4, 33, stoneLight, { bevel: 0.7 });
    });
    K.shutter(m, '+x', 92, 40.4, 3, 15.2, 19, sheet);
    medal(m, '+x', 95.4, 48, 33.4, 4.6);
    for (const y of [38, 58]) wallLamp(m, '+x', 97, y, 21);
    for (const y of [23.6, 72.4]) banner(m, '+x', 93.2, y + (y < 48 ? -7.6 : 7.6), 27.6, 5.4, 17);
    K.door(m, '-x', 8, 29, 3, 5.4, 10);
    K.shutter(m, '-y', 74.4, 8, 3, 12, 15, sheet);
    climb(m, '-y', 41.4, 8, 3, 37);
    K.fusebox(m, '-x', 8, 60, 6, 6, 8);
    m.detail(() => { for (const [side, x, y] of [['-y', 24, 8], ['-y', 58, 8], ['-x', 8, 41], ['-x', 8, 73], ['+y', 58, 88]]) K.downpipe(m, side, x, y, 3, 35, S.pipeDark); K.tray(m, [[6.8, 63, 14], [6.8, 63, 30], [6.8, 84, 30]], 2.4); });
    aircon(m, 44, 90, 3, 11, 8.4, 6.4, { turn: 'cooler0' });
    m.anim('cooler', { kind: 'spin', part: 'cooler0', axis: [0, 0, 1], turnsPerSecond: 1 });

    m.group('boilerhouse', 0.2);
    hall(m, [10, 96, 53, 113], 3, 17, { bay: 14, win: { w: 7, h: 6, z: 4.4 }, blind: { '+y': true, '-y': [2], '+x': true }, crown: 2.4, foot: 2, lit: 0.8 });
    K.parapet(m, 10, 96, 53, 113, 17, 1.6, 1.6, stoneLight);
    K.door(m, '+x', 53, 101, 3, 5.4, 9.6);
    for (const [x, r, h] of [[20, 5.6, 86], [42, 4.8, 73]]) {
        m.box(x - 7.4, 97.4, 17, x + 7.4, 111.6, 22, stoneDark, { bevel: 0.8 });
        chimney(m, x, 104.5, 22, h, r, { mat: brick, rings: 2, hoops: 3, ladder: x < 30 ? '-x' : undefined, lamps: true, stump: x < 30 ? 1 : 0.55 });
    }
    K.run(m, [[31, 96, 11], [31, 91, 11], [31, 91, 16], [31, 88, 16]], 1.8, copper, { gap: 60 });

    m.group('shop', 0.14);
    hall(m, shop, 3, 19, { bay: 12, win: { w: 6.4, h: 7.4, z: 5 }, blind: { '+x': true, '-y': [0, 3] }, crown: 2.6, lit: 0.4 });
    arched(m, 'x', 117, 152, 7, 57, 19, 13, { team: [14, 50], hoops: 7 });
    K.shutter(m, '+x', 56, 126.5, 3, 16, 13.6, sheet);
    m.box(55.4, 117, 18, 58, 152, 20, S.house);
    for (const x of [24, 40]) vent(m, x, 134.5, 31.6, 2.6, 6);
    K.door(m, '-x', 8, 132, 3, 5.4, 10);
    wallLamp(m, '+x', 56, 121.4, 14);

    m.group('tower', 0.24);
    hall(m, tower, 3, 55, { bay: 12, rows: 3, floor: 15.4, win: { w: 5.6, h: 8.6, z: 7 }, blind: { '+y': [1], '-y': [1] }, crown: 3, lit: 0.45 });
    for (const z of [18.6, 34]) girdle(m, tower, z, 2, 0.8, S.house);
    K.door(m, '+y', 121.2, 46, 3, 5.6, 10.6);
    medal(m, '+y', 124, 46, 29, 4.4);
    climb(m, '-y', 124, 10, 3, 56);
    // Control room that juts out, with glass all around
    m.box(102.6, 6.6, 55, 145.4, 49.4, 58, stone, { bevel: 0.8 });
    m.box(104.6, 8.6, 58, 143.4, 47.4, 68, glazed);
    for (const x of [104.6, 143.4]) for (const y of [8.6, 47.4]) m.box(x - 1.4, y - 1.4, 58, x + 1.4, y + 1.4, 68, S.cream);
    m.box(101.6, 5.6, 68, 146.4, 50.4, 71.4, stoneLight, { bevel: 0.8, top: S.roofDark });
    m.hip(104, 8, 144, 48, 71.4, 19, S.house, 0.6);
    m.detail(() => { for (const [x, y] of [[104, 8], [144, 8], [144, 48], [104, 48]]) m.beam([x, y, 71.6], [124, 28, 90.6], 1.1, 1.1, S.house); K.rail(m, [[103.4, 7.4], [144.6, 7.4], [144.6, 48.6], [103.4, 48.6], [103.4, 7.4]], 58, 3.2, S.yellow, { gap: 9 }); });
    m.lathe(124, 28, [[2.4, 88], [1.8, 92], [0.9, 93], [0.8, 101]], brass, { n: 8 });
    star(m, 124, 28, 105.6, 5.4, brass);

    m.group('crane', 0.4);
    m.box(cx - 10, cy - 10, 3, cx + 10, cy + 10, 7, stoneDark, { bevel: 0.8 }).box(cx - 10.4, cy - 10.4, 4, cx + 10.4, cy + 10.4, 6, S.hazard);
    crane(m, cx, cy, 7, -0.7, { name: 'jib', h: 50, len: 52, drop: 34, post: 8, trolley: 0.8, load: (q) => {
        for (const s of [-1, 1]) q.detail(() => q.beam([0, 0, 0], [s * 8, 0, -6], 0.4, 0.4, S.black));
        q.box(-10, -1.8, -9.4, 10, 1.8, -8.4, S.house).box(-10, -1.8, -6.6, 10, 1.8, -5.6, S.house).box(-9.8, -0.6, -8.4, 9.8, 0.6, -6.6, S.steelDark);
    } });
    m.anim('NACNST_C', { kind: 'swing', part: 'jib', axis: [0, 0, 1], angle: 0.16, seconds: 9 });
    m.anim('NACNST_B', { kind: 'swing', part: 'jib', axis: [0, 0, 1], angle: 0.8, seconds: 6 });
    m.detail(() => m.cable([cx - 4, cy, 34], [92, 82, 30], 5, 0.45, S.black, { sway: 0.3 }));

    m.group('yard', 0.62);
    girders(m, 142, 64, 3, 22);
    m.detail(() => { for (const [x, y] of [[126, 64], [134, 64]]) { K.pallet(m, x - 3, y - 3, 3); m.box(x - 2.6, y - 2.6, 4.4, x + 2.6, y + 2.6, 9, M.brick('brick:3.8', { pitch: 1.6 })); } });
    for (const [x, y, z] of [[66, 148, 6.4], [73.4, 148, 6.4], [69.7, 148, 12.6]]) { m.push().move(x, y - 8, z).rotX(-Math.PI / 2); m.lathe(0, 0, [[2.4, 14], [2.4, 0], [3.5, 0], [3.5, 14], [2.4, 14]], stone, { n: 12, open: true, bottom: null }); m.pop(); }
    heap(m, 146, 108, 3, 8, 5, M.paint('sand:4.2', { grain: 0.4, spread: 1.6, kind: 'none' }), 5);
    // Cement mixer
    m.box(140, 120, 3, 150, 128, 6, S.house, { bevel: 0.5 });
    m.push().move(145, 124, 11).rotY(0.5); m.lathe(0, 0, [[1.8, -4.4], [4, -2.4], [4, 1.4], [2.2, 5.4]], S.cream, { n: 10, bands: [iron, S.house, iron], top: S.dark }); m.pop();
    K.crate(m, 64, 104, 3, 7, 7, 7);
    K.crate(m, 72, 106, 3, 5, 5, 5);
    drums(m, 82, 95, 3, [[0, 0, S.olive], [4.4, 0.6, S.house], [2, 4.2, S.olive]]);
    tank(m, 72, 114, 3, 4.8, 13, S.steelLight, S.house, { n: 12, ladder: null });
    lampPost(m, 154, 154, 3, 22, S.pipeDark, { side: '-x' });
    lampPost(m, 101, 60, 3, 18, S.pipeDark, { side: '+x' });
    lampPost(m, 62, 154, 3, 18, S.pipeDark, { side: '-y' });
    m.rod([152, 58, 3], [152, 58, 24], 0.8, S.pipeDark, { n: 6 });
    speakers(m, 152, 58, 21.6);
    later(m, 'door', 98, 48, 3);
    finish(m, { fire: [[84, 32, 38], [48, 134, 30], [136, 40, 58]], holes: [[86, 78, 36, 15], [138, 46, 42, 11], [50, 148, 18, 11], [26, 88, 26, 9]] });
}
