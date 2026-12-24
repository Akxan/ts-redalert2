// Iron curtain, nuclear silo, psychic sensor, and the psychic beacon and amplifier of Yuri.
import { K, M, S, TAU, aircon, arcs, brass, brick, circle, climb, coil, copper, dish, drums, finish, hall, hash, insulator, iron, ironDark, lampPost, later, oct, pylon, resting, stone, stoneDark, stoneLight, tank, transformer, trefoil, vent } from './kit.mjs';

const plate = M.steel('gun:3.8', { px: 10, py: 10 }), pale = M.steel('cream:4.8', { px: 11, py: 11, seam: 0.6 });
const polar = (cx, cy, r, a, z) => [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
// Everything drawn by fn once per direction, x = outwards from (cx, cy).
const around = (m, cx, cy, n, turn, fn) => { for (let i = 0; i < n; i++) { m.push().move(cx, cy, 0).rotZ((TAU * (i + turn)) / n); fn(i); m.pop(); } return m; };
// Ring that turns, tilted by `lean`: a part of its own with the animation `anim`. 120
function gyro(m, name, anim, [x, y, z], R, r, mat, { lean = 0.4, speed = 0.3, n = 20, studs = 4, stud = brass } = {}) {
    const home = m.now;
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
    m.push().move(x, y, z).rotX(lean);
    m.torus(0, 0, 0, R, r, mat, { n, k: 4 });
    m.detail(() => around(m, 0, 0, studs, 0.5, () => m.box(R - r * 1.7, -r * 1.5, -r * 1.7, R + r * 1.7, r * 1.5, r * 1.7, stud, { bevel: r * 0.4 })));
    m.pop();
    m.now = home;
    return m.anim(anim, { kind: 'spin', part: name, axis: [0, 0, 1], turnsPerSecond: speed });
}
// Glowing ball inside a cage of light: the core of the devices.
const core = (m, x, y, z, r, inner, outer) => { m.ball(x, y, z, r, inner, { n: 12, rows: 7 }); return m.detail(() => m.oneSided(() => m.ball(x, y, z, r + 0.5, outer, { n: 14, rows: 8 }))); };
// Light that is brightest at its edge, with veins and holes: the skin of a ball of energy.
const indexOf = (name) => M.LAMP[name] ?? M.GLOW[name];
const energy = (hot, body) => M.make((o, s, t, w, h, X, Y, Z, seed) => { const q = hash(Math.floor(s / 1.3), Math.floor(t / 1.3), seed); o.index = q > 0.86 ? indexOf(hot) : q > 0.62 ? indexOf(body) : 0; }, { cut: true, edge: 0, casts: false });

// ---------------------------------------------------------------- iron curtain
export function NAIRON(m) {
    const cx = 60, cy = 60, orb = [cx, cy, 62];
    m.group('base');
    m.box(2, 2, 0, 118, 118, 0.8, M.concrete('stone:4.2', { px: 19, py: 19, ties: false }));
    m.prism(oct(cx, cy, 60), 0.8, 4, stoneDark, { taper: 0.97, bevel: 0.8 });
    m.prism(oct(cx, cy, 53), 4, 9, M.bands(stone, [[2, 4.4, S.house]]), { taper: 0.97 });
    m.prism(oct(cx, cy, 43, 16), 9, 12, S.hazard, { taper: 0.99, top: plate });
    // Trench of red light between two steel rings
    m.lathe(cx, cy, [[39, 12], [39, 13.4], [36, 13.4], [36, 12.2]], iron, { n: 24, open: true, bottom: null });
    m.lathe(cx, cy, [[33, 12.2], [33, 13.4], [30, 13.4], [28.6, 12]], iron, { n: 24, open: true, bottom: null });
    m.detail(() => around(m, cx, cy, 24, 0, (i) => m.box(33.6, -2.4, 12, 35.4, 2.4, 12.8, i % 2 ? S.red : M.light('fire'))));

    m.group('claws', 0.24);
    around(m, cx, cy, 6, 0.5, () => {
        // Curved claw: iron core, side plates in the colour of the player, copper ball in its tip
        m.extrude('y', [[52, 4], [36, 4], [35, 20], [31, 38], [24, 54], [16.6, 66], [17.6, 70], [22.4, 69], [33, 56], [42, 40], [49, 22]], -2.6, 2.6, iron, { bevel: 0.6 });
        for (const s of [-1, 1]) m.extrude('y', [[49.4, 8], [39, 8], [38, 21], [34, 38], [28.4, 50], [31, 52], [38.6, 39], [45, 22]], s * 3.1 - 0.6, s * 3.1 + 0.6, S.house);
        m.box(46, -4.6, 4, 55, 4.6, 9.6, stoneDark, { bevel: 0.8 });
        m.push().move(16.4, 0, 69).rotY(-0.9).cyl(0, 0, -1, 2, 2.4, 1.8, S.steelDark, { n: 6 }).ball(0, 0, 4, 2.7, copper, { n: 8, rows: 5 }).pop();
        m.detail(() => {
            for (const [a, b, c] of [[42, 12.6, 0], [40, 24, 0.14], [36.4, 35, 0.3], [31, 46, 0.5]]) m.push().move(a, 0, b).rotY(-c).box(-8, -3.4, -0.9, 6, 3.4, 0.9, S.steelDark).pop();
            m.pipe([[50.6, 0, 9], [51, 0, 20], [44, 0, 40], [34.6, 0, 56], [23, 0, 70]], 0.9, S.black, { n: 5 });
            for (const y of [-3, 3]) m.cyl(53, y, 9.6, 10.8, 0.7, 0.7, S.pipe, { n: 5 });
        });
    });

    m.group('core', 0.5);
    m.prism(oct(cx, cy, 20, 12), 12, 18, S.house, { taper: 0.86, top: ironDark });
    coil(m, cx, cy, 18, 42, 13.6, 9.6, 4, { n: 14 });
    m.lathe(cx, cy, [[5, 41], [10.6, 43], [12.4, 46], [12, 48], [9, 47], [4, 45]], brass, { n: 16, open: true });
    m.detail(() => around(m, cx, cy, 6, 0, () => { m.beam([16.4, 0, 18], [12.6, 0, 43], 1.6, 1.6, iron); insulator(m, 26, 0, 12, 8, 1.8, { discs: 2, n: 6 }); m.beam([26, 0, 20], [12, 0, 24], 0.8, 0.8, copper); }));
    core(m, ...orb, 10, M.light('red'), energy('hot', 'amber'));
    gyro(m, 'ring0', 'NAIRON_A', orb, 15, 1.2, S.steelLight, { lean: 0.5, speed: 0.34 });
    gyro(m, 'ring1', 'NAIRON_AB', orb, 18.6, 1, brass, { lean: -0.8, speed: -0.22, stud: copper });
    // Charging: sparks jump from the claws to the ball, then the ball swells
    const tip = (i) => polar(cx, cy, 13.8, (TAU * (i + 0.5)) / 6, 72), lit = M.light('hot');
    arcs(m, 'NAIRON_F', tip(0), [cx + 5, cy + 3, 66], { count: 4, seconds: 0.4, amp: 3, r: 0.6, steps: 5, mat: lit });
    arcs(m, 'NAIRON_FB', tip(2), [cx - 5, cy + 2, 66], { count: 4, seconds: 0.5, amp: 3, r: 0.6, steps: 5, mat: lit });
    arcs(m, 'NAIRON_FC', tip(4), [cx, cy - 6, 66], { count: 4, seconds: 0.45, amp: 3, r: 0.6, steps: 5, mat: lit });
    const home = m.now, swell = [];
    for (let i = 0; i < 3; i++) { m.now = home; swell.push(`swell${i}`); m.part(`swell${i}`, { casts: false }); m.oneSided(() => m.ball(...orb, 11.4 + i * 1.2, i === 1 ? lit : energy('hot', 'fire'), { n: 10, rows: 6 })); }
    m.now = home;
    m.anim('NAIRON_G', { kind: 'frames', parts: swell, seconds: 0.48 });
    resting(m, 'NAIRON_G', [cx, cy, orb[2] + 10]);

    // Control room, transformers and cables in the corners
    m.group('yard', 0.62);
    hall(m, [4, 4, 25, 22], 0, 15, { bay: 9.6, win: { w: 5.4, h: 5.4, z: 6 }, blind: { '-x': true, '-y': [0] }, crown: 2.4, foot: 2, lit: 0.8, wide: 2, deep: 0.7 });
    m.box(2.6, 2.6, 15, 26.4, 23.4, 17.4, S.house, { bevel: 0.7, top: S.roofDark });
    K.door(m, '+x', 25, 6, 0, 5, 9.6);
    aircon(m, 6, 6, 17.4, 8, 7, 4.6, { turn: 'cooler' });
    m.anim('cooler', { kind: 'spin', part: 'cooler', axis: [0, 0, 1], turnsPerSecond: 1 });
    dish(m, 19, 16, 22, 4.4, 0.8, 0.7, S.steel, S.cream);
    m.cyl(19, 16, 17.4, 21.4, 1, 0.8, iron, { n: 6 });
    const heads = [...transformer(m, 100, 5, 0, 11, 10, 9), ...transformer(m, 5, 100, 0, 11, 10, 9)];
    m.detail(() => heads.forEach((p, i) => m.cable(p, polar(cx, cy, 40, i < 3 ? -0.8 : 2.4, 13 + (i % 3)), 3, 0.5, S.black, { sway: 0.2, steps: 4 })));
    K.fusebox(m, '-y', 10, 4, 4, 6, 7);
    K.crate(m, 104, 108, 0, 7, 7, 7);
    drums(m, 113, 102, 0, [[0, 0, S.house], [0, 4.4, S.olive]]);
    lampPost(m, 116, 22, 0, 18, S.pipeDark, { side: '-x' });
    lampPost(m, 22, 116, 0, 18, S.pipeDark, { side: '-y' });
    finish(m, { fire: [[92, 78, 20], [60, 60, 46], [20, 18, 18]], holes: [[96, 84, 24, 11], [44, 96, 10, 9], [24, 22, 12, 7], [30, 28, 30, 7]] });
}

// ---------------------------------------------------------------- nuclear silo
// Upper half of a rocket, from the floor of the silo to its tip, 52 high.
function rocket(m, x, y, z) {
    const skin = M.steel('white:4.8', { px: 9, py: 12, seam: 0.66 });
    m.push().move(x, y, z);
    m.lathe(0, 0, [[8.4, 0], [8.4, 19], [8.4, 23], [7, 29], [4.4, 39], [1.4, 47], [0.3, 52]], skin, { n: 16, smooth: true, bands: [skin, S.house, M.steel('team:3.6', { px: 9, py: 12 }), S.house, S.house, S.house], bottom: S.dark, top: iron });
    m.detail(() => { around(m, 0, 0, 2, 0.25, () => m.push().move(8.3, 0, 10).rotY(TAU / 4).cyl(0, 0, 0, 0.6, 4, 4, trefoil, { n: 12 }).pop()); around(m, 0, 0, 4, 0, () => m.box(8.2, -0.7, 0, 9.2, 0.7, 21, S.steelDark)); });
    return m.pop();
}
export function NAMISL(m) {
    const cx = 74, cy = 74, bunker = [7, 7, 58, 34], RIM = 12;
    m.group('base');
    K.plinth(m, 2, 2, 118, 118, 3);
    m.detail(() => { for (const [x, y] of [[100, 26], [26, 104]]) m.box(x, y, 3, x + 6, y + 3, 3.25, S.grille); });

    m.group('silo', 0.12);
    m.lathe(cx, cy, [[43, 3], [41.6, 8], [31.4, 8]], stone, { n: 8, from: TAU / 16, to: (TAU * 17) / 16, open: true, bottom: null });
    m.lathe(cx, cy, [[37, 8], [36, RIM], [29, RIM], [29, 9]], stoneDark, { n: 24, open: true, bottom: null, bands: [S.hazard, stoneLight, iron] });
    // Shaft: walls that look inwards, rings of lamps, darkness at the bottom
    m.lathe(cx, cy, [[29, RIM], [29, 3.1]], ironDark, { n: 24, open: true, bottom: null });
    m.poly(oct(cx, cy, 29, 24).map(([a, b]) => [a, b, 3.1]), [0, 0, 1], S.dark);
    m.detail(() => {
        around(m, cx, cy, 12, 0.5, (i) => { m.box(28, -1.4, 5, 29, 1.4, 7, i % 3 ? S.warm : S.red); m.cyl(33, 0, RIM, RIM + 1, 0.9, 0.9, S.pipe, { n: 5 }); });
        around(m, cx, cy, 8, 0, () => m.extrude('y', [[36, 8], [41, 8], [36, RIM]], -1.4, 1.4, S.house));
    });
    // Rails on both sides for the two halves of the lid
    for (const s of [-1, 1]) m.box(cx - 5 - 41, cy + s * 27 - 1.6, 8, cx + 46, cy + s * 27 + 1.6, RIM + 1.4, S.steelDark);
    const home = m.now, lid = M.steel('steel:3.8', { px: 12, py: 12 });
    m.part('missile', { pivot: [cx, cy, 0] });
    rocket(m, cx, cy, -41);
    m.anim('NAMISL_G', { kind: 'slide', part: 'missile', way: [0, 0, 43], seconds: 7 });
    for (const [s, name, anim] of [[1, 'lidA', 'NAMISL_F'], [-1, 'lidB', 'NAMISL_FB']]) {
        m.now = home;
        m.part(name, { pivot: [cx, cy, RIM] });
        const n = 10, half = Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n - TAU / 4; return [cx + s * 30.6 * Math.cos(a), cy + 30.6 * Math.sin(a)]; });
        m.prism(s > 0 ? half : half.slice().reverse(), RIM + 0.2, RIM + 4.4, lid, { bevel: 0.8 });
        m.box(Math.min(cx, cx + s * 2.6), cy - 30, RIM + 0.3, Math.max(cx, cx + s * 2.6), cy + 30, RIM + 5, S.hazard);
        m.box(Math.min(cx + s * 9, cx + s * 22), cy - 20, RIM + 4.4, Math.max(cx + s * 9, cx + s * 22), cy + 20, RIM + 5.8, S.house, { bevel: 0.5 });
        m.detail(() => { for (const y of [-24, 0, 24]) m.box(Math.min(cx + s * 4, cx + s * 27), cy + y - 1.2, RIM + 4.4, Math.max(cx + s * 4, cx + s * 27) - (y ? 6 : 0), cy + y + 1.2, RIM + 6.6, S.steelDark); for (const y of [-27, 27]) m.box(cx + s * 9 - 4, cy + y - 2.6, RIM - 2, cx + s * 9 + 4, cy + y + 2.6, RIM + 4.6, iron, { bevel: 0.4 }); });
        m.anim(anim, { kind: 'slide', part: name, way: [s * 27, 0, 0], seconds: 7 });
    }
    m.now = home;

    // Service tower with platforms and a swinging arm
    m.group('gantry', 0.36);
    m.box(10, 56, 3, 34, 80, 6, stoneDark, { bevel: 0.7 });
    pylon(m, 22, 68, 6, 98, 17, 12, S.house, { card: M.truss('steel:4.4'), r: 0.9, frames: 5 });
    m.box(17.4, 63.4, 6, 26.6, 72.6, 96, S.mesh, { skip: 'top bottom' });
    for (const z of [38, 62, 86]) { m.box(12, 58, z, 36, 78, z + 1.6, S.grille, { side: S.hazard }); m.detail(() => K.rail(m, [[35, 58.4], [12.6, 58.4], [12.6, 77.6], [35, 77.6]], z + 1.6, 3.6, S.yellow, { gap: 9 })); }
    m.box(13, 59, 97, 31, 77, 104, S.house, { bevel: 0.8, top: S.roofDark, side: M.fields(S.house, [[0.16, 0.24, 0.84, 0.76, S.glass]]) });
    K.antenna(m, 17, 63, 104, 16, { bars: 2 });
    for (const [z, len] of [[47, 27], [72, 30]]) { m.beam([32, 74, z], [32 + len * 0.45, 74, z], 3, 3, S.yellow); m.detail(() => m.pipe([[30, 76, z + 1], [36, 76.4, z - 5], [32 + len * 0.45, 75, z - 1]], 0.6, S.black, { n: 5 })); }
    climb(m, '-x', 13.4, 66, 6, 97, { cage: false });

    m.group('bunker', 0.2);
    hall(m, bunker, 3, 22, { bay: 12.6, win: { w: 6.4, h: 5, z: 9 }, mat: stone, pier: stoneLight, blind: { '+x': true, '+y': [2], '-x': [1] }, lit: 0.8, crown: 3 });
    m.box(5.6, 5.6, 22, 59.4, 35.4, 25, S.house, { bevel: 0.8, top: S.roofDark });
    m.push().move(58, 20.5, 13).rotY(TAU / 4);
    m.lathe(0, 0, [[8, 0], [8, 1.4], [6.8, 1.6]], S.hazard, { n: 16, open: true, bottom: null }).lathe(0, 0, [[6.8, 0.4], [6.2, 1.4], [2, 2]], iron, { n: 16 });
    m.detail(() => m.torus(0, 0, 2.8, 2.8, 0.45, brass, { n: 10, k: 4 }));
    m.pop();
    m.push().move(45.4, 34.4, 14).rotX(-TAU / 4).cyl(0, 0, 0, 1, 5, 4.8, trefoil, { n: 14 }).pop();
    dish(m, 18, 16, 32, 7, 0.7, 0.7, S.steel, S.cream);
    m.cyl(18, 16, 25, 31, 2, 1.4, iron, { n: 8 });
    vent(m, 34, 14, 25, 2, 5);
    vent(m, 34, 26, 25, 2, 5);
    aircon(m, 42, 11, 25, 10, 8, 5.4, { turn: 'cooler' });
    m.anim('cooler', { kind: 'spin', part: 'cooler', axis: [0, 0, 1], turnsPerSecond: 1 });
    K.door(m, '-y', 28.6, 7, 3, 5.6, 10);
    climb(m, '-x', 7, 24, 3, 26, { cage: false });
    K.fusebox(m, '-y', 47, 7, 6, 6, 8);

    m.group('yard', 0.58);
    tank(m, 72, 17, 3, 8, 18, S.steelLight, S.house, { n: 14, ladder: '-y' });
    tank(m, 92, 17, 3, 8, 18, S.cream, S.house, { n: 14, ladder: null });
    K.run(m, [[72, 17, 25], [72, 17, 28], [92, 17, 28], [92, 17, 25]], 1.5, copper, { gap: 60 });
    K.run(m, [[82, 24, 7], [82, 34, 7], [80, 40, 7]], 2, S.pipe, { gap: 60 });
    K.valve(m, 82, 29, 9.4, 2);
    transformer(m, 104, 8, 3, 10, 12, 9);
    m.detail(() => { K.rail(m, [[104, 30], [115, 30], [115, 115], [30, 115], [30, 100]], 3, 5, S.yellow, { gap: 11 }); });
    K.sign(m, '+x', 116, 92, 3, 7, 7, trefoil, { post: 5 });
    K.crate(m, 8, 92, 3, 7, 7, 7);
    K.crate(m, 9, 103, 3, 6, 6, 6);
    drums(m, 20, 108, 3, [[0, 0, S.yellow], [4.4, 0.4, S.yellow], [2, 4, S.house]]);
    for (const [x, y, side] of [[112, 112, '-x'], [112, 36, '-x'], [36, 112, '-y']]) lampPost(m, x, y, 3, 20, S.pipeDark, { side });
    later(m, 'steam', cx + 34, cy - 34, 9);
    later(m, 'steam', cx - 34, cy + 34, 9);
    finish(m, { fire: [[48, 26, 26], [96, 96, 13], [22, 68, 64]], holes: [[54, 32, 18, 11], [104, 98, 10, 10], [24, 74, 50, 7], [10, 12, 18, 7]] });
}

// ---------------------------------------------------------------- psychic devices
// Half-moon shaped claws that hold a ball of violet light.
function grip(m, cx, cy, n, turn, z0, z1, r, thick, plateMat) {
    const h = z1 - z0;
    return around(m, cx, cy, n, turn, () => {
        const arc = (R, k) => Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [R * Math.sin(Math.PI * (0.22 + t * 0.66)) * (1 - k) + R * 0.16 * k, z0 + h * t]; });
        m.extrude('y', [...arc(r + 3, 0), ...arc(r - 2, 0.02).reverse()], -thick, thick, iron, { crease: 30 });
        m.detail(() => m.extrude('y', [...arc(r + 4.2, 0).slice(1, 5), ...arc(r + 1.6, 0).slice(1, 5).reverse()], -thick * 0.62, thick * 0.62, plateMat));
    });
}
export function NAPSIS(m) {
    const cx = 40, cy = 40, orb = [cx, cy, 78], violet = M.light('plasma');
    m.group('base');
    K.plinth(m, 2, 2, 78, 78, 3);
    m.prism(oct(cx, cy, 34), 3, 9, M.bands(stone, [[2.4, 4.6, S.house]]), { taper: 0.96 });
    m.group('foot', 0.14);
    m.prism(oct(cx, cy, 25), 9, 28, M.bands(brick, [[0, 2.4, stoneDark], [-3, 0, stone]]), { taper: 0.86, top: stoneDark });
    m.detail(() => { around(m, cx, cy, 8, 0, (i) => { if (i === 1 || i === 5) return; m.box(21, -3, 14, 23.4, 3, 22, S.steelDark, { bevel: 0.4, front: i % 3 ? S.glass : S.warm }); m.box(20.6, -3.8, 12.8, 24, 3.8, 14, stoneLight); }); });
    around(m, cx, cy, 8, 0.5, () => { m.extrude('y', [[33, 5], [26, 5], [18, 28], [21, 28], [28, 14], [33, 9]], -1.9, 1.9, stoneLight, { bevel: 0.4 }); });
    K.door(m, '+y', 37.2, 63.4, 9, 5.6, 10.4);
    m.box(35, 62, 21, 45, 68, 22.6, S.house, { bevel: 0.5 });
    K.stairs(m, 36, 68, 3, 9, 8, '+y', stoneDark);

    m.group('column', 0.34);
    m.lathe(cx, cy, [[17, 28], [18, 30], [18, 33], [12, 36], [9, 44], [9, 52], [13, 57], [13, 60], [6, 61]], iron, { n: 16, bands: [S.house, S.house, ironDark, iron, iron, iron, S.house, ironDark] });
    m.detail(() => { for (const z of [45, 48, 51]) m.torus(cx, cy, z, 9.4, 1.1, copper, { n: 16, k: 5 }); around(m, cx, cy, 4, 0, () => m.pipe([[17, 0, 31], [19, 0, 40], [14, 0, 50], [12.4, 0, 57]], 1.1, S.black, { n: 5 })); });

    m.group('head', 0.52);
    grip(m, cx, cy, 4, 0.5, 58, 100, 21, 2.2, S.house);
    around(m, cx, cy, 4, 0.5, () => m.ball(8.6, 0, 101, 2.4, copper, { n: 9, rows: 5 }));
    core(m, ...orb, 9.4, M.light('plasma'), energy('white', 'plasma'));
    gyro(m, 'halo0', 'NAPSIS_A', orb, 13.6, 1, S.steelLight, { lean: 0.35, speed: 0.4 });
    gyro(m, 'halo1', 'NAPSIS_AB', orb, 16.4, 0.8, brass, { lean: -0.9, speed: -0.26 });
    arcs(m, 'NAPSIS_AC', polar(cx, cy, 8, TAU / 8, 100), [cx + 3, cy + 3, 86], { count: 4, seconds: 0.6, amp: 3, r: 0.5, steps: 5, mat: violet });

    m.group('yard', 0.64);
    dish(m, 12, 14, 15, 5.4, 3.6, 0.7, S.steel, S.cream);
    m.cyl(12, 14, 3, 14, 1.7, 1.2, iron, { n: 7 });
    transformer(m, 62, 5, 3, 10, 9, 8);
    K.antenna(m, 70, 70, 3, 40, { bars: 4, mat: S.house });
    K.fusebox(m, '-y', 34, 15, 11, 6, 8);
    K.crate(m, 6, 66, 3, 6, 6, 6);
    m.detail(() => m.cable([70, 70, 34], [cx + 12, cy + 12, 58], 4, 0.45, S.black, { sway: 0.3 }).cable([67, 11, 15], [cx + 14, cy - 14, 30], 3, 0.45, S.black, { sway: 0.2 }));
    lampPost(m, 12, 74, 3, 16, S.pipeDark, { side: '+x', reach: 3 });
    finish(m, { fire: [[54, 54, 30], [40, 50, 58]], holes: [[56, 58, 20, 9], [30, 60, 14, 7], [46, 48, 50, 6]] });
}
export function NAPSYB(m) {
    const cx = 40, cy = 40, orb = [cx, cy, 90];
    m.group('base');
    m.prism(oct(cx, cy, 40), 0, 4, stoneDark, { taper: 0.96, bevel: 0.8 });
    m.prism(oct(cx, cy, 32), 4, 9, M.bands(iron, [[1.4, 3.4, S.house]]), { taper: 0.94, top: plate });
    m.detail(() => around(m, cx, cy, 8, 0.5, (i) => { m.box(29, -3, 9, 32.6, 3, 10, i % 2 ? M.light('plasma') : S.grille); m.cyl(35, 0, 4, 5.4, 1, 1, S.pipe, { n: 5 }); }));

    // Three fins that wind up around a glowing shaft
    m.group('shaft', 0.24);
    m.lathe(cx, cy, [[11, 9], [8, 24], [6, 46], [7, 62], [11, 68], [11, 72], [6, 73]], M.bands(ironDark, [[8, 9.4, M.light('plasma')], [22, 23.4, M.light('plasma')], [36, 37.4, M.light('plasma')]]), { n: 14 });
    around(m, cx, cy, 3, 0.25, () => {
        m.extrude('y', [[30, 8], [20, 8], [13, 28], [8, 50], [8, 68], [13, 74], [13, 58], [18, 36], [27, 18]], -2.4, 2.4, iron, { bevel: 0.6, crease: 30 });
        for (const s of [-1, 1]) m.extrude('y', [[27, 11], [21, 11], [14.6, 29], [11, 47], [13.6, 48], [17.4, 33], [24.6, 19]], s * 2.8 - 0.5, s * 2.8 + 0.5, S.house, { bevel: 0.3 });
        m.detail(() => { m.pipe([[24, 0, 9], [28.6, 0, 20], [19.6, 0, 38], [14.6, 0, 60], [12, 0, 70]], 0.9, S.black, { n: 5 }); for (const [x, z] of [[22, 16], [15, 34], [11, 54]]) m.box(x - 5, -3.4, z, x + 3.6, 3.4, z + 1.6, S.steelDark); });
    });
    m.group('head', 0.5);
    grip(m, cx, cy, 3, 0.75, 70, 112, 21, 2.2, S.house);
    around(m, cx, cy, 3, 0.75, () => m.ball(8.6, 0, 113, 2.2, copper, { n: 8, rows: 5 }));
    core(m, ...orb, 9, M.light('plasma'), energy('white', 'plasma'));
    gyro(m, 'halo0', 'NAPSYB_A', orb, 14, 1, brass, { lean: 0.5, speed: 0.4 });
    arcs(m, 'NAPSYB_AB', polar(cx, cy, 8, TAU / 4, 111), [cx, cy + 3, 98], { count: 4, seconds: 0.6, amp: 3, r: 0.5, steps: 5, mat: M.light('plasma') });

    m.group('yard', 0.64);
    transformer(m, 64, 4, 0, 10, 9, 8);
    transformer(m, 4, 64, 0, 9, 10, 8);
    m.detail(() => m.cable([70, 10, 12], [cx + 16, cy - 16, 20], 3, 0.5, S.black, { sway: 0.2 }).cable([10, 70, 12], [cx - 16, cy + 16, 20], 3, 0.5, S.black, { sway: 0.2 }));
    K.fusebox(m, '+y', 37, 69, 4, 6, 7);
    lampPost(m, 74, 74, 0, 16, S.pipeDark, { side: '-x' });
    finish(m, { fire: [[58, 50, 12], [40, 48, 68]], holes: [[60, 56, 8, 8], [44, 50, 50, 7]] });
}
export function NAPSYA(m) {
    const cx = 80, cy = 80, orb = [cx, cy, 108], violet = M.light('plasma'), corners = [[24, 24], [136, 24], [136, 136], [24, 136]];
    m.group('base');
    K.plinth(m, 2, 2, 158, 158, 3);
    m.prism(oct(cx, cy, 64), 3, 10, stone, { taper: 0.97, bevel: 0.8 });
    m.prism(oct(cx, cy, 54), 10, 18, M.bands(iron, [[2, 5.4, S.house]]), { taper: 0.94, top: plate });
    m.detail(() => around(m, cx, cy, 16, 0, (i) => m.box(47, -4, 18, 49.6, 4, 19, i % 2 ? violet : S.grille)));
    for (const [side, x, y] of [['+y', cx, 139], ['+x', 139, cy]]) K.stairs(m, side === '+y' ? x - 7 : x, side === '+y' ? y : y - 7, 3, 10, 14, side, stoneDark);

    m.group('drum', 0.2);
    m.lathe(cx, cy, [[42, 18], [41, 36], [38, 41], [28, 50], [20, 55], [16, 60]], pale, { n: 20, bands: [pale, S.house, iron, iron, ironDark], top: ironDark });
    around(m, cx, cy, 12, 0.5, (i) => {
        m.detail(() => m.extrude('y', [[46.6, 18], [39, 18], [39, 42], [26, 53], [24, 50], [42, 36]], -1.8, 1.8, iron));
        m.detail(() => m.push().rotZ(TAU / 24).move(40.8, 0, 28).rotY(TAU / 4 + 0.05).lathe(0, 0, [[4.6, 0], [4.6, 1.4], [3.6, 1.4], [3.6, 0.4]], S.steelDark, { n: 10, open: true, bottom: null }).poly(circle(0, 0, 3.6, 10).map(([a, b]) => [a, b, 0.5]), [0, 0, 1], i % 3 ? violet : S.glassDark).pop());
    });
    m.group('coil', 0.34);
    coil(m, cx, cy, 58, 80, 15, 12, 3, { n: 16 });
    m.lathe(cx, cy, [[6, 80], [16, 82], [18, 86], [17, 88], [12, 87], [4, 84]], brass, { n: 14, open: true });

    m.group('head', 0.5);
    grip(m, cx, cy, 6, 0.5, 50, 140, 38, 3, S.house);
    around(m, cx, cy, 6, 0.5, () => m.ball(12, 0, 141, 3, copper, { n: 7, rows: 4 }));
    core(m, ...orb, 16, violet, energy('white', 'plasma'));
    gyro(m, 'halo0', 'NAPSYA_A', orb, 22, 1.4, S.steelLight, { lean: 0.4, speed: 0.3 });
    gyro(m, 'halo1', 'NAPSYA_AB', orb, 26, 1.2, brass, { lean: -0.8, speed: -0.2 });

    // Relay towers in the corners, wired to the drum
    m.group('relays', 0.42);
    corners.forEach(([x, y], i) => {
        m.prism(oct(x, y, 15), 3, 8, stoneDark);
        m.lathe(x, y, [[10, 8], [7, 20], [5.6, 40], [9, 46], [9, 50], [4, 51]], iron, { n: 8, bands: [S.house, iron, iron, S.house, ironDark] });
        m.push().move(x, y, 0); m.detail(() => around(m, 0, 0, 4, 0, () => m.beam([13, 0, 8], [6.6, 0, 30], 1.6, 1.6, iron))); m.pop();
        grip(m, x, y, 3, 0.25 + i * 0.25, 48, 74, 13, 1.5, S.house);
        m.ball(x, y, 60, 5.4, violet, { n: 8, rows: 4 });
        const a = Math.atan2(cy - y, cx - x), [p, q] = [x + Math.cos(a) * 12, y + Math.sin(a) * 12];
        K.run(m, [[p, q, 6], [x + Math.cos(a) * 26, y + Math.sin(a) * 26, 6]], 2.4, copper, { gap: 60 });
        m.detail(() => m.cable([x, y, 46], polar(cx, cy, 36, a + TAU / 2, 44), 7, 0.6, S.black, { sway: 0.2 }));
    });
    corners.forEach(([x, y], i) => { const a = Math.atan2(cy - y, cx - x); arcs(m, `NAPSYA_A${'CDEF'[i]}`, [x + Math.cos(a) * 5, y + Math.sin(a) * 5, 62], polar(cx, cy, 15, a + TAU / 2, 104), { count: 2, seconds: 0.5 + i * 0.07, amp: 5, r: 0.6, steps: 5, mat: violet }); });

    m.group('yard', 0.64);
    for (const [x, y] of [[66, 6], [82, 6]]) transformer(m, x, y, 3, 11, 9, 9);
    for (const y of [66, 84]) tank(m, 11, y, 3, 6, 15, S.steelLight, S.house, { n: 10, ladder: null });
    hall(m, [130, 56, 154, 72], 3, 17, { bay: 8, win: { w: 4.6, h: 5.4, z: 5 }, crown: 2.4, foot: 2, lit: 0.8, wide: 2, deep: 0.7 });
    m.box(128.6, 54.6, 17, 155.4, 73.4, 19.4, S.house, { bevel: 0.7, top: S.roofDark });
    dish(m, 142, 64, 25, 5, 0.6, 0.7, S.steel, S.cream);
    m.cyl(142, 64, 19.4, 24.4, 1.4, 1, iron, { n: 7 });
    K.crate(m, 62, 146, 3, 7, 7, 7);
    drums(m, 74, 150, 3, [[0, 0, S.house], [4.4, 0.4, S.olive]]);
    for (const [x, y, side] of [[154, 104, '-x'], [104, 154, '-y'], [54, 6, '+y']]) lampPost(m, x, y, 3, 20, S.pipeDark, { side });
    finish(m, { fire: [[112, 104, 24], [80, 100, 62], [142, 64, 20]], holes: [[112, 110, 20, 14], [70, 116, 34, 10], [130, 130, 20, 8], [148, 70, 12, 7]] });
}
