// Tanks of the Allies.
import {
    BELLY, BLACK, COPPER, DARK, G, GREY, HULL, K, M, PLAIN, RIGHT, RING, S, TAU, TEAM, aerial, apron, armour, barrel, belly, blower, circle, coils, hatch, isHit, label, lamps, lining, loose,
    moving, pane, periscopes, plates, row, sight, slab, slope, soft, tails, tracks, turned, turret, vehicle,
} from './shared.mjs';

const NET = M.camo(['leaf:3.2', 'olive:3.4', 'leaf:4.6'], { size: 1.6, edge: 0.2, kind: 'none' });
const CRATE = M.paint('olive:3.2');

// ---------------------------------------------------------------- prism tank: crystal in a ring of clamps between two arms
const FACETS = [[2.6, 3.4, 4.6, 3], [3.6, 4.6, 5.6, 4], [4.8, 5.6, 6.6, 5.2]].map((list) => list.map((t) => M.paint(`glass:${t}`, { gloss: 1, grain: 0.3, edge: 0.6, kind: 'none' })));
const CHARGED = [M.light('tesla'), M.paint('glass:7', { gloss: 1, kind: 'none', edge: 0 })];
function crystal(m, stage) {
    const profile = [[2, 6.7], [3.6, 7.3], [6.6, 5.2], [8, 2.6]], n = 8;
    const facet = (r, c) => (stage > 2 ? CHARGED[(r + c) & 1] : FACETS[stage][(r * 3 + c * 5) % 4]);
    m.loft(profile.map(([x, r]) => circle(0, 0, r, n).map(([a, b]) => [x, a, b])), S.glass, { crease: 1, mats: facet, end: facet(1, 2) });
}
function prismTank(m) {
    m.part('body');
    tracks(m, { x0: -18.6, x1: 18.4, y: 9.6, w: 5.6, h: 8.4, wheels: 7 });
    slab(m, [[-16.6, 3], [11.6, 2.8], [18.6, 6.4], [9.6, 9.8], [-17, 9.8], [-18.2, 7]], 6.5, HULL, [BELLY, DARK, HULL, HULL, DARK, DARK]);
    belly(m, [-16.6, 3], [11.6, 2.8], 6.5);
    m.both((s) => {
        G.fender(m, { x0: -17, x1: 13.6, y0: 6.4, y1: 12.7, z: 9.4, front: 5, rear: 2, drop: 3, mat: HULL });
        G.skirt(m, { x0: -16.8, x1: 13.8, y: 12.7, z0: 5, z1: 9.1, plates: 4, mats: [HULL, TEAM, TEAM, HULL] });
        G.towHook(m, 16.8, 4.2, 5);
        G.towHook(m, -17.6, 4.4, 5, { side: '-x' });
        slope(m, [9.6, 9.8], [18.6, 6.4], (l) => { G.headlamp(m, 4.4, 5, 1.8, 1.05); m.detail(() => G.plate(m, l * 0.66, 0.4, 0, l * 0.74, 5.8, 1.2, GREY)); });
        // Bank of three condensers with a glowing window each, cable to the turntable
        for (const x of [-14.6, -10.2, -5.8]) {
            m.lathe(x, 9.7, [[2.1, 9.4], [2.1, 13], [1.6, 13.9]], PLAIN, { n: 6, bands: [PLAIN, COPPER], bottom: null, top: GREY });
            m.detail(() => { m.lathe(x, 9.7, [[2.1, 12], [2.5, 12.2], [2.5, 12.9], [2.1, 13]], S.steelDark, { n: 8, ...RING }); m.box(x - 0.8, 11.3, 9.8, x + 0.8, 12, 11.6, M.light('tesla')); m.cyl(x, 9.7, 13.9, 14.8, 0.8, 0.5, S.brass, { n: 5 }); });
        }
        G.hose(m, [[-14.6, 9.7, 14.7], [-10.2, 9.3, 15.6], [-5.8, 9.7, 14.7], [-3.6, 7.4, 13], [-2.4, 5.6, 11.4]], 0.5, S.hose);
        m.detail(() => G.stowage(m, 1.6, 7.6, 9.4, 8.6, 11.8, 11.8, { lids: 2, mat: s > 0 ? GREY : CRATE }));
    });
    tails(m, -18, 5.2, 8.4, 1.8);
    G.numberPlate(m, '-x', -18.2, 0, 8.4, 'A36');
    // Generator across the rear deck
    m.extrude('y', [[-16.8, 9.8], [-7, 9.8], [-7.8, 12.6], [-15.6, 12.6]], -6, 6, GREY, { sides: [GREY, S.louvreDark, GREY, S.louvreDark] });
    G.engineGrille(m, -14.8, -5, -8.8, 5, 12.6, { across: 'x', pitch: 1.4 });
    G.exhaust(m, [[-16.4, 3.6, 10.6], [-18.8, 3.6, 10.6], [-20, 3.6, 11.8]], 0.9, { shield: false });
    G.exhaust(m, [[-16.4, -3.6, 10.6], [-18.8, -3.6, 10.6], [-20, -3.6, 11.8]], 0.9, { shield: false });
    m.point('smoke', -12, 0, 13).point('fire', -11, 0, 12.6).point('tow', -18.8, 0, 5);
    hatch(m, 7.4, 3.2, 9.8, 1.7, { crew: true });
    periscopes(m, 7.4, 3.2, 9.7, 3, 2.6);
    m.detail(() => hatch(m, 7.4, -3.2, 9.8, 1.7));
    loose(m, () => G.towCable(m, [[10.6, -11.4, 9.7], [4, -12, 9.7], [-2, -11.6, 9.7]]));

    turret(m, [-0.6, 0, 9.8], () => {
        m.lathe(0, 0, [[7, -0.2], [7, 1.2], [6.2, 2]], S.gun, { n: 10, bottom: null, bands: [S.gun, GREY], top: GREY });
        G.studs(m, [-4.6, -3, 2], [-4.6, 3, 2], 4);
        m.lathe(0, 0, [[4, 2], [3.4, 4.6], [3.8, 7.4]], DARK, { n: 9 });
        m.detail(() => { for (const z of [3, 4.4, 5.8]) m.torus(0, 0, z, 3.9, 0.6, COPPER, { n: 10, k: 4 }); });
        m.both(() => {
            // Arm with its cover, bearing and the piston that tilts the crystal
            m.extrude('y', [[-4.6, 1.4], [3.6, 1.4], [1.6, 14.4], [0.2, 17], [-2.6, 17], [-4, 14.4]], 8, 10, HULL, { bevel: 0.4 });
            m.extrude('y', [[-3.4, 3], [2.2, 3], [0.8, 12.4], [-2.8, 12.4]], 10, 10.7, TEAM);
            m.box(-4.4, 5.6, 0.6, 3.4, 9.8, 2.6, GREY);
            m.detail(() => m.push().move(-1.2, 10, 14.6).rotX(-RIGHT).cyl(0, 0, -2.4, 0.9, 2.1, 1.7, S.steelDark, { n: 10 }).cyl(0, 0, 0.9, 1.4, 0.9, 0.7, S.brass, { n: 6 }).pop());
            m.detail(() => G.piston(m, [-5.4, 8.6, 2.2], [-5.8, 6.4, 11.6], 0.7));
            G.studs(m, [-2.8, 10.7, 4], [-2.4, 10.7, 11.4], 4, [0, 1, 0]);
        });
        G.hose(m, [[-5.8, 2.4, 1.4], [-8.4, 2.6, 5], [-9.2, 2.2, 10], [-8, 1.6, 13.6]], 0.55);
        G.hose(m, [[-5.8, -2.4, 1.4], [-8.4, -2.6, 5], [-9.2, -2.2, 10], [-8, -1.6, 13.6]], 0.55);
        barrel(m, [-1.2, 0, 14.6], () => {
            m.push().move(0, 0, 14.6);
            turned(m, 0, 0, [[-8.6, 1.6], [-8.2, 2.8], [-4.6, 3], [-3.6, 4.4], [0.4, 6.4], [1.4, 7.6]], HULL, { n: 10, bands: [DARK, GREY, HULL, HULL, TEAM], bottom: S.dark });
            turned(m, 0, 0, [[1, 7.4], [1.2, 8.8], [3.6, 8.8], [3.9, 7.2]], GREY, { n: 12, ...RING, bands: [DARK, GREY, DARK] });
            coils(m, 0, 0, [[-7.4, 2.9], [-5.8, 2.9]], { wide: 1.1, thick: 0.6 });
            m.detail(() => {
                for (let i = 0; i < 8; i++) m.push().rotX((i * TAU) / 8 + 0.39).box(1.6, -0.9, 8.4, 4.8, 0.9, 9.5, S.brass).box(4, -0.6, 6.4, 4.8, 0.6, 8.6, S.brass).pop();
                m.box(-3.4, -1.2, 5, 0.2, 1.2, 7.6, GREY, { bevel: 0.4 });
            });
            m.pop();
            const home = m.now;
            for (const [k, name] of ['lens', 'lens1', 'lens2', 'lens3'].entries()) { m.now = home; m.part(name, { parent: 'barrel' }); m.push().move(0, 0, 14.6); crystal(m, k); m.pop(); }
            m.now = home;
            m.point('muzzle', 8.2, 0, 14.6);
        });
    });
    m.anim('turretNo', { kind: 'frames', parts: ['lens', 'lens1', 'lens2', 'lens3'], seconds: 2.4 });
    for (const h of [[8, -9, 9, 3.4], [-12, 6, 11.4, 3.4]]) m.hole(...h);
}

// ---------------------------------------------------------------- mirage tank: folded plates, green dome, projectors at every corner
const LENS = M.paint('leaf:5', { gloss: 1, kind: 'none', edge: 0.6 }), GLOW = M.light('acid');
const projector = (m, x, y, z, yaw, k = 1) => m.push().move(x, y, z).rotZ(yaw).scale(k).lathe(0, 0, [[1.5, 0], [1.5, 0.8], [0.9, 1.2], [0.9, 2.2]], GREY, { n: 6, bottom: null }).ball(0, 0, 3.2, 1.5, LENS, { n: 7, rows: 3 })
    .detail(() => { m.torus(0, 0, 3.1, 1.5, 0.3, S.steelDark, { n: 8, k: 4 }); m.push().move(1.1, 0, 3.4).rotY(RIGHT).cyl(0, 0, 0, 0.5, 0.6, 0.5, GLOW, { n: 6 }).pop(); }).pop();
function mirageTank(m) {
    m.part('body');
    tracks(m, { x0: -15.8, x1: 15.8, y: 8.8, w: 5.2, h: 7.8, wheels: 6, disc: 'gun:4.6' });
    slab(m, [[-14, 2.8], [10.6, 2.6], [15.4, 5.6], [11, 8.6], [-14.6, 8.6], [-15.4, 6]], 5.8, HULL, [BELLY, DARK, GREY, HULL, DARK, DARK]);
    belly(m, [-14, 2.8], [10.6, 2.6], 5.8);
    const eaves = [[17.4, 3.4], [13.2, 11.2], [-13.6, 12], [-17, 8.8]], ridge = [[8.4, 2.4], [5.4, 6], [-10.6, 7], [-13.8, 5.8]];
    plates(m, [[7, [[16.4, 3], [12.4, 10.4], [-13, 11.2], [-16.2, 8.2]]], [8.4, eaves], [12.4, ridge]], HULL, { mats: (r) => (r ? HULL : TEAM), start: S.dark, end: PLAIN });
    m.both(() => {
        const at = (list, i, z) => [...list[i], z];
        armour(m, [at(eaves, 0, 8.4), at(eaves, 1, 8.4), at(ridge, 1, 12.4), at(ridge, 0, 12.4)], HULL, { inset: 0.9, gap: 0.2, t: 0.8, bolts: 3 });
        for (const [a, b, mat] of [[0.02, 0.32, TEAM], [0.35, 0.64, HULL], [0.67, 0.98, TEAM]]) {
            const p = (t) => [eaves[1][0] + (eaves[2][0] - eaves[1][0]) * t, eaves[1][1] + (eaves[2][1] - eaves[1][1]) * t, 8.4], q = (t) => [ridge[1][0] + (ridge[2][0] - ridge[1][0]) * t, ridge[1][1] + (ridge[2][1] - ridge[1][1]) * t, 12.4];
            armour(m, [p(a), p(b), q(b), q(a)], mat, { inset: 0.35, gap: 0.2, t: 0.7, bolts: 2 });
        }
        // Skirt in short plates with rubber below
        G.skirt(m, { x0: -13, x1: 12.4, y: 11, z0: 4.6, z1: 7.2, plates: 6, mats: [HULL, GREY], hinges: false });
        projector(m, 12.6, 7.6, 9, 0.6);
        projector(m, -14.2, 8.4, 9.4, 2.5);
        G.headlamp(m, 15.6, 3.6, 7, 0.9, { guard: false });
        G.mudFlap(m, 16, 8.8, 7.6, 5, 2.6);
        G.towHook(m, 14.2, 3.4, 4.4);
        G.towHook(m, -14.9, 3.6, 4.4, { side: '-x' });
        G.handle(m, [-1.4, 6.2, 12.4], [1.4, 6.1, 12.4]);
    });
    tails(m, -16.8, 6.6, 7.8, 1.6);
    G.numberPlate(m, '-x', -16.6, 0, 7.7, 'A44', { h: 1.4 });
    G.engineGrille(m, -13, -4.6, -8.4, 4.6, 12.4, { across: 'y' });
    G.exhaust(m, [[-14.2, 2.6, 10], [-17, 2.6, 10], [-18, 2.6, 11]], 0.8, { shield: false });
    G.exhaust(m, [[-14.2, -2.6, 10], [-17, -2.6, 10], [-18, -2.6, 11]], 0.8, { shield: false });
    m.point('smoke', -10.6, 0, 12.8).point('fire', -9, 0, 12.4).point('tow', -16, 0, 4.4);
    hatch(m, 5.2, -3.4, 12.2, 1.5);
    periscopes(m, 5.2, -3.4, 12, 3, 2.2, 0.7);
    // Rolled camouflage net on the right side of the deck
    loose(m, () => G.tarpaulin(m, [-12, 8.8, 12.2], [-3.4, 8.5, 12.2], 1.5, { mat: NET }));

    turret(m, [-1.8, 0, 12.4], () => {
        const foot = [[7.6, 2.6], [3.6, 5.8], [-4.6, 5.8], [-7, 3.8]], top = [[3.6, 2], [1.6, 4], [-3.8, 4.2], [-5.4, 3]];
        m.cyl(0, 0, -0.2, 0.6, 5, 5, S.gun, { n: 12, bottom: null });
        plates(m, [[0.5, foot], [3.8, top]], TEAM, { end: GREY });
        // Dome of the picture machine in a cage of ribs
        m.dome(-0.8, 0, 3.8, 3.4, 3.2, LENS, { n: 10, rows: 3 });
        m.detail(() => {
            m.torus(-0.8, 0, 3.9, 3.5, 0.4, S.steelDark, { n: 12, k: 5 });
            for (let i = 0; i < 4; i++) m.push().move(-0.8, 0, 3.8).rotZ((i * TAU) / 8).rotX(RIGHT).torus(0, 0, 0, 3.55, 0.22, S.pipe, { n: 8, k: 3, from: 0, to: Math.PI }).pop();
            m.cyl(-0.8, 0, 7, 8.2, 0.9, 0.6, S.steelDark, { n: 6 });
            m.ball(-0.8, 0, 8.7, 0.8, GLOW, { n: 6, rows: 4 });
        });
        hatch(m, -5, 0, 2.6, 1.3, { crew: true, blocks: 0 });
        aerial(m, -5.4, -3, 3, 9);
        if (!isHit(m)) m.both(() => G.smokeLaunchers(m, -4.6, 5.6, 2.6, { n: 3, yaw: 1, r: 0.6 }));
        barrel(m, [5, 0, 2.2], () => {
            G.mantlet(m, 8, 0, 2.2, { w: 5.4, h: 3.8, d: 3.6, r: 1.2, mat: GREY, coax: false });
            turned(m, 0, 2.2, [[8, 1.9], [12, 1.9], [12.4, 1.3], [20, 1.2], [20.4, 1.9], [22.6, 2.1], [23, 1.6]], S.gun, { n: 10, top: S.dark });
            coils(m, 0, 2.2, [[13.6, 1.3], [15.4, 1.3], [17.2, 1.3], [19, 1.3]], { wide: 1.1, thick: 0.75, mat: S.brass });
            m.detail(() => { for (let i = 0; i < 4; i++) m.push().move(0, 0, 2.2).rotX((i * TAU) / 4 + 0.4).box(8.4, -0.35, 1.8, 12.2, 0.35, 2.5, S.steelDark).pop(); });
            turned(m, 0, 2.2, [[22.6, 1.3], [23.15, 0.2]], GLOW, { n: 8, ...RING });
            m.point('muzzle', 23.2, 0, 2.2);
        });
    });
    for (const h of [[4, 10, 9.4, 3], [-9, -6, 11.6, 3.2]]) m.hole(...h);
}

// ---------------------------------------------------------------- tank destroyer: no turret, long gun in a sloped casemate
function tankDestroyer(m) {
    m.part('body');
    tracks(m, { x0: -18.8, x1: 17.6, y: 9.6, w: 5.8, h: 8.8, wheels: 7, dish: 'holes' });
    slab(m, [[-16.4, 3], [11.6, 2.8], [17.4, 6.6], [13, 9.6], [-17, 9.6], [-18.2, 7]], 6.4, HULL, [BELLY, DARK, HULL, HULL, DARK, DARK]);
    belly(m, [-16.4, 3], [11.6, 2.8], 6.4);
    const foot = [[13.2, 6.2], [12.4, 8.8], [-10.8, 9.2], [-12.2, 8]], roof = [[4.2, 4.8], [3.4, 6], [-6.8, 6.4], [-7.8, 5.6]];
    plates(m, [[9.4, foot], [15.6, roof]], HULL, { end: PLAIN });
    m.both((s) => {
        G.fender(m, { x0: -17, x1: 12.6, y0: 6.3, y1: 12.7, z: 9.7, front: 4.8, rear: 2.4, drop: 3, mat: HULL });
        // Aprons on brackets, away from the belts; the second one is gone after a hit
        for (const [i, x] of [-17, -9.6, -2.2, 5.2].entries()) {
            if (isHit(m) && i === (s > 0 ? 1 : 2)) continue;
            apron(m, x + 0.15, x + 7, 13.1, 4.4 + (i & 1) * 0.4, 10.2, i & 1 ? TEAM : HULL);
        }
        const at = (list, i, z) => [...list[i], z], [a, b, c, d] = [at(foot, 1, 9.4), at(foot, 2, 9.4), at(roof, 2, 15.6), at(roof, 1, 15.6)], mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);
        armour(m, [mix(a, b, 0.04), mix(a, b, 0.46), mix(d, c, 0.46), mix(d, c, 0.04)], TEAM, { inset: 0.4, gap: 0.4, t: 0.9, bolts: 3 });
        armour(m, [mix(a, b, 0.5), mix(a, b, 0.96), mix(d, c, 0.96), mix(d, c, 0.5)], HULL, { inset: 0.4, gap: 0.4, t: 0.9, bolts: 3 });
        G.towHook(m, 15.6, 4.2, 5);
        G.towHook(m, -17.7, 4.2, 5, { side: '-x' });
        G.mudFlap(m, -19.6, 9.6, 7.4, 5, 3.6);
        G.weld(m, [13.2, 6.2, 9.5], [4.2, 4.8, 15.7]);
        G.exhaust(m, [[-12.6, 4.8, 10.6], [-14.4, 4.8, 11], [-14.4, 4.8, 15], [-15.4, 4.8, 16.2]], 0.95);
    });
    lamps(m, 13.6, 9.6, 11.2, 1.1);
    tails(m, -18.1, 5.2, 8.4, 1.8);
    G.numberPlate(m, '-x', -18.2, 0, 8.4, 'E45');
    slope(m, [4.2, 15.6], [13.2, 9.4], (l) => {
        loose(m, () => { for (const [x, y] of [[l * 0.12, -4.4], [l * 0.12, 2.6]]) G.spareLinks(m, 'top', x, y + 1.8, 0, 2, { w: 1.9, pitch: 2.2 }); });
        G.visionBlock(m, 'top', l * 0.72, -4.8, 0, 1.4, 2.2);
        // Ball mount of the machine gun
        m.push().move(l * 0.62, 4.6, 0.1).dome(0, 0, 0, 1.7, 1.3, GREY, { n: 8, rows: 2 }).pop();
        m.detail(() => m.rod([l * 0.62, 4.6, 0.8], [l * 0.62 + 3.4, 4.6, 2.6], 0.42, S.gun, { n: 5, top: S.dark }));
    });
    G.engineGrille(m, -16.6, -4.4, -12.8, 4.4, 9.6, { across: 'y' });
    m.point('smoke', -14.6, 0, 10).point('fire', -14, 0, 9.8).point('tow', -18.8, 0, 5);
    hatch(m, -3.6, 3.2, 15.6, 2.2, { blocks: 6, crew: true });
    hatch(m, -4.4, -3, 15.6, 1.9);
    soft(m, () => {
        G.machineGun(m, -1.6, -3, 15.6, { ring: 0, l: 7.4 });
        // Shield in front of the gunner
        m.push().move(0.2, -3, 15.8).box(-0.2, -2.6, 0.6, 0.2, -0.6, 4, GREY).box(-0.2, 0.6, 0.6, 0.2, 2.6, 4, GREY).box(-0.2, -0.6, 0.6, 0.2, 0.6, 1.8, GREY).pop();
        aerial(m, -6.6, 0.4, 15.6, 9.5);
        // Scissors telescope
        for (const y of [1.6, 2.8]) { m.rod([1.6, y, 15.4], [1.6, y, 18.6], 0.36, S.gun, { n: 5 }); m.box(1.2, y - 0.4, 18.2, 2.4, y + 0.4, 19, S.gun, { side: S.glassDark }); }
    });
    m.detail(() => m.cyl(0.6, -4.4, 15.5, 16.2, 1, 0.8, GREY, { n: 8 }));
    loose(m, () => {
        G.tarpaulin(m, [-9.8, -6.4, 14.4], [-9.8, 6.4, 14.4], 1.5);
        G.tools(m, 'top', -7, 11.2, 9.7, ['shovel', 'sledge']);
        for (const y of [10.4, 11.9]) m.rod([-16, -y, 10.3], [-1, -y, 10.3], 0.45, S.handle, { n: 5 });
        G.stowage(m, 1.4, -12.2, 9.7, 7.4, -9.4, 11.8, { side: '-y', mat: CRATE });
        G.jerrycan(m, -14.8, 10.6, 9.7, 0); G.jerrycan(m, -14.8, 9, 9.7, 0);
        G.towCable(m, [[-10, 11.9, 10], [-2, 12.2, 10], [6, 11.8, 10], [11.4, 10.6, 10]]);
    });
    barrel(m, [6, 0, 12], () => {
        m.box(5.6, -4, 9.4, 9.4, 4, 14.6, GREY, { bevel: 0.8 });
        G.studs(m, [9.4, -3.3, 10.2], [9.4, 3.3, 10.2], 5, [1, 0, 0]);
        // Shield shaped like the snout of a pig
        turned(m, 0, 12, [[8.6, 3.3], [10, 3.5], [12.4, 3], [14, 2.1]], HULL, { n: 12, bottom: null });
        G.gunBarrel(m, 13.6, 34, 0, 12, 1.35, { sleeve: 0.24, evacuator: 0 });
    });
    for (const h of [[2, 9, 12, 3.4], [-10, -8.6, 11, 3.2]]) m.hole(...h);
}

// ---------------------------------------------------------------- howitzer: high box of a turret, raised gun, spade behind
function howitzer(m) {
    m.part('body');
    tracks(m, { x0: -18.6, x1: 17.6, y: 9.4, w: 5.4, h: 8.4, wheels: 7, covered: false });
    slab(m, [[-16.4, 3], [11.4, 2.8], [17.4, 6], [10.6, 10], [-16.8, 10], [-18, 7.2]], 6.4, HULL, [BELLY, DARK, HULL, HULL, DARK, DARK]);
    belly(m, [-16.4, 3], [11.4, 2.8], 6.4);
    m.both(() => {
        G.fender(m, { x0: -17, x1: 13, y0: 6.3, y1: 12.3, z: 9.3, front: 4.6, rear: 2, drop: 2.8, mat: HULL });
        G.towHook(m, 15.6, 4, 4.8);
        slope(m, [10.6, 10], [17.4, 6], () => G.headlamp(m, 4.6, 4.8, 1.8, 1.05));
        G.mudFlap(m, 17.6, 9.4, 6.6, 5, 3);
    });
    tails(m, -17.8, 5.4, 8.6, 1.8);
    G.engineGrille(m, 3.4, 0.6, 10, 5.8, 10);
    hatch(m, 7, -3.4, 10, 1.7);
    periscopes(m, 7, -3.4, 9.9, 3, 2.6);
    G.exhaust(m, [[4.4, 8.2, 9.6], [4.4, 8.2, 11], [11.6, 8.2, 11], [13, 8.2, 12]], 0.95);
    m.point('smoke', 6.6, 3, 10.6).point('fire', 7, 2, 10.2).point('tow', -18.4, 0, 5);
    // Rest of the barrel on the march, folded onto the nose
    m.detail(() => { for (const s of [-1, 1]) m.beam([15.4, s * 2.6, 7.4], [12.2, s * 0.9, 12.4], 0.6, 0.8, S.steel); m.torus(12.2, 0, 12.6, 1.4, 0.4, S.steel, { n: 8, k: 4 }); });
    moving(m, 'spade', [-17.4, 0, 5.4], () => {
        m.both(() => m.beam([-17.4, 4.6, 5.4], [-22.6, 4.6, 3.4], 1.4, 1.6, DARK));
        m.extrude('y', [[-21.8, 6], [-23, 5.8], [-24.8, 0.9], [-23.8, 0.6]], -7.6, 7.6, DARK, { sides: [S.hazard, DARK, S.steel, DARK] });
        m.box(-23.4, -7.8, 5.4, -21.8, 7.8, 6.4, S.hazard);
        m.detail(() => { for (const y of row(5, -6.4, 6.4)) { m.extrude('y', [[-24.6, 1], [-23.7, 0.8], [-24.8, 0]], y - 0.9, y + 0.9, S.steel); m.beam([-23.3, y, 5.4], [-24.7, y, 1.4], 0.8, 0.9, GREY); } });
        G.piston(m, [-18, 2.6, 8], [-22.4, 2.6, 4.8], 0.7);
        G.piston(m, [-18, -2.6, 8], [-22.4, -2.6, 4.8], 0.7);
    });
    turret(m, [-6, 0, 10], () => {
        m.cyl(0, 0, -0.6, 0.8, 7.6, 7.6, S.gun, { n: 14, bottom: null });
        const low = [[9.6, 5], [7, 9.8], [-11, 10.4], [-12.4, 8.6]], high = [[5.8, 4.2], [4.4, 7.4], [-10.6, 8], [-11.8, 6.8]];
        plates(m, [[0.6, low], [9.4, high]], HULL, { mats: (_, side) => (side % 6 ? HULL : TEAM), end: PLAIN });
        m.both((s) => {
            const at = (list, i, z) => [...list[i], z], [a, b, c, d] = [at(low, 1, 0.6), at(low, 2, 0.6), at(high, 2, 9.4), at(high, 1, 9.4)], mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);
            armour(m, [mix(a, b, 0.03), mix(a, b, 0.36), mix(d, c, 0.36), mix(d, c, 0.03)], TEAM, { inset: 0.4, gap: 0.3, t: 0.7, bolts: 3 });
            // Door with hinges and a handle, bin behind it
            armour(m, [mix(a, b, 0.4), mix(a, b, 0.66), mix(d, c, 0.62), mix(d, c, 0.4)], GREY, { inset: 0.5, gap: 0.2, t: 0.6 });
            G.handle(m, [-0.6, 9.8, 5], [-0.6, 9.4, 7], [0, 0.8, 0]);
            m.push().move(-8.4, 9.6, 2).rotX(0.26).box(-3, 0, 0, 2.6, 1.8, 5, s > 0 ? HULL : CRATE, { bevel: 0.5 });
            if (s > 0) label(m, '+y', -0.2, 1.8, 2.6, '14', 2.6);
            m.pop();
            G.weld(m, [4.4, 7.4, 9.5], [-10.6, 8, 9.5]);
        });
        hatch(m, -2, 4, 9.4, 2.2, { blocks: 6, crew: true });
        hatch(m, -2.4, -4, 9.4, 1.9);
        soft(m, () => G.machineGun(m, -2.4, -4, 9.4, { ring: 2.8, yaw: -0.1 }));
        aerial(m, -9.6, 5.6, 9.4, 10); aerial(m, -9.6, -5.6, 9.4, 7.5);
        sight(m, 4.6, 4.6, 9.2, 2.6, 2.4, 3);
        m.box(1.6, -2.6, 9.3, 4, 3, 10, TEAM, { bevel: 0.3 });
        loose(m, () => { G.tarpaulin(m, [-9.6, -4.6, 10.8], [-9.6, 4.6, 10.8], 1.5, { mat: NET }); });
        // Doors of the rear wall with a tray of shells between them
        m.detail(() => {
            for (const s of [-1, 1]) m.box(-13.2, s * 4.6 - 2, 1.4, -12, s * 4.6 + 2, 7.4, GREY, { bevel: 0.3 });
            m.box(-14.6, -2.2, 1.2, -12, 2.2, 1.8, S.grate);
            for (const y of [-1.5, 0, 1.5]) m.lathe(-13.3, y, [[0.6, 1.8], [0.6, 4.4], [0.35, 5.6], [0, 6]], M.paint('olive:4'), { n: 7, bands: [S.brass, M.paint('olive:4'), M.paint('red:4')] });
        });
        barrel(m, [6, 0, 5], () => {
            m.push().move(6, 0, 5).rotY(-0.2).move(-6, 0, -5);
            G.mantlet(m, 9.6, 0, 5, { w: 7.6, h: 6, d: 5, r: 1.8, mat: GREY, coax: false });
            for (const y of [-2.2, 2.2]) turned(m, y, 6.8, [[9, 0.8], [16, 0.8]], S.steelDark, { n: 7, top: S.chrome });
            G.gunBarrel(m, 9.6, 38, 0, 5, 1.6, { sleeve: 0.4, evacuator: 0.56 });
            m.pop();
        });
    });
    for (const h of [[-8, 10, 14, 3.6], [9, -6, 9.6, 3]]) m.hole(...h);
}

// ---------------------------------------------------------------- robot tank: two air cushions, a hull without a door, one red eye
const EYE = M.light('red'), EYE_GLASS = M.paint('red:3', { gloss: 1, kind: 'none' });
function robotTank(m) {
    m.part('body');
    const float = [[16.6, 7.6], [16.6, 11], [13.8, 13.4], [-13.8, 13.4], [-16.6, 11], [-16.6, 7], [-15, 5.6], [15, 5.6]];
    m.both((s) => {
        const side = s > 0 ? 'R' : 'L';
        // Cushion of rubber under a pontoon with two intakes on top
        G.hoverSkirt(m, float, 0.4, 4.6, { segment: 4.4, bulge: 1 });
        lining(m, float, 0.6, 4.6);
        m.prism(float, 4.4, 7.4, HULL, { bevel: 0.7, bottom: S.dark });
        for (const [i, x] of [8, -8].entries()) {
            blower(m, x, 9.5, 4.4, 2.3);
            m.cyl(x, 9.5, 7.3, 8, 3.7, 3.7, DARK, { n: 12, bottom: null });
            m.detail(() => G.fan(m, 'top', x, 9.5, 8.4, 3.6, { name: `fan${side}${i}`, blades: 5, deep: 1.4, mat: GREY, struts: 3 }));
            G.studs(m, [x - 4, 14.1, 6], [x + 4, 14.1, 6], 4, [0, 1, 0]);
            m.box(x - 1.6, 3.4, 4.6, x + 1.6, 6, 6.6, DARK);
            G.hose(m, [[x - 2.6, 4.4, 7.6], [x - 3, 6, 8.6], [x - 2.6, 7.4, 7.6]], 0.42);
        }
        m.box(-13, 13.3, 4.8, 13, 14.1, 7.1, TEAM, { bevel: 0.3 });
        m.extrude('y', [[13.2, 7.2], [17, 7.2], [17, 7.6], [13.2, 8.1]], 6.8, 11.8, TEAM);
        m.box(-2.6, 7.2, 7.3, 2.6, 11.8, 8.7, s > 0 ? GREY : CRATE, { bevel: 0.5 });
        m.detail(() => { for (const x of [-13.4, 13]) m.box(x - 0.8, 13.6, 7.2, x + 0.8, 14, 7.8, M.light('tesla')); });
        G.handle(m, [-1.4, 9.5, 8.7], [1.4, 9.5, 8.7]);
        G.headlamp(m, 16.8, 9.4, 6.2, 1);
        G.tailLamp(m, -16.7, 9, 6.2, { w: 2.2, h: 1.1 });
        G.towHook(m, 16.6, 8.4, 4);
    });
    // Hull between the pods: keel, wedge with the eye, back with the batteries
    m.box(-13, -3.6, 2.6, 11, 3.6, 5, DARK);
    plates(m, [[4.4, [[13.6, 2.6], [11, 4.2], [-14, 4.4], [-15.4, 3.4]]], [6.4, [[16.4, 2.8], [12, 5], [-15, 5.2], [-16.8, 3.8]]], [10, [[7.6, 2.4], [5.8, 4.2], [-13, 4.4], [-14.4, 3.2]]]], HULL, { mats: (r) => (r ? HULL : DARK), end: PLAIN });
    pane(m, [[15.6, -2, 6.9], [15.6, 2, 6.9], [11, 1.8, 8.7], [11, -1.8, 8.7]], S.dark);
    slope(m, [7.6, 10], [16.4, 6.4], (l) => {
        m.cyl(l * 0.7, 0, 0, 0.8, 1.7, 1.5, S.steelDark, { n: 12 });
        m.dome(l * 0.7, 0, 0.7, 1.3, 0.9, EYE_GLASS, { n: 10, rows: 2 });
        m.detail(() => { m.cyl(l * 0.7, 0, 1.3, 1.75, 0.55, 0.4, EYE, { n: 6 }); for (const s of [-1, 1]) m.box(l * 0.3, s * 2.1 - 0.7, 0, l * 0.56, s * 2.1 + 0.7, 0.9, GREY, { bevel: 0.25 }); });
    });
    m.both(() => {
        armour(m, [[4.6, 5.02, 6.5], [-5.4, 5.1, 6.5], [-5, 4.32, 9.9], [4.4, 4.24, 9.9]], TEAM, { inset: 0.3, gap: 0.3, t: 0.8, bolts: 3 });
        m.detail(() => { for (const x of [-13.6, -11]) m.box(x, 3.2, 9.8, x + 2, 4.6, 12, CRATE, { bevel: 0.3 }); });
    });
    // Receiver of the control centre: dish and masts on the rear deck
    G.engineGrille(m, -13.6, -2.4, -9.6, 2.4, 10);
    m.detail(() => { K.dish(m, -13.4, 0, 12.6, 2.8, 2.6, 0.6, GREY, S.white); m.rod([-13.4, 0, 10], [-13.4, 0, 12.6], 0.6, S.steelDark, { n: 6 }); });
    aerial(m, -10, 3.4, 10, 9); aerial(m, -10, -3.4, 10, 7);
    m.point('smoke', -11, 0, 10.6).point('fire', -10, 0, 10.2).point('tow', -16.6, 0, 5);
    m.both(() => m.point('wake', -16, 9.5, 0.4));

    turret(m, [-1, 0, 10], () => {
        m.cyl(0, 0, -0.3, 0.7, 4.6, 4.6, S.gun, { n: 12, bottom: null });
        const low = [[6.6, 2.4], [3, 5.8], [-5, 5.8], [-7, 3.8]], high = [[3, 1.8], [1, 3.8], [-4.4, 4], [-5.8, 2.8]];
        plates(m, [[0.6, [[5.4, 2.2], [2.6, 4.6], [-4.4, 4.6], [-6, 3.2]]], [2, low], [5.2, high]], HULL, { mats: (r) => (r ? HULL : DARK), end: GREY });
        m.both(() => { armour(m, [[...low[0], 2], [...low[1], 2], [...high[1], 5.2], [...high[0], 5.2]], TEAM, { gap: 0.3, t: 0.8, bolts: 2 }); if (!isHit(m)) G.smokeLaunchers(m, -3, 5.4, 3.6, { n: 3, yaw: 1, r: 0.6 }); });
        // Second eye on a stalk above the gun
        m.cyl(-1.6, 0, 5.1, 6, 1.8, 1.6, S.steelDark, { n: 10 });
        m.box(-2.8, -1.7, 6, 0.6, 1.7, 8.2, HULL, { bevel: 0.5 });
        m.detail(() => { m.push().move(0.6, 0, 7.1).rotY(RIGHT).cyl(0, 0, 0, 0.6, 0.9, 0.8, S.steelDark, { n: 8, top: EYE }).pop(); m.box(-2.2, -0.35, 8.1, -0.6, 0.35, 9.2, BLACK); });
        G.hose(m, [[-5.4, 1.6, 2.4], [-6.8, 1.4, 5], [-4.4, 1, 6.2], [-2.8, 0.8, 6.8]], 0.4);
        barrel(m, [5, 0, 3.2], () => {
            G.mantlet(m, 7.4, 0, 3.2, { w: 4.8, h: 3.8, d: 3.4, r: 1.2, mat: GREY });
            G.gunBarrel(m, 7.4, 21, 0, 3.2, 1.15, { evacuator: 0.46 });
        });
    });
    for (const h of [[6, 6, 6.4, 3], [-12, -4, 9, 2.8]]) m.hole(...h);
}

// ---------------------------------------------------------------- battle fortress: rolling wall with loopholes, ram in front, two gatlings
function gatling(m, x, y, z, l) {
    turned(m, y, z, [[x, 1.7], [x + 2.6, 1.7], [x + 3, 1.2]], GREY, { n: 10 });
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.detail(() => m.rod([x + 2.6, y + Math.cos(a) * 0.78, z + Math.sin(a) * 0.78], [x + l, y + Math.cos(a) * 0.78, z + Math.sin(a) * 0.78], 0.34, S.gun, { n: 5, top: S.dark })); }
    turned(m, y, z, [[x + 3, 0.75], [x + l - 0.6, 0.75]], S.gun, { n: 6 });
    m.detail(() => { for (const q of [0.5, 0.9]) turned(m, y, z, [[x + l * q - 0.4, 1.3], [x + l * q + 0.3, 1.3]], S.steelDark, { n: 10 }); });
    return m.point('muzzle', x + l, y, z);
}
function battleFortress(m) {
    m.part('body');
    tracks(m, { x0: -27, x1: 26, y: 15, w: 8, h: 12, wheels: 7, returns: 4, pitch: 3.4 });
    slab(m, [[-23.4, 4], [17, 3.8], [25, 8.6], [25, 13], [-24.4, 13], [-25.4, 9]], 10.6, HULL, [BELLY, DARK, DARK, HULL, DARK, DARK]);
    belly(m, [-23.4, 4], [17, 3.8], 10.6);
    const eaves = [[25.4, 9.6], [19.6, 19.6], [-23, 20], [-26.4, 17.4]], deck = [[14.4, 7.6], [11, 14.2], [-20.4, 14.8], [-23, 12.8]];
    plates(m, [[11.8, [[24.8, 9.2], [19.2, 19], [-22.6, 19.4], [-25.8, 16.8]]], [14, eaves], [23, deck]], HULL, { mats: (r) => (r ? HULL : TEAM), start: S.dark, end: PLAIN });
    const mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);
    m.both((s) => {
        const [a, b, c, d] = [[...eaves[1], 14], [...eaves[2], 14], [...deck[2], 23], [...deck[1], 23]];
        for (const [i, [u, v]] of [[0.02, 0.32], [0.35, 0.65], [0.68, 0.98]].entries()) {
            armour(m, [mix(a, b, u), mix(a, b, v), mix(d, c, v), mix(d, c, u)], i === 1 ? TEAM : HULL, { inset: 0.3, gap: 0.4, t: 1.2, bolts: 4 });
            // Loophole with a hood, a muzzle looks out of it
            const p = mix(mix(a, b, (u + v) / 2), mix(d, c, (u + v) / 2), 0.5);
            m.push().move(p[0], p[1] + 1.4, p[2] + 0.5).rotX(0.54).box(-2.4, -1, -1.3, 2.4, 0.9, 1.3, S.steelDark, { bevel: 0.3 });
            m.detail(() => { m.box(-1.5, 0.9, -0.6, 1.5, 1, 0.5, S.dark); m.box(-2.7, 0.2, 1.2, 2.7, 2, 1.7, GREY); m.rod([0, 0.6, -0.1], [0, 3.6, -0.7], 0.38, S.gun, { n: 5, top: S.dark }); });
            m.pop();
        }
        armour(m, [[...eaves[0], 14], [...eaves[1], 14], [...deck[1], 23], [...deck[0], 23]], TEAM, { inset: 0.6, gap: 0.4, t: 1.2, bolts: 4 });
        G.skirt(m, { x0: -22.4, x1: 18.8, y: 19.1, z0: 7, z1: 12, plates: 6, mats: [HULL, GREY] });
        G.mudFlap(m, -27.4, 15, 10.4, 7, 5);
        G.towHook(m, -25.2, 6, 6.4, { side: '-x' });
        // Rail and ladder of the crew
        G.exhaust(m, [[-18.6, 11, 23], [-18.6, 11, 28.4], [-20.2, 11, 30]], 1.4);
        G.stowage(m, -14.6, 9.6, 23, -6.6, 13.2, 25.6, { lids: 2, mat: s > 0 ? GREY : CRATE });
    });
    K.rail(m, [[-22, 12.2], [-22, -12.2]], 23, 4, S.pipeDark, { gap: 5 });
    K.ladder(m, '-x', -26.6, 9, 9, 23.4, { w: 3.4, off: 0.6, cage: false, mat: S.yellow });
    tails(m, -26.2, 13.6, 12.8, 2.6, 1.6);
    lamps(m, 23.4, 11.6, 15.6, 1.5);
    // Gate of the crew in the rear wall
    m.box(-26.8, -5.4, 5.4, -25, 5.4, 16.4, GREY, { bevel: 0.6, back: S.hazard });
    m.box(-27.4, -4.4, 6.4, -26.6, 4.4, 15.4, TEAM, { bevel: 0.4 });
    m.detail(() => { for (const y of [-3.6, 3.6]) { m.box(-28, y - 0.6, 5.6, -26.6, y + 0.6, 7.2, S.steelDark); G.piston(m, [-27.2, y * 1.5, 14.8], [-27.4, y * 1.3, 8.4], 0.6); } m.box(-27.8, -1.4, 10.4, -27.3, 1.4, 11.2, S.pipe); });
    G.numberPlate(m, '-x', -26.2, -11, 16.4, 'B-52', { h: 2 });
    // Ram: plough of thick steel with teeth, carried by four arms
    m.extrude('y', [[25, 3.4], [27.6, 1.4], [28.6, 1.6], [29.4, 6], [28.4, 11.4], [27.2, 11.6], [27.8, 6]], -11.4, 11.4, S.hazard, { sides: [DARK, S.steel, GREY, GREY, S.steel, DARK, DARK], bevel: 0.5 });
    m.detail(() => { for (const y of row(8, -10.2, 10.2)) m.extrude('y', [[27.6, 1.2], [29, 1.4], [31.4, 0.6], [28.4, 3.4]], y - 1, y + 1, S.steel); for (const y of [-7, 7]) for (const z of [5, 9.4]) m.beam([24.6, y, z], [28, y, z], 1.6, 1.6, S.steelDark); });
    m.both(() => m.box(28.6, 4, 7, 29.6, 10.4, 9.8, S.hazard));
    // Drivers behind slits in the bow
    slope(m, [14.4, 23], [25.4, 14], (l) => {
        for (const y of [-4, 4]) { m.box(l * 0.3, y - 2.6, 0, l * 0.62, y + 2.6, 1.7, HULL, { bevel: 0.6 }); m.detail(() => { m.box(l * 0.62 - 0.1, y - 1.9, 0.5, l * 0.62 + 0.15, y + 1.9, 1.2, S.glassDark); m.box(l * 0.36, y - 1.4, 1.7, l * 0.54, y + 1.4, 2.1, GREY, { bevel: 0.2 }); }); }
        G.marking(m, 'top', l * 0.8, 0, 0, 3.4, { color: 'steel:2.4' });
    });
    // Deck: hatch, sight, radar
    hatch(m, -2, 6.6, 23, 2.8, { blocks: 8, crew: true });
    m.detail(() => hatch(m, -2, -6.6, 23, 2.8));
    soft(m, () => G.machineGun(m, -2, -6.6, 23, { ring: 3.4, yaw: -0.6, l: 8 }));
    aerial(m, -20, -5, 23, 12); aerial(m, -20, 5, 23, 9);
    G.engineGrille(m, -17.4, -5.4, -10, 5.4, 23, { across: 'y', pitch: 1.7, h: 0.9 });
    G.marking(m, 'top', -6, 0, 23, 6.4, { color: 'steel:2.4' });
    m.point('smoke', -13.6, 0, 24).point('fire', -12, 0, 23.4).point('tow', -26, 0, 6);
    turret(m, [6.4, 0, 23], () => {
        m.cyl(0, 0, -0.4, 1.2, 6.2, 6.2, S.gun, { n: 14, bottom: null });
        plates(m, [[1, [[6, 3.4], [3.6, 6.6], [-5, 6.8], [-6.8, 5]]], [6.4, [[2.4, 2.8], [1, 4.8], [-4.4, 5], [-5.8, 3.8]]]], TEAM, { end: GREY });
        sight(m, 1.4, 0, 6.3, 3.4, 2.4, 3.2);
        hatch(m, -3.4, 0, 6.4, 1.6);
        m.both(() => { m.box(-3, 6, 1.4, 2.4, 8.2, 5, CRATE, { bevel: 0.5 }); G.hose(m, [[-1, 7, 5], [0.6, 6.4, 6], [3.4, 5, 5]], 0.55, S.brass); });
        barrel(m, [3.4, 0, 3.6], () => {
            m.box(2.6, -5, 1.8, 5.4, 5, 5.2, GREY, { bevel: 0.6 });
            for (const y of [-3.2, 3.2]) gatling(m, 5, y, 3.6, 12);
        });
    });
    for (const h of [[4, 17, 18, 4.4], [-16, -14, 19, 4.4], [22, 8, 17, 3.6]]) m.hole(...h);
}

export const TANKS = {
    SREF: vehicle(prismTank),
    RTNK: vehicle(mirageTank),
    TNKD: vehicle(tankDestroyer),
    HWTZ: vehicle(howitzer),
    ROBO: vehicle(robotTank),
    BFRT: vehicle(battleFortress),
};
