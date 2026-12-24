// Vehicles that carry something: Hailer (half-track with four flak guns), Fuse (lorry with a huge charge).
import { ARMOUR, CAST, DECK, G, LOWER, M, RIGHT, RING, S, TAU, TEAM, WARHEAD, aerial, barrelled, crewHatch, leaning, lost, places, slope, small, tools } from './common.mjs';

const PANE = M.glass('glass:3', { px: 5.4, py: 9, frame: 'ink:4' });

export function hailer(m) {
    m.part('body');
    m.box(-20, -6, 4.2, 19, 6, 8.4, LOWER);
    G.track(m, { x0: -21, x1: 5.4, y: 9.2, w: 5.4, h: 8.8, wheels: 4, returns: 2, sprocket: 'front', dish: 'holes' });
    G.wheels(m, [{ x: 13.8, steer: true }], { y: 9, r: 4.6, w: 3.8, name: 'tyre' });
    // Bonnet with shutters in front of the radiator, a roller below it that climbs out of ditches
    m.extrude('y', [[8, 8.4], [18.8, 8.4], [19.8, 10], [18.8, 13.2], [8, 14.8]], -5, 5, ARMOUR, { bevel: 0.7 });
    m.box(19.3, -3.6, 9, 20.1, 3.6, 12.6, S.steelDark, { side: S.louvre });
    m.rod([21.2, -5.4, 5.2], [21.2, 5.4, 5.2], 1.5, S.steel, { n: 8 });
    small(m, () => { for (const s of [-1, 1]) { m.beam([18.6, s * 4.6, 6.6], [21.2, s * 5.2, 5.2], 0.7, 1, S.steelDark); for (let i = 0; i < 4; i++) m.box(10 + i * 2, s * 5, 9.6, 11 + i * 2, s * 5.35, 12.2, S.steelDark); } });
    m.detail(() => { m.box(9, -0.3, 14.3, 18.6, 0.3, 14.9, S.steelDark); });
    // Cab with flaps over its windows, propped open
    m.extrude('y', [[0.4, 8.4], [8.2, 8.4], [8.2, 14.2], [6.4, 18.8], [0.4, 18.8]], -7.6, 7.6, ARMOUR);
    m.box(-0.4, -8, 18.8, 6.8, 8, 19.6, TEAM, { bevel: 0.4 });
    slope(m, [6.4, 18.8], [8.2, 14.2], (l) => {
        for (const y of [-3.8, 3.8]) {
            m.box(0.7, y - 2.9, 0, l - 0.7, y + 2.9, 0.15, S.steelDark, { top: PANE });
            m.push().move(0.3, y, 0.2).rotY(-1.05).box(0, -3.1, 0, l - 0.6, 3.1, 0.5, TEAM, { bevel: 0.2 }).pop();
            m.detail(() => { for (const v of [-2.6, 2.6]) m.beam([2.8, y + v, 0.2], [1.9, y + v, 3.4], 0.3, 0.3, S.pipe); });
        }
    });
    m.both((s) => {
        G.arch(m, 13.8, 4.6, 5.6, 5, 11.4, TEAM, { from: 0.15, to: Math.PI - 0.5 });
        G.headlamp(m, 18.4, 8.4, 11.6, 1.2);
        G.visionBlock(m, '+y', 4.6, 7.6, 15.6, 3.2, 1.6);
        m.detail(() => { m.box(1.4, 7.6, 9.2, 7, 8, 14, ARMOUR); m.box(2, 7.9, 12, 3.4, 8.4, 12.5, S.pipe); for (const z of [10, 13]) m.box(6.6, 7.7, z, 7.6, 8.3, z + 0.7, S.pipeDark); });
        m.box(2, 7.8, 5.2, 7.8, 11.4, 5.9, S.steelDark, { top: S.grate });
        G.towHook(m, 19, 3, 7); G.towHook(m, -20, 3.4, 6.4, { side: '-x' }); G.tailLamp(m, -20.6, 8, 8.8);
        G.mudFlap(m, -21.4, 9.2, 8.8, 5, 4);
        // Platform with walls that fold down for the crew
        for (const [i, [a, b]] of [[-20.4, -13.6], [-13.2, -6.8], [-6.4, -0.4]].entries()) {
            if (lost(m, s, i)) continue;
            leaning(m, 0, 11.8, 9.8, 0, -0.16, () => { m.box(a, 0, 0, b, 0.7, 5, TEAM); m.detail(() => { m.box(a + 0.5, 0.7, 0.4, a + 1.1, 1.2, 4.6, S.steelDark); m.box(b - 1.1, 0.7, 0.4, b - 0.5, 1.2, 4.6, S.steelDark); m.box(a + 1.6, 0.6, 2, b - 1.6, 0.95, 3.6, ARMOUR); for (const x of [a + 1.2, b - 2]) m.box(x, -0.4, -0.5, x + 0.9, 0.9, 0.4, S.pipe); }); });
        }
        // Ready rounds in racks along the walls
        m.box(-19, 8.8, 9.8, -14.6, 11.4, 12, S.can);
        small(m, () => { for (let i = 0; i < 5; i++) { m.rod([-18.5 + i * 0.86, 10.1, 11.8], [-18.5 + i * 0.86, 10.1, 13.4], 0.36, S.brass, { n: 5 }); m.rod([-18.5 + i * 0.86, 10.1, 13.4], [-18.5 + i * 0.86, 10.1, 14.2], 0.34, WARHEAD, { n: 5, r1: 0.05 }); } });
        if (s > 0) G.stowage(m, -4.8, 9, 9.8, -0.8, 11.6, 12.4, { side: '-y', mat: DECK });
        else { G.jerrycan(m, -1.8, 10.4, 9.8); G.jerrycan(m, -5.2, 10.4, 9.8); }
    });
    m.box(-20.6, -11.8, 8.8, 0.4, 11.8, 9.8, LOWER, { top: M.steel('steel:4', { px: 6, py: 6 }) });
    m.box(-21.2, -11.6, 9.8, -20.5, 11.6, 14.2, ARMOUR);
    m.detail(() => { for (const y of [-7, 0, 7]) m.box(-21.7, y - 0.5, 9.4, -21, y + 0.5, 14, S.steelDark); });
    G.numberPlate(m, '-x', -21.2, 3.6, 12, '2-15', { h: 1.5 });
    G.exhaust(m, [[8, -5.6, 7.4], [6.4, -8.6, 7.4], [0.6, -8.8, 7.2], [-0.8, -10.4, 7]], 0.75);
    m.detail(() => crewHatch(m, 3.2, 3.6, 19.6, 1.8));
    aerial(m, 0.6, -6.6, 19.4, 12, { lean: 0.12 });
    tools(m, '-y', 6.6, -7.9, 14.8, ['axe']);
    m.push().move(1.2, 0, 14).rotY(-RIGHT); G.tyre(m, 3.6, 2.4, { lugs: 8 }); m.pop();
    places(m, { smoke: [[14, 0, 14.6]], fire: [[14, 2, 14.6], [-17, 9, 12]], tow: [[20.6, 3, 7], [20.6, -3, 7], [-21.8, 3.4, 6.4], [-21.8, -3.4, 6.4]] });

    // Gun carriage: platform, two cheeks, shield, seat, drums, four barrels with flared flash hiders
    m.push().move(-10.4, 0, 9.8);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.1, 1, 5.6, 5.4, S.gun, { n: 14, bottom: null });
    m.box(-5.4, -4.6, 1, 4.4, 4.6, 1.7, DECK);
    m.both((s) => {
        m.extrude('y', [[-2.6, 1.7], [2.8, 1.7], [1.6, 10.8], [-1.2, 10.8]], 3.6, 4.6, ARMOUR);
        // Shield in two wings that sweep back, with a gap for the barrels
        m.push().move(3.4, 2.6, 2).rotZ(-0.42).rotY(-0.14);
        m.box(0, 0, 0, 0.7, 5.6, 9.6, TEAM, { bevel: 0.3 });
        m.detail(() => { G.studs(m, [0.7, 0.9, 1], [0.7, 0.9, 8.4], 4, [1, 0, 0]); G.studs(m, [0.7, 4.8, 1], [0.7, 4.8, 8.4], 4, [1, 0, 0]); m.box(-0.6, 1.4, 3, 0, 4.6, 3.6, S.steelDark); m.box(-0.6, 1.4, 7, 0, 4.6, 7.6, S.steelDark); });
        m.pop();
        m.detail(() => { m.push().move(-0.2, 5, 5).rotX(-RIGHT); m.torus(0, 0, 0, 1.6, 0.25, S.pipe, { n: 8, k: 4 }); m.box(-1.5, -0.15, -0.15, 1.5, 0.15, 0.15, S.pipe); m.pop(); });
    });
    m.box(-7.4, 1.6, 1.4, -4.4, 4.4, 4.4, S.strap, { bevel: 0.4 }); m.box(-8, 1.6, 4.2, -7.2, 4.4, 8, S.strap, { bevel: 0.3 });
    m.detail(() => { m.box(-6.6, -4.6, 1.7, -3, -2, 5.2, S.can, { bevel: 0.3 }); m.rod([-3.4, 3, 8.4], [2.4, 3, 11.4], 0.3, S.pipeDark, { n: 4 }); m.push().move(2.6, 3, 11.8).rotY(RIGHT).torus(0, 0, 0, 1.2, 0.18, S.pipe, { n: 10, k: 3 }).pop(); });
    m.part('barrel', { parent: 'turret', pivot: [0, 0, 9.6] });
    m.push().move(0, 0, 9.6).rotY(-0.36);
    m.push().rotX(-RIGHT).cyl(0, 0, -3.8, 3.8, 1.3, 1.3, S.steelDark, { n: 8 }).pop();
    m.box(-4.6, -3.1, -1.9, 3.4, 3.1, 1.9, ARMOUR, { bevel: 0.5 });
    for (const y of [-1.7, 1.7]) {
        m.push().move(-1.4, y, 1.8); m.lathe(0, 0, [[1.55, 0], [1.55, 1.8], [1.1, 2.2]], S.steelDark, { n: 10, bottom: null }); m.pop();
        for (const z of [-1, 1]) {
            barrelled(m, 0, y, z, [[3.2, 0.95], [9.6, 0.85], [10, 0.62], [20.6, 0.58]], S.gun, { n: 6 });
            small(m, () => { barrelled(m, 0, y, z, [[19.6, 0.65], [22.2, 1.25], [22.2, 0.8], [20.8, 0.4]], S.gun, { n: 8, ...RING, bands: [S.gun, S.steel, S.dark] }); barrelled(m, 0, y, z, [[3.4, 1.12], [9, 1.12]], S.spiral, { n: 7, ...RING }); });
            m.point('muzzle', 22.2, y, z);
        }
    }
    m.box(10, -2.5, -1.8, 10.8, 2.5, 1.8, S.steelDark);
    m.pop();
    m.pop();
}

export function fuse(m) {
    m.part('body');
    m.box(-20, -4.6, 5, 18, 4.6, 7.8, LOWER);
    G.wheels(m, [{ x: 13, steer: true }, { x: -7, twin: true }, { x: -15.8, twin: true }], { y: 8.4, r: 4.4, w: 3.4 });
    // Bonnet and cab with plates bolted over the glass
    m.extrude('y', [[8.6, 7.8], [18.6, 7.8], [19.2, 9.4], [18.4, 13], [8.6, 14]], -4.8, 4.8, ARMOUR, { bevel: 0.7 });
    m.extrude('y', [[0.6, 7.8], [9, 7.8], [9, 14], [7.2, 19.4], [0.6, 19.4]], -7.4, 7.4, TEAM);
    m.box(-0.2, -7.8, 19.4, 7.6, 7.8, 20.2, ARMOUR, { bevel: 0.4 });
    slope(m, [7.2, 19.4], [9, 14], (l) => {
        m.box(0.5, -6.6, 0, l - 0.3, 6.6, 0.12, S.steelDark, { top: PANE });
        for (const y of [-3.4, 3.4]) { m.box(0.9, y - 2.9, 0.3, 2.5, y + 2.9, 0.9, DECK); m.box(3.4, y - 2.9, 0.3, l - 0.2, y + 2.9, 0.9, DECK); G.studs(m, [1.6, y - 2.2, 0.9], [1.6, y + 2.2, 0.9], 3); G.studs(m, [4.4, y - 2.2, 0.9], [4.4, y + 2.2, 0.9], 3); }
    });
    // Ram: two plates like a plough in front of a cage of bars
    m.both((s) => {
        m.prism([[23.6, 0], [23, 0], [19.4, 7.8], [20.2, 8.4]], 3.4, 9, S.hazard);
        m.detail(() => { m.beam([17.6, 3.8, 6.4], [21.4, 3.8, 6.4], 1, 1, S.steelDark); for (const z of [10.4, 12]) m.beam([21, 0, z], [19.6, 5, z], 0.5, 0.5, S.pipe); m.beam([20.2, 3, 9], [20.2, 3, 12.6], 0.5, 0.5, S.pipe); });
        G.arch(m, 13, 4.4, 5.4, 4.8, 10.6, TEAM, { from: 0.2, to: Math.PI - 0.6 });
        G.headlamp(m, 17.6, 7.6, 11, 1.1);
        m.detail(() => { m.box(1.4, 7.4, 8.4, 7.6, 7.8, 13.6, TEAM); m.box(2, 7.7, 11.8, 3.4, 8.2, 12.3, S.pipe); m.box(1, 7.4, 14.4, 7, 7.9, 15.4, DECK); m.box(1, 7.4, 17, 7, 7.9, 18.4, DECK); m.poly([[1.2, 7.45, 15.4], [6.8, 7.45, 15.4], [6.8, 7.45, 17], [1.2, 7.45, 17]], [0, 1, 0], S.glassDark); });
        m.box(1, 7.4, 4.8, 7.6, 9.8, 5.5, S.steelDark, { top: S.grate });
        G.tailLamp(m, -20.4, 6, 7.6);
        G.mudFlap(m, -20.8, 8.4, 7.4, 6, 4.2);
        G.towHook(m, -20, 2.6, 6.2, { side: '-x' });
        // Bed with stakes, bottles of gas strapped into its corners
        m.box(-20.4, 8.4, 8.6, -0.6, 9.2, 11.4, DECK);
        m.detail(() => { for (let i = 0; i < 5; i++) m.box(-20 + i * 4.6, 9.2, 8.2, -19 + i * 4.6, 9.8, 11.8, S.steelDark); });
        for (const x of [-18.6, -2.6]) { m.lathe(x, 7, [[1.3, 8.6], [1.3, 14.4], [0.8, 15.6], [0.5, 15.8]], (s > 0) === (x < -9) ? WARHEAD : S.yellow, { n: 8, bottom: null }); m.detail(() => { m.cyl(x, 7, 15.7, 16.6, 0.5, 0.4, S.brass, { n: 5 }); m.lathe(x, 7, [[1.45, 11.6], [1.45, 12.2]], S.strap, { n: 8, ...RING }); }); }
    });
    m.box(-20.6, -9.2, 7.8, -0.4, 9.2, 8.6, LOWER, { top: S.timber });
    m.box(-21, -9.2, 8, -20.4, 9.2, 11.4, DECK);
    m.rod([-2.4, -9.4, 5.2], [3.2, -9.4, 5.2], 1.8, S.steel, { n: 8 });
    G.exhaust(m, [[2.4, 8.6, 9], [0, 8.6, 10], [0, 8.6, 21], [-1, 8.6, 22.2]], 0.8);
    // The charge: a drum in three saddles, bands, a plate with fuses at each end, detonators on top, wired to a box with a clock
    const Z = 15.4, X0 = -19, X1 = -2.2;
    for (const x of [-16.4, -10.6, -4.8]) m.extrude('x', [[-6, 8.6], [6, 8.6], [5.4, 13], [3.4, 10.6], [0, 9.6], [-3.4, 10.6], [-5.4, 13]], x - 0.7, x + 0.7, S.steelDark);
    barrelled(m, 0, 0, Z, [[X0, 4], [X0 + 1.4, 5.6], [X0 + 5, 5.8], [X0 + 5, 5.8], [X0 + 8, 5.8], [X0 + 8, 5.8], [X1 - 1.4, 5.8], [X1, 4]], CAST, { n: 14, bands: [S.steelDark, CAST, CAST, S.hazard, CAST, CAST, S.steelDark], top: DECK, bottom: DECK });
    small(m, () => {
        for (const x of [-16.4, -4.8]) barrelled(m, 0, 0, Z, [[x - 0.6, 5.8], [x - 0.6, 6.2], [x + 0.6, 6.2], [x + 0.6, 5.8]], S.pipeDark, { n: 14, ...RING });
        for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; G.studs(m, [X0, Math.cos(a) * 3.2, Z + Math.sin(a) * 3.2], [X0, Math.cos(a) * 3.2, Z + Math.sin(a) * 3.2], 1, [-1, 0, 0], 0.5); }
        m.box(X0 - 0.9, -1.6, Z - 1.4, X0, 1.6, Z + 1.4, S.steelDark, { back: M.fields(S.steelDark, [[0.16, 0.24, 0.84, 0.76, M.light('tail')]]) });
        for (const [i, x] of [-16, -13, -8.6, -5.4].entries()) { m.cyl(x, 0, Z + 5.7, Z + 6.9, 1.1, 1, S.steelDark, { n: 7 }); m.dome(x, 0, Z + 6.9, 0.85, 1, S.head, { n: 7, rows: 2 }); G.hose(m, [[x, 0.9, Z + 6.2], [x + 0.8, 2.4 + i * 0.3, Z + 6], [x + 2.4, 3 + i * 0.5, Z + 5.2], [-1.6, 3 + i * 0.6, Z + 1.6]], 0.26, i & 1 ? S.brass : S.black); }
    });
    m.box(-1.8, 1.8, 12, 0.6, 6.2, 17.6, DECK, { bevel: 0.4 });
    G.beacon(m, -0.6, -4.6, 20.2, 1.1);
    G.marking(m, '+y', -7.6, 5.85, Z, 3.6, { shape: 'triangle', color: 'red:4' }); G.marking(m, '-y', -7.6, -5.85, Z, 3.6, { shape: 'triangle', color: 'red:4' });
    G.numberPlate(m, '-x', -21, 0, 9.8, 'T-07', { h: 1.5 });
    crewHatch(m, 3.4, 3, 20.2, 1.7);
    aerial(m, 1, -6.6, 20, 11, { lean: 0.12 });
    places(m, { smoke: [[13, 0, 14]], fire: [[13, 2, 14], [-11, 0, 21.4]], tow: [[-21.8, 2.6, 6.2], [-21.8, -2.6, 6.2], [23.4, 0, 6]] });
}
