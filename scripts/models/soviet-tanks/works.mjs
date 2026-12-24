// Machines that work: Burrower (mines ore with a drum, carries it, tips it out), Foreman and Chrysalis (carry a construction yard),
// Crucible (smelter on tracks that melts the ore where it lies, driving and set up).
import { DECK, FINS, G, K, LOWER, M, NIGHT, PLASMA, RIGHT, RING, S, SHELL, TAU, TEAM, VIOLET, aerial, circle, crewHatch, loose, lost, places, slope, small, tools } from './common.mjs';
import { lattice } from '../lib/parts.mjs';

const EYES = M.paint('violet:2.4', { kind: 'none', gloss: 1, edge: 0.6 }), RIBS = M.ribbed('steel:2.6', { pitch: 3 }), PANEL = M.steel('cream:4.8', { px: 12, py: 12, seam: 0.6 }), PANE = M.glass('glass:3', { px: 4.6, py: 9, frame: 'ink:4' });
const FIRE = M.light('fire'), FLAME = M.light('flame'), BRICKS = M.brick('brick:3.2', { bw: 3, bh: 1.6 }), INGOT = M.paint('gold:4.4', { kind: 'metal' });

export function burrower(m, tipping = false) {
    m.part('body');
    m.extrude('y', [[-21, 3.4], [14.6, 3.2], [18.2, 6.4], [18.2, 11], [-22.4, 11], [-22.8, 6]], -7.9, 7.9, LOWER);
    G.track(m, { x0: -23.6, x1: 19.4, y: 11.4, w: 6.4, h: 10, wheels: 6, sprocket: 'front', pitch: 3, dish: 'holes' });
    m.both((s) => {
        G.fender(m, { x0: -21.4, x1: 15, y0: 7.9, y1: 14.8, z: 11, front: 4, rear: 2.4, drop: 2.8, mat: TEAM });
        G.skirt(m, { x0: -21, x1: 15, y: 14.8, z0: 7, z1: 10.7, plates: 6, mats: [PANEL, PANEL, TEAM], lost: (i) => lost(m, s, i) });
        G.tailLamp(m, -22.7, 6.4, 9.4);
        G.towHook(m, -22.6, 3.6, 6, { side: '-x' });
        G.mudFlap(m, -24, 11.4, 8, 6, 4);
        // Rams that tip the bin
        const top = tipping ? [-8.8, 8.8, 21.6] : [-6.8, 8.8, 12.4];
        G.piston(m, [-10.4, 8.8, 10.4], top, 1, { share: tipping ? 0.6 : 0.2 });
        // Arms that carry the drum, with pistons, hoses and bolts in their joints
        m.beam([12.4, 11.6, 12.2], [23.6, 11.6, 11.8], 1.7, 2.2, S.yellow);
        m.beam([23, 11.6, 12.2], [26.2, 11.6, 5.4], 1.7, 2.2, S.yellow);
        G.piston(m, [15.6, 9.9, 9.2], [23.6, 9.9, 9.4], 0.75);
        G.hose(m, [[12.6, 10.2, 11.2], [16, 10, 13.6], [21.4, 10, 13.2], [25, 10.6, 9]]);
        small(m, () => { for (const [x, z] of [[12.8, 12.2], [23.4, 11.9], [26.2, 5.4]]) m.push().move(x, 12.4, z).rotX(-RIGHT).lathe(0, 0, [[1.2, 0], [1, 0.6], [0, 0.6]], S.pipe, { n: 7, ...RING }).pop(); });
    });
    m.box(-22, -9.4, 11, -0.6, 9.4, 12.2, LOWER);
    tilted(m, tipping ? -TILT : 0);
    bin(m, tipping);
    m.pop();
    G.numberPlate(m, '-x', -22.9, 0, 8.4, '0-38');

    // Cab on the left, beside the conveyor
    m.box(2.2, -13, 11, 16.2, -2.6, 14.6, TEAM, { bevel: 0.2 });
    m.extrude('y', [[2.2, 14.6], [16.2, 14.6], [14, 21], [2.2, 21]], -12.6, -3, PANEL);
    slope(m, [14, 21], [16.2, 14.6], (l) => { m.box(0.8, -11.8, 0, l - 0.7, -3.8, 0.12, S.steelDark, { top: PANE }); m.detail(() => { for (const y of [-9.6, -5.8]) m.box(l * 0.52, y - 0.12, 0.12, l - 0.9, y + 0.12, 0.45, S.black); }); });
    for (const side of ['-y', '+y']) { const y = side === '-y' ? -12.6 : -3; G.visionBlock(m, side, 10.6, y, 17.8, 4.4, 3.4); G.visionBlock(m, side, 5.4, y, 17.8, 3, 3.4); }
    m.box(1.8, -13.2, 21, 14.6, -2.4, 22, TEAM, { bevel: 0.4 });
    m.detail(() => { m.box(14.4, -12.6, 21.2, 16, -3, 21.7, TEAM); for (const y of [-11.4, -4.2]) m.box(16.2, y - 0.5, 13, 16.9, y + 0.5, 14, S.pipe); m.box(3.6, -13.4, 11.6, 8.4, -13, 14.2, PANEL); });
    G.handle(m, [8, -13, 14.8], [8, -13, 16.6], [0, -0.7, 0]);
    for (const y of [-11, -4.6]) G.headlamp(m, 15.4, y, 22.8, 0.9, { guard: false });
    m.detail(() => { G.headlamp(m, 17.4, -10.8, 12.4, 1.2); G.headlamp(m, 17.4, 11, 12.4, 1.2); });
    G.beacon(m, 3.8, -4.4, 22, 1.1);
    aerial(m, 3.4, -11.6, 22, 12, { lean: 0.1 });
    G.exhaust(m, [[12.6, 12, 14.4], [12.6, 12, 20.4], [11.4, 12, 22]], 0.95);
    K.ladder(m, '-y', 9.4, -15.6, 3, 12, { w: 3.4, off: 0.4, mat: S.yellow });
    tools(m, 'top', -20, -12.6, 11.2, ['pick', 'shovel']);

    // Conveyor from the drum over the engine into the bin, with a walkway beside it
    G.conveyor(m, [20.6, 5.6, 7.4], [-1.4, 5.6, 25], 7.4, { mat: LOWER });
    m.detail(() => { for (const [x, z] of [[2.4, 21], [8, 16.4]]) for (const y of [2, 9.2]) m.beam([x, y, 11], [x, y, z], 0.7, 0.7, S.steelDark); });
    m.box(4, 9.8, 11, 11, 13.8, 14.6, PANEL, { bevel: 0.4, side: S.louvre });
    G.engineGrille(m, 4.8, 10.4, 10.2, 13.2, 14.6, { across: 'y' });
    K.rail(m, [[14.4, 14.2], [17.4, 14.2], [17.4, 10]], 11, 4.4, S.yellow, { gap: 5 });
    G.arch(m, 26.2, 5.4, 5.7, -10.4, 10.4, S.hazard, { from: 1.25, to: 2.75, t: 0.5, n: 4 });
    m.extrude('y', [[22.4, 0.9], [23, 0.7], [19.6, 7.4], [18.6, 7.4]], -9.4, 9.4, S.steel);
    G.cuttingDrum(m, { x: 26.2, z: 5.4, y0: -10.6, y1: 10.6, r: 5, picks: 48 });
    places(m, { smoke: [[7.6, 12, 15.4]], fire: [[7.6, 12, 15.2], [12, -8, 14]], hatch: [[5.6, -13.6, 14]], tow: [[-24.6, 3.6, 6], [-24.6, -3.6, 6]] });

    m.part('turret', { pivot: [8.6, -8.2, 22] });
    m.cyl(8.6, -8.2, 21.9, 23, 2.6, 2.4, S.steelDark, { n: 10, bottom: null });
    m.box(6.4, -10, 23, 10.4, -6.4, 25.4, TEAM, { bevel: 0.6 });
    m.detail(() => m.box(10.2, -10.8, 22.8, 10.8, -5.6, 26.8, PANEL, { bevel: 0.2 }));
    m.part('barrel', { parent: 'turret', pivot: [9.6, -8.2, 24.4] });
    for (const y of [-9.2, -7.2]) {
        m.rod([10, y, 24.4], [18.4, y, 24.4], 0.55, S.gun, { n: 6, top: S.dark, bottom: null });
        small(m, () => { m.rod([10.8, y, 24.4], [14.6, y, 24.4], 0.85, S.jacket, { n: 6, ...RING }); m.rod([17.2, y, 24.4], [18.8, y, 24.4], 0.82, S.gun, { n: 6, top: S.dark }); });
        m.point('muzzle', 18.8, y, 24.4);
    }
    m.detail(() => m.box(6.8, -7, 25.4, 9.4, -5.8, 27.2, S.can, { bevel: 0.3 }));
}
// Bin of the miner: turns around its rear edge; walls of real thickness, ribs outside, a gate that swings out when it is tipped
const TILT = 0.57, tilted = (m, angle) => m.push().move(-22.4, 0, 12.4).rotY(angle).move(22.4, 0, -12.4);
function bin(m, tipping) {
    const [x0, x1, y1, z0, z1] = [-23, 0.6, 13, 12.6, 22.4], gate = () => {
        m.box(x0 - 0.9, -y1 + 0.4, z0 - 0.4, x0, y1 - 0.4, z1 + 0.4, PANEL, { side: RIBS });
        m.detail(() => { for (const y of [-9, -3, 3, 9]) { m.box(x0 - 1.6, y - 0.6, z0 - 0.4, x0 - 0.9, y + 0.6, z1, S.steelDark); m.box(x0 - 1.9, y - 0.9, z1 - 1.2, x0 - 0.8, y + 0.9, z1 + 0.6, S.pipeDark); } });
        m.box(x0 - 1.4, -y1 + 0.4, z0 - 0.6, x0 - 0.8, y1 - 0.4, z0 + 1.4, S.hazard);
    };
    m.box(x0, -y1, z0, x1, y1, z0 + 0.8, LOWER, { top: RIBS });
    m.both(() => {
        m.box(x0, y1 - 0.9, z0 + 0.8, x1, y1, z1, PANEL, { back: RIBS });
        m.box(x0 - 0.4, y1 - 1.3, z1, x1 + 0.4, y1 + 0.5, z1 + 1, TEAM, { bevel: 0.3 });
        m.detail(() => { for (const i of [0, 1, 4, 5]) { const x = x0 + 0.5 + i * 4.5; m.box(x, y1, z0, x + 1.1, y1 + 0.9, z1, i % 5 ? S.steelDark : PANEL); } });
        for (const i of [1, 3]) m.box(x0 + 1.8 + i * 4.5, y1, z0 + 2, x0 + 4.8 + i * 4.5, y1 + 0.35, z1 - 1.6, TEAM);
    });
    m.box(x1 - 0.9, -y1 + 0.9, z0 + 0.8, x1, y1 - 0.9, z1 + 0.6, PANEL, { back: RIBS });
    for (const [side, y] of [['+y', y1], ['-y', -y1]]) G.marking(m, side, -10.7, y, 17.6, 4, { text: '21', color: 'ink:4' });
    if (!tipping) {
        gate();
        G.heap(m, x0 + 0.05, -y1 + 0.9, x1 - 0.9, y1 - 0.9, 20.4, { deep: 6.6, high: 3.4, lumps: 34 });
        return;
    }
    m.push().move(x0, 0, z1).rotY(1.2).move(-x0, 0, -z1);
    gate();
    m.pop();
    G.heap(m, x0 + 0.05, -y1 + 0.9, x1 - 6, y1 - 0.9, 16.4, { deep: 3, high: 3, lumps: 30 });
    // Ore on its way to the ground, in three pictures
    const home = m.now, parts = [0, 1, 2].map((k) => {
        m.now = home;
        m.part(`pour${k}`, { parent: m.parts[home].name });
        tilted(m, TILT);
        small(m, () => { for (let i = 0; i < 17; i++) { const t = (i * 0.37 + k / 3) % 1, y = Math.sin(i * 7.7) * 10; G.nugget(m, x0 - t * 9, y, 14 - t * t * 13, 1.1 + (i % 4) * 0.25, i + k * 9); } });
        m.pop();
        return `pour${k}`;
    });
    m.now = home;
    m.anim('pour', { kind: 'frames', parts, seconds: 0.4 });
}

export function foreman(m) {
    m.part('body');
    m.box(-26, -6, 5, 24, 6, 9, LOWER);
    G.wheels(m, [{ x: 19, steer: true }, { x: 9.2, steer: true }, -3, -12.4, -21.8], { y: 10.4, r: 4.5, w: 4 });
    // Cab across the whole width, high above the road, with a big window and a step below it
    m.extrude('y', [[13.6, 9], [25, 9], [26.4, 11.6], [25, 21], [13.6, 21]], -10.8, 10.8, PANEL, { bevel: 0.7 });
    m.box(13, -11.4, 20.8, 25.8, 11.4, 22, TEAM, { bevel: 0.5 });
    slope(m, [25, 21], [26.4, 11.6], (l) => { m.box(0.9, -9.8, 0, l * 0.58, 9.8, 0.12, S.steelDark, { top: PANE }); m.box(l * 0.62, -10.2, 0, l * 0.96, 10.2, 0.5, TEAM); m.detail(() => { for (const y of [-5, 0.4, 5.6]) m.box(l * 0.34, y - 0.12, 0.12, l * 0.56, y + 0.12, 0.45, S.black); m.box(l * 0.68, -3.4, 0.5, l * 0.92, 3.4, 0.8, S.louvre); }); });
    m.box(24.8, -10.6, 4.6, 27.2, 10.6, 8.2, S.hazard, { bevel: 0.5, top: S.grate });
    m.both((s) => {
        G.visionBlock(m, '+y', 19.6, 10.8, 17.4, 5, 3.8);
        m.detail(() => { m.box(15, 10.8, 9.6, 21.8, 11.2, 14.8, PANEL); m.box(15.6, 11.1, 13.2, 17.2, 11.6, 13.8, S.pipe); m.beam([24.6, 11, 19.4], [26.6, 13, 19.4], 0.4, 0.4, S.pipeDark); m.box(26.2, 12.4, 16.6, 26.8, 13.8, 20, S.steelDark, { back: S.chrome }); });
        G.headlamp(m, 27.2, 8.4, 6.6, 1.2);
        G.towHook(m, 27, 4, 5.4);
        G.tailLamp(m, -26.2, 5, 7.4);
        for (const x of [9.2, -3, -12.4, -21.8]) G.arch(m, x, 4.5, 5.4, 8, 12.6, TEAM, { from: 0.35, to: Math.PI - 0.35, n: 3 });
        m.detail(() => G.stowage(m, 1.4, 6.2, 5, 4.6, 12, 10, { mat: DECK }));
        // Legs that are swung out before the yard is set up
        for (const x of [12.4, -25.4]) { m.box(x, 6, 9, x + 2, 12.6, 11, S.yellow); m.detail(() => { G.piston(m, [x + 1, 12.8, 13.4], [x + 1, 12.8, 4.4], 0.9); m.cyl(x + 1, 12.8, 3, 3.9, 2.1, 1.7, S.steelDark, { n: 8 }); }); }
        m.detail(() => G.exhaust(m, [[12, 8.6, 9.6], [12, 8.6, 23], [11, 8.6, 24.6]], 0.9));
        G.mudFlap(m, -27, 10.4, 7, 4.4, 4);
    });
    m.detail(() => { crewHatch(m, 20, -5, 22, 2); for (const y of [-7.6, -2.6, 2.6, 7.6]) G.headlamp(m, 26, y, 22.8, 0.8, { guard: false }); });
    m.detail(() => { G.beacon(m, 15.4, 8.6, 22, 1.1); G.beacon(m, 15.4, -8.6, 22, 1.1, { name: 'beacon2', seconds: 1.3 }); });
    aerial(m, 14.6, 4, 22, 12, { lean: 0.12 });
    m.box(-26, -11.6, 9, 12, 11.6, 10.6, DECK, { top: M.steel('steel:4', { px: 7, py: 7 }) });
    // Module of the yard: ribbed walls, window, door, folded roof plates, air conditioner
    m.box(-7.6, -10, 10.6, 8.6, 10, 22, PANEL, { top: S.roof });
    m.both((s) => { K.ribs(m, '+y', -7.4, 10, 11, 8, 10.4, TEAM, { pitch: 2.7, depth: 0.7, wide: 1.5 }); m.box(-8, 9.4, 21.6, 9, 10.8, 22.8, S.steelDark, { bevel: 0.3 }); if (s > 0) K.door(m, '+y', 2.6, 10, 11, 4.4, 8.4, S.steelDark, { step: false }); else G.visionBlock(m, '+y', 4.6, 10, 17, 4.6, 3.6); });
    for (let i = 0; i < 3; i++) m.box(-6.6 + i * 0.6, -8.8, 22 + i * 0.9, 7.6 - i * 0.6, 1.4, 22.7 + i * 0.9, i === 2 ? TEAM : PANEL, { bevel: 0.2 });
    m.detail(() => K.aircon(m, 0.6, 3, 22, 6.6, 5.4, 4));
    G.numberPlate(m, '-x', -26.1, 0, 7.6, '1-B4', { h: 1.8 });
    // Mixer behind the module: drum with a spiral, chute, water tank, ladder; the drum turns around its own axis
    m.extrude('y', [[-25.6, 10.6], [-22.8, 10.6], [-23.6, 18.4], [-25, 18.4]], -4.4, 4.4, S.steelDark);
    m.extrude('y', [[-11, 10.6], [-8, 10.6], [-8, 16], [-10.4, 16]], -4.4, 4.4, S.steelDark);
    m.rod([-9.6, 8.6, 13], [-18, 8.6, 13], 1.9, S.steelLight, { n: 8 });
    m.extrude('x', [[-2.6, 0], [2.6, 0], [3.4, 1.6], [2.8, 1.8], [2.2, 0.5], [-2.2, 0.5], [-2.8, 1.8], [-3.4, 1.6]].map(([y, z]) => [y, z + 13.4]), -29.4, -25, S.steel);
    K.ladder(m, '-y', -21.6, -11.6, 4, 17, { w: 3, off: 0.4, cage: false, mat: S.yellow });
    G.fuelDrum(m, [-22, -9.2, 12.4], [-14.6, -9.2, 12.4], 1.8, { mat: TEAM });
    m.part('mixer', { parent: 'body', pivot: [-9.4, 0, 15.4] });
    const axis = [-0.945, 0, 0.327];
    m.along([-9.4, 0, 15.4], [-9.4 + axis[0] * 17, 0, 15.4 + axis[2] * 17], () => {
        m.lathe(0, 0, [[2.4, 0], [5.6, 3], [6.4, 7], [6, 10], [3.4, 15.4], [3.4, 17]], S.white, { n: 11, smooth: true, bands: [S.steelDark, S.white, TEAM, S.white, S.steelDark], top: S.dark });
        small(m, () => { for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) { const at = (j) => { const t = j / 8, z = 3.4 + t * 11, r = z < 7 ? 5.7 + ((z - 3) / 4) * 0.8 : z < 10 ? 6.5 - ((z - 7) / 3) * 0.4 : 6.1 - ((z - 10) / 5.4) * 2.6, a = k * Math.PI + t * 5; return [Math.cos(a) * r, Math.sin(a) * r, z]; }; m.beam(at(i), at(i + 1), 0.6, 0.6, S.steelDark); } });
    });
    m.anim('mixer', { kind: 'spin', part: 'mixer', axis, turnsPerSecond: 0.3 });
    m.part('body');
    // Crane behind the cab, its lattice boom laid back over the load, hook tied down at the rear
    m.cyl(10.2, 0, 10.6, 24, 2.4, 2.1, S.yellow, { n: 8 });
    m.part('crane', { parent: 'body', pivot: [10.2, 0, 24] });
    m.cyl(10.2, 0, 24, 25.2, 3.2, 3.2, S.steelDark, { n: 10 });
    m.box(8, -2.8, 25.2, 13.4, 2.8, 29.4, S.yellow, { bevel: 0.6, side: S.glassDark });
    m.box(13.2, -3.2, 25, 15.6, 3.2, 28.6, S.steelDark, { bevel: 0.6 });
    lattice(m, [9, 0, 28], [-26, 0, 31.4], 2.8, S.yellow, { card: M.truss('gold:4') });
    m.beam([10.6, 0, 29.2], [10.6, 0, 34.4], 1, 1, S.yellow);
    m.detail(() => { m.beam([10.6, 0, 34.4], [-16, 0, 31.8], 0.35, 0.35, S.pipeDark); m.beam([10.6, 0, 34.4], [14.4, 0, 28.6], 0.35, 0.35, S.pipeDark); m.push().move(-26.4, -1.2, 31.4).rotX(-RIGHT).cyl(0, 0, 0, 2.4, 1.4, 1.4, S.steelDark, { n: 8 }).pop(); m.rod([-27.6, 0, 31], [-27.6, 0, 25], 0.28, S.black, { n: 4 }); m.box(-28.6, -0.9, 22.4, -26.6, 0.9, 25, S.hazard, { bevel: 0.3 }); m.pipe([[-27.6, 0, 22.4], [-27.6, 0, 21.4], [-26.6, 0, 20.8], [-27, 0, 20]], 0.35, S.steelDark, { n: 4 }); });
    m.part('body');
    places(m, { smoke: [[5, 5, 26]], fire: [[2, -4, 25], [-16, 8.6, 15], [19, 4, 22]], tow: [[28.6, 4, 5.4], [28.6, -4, 5.4], [-27, 0, 7]] });
}

// Crawler of the violet side, built like a caterpillar: a head with two eyes and grippers, a cocoon with the folded yard on its back
export function chrysalis(m) {
    m.part('body');
    m.extrude('y', [[-26, 3.8], [18, 3.6], [24.6, 8], [20, 12.4], [-25, 12.4], [-27.6, 8.6]], -8.2, 8.2, NIGHT);
    G.track(m, { x0: -28.4, x1: 25.4, y: 12.2, w: 7.2, h: 10.8, wheels: 7, returns: 0, dish: 'holes', disc: 'steel:4.4', pitch: 3.2 });
    m.both((s) => {
        // Scales over the belt, each one laid over the next
        for (let i = 0; i < 6; i++) if (!lost(m, s, i)) {
            m.push().move(16.4 - i * 7.2, 0, 0).rotY(0.05);
            m.extrude('x', [[8.4, 12], [15.4, 11.8], [16.9, 10.2], [16.9, 6.8], [17.7, 6.8], [17.7, 10.8], [15.8, 12.8], [8.4, 13]], -7.9, 0, i % 3 === 1 ? TEAM : SHELL);
            m.detail(() => { m.box(-6.6, 9.4, 12.6, -1.4, 13.6, 13.3, NIGHT, { bevel: 0.2 }); G.studs(m, [-6.4, 17.7, 8], [-1.2, 17.7, 8], 3, [0, 1, 0]); });
            m.pop();
        }
        m.extrude('y', [[16.2, 12.6], [21.6, 11.6], [27.4, 7.4], [26.8, 6.8], [21, 10.8], [16.2, 11.8]], 8.4, 17.4, SHELL);
        slope(m, [21.6, 11.6], [27.4, 7.4], (l) => m.detail(() => m.box(l * 0.3, 9.4, 0, l * 0.5, 16.2, 0.5, NIGHT, { top: PLASMA })));
        // Grippers that lift the modules of the yard
        m.prism([[21, 6.6], [22.4, 3], [28.4, 4.4], [31.4, 1.4], [31, 6], [27, 8.4]], 4.6, 6.8, S.steelLight, { bevel: 0.4 });
        m.detail(() => { m.cyl(23, 5.2, 6.7, 7.8, 1.5, 1.3, S.steelDark, { n: 8 }); G.piston(m, [22, 2, 6.8], [27, 4.6, 6.8], 0.6); for (const x of [26.4, 28.2, 29.8]) m.box(x, 3.4 - (x - 26.4) * 0.5, 4.4, x + 0.6, 4.6 - (x - 26.4) * 0.5, 7, S.steelDark); });
        // Eyes of dark glass in rims, a lamp below each of them
        m.push().move(19, 9, 16.4).rotX(-RIGHT + 0.2).rotY(0.5);
        m.lathe(0, 0, [[3.5, -1.4], [3.6, 0.5], [2.9, 0.8]], NIGHT, { n: 9, bottom: null, open: true });
        m.dome(0, 0, 0.5, 2.9, 2, EYES, { n: 9, rows: 2 });
        m.pop();
        m.detail(() => G.headlamp(m, 23.6, 6.8, 12.4, 1.1, { guard: false }));
        G.towHook(m, 24.4, 6.6, 6.6);
        G.tailLamp(m, -27.4, 6.4, 9.6);
        // Pistons that will part the ribs, cables from the generator into the cocoon
        for (const x of [-15.6, -3.2]) { m.detail(() => m.box(x - 1.4, 11.4, 12.8, x + 1.4, 14.6, 14, S.steelDark, { bevel: 0.3 })); G.piston(m, [x, 13.2, 14], [x, 10.6, 21.4], 0.75); }
        G.hose(m, [[-23, 5.6, 18], [-21, 7.4, 20.4], [-18.6, 8, 19.4]], 0.5, S.copper);
        G.hose(m, [[-23, 3.4, 18.4], [-20.6, 4.4, 23], [-18.4, 4.6, 22.6]], 0.5, S.black);
        m.detail(() => G.fan(m, '-x', -27.6, 3.9, 15.6, 2.9, { name: s > 0 ? 'fanR' : 'fanL', deep: 1, mat: SHELL, struts: 0, turnsPerSecond: 2 }));
    });
    // Cocoon: five ribs like barrel hoops, light in the gaps between them, a keel on top
    const rib = (x, k) => Array.from({ length: 7 }, (_, i) => { const a = (i * Math.PI) / 6; return [x, Math.cos(a) * 11.4 * k, 12.6 + Math.sin(a) * 15.6 * k]; });
    const hoops = [[7.4, 1.8, 0.78], [1.2, -5, 0.94], [-5.6, -11.8, 1], [-12.4, -18, 0.93], [-18.6, -23, 0.74]];
    m.loft([[6.8, 0.7], [1.5, 0.79], [-5.3, 0.88], [-12.1, 0.87], [-18.3, 0.74], [-22.4, 0.6]].map(([x, k]) => rib(x, k)), PLASMA);
    hoops.forEach(([a, b, k], i) => {
        m.loft([rib(a, k * (i ? 0.95 : 0.8)), rib((a + b) / 2, k), rib(b, k * (i < 4 ? 0.95 : 0.78))], i & 1 ? TEAM : SHELL, { crease: 12 });
        const top = 12.6 + 15.6 * k;
        m.box(Math.min(a, b) + 0.5, -1.3, top - 1, Math.max(a, b) - 0.5, 1.3, top + 0.8, NIGHT, { bevel: 0.4 });
        small(m, () => { m.box((a + b) / 2 - 0.8, -0.8, top + 0.7, (a + b) / 2 + 0.8, 0.8, top + 1.2, VIOLET); for (const side of [-1, 1]) for (const t of [0.9, 2.24]) { const p = [(a + b) / 2, side * Math.cos(t / 1.5) * 11.4 * k, 12.6 + Math.sin(t / 1.5) * 15.6 * k]; G.studs(m, p, p, 1, [0, side * Math.cos(t / 1.5), Math.sin(t / 1.5)], 0.6); } });
    });
    // Head: roof, brow with a slit of light, band of windows between the eyes
    m.extrude('y', [[9, 12.4], [19.4, 12.4], [23.2, 14.2], [19, 20.4], [9, 20.4]], -9, 9, SHELL, { bevel: 1 });
    slope(m, [19, 20.4], [23.2, 14.2], (l) => { m.box(l * 0.16, -5.4, 0, l * 0.62, 5.4, 0.12, NIGHT, { top: PANE }); m.box(l * 0.7, -6.4, 0, l * 0.92, 6.4, 0.6, TEAM, { bevel: 0.2 }); m.detail(() => m.box(-0.3, -5.8, 0, l * 0.1, 5.8, 0.9, NIGHT, { side: PLASMA })); });
    m.box(9.6, -6.6, 20.2, 17.4, 6.6, 21.2, TEAM, { bevel: 0.4 });
    m.detail(() => { crewHatch(m, 13.6, 3, 21.2, 1.8, { mat: SHELL, rim: NIGHT }); G.beacon(m, 11, -4.6, 21.2, 1); });
    aerial(m, 10.4, 5.4, 21, 11, { lean: 0.12 });
    // Generator at the stern, three feelers with glowing tips
    m.box(-27.4, -7.4, 12.4, -22.8, 7.4, 18.8, NIGHT, { bevel: 0.7, top: S.grate });
    loose(m, () => m.detail(() => { for (const y of [-5.6, 0, 5.6]) { m.rod([-25, y, 18.6], [-27, y * 1.3, 27 - Math.abs(y) * 0.3], 0.36, S.pipe, { n: 4 }); m.ball(-27, y * 1.3, 27.4 - Math.abs(y) * 0.3, 0.8, PLASMA, { n: 6, rows: 4 }); } }));
    m.detail(() => G.exhaust(m, [[-24.4, -7, 16], [-24.4, -9.4, 16.4], [-26.6, -9.8, 19]], 0.9, { shield: false }));
    G.numberPlate(m, '-x', -27.4, 0, 8.4, 'C-01', { h: 1.7 });
    K.ladder(m, '+y', 12.4, 9, 12.8, 20, { w: 3, off: 0.4, cage: false, mat: S.pipe });
    places(m, { smoke: [[-25, 0, 19.4]], fire: [[-25, 3, 19], [-8, 6, 25], [13, -4, 21.2]], tow: [[26, 6.6, 6.6], [26, -6.6, 6.6], [-28.6, 0, 6]] });
    // Arm on the left shoulder, laid back along the cocoon, with a claw
    m.cyl(9.4, -12.6, 12.4, 15, 2.6, 2.3, S.steelDark, { n: 9 });
    m.part('crane', { parent: 'body', pivot: [9.4, -12.6, 15] });
    m.ball(9.4, -12.6, 16.6, 2.4, NIGHT, { n: 7, rows: 4 });
    m.beam([9.4, -12.8, 16.8], [-7.6, -14.4, 21.4], 2, 2.8, SHELL);
    m.push().move(-7.6, -14.4, 21.4).rotX(RIGHT).cyl(0, 0, -1.7, 1.7, 2.1, 2.1, TEAM, { n: 9 }).pop();
    m.beam([-7.6, -14.4, 21.4], [-20.6, -14, 17.4], 1.6, 2.2, SHELL);
    small(m, () => {
        G.piston(m, [6.4, -12.8, 19.4], [-4.6, -14.2, 23], 0.6);
        G.hose(m, [[8, -14.6, 17.6], [0, -16, 19.6], [-7, -16.4, 22.6], [-16, -15.4, 19.6], [-20.4, -15, 18]], 0.36, S.copper);
        m.ball(-21, -14, 17.2, 1.5, NIGHT, { n: 7, rows: 4 });
        for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 + 0.5, at = (r, x) => [x, -14 + Math.cos(a) * r, 16.8 + Math.sin(a) * r]; m.pipe([at(0.8, -21.6), at(2.4, -23.4), at(1, -26)], 0.5, S.steelLight, { n: 4 }); }
    });
}

// The smelter itself, driving or standing on its jacks. Hopper in front, furnace in the middle, chimney, bars at the rear
function smelter(m, standing) {
    m.extrude('y', [[-23, 3.6], [16, 3.4], [22, 7.6], [20, 12], [-23, 12], [-25, 8.4]], -8.4, 8.4, NIGHT);
    G.track(m, { x0: -25.6, x1: 22.4, y: 12.4, w: 7.2, h: 10.8, wheels: 7, pitch: 3.2, disc: 'steel:4.4' });
    m.both((s) => {
        G.fender(m, { x0: -23, x1: 16.4, y0: 8.4, y1: 16.2, z: 11.8, front: 5.6, rear: 3, drop: 3.4, mat: SHELL });
        G.towHook(m, 20.2, 5, 6);
        G.tailLamp(m, -24.6, 6, 9.4);
        for (const x of [17, -24.4]) { m.box(x - 1.2, 8.4, 10.4, x + 1.2, 14.6, 12.4, S.steelDark); m.detail(() => { G.piston(m, [x, 15.8, 15.6], [x, 15.8, standing ? 1 : 5], 0.95); m.cyl(x, 15.8, standing ? 0 : 4, standing ? 1 : 5, 2.2, 1.8, S.steelDark, { n: 8 }); }); }
        // Side plates: folded up while it drives, let down as ramps when it stands
        for (const x of [-14.6, -2.2]) {
            m.push().move(x, 16.4, 12).rotX(standing ? -1.98 : 0.12);
            m.box(-5.4, -0.4, 0, 5.4, 0.5, standing ? 12.6 : 8.4, TEAM, { bevel: 0.2 });
            m.detail(() => { for (const u of [-4.6, 0, 4]) m.box(u, 0.4, 0.3, u + 0.7, 1, 8, S.steelDark); for (let i = 0; i < 4; i++) m.box(-4.8, -0.7, 1.6 + i * 1.8, 4.8, -0.3, 2 + i * 1.8, S.steelDark); for (const u of [-4.4, 3]) m.box(u, -0.8, -0.6, u + 1.4, 0.7, 0.6, S.pipe); });
            m.pop();
            if (!standing) m.detail(() => m.beam([x, 9, 18.4], [x, 15.4, 19.6], 0.4, 0.4, S.pipe));
        }
    });
    // Bow between the belts: radiator, winch, striped bumper
    m.box(20, -7, 8.2, 22, 7, 11.4, NIGHT, { side: FINS });
    m.box(21.4, -8, 6, 23, 8, 7.6, S.hazard);
    small(m, () => { m.rod([22.6, -2.4, 8.8], [22.6, 2.4, 8.8], 1, S.pipe, { n: 7 }); for (const y of [-2.6, 2.6]) m.box(21.6, y - 0.4, 7.4, 23.6, y + 0.4, 10, S.steelDark); });
    m.box(-23, -8.4, 12, 9, 8.4, 13.4, DECK, { top: M.steel('steel:4', { px: 7, py: 7 }) });
    // Cab on the left, behind a band of dark glass
    m.extrude('y', [[9, 12], [19, 12], [21.4, 14.4], [18.4, 20], [9, 20]], -14, -3.4, SHELL, { bevel: 0.9 });
    slope(m, [18.4, 20], [21.4, 14.4], (l) => m.box(l * 0.12, -13, 0, l * 0.84, -4.4, 0.12, NIGHT, { top: PANE }));
    G.visionBlock(m, '-y', 13.6, -14, 17, 5, 2.8);
    m.box(8.6, -14.4, 20, 17.8, -3, 20.8, TEAM, { bevel: 0.4 });
    m.detail(() => m.box(17.8, -13.4, 19.8, 18.8, -4, 20.4, NIGHT, { side: PLASMA }));
    m.detail(() => { G.headlamp(m, 21.6, -11.6, 12.8, 1.1); G.headlamp(m, 21.6, 11.6, 12.8, 1.1); });
    G.beacon(m, 10.4, -5, 20.8, 1);
    aerial(m, 9.6, -12.4, 20.6, 12, { lean: 0.12 });
    // Hopper with walls that lean outwards, a grate over its mouth, and the conveyor up to the furnace
    const walls = [[[7, 0, 21.6], [22, 0, 21.6], [18.6, 2.4, 12], [9.4, 2.4, 12]], [[22, 0, 21.6], [22, 14.4, 21.6], [18.6, 11.6, 12], [18.6, 2.4, 12]], [[22, 14.4, 21.6], [7, 14.4, 21.6], [9.4, 11.6, 12], [18.6, 11.6, 12]], [[7, 14.4, 21.6], [7, 0, 21.6], [9.4, 2.4, 12], [9.4, 11.6, 12]]];
    walls.forEach((w, i) => { const [a, b, c, d] = w, mid = [14, 7.1], out = [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], -3]; m.poly(w, out, i & 1 ? TEAM : PANEL); const inner = (p) => [mid[0] + (p[0] - mid[0]) * 0.94, mid[1] + (p[1] - mid[1]) * 0.94, p[2]]; m.poly([a, b, c, d].map(inner), out.map((v) => -v), RIBS); m.beam([a[0], a[1], 21.8], [b[0], b[1], 21.8], 1, 1, S.steelDark); });
    G.heap(m, 7.6, 0.7, 21.4, 13.7, 19.2, { deep: 5, high: 3, lumps: 24 });
    G.conveyor(m, [9, 5, 17], [-3.4, 3.4, 28.4], 5, { mat: NIGHT });
    // Furnace: iron drum with hoops, lined with bricks, glowing behind a door that stands open on the right
    m.lathe(-6.6, 0, [[7.6, 13.2], [8.2, 14.6], [8.2, 22.6], [6.4, 26], [4.4, 27.4]], S.steelDark, { n: 14, bottom: null, open: true, bands: [BRICKS, NIGHT, NIGHT, S.steel] });
    m.poly(circle(-6.6, 0, 4.4, 14).map(([x, y]) => [x, y, 27.2]), [0, 0, 1], FIRE);
    small(m, () => { for (const z of [15, 18.4, 21.8]) m.lathe(-6.6, 0, [[8.2, z - 0.1], [8.7, z], [8.7, z + 0.8], [8.2, z + 0.9]], S.pipeDark, { n: 14, ...RING }); m.lathe(-6.6, 0, [[4.4, 26.6], [5, 27.2], [5, 28], [4, 28], [4, 27]], S.steel, { n: 14, ...RING }); });
    for (const s of [1, -1]) { m.push().scale(1, s, 1); m.box(-9.4, 7, 14.4, -3.8, 8.8, 20.2, S.steelDark, { bevel: 0.4 }); m.poly([[-8.6, 8.85, 15.2], [-4.6, 8.85, 15.2], [-4.6, 8.85, 19.2], [-8.6, 8.85, 19.2]], [0, 1, 0], FLAME); m.detail(() => { for (const x of [-8, -6.8, -5.6]) m.box(x, 8.8, 15.2, x + 0.4, 9.1, 19.2, S.gun); m.push().move(-9.4, 8.8, 14.4).rotZ(2.2).box(0, 0, 0.4, 5, 0.6, 5.4, S.steel, { bevel: 0.2 }).pop(); }); m.pop(); }
    // Chimney with a band and a cap, blower with a pipe into the furnace
    m.lathe(-17.6, -4.6, [[3.4, 13.4], [2.8, 17], [2.3, 30], [2.3, 30], [2.3, 33], [2.2, 36]], S.steelDark, { n: 10, bottom: null, bands: [BRICKS, S.steelDark, S.steelDark, TEAM, S.steelDark], top: S.dark });
    small(m, () => { m.lathe(-17.6, -4.6, [[2.2, 34.8], [2.9, 35.2], [2.9, 36.4], [1.9, 36.4], [1.9, 35]], S.steel, { n: 10, ...RING }); for (const a of [0.6, 2.7, 4.8]) m.beam([-17.6 + Math.cos(a) * 2.2, -4.6 + Math.sin(a) * 2.2, 29], [-17.6 + Math.cos(a) * 6, -4.6 + Math.sin(a) * 6, 13.6], 0.3, 0.3, S.pipe); });
    m.pipe([[-10.6, -3, 24.4], [-14, -4, 26.4], [-16.4, -4.6, 24.4]], 1.5, S.steel, { n: 7 });
    G.fan(m, '-x', -23.6, 4, 17, 3, { deep: 2, mat: SHELL, struts: 0 });
    m.box(-22.6, 1.4, 13.4, -18, 6.8, 19.8, SHELL, { bevel: 0.6 });
    G.hose(m, [[-18.4, 4, 16], [-16.6, 4.4, 15], [-14.4, 3.4, 15.4]], 0.9, S.copper);
    // Bars that came out of it, stacked crosswise beside the furnace
    small(m, () => { for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - k; i++) m.prism([[-22 + i * 2.4 + k * 1.2, 9.4], [-20 + i * 2.4 + k * 1.2, 9.4], [-20 + i * 2.4 + k * 1.2, 14.2], [-22 + i * 2.4 + k * 1.2, 14.2]], 12.2 + k * 1.3, 13.4 + k * 1.3, INGOT, { taper: 0.84 }); });
    tools(m, 'top', 0, -13.8, 12, ['pick', 'shovel', 'pick', 'sledge'], { gap: 1.5 });
    m.detail(() => K.drums(m, 1.6, -9.8, 13.2, [[0, 0, TEAM], [3.6, 0.6, S.steel]]));
    G.numberPlate(m, '-x', -24.8, 0, 7, 'S-09', { h: 1.6 });
    m.point('chimney', -17.6, -4.6, 36.4);
    places(m, { exhaust: [[-17.6, -4.6, 36.4]], smoke: [[-6.6, 0, 28]], fire: [[-6.6, 0, 28], [-20, 4, 20]], hatch: [[12, -8, 21]], tow: [[22, 5, 6], [22, -5, 6], [-25.6, 0, 6]] });
}
export const crucible = (m) => { m.part('body'); smelter(m, false); };
// Set up on 2 x 2 cells: the smelter in the middle of its yard, ramps down, sorting table under an awning, bags, bars, slag
export function crucibleYard(m) {
    m.group('yard');
    m.prism([[3, 6], [6, 3], [74, 3], [77, 6], [77, 74], [74, 77], [6, 77], [3, 74]], 0, 1, S.apronDark, { taper: 0.985 });
    m.group('body', 0.1);
    m.push().move(41, 40, 1);
    smelter(m, true);
    m.pop();
    K.lamp(m, 8, 10, 1, 20, S.pipeDark, { side: '+x' });
    m.group('camp', 0.55);
    for (const [x, y] of [[50, 66], [70, 66], [50, 75], [70, 75]]) m.rod([x, y, 1], m.damaged && x > 60 ? [x + 4, y + 2, 5] : [x, y, y > 70 ? 12 : 14.4], 0.5, S.pipe, { n: 5 });
    const fallen = m.damaged ? 7 : 0;
    m.poly([[48.6, 65, 14.6], [71.4, 65, 14.6 - fallen], [71.4, 76.4, 11.8 - fallen], [48.6, 76.4, 11.8]], [0, 0.24, 1], M.bands(TEAM, [[0, 3, SHELL], [6, 9, SHELL]]));
    m.box(52, 67.4, 5, 68, 72.6, 5.8, S.timber); m.detail(() => { for (const x of [53, 66]) for (const y of [68, 71.4]) m.box(x, y, 1, x + 0.9, y + 0.9, 5, S.wood); for (let i = 0; i < 9; i++) G.nugget(m, 53.4 + i * 1.6, 68.6 + (i % 3) * 1.4, 5.9, 0.9 + (i % 2) * 0.4, i); });
    K.sandbags(m, [[8, 70], [24, 72]], 1, 2); K.crate(m, 28, 67, 1, 6, 5, 5); K.crate(m, 35, 69, 1, 5, 5, 4);
    m.detail(() => { for (let i = 0; i < 14; i++) G.nugget(m, 62 + Math.cos(i * 2.4) * (2 + i * 0.5), 9 + Math.sin(i * 2.4) * (1.4 + i * 0.24), 1.2 + (i < 5 ? 1.6 : 0), 1.7 - i * 0.05, i, M.paint('soot:4', { kind: 'none' })); });
    K.pallet(m, 12, 6, 1, 10, 7);
    small(m, () => { for (let k = 0; k < 2; k++) for (let i = 0; i < 3 - k; i++) m.prism([[13 + i * 3 + k * 1.4, 7], [15.4 + i * 3 + k * 1.4, 7], [15.4 + i * 3 + k * 1.4, 12.4], [13 + i * 3 + k * 1.4, 12.4]], 2.4 + k * 1.4, 3.7 + k * 1.4, INGOT, { taper: 0.84 }); });
    m.hole(34, 47, 22, 7); m.hole(55, 32, 18, 6);
}
