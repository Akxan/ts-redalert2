// Allied defences: pillbox, prism tower, patriot, grand cannon, gap generator, lamp post.
import { circle } from '../lib/Model.mjs';
import { noise3 } from '../lib/noise.mjs';
import { oct } from '../lib/parts.mjs';
import { K, M, S, TAU, around, beacon, loop, ringRail, turn } from './common.mjs';

const C = 20, EIGHTH = TAU / 8;
const foot = (m, x, y, r) => m.prism(oct(x, y, r), 0, 2.4, S.slab, { taper: 0.97 });

// ---------------------------------------------------------------- pillbox
export function pillbox(m) {
    const shell = M.concrete('stone:5', { px: 13, py: 9 }), crown = M.concrete('cream:4.7', { px: 14, py: 9, kind: 'masonry' });
    m.group('base');
    foot(m, C, C, 19.6);
    m.group('bunker', 0.15);
    m.prism(oct(C, C, 16.6), 2.4, 8.6, shell, { taper: 0.96 });
    // Slit all round: the roof rests on eight pillars before a dark core
    m.prism(oct(C, C, 11.4), 8.6, 12.4, S.dark);
    around(m, C, C, 0, 8, EIGHTH / 2, () => m.extrude('z', [[10.6, -2.8], [16, -2], [16, 2], [10.6, 2.8]], 8.6, 12.4, shell));
    around(m, C, C, 0, 8, 0, (i) => {
        if (i % 2 === 0) {
            // Shutters of armour plate, half let down
            m.push().move(15.6, 0, 12.6).rotY(-0.9).box(-0.3, -4.4, -2.6, 0.4, 4.4, 0, S.steelLight).pop();
            m.detail(() => { for (const y of [-3, 3]) m.box(15, y - 0.5, 11.4, 16.4, y + 0.5, 12.6, S.steelDark); });
            return;
        }
        // Casemate of armour plate with a machine gun in its slot
        m.extrude('y', [[14, 6.6], [18.4, 6.6], [19, 8.6], [18.2, 14], [14, 14]], -5, 5, S.white, { bevel: 0.6 });
        m.box(18, -3.6, 8.9, 18.95, 3.6, 12, S.dark);
        m.ball(18.2, 0, 10.4, 1.8, S.steel, { n: 8, rows: 4 });
        K.barrel(m, 18.6, 23, 0, 10.4, 1);
        m.detail(() => {
            m.box(17.6, -4.6, 12.3, 20, 4.6, 13, S.house);
            for (const y of [-4.3, 4.3]) K.bolts(m, [18.8, y, 8], [18.4, y, 12], 3, [1, 0, 0]);
            m.box(18.4, 1.7, 9.4, 20.2, 2.3, 10.2, S.gun);
        });
    });
    m.prism(oct(C, C, 18), 12.4, 15.4, crown, { bevel: 0.7 });
    m.prism(oct(C, C, 16.6), 15.4, 17, S.house, { taper: 0.95 });
    m.prism(oct(C, C, 15), 17, 20.2, shell, { taper: 0.76 });
    m.prism(oct(C, C, 10), 20.2, 21.4, crown, { bevel: 0.5 });
    m.detail(() => {
        // Drip edge, lifting eyes and joints of the cast roof
        around(m, C, C, 0, 8, EIGHTH / 2, () => { m.box(14.4, -0.4, 17, 17, 0.4, 17.9, S.steelDark); m.pipe([[12.6, -0.9, 18.6], [13.2, -0.9, 20.2], [13.2, 0.9, 20.2], [12.6, 0.9, 18.6]], 0.3, S.steelDark, { n: 4 }); });
        around(m, C, C, 0, 8, 0, () => m.box(16.2, -4, 5.2, 16.5, 4, 5.8, S.concreteDark));
    });
    K.emblem(m, C, C, 21.4, 5, S.houseLight, 0.5);
    m.group('roof', 0.5);
    m.cyl(12.4, 12.4, 17.4, 20.4, 3.4, 3.2, S.steelDark, { n: 10 });
    m.cyl(12.4, 12.4, 20.4, 21.2, 3.6, 3.4, S.steel, { n: 10 });
    m.detail(() => { m.torus(12.4, 12.4, 21.5, 1.5, 0.3, S.pipe, { n: 8, k: 4 }); m.box(8.6, 11.6, 19.8, 9.6, 13.2, 21, S.steelDark); });
    K.vent(m, 28.6, 11.4, 18, 1.5, 4); K.vent(m, 11.4, 28.6, 18, 1.5, 4);
    K.antenna(m, 16.4, 9, 18, 16, { bars: 1 });
    // Periscope
    m.rod([27, 27, 18], [27, 27, 25], 0.8, S.steelDark, { n: 6 });
    m.box(26, 25.9, 24, 28.8, 28.1, 26.2, S.steelDark, { side: S.blue });
    K.spotlight(m, 31, 23, 17.4, [1, 0.3, -0.3]);
    m.group('yard', 0.6);
    // Entrance at the back, half behind sandbags
    K.door(m, '-x', C - 15.1, C - 2.4, 2.4, 4.8, 5.6);
    m.box(C - 18.4, C - 3.8, 8.6, C - 15, C + 3.8, 9.5, S.house);
    K.sandbags(m, [[39, 25.6], [39, 38.6], [25.6, 38.6]], 0, 2); K.sandbags(m, [[1.6, 27], [2.6, 37.4], [13, 38.6]], 0, 2);
    K.crate(m, 34, 3.4, 0, 4.4, 3.6, 3, S.olive, S.steelDark); K.jerrycan(m, 31, 4, 0, 0.4); K.jerrycan(m, 30.4, 6, 0, 0.9, S.house); K.fusebox(m, '-x', 4.4, 14, 3); K.drums(m, 4.6, 4.4, 0, [[0, 0, S.house]]);
    m.detail(() => { for (let i = 0; i < 5; i++) m.rod([33 + i * 0.9, 33, 2.4], [33 + i * 0.9, 33, 4], 0.35, S.yellow, { n: 5, r1: 0.1 }); m.box(32.4, 32.2, 1.6, 37.2, 33.8, 2.4, S.olive); });
    m.point('fire', 24, 24, 20);
    for (const hole of [[30, 28, 18, 7], [12, 26, 14, 5], [33, 14, 6, 5]]) m.hole(...hole);
}

// ---------------------------------------------------------------- prism tower
// Cut stone: every facet mirrors another piece of the sky.
const FACETS = ['glass:6.8', 'glass:4', 'glass:5.8', 'glass:3', 'white:6.4', 'glass:4.8'];
const crystal = M.make((o, s, t, w) => { M.set(o, FACETS[Math.floor((s / w) * 6) % 6], 0.9 + Math.floor(t / 4) * 0.06); if (M.mod(s, w / 6) < o.px) M.set(o, 'white:6.6'); }, { edge: 0, kind: 'none' });
export function prismTower(m) {
    const TOP = 64, strip = M.glass('glass:3', { px: 4, py: 6, frame: 'steel:2.6', lit: 0.1 });
    m.group('base');
    foot(m, C, C, 19.6);
    m.prism(oct(C, C, 15.4), 2.4, 11, M.bands(S.white, [[0, 2.4, S.steelDark], [4.4, 7, S.house]]), { taper: 0.86, top: S.steelDark });
    m.detail(() => {
        around(m, C, C, 0, 8, 0, (i) => { if (i % 2 === 0 && i !== 4) { m.box(13.2, -2.6, 4, 14.3, 2.6, 6.4, S.steelDark); m.box(14.2, -2, 4.6, 14.6, 2, 5.8, S.blue); } });
        around(m, C, C, 11, 8, 0, () => K.bolts(m, [11, -3, 0], [11, 3, 0], 3));
    });
    K.door(m, '-x', 6.4, 17.6, 2.4, 4.8, 7.4);
    m.group('shaft', 0.2);
    ringRail(m, C, C, 11, 12, { n: 10, h: 3 });
    m.prism(oct(C, C, 8.8), 11, 50, M.bands(S.white, [[2, 9, strip], [13, 20, strip], [24, 31, strip]]), { taper: 0.7, top: S.steelDark });
    // Four ribs carry the head; hoses run up between them
    around(m, C, C, 0, 4, EIGHTH, (i) => {
        m.extrude('y', [[5, 2.4], [18.6, 2.4], [17.8, 8], [12.4, 22], [9.4, 38], [9.2, 51], [5, 51]], -1.6, 1.6, S.white, { bevel: 0.5 });
        m.detail(() => { m.extrude('y', [[18.3, 4], [19, 4], [18.4, 8.4], [15.4, 16], [14.8, 15.6], [17.6, 8]], -1.1, 1.1, S.house); for (const [x, z] of [[11.6, 26], [10, 36], [9.4, 45]]) m.box(x - 1, -1.9, z, x + 0.6, 1.9, z + 1.4, S.steelDark); if (i % 2) m.pipe([[14.6, 2.2, 11], [11, 2.2, 24], [8.6, 2.2, 38], [8.4, 2.2, 50]], 0.55, S.copper, { n: 5 }); });
    });
    for (const [z, r] of [[22.4, 9.2], [33.4, 8.4], [44.4, 7.8]]) m.torus(C, C, z, r, 1.1, S.house, { n: 16, k: 5 });
    m.group('head', 0.45);
    m.lathe(C, C, [[7.4, 49], [11.4, 52], [11.4, 54], [8.4, 55.4]], S.steelLight, { n: 16, bands: [S.steelDark, S.house, S.steelLight], top: S.steelDark });
    around(m, C, C, 0, 4, EIGHTH, () => {
        m.pipe([[9.4, 0, 53.4], [12.4, 0, 58.6], [12, 0, 67], [8.4, 0, 74]], 1.25, S.white, { n: 6, r1: 0.75 });
        m.ball(7.9, 0, 74.7, 1.3, S.blue, { n: 6, rows: 4 });
        m.detail(() => { m.ball(12.4, 0, 58.6, 1.7, S.steelDark, { n: 6, rows: 4 }); m.ball(12, 0, 67, 1.5, S.steelDark, { n: 6, rows: 4 }); });
    });
    // Mirrors that throw the light into the stone
    around(m, C, C, 0, 4, 0, () => { m.push().move(9.6, 0, 55).rotY(0.42); m.box(-0.5, -2.8, 0, 0.5, 2.8, 6.4, S.steelDark, { back: S.chrome, bevel: 0.2 }); m.detail(() => m.beam([0.4, 0, 3], [1.6, 0, -1], 0.6, 1, S.steelDark)); m.pop(); });
    m.part('crystal', { pivot: [C, C, TOP] });
    const cut = (r, z) => circle(C, C, r, 6).map(([x, y]) => [x, y, z]);
    m.skin([cut(0.05, 54.6), cut(7.2, 62), cut(7.2, 65), cut(0.05, 78)], crystal, { crease: 1 });
    m.part('head');
    m.anim('GAPRIS_B', { kind: 'spin', part: 'crystal', axis: [0, 0, 1], turnsPerSecond: 0.12 });
    // Light climbs the tower before the shot
    const glow = M.light('cool'), steps = ['charge0', 'charge1', 'charge2', 'charge3'];
    steps.forEach((name, k) => {
        m.part(name, { parent: 'head', casts: false });
        if (k < 3) { const [z, r] = [[22.4, 10.6], [33.4, 9.8], [44.4, 9.2]][k]; m.torus(C, C, z, r, 0.7, glow, { n: 12, k: 4 }); }
        else around(m, C, C, 0, 4, EIGHTH, () => m.rod([7.9, 0, 74.7], [2.4, 0, 70], 0.6, glow, { n: 5 }));
        m.part('head');
    });
    m.anim('GAPRIS_A', { kind: 'frames', parts: steps, seconds: 0.6 });
    m.point('muzzle', C, C, TOP);
    m.group('yard', 0.6);
    K.fusebox(m, '-y', 14, 6.6, 4, 4, 5);
    m.detail(() => {
        K.drums(m, 5, 34, 0, [[0, 0, S.house]]); K.crate(m, 32, 33.4, 0, 4, 4, 3.4);
        // Power lines from the ground boxes into the ribs
        around(m, C, C, 0, 4, EIGHTH, () => { m.box(18.6, -1.8, 0, 21, 1.8, 3.6, S.steel, { bevel: 0.4 }); m.pipe([[19.6, 1, 3.4], [19, 1.8, 5.6], [17, 2, 7]], 0.45, S.black, { n: 4 }); });
    });
    K.rail(m, [[34, 4], [36, 6], [36, 12]], 0, 4);
    beacon(m, 'lamp0', 34.6, 6.4, 0, { r: 0.9, mat: S.amber, seconds: 1.8 });
    m.point('fire', 26, 26, 12);
    for (const hole of [[25, 25, 40, 6], [14, 26, 20, 6], [30, 12, 8, 5]]) m.hole(...hole);
}

// ---------------------------------------------------------------- patriot
// Missile lying along +X from (x, y, z) with its nose in front.
function missile(m, x, y, z, l) {
    m.push().move(x, y, z).rotY(TAU / 4);
    m.lathe(0, 0, [[0.9, 0], [1.1, 0.6], [1.1, l * 0.66], [0.8, l * 0.86], [0, l]], S.white, { n: 6, bands: [S.steelDark, S.white, S.red, S.red] });
    m.detail(() => { for (const a of [0, TAU / 4]) m.push().rotZ(a).box(-2, -0.12, 0.4, 2, 0.12, 2.6, S.steelDark).pop(); });
    return m.pop();
}
export function patriot(m) {
    m.group('base');
    foot(m, C, C, 19.6);
    m.prism(oct(C, C, 15), 2.4, 8, S.white, { taper: 0.9, sides: [S.white, S.house], top: S.steelDark });
    m.lathe(C, C, [[10.6, 8], [10.2, 9.6], [9, 10]], S.steelDark, { n: 18, top: S.gun });
    m.detail(() => {
        around(m, C, C, 0, 8, 0, (i) => { if (i % 2 === 0) { m.box(12.9, -3.4, 3.6, 14, 3.4, 6.8, S.louvre); } else { m.box(13, -0.9, 3.4, 14.4, 0.9, 7.4, S.steelLight, { bevel: 0.3 }); } });
        for (let i = 0; i < 12; i++) m.box(...turn(C, C, 9.8, i * TAU / 12).map((v) => v - 0.5), 9.4, ...turn(C, C, 9.8, i * TAU / 12).map((v) => v + 0.5), 10.4, S.steelLight);
    });
    K.ladder(m, '+y', 18.4, 33.6, 0, 8, { cage: false });
    ringRail(m, C, C, 8, 12.4, { n: 12, h: 3, mat: S.yellow });
    m.detail(() => {
        // Hazard edge of the platform, bolts, cable loom to the turntable
        around(m, C, C, 8, 8, 0, (i) => { m.poly([[11.4, -4.6, 0.1], [12.6, -5.1, 0.1], [12.6, 5.1, 0.1], [11.4, 4.6, 0.1]], [0, 0, 1], S.hazard); if (i % 2) K.bolts(m, [11.6, -2.6, 0.1], [11.6, 2.6, 0.1], 2); });
        for (const y of [-1, 0.2, 1.4]) m.pipe([[8.6, C + y - 6, 2.4], [8.2, C + y - 6, 6], [10, C + y - 5, 8.4]], 0.4, y > 1 ? S.copper : S.black, { n: 4 });
    });
    m.group('yard', 0.5);
    // Generator, spare missiles on a rack, cables to the ring
    m.box(2.4, 3, 0, 9.4, 9.4, 6, S.house, { bevel: 0.6, front: S.louvre }); K.vent(m, 5, 5.4, 6, 0.9, 2.6);
    m.detail(() => { m.pipe([[9, 8, 2], [11, 10, 1.4], [12.6, 11.6, 4]], 0.5, S.black, { n: 5 }); m.box(9.4, 4.4, 2, 9.7, 6.6, 4.4, S.green); });
    for (const x of [28, 36]) m.box(x, 31, 0, x + 1.2, 38.6, 2, S.steelDark);
    for (const [y, z] of [[32.8, 3], [36.6, 3], [34.7, 5]]) missile(m, 25.6, y, z, 13);
    K.rail(m, [[31, 3], [37, 3], [37, 9]], 0, 4); m.detail(() => K.drums(m, 34, 6, 0, [[0, 0, S.house]]));
    K.fusebox(m, '-y', 21, 6.6, 3, 4, 4.6); K.antenna(m, 4, 31, 0, 22, { bars: 2 }); K.valve(m, 10, 9.4, 1.8, 0.8);
    beacon(m, 'lamp0', 5, 36, 0, { r: 0.9, mat: S.amber, seconds: 1.8 });

    m.part('turret', { parent: 'base', pivot: [C, C, 10] });
    m.push().move(C, C, 10);
    m.cyl(0, 0, 0, 2, 8.4, 8, S.steelLight, { n: 18 });
    m.box(-5.6, -4, 2, 4.4, 4, 8.4, S.cream, { bevel: 1, back: S.louvre }); m.box(4.4, -2.4, 3, 5.4, 2.4, 6.4, S.steelDark, { bevel: 0.3, side: S.pane });
    for (const s of [-1, 1]) m.extrude('y', [[-3.6, 2], [3.6, 2], [2, 12.4], [-2, 12.4]], s * 4.8 - 0.6, s * 4.8 + 0.6, S.house, { bevel: 0.2 });
    m.rod([0, -12.6, 11], [0, 12.6, 11], 1.3, S.steelDark, { n: 8 });
    m.detail(() => {
        for (const s of [-1, 1]) { m.cyl(0, s * 5.2, 9.6, 12.4, 1.8, 1.8, S.steelDark, { n: 8 }); m.box(-4.6, s * 4 - 0.3, 3.4, 2.4, s * 4 + 0.3, 7.4, S.louvre); }
        around(m, 0, 0, 2, 10, 0, () => m.box(7.2, -0.5, -0.4, 8.3, 0.5, 0.5, S.steelDark));
        m.box(-2.6, -2.4, 8.4, 1.6, 2.4, 9.4, S.house, { bevel: 0.3 });
    });
    for (const s of [-1, 1]) {
        m.push().move(0, s * 9, 11).rotY(-0.44);
        m.box(-9.4, -3.6, -3.4, 9.4, 3.6, 3.6, S.white, { bevel: 0.6, side: S.steelDark, top: S.house });
        for (const y of [-1.75, 1.75]) for (const z of [-1.5, 1.7]) missile(m, 1, y, z, 11);
        m.detail(() => {
            for (const x of [-9, -3, 3, 8]) { m.box(x, -3.9, -3.7, x + 1.2, -3.5, 3.7, S.steelDark); m.box(x, 3.5, -3.7, x + 1.2, 3.9, 3.7, S.steelDark); m.box(x, -3.9, -3.8, x + 1.2, 3.9, -3.3, S.steelDark); }
            for (const y of [-1.75, 1.75]) for (const z of [-1.5, 1.7]) m.push().move(-9.4, y, z).rotY(-TAU / 4).lathe(0, 0, [[1.1, -0.2], [1.5, 0.8]], S.gun, { n: 6, top: S.dark }).pop();
            // Lifting ram and hinge under the box, cables to the electronics
            for (const y of [-2, 2]) { m.rod([-3, y, -3.4], [-1.6, y - s * 2, -8.4], 0.8, S.steelDark, { n: 6 }); m.rod([-4, y, -3.2], [-2.4, y - s, -6], 0.45, S.chrome, { n: 5 }); }
            m.pipe([[-6, s * -3.6, -1], [-7, s * -5.4, -3], [-5, s * -7, -5]], 0.4, S.black, { n: 4 });
            for (const y of [-3.7, 3.7]) K.bolts(m, [-7, y, 0], [6.6, y, 0], 5, [0, Math.sign(y), 0], 0.4);
            for (const x of [-6, 6]) m.box(x - 0.6, -0.2, 3.6, x + 0.6, 0.2, 4.6, S.steelDark);
        });
        m.point('muzzle', 12, 0, 0);
        m.pop();
    }
    // Flat radar on a post at the back
    m.rod([-4, 0, 8.4], [-4, 0, 17], 0.8, S.steelDark, { n: 6 });
    m.part('radar', { parent: 'turret', pivot: [-4, 0, 17] });
    m.move(-4, 0, 17);
    m.cyl(0, 0, 0, 1.2, 1.5, 1.2, S.steelLight, { n: 8 });
    m.push().move(0.6, 0, 1.2).rotY(-0.24).box(-0.7, -5.4, 0, 0.7, 5.4, 6, S.steelDark, { bevel: 0.3, side: M.grille('steel:4.8', { pitch: 2 }) }).pop();
    m.detail(() => { m.beam([-0.6, 0, 1], [-2.6, 0, 3.4], 0.8, 1.6, S.steelDark); m.box(-3.6, -1.4, 2.8, -1.8, 1.4, 5, S.house, { bevel: 0.3 }); });
    m.pop();
    m.anim('radar', { kind: 'swing', part: 'radar', axis: [0, 0, 1], angle: 1.1, seconds: 5 });
    m.part('base');
    m.point('fire', 24, 26, 9);
    for (const hole of [[31, 26, 6, 6], [12, 30, 6, 5], [22, 13, 24, 5]]) m.hole(...hole);
}

// ---------------------------------------------------------------- grand cannon
export function grandCannon(m) {
    const c = 40, AXIS = 13.4;
    m.group('base');
    m.prism(oct(c, c, 39.6, 16), 0, 2.4, S.slab, { taper: 0.98 });
    m.group('ring', 0.12);
    // Cast emplacement with a gallery behind the parapet
    m.lathe(c, c, [[35, 2.4], [33.4, 9], [33.4, 13], [31.6, 21], [30, 21.6]], S.concrete, { n: 24, open: true, bands: [S.concrete, S.house, S.concrete, S.concreteLight] });
    m.lathe(c, c, [[30, 21.6], [30, 18]], S.concrete, { n: 24, open: true, bottom: null });
    m.lathe(c, c, [[30, 18], [20, 18]], M.grille('gun:4.4'), { n: 24, open: true, bottom: null });
    around(m, c, c, 2.4, 8, EIGHTH / 2, () => {
        m.extrude('y', [[29, 0], [38.6, 0], [37.4, 5], [33.4, 21], [29, 21]], -4, 4, S.white, { bevel: 0.7 });
        m.detail(() => { m.box(37, -2.6, 1, 38.6, 2.6, 4.6, S.house); m.box(30, -2.4, 21, 32.6, 2.4, 21.6, S.steelDark); K.bolts(m, [31.2, -1.6, 21.6], [31.2, 1.6, 21.6], 2); });
    });
    m.detail(() => around(m, c, c, 0, 8, 0, (i) => {
        if (i === 2 || i === 4) return;
        // Slits with armoured frames between the buttresses
        m.box(31.6, -4.6, 13.6, 33.6, 4.6, 18, S.steelDark, { bevel: 0.4 }); m.box(33.2, -3.8, 14.6, 33.9, 3.8, 17, S.dark); m.box(33.4, -5, 17.8, 35, 5, 18.6, S.white);
        m.box(34, -3.4, 4, 34.9, 3.4, 6.6, S.louvre);
    }));
    m.box(33, 68, 0, 47, 78, 18, S.concrete, { top: S.grille });
    K.stairs(m, 47, 71, 0, 18, 7, '+x', S.concrete, { rail: S.yellow });
    K.rail(m, [[47, 77.6], [33.4, 77.6], [33.4, 70]], 18, 4.4, S.yellow);
    K.door(m, '-x', 6.6, 37.2, 2.4, 5.6, 9.6);
    m.box(4, 34, 14, 9, 46, 15.2, S.house, { bevel: 0.4 });
    K.rail(m, circle(c, c, 28.6, 20), 18, 4.4, S.yellow);
    K.ladder(m, '-y', 38.5, 8.4, 2.4, 20, { cage: false });
    m.lathe(c, c, [[20.4, 17], [20.4, 21], [19.4, 22]], S.steelDark, { n: 20, top: S.gun });
    m.detail(() => { for (let i = 0; i < 20; i++) m.push().move(c, c, 21).rotZ((i * TAU) / 20).box(19.6, -0.8, 0, 21.2, 0.8, 1, S.steelLight).pop(); });
    // Hoist for the shells
    m.box(10.4, 22, 18, 17, 29, 25, S.steel, { bevel: 0.6, top: S.steelDark, side: S.louvre }); m.detail(() => { m.box(9.8, 24, 25, 17.6, 27, 26, S.hazard); });

    m.part('turret', { parent: 'base', pivot: [c, c, 22] });
    m.push().move(c, c, 22);
    m.cyl(0, 0, 0, 3, 18.4, 17.6, S.steelDark, { n: 20 });
    const plan = [[-21, -8], [-14, -15.4], [7, -15.4], [18, -8.4], [18, 8.4], [7, 15.4], [-14, 15.4], [-21, 8]];
    m.prism(plan, 3, 8, S.steelLight, { taper: 1.02, top: S.steelDark });
    m.prism(plan, 8, 19, M.bands(S.white, [[1.6, 4.6, S.house]]), { taper: 0.84, top: S.steelLight, bevel: 1 });
    m.prism(plan.map(([x, y]) => [x * 0.56 - 1, y * 0.56]), 19, 21.4, S.house, { taper: 0.9 });
    // Mantlet with a slot in which the gun rises
    m.box(12, -7.6, 5, 20.4, -4.4, 18.6, S.steel, { bevel: 1 }); m.box(12, 4.4, 5, 20.4, 7.6, 18.6, S.steel, { bevel: 1 });
    m.box(15.4, -4.4, 5, 16.4, 4.4, 18, S.dark);
    // Counterweight with cooling slats, range finder across the roof
    m.box(-27, -9, 4, -18, 9, 16, S.steelDark, { bevel: 1.4, back: S.louvreDark });
    m.rod([-4, -17.4, 21.6], [-4, 17.4, 21.6], 1.9, S.steel, { n: 8 });
    for (const s of [-1, 1]) m.box(-6.4, s * 17.4 - 2, 19.2, -1.4, s * 17.4 + 2, 24, S.steelDark, { bevel: 0.6, side: S.pane });
    m.cyl(-11, 4.4, 21.4, 22.6, 3.6, 3.4, S.steelDark, { n: 12 }); m.cyl(-11, 4.4, 22.6, 23.4, 3.3, 3, S.steel, { n: 12 });
    m.detail(() => {
        for (const s of [-1, 1]) {
            for (const x of [-12, -3]) { m.push().move(x, s * 14, 11).rotX(s * 0.16).box(-3, -0.4, -2.4, 3, 0.7, 3, S.steelLight, { bevel: 0.3 }).pop(); }
            for (let i = 0; i < 4; i++) m.box(-17.4, s * 11.4 - 1.2, 5 + i * 3, -16.6, s * 11.4 + 1.2, 5.6 + i * 3, S.pipeDark);
            m.pipe([[4, s * 12, 18.4], [4.6, s * 12, 20.4], [7.4, s * 12, 20.4], [8, s * 12, 18.2]], 0.45, S.steelDark, { n: 5 });
            K.bolts(m, [20.4, s * 6, 7], [20.4, s * 6, 17], 4, [1, 0, 0]);
        }
        m.torus(-11, 4.4, 23.8, 1.5, 0.3, S.pipe, { n: 8, k: 4 });
        m.box(-21.4, -6, 16, -19, -1, 17.6, S.steel); m.box(-26, 2, 16, -21, 7, 18.2, S.primer, { bevel: 0.3 });
        K.bolts(m, [-12, -6.4, 21.4], [6, -6.4, 21.4], 6); K.bolts(m, [-4, 6.4, 21.4], [6, 6.4, 21.4], 4);
    });
    K.vent(m, 4, -4, 21.4, 1.5, 3); K.aerial(m, -15, -8, 19, 15);
    K.spotlight(m, 9, 8.6, 18.6, [1, 0.1, -0.2]);

    m.part('barrel', { parent: 'turret', pivot: [12, 0, AXIS] });
    m.move(12, 0, AXIS);
    m.rod([0, -4.2, 0], [0, 4.2, 0], 3.6, S.steelDark, { n: 10 });
    m.push().rotY(TAU / 4);
    m.lathe(0, 0, [[4.4, 0], [4.4, 14], [3.6, 15.4], [3.4, 30], [2.7, 31], [2.4, 47]], S.steelLight, { n: 12, bands: [S.steel, S.steelDark, S.white, S.steelDark, S.steelLight], open: true });
    m.lathe(0, 0, [[4.7, 5], [4.9, 6], [4.9, 9], [4.7, 10]], S.house, { n: 12, open: true, bottom: null });
    // Muzzle brake with two chambers
    m.lathe(0, 0, [[2.4, 45], [3.8, 46], [3.8, 48.6], [2.8, 49.2], [2.8, 50.2], [3.8, 50.8], [3.8, 53.6], [2, 53.6], [2, 50]], S.gun, { n: 12, top: S.dark, bottom: null, bands: [S.gun, S.steelDark, S.gun, S.dark, S.gun, S.steelDark, S.gun, S.dark] });
    m.pop();
    // Recoil cylinders below, cradle rail above
    for (const s of [-1, 1]) m.rod([0, s * 2.6, -4], [21, s * 2.6, -4], 1.2, S.chrome, { n: 6 });
    m.box(18, -4.4, -5.6, 21.4, 4.4, 1, S.steelDark, { bevel: 0.6 });
    m.detail(() => { for (const x of [15.6, 24, 29.6]) m.push().move(x, 0, 0).rotY(TAU / 4).lathe(0, 0, [[3.5, 0], [4, 0.4], [4, 1.2], [3.5, 1.6]], S.steelDark, { n: 12, open: true, bottom: null }).pop(); m.box(2, -1, 4.2, 14, 1, 5.4, S.steelDark); m.cable([1, 3.4, 2], [18, 3.6, 0], 1.6, 0.4, S.black); });
    m.point('muzzle', 53.6, 0, 0);
    m.pop();

    m.group('yard', 0.5);
    // Shells standing ready, crates, warning lamps
    const shell = (x, y) => m.lathe(x, y, [[1.5, 0], [1.5, 4], [1.2, 5.6], [0, 8]], S.steelDark, { n: 8, bands: [S.yellow, S.steelDark, S.red] });
    m.detail(() => { m.box(67, 58, 0, 78, 64, 0.9, S.wood); m.push().move(0, 0, 0.9); for (const [x, y] of [[69, 59.6], [72.4, 59.6], [75.8, 59.6], [70.7, 62.4], [74.1, 62.4]]) shell(x, y); m.pop(); });
    m.detail(() => { K.crate(m, 4, 68, 0, 7, 6, 5); K.crate(m, 12, 71, 0, 5, 5, 4); K.drums(m, 73, 8, 0, [[0, 0, S.house], [-4, -2], [-0.6, 4]]); });
    K.sandbags(m, [[3, 14], [6, 7], [13, 3]], 0, 2);
    beacon(m, 'lamp0', 75, 40, 2.4, { r: 1.2, mat: S.amber, seconds: 1.6 }); beacon(m, 'lamp1', 40, 4.6, 2.4, { r: 1.2, mat: S.amber, seconds: 1.6, offset: 0.5 });
    m.point('fire', 60, 56, 19).point('door', 4, 40, 2.4);
    for (const hole of [[64, 58, 16, 9], [16, 54, 12, 8], [52, 52, 38, 6], [58, 16, 10, 7]]) m.hole(...hole);
}

// ---------------------------------------------------------------- gap generator
const shroud = M.make((o, s, t, w, h, X, Y, Z) => { const n = noise3(X * 0.3, Y * 0.3, Z * 0.7 + 5); M.set(o, n > 0.7 ? 'glass:2.4' : n > 0.55 ? 'ink:6' : 'ink:3.4'); }, { edge: 0, kind: 'none' });
export function gapGenerator(m) {
    const TOP = 76;
    m.group('base');
    foot(m, C, C, 19.6);
    m.prism(oct(C, C, 14.6), 2.4, 8, M.bands(S.white, [[1.4, 4, S.house]]), { taper: 0.88, top: S.steelDark });
    m.group('mast', 0.2);
    m.lathe(C, C, [[8, 8], [6.4, 12], [6.4, 20], [5.2, 26], [5.2, 38], [4.2, 44], [4.2, 56]], S.white, { n: 14, bands: [S.steelDark, S.white, S.house, S.white, S.house, S.white] });
    // Coils around the mast
    for (const [z0, r] of [[13, 7.6], [28, 6.4], [46, 5.4]]) for (let i = 0; i < 3; i++) m.torus(C, C, z0 + i * 2.6, r, 0.9, i === 1 ? S.steelDark : S.copper, { n: 14, k: 4 });
    around(m, C, C, 0, 4, EIGHTH, (i) => {
        m.loft([[17.4, 1.7, 2.4], [15.4, 1.6, 12], [9.8, 1.3, 32], [6.4, 1.1, 54]].map(([r, w, z]) => [[r - w, -w, z], [r + w, -w, z], [r + w, w, z], [r - w, w, z]]), S.steelLight, { crease: 1 });
        m.box(14.4, -2.8, 2.4, 19.4, 2.8, 5.2, S.house, { bevel: 0.6 });
        m.detail(() => { K.bolts(m, [18.4, -1.8, 5.2], [18.4, 1.8, 5.2], 2); for (const [r, z] of [[13, 20], [9, 35], [7.4, 46]]) { m.beam([4, 0, z - 1], [r, 0, z], 0.9, 0.9, S.steelDark); m.box(r - 1.8, -1.9, z - 0.7, r + 1.7, 1.9, z + 0.7, S.steelDark); } if (i % 2) m.pipe([[18, 1, 5], [16.6, 2.2, 12], [11, 2, 32], [7.4, 1.8, 54]], 0.45, S.black, { n: 4 }); });
    });
    m.group('head', 0.45);
    m.lathe(C, C, [[4.6, 55], [10.4, 59], [10.4, 61.6], [6, 63]], S.steelLight, { n: 16, bands: [S.steelDark, S.house, S.steelLight] });
    K.rail(m, loop(circle(C, C, 9.8, 8)), 61.6, 3, S.white, { gap: 9 });
    m.lathe(C, C, [[3.4, 63], [3, 65], [6, 67.6], [6.6, 69]], S.steelDark, { n: 14, top: S.dark });
    around(m, C, C, 0, 4, 0, () => { m.pipe([[8.6, 0, 61], [13.4, 0, 65], [14.6, 0, 72]], 0.8, S.white, { n: 6, r1: 0.6 }); m.ball(14.6, 0, 72.8, 1.2, S.blue, { n: 6, rows: 4 }); });
    m.part('orb', { pivot: [C, C, TOP] });
    m.ball(C, C, TOP, 8.4, shroud, { n: 16, rows: 9 });
    m.part('head');
    [[0.5, 0, S.steelLight, 0.5], [1.2, 1.6, S.house, 0.34]].forEach(([tilt, yaw, mat, turns], k) => {
        const name = `ring${k}`;
        m.part(name, { parent: 'head', pivot: [C, C, TOP], casts: false });
        m.push().move(C, C, TOP).rotZ(yaw).rotX(tilt);
        m.torus(0, 0, 0, 11.4 - k * 1.2, 0.9, mat, { n: 18, k: 5 });
        for (const a of [0, Math.PI]) m.ball(...turn(0, 0, 11.4 - k * 1.2, a), 0, 1.5, S.blue, { n: 6, rows: 4 });
        m.pop();
        m.part('head');
        m.anim(`GAGAP_A.${k + 1}`, { kind: 'spin', part: name, axis: [0, 0, k ? -1 : 1], turnsPerSecond: turns });
    });
    m.anim('GAGAP_A', { kind: 'spin', part: 'orb', axis: [0, 0, 1], turnsPerSecond: 0.1 });
    m.group('yard', 0.6);
    K.door(m, '-x', 6.8, 17.6, 2.4, 4.8, 5.4, S.steelDark, { step: false });
    m.box(30, 2.6, 0, 37.4, 8, 6.4, S.steel, { bevel: 0.6, front: S.louvre }); m.detail(() => { m.pipe([[33, 8, 2], [32, 10, 1], [28, 13, 4]], 0.6, S.black, { n: 5 }); m.box(37.4, 4, 2, 37.7, 6.4, 4.6, S.green); });
    K.crate(m, 3, 33, 0, 4.4, 4.4, 3.6); K.drums(m, 34.6, 34.4, 0, [[0, 0, S.house], [-3.8, 1.4]]);
    beacon(m, 'lamp0', 5, 5, 0, { r: 0.9, seconds: 1.6 });
    m.point('fire', 26, 26, 9);
    for (const hole of [[24, 24, 34, 5], [30, 24, 6, 5], [14, 14, 18, 5]]) m.hole(...hole);
}

// ---------------------------------------------------------------- lamp post
export function lampPost(m) {
    const rungs = (x, y, from) => m.detail(() => { for (const z of [from, from + 4, from + 8]) m.box(x - 1.8, y - 0.2, z, x + 1.8, y + 0.2, z + 0.4, S.pipeDark); });
    m.prism(oct(C, C, 4), 0, 1.6, S.concrete, { taper: 0.9 });
    m.lathe(C, C, [[2, 1.6], [1.5, 3], [1.1, 24]], S.steel, { n: 8, bands: [S.steelDark, S.steel] });
    m.detail(() => m.box(C - 1.4, C + 1.2, 6, C + 1.4, C + 2.6, 10.4, S.house, { bevel: 0.2 }));
    rungs(C, C, 14.6);
    // Upper half of the mast: a hit bends it and breaks one of the lamps
    m.push().move(C, C, 23.6);
    if (m.damaged) m.rotX(-0.42).rotY(0.26);
    m.lathe(0, 0, [[1.1, 0], [0.9, 17.4]], S.steel, { n: 8 });
    rungs(0, 0, 3);
    m.box(-1, -8, 16.4, 1, 8, 17.8, S.steelDark);
    for (const s of [-1, 1]) {
        const broken = m.damaged && s > 0;
        m.push().move(0, s * 6, 17.8).rotY(broken ? 1.5 : 0.5);
        m.box(-1.6, -2.6, 0, 2.4, 2.6, 3.8, S.steelDark, { bevel: 0.6, side: broken ? S.dark : S.lamp });
        m.point('lamp', 3, 0, 2);
        m.pop();
        if (broken) m.detail(() => m.cable([0, s * 7.4, 16.4], [-2, s * 3, 9], 3, 0.35, S.black, { sway: 0.5 }));
    }
    m.pop();
}
