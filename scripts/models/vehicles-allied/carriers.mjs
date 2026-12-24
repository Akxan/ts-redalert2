// Vehicles of the Allies that carry something: soldiers, ore, a construction yard, other vehicles.
import {
    BELLY, BLACK, COPPER, DARK, G, GREY, HULL, K, M, PANE, PLAIN, RIGHT, RING, S, TAU, TEAM, aerial, armour, axles, barrel, belly, bullBar, circle, coils, hatch, isHit, 
    lamps, loose, mirror, moving, pane, plates, row, scale, sight, slab, slope, tails, tracks, turned, turret, vehicle,
} from './shared.mjs';

const CRATE = M.paint('olive:3.2'), TIP = M.paint('red:4.4'), TESLA = M.light('tesla');
const mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);

// ---------------------------------------------------------------- infantry fighting vehicle: six wheels, narrow cab, four turrets that take turns
const MOUNT = [-5, 0, 14];
// Box of four rocket tubes with its lids open, drawn around its middle.
function rocketBox(m) {
    m.box(-6.6, -3.1, -3.1, 6.4, 3.1, 3.1, HULL, { bevel: 0.6, side: S.gun });
    for (const x of [-4.8, 3.2]) m.box(x, -3.45, -3.45, x + 2.2, 3.45, 3.45, TEAM, { bevel: 0.6 });
    m.detail(() => {
        for (const y of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) m.push().move(6.4, y, z).rotY(RIGHT).lathe(0, 0, [[1.4, 0], [1.4, 0.7], [1.05, 0.7], [1, 0.1]], S.steelDark, { n: 7, ...RING }).lathe(0, 0, [[0.8, 0], [0, 1.5]], TIP, { n: 6, ...RING }).pop();
        m.box(-7, -2.5, -2.5, -6.5, 2.5, 2.5, S.louvreDark);
    });
    G.studs(m, [-1.8, 2.5, 3.1], [2.2, 2.5, 3.1], 3);
    G.handle(m, [-1.4, -1, 3.1], [1.4, -1, 3.1]);
    return m;
}
function missileTurret(m) {
    m.prism([[3.6, -1.6], [3.6, 1.6], [2.2, 2.7], [-3.6, 2.7], [-4.4, 1.6], [-4.4, -1.6], [-3.6, -2.7], [2.2, -2.7]], 2, 8.6, HULL, { taper: 0.86, bevel: 0.6 });
    m.box(2.4, -1.3, 4.6, 4.1, 1.3, 7.2, GREY, { bevel: 0.4, side: S.glassDark });
    m.detail(() => {
        // Search radar on top
        m.cyl(-1.4, 0, 8.5, 9.6, 1, 0.8, S.steelDark, { n: 8 });
        m.box(-2.2, -2.8, 9.6, -0.8, 2.8, 11.8, GREY, { bevel: 0.4, side: S.grate });
        for (const y of [-1.8, 1.8]) G.hose(m, [[-3.8, y, 3.4], [-6, y * 1.6, 3], [-7.4, y * 3, 4.4]], 0.4);
    });
    barrel(m, [-0.6, 0, 5.6], () => {
        m.push().move(-0.6, 0, 5.6).rotY(-0.14);
        m.push().rotX(RIGHT).cyl(0, 0, -3.6, 3.6, 1.3, 1.3, S.gun, { n: 6 }).pop();
        m.both(() => { m.push().move(0.6, 6.4, 0.6); rocketBox(m); for (const z of [1.5, -1.5]) m.point('muzzle', 7.6, 1.5, z); m.pop(); });
        m.pop();
    });
}
function gunTurret(m) {
    m.push().move(0, 0, 1.8);
    m.cyl(0, 0, 0, 1, 4.4, 4.4, S.gun, { n: 10, open: true, bottom: null });
    const low = [[6.4, 2.6], [2.8, 5.8], [-5.4, 5.6], [-7, 4]], high = [[3, 2.2], [0.8, 4], [-4.8, 4], [-5.8, 3]];
    plates(m, [[0.9, [[5.2, 2.4], [2.2, 4.8], [-4.8, 4.6], [-6, 3.4]]], [2.4, low], [6.2, high]], HULL, { mats: (r) => (r ? HULL : DARK), end: PLAIN });
    m.both(() => {
        armour(m, [[...low[0], 2.4], [...low[1], 2.4], [...high[1], 6.2], [...high[0], 6.2]], TEAM, { gap: 0.3, t: 0.8, bolts: 2 });
        m.detail(() => m.box(-4.4, 5, 1.6, 0.6, 7.2, 5, CRATE, { bevel: 0.5 }));
        G.hose(m, [[-0.6, 6.4, 5], [1.6, 5.4, 5.8], [4, 3, 5]], 0.5, S.brass);
        if (!isHit(m)) G.smokeLaunchers(m, -6, 4.8, 4.4, { n: 3, yaw: 1.2, r: 0.6 });
    });
    m.detail(() => { hatch(m, -2.4, 1.8, 6.2, 1.7); sight(m, 1.6, -2, 6.1, 2.4, 2, 2.6); });
    G.handle(m, [-4.6, -2.4, 6.2], [-2.4, -2.4, 6.2]);
    m.part('barrel1', { parent: 'turret1', pivot: [4.4, 0, 3.8] });
    m.box(3.4, -2.9, 1.8, 7, 2.9, 5.8, GREY, { bevel: 0.8 });
    for (const y of [-1.4, 1.4]) {
        turned(m, y, 3.8, [[6.8, 0.9], [18, 0.75]], S.gun, { n: 7 });
        m.detail(() => { turned(m, y, 3.8, [[7.4, 1.4], [11, 1.4]], S.jacket, { n: 7, ...RING }); turned(m, y, 3.8, [[17, 0.8], [17.2, 1.15], [19, 1.15]], S.brake, { n: 7, bottom: null, top: S.dark }); });
        m.point('muzzle1', 19, y, 3.8);
    }
    m.pop();
}
function craneTurret(m) {
    m.lathe(0, 0, [[3.6, 2], [3.2, 5]], S.yellow, { n: 10, bottom: null });
    m.box(-7, -3.6, 1, -2.4, 3.6, 5.4, TEAM, { bevel: 0.5 });
    m.detail(() => { m.box(-6.6, -3.9, 4, -2.8, 3.9, 4.6, GREY); m.box(-1.6, -4.8, 1.4, 2.2, -2.8, 4.6, CRATE, { bevel: 0.4 }); G.tools(m, 'top', -6.4, 0.8, 5.4, ['sledge', 'axe']); });
    // Two booms with their pistons, folded over the cab; claw and welding torch at the end
    const [a, b, c] = [[-0.6, 0, 6.4], [6.4, 0, 14.4], [14.6, 0, 8.6]];
    m.part('barrel2', { parent: 'turret2', pivot: a });
    m.detail(() => m.both(() => m.box(-2.2, 1.6, 4.4, 1.2, 2.5, 8, GREY, { bevel: 0.3 })));
    m.beam(a, b, 2.2, 2.6, S.yellow);
    m.detail(() => { G.piston(m, [1.8, 0, 4.4], mix(a, b, 0.62), 0.9); G.piston(m, mix(a, b, 0.7), mix(b, c, 0.4), 0.7); });
    m.beam(b, c, 1.7, 2, S.yellow);
    m.detail(() => {
        for (const [p, r] of [[a, 1.7], [b, 1.6], [c, 1.2]]) m.push().move(...p).rotX(RIGHT).cyl(0, 0, -1.7, 1.7, r, r, S.steelDark, { n: 8 }).pop();
        m.beam(mix(a, b, 0.2), mix(a, b, 0.3), 2.5, 2.9, S.hazard);
        for (const s of [-1, 1]) { m.beam([14.8, s * 0.7, 8], [16.6, s * 1.6, 6], 0.8, 1, S.gun); m.beam([16.6, s * 1.6, 6.2], [16.2, s * 0.6, 3.8], 0.7, 0.9, S.gun); }
        m.rod([14.6, 0, 8.2], [17.8, 0, 5], 0.35, S.brass, { n: 5 });
        m.ball(17.9, 0, 4.9, 0.6, TESLA, { n: 6, rows: 3 });
    });
    G.hose(m, [[-2, 1.4, 5], [1, 1.9, 10.4], [6.4, 1.9, 16], [11, 1.4, 12.6], [14, 0.9, 9.4]], 0.4);
    m.point('muzzle2', 17.9, 0, 4.6);
}
function energyTurret(m) {
    m.lathe(0, 0, [[4.2, 1.9], [4, 3]], GREY, { n: 10, bottom: null, top: DARK });
    m.both(() => {
        m.extrude('y', [[-4, 2], [3, 2], [1.8, 8.6], [-2.4, 8.6]], 3.3, 4.7, TEAM, { bevel: 0.4 });
        // Two bottles of charge behind
        m.detail(() => { m.push().move(-0.4, 4.7, 6.2).rotX(-RIGHT).cyl(0, 0, 0, 0.7, 1.4, 1.1, S.steelDark, { n: 7 }).pop(); turned(m, 2, 3.8, [[-8.4, 0.8], [-8, 1.5], [-4.2, 1.5], [-3.6, 0.8]], PLAIN, { n: 7, bands: [S.brass, PLAIN, S.brass] }); });
        G.hose(m, [[-4, 2, 3.8], [-4.6, 1.8, 6.4], [-3.6, 1, 7]], 0.42, COPPER);
    });
    m.part('barrel3', { parent: 'turret3', pivot: [-0.4, 0, 6.2] });
    turned(m, 0, 6.2, [[-5.4, 1.6], [-4.8, 2.7], [1.6, 2.7], [2.6, 1.9], [4.4, 1.7]], HULL, { n: 9, bands: [DARK, HULL, GREY, GREY] });
    turned(m, 0, 6.2, [[4.4, 1.1], [13, 0.9]], S.gun, { n: 8 });
    coils(m, 0, 6.2, [[5.6, 1.5], [7.8, 1.4], [10, 1.2]], { wide: 1.3, thick: 1, n: 8 });
    m.detail(() => { for (let i = 0; i < 3; i++) m.push().move(0, 0, 6.2).rotX((i * TAU) / 3 + 0.5).beam([12.4, 0, 0.8], [15.8, 0, 1.9], 0.6, 0.6, S.brass).pop(); });
    m.ball(14.4, 0, 6.2, 1.5, TESLA, { n: 6, rows: 3 });
    m.point('muzzle3', 15.8, 0, 6.2);
}
function fightingVehicle(m) {
    m.part('body');
    axles(m, [{ x: 11.4, steer: true }, -2, -12.6], { y: 8.2, r: 4.5, w: 3.8 });
    slab(m, [[-15.8, 4.4], [11, 3.8], [16, 6.4], [16.6, 9.4], [-16.6, 9.4], [-17, 7]], 5.6, DARK, [BELLY, DARK, HULL, DARK, DARK, DARK]);
    belly(m, [-15.8, 4.4], [11, 3.8], 5.6);
    const sill = [[17.8, 4.6], [13.6, 8.4], [-16, 8.6], [-17.6, 7.4]], deck = [[7.4, 4.4], [5, 6.2], [-14.8, 6.6], [-16.2, 5.6]];
    plates(m, [[9.2, [[16.8, 4.2], [12.8, 6.2], [-15.4, 6.2], [-17, 5.4]]], [10.4, sill], [14, deck]], HULL, { mats: (r) => (r ? HULL : DARK), end: PLAIN });
    // Cab with a split windscreen, visor and wipers
    slab(m, [[-0.4, 13.8], [9.4, 13.2], [6, 17.2], [-0.4, 17.2]], 5, HULL, [HULL, GREY, HULL, DARK], { bevel: 0.3 });
    m.both(() => {
        pane(m, [[8.7, 0.4, 14], [8.7, 4.4, 14], [6.5, 4.4, 16.6], [6.5, 0.4, 16.6]], PANE, 0.12);
        pane(m, [[7.4, 5, 14.4], [1.2, 5, 14.4], [1.2, 5, 16.6], [5.6, 5, 16.6]], PANE, 0.1);
        m.detail(() => { m.beam([4, 5.1, 14.2], [4, 5.1, 16.8], 0.5, 0.5, HULL); m.beam([8.9, 1, 14], [7.4, 3, 15.9], 0.24, 0.24, BLACK); m.box(5.6, 0.2, 17, 7.6, 4.8, 17.4, TEAM); });
    });
    m.box(-0.8, -5.3, 17.1, 6, 5.3, 17.7, TEAM, { bevel: 0.3 });
    hatch(m, 2.4, -2.2, 17.6, 1.5, { crew: true });
    m.detail(() => G.headlamp(m, 4.8, 2.6, 18.8, 0.9, { guard: false }));
    // Nose: board against waves on hinges, lamps, bar, winch
    slope(m, [7.4, 14], [17.8, 10.4], (l) => {
        m.box(3, -3.6, 0, l - 1.4, 3.6, 0.7, TEAM, { bevel: 0.3 });
        G.studs(m, [3.6, -3, 0.7], [3.6, 3, 0.7], 4);
        for (const y of [-3.9, 3.9]) G.piston(m, [2.6, y, 0.8], [6.4, y, 0.9], 0.45);
    });
    lamps(m, 16.6, 5.4, 11.8, 1.1);
    bullBar(m, 18.9, 5.4, 6.2, 10.6);
    m.detail(() => { m.box(16.4, -2, 5.6, 18.2, 2, 8, S.steelDark, { bevel: 0.3 }); m.rod([17.8, -1.4, 7.2], [17.8, 1.4, 7.2], 0.8, S.pipe, { n: 8 }); });
    G.numberPlate(m, '+x', 19, 0, 9, 'A53', { h: 1.2 });
    m.both((s) => {
        G.towHook(m, 16.6, 3.8, 6.4);
        G.towHook(m, -16.9, 3.8, 6, { side: '-x' });
        const guard = (x, mat) => G.arch(m, x, 4.5, 5.1, 5.8, 10.4, mat, { from: 0.2, to: Math.PI - 0.2, t: 0.7, n: 5 });
        guard(11.4, TEAM);
        m.detail(() => { guard(-2, HULL); guard(-12.6, HULL); });
        G.mudFlap(m, -17.7, 8.2, 7, 4, 4.4);
        const [a, b, c, d] = [[...sill[1], 10.4], [...sill[2], 10.4], [...deck[2], 14], [...deck[1], 14]];
        // Door of the crew in the side with window, step and hinges
        armour(m, [mix(a, b, 0.22), mix(a, b, 0.42), mix(d, c, 0.42), mix(d, c, 0.22)], TEAM, { inset: 0.2, gap: 0.2, t: 0.7 });
        const mid = mix(mix(a, b, 0.32), mix(d, c, 0.32), 0.5);
        m.detail(() => { m.push().move(mid[0], mid[1] + 0.8, mid[2]).rotX(0.54).box(-1.4, -0.1, -0.6, 1.4, 0.3, 0.7, S.steelDark, { front: S.glassDark }).box(-2.7, -0.1, -0.9, -2.1, 0.7, 0.9, S.pipe).pop(); m.box(2.4, 6.4, 5.2, 7, 8.2, 5.8, S.grate); for (const x of [2.8, 6.4]) m.beam([x, 6.6, 5.6], [x, 6.4, 9], 0.4, 0.4, S.pipeDark); });
        m.detail(() => G.stowage(m, -14.8, 7.2, 11.2, -7.4, 9.6, 14.2, { lids: 2, mat: s > 0 ? GREY : CRATE }));
        mirror(m, 6.4, 5.2, 14.8, 2.6);
        G.weld(m, [5, 6.2, 14.05], [-14.8, 6.6, 14.05]);
    });
    m.detail(() => G.exhaust(m, [[-4.8, 8.6, 12.2], [2.2, 8.4, 12.2], [2.2, 8.4, 16], [1.2, 8.4, 17.4]], 0.8));
    loose(m, () => { G.tools(m, '-y', -5.4, -7.6, 12, ['shovel', 'axe'], { gap: 1.1 }); });
    // Rear: twin doors, spare wheel, cans
    for (const s of [-1, 1]) m.box(-18, s > 0 ? 0.3 : -5.2, 6.6, -16.6, s > 0 ? 5.2 : -0.3, 13.6, GREY, { bevel: 0.3 });
    m.detail(() => { m.push().move(-18.1, -2.8, 10.6).rotY(-RIGHT); G.tyre(m, 3.2, 2, { lugs: 8 }); m.pop(); });
    m.detail(() => { for (const z of [8, 12]) m.box(-18.4, 4.6, z, -17.2, 5.6, z + 1, S.steelDark); m.box(-18.5, 0.8, 9.6, -18, 1.4, 11.4, S.pipe); m.box(-18.8, -5.6, 5.4, -16.8, 5.6, 6.2, S.hazard); });
    G.visionBlock(m, '-x', -18, 3, 11.8, 1.8, 0.8);
    tails(m, -17.5, 6.5, 12, 1.4);
    G.numberPlate(m, '-x', -18.1, 2.9, 8.4, 'A53', { h: 1.4 });
    // Roof behind the turret
    m.detail(() => hatch(m, -13, 2.8, 14, 1.8));
    G.engineGrille(m, -15.4, -5.6, -11, -1.2, 14, { across: 'y' });
    aerial(m, -14.6, 5.8, 14, 10);
    loose(m, () => { for (const y of [-7.4, -8.9]) G.jerrycan(m, -16.4, y, 10.4, 0); });
    m.point('smoke', 12, 0, 12).point('fire', -13, -3, 14.4).point('tow', -18, 0, 6);
    m.lathe(MOUNT[0], 0, [[5, 14.2], [5, 15.2], [4.2, 16]], GREY, { n: 12, bottom: null, bands: [S.steelDark, GREY], top: GREY });
    for (const [name, draw] of [['turret', missileTurret], ['turret1', gunTurret], ['turret2', craneTurret], ['turret3', energyTurret]]) turret(m, MOUNT, draw, { name });
    m.anim('turretNo', { kind: 'frames', parts: ['turret', 'turret1', 'turret2', 'turret3'], seconds: 4 });
    for (const h of [[9, 6, 12, 3.4], [-12, -7, 12, 3.4]]) m.hole(...h);
}

// ---------------------------------------------------------------- chrono miner: bin, cab, reactor of the time machine, scoop
// Ore bin with walls of real thickness; it tips around the hinge at its rear, the door in the rear wall swings up.
function oreBin(m, open) {
    const [x0, x1, y1, z0, z1] = [-22, -1, 12.6, 12.4, 22], hinge = [x0 + 2, 0, z0], inside = M.ribbed('steel:2.4', { pitch: 3 });
    const now = m.now;
    m.part('bin', { parent: 'body', pivot: hinge });
    m.push();
    if (open) m.move(...hinge).rotY(-0.42).move(...scale(hinge, -1));
    m.box(x0, -y1, z0, x1, y1, z0 + 0.8, DARK, { top: inside });
    m.both((s) => {
        m.box(x0, y1 - 0.9, z0 + 0.8, x1, y1, z1, HULL, { back: inside });
        m.box(x0 - 0.4, y1 - 1.3, z1, x1 + 0.4, y1 + 0.6, z1 + 1.1, TEAM, { bevel: 0.35 });
        for (const x of row(5, x0 + 0.7, x1 - 0.7)) m.detail(() => m.box(x - 0.6, y1, z0, x + 0.6, y1 + 0.9, z1, GREY));
        m.box(x0 + 5.8, y1, z0 + 1.6, x1 - 5.8, y1 + 0.5, z1 - 1.4, TEAM, { bevel: 0.2 });
        G.marking(m, '+y', (x0 + x1) / 2, y1 + 0.5, (z0 + z1) / 2 + 0.2, 4.6, { text: '27' });
        G.piston(m, [x0 + 9, y1 - 2.4, 10.6], [x0 + 13, y1 - 2.4, z0], 0.9);
    });
    m.box(x1 - 0.9, -y1 + 0.9, z0 + 0.8, x1, y1 - 0.9, z1 + 0.8, HULL, { back: inside });
    G.heap(m, x0 + 0.1, -y1 + 0.9, x1 - 0.9, y1 - 0.9, 20.4, { deep: 6.6, high: 3.4, lumps: 32 });
    m.part('door', { parent: 'bin', pivot: [x0 - 0.4, 0, z1] });
    m.push();
    if (open) m.move(x0 - 0.4, 0, z1).rotY(1.15).move(0.4 - x0, 0, -z1);
    m.box(x0 - 0.9, -y1 + 0.3, z0 - 0.4, x0, y1 - 0.3, z1 + 0.3, HULL, { side: inside });
    m.box(x0 - 1.5, -y1 + 0.3, z0 - 0.6, x0 - 0.8, y1 - 0.3, z0 + 1.6, S.hazard);
    m.box(x0 - 1.4, -4, z0 + 3, x0 - 0.8, 4, z1 - 1.6, TEAM, { bevel: 0.2 });
    m.detail(() => { for (const y of [-9.4, -5.6, 5.6, 9.4]) { m.box(x0 - 1.6, y - 0.6, z0, x0 - 0.9, y + 0.6, z1, GREY); m.box(x0 - 1.9, y - 0.9, z1 - 1.2, x0 - 0.8, y + 0.9, z1 + 0.6, S.pipeDark); } });
    m.pop();
    m.pop();
    m.now = now;
    if (!open) m.anim('unload', { kind: 'swing', part: 'bin', axis: [0, 1, 0], angle: 0.42, seconds: 8 });
}
const chronoMiner = (open) => (m) => {
    m.part('body');
    slab(m, [[-19, 3.4], [14, 3.2], [18.4, 6.4], [18.4, 11], [-20.4, 11], [-21, 6]], 7.4, DARK, [BELLY, DARK, HULL, DARK, DARK, DARK]);
    belly(m, [-19, 3.4], [14, 3.2], 7.4);
    tracks(m, { x0: -22, x1: 20.4, y: 11, w: 6.4, h: 10, wheels: 6, sprocket: 'front', pitch: 3 });
    m.both(() => {
        G.fender(m, { x0: -20, x1: 16, y0: 7.4, y1: 14.4, z: 11, front: 4.6, rear: 2.2, drop: 3, mat: HULL });
        G.skirt(m, { x0: -19.8, x1: 16.2, y: 14.4, z0: 6.8, z1: 10.7, plates: 6, mats: [HULL, TEAM, TEAM, HULL, HULL, TEAM] });
        G.towHook(m, -20.8, 3.6, 6, { side: '-x' });
        G.mudFlap(m, -22.6, 11, 8, 6, 4);
    });
    tails(m, -20.8, 6, 9.4, 2);
    G.numberPlate(m, '-x', -21, 0, 8.4, '2-27');
    m.point('tow', -22, 0, 6);
    m.box(-20.4, -9, 11, -2, 9, 12.4, BELLY);
    oreBin(m, open);

    // Cab on the left
    slab(m, [[1.4, 11], [17.4, 11], [17.4, 14.4], [1.4, 14.4]], 4.6, TEAM);
    m.push().move(0, -7.6, 0);
    m.box(1.4, -6, 11, 17.6, 4.6, 14.6, TEAM, { bevel: 0.3 });
    m.extrude('y', [[1.4, 14.6], [17.6, 14.6], [14.4, 21.4], [1.4, 21.4]], -5.6, 4.2, HULL, { bevel: 0.3 });
    m.box(0.8, -6.2, 21.2, 14.8, 4.8, 22.3, TEAM, { bevel: 0.45 });
    pane(m, [[17.3, -4.8, 15.4], [17.3, 3.4, 15.4], [14.8, 3.4, 20.6], [14.8, -4.8, 20.6]], GLASS3, 0.14);
    for (const y of [-5.6, 4.2]) for (const [a, b, c] of [[9.4, 15.6, 14], [2.6, 8.2, 8.2]]) pane(m, [[a, y, 15.6], [b, y, 15.6], [c, y, 20.4], [a, y, 20.4]], PANE, 0.12);
    m.detail(() => {
        for (const y of [-2.6, 1.4]) m.beam([17.2, y, 15.6], [15.6, y + 1.4, 19], 0.26, 0.26, BLACK);
        m.box(14.6, -5.8, 21.4, 16.4, 4.4, 21.9, TEAM);
        for (const y of [-6.1, 4.65]) { m.box(2, y - 0.1, 14.8, 8.9, y + 0.1, 15.2, S.steelDark); m.box(8.6, y - 0.1, 11.8, 8.9, y + 0.1, 21, S.steelDark); m.box(3, y - 0.3, 13.2, 4.6, y + 0.3, 13.7, S.pipe); }
        m.box(6.4, -4.6, 22.2, 11.4, 2.4, 23.4, GREY, { bevel: 0.4, side: S.louvreDark });
    });
    for (const y of [-4.6, -0.8, 3]) G.headlamp(m, 14.6, y, 23.2, 0.9, { guard: false });
    G.beacon(m, 2.8, 2.6, 22.2, 1.1);
    m.pop();
    m.point('hatch', 6, -14.4, 12);
    loose(m, () => m.push().scale(1, -1, 1).move(15, 13.4, 0) && mirror(m, 0, 0, 15.4, 3.4).pop());
    aerial(m, 2.6, -12.2, 22.2, 9);
    K.ladder(m, '-y', 5.2, -14.8, 3, 12, { w: 3.6, off: 0.4, mat: S.yellow });

    // Reactor on the right: glowing glass between two rings, coils, a caged ball on top
    m.push().move(7, 7.6, 11);
    m.prism(circle(0, 0, 6.2, 8), 0, 2.2, DARK, { bevel: 0.6 });
    m.cyl(0, 0, 2.2, 10.4, 3.2, 3.2, TESLA, { n: 10, open: true, bottom: null });
    m.detail(() => {
        for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + 0.4; m.rod([Math.cos(a) * 4.5, Math.sin(a) * 4.5, 2], [Math.cos(a) * 4.5, Math.sin(a) * 4.5, 10.6], 0.6, S.brass, { n: 5 }); }
        for (const z of [3.1, 9.6]) m.torus(0, 0, z, 3.8, 0.8, COPPER, { n: 12, k: 5 });
    });
    m.lathe(0, 0, [[5.4, 10.2], [5.4, 11.6], [3, 13], [2, 14.4]], HULL, { n: 10, bands: [GREY, HULL, GREY] });
    m.ball(0, 0, 16.8, 2.9, ORB, { n: 10, rows: 6 });
    m.detail(() => { for (let i = 0; i < 3; i++) m.push().move(0, 0, 16.8).rotZ((i * TAU) / 6).rotX(RIGHT).torus(0, 0, 0, 3.15, 0.28, S.steelDark, { n: 12, k: 3 }).pop(); m.torus(0, 0, 16.8, 3.2, 0.34, S.brass, { n: 12, k: 4 }); m.cyl(0, 0, 19.8, 21, 0.7, 0.4, S.steelDark, { n: 6 }); });
    G.hose(m, [[-5, 1.6, 1.4], [-7, 1.4, 5], [-7.4, 0.6, 9]], 0.6);
    G.hose(m, [[-3.8, -2.6, 11], [-6, -3, 13], [-7.6, -3.4, 10.4]], 0.6);
    m.pop();
    G.stowage(m, 14, 9.4, 11, 17.4, 13.6, 13.8, { side: '+x', mat: GREY });
    G.exhaust(m, [[0.4, 3, 11.4], [0.4, 3, 23], [-0.8, 3, 24.8]], 0.9);
    m.point('smoke', 0.4, 3, 24).point('fire', 2, 2, 14);
    lamps(m, 18.4, 11.4, 12.4, 1.1);

    // Scoop on two arms with the pistons that lift it
    moving(m, 'scoop', [16.4, 0, 8.6], () => {
        m.both(() => {
            m.beam([16.4, 6, 8.6], [23, 6, 7], 1.6, 2, S.yellow);
            G.piston(m, [18.2, 4.2, 9.8], [24.4, 4.2, 6.8], 0.75);
        });
        m.extrude('y', [[22.4, 9.4], [21.8, 3.2], [23.4, 0.7], [27.4, 0.5], [27.4, 1.1], [24, 1.7], [22.8, 3.8], [23.4, 9.4]], -11.6, 11.6, S.yellow, { sides: [S.hazard, DARK, S.steelDark, S.steel, S.steel, S.steelDark, S.steelDark, S.yellow] });
        for (const y of [-11.6, 10.8]) m.extrude('y', [[22, 9.4], [21.8, 3.2], [23.4, 0.7], [27.4, 0.6], [25.2, 7.6], [23.4, 9.4]], y, y + 0.8, S.yellow);
        m.detail(() => { for (const y of row(8, -10.4, 10.4)) m.extrude('y', [[27, 0.4], [29.2, 0.2], [27, 1.4]], y - 0.7, y + 0.7, S.steel); });
        for (let i = 0; i < 5; i++) m.detail(() => G.nugget(m, 24.6 + (i % 2) * 0.8, -8 + i * 3.8, 2.4, 1.3, i + 3));
    });
    if (!open) m.anim('harvest', { kind: 'swing', part: 'scoop', axis: [0, 1, 0], angle: 0.24, seconds: 1.4 });
    for (const h of [[-10, 12.6, 17, 4], [10, -12, 17, 3.6]]) m.hole(...h);
};
const GLASS3 = M.glass('glass:3.4', { px: 4.4, py: 9, frame: 'ink:4' }), ORB = M.make((o, s, t, w, h) => M.set(o, t > h * 0.72 ? 'glass:6.8' : t > h * 0.45 ? 'glass:5' : 'glass:3.6'), { gloss: 1, edge: 0, kind: 'none' });

// ---------------------------------------------------------------- mobile construction vehicle: folded yard on eight wheels
function constructionVehicle(m) {
    const panel = M.steel('white:4.2', { px: 9, py: 13, seam: 0.5 });
    m.part('body');
    axles(m, [{ x: 19.4, steer: true }, { x: 8.6, steer: true }, { x: -9.6, twin: true }, { x: -20, twin: true }], { y: 10, r: 4.9, w: 4.4, nuts: 8 });
    m.box(-25.6, -5.4, 5.4, 22, 5.4, 9, BELLY);
    // Frame, gear box and shafts below
    m.detail(() => { for (const y of [-3.9, 3.9]) m.box(-25, y - 0.7, 4.5, 21.4, y + 0.7, 5.5, DARK); m.rod([-19, 0, 4.5], [18, 0, 4.5], 0.65, S.steelDark, { n: 6 }); m.box(-3, -2.4, 3.4, 4, 2.4, 5.5, GREY, { bevel: 0.4 }); });
    m.detail(() => { for (const y of [-6.6, 6.6]) turned(m, y, 6.4, [[-4.4, 1.6], [-4, 2], [3, 2], [3.4, 1.6]], S.steel, { n: 8 }); });
    m.both((s) => {
        for (const x of [19.4, 8.6, -9.6, -20]) G.arch(m, x, 4.9, 5.5, 6, 12.8, x > 0 ? TEAM : HULL, { from: 0.15, to: Math.PI - 0.15, t: 0.7, n: 5 });
        G.mudFlap(m, -26, 10, 8, 5, 4.6);
        // Lockers, tank and steps between the axles
        m.detail(() => G.stowage(m, -3.6, 9, 5.6, 2.4, 12.4, 10.4, { lids: 1, mat: s > 0 ? GREY : CRATE }));
        // Outriggers, drawn in
        for (const x of [-14.8, 3.6]) moving(m, `leg${s > 0 ? 'R' : 'L'}${x > 0 ? 0 : 1}`, [x, 10, 9], () => { m.box(x - 1.2, 9.6, 3.2, x + 1.2, 12.6, 10.6, S.yellow, { bevel: 0.3 }); m.detail(() => { m.rod([x, 11.1, 3.2], [x, 11.1, 1.8], 0.9, S.chrome, { n: 6, ...RING }); m.box(x - 1.7, 9.4, 1.1, x + 1.7, 12.8, 1.9, DARK, { bevel: 0.3 }); m.box(x - 1.4, 9.4, 8.8, x + 1.4, 12.8, 9.6, S.hazard); }); });
    });

    // Yard folded into a box: walls on hinges, hazard edges, side doors that swing down
    m.box(-26.4, -11.4, 10.4, 9.4, 11.4, 12, DARK);
    m.box(-25.8, -10.8, 12, 8.8, 10.8, 22.4, panel, { bevel: 0.8 });
    m.both((s) => {
        moving(m, s > 0 ? 'wallR' : 'wallL', [-8, 11, 12.4], () => {
            m.box(-24.6, 10.8, 12.4, -9, 11.8, 21.4, TEAM, { bevel: 0.3 });
            m.box(-8.2, 10.8, 12.4, 7.6, 11.8, 21.4, HULL, { bevel: 0.3 });
            for (const [x, w] of [[-24.6, 15.6], [-8.2, 15.8]]) m.detail(() => { for (const u of [0.18, 0.5, 0.82]) m.box(x + w * u - 0.5, 11.7, 13, x + w * u + 0.5, 12.4, 20.8, GREY); for (const u of [0.1, 0.9]) m.push().move(x + w * u, 11.6, 12.3).rotY(RIGHT).cyl(0, 0, -1.1, 1.1, 0.8, 0.8, S.steelDark, { n: 7 }).pop(); });
        });
        m.box(-26, 10.9, 21.6, 9, 11.7, 22.8, S.hazard);
        m.detail(() => { for (const x of [-25.6, 8.4]) m.box(x - 0.6, 10.6, 12, x + 0.6, 12, 22.6, S.steelDark); });
    });
    // Rear: gate with a folded ladder, lamps, hook
    m.box(-26.8, -8.6, 12.4, -25.8, 8.6, 21.4, GREY, { bevel: 0.3 });
    m.box(-27.2, -6, 13.4, -26.6, 6, 20.4, S.louvre);
    K.ladder(m, '-x', -26.8, 7.4, 6, 22.4, { w: 3, off: 0.5, cage: false, mat: S.yellow });
    m.box(-27.4, -10.6, 8, -25.8, 10.6, 9.6, S.hazard);
    m.both(() => { G.tailLamp(m, -27, 9.4, 11.2, { w: 2.2, h: 1.3 }); G.towHook(m, -27.4, 4, 7); });
    G.numberPlate(m, '-x', -27.4, 0, 11.4, 'MC-1', { h: 1.8 });

    // Cab
    m.box(11, -10, 9, 26.4, 10, 13.6, TEAM, { bevel: 0.5 });
    m.extrude('y', [[11, 13.6], [26.2, 13.6], [23.4, 21.2], [11, 21.2]], -9.4, 9.4, HULL, { bevel: 0.6 });
    pane(m, [[26, -8, 14.4], [26, 8, 14.4], [23.8, 8, 20.2], [23.8, -8, 20.2]], M.glass('glass:3.4', { px: 5.4, py: 9, frame: 'ink:4' }), 0.16);
    m.both(() => {
        for (const [a, b, c] of [[18.8, 24.8, 22.8], [12.4, 17.6, 17.6]]) pane(m, [[a, 9.4, 14.6], [b, 9.4, 14.6], [c, 9.4, 20.2], [a, 9.4, 20.2]], PANE, 0.12);
        m.detail(() => {
            m.box(18, 9.3, 9.4, 18.3, 10.1, 21, S.steelDark); m.box(18.9, 10, 12.4, 20.6, 10.4, 12.9, S.pipe);
            for (const [z, d] of [[5.6, 0], [7.6, 0.4]]) m.box(12.6 + d, 9.2, z, 15.4 - d, 11.4, z + 0.5, S.grate);
            m.beam([25.8, 2, 14.6], [24.6, 5, 18.4], 0.26, 0.26, BLACK);
            G.handle(m, [11.6, 9.5, 14.6], [11.6, 9.5, 18.6], [0, 0.9, 0]);
        });
        mirror(m, 24.4, 9.4, 15, 4);
        G.headlamp(m, 26.6, 7.4, 11, 1.3);
        G.towHook(m, 27.4, 5.4, 6.8);
        G.exhaust(m, [[9.8, 8, 12.4], [9.8, 8, 26], [8.4, 8, 27.8]], 1.05);
    });
    m.box(10.4, -10, 21, 25, 10, 22.4, TEAM, { bevel: 0.5 });
    m.box(26, -5, 9.4, 26.8, 5, 13, S.louvreDark, { edge: S.chrome });
    m.box(25.6, -10.4, 5.6, 27.8, 10.4, 8.4, S.hazard, { bevel: 0.4 });
    m.detail(() => { m.box(24.8, -9, 21.6, 26.6, 9, 22.2, TEAM); m.box(12, -5.4, 22.3, 16.4, -0.6, 23.8, GREY, { bevel: 0.4, side: S.louvreDark }); });
    m.detail(() => { for (const y of [-7.6, -2.8, 2.8, 7.6]) m.box(23.4, y - 1.1, 22.3, 24.8, y + 1.1, 24, GREY, { bevel: 0.3, side: S.head }); });
    G.beacon(m, 21, -7.4, 22.4, 1.2);
    G.beacon(m, 21, 7.4, 22.4, 1.2, { name: 'beacon2' });
    m.point('hatch', 14.6, 4.6, 23.4);
    m.detail(() => hatch(m, 14.6, 4.6, 22.4, 2));
    aerial(m, 12, -8.6, 22.4, 9);

    // Roof: vents, folded mast of the radar, crane on its turntable
    G.engineGrille(m, -24.4, -9.4, -18, -3.4, 22.4, { across: 'y', pitch: 1.6 });
    G.engineGrille(m, -24.4, 3.4, -18, 9.4, 22.4, { across: 'y', pitch: 1.6 });
    m.detail(() => {
        m.both(() => G.stowage(m, -15.6, 7, 22.4, -8, 10, 24.6, { lids: 2, mat: GREY }));
        K.dish(m, 5.4, -7.4, 24.6, 3, 0.4, 0.9, GREY, S.white);
        m.cyl(5.4, -7.4, 22.3, 24.4, 1, 0.7, S.steelDark, { n: 7 });
    });
    moving(m, 'crane', [-12, 0, 22.4], () => {
        m.cyl(-12, 0, 22.3, 24, 4.2, 4, DARK, { n: 12 });
        m.box(-17, -2.8, 24, -9, 2.8, 27.6, S.yellow, { bevel: 0.5 });
        m.box(-19, -2.6, 24.4, -16.8, 2.6, 27.4, S.hazard, { bevel: 0.4 });
        m.detail(() => { m.box(-11.6, 2.8, 24, -8.6, 5.2, 27.8, S.yellow, { bevel: 0.3 }); pane(m, [[-8.6, 3.1, 25.4], [-8.6, 4.9, 25.4], [-8.6, 4.9, 27.4], [-8.6, 3.1, 27.4]]); m.push().move(-15, 0, 27.6).rotX(RIGHT).cyl(0, 0, -2, 2, 1.5, 1.5, S.steelDark, { n: 8 }).pop(); });
        moving(m, 'jib', [-10.4, 0, 27], () => {
            // Lattice boom over the cab, rope and hook
            for (const y of [-1.4, 1.4]) { m.beam([-10.4, y, 26.2], [22, y * 0.7, 27.2], 0.8, 0.8, S.yellow); m.beam([-10.4, y, 29], [20.4, y * 0.7, 28.8], 0.8, 0.8, S.yellow); }
            m.detail(() => {
                const at = (t, y, top) => [-10.4 + (top ? 30.8 : 32.4) * t, y * (1 - 0.3 * t), top ? 29 - 0.2 * t : 26.2 + t];
                for (let i = 0; i < 8; i++) for (const y of [-1.4, 1.4]) m.beam(at(i / 8, y, i & 1), at((i + 1) / 8, y, !(i & 1)), 0.5, 0.5, S.yellow);
                for (let i = 0; i <= 8; i += 2) m.beam(at(i / 8, -1.4, true), at(i / 8, 1.4, true), 0.5, 0.5, S.yellow);
                m.push().move(21.6, 0, 28).rotX(RIGHT).cyl(0, 0, -0.7, 0.7, 1.5, 1.5, S.steelDark, { n: 9 }).pop();
                m.rod([22.9, 0, 27.6], [22.9, 0, 25.6], 0.28, S.pipeDark, { n: 4 });
                m.box(22.2, -0.7, 24.4, 23.6, 0.7, 25.7, S.hazard);
                m.torus(22.9, 0, 23.9, 0.6, 0.25, S.steel, { n: 7, k: 4 });
                m.rod([-15, 0, 29], [21.4, 0, 29.6], 0.26, S.pipeDark, { n: 4 });
            });
            m.detail(() => G.piston(m, [-11.4, 0, 25.4], [-2, 0, 27.2], 1));
        });
    });
    m.point('smoke', -20, 6, 23).point('fire', -20, -6, 22.6).point('tow', -28, 0, 6.6);
    for (const h of [[-18, 11, 17, 4.4], [0, -11, 18, 4.4], [22, 8, 17, 3.6]]) m.hole(...h);
}

export const CARRIERS = {
    FV: vehicle(fightingVehicle),
    CMIN: vehicle(chronoMiner(false)),
    CMON: vehicle(chronoMiner(true)),
    MCV: vehicle(constructionVehicle),
};
