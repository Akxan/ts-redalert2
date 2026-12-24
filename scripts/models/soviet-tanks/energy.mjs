// Machines that work with currents and fields: Arcwright (throws lightning from a tilted coil), Lodestone (lifts vehicles with a
// magnet on a jib), Orrery (crawler whose turning rings bend minds), Puffball (small hovering drone that sprays gas).
import { ARMOUR, CAST, DECK, FINS, G, GLAZE, K, LOWER, M, NIGHT, PLASMA, RIGHT, RING, S, SHELL, TAU, TEAM, VIOLET, WINDING, aerial, barrelled, circle, crewHatch, cutRect, insulator, lost, places, searchlight, slope, small, tools, towCable } from './common.mjs';

const TESLA = M.light('tesla'), ACID = M.light('acid');
// Ring of light or metal around the point p whose axis is the Z of the frame turned by `turn(m)`.
const ring = (m, p, turn, R, r, mat, opt) => { m.push().move(...p); turn(m); m.torus(0, 0, 0, R, r, mat, { n: 18, k: 4, ...opt }); return m.pop(); };
// Crackling sparks: `count` pictures of short bent wires between a and b(i), one at a time.
function sparks(m, name, count, from, to, { r = 0.32, seconds = 0.5, mat = TESLA } = {}) {
    const home = m.now, parts = [];
    for (let k = 0; k < count; k++) {
        m.now = home;
        m.part(`${name}${k}`, { parent: m.parts[home].name, casts: false });
        parts.push(`${name}${k}`);
        const a = from(k), b = to(k), at = (t, i) => a.map((v, j) => v + (b[j] - v) * t + (t % 1 ? Math.sin(k * 5.3 + i * 2.9 + j * 4.1) * 1.3 : 0));
        small(m, () => m.pipe([0, 0.25, 0.5, 0.75, 1].map(at), r, mat, { n: 3, open: true }));
    }
    m.now = home;
    return m.anim(name, { kind: 'frames', parts, seconds });
}

export function arcwright(m) {
    m.part('body');
    m.extrude('y', [[-18, 3.2], [11.6, 3], [18.4, 7.4], [11, 10.8], [-17, 10.8], [-19.2, 8]], -7, 7, ARMOUR, { sides: [LOWER, LOWER, ARMOUR, DECK, LOWER, LOWER] });
    G.track(m, { x0: -20, x1: 19.4, y: 10.2, w: 5.8, h: 9.2, wheels: 6 });
    m.both((s) => {
        G.fender(m, { x0: -18, x1: 13.6, y0: 7, y1: 13.4, z: 10.2, front: 5.2, rear: 2, drop: 3, mat: ARMOUR });
        G.skirt(m, { x0: -17.6, x1: 13.4, y: 13.2, z0: 5.8, z1: 9.8, plates: 4, mats: [TEAM, ARMOUR], lost: (i) => lost(m, s, i) });
        // Capacitors in a row on the fender: cans with brass caps, joined by a copper bar
        for (let i = 0; i < 4; i++) { const x = -5.6 + i * 3.6; m.cyl(x, 11.3, 10.2, 13.8, 1.5, 1.5, i & 1 ? TEAM : S.steelLight, { n: 8, bottom: null }); m.detail(() => { m.cyl(x, 11.3, 13.7, 14.3, 1.2, 1, S.steelDark, { n: 8, bottom: null }); m.cyl(x, 11.3, 14.2, 15, 0.45, 0.35, S.brass, { n: 5 }); }); }
        m.detail(() => { m.box(-6, 11, 14.8, 5.6, 11.6, 15.2, S.copper); for (const x of [-7.4, 7]) m.box(x - 0.3, 9.8, 10.2, x + 0.3, 12.8, 14.4, S.steelDark); });
        G.towHook(m, 16.6, 4, 5.6);
        G.towHook(m, -19, 4, 5.4, { side: '-x' });
        G.tailLamp(m, -19, 5.8, 8.4);
        slope(m, [11, 10.8], [18.4, 7.4], (l) => { G.headlamp(m, l * 0.5, 5.2, 1.9, 1.05); G.weld(m, [0.3, 6.8, 0], [l - 0.4, 6.8, 0]); });
        m.detail(() => G.exhaust(m, [[-15, 8.4, 11.6], [-19, 8.4, 11.6], [-20.4, 8.4, 13]], 0.8, { shield: false }));
    });
    slope(m, [11, 10.8], [18.4, 7.4], (l) => { m.detail(() => G.hatch(m, l * 0.3, -2.4, 0, 1.6)); for (const y of [-3.6, -2.4, -1.2]) G.periscope(m, l * 0.56, y, 0, (y + 2.4) * 0.4, 0.7); G.plate(m, l * 0.16, 0.6, 0, l * 0.44, 4.2, 0.6, ARMOUR, { bolts: 2 }); });
    // Transformer at the rear: ribbed tank, oil drum on top, three insulators with cables to the turret
    m.box(-17.4, -5.6, 10.8, -11, 5.6, 16.4, DECK, { bevel: 0.6, front: FINS, back: FINS });
    m.detail(() => { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.box(-17 + i * 1.3, s * 5.6, 11.4, -16.6 + i * 1.3, s * 6.9, 15.6, S.steel); });
    m.rod([-16, -3.6, 17.8], [-16, 3.6, 17.8], 1.4, TEAM, { n: 8 });
    for (const y of [-3.4, 0, 3.4]) { m.detail(() => insulator(m, [-12.6, y, 16.2], [-12.6, y, 20], 1.2, 3)); G.hose(m, [[-12.6, y, 20.4], [-11, y * 0.9, 21.6], [-8.4, y * 0.7, 19.4], [-6.6, y * 0.6, 16.4]], 0.32, S.black); }
    G.numberPlate(m, '-x', -19, 0, 6.6, '6-30');
    G.marking(m, '-x', -17.4, 0, 13.6, 3.4, { shape: 'triangle', color: 'gold:5' });
    tools(m, 'top', 7.4, 12.4, 10.2, ['shovel', 'bar']);
    towCable(m, [[8, -8.4, 10.6], [12.6, -8.8, 10.6], [13.2, -11, 10.5], [9, -12.4, 10.6], [-14, -12.6, 10.6]]);
    places(m, { smoke: [[-14, 0, 17]], fire: [[-14, 3, 17], [0, 10, 15], [8, -3, 11]], tow: [[18, 4, 5.6], [18, -4, 5.6], [-20.6, 4, 5.4], [-20.6, -4, 5.4]] });

    // Turntable with two cheeks that carry the coil
    m.push().move(-0.6, 0, 10.8);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.2, 1, 8, 8, S.gun, { n: 14, bottom: null });
    m.lathe(0, 0, [[7.6, 0.9], [7.8, 2.6], [6.4, 4]], ARMOUR, { n: 14, bottom: null, top: DECK });
    m.both((s) => {
        m.extrude('y', [[-5.4, 1], [4.6, 1], [5.8, 3.2], [2.6, 10.8], [-1.8, 11.4], [-6, 5]], 5, 7.4, TEAM, { bevel: 0.6 });
        m.push().move(0.2, 7.4, 8).rotX(-RIGHT).lathe(0, 0, [[2, -0.1], [1.9, 0.5], [0.9, 0.9], [0, 0.9]], S.steelDark, { n: 9, ...RING }).pop();
        G.studs(m, [-4.8, 7.4, 2.4], [4.4, 7.4, 2.4], 4, [0, 1, 0]);
        G.smokeLaunchers(m, 4.4, 7.8, 4, { n: 3, yaw: 0.6, spread: 0.5, r: 0.65 });
    });
    crewHatch(m, -4.6, 3, 3.9, 1.6);
    m.box(-7, -4.4, 3.4, -4.4, 0.6, 6.6, ARMOUR, { bevel: 0.4, back: S.louvre });
    aerial(m, -6.4, 4.8, 3.6, 12, { lean: 0.12 });

    // Coil: spiral of the primary, wound column, ring at its tip, electrode in the middle
    m.part('barrel', { parent: 'turret', pivot: [0.2, 0, 8] });
    m.push().move(0.2, 0, 8).rotY(-0.42);
    barrelled(m, 0, 0, 0, [[-5.6, 2.4], [-4.8, 3.9], [1, 4.2], [2.4, 3.4]], CAST, { n: 12 });
    barrelled(m, 0, 0, 0, [[2.2, 2.9], [16.6, 2.6]], WINDING, { n: 12 });
    small(m, () => {
        for (const [u, R] of [[2.2, 5.2], [3.3, 5.8], [4.4, 6.4]]) m.push().move(u, 0, 0).rotY(RIGHT).torus(0, 0, 0, R, 0.42, S.copper, { n: 16, k: 4 }).pop();
        for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + TAU / 8; m.beam([1.4, Math.cos(a) * 4.4, Math.sin(a) * 4.4], [5.2, Math.cos(a) * 6.6, Math.sin(a) * 6.6], 0.6, 0.6, GLAZE); }
        for (const u of [-3.4, -0.8]) barrelled(m, 0, 0, 0, [[u, 4], [u + 0.1, 4.5], [u + 0.9, 4.5], [u + 1, 4]], S.steelDark, { n: 12, ...RING });
        barrelled(m, 0, 0, 0, [[8.8, 2.6], [8.8, 3.2], [9.5, 3.2], [9.5, 2.6]], GLAZE, { n: 10, ...RING });
    });
    m.push().move(17.6, 0, 0).rotY(RIGHT).torus(0, 0, 0, 4.6, 1.7, S.chrome, { n: 14, k: 6 }).pop();
    barrelled(m, 0, 0, 0, [[16.4, 4.2], [17.2, 3.4], [18.4, 3.4]], S.steelLight, { n: 12, bottom: null });
    barrelled(m, 0, 0, 0, [[18.2, 1.2], [20.6, 0.9], [21.4, 1.4], [22.6, 1], [23, 0]], S.brass, { n: 8, open: true, smooth: true, bottom: null });
    sparks(m, 'spark', 4, (k) => [22.2, 0, 0], (k) => [17.6 + Math.sin(k) * 0.6, Math.cos(k * 1.7 + 0.4) * 5.6, Math.sin(k * 1.7 + 0.4) * 5.6]);
    m.point('muzzle', 23, 0, 0);
    m.pop();
    m.pop();
}

export function lodestone(m) {
    m.part('body');
    m.extrude('y', [[-20, 4.6], [13, 4.6], [21, 7.6], [21, 10], [14, 11.4], [-20, 11.4], [-21.6, 8]], -6.6, 6.6, NIGHT, { bevel: 0.5 });
    G.wheels(m, [{ x: 14.6, steer: true }, { x: 4.4, steer: true }, -6.4, -15.8], { y: 9.6, r: 4.8, w: 4.2, disc: 'steel:4.4' });
    m.both((s) => {
        for (const x of [14.6, 4.4, -6.4, -15.8]) G.arch(m, x, 4.8, 5.6, 6.6, 12.4, SHELL, { from: 0.5, to: Math.PI - 0.5, n: 3 });
        for (const [x, w] of [[9.5, 2.2], [-1, 2.4], [-11.1, 1.6]]) m.box(x - w, 6.6, 7.4, x + w, 12, 10.4, s > 0 ? NIGHT : SHELL);
        G.tailLamp(m, -21.4, 5, 9);
        G.towHook(m, -21, 3.4, 6.4, { side: '-x' });
        G.towHook(m, 20.8, 3.4, 6.2);
        G.headlamp(m, 21.4, 4.6, 8.8, 1.1, { guard: false });
        // Legs that keep it from tipping over while it lifts
        m.box(-21.4, 6.4, 9, -19, 10.6, 11.4, S.steelDark); m.detail(() => { G.piston(m, [-20.2, 11.4, 11.4], [-20.2, 11.4, 4.4], 0.8); m.cyl(-20.2, 11.4, 3.2, 3.9, 2, 1.6, S.steelDark, { n: 8 }); });
    });
    // Cab in front with one slanted window and light under the brow
    m.extrude('y', [[7.6, 11.4], [15.6, 11.4], [18.6, 13.4], [14.6, 19], [7.6, 19]], -6.4, 6.4, SHELL, { bevel: 0.8 });
    slope(m, [14.6, 19], [18.6, 13.4], (l) => { m.box(l * 0.16, -5, 0, l * 0.84, 5, 0.12, NIGHT, { top: M.glass('glass:2.6', { px: 5, py: 9, frame: 'ink:4' }) }); m.detail(() => m.box(-0.2, -5.4, 0, l * 0.12, 5.4, 0.8, NIGHT, { side: PLASMA })); });
    for (const side of ['+y', '-y']) { G.visionBlock(m, side, 11.8, side === '+y' ? 6.4 : -6.4, 16.2, 4, 2.6); G.handle(m, [8.8, side === '+y' ? 6.4 : -6.4, 13], [8.8, side === '+y' ? 6.4 : -6.4, 15.6], [0, side === '+y' ? 0.8 : -0.8, 0]); }
    m.box(8, -5.6, 19, 13.4, 5.6, 19.8, TEAM, { bevel: 0.4 });
    crewHatch(m, 10.6, -2.8, 19.8, 1.5, { mat: SHELL, rim: NIGHT });
    G.beacon(m, 9.4, 4, 19.8, 0.9);
    // Generator with a fan and a bank of condensers behind the turntable
    m.box(-20.6, -5.6, 11.4, -13.8, 5.6, 16.6, TEAM, { bevel: 0.7, back: S.louvre });
    m.detail(() => { G.fan(m, 'top', -17.2, 0, 17.2, 3.2, { deep: 1.6, mat: NIGHT, struts: 0 }); for (const y of [-4.2, 4.2]) insulator(m, [-14.8, y, 16.4], [-14.8, y, 19.6], 1.1, 3); });
    G.exhaust(m, [[-19.4, -4.4, 16.4], [-19.4, -4.4, 19.4], [-20.8, -4.4, 20.6]], 0.8, { shield: false });
    K.ladder(m, '+y', -12, 12.4, 3.4, 11, { w: 2.6, off: 0.3, cage: false, mat: S.pipe });
    G.numberPlate(m, '-x', -21.2, 0, 9.4, 'H-20', { h: 1.5 });
    m.detail(() => {
        m.push().move(4.4, 3.4, 13.6).rotX(-RIGHT);
        m.cyl(0, 0, 0, 2.6, 1.4, 1.4, WINDING, { n: 8 });
        for (const z of [-0.3, 2.6]) m.cyl(0, 0, z, z + 0.4, 2.2, 2.2, S.yellow, { n: 9 });
        m.pop();
        m.box(2.2, -6.2, 11.4, 6.4, -3.2, 13.6, S.hazard);
    });
    for (const s of [-1, 1]) G.hose(m, [[-14.8, s * 4.2, 19.6], [-13, s * 5, 17.6], [-12, s * 5, 13], [-9.6, s * 3.6, 12.2]], 0.36, s > 0 ? S.copper : S.black);
    places(m, { smoke: [[-17, 0, 17]], fire: [[-17, 3, 16.8], [11, 2, 19.6]], tow: [[22, 3.4, 6.2], [22, -3.4, 6.2], [-22.4, 3.4, 6.4], [-22.4, -3.4, 6.4]] });

    // Turntable, counterweight, jib in two pieces, and the magnet, which opens to the front
    m.push().move(-5.4, 0, 11.4);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.2, 1.4, 6.4, 6.2, S.gun, { n: 14, bottom: null });
    m.prism(cutRect(-6.4, -4.8, 4.4, 4.8, 1.6), 1.4, 6, SHELL, { taper: 0.94, bevel: 0.5 });
    for (let i = 0; i < 3; i++) m.box(-9.6 + i * 1.2, -4.6, 1.8, -8.6 + i * 1.2, 4.6, 7.4, i === 1 ? TEAM : S.steelDark);
    m.both(() => { m.extrude('y', [[-3, 5.6], [3, 5.6], [1.6, 11], [-1.4, 11]], 2.6, 4, NIGHT); G.piston(m, [3.4, 3.4, 4], [8.8, 3.2, 10.4], 0.8); });
    m.detail(() => { m.push().move(-4.6, 0, 7.4).rotX(RIGHT).cyl(0, 0, -2.2, 2.2, 1.5, 1.5, S.copper, { n: 8 }).pop(); });
    G.hose(m, [[-3.6, 1, 7.4], [0, 1.4, 12.6], [6, 1.6, 13.8], [11, 1.8, 14.6]], 0.45, S.black);
    G.hose(m, [[-3.6, -1, 7.4], [0, -1.4, 12.6], [6, -1.6, 13.8], [11, -1.8, 14.6]], 0.45, S.copper);

    m.part('barrel', { parent: 'turret', pivot: [0, 0, 9.6] });
    m.loft([[[-1.6, -2.2, 8.2], [-1.6, 2.2, 8.2], [-1.6, 2.2, 11.2], [-1.6, -2.2, 11.2]], [[6, -2, 10], [6, 2, 10], [6, 2, 13.2], [6, -2, 13.2]], [[14, -1.7, 12.2], [14, 1.7, 12.2], [14, 1.7, 14.6], [14, -1.7, 14.6]]], TEAM, { crease: 1 });
    m.detail(() => { m.push().move(0, -3, 9.6).rotX(-RIGHT).cyl(0, 0, 0, 6, 1.2, 1.2, S.steelDark, { n: 8 }).pop(); G.studs(m, [2, 2.1, 11.2], [12, 1.8, 13.2], 4, [0, 1, 0]); G.studs(m, [2, -2.1, 11.2], [12, -1.8, 13.2], 4, [0, -1, 0]); });
    searchlight(m, 14.8, 0, 17.6, 1.2, NIGHT);
    m.push().move(15.4, 0, 13.4);
    m.chamfer(-2.4, -8, -2.6, 2, 8, 2.6, 0.9, NIGHT);
    m.both(() => {
        m.box(1.6, 4.2, -2.2, 12.6, 7.8, 2.2, S.steelDark);
        for (const [a, b] of [[2, 5.6], [6.2, 9.8]]) m.extrude('x', cutRect(3.5, -2.9, 8.5, 2.9, 0.9), a, b, WINDING);
        m.extrude('x', cutRect(3.6, -2.7, 8.2, 2.7, 0.7), 10.6, 14.4, S.steelLight);
        small(m, () => { m.box(14.3, 4.4, -1.9, 14.7, 7.4, 1.9, PLASMA); m.box(5.6, 3.4, -3, 6.2, 8.6, 3, GLAZE); });
        G.hose(m, [[-1, 5, 2.4], [0.4, 6, 4], [2.4, 6, 2.8]], 0.4, S.copper);
    });
    sparks(m, 'field', 3, (k) => [14.4 + k * 1.2, -5.8, 0], (k) => [14.4 + k * 1.2, 5.8, 0], { r: 0.4, seconds: 0.6, mat: PLASMA });
    m.point('muzzle', 14.6, 0, 0);
    m.pop();
    m.pop();
}

export function orrery(m) {
    m.part('body');
    m.extrude('y', [[-22, 3.8], [15, 3.6], [22, 8], [16, 13], [-21, 13], [-24, 9]], -8.6, 8.6, NIGHT);
    G.track(m, { x0: -24.6, x1: 22.6, y: 12.6, w: 7.4, h: 11, wheels: 6, returns: 0, dish: 'holes', disc: 'steel:4.4', pitch: 3.2 });
    const shell = (x, k) => [[8.8, 11.4 - k], [16.4, 11 - k], [17.2, 12.2 - k], [15.2, 15.4 - k * 1.3], [8.8, 16 - k * 1.3]].map(([y, z]) => [x, y, z]);
    m.both((s) => {
        m.loft([shell(-26.4, 3.6), shell(-20, 0), shell(11, 0), shell(24.6, 4.4)], SHELL, { crease: 12 });
        for (const x of [-16, -7, 2]) m.box(x - 3.4, 16.6, 11, x + 3.4, 17.6, 13.4, TEAM);
        // Lids in the shells, a glowing slit in their bow, shutters at their end
        m.detail(() => { for (const x of [-4.6, 0.4, 5.4]) m.box(x - 2.1, 10.2, 15, x + 2.1, 14, 16.1, SHELL, { bevel: 0.2 }); });
        G.handle(m, [-6, 14.9, 15.4], [7, 14.9, 15.4], [0, 0.3, 1.1]);
        slope(m, [11, 15.8], [24.6, 10.1], (l) => { m.detail(() => m.box(l * 0.16, 10, 0, l * 0.5, 14.2, 0.35, SHELL)); m.box(l * 0.62, 10, 0, l * 0.7, 14.2, 0.5, NIGHT, { top: PLASMA }); });
        slope(m, [-26.4, 11.1], [-20, 15.8], (l) => m.detail(() => m.box(1.2, 10, 0, l - 1, 14, 0.4, NIGHT, { top: S.louvre })));
        G.skirt(m, { x0: -19, x1: 12, y: 16.4, z0: 6.8, z1: 11.2, plates: 5, t: 0.6, mats: [NIGHT, SHELL], hinges: false, lost: (i) => lost(m, s, i) });
        G.towHook(m, 19.6, 5, 6.4);
        G.tailLamp(m, -23.4, 6, 9.6);
        G.headlamp(m, 21.4, 6.6, 9.8, 1.1, { guard: false });
        for (const x of [-14, -10.6]) { m.lathe(x, 12, [[1.5, 15.4], [1.5, 19.4], [1, 20.4], [0, 20.6]], s > 0 ? SHELL : TEAM, { n: 7, bottom: null, open: true }); m.detail(() => m.cyl(x, 12, 20.4, 21.2, 0.4, 0.4, S.brass, { n: 5 })); }
        G.hose(m, [[-14, 12, 21], [-12.2, 12, 22], [-10.6, 12, 21]], 0.35, S.copper);
        G.hose(m, [[-10.6, 11, 20.6], [-8.6, 9.6, 20], [-6.4, 8.2, 17]], 0.35, S.copper);
        m.detail(() => G.exhaust(m, [[-21, 5, 13.6], [-25, 5, 13.6], [-26.4, 5, 15.4]], 1, { shield: false }));
    });
    // Crew sits in the bow behind a band of windows
    m.extrude('y', [[9, 13], [16, 13], [19.4, 14.6], [15.6, 18.6], [9, 18.6]], -7.4, 7.4, SHELL, { bevel: 1 });
    slope(m, [15.6, 18.6], [19.4, 14.6], (l) => { m.box(l * 0.12, -6, 0, l * 0.86, 6, 0.12, NIGHT, { top: M.glass('glass:2.4', { px: 4, py: 9, frame: 'ink:4' }) }); });
    m.detail(() => m.box(15.2, -6.4, 18.4, 16.4, 6.4, 19, NIGHT, { side: PLASMA }));
    crewHatch(m, 12.4, 3.2, 18.6, 1.6, { mat: SHELL, rim: NIGHT });
    aerial(m, 10.4, -5.6, 18.6, 12, { lean: 0.12 });
    slope(m, [16, 13], [22, 8], (l) => { G.plate(m, l * 0.42, -5.6, 0, l * 0.8, 5.6, 0.7, TEAM, { bolts: 4 }); });
    G.engineGrille(m, -20.4, -5.4, -14.4, 5.4, 13, { across: 'y', mat: S.steelDark });
    K.ladder(m, '-x', -24, -1.5, 5, 12.4, { w: 3, off: 0.4, cage: false, mat: S.pipe });
    places(m, { smoke: [[-17, 0, 14]], fire: [[-17, 4, 14], [-12, 12, 20], [12, -3, 18.6]], tow: [[21.4, 5, 6.4], [21.4, -5, 6.4], [-24.6, 0, 6]] });
    // Eight-sided dais with four bent horns, which hold the core and its rings
    m.prism(circle(-3.4, 0, 11.4, 8), 12.8, 15.4, SHELL, { taper: 0.9, bevel: 0.5, top: NIGHT });
    m.prism(circle(-3.4, 0, 7.6, 8), 15.4, 17.4, NIGHT, { taper: 0.84, bevel: 0.4 });
    m.lathe(-3.4, 0, [[4.4, 17.2], [2.6, 19], [2.2, 21.4]], WINDING, { n: 10, bottom: null, top: S.dark });
    const C = [-3.4, 0, 27.4];
    for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4 + TAU / 8, at = (r, z) => [C[0] + Math.cos(a) * r, Math.sin(a) * r, z];
        const horn = [[9.4, 14.6, 1.9], [12.8, 20, 1.5], [13.2, 26, 1.2], [10.8, 32.4, 0.8]].map(([r, z, w]) => { const p = at(r, z); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [p[0] + Math.cos(a) * u * w * 0.8 - Math.sin(a) * v * w, p[1] + Math.sin(a) * u * w * 0.8 + Math.cos(a) * v * w, p[2]]); });
        m.loft(horn, i & 1 ? SHELL : TEAM, { crease: 1 });
        small(m, () => { m.ball(...at(10.4, 33.2), 1, PLASMA, { n: 6, rows: 4 }); for (const [r, z] of [[11.4, 17.4], [13.3, 23.4]]) { const p = at(r, z); m.push().move(...p).rotZ(a).box(-1.9, -1.9, -0.4, 1.9, 1.9, 0.4, S.steelDark).pop(); } });
    }
    m.ball(...C, 3.6, PLASMA, { n: 9, rows: 5 });
    small(m, () => { for (let i = 0; i < 3; i++) ring(m, C, (q) => q.rotZ((i * Math.PI) / 3).rotX(RIGHT), 3.8, 0.24, NIGHT, { n: 12, k: 3 }); });
    // Rings around the core, one inside of the other, each with a weight on it
    const axes = [[0, 0, 1], [1, 0, 0], [0, 1, 0]], turns = [(q) => q.rotX(0.5), (q) => q.rotX(0.2), (q) => q.rotY(0.3)], mats = [S.brass, S.chrome, VIOLET];
    axes.forEach((axis, i) => {
        const R = 9.6 - i * 1.7;
        m.part(`ring${i}`, { parent: 'body', pivot: C });
        ring(m, C, turns[i], R, 0.55, mats[i], { n: 18, k: 3 });
        small(m, () => { m.push().move(...C); turns[i](m); for (const a of [0.7, 0.7 + Math.PI]) m.ball(Math.cos(a) * R, Math.sin(a) * R, 0, 1.1, i ? S.brass : TEAM, { n: 6, rows: 4 }); m.pop(); });
        m.anim(`ring${i}`, { kind: 'spin', part: `ring${i}`, axis, turnsPerSecond: 0.24 + i * 0.13 });
    });
    m.part('body');
    m.point('muzzle', ...C);
}

// One of the ducts with its fan, motor and foot, in the direction `a` from the middle
function lifter(m, i, a, z) {
    const x = Math.cos(a) * 12.6, y = Math.sin(a) * 12.6;
    m.push().rotZ(a);
    m.extrude('y', [[4.6, z - 1.8], [8, z - 0.8], [8, z + 1], [5, z + 2]], -1.7, 1.7, NIGHT);
    m.box(5.4, -1.2, z + 1.4, 7.4, 1.2, z + 2.2, TEAM);
    small(m, () => {
        m.pipe([[17.4, 0, z - 0.4], [19, 0, z - 2.4], [18.4, 0, z - 5]], 0.5, S.pipeDark, { n: 5 });
        m.box(17, -1, z - 5.7, 19.8, 1, z - 5, S.rubber);
        for (const s of [-1, 0, 1]) m.push().move(12.6, 0, 0).rotZ(s * 2.1).box(0.8, -0.35, z - 1.4, 4.9, 0.35, z - 0.8, S.steelDark).pop();
        G.hose(m, [[5, 1.4, z + 1], [7, 2, z + 1.6], [8.6, 1.8, z + 0.6]], 0.3, S.copper);
    });
    m.pop();
    m.lathe(x, y, [[4.7, z - 1.4], [5.4, z - 1.8], [6, z - 1], [6, z + 1.2], [5.5, z + 2], [4.7, z + 1.6], [4.7, z - 1.4]], SHELL, { n: 14, ...RING, bands: [NIGHT, NIGHT, i === 1 ? TEAM : SHELL, SHELL, SHELL, S.dark] });
    m.cyl(x, y, z - 2.2, z - 0.5, 1.7, 1.5, S.steelDark, { n: 8 });
    m.detail(() => { for (let k = 0; k < 7; k++) m.push().move(x, y, 0).rotZ((k * TAU) / 7).box(5.9, -0.45, z - 0.4, 6.35, 0.45, z + 0.6, S.pipeDark).pop(); });
    m.part(`fan${i}`, { parent: 'body', pivot: [x, y, z] });
    small(m, () => { for (let k = 0; k < 5; k++) m.push().move(x, y, z).rotZ((k * TAU) / 5).poly([[0.8, -0.8, 0.5], [4.5, -1.5, 0.7], [4.5, 0.8, -0.4], [0.8, 0.8, -0.3]], [0, 0.5, 1], S.pipe).pop(); m.lathe(x, y, [[1.3, z - 0.5], [1.2, z + 0.6], [0, z + 1.3]], VIOLET, { n: 8, ...RING }); });
    m.anim(`fan${i}`, { kind: 'spin', part: `fan${i}`, axis: [0, 0, 1], turnsPerSecond: i === 1 ? -4 : 4 });
    m.part('body');
}

export function puffball(m) {
    const Z = 9.4;
    m.part('body');
    m.push().scale(0.86);
    m.lathe(0, 0, [[2.6, Z - 5], [5, Z - 3.8], [6.2, Z - 1.2], [6.2, Z + 1.4], [5.2, Z + 4], [3.6, Z + 5.4]], SHELL, { n: 14, smooth: true, open: true, bottom: NIGHT, bands: [NIGHT, NIGHT, NIGHT, SHELL, SHELL] });
    m.lathe(0, 0, [[3.9, Z + 5], [3.6, Z + 6.4], [2, Z + 7.4], [0, Z + 7.8]], TEAM, { n: 12, smooth: true, bottom: null, open: true });
    [1.05, Math.PI, -1.05].forEach((a, i) => lifter(m, i, a, Z));
    // Its face: an eye below a brow, two nozzles for a mouth
    m.push().move(5, 0, Z + 1.4).rotY(RIGHT - 0.16);
    m.lathe(0, 0, [[3, -1.6], [2.9, 1], [2.1, 1.5]], NIGHT, { n: 10, bottom: null, top: S.dark });
    m.lathe(0, 0, [[1.6, 1.4], [1.1, 2], [0, 2.3]], ACID, { n: 8, ...RING });
    small(m, () => { m.lathe(0, 0, [[2.1, 1.4], [2.5, 1.6], [2.5, 2.1], [1.9, 2.1], [1.7, 1.5]], S.steelLight, { n: 10, ...RING }); for (const a of [0.5, 2.64, 4.7]) m.push().rotZ(a).box(1.4, -0.25, 1.5, 2.2, 0.25, 2.3, S.steelDark).pop(); });
    m.pop();
    m.extrude('y', [[3.6, Z + 3.8], [7.4, Z + 4.4], [7.8, Z + 5.2], [3.2, Z + 5.6]], -2.9, 2.9, TEAM, { bevel: 0.3 });
    // Pipe around the body that feeds the nozzles
    m.torus(0, 0, Z - 3, 5.9, 0.6, S.copper, { n: 14, k: 4 });
    for (const a of [0.34, -0.34, 1.62, -1.62, 2.62, -2.62]) {
        m.push().rotZ(a).move(5.6, 0, Z - 3).rotY(RIGHT + 0.2);
        m.lathe(0, 0, [[0.9, 0], [0.8, 1.7], [1.7, 3.6]], S.steelDark, { n: 8, ...RING });
        m.oneSided(() => m.poly(circle(0, 0, 1.6, 8).map(([x, y]) => [x, y, 3.3]), [0, 0, 1], S.dark));
        small(m, () => { m.lathe(0, 0, [[1.7, 3.5], [2, 3.7], [1.4, 3.7], [1.2, 3.2]], S.brass, { n: 8, ...RING }); m.lathe(0, 0, [[0.85, 1.2], [1.2, 1.3], [1.2, 1.9], [0.85, 2]], S.brass, { n: 6, ...RING }); });
        m.point('muzzle', 0, 0, 3.8);
        m.pop();
    }
    // Bottles of gas on its back, each with a window, straps, a valve with its wheel and a hose
    m.both(() => {
        m.push().rotZ(2.1).move(5.8, 0, Z - 2.6).rotY(0.46);
        m.lathe(0, 0, [[1.4, -0.7], [2.5, 0.4], [2.5, 7], [1.7, 8.4], [0.8, 8.8]], S.yellow, { n: 10, smooth: true, bands: [S.yellow, M.bands(S.yellow, [[2.2, 4.4, ACID]]), S.yellow, S.yellow] });
        small(m, () => {
            for (const z of [1, 5.6]) m.lathe(0, 0, [[2.5, z - 0.1], [2.85, z], [2.85, z + 0.8], [2.5, z + 0.9]], S.steelDark, { n: 10, ...RING });
            m.cyl(0, 0, 8.7, 9.8, 0.8, 0.7, S.brass, { n: 6 });
            m.torus(0, 0, 10, 1.1, 0.26, M.paint('red:4', { kind: 'metal' }), { n: 8, k: 4 });
            m.box(-1.3, -0.25, 9.8, 1.3, 0.25, 10.1, S.pipe);
            for (const s of [-1, 1]) m.box(-3, s * 1.2 - 0.3, 1, -1.8, s * 1.2 + 0.3, 6.4, S.steelDark);
        });
        G.hose(m, [[0.6, 0.6, 9.2], [2.6, 1.6, 8.4], [3.6, 1.8, 4], [2.2, 1.2, -1]], 0.42, S.black);
        m.pop();
    });
    // Radiator at the rear, straps for the crew that carries it, bolts around the shell
    m.push().rotZ(Math.PI).move(4.4, 0, Z + 2.2).rotY(-0.36); m.box(0, -2, -1.6, 1.2, 2, 1.8, NIGHT, { side: S.louvre }); m.pop();
    aerial(m, -1.6, 1.4, Z + 6.8, 10, { lean: 0.14 });
    m.both(() => G.handle(m, [1.6, 2.6, Z + 6.6], [-1.4, 2.8, Z + 6.6], [0, 0.4, 1.2]));
    small(m, () => { for (let i = 0; i < 10; i++) { const a = ((i + 0.5) * TAU) / 10, p = [Math.cos(a) * 5.5, Math.sin(a) * 5.5, Z + 3.5]; G.studs(m, p, p, 1, [Math.cos(a), Math.sin(a), 0.6]); } });
    places(m, { smoke: [[0, 0, Z + 8]], fire: [[-3, 3, Z + 6]], exhaust: [[-5.6, 0, Z + 3]] });
    m.pop();
}
