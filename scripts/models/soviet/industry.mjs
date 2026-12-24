// Ore refinery, war factory, service depot and industrial plant.
import { K, M, S, TAU, arched, banner, brass, brick, chimney, climb, copper, drums, facing, finish, girdle, hall, hash, heap, iron, ironDark, lampPost, lantern, later, medal, oct, resting, saw, shed, sheet, star, stone, stoneDark, stoneLight, tank, transformer, vent, wallLamp, wallStar, welder } from './kit.mjs';

const slab = M.concrete('stone:4.4', { px: 20, py: 20, ties: false });
// Ore: lumps that shine.
export const ore = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const a = Math.floor(X / 2.2) + Math.floor(Z / 2.2) * 7, b = Math.floor(Y / 2.2), q = hash(a, b, seed), u = M.mod(X, 2.2), v = M.mod(Y + Z, 2.2);
    M.set(o, `gold:${q > 0.86 ? 6.2 : q > 0.5 ? 4.4 : q > 0.2 ? 3.4 : 2.4}`);
    if (u < o.px || v < o.px) M.mul(o, 0.7);
}, { kind: 'none' });

// ---------------------------------------------------------------- ore refinery
// Silo with ladder, ring stairs and a cone in the colour of the player.
function silo(m, x, y, r, z1, ladder) {
    const skin = M.steel('cream:4.8', { px: 13, py: 11, seam: 0.6 });
    m.prism(oct(x, y, r + 1.6), 3, 6, stoneDark, { bevel: 0.6 });
    m.lathe(x, y, [[r, 6], [r, z1 * 0.62], [r, z1 * 0.62 + 5], [r, z1]], skin, { n: 18, open: true, bottom: null, bands: [skin, S.house, skin] });
    m.lathe(x, y, [[r + 1, z1 - 0.6], [r + 1, z1 + 1.2], [r * 0.3, z1 + r * 0.42], [r * 0.3, z1 + r * 0.42 + 3]], S.house, { n: 18, bands: [S.steelDark, S.house, iron], top: S.steelDark, bottom: S.steelDark });
    m.detail(() => {
        for (const z of [16, 28]) m.lathe(x, y, [[r, z], [r + 0.8, z + 0.3], [r + 0.8, z + 1.3], [r, z + 1.6]], S.steelDark, { n: 18, open: true, bottom: null });
        for (let i = 0; i < 9; i++) { const a = (TAU * i) / 9; m.beam([x + (r + 0.6) * Math.cos(a), y + (r + 0.6) * Math.sin(a), z1 + 1.3], [x + r * 0.3 * Math.cos(a), y + r * 0.3 * Math.sin(a), z1 + r * 0.42 + 0.3], 0.7, 0.7, S.house); }
    });
    if (ladder) climb(m, ladder, ladder[1] === 'x' ? x + (ladder[0] === '+' ? r : -r) : x - 1.6, ladder[1] === 'x' ? y - 1.6 : y + (ladder[0] === '+' ? r : -r), 6, z1 + 2);
    return m;
}
// Flames of burnt-off gas over a flare: `count` pictures that take turns.
function flare(m, name, x, y, z, k = 1, count = 4) {
    const now = m.now, parts = [];
    for (let i = 0; i < count; i++) {
        m.now = now;
        m.part(`${name}${i}`, { parent: m.parts[now].name, casts: false });
        parts.push(`${name}${i}`);
        const lean = (hash(i, 3, 5) - 0.5) * 3 * k, high = (9 + hash(i, 1, 8) * 5) * k;
        for (const [r, h, mat] of [[2.6, 1, M.light('fire')], [1.5, 0.62, M.light('hot')]]) m.loft([oct(x, y, r * k * 0.7, 5), oct(x + lean * 0.3, y, r * k, 5), oct(x + lean * 0.7, y + lean * 0.3, r * k * 0.55, 5), oct(x + lean, y + lean * 0.4, 0.12, 5)].map((p, j) => p.map(([a, b]) => [a, b, z + [0, 0.24, 0.62, 1][j] * high * h])), mat, { crease: 60, bottom: null });
    }
    m.now = now;
    return resting(m.anim(name, { kind: 'frames', parts, seconds: 0.6 }), name, [x + 2, y, z + 0.6]);
}
export function NAREFN(m) {
    const house = [8, 8, 66, 54], mill = [74, 34, 110, 84];
    m.group('base');
    K.plinth(m, 2, 2, 111, 118, 3);
    K.plinth(m, 111, 2, 158, 34, 3);
    K.plinth(m, 111, 86, 158, 118, 3);
    m.box(111, 34, 0, 158, 86, 0.6, slab);
    m.detail(() => { for (const y of [35.4, 82.6]) m.box(113, y, 0.6, 158, y + 2, 0.8, S.hazard); m.box(126, 57.4, 0.6, 152, 62.6, 0.75, S.house); m.extrude('z', [[118, 60], [127, 52], [127, 68]], 0.6, 0.76, S.house); });

    m.group('house', 0.08);
    hall(m, house, 3, 27, { bay: 14.5, win: { w: 7.6, h: 11, z: 7 }, blind: { '+x': true, '-y': [2], '+y': [3] }, lit: 0.5 });
    girdle(m, house, 20.6, 2.2, 0.8, S.house);
    arched(m, 'x', 7, 55, 7, 67, 27, 17, { team: [18, 56], hoops: 7, end: brick });
    lantern(m, 24, 26, 50, 36, 43, 4);
    K.door(m, '-x', 8, 24, 3, 5.4, 10);
    K.shutter(m, '+y', 48, 54, 3, 13, 15, sheet);
    m.detail(() => { K.downpipe(m, '-y', 22.6, 8, 3, 27, S.pipeDark); K.downpipe(m, '-y', 51.6, 8, 3, 27, S.pipeDark); K.downpipe(m, '-x', 8, 39, 3, 27, S.pipeDark); K.fusebox(m, '-y', 40, 8, 6, 6, 8); });
    climb(m, '-x', 8, 47, 3, 28, { cage: false });

    // Smelter: two stacks with fire behind the grate, one of them burns its gas
    m.group('stacks', 0.2);
    m.box(70, 6, 3, 113, 30, 16, M.bands(brick, [[0, 3, stoneDark], [-3, 0, stone]]), { bevel: 0.6, top: stoneDark });
    m.detail(() => { for (const x of [79, 99]) { m.box(x - 5, 30, 4.4, x + 5, 31.2, 12.6, S.steelDark); m.box(x - 3.8, 31.2, 5.6, x + 3.8, 31.4, 11.2, M.light('fire')); for (const a of [-2.6, 0, 2.6]) m.box(x + a - 0.35, 31.2, 5, x + a + 0.35, 31.9, 12, S.steelDark); } });
    chimney(m, 81, 17, 16, 88, 6.4, { mat: brick, rings: 3, hoops: 4, ladder: '-y', lamps: true });
    chimney(m, 101, 17, 16, 72, 4.6, { mat: iron, rings: 1, hoops: 3, band: S.house, smoke: false });
    flare(m, 'NAREFNL3', 101, 17, 72, 1);
    K.run(m, [[66, 26, 14], [70, 26, 14]], 3.4, copper, { n: 10 });
    K.run(m, [[81, 11, 46], [101, 11, 46]], 2, copper, { gap: 60 });
    m.detail(() => { m.beam([81, 17, 58], [101, 17, 58], 1.3, 1.3, S.steelDark); m.beam([87, 17, 58], [97, 17, 50], 0.9, 0.9, S.steelDark); });

    // Mill: brick below, sheet metal above, wheel of the hoist on its roof
    m.group('mill', 0.3);
    hall(m, mill, 3, 30, { bay: 12.5, win: { w: 6.6, h: 10, z: 10 }, blind: { '+x': true, '-x': [0] }, lit: 0.55, crown: 3 });
    m.box(72, 32, 30, 112, 86, 32.4, stone, { bevel: 0.6 });
    m.box(75, 35, 32.4, 109, 83, 50, sheet, { top: S.roofDark });
    m.detail(() => { for (const [side, x, y] of [['+y', 82, 83], ['+y', 94, 83], ['+x', 109, 47], ['+x', 109, 64], ['-y', 82, 35], ['-x', 75, 60]]) K.window(m, side, x, y, 38, 7, 6.4, { bars: [3, 2] }); });
    m.gable(75, 35, 109, 83, 50, 9, 'y', S.house, sheet, 1.8, 1.4);
    m.detail(() => { for (let y = 39; y < 83; y += 8) for (const s of [-1, 1]) m.beam([92 + s * 18.4, y, 50.2], [92, y, 60.4], 0.8, 0.8, S.house); });
    for (const s of [-1, 1]) m.beam([92 + s * 6, 44, 57], [92 + s * 1.4, 44, 76], 1.8, 1.8, iron).beam([92 + s * 6, 60, 57], [92 + s * 1.4, 46, 75], 1.6, 1.6, iron);
    const home = m.now;
    m.part('wheel', { pivot: [92, 44, 76] });
    m.push().move(92, 44, 76).rotY(TAU / 4);
    m.torus(0, 0, 0, 8, 0.9, S.house, { n: 14, k: 4 });
    m.detail(() => { for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6; m.beam([0, 0, 0], [8 * Math.cos(a), 8 * Math.sin(a), 0], 0.9, 0.9, S.steelLight); } });
    m.cyl(0, 0, -2, 2, 1.6, 1.6, iron, { n: 8 });
    m.pop();
    m.now = home;
    m.anim('NAREFNL4', { kind: 'spin', part: 'wheel', axis: [1, 0, 0], turnsPerSecond: 0.3 });
    // Hopper over the dock and the canopy that covers it
    m.prism([[110, 46], [124, 46], [124, 74], [110, 74]], 13, 23, M.steel('gun:4', { px: 9, py: 8 }), { bevel: 0.6, taper: 1.12, top: null });
    m.poly([[111, 47, 20.6], [125, 47, 20.6], [125, 73, 20.6], [111, 73, 20.6]], [0, 0, 1], ore);
    for (const y of [48, 72]) m.beam([124, y, 0.6], [124, y, 30], 2.4, 2.4, iron);
    m.box(109, 42, 30, 129, 78, 33, S.house, { bevel: 0.8 });
    m.detail(() => { m.box(128.6, 42, 30.4, 129.3, 78, 32.6, S.hazard); for (const y of [52, 60, 68]) m.beam([110, y, 32], [128, y, 30.6], 1, 1, S.steelDark); K.rail(m, [[109.6, 43], [128, 43], [128, 77], [109.6, 77]], 33, 3.4, S.yellow, { gap: 8 }); });
    m.box(111, 53, 0.6, 118, 67, 9, S.steelDark, { bevel: 0.8, side: M.fields(S.steelDark, [[0.14, 0.2, 0.86, 0.8, S.dark]]) });
    medal(m, '+x', 124.6, 60, 18, 4.2);

    // Lamps along the dock
    for (const [name, spots] of [['NAREFNL1', [[129, 37], [146, 37]]], ['NAREFNL2', [[129, 83], [146, 83]]]]) {
        m.now = home;
        for (const [x, y] of spots) m.box(x - 1, y - 1, 0.6, x + 1, y + 1, 4, S.steelDark);
        m.part(name.toLowerCase(), { casts: false });
        for (const [x, y] of spots) m.box(x - 0.9, y - 0.9, 4, x + 0.9, y + 0.9, 5.8, S.amber);
        m.anim(name, { kind: 'blink', part: name.toLowerCase(), seconds: 1.4, on: 0.5, offset: name.endsWith('1') ? 0 : 0.7 });
    }
    // Ore that pours out of the harvester
    const parts = [];
    for (let i = 0; i < 4; i++) {
        m.now = home;
        parts.push(`pour${i}`);
        m.part(`pour${i}`, { casts: false });
        for (let k = 0; k < 9; k++) { const q = ((k + i / 4) % 9) / 9, x = 131 - q * 8, y = 60 + (hash(k, 2, 7) - 0.5) * 9, z = 15 - q * q * 11, r = 0.9 + hash(k, i, 3) * 0.8; m.push().move(x, y, z).rotZ(k + i).rotX(k).box(-r, -r, -r, r, r, r, ore).pop(); }
    }
    m.now = home;
    m.anim('NAREFNOR', { kind: 'frames', parts, seconds: 0.5 });
    resting(m, 'NAREFNOR', [124.4, 60, 13]);

    m.group('silos', 0.44);
    silo(m, 24, 90, 14, 40, '-x');
    silo(m, 55, 96, 14, 40, null);
    // Covered belts from the mill to the silos
    for (const [a, b] of [[[76, 74, 41], [55, 96, 49]], [[55, 96, 50], [24, 90, 49]]]) m.beam(a, b, 6.4, 6.4, sheet).beam([a[0], a[1], a[2] + 3.6], [b[0], b[1], b[2] + 3.6], 7.4, 1.2, S.house);
    m.beam([39.5, 93, 3], [39.5, 93, 46.4], 2, 2, iron).box(37, 90.6, 3, 42, 95.4, 5, stoneDark);

    m.group('yard', 0.62);
    // Bunker with ore
    m.box(76, 92, 3, 108, 94, 11, stone, { bevel: 0.4 }).box(76, 112, 3, 108, 114, 11, stone, { bevel: 0.4 }).box(106, 94, 3, 108, 112, 11, stone, { bevel: 0.4 });
    heap(m, 94, 103, 3, 13, 10, ore, 4, 11);
    m.detail(() => { m.box(76, 91.9, 9, 108, 94.1, 11.1, S.hazard).box(76, 111.9, 9, 108, 114.1, 11.1, S.hazard); });
    K.tank(m, 124, 104, 3, 7.4, 17, S.steelLight, S.house, { n: 14, ladder: '+y' });
    K.tank(m, 142, 104, 3, 7.4, 17, S.steelLight, S.house, { n: 14, ladder: null });
    K.run(m, [[124, 104, 24], [124, 104, 26], [142, 104, 26], [142, 104, 24]], 1.4, copper, { gap: 60 });
    K.run(m, [[116, 98, 6], [111, 92, 6], [111, 88, 6], [104, 84, 6]], 1.6, S.pipe, { gap: 60 });
    transformer(m, 122, 8, 3, 10, 9, 8);
    transformer(m, 138, 8, 3, 10, 9, 8);
    K.valve(m, 133, 104, 26, 1.7);
    K.crate(m, 12, 60, 3, 6, 6, 6);
    drums(m, 24, 64, 3, [[0, 0, S.house], [4.4, 0.4, S.olive]]);
    lampPost(m, 154, 90, 3, 20, S.pipeDark, { side: '-y' });
    lampPost(m, 154, 30, 3, 20, S.pipeDark, { side: '+y' });
    lampPost(m, 70, 60, 3, 18, S.pipeDark, { side: '-x' });
    later(m, 'steam', 101, 25, 17);
    finish(m, { fire: [[58, 44, 34], [92, 62, 62], [64, 104, 40]], holes: [[62, 50, 32, 14], [106, 80, 46, 11], [64, 106, 32, 9], [10, 12, 22, 8]] });
}

// ---------------------------------------------------------------- war factory
// Turret of a tank on a stand, waiting to be fitted.
function spareTurret(m, x, y, z, yaw) {
    m.box(x - 5, y - 1.2, z, x - 3, y + 1.2, z + 4, S.timber).box(x + 3, y - 1.2, z, x + 5, y + 1.2, z + 4, S.timber);
    m.push().move(x, y, z + 4).rotZ(yaw);
    m.lathe(0, 0, [[6, 0], [6.8, 1], [6.2, 3.8], [3.6, 5.6]], S.olive, { n: 12, top: S.olive });
    m.rod([5, 0, 2.6], [19, 0, 3.6], 0.95, S.gun, { n: 7 }).rod([5, 0, 2.6], [8.6, 0, 2.9], 1.7, S.olive, { n: 7 });
    m.detail(() => { m.cyl(-1.4, 2, 5.4, 6.8, 1.9, 1.7, S.olive, { n: 8 }); m.box(-6.4, -3, 1, -5, 3, 3.6, S.house); });
    return m.pop();
}
export function NAWEAP(m) {
    const left = [6, 8, 122, 37], right = [6, 83, 122, 112], roofAt = [36, 121], look = { bay: 14.5, win: { w: 8, h: 15, z: 10 }, lit: 0.42, crown: 4, wide: 3.4 };
    m.group('base');
    // Vehicles roll over the floor of the hall and the apron: both lie level with the ground.
    K.plinth(m, 2, 2, 137, 37, 3);
    K.plinth(m, 2, 83, 137, 118, 3);
    K.plinth(m, 2, 37, 13, 83, 3);
    m.box(13, 37, 0, 137, 83, 0.6, M.concrete('stone:3.4', { px: 15, py: 15, ties: false }));
    m.box(137, 30, 0, 198, 90, 0.6, slab);
    K.plinth(m, 137, 2, 198, 28, 2);
    K.plinth(m, 137, 92, 198, 118, 2);
    m.detail(() => {
        for (const y of [40, 78.4]) m.box(14, y, 0.6, 126, y + 1.6, 0.75, S.yellow).box(137, y - (y < 60 ? 2 : -0.4), 0.6, 198, y + (y < 60 ? 0 : 2.4), 0.78, S.hazard);
        for (const x of [150, 168]) m.extrude('z', [[x, 54], [x + 9, 60], [x, 66], [x, 62.6], [x + 3.4, 60], [x, 57.4]], 0.6, 0.78, S.house);
        m.box(187, 44, 0.6, 190, 76, 0.75, S.grille);
    });

    m.group('halls', 0.08);
    hall(m, left, 3, 39, { ...look, blind: { '+y': true, '+x': true, '-y': [1], '-x': [1] } });
    hall(m, right, 3, 39, { ...look, blind: { '-y': true, '+x': true, '+y': [5], '-x': [0] } });
    for (const box of [left, right]) girdle(m, [box[0], box[1], box[2], box[3]], 31.4, 2.6, 0.7, S.house);
    // Rear wall and the fixed end of the roof
    hall(m, [6, 37, 12, 83], 3, 39, { ...look, bay: 15.3, blind: { '+x': true }, sides: ['-x', '+x'] });
    const span = 46, arch = (y0, y1, up, thick) => { const at = (y, h) => [y, 39.6 + up + Math.sin(Math.acos((y - 60) / (span / 2 + 0.4))) * h], n = 6, pts = Array.from({ length: n + 1 }, (_, i) => y0 + ((y1 - y0) * i) / n); return [...pts.map((y) => at(y, 14)), ...[...pts].reverse().map((y) => at(y, 14 - thick)).map(([y, z]) => [y, z - 0.4])]; };
    m.extrude('x', arch(37, 83, 0, 3), 6, 34, sheet, { end: brick, crease: 40 });
    for (const x of [8, 32]) m.extrude('x', arch(37, 83, 0.9, 3.8), x, x + 3, S.house, { crease: 40 });
    m.extrude('x', arch(37.6, 82.4, -1, 12), 6.6, 8, shed, { crease: 40 });
    for (const [box, y] of [[left, 8], [right, 112]]) { const s = y < 60 ? 1 : -1; m.box(6, Math.min(y, y + s * 2.4), 39, 122, Math.max(y, y + s * 2.4), 41.6, stoneLight); m.box(6, box[1], 39, 8, box[3], 41.6, stoneLight); }

    // What stands inside: benches, racks, the bridge of the crane with a turret on its hook
    m.group('inside', 0.16);
    for (const [side, y, s] of [['+y', 37, 1], ['-y', 83, -1]]) {
        for (const x of [42, 72, 100]) { m.box(x, Math.min(y, y + s * 4), 0.6, x + 14, Math.max(y, y + s * 4), 6.4, S.wood, { side: iron }); m.detail(() => { K.tools(m, side, x + 4, y, 10); m.box(x + 9, y + s * 0.8 - 0.8, 6.4, x + 12, y + s * 2.6 + 0.8, 8.4, S.house); }); }
        m.box(14, Math.min(y, y + s * 2), 34, 122, Math.max(y, y + s * 2), 36, S.yellow);
    }
    m.box(22, 38, 35, 26, 82, 38, S.yellow).box(21, 56, 33.6, 27, 64, 38.6, S.steelDark);
    m.rod([24, 60, 34], [24, 60, 24], 0.4, S.black, { n: 4 });
    m.push().move(24, 60, 17).cyl(0, 0, 0, 5, 7.6, 5.6, S.olive, { n: 12 }).rod([5, 0, 2.4], [19, 0, 2.4], 1, S.gun, { n: 7 }).pop();
    m.detail(() => { for (const s of [-1, 1]) m.beam([24, 60, 25], [24, 60 + s * 5, 21.6], 0.5, 0.5, S.black); });

    // Halves of the roof that roll apart over the wings
    const home = m.now, plates = M.steel('steel:3.4', { px: 15, py: 9 });
    for (const [name, s, anim] of [['roofL', -1, 'NAWEAP_4'], ['roofR', 1, 'NAWEAP_4B']]) {
        m.now = home;
        m.part(name, { pivot: [78, 60 + s * 12, 46] });
        const [y0, y1] = s < 0 ? [37, 60] : [60, 83];
        m.extrude('x', arch(y0, y1, 0.6, 2.6), ...roofAt, plates, { crease: 40 });
        for (const x of [36, 63, 90, 117.6]) m.extrude('x', arch(y0, y1, 1.4, 3.4), x, x + 3.4, S.house, { crease: 40 });
        m.detail(() => { m.box(36, 60 + (s < 0 ? -1.6 : 0), 54, 121, 60 + (s < 0 ? 0 : 1.6), 55.6, S.hazard); for (const x of [48, 75, 102]) m.push().move(x, 60 + s * 13, 0).box(0, -4, 48, 6, 4, 53.6, S.glass, { side: S.steelDark }).pop(); });
        m.anim(anim, { kind: 'slide', part: name, way: [0, s * 22, 0], seconds: 6 });
    }
    m.now = home;
    m.detail(() => { for (const x of [38, 118]) m.box(x, 11, 39, x + 1.4, 37, 40, S.steel).box(x, 83, 39, x + 1.4, 109, 40, S.steel); });

    // Gate tower; the door disappears in its hollow top
    m.group('gate', 0.3);
    for (const [y0, y1] of [[27, 41], [79, 93]]) {
        m.box(121, y0, 0, 138, y1, 66, M.bands(stone, [[0, 5, S.hazard], [40, 44, S.house]]), { bevel: 1, top: stoneDark });
        m.box(119.6, y0 - 1.4, 62, 139.4, y1 + 1.4, 68, stoneLight, { bevel: 1 });
        const y = (y0 + y1) / 2;
        m.prism([[124, y - 5], [135, y - 5], [135, y + 5], [124, y + 5]], 68, 80, S.house, { taper: 0.1 });
        m.rod([129.5, y, 79], [129.5, y, 85], 0.8, brass, { n: 6 });
        star(m, 129.5, y, 88, 3.6, brass, 0);
        m.detail(() => { m.box(138, y - 2.6, 48, 138.8, y + 2.6, 60, S.steelDark); for (let k = 0; k < 4; k++) m.box(138.8, y - 1.8, 49.4 + k * 2.6, 139, y + 1.8, 50.8 + k * 2.6, S.warm); });
        banner(m, '+x', 138, y, 39, 7, 22);
    }
    m.box(134, 41, 34, 137, 79, 66, stone, { bottom: stoneDark, top: stoneDark });
    m.box(121, 41, 34, 124, 79, 66, stone, { bottom: stoneDark, top: stoneDark });
    m.box(120.6, 39, 66, 138.4, 81, 69.4, stoneLight, { bevel: 0.8, top: S.roofDark });
    m.box(137, 43, 37.4, 138.2, 77, 63, ironDark, { bevel: 0.5 });
    wallStar(m, '+x', 138.2, 60, 50, 11, S.houseLight, 1.4);
    m.detail(() => {
        m.box(136.8, 41, 33.6, 138.6, 79, 36, S.hazard);
        for (let i = 0; i < 5; i++) m.box(138.4, 45 + i * 7, 60.2, 139.6, 47 + i * 7, 61.6, S.warm);
        for (const [y0, y1] of [[41, 42.6], [77.4, 79]]) m.box(126.6, y0, 0.6, 132.4, y1, 66, S.steelDark);
        K.rail(m, [[121.4, 42], [121.4, 78]], 69.4, 3.4, S.yellow);
    });
    m.part('door', { pivot: [129.5, 60, 17] });
    const leaf = M.steel('steel:3.8', { px: 12.6, py: 8.5 });
    m.box(128.2, 41.6, 0.8, 130.6, 78.4, 34.4, M.bands(leaf, [[0, 4, S.hazard]]), { side: M.bands(leaf, [[0, 4, S.hazard]]) });
    for (let i = 0; i < 4; i++) m.box(130.6, 42.4 + i * 11.6, 1, 131.8, 43.8 + i * 11.6, 34, S.steelDark);
    m.box(130.6, 42, 15, 131.6, 78, 19.4, S.house);
    m.anim('NAWEAP_2', { kind: 'slide', part: 'door', way: [0, 0, 32.4], seconds: 5 });
    // Warning lamps beside the gate
    for (const [name, y, mat] of [['beacon0', 34, S.amber], ['beacon1', 86, S.amber]]) {
        m.now = home;
        m.box(138, y - 1.6, 27, 140, y + 1.6, 28, S.steelDark);
        m.part(name, { casts: false });
        m.box(138.2, y - 1.2, 28, 140.4, y + 1.2, 31, mat, { bevel: 0.4 });
        m.anim(name === 'beacon0' ? 'NAWEAP_A' : 'NAWEAP_AB', { kind: 'blink', part: name, seconds: 1.2, on: 0.5, offset: y < 60 ? 0 : 0.6 });
    }
    m.now = home;

    m.group('stacks', 0.44);
    for (const [y, h] of [[19, 92], [101, 80]]) {
        m.box(10, y - 8, 39, 28, y + 8, 45, stoneDark, { bevel: 0.8 });
        chimney(m, 19, y, 45, h, 5.6, { mat: brick, rings: 2, hoops: 3, ladder: '-x', lamps: true, stump: y > 60 ? 0.5 : 1 });
    }
    vent(m, 33, 14, 39, 2.4, 5);
    vent(m, 33, 106, 39, 2.4, 5);
    m.detail(() => { for (const x of [50, 66, 82, 98]) for (const y of [12.4, 107.6]) m.box(x, y - 1.4, 39, x + 6, y + 1.4, 41.6, S.louvreDark); });

    m.group('yard', 0.6);
    for (const [side, y] of [['-y', 8], ['+y', 112]]) m.detail(() => { for (const x of [49.5, 78.5, 107.5]) K.downpipe(m, side, x, y, 3, 39, S.pipeDark); });
    K.door(m, '+y', 85, 112, 3, 6, 11);
    wallLamp(m, '+y', 81, 112, 16);
    K.door(m, '-y', 25, 8, 3, 6, 11);
    climb(m, '-y', 38, 8, 3, 40, { cage: false });
    K.fusebox(m, '-y', 66, 8, 6, 6, 8);
    K.door(m, '-x', 6, 57.2, 3, 6, 11);
    K.run(m, [[4, 90, 14], [4, 98, 14], [4, 98, 30], [6, 98, 30]], 1.7, copper, { gap: 60 });
    // Spare parts, fuel and power beside the apron
    spareTurret(m, 156, 104, 2, 0.4);
    m.detail(() => { for (const [x, y, n] of [[176, 98, 4], [184, 99, 3], [180, 107, 4]]) for (let k = 0; k < n; k++) m.cyl(x, y, 2 + k * 2, 3.8 + k * 2, 3.4, 3.4, S.rubber, { n: 10, top: S.steelDark }); });
    K.crate(m, 142, 108, 2, 7, 7, 7);
    K.crate(m, 142, 98, 2, 6, 6, 6);
    tank(m, 146, 14, 2, 7, 15, S.steelLight, S.house, { n: 12, ladder: null });
    tank(m, 163, 14, 2, 7, 15, S.steelLight, S.house, { n: 12, ladder: null });
    K.run(m, [[146, 14, 20], [146, 14, 22.6], [163, 14, 22.6], [163, 14, 20]], 1.4, copper, { gap: 60 });
    transformer(m, 176, 8, 2, 11, 10, 9);
    for (const [x, y, side] of [[194, 25, '+y'], [194, 95, '-y']]) lampPost(m, x, y, 2, 22, S.pipeDark, { side });
    later(m, 'door', 138, 60, 0.6);
    finish(m, { fire: [[90, 98, 42], [60, 22, 42], [130, 84, 70]], holes: [[96, 104, 40, 14], [54, 16, 38, 12], [132, 88, 58, 9], [30, 60, 52, 9]] });
}

// ---------------------------------------------------------------- service depot
export function NADEPT(m) {
    const px = 100, py = 60, box = [6, 10, 38, 110], plate = M.steel('steel:3.4', { px: 14, py: 14 });
    m.group('base');
    K.plinth(m, 2, 2, 43, 118, 3);
    m.box(43, 2, 0, 158, 118, 0.5, slab);
    m.prism(oct(px, py, 46), 0.5, 0.62, plate);
    m.lathe(px, py, [[46.6, 0.5], [46.6, 0.78], [41, 0.78], [41, 0.5]], S.hazard, { n: 8, from: TAU / 16, to: TAU * 17 / 16, open: true, bottom: null });
    m.extrude('z', Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i & 1 ? 9.4 : 23; return [px + q * Math.cos(a), py + q * Math.sin(a)]; }), 0.62, 0.8, S.house);
    m.detail(() => { m.lathe(px, py, [[29, 0.62], [29, 0.76], [26.6, 0.76], [26.6, 0.62]], S.yellow, { n: 24, open: true, bottom: null }); for (let i = 0; i < 4; i++) m.push().move(px, py, 0).rotZ((TAU * i) / 4).box(31, -4, 0.62, 38, 4, 0.76, S.grille).pop(); });

    m.group('hall', 0.1);
    hall(m, box, 3, 25, { bay: 14.3, win: { w: 7.4, h: 9, z: 7 }, blind: { '+x': true, '-y': [1] }, lit: 0.45, crown: 3 });
    arched(m, 'y', 5, 39, 9, 111, 25, 14, { team: [22, 60, 98], hoops: 11, end: brick });
    for (const y of [16, 50, 84]) { K.shutter(m, '+x', 38, y + 2.4, 3, 16.4, 16, sheet); m.box(38, y, 19.6, 44, y + 21, 21.6, S.house, { bevel: 0.6 }); m.detail(() => { for (const q of [1, 20]) m.beam([43, y + q, 20], [38.4, y + q, 14.6], 0.8, 0.8, S.steelDark); for (const q of [-0.6, 21]) m.box(43, y + q - 0.8, 3, 45, y + q + 0.8, 7, S.hazard); }); wallLamp(m, '+x', 39.4, y - 2.2, 14); }
    lantern(m, 18, 42, 26, 78, 38, 4);
    K.door(m, '-x', 6, 36, 3, 5.6, 10.4);
    K.door(m, '+y', 13, 110, 3, 5.6, 10.4);
    medal(m, '+y', 22, 111, 32, 4);
    m.detail(() => { for (const y of [24.3, 52.9, 81.5]) K.downpipe(m, '-x', 6, y, 3, 25, S.pipeDark); K.fusebox(m, '-x', 6, 58, 6, 6, 8); K.tray(m, [[4.8, 61, 14], [4.8, 61, 22]], 2.4); });
    climb(m, '-x', 6, 71, 3, 27, { cage: false });
    chimney(m, 13, 20, 28, 62, 4, { mat: brick, rings: 1, hoops: 2 });
    vent(m, 22, 90, 38.6, 2.8, 5);
    vent(m, 22, 30, 38.6, 2.8, 5);

    // Repair arm: pillar, boom with a cylinder, welding head over the pad
    m.group('pillar', 0.36);
    m.prism(oct(52, 60, 7.4), 0, 4, stoneDark, { bevel: 0.6 });
    m.lathe(52, 60, [[5.6, 4], [4.4, 7], [4.4, 24], [5.6, 25.4], [5.6, 27]], S.house, { n: 12, bands: [iron, S.house, iron, iron] });
    welder(m, 'arm', 52, 60, 27, 0, 'NADEPT_C1');
    m.anim('NADEPT_B', { kind: 'swing', part: 'arm', axis: [0, 0, 1], angle: 0.14, seconds: 8 });
    m.anim('NADEPT_C', { kind: 'swing', part: 'arm', axis: [0, 0, 1], angle: 0.34, seconds: 2.4 });

    m.group('yard', 0.6);
    for (const [x, y, side] of [[150, 14, '+y'], [150, 106, '-y'], [54, 8, '+y'], [54, 112, '-y']]) lampPost(m, x, y, 0, 24, S.pipeDark, { side });
    m.detail(() => { for (const [x, y, n] of [[50, 14, 3], [56, 18, 2]]) for (let k = 0; k < n; k++) m.cyl(x, y, k * 2, 1.8 + k * 2, 3.2, 3.2, S.rubber, { n: 10, top: S.steelDark }); });
    // Fuel pump, tool trolley, gas bottles
    m.box(141, 107, 0, 147, 111, 10, S.house, { bevel: 0.7, side: M.fields(S.house, [[0.2, 0.6, 0.8, 0.88, S.cream]]) });
    m.box(47, 100, 0.6, 54, 105, 6, S.house, { bevel: 0.5 }).box(47.6, 100.6, 6, 53.4, 104.4, 6.6, S.steelDark);
    m.detail(() => { for (const [x, y, mat] of [[47, 96, S.cream], [50.4, 95.6, S.house]]) { m.cyl(x, y, 0.6, 9, 1.4, 1.4, mat, { n: 8 }); m.cyl(x, y, 9, 10.4, 0.6, 0.6, brass, { n: 6 }); } m.pipe([[147, 109, 7], [150, 109, 5], [149, 105, 1], [146, 104, 0.8]], 0.5, S.black, { n: 4 }); });
    K.crate(m, 146, 6, 0, 6, 6, 6);
    drums(m, 151, 116, 0, [[0, -4, S.house], [4, -4.6, S.olive]]);
    finish(m, { fire: [[34, 96, 28], [20, 40, 36]], holes: [[36, 98, 26, 13], [24, 44, 38, 10], [8, 14, 22, 8]] });
    m.part('hall').point('pad', px, py, 0.8);
}

// ---------------------------------------------------------------- industrial plant
// Blast furnace: riveted shaft with rings, charging hood, fire behind the tap hole.
function furnace(m, x, y, h) {
    m.prism(oct(x, y, 17), 3, 9, stoneDark, { bevel: 0.7 });
    m.lathe(x, y, [[13.4, 9], [14.4, 22], [14.4, 26], [10.4, h * 0.78], [10.4, h * 0.78 + 4], [7, h - 4], [7, h]], iron, { n: 16, bands: [iron, S.house, iron, S.house, iron, ironDark], top: S.dark });
    m.lathe(x, y, [[8.6, h], [8.6, h + 2], [6, h + 2]], S.steelDark, { n: 12, open: true, bottom: null });
    m.torus(x, y, 17, 16, 1.7, copper, { n: 16, k: 6 });
    m.detail(() => { for (let i = 0; i < 8; i++) { const a = (TAU * (i + 0.5)) / 8; m.beam([x + 16 * Math.cos(a), y + 16 * Math.sin(a), 17], [x + 13.6 * Math.cos(a), y + 13.6 * Math.sin(a), 12.6], 1.4, 1.4, copper); } for (const z of [h * 0.5, h * 0.64]) m.lathe(x, y, [[12, z], [14.4, z + 0.2], [14.4, z + 1.2], [11.4, z + 1.4]], S.steelDark, { n: 16, open: true, bottom: null }); K.rail(m, Array.from({ length: 13 }, (_, i) => [x + 14.2 * Math.cos((TAU * i) / 12), y + 14.2 * Math.sin((TAU * i) / 12)]), h * 0.64 + 1.4, 3.4, S.yellow, { gap: 12 }); });
    facing(m, '+y', x, y + 13, 3, () => { m.box(-6, 0, 0, 6, 6, 12, stone, { bevel: 0.6 }); m.box(-3.6, 6, 2, 3.6, 6.3, 9, M.light('fire')); m.extrude('x', [[6, 2], [16, -2], [16, -3], [6, -3]], -2.4, 2.4, stoneDark, { sides: [M.light('flame'), stoneDark, stoneDark, stoneDark] }); });
    later(m, 'chimney', x, y, h + 3);
}
export function NAINDP(m) {
    const works = [8, 8, 88, 60], press = [84, 74, 152, 112];
    m.group('base');
    K.plinth(m, 2, 2, 158, 118, 3);
    m.detail(() => { for (const [x, y] of [[92, 64], [74, 108]]) m.box(x, y, 3, x + 6, y + 3, 3.25, S.grille); m.box(8, 65, 3, 80, 66.4, 3.3, S.hazard); });
    m.group('works', 0.08);
    hall(m, works, 3, 33, { bay: 16, win: { w: 9, h: 13, z: 8 }, blind: { '+y': [1], '-x': [1], '+x': true }, lit: 0.5, crown: 4, wide: 3.6 });
    girdle(m, works, 26, 2.4, 0.8, S.house);
    saw(m, 'y', 8, 88, 8, 60, 33, 13, 4, { team: [1, 3] });
    K.shutter(m, '+y', 25.4, 60, 3, 14, 18, sheet);
    K.door(m, '-x', 8, 31, 3, 5.6, 10.6);
    climb(m, '-y', 38.4, 8, 3, 35, { cage: false });
    K.fusebox(m, '-x', 8, 45, 6, 6, 8);

    m.group('furnaces', 0.28);
    furnace(m, 109, 30, 74);
    furnace(m, 141, 30, 74);
    // Bridge between the furnaces with a skip hoist from the hall
    m.box(116, 26, 57, 134, 34, 59.4, S.grille, { side: S.hazard });
    m.beam([88, 30, 40], [102, 30, 76], 5, 5, sheet).box(100, 25, 74, 150, 35, 82, S.house, { bevel: 0.8 });
    K.run(m, [[125, 46, 12], [125, 46, 30], [125, 30, 46]], 2.6, copper, { gap: 60, n: 9 });

    m.group('press', 0.18);
    hall(m, press, 3, 21, { bay: 13.6, win: { w: 7.4, h: 8, z: 5.6 }, blind: { '-x': true, '-y': [0] }, lit: 0.6, crown: 3 });
    arched(m, 'x', 73, 113, 83, 153, 21, 14, { team: [92, 118, 144], hoops: 8, end: brick });
    K.shutter(m, '-x', 84, 85, 3, 16, 14, sheet);
    lantern(m, 104, 89, 132, 97, 34, 4);
    K.door(m, '+x', 152, 90, 3, 5.6, 10.4);

    m.group('stacks', 0.42);
    m.box(12, 74, 3, 72, 94, 12, M.bands(brick, [[0, 2.4, stoneDark], [-2, 0, stone]]), { bevel: 0.5, top: stoneDark });
    for (const [x, h] of [[22, 88], [42, 96], [62, 80]]) { chimney(m, x, 84, 12, h, 5.4, { mat: brick, rings: 2, hoops: 2, ladder: x === 42 ? '-y' : undefined, lamps: true, stump: x === 62 ? 0.6 : 1 }); }
    // Cog with a star, the sign of the plant
    m.group('sign', 0.6);
    m.box(33, 100, 3, 51, 112, 9, stoneDark, { bevel: 0.8 });
    const now = m.now;
    m.part('cog', { pivot: [42, 106, 24] });
    m.push().move(42, 106, 24).rotX(TAU / 4);
    const teethOf = (n, r, k) => Array.from({ length: n * 4 }, (_, i) => { const a = (TAU * (i + 0.5)) / (n * 4), q = (i >> 1) & 1 ? r : r * k; return [q * Math.cos(a), q * Math.sin(a)]; });
    m.extrude('z', teethOf(10, 14, 0.8), -1.8, 1.8, S.house, { end: M.steel('team:4.2', { px: 30, py: 30 }) });
    m.cyl(0, 0, -2.6, 2.6, 8.4, 8.4, ironDark, { n: 16 });
    m.pop();
    const five = Array.from({ length: 10 }, (_, i) => { const a = TAU / 4 + (i * Math.PI) / 5, q = i & 1 ? 2.8 : 6.8; return [42 + q * Math.cos(a), 24 + q * Math.sin(a)]; });
    m.extrude('y', five, 102.6, 109.4, brass);
    m.now = now;
    m.anim('NAINDP_A', { kind: 'spin', part: 'cog', axis: [0, 1, 0], turnsPerSecond: 0.05 });

    m.group('yard', 0.66);
    m.detail(() => { for (const [x, y, z] of [[10, 102, 3], [16.4, 102, 3], [13.2, 102, 8]]) { m.push().move(x + 3, y, z + 3).rotX(-TAU / 4); m.cyl(0, 0, 0, 11, 3, 3, S.steelLight, { n: 12, top: iron, bottom: iron }); m.pop(); } });
    heap(m, 64, 105, 3, 8, 6, M.paint('ink:4', { grain: 0.5, kind: 'none' }), 3);
    tank(m, 100, 60, 3, 5, 14, S.steelLight, S.house, { n: 12, ladder: null });
    K.crate(m, 144, 62, 3, 6, 6, 6);
    drums(m, 134, 66, 3, [[0, 0, S.house], [4.4, 0.4, S.olive]]);
    for (const [x, y, side] of [[154, 68, '-x'], [78, 114, '-y'], [80, 70, '-x']]) lampPost(m, x, y, 3, 20, S.pipeDark, { side });
    finish(m, { fire: [[74, 44, 40], [120, 98, 34], [142, 30, 60]], holes: [[82, 54, 36, 14], [148, 108, 20, 10], [142, 36, 44, 8], [10, 12, 24, 8]] });
}
