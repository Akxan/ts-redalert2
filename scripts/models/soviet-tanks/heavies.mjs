// Thresher: anti-aircraft tank of the violet side with two rotary guns.
import { DECK, FINS, G, M, NIGHT, PLASMA, RIGHT, RING, S, SHELL, TAU, TEAM, aerial, barrelled, crewHatch, cutRect, leaning, lost, places, slope, small, tools, towCable } from './common.mjs';

const ROUNDS = M.make((o, s, t) => { const v = M.mod(t, 1.1); M.set(o, v < 0.4 ? 'ink:3' : v < 0.8 ? 'gold:5' : 'gold:3'); }, { edge: 0.5, kind: 'metal' });
// Six barrels around a shaft along +X, from x = 0 to l, held by three plates; a part of its own, because it turns while it fires.
function cluster(m, name, y, l, axis) {
    m.part(name, { parent: 'barrel', pivot: [0, y, 0] });
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6, p = [y + Math.cos(a) * 1.5, Math.sin(a) * 1.5]; m.rod([0, ...p], [l, ...p], 0.64, S.gun, { n: 4, top: S.dark, bottom: null }); }
    const plate = (u, mat) => barrelled(m, 0, y, 0, [[l * u - 0.5, 2.35], [l * u + 0.5, 2.35]], mat, { n: 9 });
    plate(0.95, S.steelLight);
    small(m, () => {
        for (const u of [0.3, 0.64]) plate(u, S.steelDark);
        m.rod([l * 0.95, y, 0], [l + 0.5, y, 0], 0.6, S.brass, { n: 5 });
        for (let i = 0; i < 3; i++) { const a = ((i + 0.5) * TAU) / 3, p = [y + Math.cos(a) * 2.3, Math.sin(a) * 2.3]; for (const u of [0.3, 0.64]) m.rod([l * u - 0.8, ...p], [l * u + 0.8, ...p], 0.32, i ? S.pipe : S.brass, { n: 4 }); }
    });
    m.anim(name, { kind: 'spin', part: name, axis, turnsPerSecond: 3 });
    m.part('barrel');
}

export function thresher(m) {
    m.part('body');
    m.extrude('y', [[-17, 3], [11, 3], [18.8, 6.6], [9, 10.6], [-15.6, 10.6], [-18.4, 8]], -6.9, 6.9, NIGHT, { sides: [NIGHT, NIGHT, SHELL, NIGHT, NIGHT, NIGHT] });
    G.track(m, { x0: -19.6, x1: 18.6, y: 9.9, w: 5.8, h: 9, wheels: 5, returns: 2, dish: 'spokes', disc: 'steel:4.4' });
    m.both((s) => {
        G.fender(m, { x0: -17.6, x1: 12.4, y0: 6.9, y1: 13.2, z: 10, front: 5.6, rear: 2.4, drop: 3.4, mat: SHELL });
        // Plates over the belt whose lower edge rises and falls like the teeth of a saw
        for (const [i, x] of [-13.8, -7.4, -1, 5.4].entries()) {
            if (lost(m, s, i)) continue;
            m.extrude('y', [[x - 3, 9.8], [x - 3, 7.4], [x - 1.4, 5.2], [x + 1.4, 5.2], [x + 3, 7.4], [x + 3, 9.8]], 13, 13.8, i & 1 ? SHELL : TEAM);
            m.detail(() => m.box(x - 1.5, 12.6, 9.2, x + 1.5, 14, 10.1, S.steelDark));
        }
        // Radiators for the guns lean on the rear of the fender, boxes of rounds stand on its front
        leaning(m, -11.4, 13.4, 10.5, 0, 0.62, () => { m.box(-5, -0.9, 0, 5, 0, 5.4, NIGHT, { front: FINS }); m.box(-5.4, -1.1, 5.1, 5.4, 0.3, 5.9, TEAM, { bevel: 0.2 }); });
        m.box(-16.2, 7, 10.4, -6.6, 9.8, 14.4, NIGHT);
        m.detail(() => G.stowage(m, 2.4, 8.6, 10.6, 8.6, 12.8, 12.4, { lids: 2, mat: SHELL }));
        G.towHook(m, 16.4, 4, 5.6);
        G.towHook(m, -18.2, 4, 5.4, { side: '-x' });
        G.tailLamp(m, -18.2, 5.8, 8.6);
        slope(m, [9, 10.6], [18.8, 6.6], (l) => { m.detail(() => G.headlamp(m, l * 0.6, 5.4, 1.5, 1)); m.box(l * 0.76, 1.4, 0, l * 0.9, 4.4, 0.8, NIGHT, { bevel: 0.2, side: PLASMA }); });
        m.detail(() => G.exhaust(m, [[-16, 2.4, 10.4], [-16, 2.4, 13], [-17.4, 2.4, 14.4]], 0.9, { shield: false }));
        G.hose(m, [[-7, 7.6, 13.4], [-5.4, 7, 12.6], [-5, 5.8, 11.4]], 0.45, S.copper);
    });
    slope(m, [9, 10.6], [18.8, 6.6], (l) => { m.detail(() => G.hatch(m, l * 0.26, 0, 0, 1.7, { mat: SHELL, rim: NIGHT })); for (const y of [-1.3, 0, 1.3]) G.periscope(m, l * 0.48, y, 0, y * 0.3, 0.7); G.plate(m, l * 0.62, -1, 0, l * 0.92, 1, 0.5, TEAM); });
    G.engineGrille(m, -14, -6.4, -9.4, 6.4, 10.6, { across: 'y', mat: S.steelDark });
    G.numberPlate(m, '-x', -18, 0, 6.4, 'T-66', { h: 1.5 });
    tools(m, 'top', -4, 11.6, 10.6, ['bar', 'shovel']);
    towCable(m, [[-5, -7.8, 10.8], [1, -8, 10.8], [2, -11, 10.8], [-3, -12.2, 10.8], [-5.4, -11, 10.8]]);
    places(m, { smoke: [[-12, 0, 11.4]], fire: [[-12, 3, 11], [5, 10, 13]], tow: [[17.8, 4, 5.6], [17.8, -4, 5.6], [-19.8, 4, 5.4], [-19.8, -4, 5.4]] });

    // Turret: a booth for the gunner in the middle, a gun on each side of it, two drums of rounds behind
    m.push().move(0, 0, 10.6);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.2, 1, 7.4, 7.2, S.gun, { n: 11, bottom: null });
    m.prism(cutRect(-9, -5.6, 6, 5.6, 2), 1, 3.6, NIGHT, { taper: 0.94 });
    m.extrude('y', [[-5, 3.4], [4.8, 3.4], [7.8, 5.6], [4.8, 10.8], [-5, 10.8]], -3.5, 3.5, SHELL, { bevel: 0.7 });
    slope(m, [4.8, 10.8], [7.8, 5.6], (l) => { m.box(0.7, -2.7, 0, l - 0.5, 2.7, 0.14, NIGHT, { top: M.glass('violet:3', { px: 2.7, py: 9, frame: 'ink:4' }) }); m.detail(() => m.box(-0.3, -3.1, 0, 0.5, 3.1, 1, NIGHT, { bevel: 0.2 })); });
    for (const side of ['+y', '-y']) G.visionBlock(m, side, 1.6, side === '+y' ? 3.5 : -3.5, 8.2, 3.2, 2);
    m.box(-5.4, -3.8, 10.6, 4.4, 3.8, 11.4, TEAM);
    m.detail(() => crewHatch(m, 0.6, 0, 11.4, 1.8, { blocks: 5, mat: SHELL, rim: NIGHT }));
    m.both((s) => {
        G.smokeLaunchers(m, 6, 4, 3.4, { n: 3, yaw: 0.5, spread: 0.6, r: 0.65 });
        // Drum with its axle across, a belt of rounds that runs from it into the gun
        m.detail(() => m.beam([-6.6, 5, 2.6], [-10.6, 5, 7.6], 1.6, 1.8, S.steelDark));
        m.push().move(-10.8, 0.9, 8.6).rotX(-RIGHT);
        m.lathe(0, 0, [[3.2, 0], [4, 0.7], [4, 7.4], [3.2, 8.2]], NIGHT, { n: 10, bands: [S.steelDark, M.bands(SHELL, [[2.2, 4.6, TEAM]]), S.steelDark], top: DECK });
        small(m, () => { m.lathe(0, 0, [[1.7, 8.1], [1.5, 8.9], [0, 9.1]], S.steelDark, { n: 8, ...RING }); for (let i = 0; i < 5; i++) m.push().rotZ((i * TAU) / 5).box(1.6, -0.35, 8.1, 3, 0.35, 8.6, S.pipe).pop(); });
        m.pop();
        m.pipe([[-10.2, 6, 12.4], [-7.4, 6.6, 13.4], [-4.2, 7.2, 12.4], [-1.6, 7.6, 9.8]], 1.05, ROUNDS, { n: 4 });
        if (s < 0) aerial(m, -4.6, 2.6, 11.2, 12, { lean: 0.12 });
    });
    m.part('radar', { parent: 'turret', pivot: [-3.4, 0, 11.4] });
    m.cyl(-3.4, 0, 11.3, 13, 0.8, 0.6, S.steelDark, { n: 5, top: null, bottom: null });
    m.extrude('x', [[-2.8, 13], [2.8, 13], [2.2, 15.2], [-2.2, 15.2]], -4, -2.9, SHELL, { bevel: 0.2 });
    m.detail(() => m.box(-2.95, -1.8, 13.4, -2.7, 1.8, 14.8, PLASMA));
    m.anim('radar', { kind: 'spin', part: 'radar', axis: [0, 0, 1], turnsPerSecond: 0.6 });

    const tilt = 0.2, axis = [Math.cos(tilt), 0, Math.sin(tilt)];
    m.part('barrel', { parent: 'turret', pivot: [0.6, 0, 6.8] });
    m.push().move(0.6, 0, 6.8).rotY(-tilt);
    m.push().rotX(-RIGHT).cyl(0, 0, -5, 5, 1.7, 1.7, S.steelDark, { n: 8, top: null, bottom: null }).pop();
    m.both(() => {
        // Housing with the motor on its back, a trough for spent cases, a ring in which the barrels run
        barrelled(m, 0, 7.6, 0, [[-6.6, 1.5], [-5.8, 2.6], [-2, 3], [3, 3.2], [4.4, 2.6]], SHELL, { n: 9, bands: [S.steelDark, SHELL, TEAM, S.steelDark] });
        m.detail(() => barrelled(m, -1.6, 9.8, 2.6, [[-3, 1.1], [2.2, 1.1], [3, 0.7]], S.steelDark, { n: 7 }));
        m.box(-1.8, 6.4, -4.4, 1.6, 8.8, -2.6, S.steelDark);
        m.beam([3.4, 7.6, -3], [10.4, 7.6, -3], 1.8, 0.8, S.steelDark);
        small(m, () => {
            barrelled(m, 0, 7.6, 0, [[9.4, 2.5], [9.4, 3.3], [10.8, 3.3], [10.8, 2.5]], S.steelLight, { n: 12, ...RING });
            for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.rod([4.2, 7.6 + Math.cos(a) * 2.7, Math.sin(a) * 2.7], [4.8, 7.6 + Math.cos(a) * 2.7, Math.sin(a) * 2.7], 0.34, S.pipe, { n: 5 }); }
        });
        m.point('muzzle', 24.4, 7.6, 0);
    });
    cluster(m, 'barrelsR', 7.6, 23.6, axis);
    cluster(m, 'barrelsL', -7.6, 23.6, axis);
    m.pop();
    m.pop();
}
