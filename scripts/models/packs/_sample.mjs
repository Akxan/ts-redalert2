// One structure, one vehicle and one person: examples for everybody who writes models (see README.md).
import { K, M, S } from '../lib/kit.mjs';
import { circle, cutRect } from '../lib/Model.mjs';
import { PERSON } from '../lib/rig.mjs';

// ---------------------------------------------------------------- structure
function powerPlant(m) {
    const wall = M.bands(M.steel('cream:5.2', { px: 20, py: 13 }), [[2, 5.4, S.house], [-3, -1.6, S.steelDark]]);
    m.group('base');
    K.plinth(m, 1, 1, 79, 79, 3);
    m.detail(() => {
        for (const [x, y] of [[4, 73], [71, 40]]) m.box(x, y, 3, x + 5, y + 3, 3.3, S.grille);
        for (const y of [10, 38, 66]) K.bollard(m, 76, y, 3, 4);
    });

    m.group('hall', 0.08);
    m.box(7, 8, 3, 50, 70, 29, wall, { top: S.roof, skip: '+x +y -x -y' });
    const window = (a, w = 7) => ({ a, z: 13, w, h: 8, frame: S.white });
    K.facade(m, '+x', 50, 8, 70, 3, 29, wall, [28, 38, 48, 58].map((a) => window(a)));
    K.facade(m, '-x', 7, 8, 70, 3, 29, wall, [13, 24, 46, 57].map((a) => window(a)));
    K.facade(m, '+y', 70, 7, 50, 3, 29, wall, []);
    K.facade(m, '-y', 8, 7, 50, 3, 29, wall, [window(35, 9)]);
    K.parapet(m, 7, 8, 50, 70, 29);
    K.door(m, '+x', 50, 14, 3, 7, 10);
    K.shutter(m, '-y', 12, 8, 3, 16, 14, S.steel);
    // Glazed front with real mullions
    m.box(13, 70, 4, 44, 72, 23, S.steelDark, { bevel: 0.6 });
    m.poly([[14.5, 72.1, 5.4], [42.5, 72.1, 5.4], [42.5, 72.1, 21.4], [14.5, 72.1, 21.4]], [0, 1, 0], M.glass('glass:3.6', { px: 7, py: 8, frame: 'steel:2.4' }));
    m.detail(() => {
        for (const x of [14.2, 21.2, 28.2, 35.2, 42.2]) m.box(x, 72, 5, x + 0.7, 73, 21.8, S.white);
        for (const z of [5, 13, 21.2]) m.box(14.2, 72, z, 42.9, 72.8, z + 0.6, S.white);
    });
    for (const [side, x, y] of [['+x', 50, 24], ['-x', 7, 41], ['-x', 7, 9.4]]) K.downpipe(m, side, x, y, 3, 28);
    K.ladder(m, '-x', 7, 34, 3, 31);
    K.fusebox(m, '-y', 30, 8, 6);
    K.aircon(m, 10, 11, 29, 10, 8, 5.4, { turn: 'cooler0' });
    K.aircon(m, 23, 11, 29, 10, 8, 5.4, { turn: 'cooler1' });
    K.vent(m, 43, 14, 29, 2, 5);
    K.hatch(m, 41, 60, 29);
    m.anim('coolers', { kind: 'spin', part: 'cooler0', axis: [0, 0, 1], turnsPerSecond: 1.2 });
    m.anim('coolers1', { kind: 'spin', part: 'cooler1', axis: [0, 0, 1], turnsPerSecond: 0.9 });

    m.group('turbine', 0.3);
    for (const y of [32, 46, 60]) m.extrude('y', [[18, 29], [40, 29], [38, 34], [20, 34]], y - 2.4, y + 2.4, S.steelDark, { bevel: 0.6 });
    m.push().move(29, 24, 40).rotX(-Math.PI / 2);
    m.lathe(0, 0, [[4, 0], [8.4, 3], [9.4, 8], [9.4, 33], [10.8, 34], [10.8, 40], [10.2, 41.4], [8.8, 41.4], [8.6, 34]], S.steelLight, { n: 20, open: true, bands: [S.steelDark, S.steelDark, M.steel('white:5', { px: 10, py: 8 }), S.house, S.house, S.houseLight, S.steelDark, S.dark] });
    m.poly(circle(0, 0, 8.6, 20).map(([x, y]) => [x, y, 34.4]), [0, 0, 1], S.dark);
    m.detail(() => { for (const z of [12, 20, 28]) m.lathe(0, 0, [[9.4, z - 0.5], [10, z], [10, z + 0.8], [9.4, z + 1.3]], S.steelDark, { n: 20, open: true, bottom: null }); });
    m.pop();
    m.part('rotor', { pivot: [29, 62, 40] });
    m.push().move(29, 62, 40).rotX(-Math.PI / 2);
    for (let i = 0; i < 9; i++) m.push().rotZ((i * Math.PI * 2) / 9).poly([[1.6, -0.6, 0.3], [8.3, -1.9, 1], [8.3, 1.7, -0.6], [1.6, 0.8, -0.3]], [0, 0.35, 1], S.chrome).pop();
    m.lathe(0, 0, [[2.6, -0.6], [2.4, 1], [1.2, 2.6], [0, 3]], S.house, { n: 10, smooth: true, open: true });
    m.pop();
    m.anim('GAPOWR_A', { kind: 'spin', part: 'rotor', axis: [0, 1, 0], turnsPerSecond: 0.5 });

    m.group('stacks', 0.5);
    for (const y of [22, 51]) {
        m.prism(cutRect(53, y - 11, 75, y + 11, 5), 3, 9, S.concreteDark, { bevel: 1 });
        K.chimney(m, 64, y, 9, 62, 9, { mat: S.concreteLight, rings: 2, hoops: 2, ladder: y === 22 ? '-y' : '+y', lamps: true });
        m.point('chimney', 64, y, 63);
    }
    // Bridge between the stacks with a railing
    m.box(60, 29, 35, 68, 44, 36, S.grille, { front: S.steelDark, side: S.steelDark, back: S.steelDark });
    for (const x of [60.4, 67.6]) K.rail(m, [[x, 29], [x, 44]], 36, 4, S.yellow, { gap: 5 });
    for (const [y, z] of [[22, 22], [51, 22]]) K.run(m, [[50, y, z], [56, y, z]], 2.6);
    K.run(m, [[50, 34, 8], [57, 34, 8], [57, 39, 8], [50, 39, 8]], 1.2, S.copper);
    K.valve(m, 57, 36.5, 8, 1.2, [1, 0, 0]);

    m.group('yard', 0.65);
    for (const x of [54, 65]) {
        m.box(x, 66, 3, x + 9, 75, 11, S.steel, { bevel: 0.8, top: S.steelDark });
        m.detail(() => {
            for (let i = 0; i < 4; i++) m.box(x + 1 + i * 2, 75, 4, x + 1.7 + i * 2, 76.2, 10, S.steelDark);
            for (const q of [2.5, 6.5]) { m.lathe(x + q, 70.5, [[0.5, 11], [1.1, 11.6], [0.5, 12.2], [1.1, 12.8], [0.5, 13.4], [0.9, 14], [0.3, 14.8]], M.paint('brick:3', { kind: 'none' }), { n: 6 }); m.cable([x + q, 70.5, 14.6], [50, 64 + q * 0.4, 24], 2, 0.3, S.black, { sway: 0.4 }); }
        });
    }
    K.rail(m, [[52.4, 77.4], [76.4, 77.4], [76.4, 64.6]], 3, 5, S.yellow);
    K.crate(m, 53, 5, 3, 6, 6, 5);
    K.drums(m, 70, 5, 3, [[0, 0, S.house], [4.4, 0.6]]);
    K.lamp(m, 4, 4, 3, 16, S.pipeDark, { side: '+x' });
    m.point('fire', 46, 64, 29).point('fire', 20, 71, 14);

    for (const hole of [[48, 66, 27, 13], [64, 51, 60, 9], [18, 72, 13, 7], [9, 20, 24, 8]]) m.hole(...hole);
}

// ---------------------------------------------------------------- vehicle
function apocalypse(m) {
    const armour = M.steel('cream:5', { px: 12, py: 9, seam: 0.58 }), dark = M.steel('steel:3', { px: 10, py: 8 }), tooth = M.steel('stone:4', { px: 8, rivets: false, kind: 'metal' });
    m.part('body');
    K.tracks(m, { x0: -23, x1: 23, y: 12.6, w: 7, h: 10, wheels: 6 });
    m.extrude('y', [[-21, 3.2], [17, 3], [22.6, 7.4], [15.6, 12.4], [-21, 13]], -9, 9, armour, { sides: [S.gun, dark, armour, armour, dark] });
    m.both(() => {
        // Skirts: single plates with gaps between them, two of them in the colour of the player
        m.box(-23.4, 8.8, 10, 21, 16.6, 11.6, armour, { bevel: 0.6 });
        [[-23, 9], [-13.6, 8.6], [-4.6, 8.6], [4.4, 8.6], [13.4, 7.4]].forEach(([x, w], i) => m.box(x, 15.8, 5.4, x + w, 17.2, 11, i % 2 ? S.house : armour));
        m.box(-22, 9.4, 11.6, -13, 16, 14, armour, { bevel: 0.7 });
        m.box(-24, 11, 6.6, -22.8, 14, 8.4, S.tail);
        // Drums with spare fuel at the rear
        m.rod([-25.4, 6.4, 13.8], [-17.4, 6.4, 13.8], 3, S.house, { n: 8 });
        m.detail(() => {
            for (const x of [-23.6, -19.6]) m.rod([x, 6.4, 13.8], [x + 0.8, 6.4, 13.8], 3.25, S.steelDark, { n: 8 });
            m.box(-11, 10, 11.6, -2, 15.6, 14.2, dark, { bevel: 0.5 });
            m.box(-7.4, 15.4, 12.4, -5.6, 16, 13.4, S.pipe);
            m.box(-11.2, 12.4, 14.2, -1.8, 13, 14.7, S.pipeDark);
            m.pipe([[7, 11, 12], [12, 10.4, 12], [17, 11.6, 12], [19, 14, 12]], 0.35, S.pipeDark, { n: 4 });
            for (const x of [1.5, 3.4]) K.jerrycan(m, x, 12, 11.6, Math.PI / 2);
            K.headlamp(m, 19.6, 7.6, 11.2, 1.1);
            K.hook(m, 21.4, 5, 6);
            K.exhaust(m, [[-20, 2.6, 13], [-20, 2.6, 18], [-23, 2.6, 20.5]], 1.1);
        });
    });
    // Ram with teeth
    m.extrude('y', [[20.6, 3.4], [23.4, 2.4], [25, 5.6], [23.6, 9.2], [21.4, 8.4]], -12.4, 12.4, tooth, { bevel: 0.7 });
    for (const y of [-9.4, -3.2, 3.2, 9.4]) m.prism([[23.2, y - 1.6], [24, y - 1.6], [28, y], [24, y + 1.6], [23.2, y + 1.6]], 4.4, 7.4, tooth, { taper: 0.7, ox: -0.6 });
    m.detail(() => { m.box(-16, -5, 13, -7.4, 5, 13.8, S.louvreDark); K.links(m, 14.2, 0, 12.4, 1, 9); K.lid(m, 12, -5, 12.4, 2.2); });

    m.part('turret', { pivot: [-1, 0, 13] });
    m.cyl(-1, 0, 12.8, 14.2, 10, 10, S.gun, { n: 12, open: true, bottom: null });
    m.prism(cutRect(-14, -11, 10, 11, 5.4), 14, 17, S.house, { taper: 1.04 });
    m.prism(cutRect(-14.4, -11.4, 10.4, 11.4, 5.6), 17, 22, armour, { taper: 0.8, ox: -0.8, bevel: 0.8 });
    m.box(-18.6, -7, 15.4, -13, 7, 20.4, dark, { bevel: 1 });
    m.both(() => {
        // Rocket boxes with their tubes
        m.box(-9, 10.6, 17.6, 4, 16, 23.4, dark, { bevel: 0.7, side: S.gun });
        m.box(-3.6, 9, 19, 0, 10.8, 21.4, S.gun);
        m.detail(() => {
            m.box(-9.1, 10.7, 21.4, 4.1, 16.1, 22.2, S.house);
            for (const y of [12, 14.6]) for (const z of [19.1, 21.9]) m.rod([3.6, y, z], [4.6, y, z], 1.1, S.steelDark, { n: 6, top: M.flat('red:3') });
        });
    });
    m.detail(() => {
        for (const y of [-5.4, -2.7, 0, 2.7, 5.4]) m.box(-19.1, y - 0.3, 15.8, -18.5, y + 0.3, 20, S.pipe);
        K.lid(m, -4.6, 4, 22, 2.8);
        K.lid(m, -5, -4.4, 22, 2.2);
        // Vision blocks and a machine gun around the commander's hatch
        for (const a of [-0.8, 0, 0.8]) m.box(-4.6 + Math.cos(a) * 3.4 - 0.4, 4 + Math.sin(a) * 3.4 - 0.4, 22, -4.6 + Math.cos(a) * 3.4 + 0.4, 4 + Math.sin(a) * 3.4 + 0.4, 23, S.glassDark);
        m.beam([-4, 4, 23], [-4, 4, 25.2], 0.6, 0.6, S.gun);
        m.rod([-6, 4, 25.4], [3, 4, 25.6], 0.5, S.gun, { n: 5 });
        m.box(-5.6, 3.3, 24.8, -2.4, 4.7, 26, S.gun);
        K.aerial(m, -12, 6.6, 21, 13);
    });
    m.point('missile', 5, 13.3, 20.5).point('missile', 5, -13.3, 20.5);

    m.part('barrel', { parent: 'turret', pivot: [8, 0, 18] });
    m.box(7, -8, 14.8, 12.6, 8, 20.8, S.gun, { bevel: 1.4 });
    for (const y of [-4.4, 4.4]) K.barrel(m, 12, 34, y, 18, 1.7);
}

// ---------------------------------------------------------------- person
const fabric = (c) => M.paint(c, { grain: 0.3, spread: 3, kind: 'none', edge: 0.4 });
const RIFLEMAN = { skin: M.paint('skin:5.6', { edge: 0.3 }), shirt: fabric('olive:4.2'), trousers: fabric('olive:3.4'), helmet: M.paint('olive:3.6', { grain: 0.16, spread: 2, kind: 'none', casts: false }), boot: M.paint('ink:5', { kind: 'none', edge: 0.6 }), strap: M.paint('wood:2.6', { kind: 'none' }), vest: M.house({ px: 99, py: 99, kind: 'none' }), pouch: fabric('sand:3'), gun: M.paint('gun:3'), stock: M.paint('wood:3.6', { kind: 'none' }) };
// Limb hanging down from its joint. Balls cover the joints, so nobody sees that it has no lids and no inner side.
const sleeve = (m, profile, mat, n = 6) => m.oneSided(() => m.lathe(0, 0, profile, mat, { n, smooth: true, open: true, bottom: null }));
const limb = (m, r0, r1, l, mat) => sleeve(m, [[r1, -l], [r0, 0]], mat);
const joint = (m, z, r, mat) => m.ball(0, 0, z, r, mat, { n: 6, rows: 3 });
// Section of the body: rounded box around the spine, wider than deep.
const ring = (w, d, z, x = 0, n = 8) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.abs(c) ** 0.7 * d, Math.sign(s) * Math.abs(s) ** 0.7 * w, z]; });
function rifleman(m) {
    const { THIGH, SHIN, UPPER, FORE } = PERSON.lengths, L = RIFLEMAN;
    const arm = (s) => (q) => { joint(q, -0.1, 1.75, L.shirt); limb(q, 1.45, 1.2, UPPER, L.shirt); joint(q, -UPPER, 1.25, L.shirt); q.detail(() => q.box(-0.8, s * 1.1, -2.6, 0.8, s * 1.62, -1, L.vest)); };
    const fore = (q) => { limb(q, 1.25, 1, FORE - 0.8, L.shirt); joint(q, -FORE, 1.15, L.strap); };
    const thigh = (q) => { limb(q, 2, 1.6, THIGH, L.trousers); joint(q, -THIGH, 1.65, L.trousers); };
    const shin = (q) => { limb(q, 1.6, 1.3, SHIN, L.trousers); q.detail(() => q.box(0.7, -1, -1.4, 1.9, 1, 1.2, L.strap)); };
    const foot = (q) => { sleeve(q, [[1.5, -0.6], [1.4, 2.6]], L.boot); q.box(-1.4, -1.2, -0.9, 2.7, 1.2, 0.8, L.boot); };
    PERSON.dress(m, {
        hips(q) {
            q.loft([ring(2.7, 2, -1.2), ring(2.9, 2.1, 0), ring(2.8, 2, 1.4)], L.trousers);
            q.box(-2.3, -3, 0.5, 2.3, 3, 1.4, L.strap);
            q.detail(() => { q.box(1.9, -0.5, 0.45, 2.55, 0.5, 1.45, S.yellow); for (const y of [-2.6, 1.2]) q.box(1.5, y, -0.7, 2.9, y + 1.4, 1, L.pouch); q.box(-1, 2.7, -1.2, 1, 3.6, 0.9, L.pouch); });
        },
        chest(q) {
            q.move(0, 0, -1.2);
            q.loft([ring(2.7, 1.95, 1.2), ring(3.2, 2.2, 3.4)], L.shirt, { caps: false });
            q.loft([ring(3.25, 2.3, 3.2), ring(3.5, 2.35, 5.4), ring(3.3, 2, 7.7), ring(1.6, 1.3, 8.4)], L.vest);
            q.detail(() => { for (const y of [-2.4, -0.7, 1]) q.box(2, y, 3.6, 2.9, y + 1.4, 5.4, L.pouch); for (const y of [-2, 1.4]) q.box(1.6, y, 5.6, 2.45, y + 0.6, 7.6, L.strap); });
            q.box(-4.7, -2.3, 2, -1.9, 2.3, 7, L.pouch, { bevel: 0.7 });
            q.rod([-3.3, -2.7, 7.7], [-3.3, 2.7, 7.7], 1.05, L.shirt, { n: 5 });
            q.detail(() => { for (const y of [-1.4, 1]) q.box(-4.95, y, 2, -4.6, y + 0.5, 7.2, L.strap); q.box(-5.2, -1.3, 2.8, -4.7, 1.3, 4.6, L.pouch); });
        },
        head(q) {
            sleeve(q, [[1.1, -1.4], [1.1, 0.2]], L.skin);
            q.lathe(0.2, 0, [[1, -0.8], [1.85, 0.1], [2.05, 3]], L.skin, { n: 8, smooth: true, open: true });
            q.detail(() => { q.box(1.85, -0.35, 0.7, 2.75, 0.35, 1.5, L.skin); for (const y of [-1.15, 0.6]) q.box(1.8, y, 1.3, 2.25, y + 0.55, 1.85, M.flat('ink:2')); });
            // The camera looks down on people: the helmet sits high and tilts back, so that the face can be seen.
            q.move(-0.35, 0, 0.75).rotY(-0.2);
            q.lathe(0, 0, [[2.4, 1.5], [3, 1.6], [2.7, 3.1], [1.6, 4.1], [0, 4.4]], L.helmet, { n: 8, smooth: true, open: true });
            sleeve(q, [[2.96, 2.05], [2.82, 2.7]], L.vest, 8);
        },
        armL: arm(-1), armR: arm(1), foreL: fore, foreR: fore, thighL: thigh, thighR: thigh, shinL: shin, shinR: shin, footL: foot, footR: foot,
        weapon(q) {
            q.box(-4.4, -0.45, -0.7, 0.2, 0.45, 0.7, L.stock);
            q.box(-0.4, -0.6, -0.2, 5.4, 0.6, 1.2, L.gun);
            q.rod([5.4, 0, 0.6], [11, 0, 0.6], 0.42, L.gun, { n: 5 });
            q.box(1.4, 0.4, -2, 3.4, 2, 0.6, L.pouch);
            q.detail(() => { for (const [x, z] of [[0.6, 1.2], [10.2, 0.9]]) q.box(x, -0.25, z, x + 0.5, 0.25, z + 0.7, L.gun); });
            q.point('muzzle', 11.4, 0, 0.6);
        },
    });
}
const { sin, cos, abs, max, PI } = Math, TURN = PI * 2;
const carry = { at: [2.6, 2.6, 3.6], dir: [0.8, -0.55, 0.3] }, aimed = { at: [2.7, 2.2, 6.3], dir: [1, -0.1, 0.02] };
const standing = { z: 11.6, L: [0.8, -2.5], R: [-1, 2.5], gun: carry };
const clips = {
    Ready: PERSON.clip({ seconds: 2.4, poses: 6 }, (t) => ({ ...standing, z: 11.6 + sin(t * TURN) * 0.12, head: { yaw: sin(t * TURN) * 0.3, pitch: 0 } })),
    Walk: PERSON.clip({ seconds: 0.8, poses: 8 }, (t) => {
        const a = t * TURN, step = (q) => [sin(q) * 5.2, undefined, 0.9 + max(0, cos(q)) * 2.6], tip = (q) => (cos(q) > 0 ? 0.5 * cos(q) : 0) - max(0, sin(q)) * 0.25;
        return { ...standing, z: 11.1 + abs(cos(a)) * 0.6, lean: 0.14, roll: sin(a) * 0.05, L: step(a), R: step(a + PI), foot: [tip(a), tip(a + PI)] };
    }),
    FireUp: PERSON.clip({ seconds: 0.6, loop: false, poses: 6 }, (t, i) => { const kick = [0, 0.9, 0.4, 0.9, 0.4, 0][i]; return { z: 10.9, lean: 0.12 - kick * 0.05, L: [3.2, -2.2], R: [-3, 2.8], gun: { ...aimed, at: [aimed.at[0] - kick, aimed.at[1], aimed.at[2]] } }; }),
    Prone: PERSON.clip({ seconds: 1 }, () => ({ z: 2.6, lean: 1.42, level: 0.95, knee: [0, 1, 0], hx: -4, L: [-15, -2.8, 1.3], R: [-15, 3, 1.3], foot: [1.45, 1.45], gun: { at: [-2, 2.4, 9.4], dir: [-0.14, -0.04, 1], hold: 4 }, el: [0.4, -1, 0], er: [0.4, 1, 0] })),
};

export const models = {
    GAPOWR: { kind: 'building', foundation: [2, 2], states: ['damaged'], build: powerPlant },
    MTNK: { kind: 'vehicle', build: apocalypse },
    GI: { kind: 'person', rig: 'person', build: rifleman },
};
export const rigs = { person: { parts: PERSON.parts, clips } };
