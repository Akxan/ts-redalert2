// Allied technology: battle lab, spy satellite uplink, robot control centre, weather controller, chronosphere.
import { noise3 } from '../lib/noise.mjs';
import { arcs, oct } from '../lib/parts.mjs';
import { K, M, S, TAU, banner, beacon, block, canopy, cooler, deckPlate, glazing, loop, plate, ringRail, tallWall, transformer, wall } from './common.mjs';

// Ring of a gyroscope lying flat around the frame's origin, with darker clamps on it.
function hoop(m, R, r, mat, { n = 20, clamps = 4, clamp = S.steelDark } = {}) {
    m.torus(0, 0, 0, R, r, mat, { n, k: 4 });
    m.detail(() => { for (let i = 0; i < clamps; i++) m.push().rotZ(((i + 0.5) * TAU) / clamps).box(R - r * 1.7, -r * 1.5, -r * 1.5, R + r * 1.7, r * 1.5, r * 1.5, clamp, { bevel: r * 0.4 }).pop(); });
    return m;
}
// Stormy sky seen through a globe: bands of cloud around a dark core.
const storm = M.make((o, s, t, w, h, X, Y, Z) => {
    const n = noise3(X * 0.16 + 3, Y * 0.16, Z * 0.42) + (noise3(X * 0.4, Y * 0.4, Z * 0.9) - 0.5) * 0.5;
    M.set(o, n > 0.72 ? 'glass:6.4' : n > 0.56 ? 'glass:4.6' : n > 0.38 ? 'glass:2.8' : 'glass:1.6');
}, { edge: 0 });

// ---------------------------------------------------------------- battle lab
export function battleLab(m) {
    m.group('base');
    K.plinth(m, 2, 2, 118, 78, 3);
    m.detail(() => { for (const [x, y] of [[60, 73], [112, 72]]) m.box(x, y, 3, x + 6, y + 3, 3.3, S.grille); });

    m.group('wing', 0.06);
    const pane = (a, z, w = 7) => ({ a, z, w, h: 7 }), two = (list) => [...list.map((a) => pane(a, 9)), ...list.map((a) => pane(a, 20.4))];
    block(m, 7, 9, 3, 70, 68, 32, tallWall, { '-x': two([14, 26, 44, 56]), '-y': two([12, 24, 48, 60]), '+y': two([9, 58]) });
    glazing(m, '+y', 22, 68, 5, 30, 22, 5, 3);
    m.box(20, 68, 28.6, 54, 76, 31, S.house, { bevel: 0.7 });
    for (const x of [22, 51]) m.box(x, 73, 3, x + 1.6, 74.6, 28.6, S.white);
    m.detail(() => { m.box(24, 70, 3, 50, 77, 3.8, S.concrete); m.box(33, 70.6, 4, 41, 71.4, 15, S.white); m.box(34, 71.2, 5, 36.6, 71.6, 14, S.pane); m.box(37.4, 71.2, 5, 40, 71.6, 14, S.pane); });
    K.door(m, '-x', 7, 35, 3, 6, 10);
    for (const [side, x, y] of [['-x', 7, 11], ['-x', 7, 66], ['-y', 9, 9], ['-y', 42, 9]]) K.downpipe(m, side, x, y, 3, 31);
    K.ladder(m, '-y', 35, 9, 3, 34);
    // Glass dome over the hall of tests
    m.cyl(27, 34, 32, 34.6, 16.4, 16.4, S.house, { n: 18 });
    m.dome(27, 34, 34.6, 15, 13, M.glass('glass:3.8', { px: 6, py: 5, frame: 'white:5' }), { n: 18, rows: 5 });
    m.cyl(27, 34, 47, 49, 2.6, 2.2, S.white, { n: 8 });
    cooler(m, 48, 14, 32, 10, 8, 5.4, 1.2); cooler(m, 48, 26, 32, 10, 8, 5.4, 0.9);
    K.vent(m, 52, 42, 32, 2.4, 6); K.vent(m, 60, 42, 32, 2.4, 6); m.point('steam', 52, 42, 39);
    K.skylight(m, 48, 52, 64, 62, 32, 3);

    m.group('tower', 0.28);
    // Three glass blocks, each a little smaller than the one below, between white corner pillars
    const tiers = [[76, 12, 113, 62, 3, 52], [78, 15, 111, 59, 54, 96], [81, 19, 108, 55, 98, 128]], face = M.glass('glass:3.2', { px: 6, py: 6, frame: 'steel:3', lit: 0.1 });
    tiers.forEach(([x0, y0, x1, y1, z0, z1], k) => {
        m.box(x0, y0, z0, x1, y1, z1, face, { top: S.roof });
        for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) m.box(x - 1.4, y - 1.4, z0, x + 1.4, y + 1.4, z1 + 1.6, S.white, { bevel: 0.4 });
        m.box(x0 - 1.6, y0 - 1.6, z1, x1 + 1.6, y1 + 1.6, z1 + 2, S.white, { bevel: 0.6, top: S.roof });
        const floors = k === 2 ? 2 : 3;
        for (let i = 1; i <= floors; i++) { const z = z0 + ((z1 - z0) * i) / (floors + 1); m.box(x0 - 0.8, y0 - 0.8, z - 0.9, x1 + 0.8, y1 + 0.8, z + 0.9, i === 2 && k < 2 ? S.house : S.white); }
        m.detail(() => {
            for (const q of [0.25, 0.5, 0.75]) { const y = y0 + (y1 - y0) * q; m.box(x0 - 0.7, y - 0.5, z0, x1 + 0.7, y + 0.5, z1, S.steelLight); }
            for (const q of [1 / 3, 2 / 3]) { const x = x0 + (x1 - x0) * q; m.box(x - 0.5, y0 - 0.7, z0, x + 0.5, y1 + 0.7, z1, S.steelLight); }
        });
        if (k < 2) K.rail(m, loop([[x0 - 0.8, y0 - 0.8], [x1 + 0.8, y0 - 0.8], [x1 + 0.8, y1 + 0.8], [x0 - 0.8, y1 + 0.8]]), z1 + 2, 2.6, S.white, { gap: 12 });
    });
    m.box(74.6, 10.4, 3, 114.6, 63.6, 9, S.house, { bevel: 0.6 });
    m.box(74.4, 10.2, 9, 114.8, 63.8, 10.6, S.white);
    glazing(m, '+x', 113.8, 28, 4, 18, 13, 3, 1, { out: 1.6, frame: S.steelDark });
    canopy(m, '+x', 114.8, 26, 19.4, 22, 3.6);
    // Bridge from the wing into the tower
    m.box(69, 26, 20, 77, 38, 29, S.white, { bevel: 0.6 });
    glazing(m, '+y', 70, 38, 22, 6, 5, 2, 1, { out: 0.6 }); glazing(m, '-y', 70, 26, 22, 6, 5, 2, 1, { out: 0.6 });
    m.point('door', 116, 37, 3);

    m.group('crown', 0.55);
    m.box(83, 22, 130, 106, 52, 133, S.steelDark, { bevel: 0.6 });
    m.prism(oct(94.5, 37, 13), 133, 138, S.house, { taper: 0.86 });
    m.cyl(94.5, 37, 138, 143, 8, 5, S.steelLight, { n: 14 });
    m.lathe(94.5, 37, [[2.4, 143], [1.8, 150], [3.4, 153], [3.4, 155]], S.steelDark, { n: 10 });
    K.antenna(m, 85, 24, 133, 22, { bars: 2 }); K.antenna(m, 104, 50, 133, 15, { bars: 1 });
    K.vent(m, 86, 48, 133, 1.8, 4.4);
    beacon(m, 'lamp0', 104, 24, 133, { r: 1.2, seconds: 2 });
    // Core with three orbits
    m.ball(94.5, 37, 161, 6, S.blue, { n: 12, rows: 7 });
    [[0.95, 0, 0.32], [0.95, TAU / 3, 0.41], [0.95, (TAU * 2) / 3, 0.27]].forEach(([tilt, yaw, turns], k) => {
        const name = `orbit${k}`, axis = [Math.sin(tilt) * Math.sin(yaw), -Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt)];
        m.part(name, { parent: 'crown', pivot: [94.5, 37, 161], casts: false });
        m.push().move(94.5, 37, 161).rotZ(yaw).rotX(tilt);
        m.torus(0, 0, 0, 13, 0.75, k === 1 ? S.house : S.white, { n: 20, k: 4 });
        for (const a of [0.3 + k, 0.3 + k + Math.PI]) m.ball(13 * Math.cos(a), 13 * Math.sin(a), 0, 2.1, S.house, { n: 8, rows: 5 });
        m.pop();
        m.part('crown');
        m.anim(k ? `GATECH_A.${k}` : 'GATECH_A', { kind: 'spin', part: name, axis, turnsPerSecond: turns });
    });

    m.group('yard', 0.7);
    transformer(m, 58, 70, 3, { w: 8, d: 6, h: 7, wires: [[60, 68, 24], [62, 68, 24]] });
    K.crate(m, 72, 3.4, 3, 6, 5, 5); K.drums(m, 66, 5.4, 3, [[0, 0, S.house]]);
    K.lamp(m, 5, 75, 3, 20, S.pipeDark, { side: '+x' }); K.lamp(m, 116, 6, 3, 20, S.pipeDark, { side: '-x' });
    K.run(m, [[4.6, 40, 3], [4.6, 40, 12], [4.6, 30, 12], [7, 30, 12]], 1, S.copper, { n: 6 });
    m.point('fire', 62, 60, 33).point('fire', 108, 52, 70).point('fire', 90, 28, 134);
    if (m.damaged) m.detail(() => { m.cable([113, 60, 50], [112, 66, 10], 4, 0.4, S.black, { sway: 0.5 }); m.beam([82, 60, 94], [90, 72, 78], 1.4, 1.4, S.white); });
    for (const hole of [[110, 58, 74, 11], [64, 64, 28, 12], [84, 20, 112, 9], [78, 14, 36, 8], [12, 12, 24, 9]]) m.hole(...hole);
}

// ---------------------------------------------------------------- spy satellite uplink
export function uplink(m) {
    const cx = 54, cy = 40;
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.group('hall', 0.1);
    const pane = (a, w = 6) => ({ a, z: 10, w, h: 6.4 });
    block(m, 5, 6, 3, 31, 74, 22, wall, { '-x': [10, 21, 45, 55, 64].map((a) => pane(a)), '-y': [pane(9), pane(20)], '+y': [pane(9), pane(20)], '+x': [pane(9), pane(64)] });
    K.door(m, '-x', 5, 34, 3, 6, 10);
    canopy(m, '-x', 5, 32, 16, 10, 4);
    K.downpipe(m, '-x', 5, 8, 3, 21); K.downpipe(m, '-x', 5, 72, 3, 21); K.downpipe(m, '+x', 31, 72, 3, 21);
    K.ladder(m, '+y', 15, 74, 3, 24, { cage: false });
    cooler(m, 9, 11, 22, 9, 7, 5, 1.2); cooler(m, 20, 11, 22, 9, 7, 5, 0.9);
    K.antenna(m, 11, 66, 22, 34, { bars: 3, guys: 5 }); K.antenna(m, 24, 68, 22, 22, { bars: 1 });
    m.prism(oct(17, 48, 6.4), 22, 25, S.house, {}); m.dome(17, 48, 25, 5.6, 5.4, S.white, { n: 12, rows: 4 });
    K.hatch(m, 12, 26, 22);

    m.group('mount', 0.35);
    // Heavy ring with stairs, buttresses and a team coloured belt carries the dish
    m.lathe(cx, cy, [[21, 3], [19.6, 9], [19.6, 13], [18, 15]], S.concreteLight, { n: 18, bands: [S.concreteLight, S.house, S.concreteLight], top: S.grille });
    for (let i = 0; i < 6; i++) { const a = TAU * ((i + 0.5) / 6); m.push().move(cx, cy, 3).rotZ(a); m.extrude('y', [[18, 0], [23, 0], [21.4, 4], [18.6, 11], [18, 11]], -2.4, 2.4, S.white, { bevel: 0.4 }); m.pop(); }
    ringRail(m, cx, cy, 15, 17.4, { mat: S.yellow });
    m.lathe(cx, cy, [[11, 15], [9, 19], [9, 26], [10.4, 28], [10.4, 30]], S.steelLight, { n: 16, bands: [S.steelDark, S.white, S.steelLight, S.steelDark] });
    m.detail(() => { for (let i = 0; i < 8; i++) { const a = TAU * (i / 8); m.push().move(cx, cy, 19).rotZ(a).box(8.8, -0.7, 0, 9.8, 0.7, 7, S.steelDark).pop(); } K.bolts(m, [cx - 8, cy, 30], [cx + 8, cy, 30], 2); });
    K.tray(m, [[33, 40, 6], [36, 40, 6]], 4);
    K.run(m, [[31, 22, 8], [40, 22, 8], [44, 27, 8]], 1.2, S.copper, { n: 6 });

    m.part('head', { pivot: [cx, cy, 30] });
    m.cyl(cx, cy, 30, 33, 11, 10.4, S.house, { n: 16 });
    for (const s of [-1, 1]) m.extrude('y', [[-6, 33], [6, 33], [3.4, 45], [-3.4, 45]].map(([x, z]) => [cx + x, z]), cy + s * 8 - 1.6, cy + s * 8 + 1.6, S.white, { bevel: 0.5 });
    m.rod([cx, cy - 11, 42.4], [cx, cy + 11, 42.4], 2.6, S.steelDark, { n: 10 });
    m.box(cx - 6, cy - 5, 33, cx + 2, cy + 5, 38, S.steelDark, { bevel: 0.8 });
    // The dish, 24 units in radius, on ribs that show from behind
    m.push().move(cx, cy, 43).rotY(Math.PI / 2 - 0.86);
    const R = 24, bowl = (q) => 3 + 12 * q * q;
    m.lathe(0, 0, [[0, bowl(0) - 1.4], [R * 0.4, bowl(0.4) - 1.2], [R * 0.75, bowl(0.75) - 1], [R, bowl(1) - 0.4]], M.steel('steel:4.8', { px: 8, py: 7 }), { n: 20, open: true, smooth: true });
    m.lathe(0, 0, [[R, bowl(1) - 0.4], [R + 0.8, bowl(1) + 0.4], [R - 0.8, bowl(1) + 0.6]], S.house, { n: 20, open: true, bottom: null });
    m.lathe(0, 0, [[R - 0.8, bowl(1) + 0.6], [R * 0.75, bowl(0.75)], [R * 0.4, bowl(0.4)], [0, bowl(0)]], M.steel('white:5.2', { px: 8, py: 7, rivets: false, seam: 0.8 }), { n: 20, open: true, bottom: null, smooth: true });
    m.cyl(0, 0, -3, 3, 5, 6.4, S.steelDark, { n: 10 });
    m.detail(() => {
        for (let i = 0; i < 10; i++) m.push().rotZ((i * TAU) / 10).extrude('y', [[3, -2], [R * 0.5, bowl(0.5) - 2.6], [R * 0.94, bowl(0.94) - 1.4], [R * 0.94, bowl(0.94) - 0.8], [R * 0.5, bowl(0.5) - 1], [3, 1]], -0.5, 0.5, S.steel).pop();
        m.lathe(0, 0, [[R * 0.62, bowl(0.62) - 1.4], [R * 0.62 + 0.6, bowl(0.62) - 2], [R * 0.66, bowl(0.66) - 1.4]], S.steelDark, { n: 20, open: true, bottom: null });
    });
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 + 0.5; m.rod([Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, bowl(0.86)], [Math.cos(a) * 1.4, Math.sin(a) * 1.4, 27], 0.55, S.steelLight, { n: 5 }); }
    m.lathe(0, 0, [[1.2, 24], [2.6, 25], [2.6, 29], [1.4, 31]], S.house, { n: 10 });
    m.ball(0, 0, 32, 1.2, S.red, { n: 6, rows: 4 });
    m.point('beam', 0, 0, 33);
    m.pop();
    m.anim('GASPST_A', { kind: 'spin', part: 'head', axis: [0, 0, 1], turnsPerSecond: 0.06 });

    m.group('yard', 0.65);
    transformer(m, 62, 5, 3, { wires: [[31, 14, 18]], front: '-y' });
    K.rail(m, [[58, 3.4], [76.4, 3.4], [76.4, 16]], 3, 5);
    K.drums(m, 73, 70, 3, [[0, 0, S.house], [-4, 2.4]]);
    K.crate(m, 66, 67, 3, 5, 5, 4.4);
    K.lamp(m, 36, 75, 3, 17, S.pipeDark, { side: '-y' });
    m.point('fire', 26, 66, 23).point('fire', 60, 50, 16).point('door', 3, 37, 3);
    for (const hole of [[30, 68, 20, 10], [62, 54, 12, 8], [8, 14, 18, 8], [54, 46, 60, 6]]) m.hole(...hole);
}

// ---------------------------------------------------------------- robot control centre
export function robotControl(m) {
    const cx = 34, cy = 36;
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.group('hall', 0.1);
    // Round hall with slanted armour, a ring of windows and a control dome
    m.prism(oct(cx, cy, 31), 3, 19, wall, { taper: 0.92, top: S.roof });
    m.prism(oct(cx, cy, 30), 19, 21.4, S.concreteLight, { bevel: 0.6, top: S.roof });
    m.prism(oct(cx, cy, 20), 21.4, 30, M.bands(S.white, [[2, 7, M.glass('glass:3.4', { px: 5, py: 9, frame: 'steel:2.4', lit: 0.15 })]]), { taper: 0.94, top: S.steelDark });
    m.cyl(cx, cy, 30, 32, 17, 16.4, S.house, { n: 18 });
    m.dome(cx, cy, 32, 14.4, 11, M.glass('glass:3.8', { px: 6, py: 5, frame: 'white:5' }), { n: 18, rows: 5 });
    m.detail(() => { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.pipe(Array.from({ length: 5 }, (_, k) => { const q = (k / 4) * 1.35; return [cx + Math.cos(a) * 14.9 * Math.cos(q), cy + Math.sin(a) * 14.9 * Math.cos(q), 32 + 11.4 * Math.sin(q)]; }), 0.6, S.white, { n: 4 }); } });
    for (let i = 0; i < 8; i++) { const a = TAU * ((i + 0.5) / 8); if (i !== 0) { m.push().move(cx, cy, 3).rotZ(a); m.extrude('y', [[27, 0], [33.6, 0], [32, 5], [27.8, 16.6], [27, 16.6]], -2, 2, S.white, { bevel: 0.4 }); m.pop(); } }
    m.detail(() => { for (const i of [2, 3, 4, 5, 6]) { const a = TAU * (i / 8); m.push().move(cx, cy, 3).rotZ(a).move(27.6, 0, 0).rotY(-0.14); for (const y of [-7, 0.6]) { m.box(0.2, y, 7, 0.9, y + 6.4, 13, S.white); m.box(0.4, y + 0.6, 7.6, 1.1, y + 5.8, 12.4, S.pane); } m.pop(); } });
    m.group('mast', 0.4);
    m.cyl(cx, cy, 43, 45, 4, 3, S.steelDark, { n: 10 });
    m.lathe(cx, cy, [[2, 45], [1.6, 60], [1.2, 74]], S.steelLight, { n: 8 });
    // Rings of the transmitter, smaller towards the top
    m.part('sender', { pivot: [cx, cy, 58] });
    [[9, 54], [7, 61], [5, 68]].forEach(([R, z], k) => { m.torus(cx, cy, z, R, 0.9, k === 1 ? S.white : S.house, { n: 16, k: 5 }); for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 + k; m.beam([cx, cy, z], [cx + Math.cos(a) * R, cy + Math.sin(a) * R, z], 0.6, 0.6, S.steelDark); } });
    m.anim('GAROBO_A', { kind: 'spin', part: 'sender', axis: [0, 0, 1], turnsPerSecond: 0.25 });
    m.part('mast');
    m.ball(cx, cy, 76, 2.2, S.blue, { n: 8, rows: 5 });
    beacon(m, 'lamp0', cx + 14, cy - 6, 32, { r: 1.1, seconds: 1.6 });

    m.group('gate', 0.25);
    m.box(58, 28, 3, 68, 46, 18, S.white, { bevel: 1, top: S.house });
    K.shutter(m, '+x', 68, 31, 3, 12, 11, S.steel);
    m.detail(() => m.box(68, 30, 16.4, 69, 44, 17.4, S.hazard));
    m.group('yard', 0.6);
    // Charging place with a robot tank on it
    m.prism(oct(62, 62, 13.6), 3, 4.4, S.house, { top: deckPlate });
    m.push().move(62, 62, 4.4).rotZ(0.6);
    m.lathe(0, 0, [[4, 0.6], [8.4, 2], [9, 4], [7, 6], [3, 6.6]], S.steelDark, { n: 14, bands: [S.gun, S.house, S.cream, S.steelDark] });
    m.box(-4, -3.4, 6, 4, 3.4, 10, S.cream, { bevel: 1 }); m.box(3.6, -1.6, 7.2, 4.4, 1.6, 8.8, S.blue);
    m.rod([3, 0, 9.4], [12, 0, 10], 0.9, S.gun, { n: 6 });
    m.pop();
    m.box(74, 58, 3, 77, 66, 12, S.steel, { bevel: 0.5, side: S.house });
    m.detail(() => { m.cable([74, 62, 11], [68, 62, 7], 2.4, 0.5, S.black, { sway: 0.3 }); m.box(73.6, 60, 8, 74, 64, 11, S.green); });
    K.dish(m, 68, 14, 17, 7, -0.7, 0.6); m.lathe(68, 14, [[4, 3], [3.4, 5], [1.6, 6], [1.4, 14]], S.steelLight, { n: 10 });
    cooler(m, 6, 66, 3, 10, 8, 5.4, 1.1);
    K.duct(m, [[16, 70, 6], [22, 70, 6], [22, 62, 6]], 3.4, 3.4);
    K.run(m, [[8, 8, 3], [8, 8, 10], [16, 16, 10]], 1.1, S.copper, { n: 6 }); K.valve(m, 11, 11, 10, 1.1);
    K.crate(m, 36, 70, 3, 6, 6, 5); K.drums(m, 46, 73, 3, [[0, 0, S.house], [4, 0.4]]);
    K.ladder(m, '-y', 32, 7.6, 3, 21, { cage: false });
    K.lamp(m, 75.4, 75.4, 3, 18, S.pipeDark, { side: '-y' });
    m.point('door', 70, 37, 3).point('fire', 50, 50, 22).point('fire', 20, 26, 28);
    for (const hole of [[54, 50, 18, 9], [24, 26, 34, 8], [8, 40, 14, 7]]) m.hole(...hole);
}

// ---------------------------------------------------------------- weather controller
export function weatherControl(m) {
    const c = 60;
    m.group('base');
    m.prism(oct(c, c, 60), 0, 3, S.slab, { taper: 0.985 });
    m.prism(oct(c, c, 53), 3, 4.4, S.house, { taper: 0.985, top: S.slab });
    K.stairs(m, 53, 106, 0, 8, 14, '+y', S.concrete, { rail: S.white });

    m.group('hall', 0.1);
    const panes = M.glass('glass:3.2', { px: 6, py: 10, frame: 'steel:2.4', lit: 0.12 });
    m.prism(oct(c, c, 45), 4.4, 24, M.bands(plate, [[1.6, 5, S.house], [-2.4, -1, S.steelDark]]), { taper: 0.94, top: S.roof });
    m.prism(oct(c, c, 43), 24, 26, S.concreteLight, { bevel: 0.6, top: S.roof });
    // Every side has a bay of windows; the front has the gate
    for (let i = 0; i < 8; i++) {
        const a = TAU * (i / 8);
        m.push().move(c, c, 4.4).rotZ(a).move(40.6, 0, 0);
        if (i === 2) { m.box(0, -8, 0, 4, 8, 15, S.white, { bevel: 0.8, top: S.house }); m.box(4, -5, 0, 4.6, 5, 11, S.steelDark); m.detail(() => { m.box(4.6, -4.4, 0.4, 5, -0.3, 10.4, S.pane); m.box(4.6, 0.3, 0.4, 5, 4.4, 10.4, S.pane); m.box(4, -6, 12, 5, 6, 13, S.warm); }); }
        else { m.box(-3, -11, 5.6, 1.4, 11, 15.4, S.steelDark, { bevel: 0.6, side: panes }); m.detail(() => { for (const y of [-11.2, -5.7, -0.4, 5, 10.4]) m.box(1.4, y, 5.4, 2.2, y + 0.8, 15.6, S.white); for (const z of [5.2, 15]) m.box(1.4, -11.2, z, 2, 11.2, z + 0.8, S.white); }); }
        m.pop();
    }
    for (let i = 0; i < 8; i++) { const a = TAU * ((i + 0.5) / 8); m.push().move(c, c, 0).rotZ(a); m.extrude('y', [[42, 3], [53, 3], [51, 9], [41, 32], [38, 32], [38, 24]], -2.6, 2.6, S.white, { bevel: 0.6 }); m.detail(() => m.box(50.4, -1.4, 4, 53.4, 1.4, 8, S.house)); m.pop(); }
    cooler(m, 22, 50, 26, 10, 8, 5.4, 1.2); cooler(m, 54, 88, 26, 10, 8, 5.4, 0.9);
    for (const [x, y] of [[90, 62], [90, 52]]) K.vent(m, x, y, 26, 2.4, 6);
    m.point('steam', 90, 62, 33);
    K.antenna(m, 36, 30, 26, 26, { bars: 3 }); K.hatch(m, 66, 24, 26);
    K.ladder(m, '-y', 58.5, 17.6, 4, 27, { cage: false });

    m.group('tower', 0.35);
    m.prism(oct(c, c, 24), 26, 42, S.white, { taper: 0.82, sides: [S.white, M.bands(S.white, [[4, 11, M.glass('glass:3.2', { px: 5, py: 9, frame: 'steel:2.4' })]])], top: S.steelDark });
    m.cyl(c, c, 42, 46, 21.6, 21.6, S.house, { n: 20 });
    ringRail(m, c, c, 46, 20.4, { n: 16 });
    m.lathe(c, c, [[14, 46], [10, 50], [8, 55], [9.6, 58]], S.steelLight, { n: 16, bands: [S.steelDark, S.steelLight, S.steelDark] });
    // Four claws hold the globe
    m.group('claws', 0.5);
    for (let i = 0; i < 4; i++) {
        const a = TAU * (i / 4) + 0.4, p = (r, z) => [c + r * Math.cos(a), c + r * Math.sin(a), z];
        m.pipe([p(17, 45), p(23, 54), p(24.4, 66), p(21, 80), p(15, 90)], 2.6, S.white, { n: 7, r1: 1.2 });
        m.ball(...p(14.4, 91), 2.4, S.blue, { n: 8, rows: 5 });
        m.detail(() => { m.pipe([p(20, 48), p(25.6, 56), p(26.8, 66), p(23.4, 79)], 0.6, S.copper, { n: 4 }); for (const [r, z] of [[23, 54], [24.4, 66], [21, 80]]) m.ball(...p(r, z), 3, S.steelDark, { n: 7, rows: 4 }); });
        m.point('lightning', ...p(14.4, 91));
    }
    m.group('globe', 0.6);
    m.part('sphere', { pivot: [c, c, 70] });
    m.ball(c, c, 70, 14, storm, { n: 18, rows: 10 });
    m.part('globe');
    m.anim('GAWETH_E', { kind: 'spin', part: 'sphere', axis: [0, 0, 1], turnsPerSecond: 0.08 });
    m.part('halo', { pivot: [c, c, 70], casts: false });
    m.push().move(c, c, 70).rotX(0.36);
    hoop(m, 17.6, 1.1, S.house, { n: 22, clamps: 4 });
    m.pop();
    m.part('globe');
    m.anim('GAWETH_E.1', { kind: 'spin', part: 'halo', axis: [0, -Math.sin(0.36), Math.cos(0.36)], turnsPerSecond: 0.3 });
    // Lightning between the claws while the storm is ready
    const tip = (i) => { const a = TAU * (i / 4) + 0.4; return [c + 14.4 * Math.cos(a), c + 14.4 * Math.sin(a), 91]; };
    arcs(m, 'GAWETH_G', tip(0), [c, c, 84], { count: 3, seconds: 0.3, amp: 2.6 });
    arcs(m, 'GAWETH_G.1', tip(2), [c, c, 84], { count: 3, seconds: 0.36, amp: 2.6 });
    m.point('storm', c, c, 96);

    m.group('yard', 0.7);
    // Measuring field: wind cups, a rain gauge, a weather box
    m.rod([20, 98, 3], [20, 98, 22], 0.7, S.white, { n: 6 });
    m.part('cups', { pivot: [20, 98, 22] });
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; m.beam([20, 98, 22.6], [20 + 4.6 * Math.cos(a), 98 + 4.6 * Math.sin(a), 22.6], 0.5, 0.5, S.steelDark); m.ball(20 + 5 * Math.cos(a), 98 + 5 * Math.sin(a), 22.6, 1.4, S.house, { n: 6, rows: 4 }); }
    m.part('yard');
    m.anim('cups', { kind: 'spin', part: 'cups', axis: [0, 0, 1], turnsPerSecond: 0.8 });
    m.box(26, 90, 6, 32, 96, 12, S.white, { side: S.louvre, front: S.louvre, back: S.louvre }); m.detail(() => { for (const [x, y] of [[26.4, 90.4], [31, 90.4], [26.4, 95], [31, 95]]) m.box(x, y, 3, x + 0.7, y + 0.7, 6, S.white); m.hip(26, 90, 32, 96, 12, 2, S.steelDark, 0.8); });
    transformer(m, 92, 20, 3, { front: '+x' }); K.drums(m, 24, 26, 3, [[0, 0, S.house], [3.6, -2.6]]); K.crate(m, 94, 92, 3, 6, 6, 5);
    K.lamp(m, 38, 112, 3, 20, S.pipeDark, { side: '+x' }); K.lamp(m, 82, 112, 3, 20, S.pipeDark, { side: '-x' });
    m.point('fire', 92, 76, 26).point('fire', 40, 88, 26).point('door', c, 108, 3);
    if (m.damaged) m.detail(() => m.cable([78, 74, 44], [92, 84, 26], 6, 0.45, S.black, { sway: 0.5 }));
    for (const hole of [[94, 78, 18, 10], [40, 96, 16, 9], [72, 76, 38, 8], [24, 46, 20, 9], [66, 52, 72, 7]]) m.hole(...hole);
}

// ---------------------------------------------------------------- chronosphere
export function chronosphere(m) {
    const cx = 80, cy = 60, zc = 40;
    m.group('base');
    m.prism([[2, 14], [14, 2], [146, 2], [158, 14], [158, 106], [146, 118], [14, 118], [2, 106]], 0, 3.4, S.slab, { taper: 0.985 });
    m.prism(oct(cx, cy, 56, 16), 3.4, 6.4, S.steelDark, { taper: 0.97, top: deckPlate });
    m.prism(oct(cx, cy, 47, 16), 6.4, 8.4, S.house, { taper: 0.98, top: M.steel('steel:4.6', { px: 16, py: 16 }) });
    m.prism(oct(cx, cy, 26, 16), 8.4, 10, S.steelDark, { taper: 0.97, top: S.grille });
    m.detail(() => {
        // Marks and lamps let into the floor
        for (let i = 0; i < 16; i++) { const a = TAU * (i / 16); m.push().move(cx, cy, 8.4).rotZ(a).poly([[29, -0.8, 0.1], [41, -0.8, 0.1], [41, 0.8, 0.1], [29, 0.8, 0.1]], [0, 0, 1], i % 4 ? S.white : S.yellow).pop(); }
        for (const [y, s] of [[4, 1], [116, -1]]) for (const x of [30, 60, 100, 130]) m.box(x, y - 1, 3.4, x + 6, y + 1, 3.8, S.grille);
    });
    K.stairs(m, 74, 111, 0, 3.4, 12, '+y', S.concrete);

    m.group('ring', 0.3);
    for (let i = 0; i < 8; i++) {
        const a = TAU * ((i + 0.5) / 8);
        m.push().move(cx, cy, 6).rotZ(a);
        m.box(45, -6, 0, 57, 6, 6, S.steelDark, { bevel: 1 });
        m.box(47, -4.6, 6, 55, 4.6, 10, S.house, { bevel: 0.8 });
        // Bowed arm with a tip that points at the sphere
        m.loft([[49, 3.6, 3.2, 10], [54, 3.2, 2.8, 20], [54, 2.8, 2.4, 30], [48, 2.2, 1.9, 40]].map(([x, w, d, z]) => [[x - d, -w, z], [x + d, -w, z], [x + d, w, z], [x - d, w, z]]), S.white, { crease: 1 });
        m.rod([47, 0, 40], [41, 0, 43], 2, S.steelDark, { n: 7, r1: 1.2 });
        m.ball(40, 0, 43.4, 2.3, S.blue, { n: 6, rows: 3 });
        m.detail(() => { m.box(57, -2, 1, 57.6, 2, 5, S.blue); m.pipe([[53, 3.6, 8], [57.6, 3.2, 20], [57.4, 2.6, 30], [50, 1.8, 41]], 0.6, S.copper, { n: 4 }); for (const z of [20, 30]) m.box(50.4, -3.6, z - 0.8, 57.6, 3.6, z + 0.8, S.steelDark, { bevel: 0.3 }); K.bolts(m, [46.4, -5, 6], [46.4, 5, 6], 3); });
        m.pop();
        m.point('lightning', cx + 40 * Math.cos(a), cy + 40 * Math.sin(a), 49.4);
    }
    K.tray(m, [[36, 98, 4.4], [48, 90, 7]], 3.4);
    m.group('core', 0.45);
    m.lathe(cx, cy, [[17, 10], [14, 14], [11, 16], [8, 22]], S.steelLight, { n: 16, bands: [S.steelDark, S.house, S.steelLight], top: S.dark });
    for (let i = 0; i < 4; i++) { const a = TAU * (i / 4) + 0.4; m.beam([cx + 15 * Math.cos(a), cy + 15 * Math.sin(a), 11], [cx + 7 * Math.cos(a), cy + 7 * Math.sin(a), 25], 2.2, 2.2, S.steelDark); }
    m.part('sphere', { pivot: [cx, cy, zc] });
    m.ball(cx, cy, zc, 14.4, M.glass('glass:4', { px: 7, py: 6, frame: 'white:4.4' }), { n: 16, rows: 8 });
    m.part('core');
    m.anim('GACSPH_E', { kind: 'spin', part: 'sphere', axis: [0, 0, 1], turnsPerSecond: 0.05 });
    [[19, 1.4, S.steelLight, 0.5, 0, 0.22], [23.4, 1.5, S.house, -0.7, 0.9, 0.16], [28, 1.6, S.white, 0.25, 2.1, 0.11]].forEach(([R, r, mat, tilt, yaw, turns], k) => {
        const name = `gyro${k}`;
        m.part(name, { parent: 'core', pivot: [cx, cy, zc], casts: false });
        m.push().move(cx, cy, zc).rotZ(yaw).rotX(tilt);
        hoop(m, R, r, mat, { n: 22, clamps: 4 });
        m.pop();
        m.part('core');
        m.anim(`GACSPH_E.${k + 1}`, { kind: 'spin', part: name, axis: k % 2 ? [Math.cos(yaw), Math.sin(yaw), 0] : [-Math.sin(yaw), Math.cos(yaw), 0], turnsPerSecond: turns });
    });
    const tip = (i) => { const a = TAU * ((i + 0.5) / 8); return [cx + 40 * Math.cos(a), cy + 40 * Math.sin(a), 49.4]; };
    m.detail(() => [0, 3, 5].forEach((i, k) => arcs(m, k ? `GACSPH_G.${k}` : 'GACSPH_G', tip(i), [cx + (tip(i)[0] - cx) * 0.34, cy + (tip(i)[1] - cy) * 0.34, zc + 3], { count: 3, seconds: 0.3 + k * 0.05, amp: 3 })));
    m.point('flash', cx, cy, zc);

    m.group('annex', 0.2);
    const pane = (a, w = 6) => ({ a, z: 10, w, h: 5.4 });
    block(m, 6, 84, 3.4, 36, 112, 20, wall, { '-x': [pane(88), pane(101)], '+y': [pane(9), pane(18), pane(27)], '-y': [pane(10)] });
    K.door(m, '+x', 36, 101, 3.4, 6, 9.8);
    cooler(m, 10, 89, 20, 9, 7, 5, 1.2);
    K.vent(m, 28, 92, 20, 2.2, 5); K.vent(m, 28, 102, 20, 1.8, 4.4); m.point('steam', 28, 92, 26);
    K.downpipe(m, '-x', 6, 97, 3.4, 19); K.ladder(m, '-y', 24, 84, 3.4, 22, { cage: false });
    block(m, 126, 86, 3.4, 153, 111, 17, wall, { roof: S.house, '+x': [pane(89), pane(102)], '-x': [], '+y': [pane(129), pane(144)], '-y': [pane(140)] });
    K.shutter(m, '-y', 129, 86, 3.4, 9, 9);
    m.lathe(140, 99, [[7, 17], [7, 19], [5, 21]], S.steelLight, { n: 12 }); m.detail(() => K.dish(m, 140, 99, 26, 8, 0.6, 0.6)); m.rod([140, 99, 21], [140, 99, 26], 1.6, S.steelDark, { n: 8 });
    K.antenna(m, 130, 107, 17, 24, { bars: 2 });

    m.group('yard', 0.65);
    for (const [x, front] of [[8, '-y'], [20, '-y']]) transformer(m, x, 8, 3.4, { w: 10, d: 9, h: 9, front, wires: [[34, 24, 8], [36, 22, 8]] });
    K.rail(m, [[6, 20], [6, 5], [33, 5], [33, 14]], 3.4, 5);
    // Coolant tanks with pipes into the platform
    for (const x of [128, 142]) K.tank(m, x, 14, 3.4, 6, 15, S.white, S.house, { n: 10, ladder: x < 130 ? '-y' : null });
    K.run(m, [[128, 20, 6], [128, 26, 6], [120, 32, 6]], 1.4, S.copper, { n: 6 }); K.run(m, [[142, 20, 6], [142, 30, 6], [128, 38, 6]], 1.4, S.pipe, { n: 6 }); K.valve(m, 142, 25, 6, 1.4);
    m.detail(() => { K.drums(m, 150, 30, 3.4, [[0, 0, S.house]]); K.crate(m, 44, 108, 3.4, 6, 6, 5); });
    for (const [x, y, side] of [[155, 60, '-x'], [5, 60, '+x']]) K.lamp(m, x, y, 3.4, 22, S.pipeDark, { side, reach: 6 });
    beacon(m, 'lamp0', 118, 113, 3.4, { r: 1.4, mat: S.amber, seconds: 1.4 }); beacon(m, 'lamp1', 42, 6, 3.4, { r: 1.4, mat: S.amber, seconds: 1.4, offset: 0.5 });
    banner(m, 152, 82, 3.4, 34, { w: 12, tall: 8, yaw: 0.8 });
    m.point('fire', 32, 108, 21).point('fire', 110, 90, 10).point('door', 80, 114, 0);
    if (m.damaged) m.detail(() => m.cable([36, 96, 18], [48, 88, 8], 4, 0.45, S.black, { sway: 0.5 }));
    for (const hole of [[36, 108, 16, 9], [112, 88, 8, 9], [54, 86, 8, 8], [152, 90, 14, 8], [88, 66, 50, 6]]) m.hole(...hole);
}
