// Show sheets of the vehicle kit (lib/gear.mjs). Only for looking at it, never part of the game:
//   node scripts/models/preview.mjs --fresh --pack _gear --model RUNNING --yaw 30 --zoom 4 --out x.png
import { G, M, S, bore, onto, upon } from '../lib/gear.mjs';

const plate = (m, w, d) => { m.part('body'); m.box(-w / 2, -d / 2, -1, w / 2, d / 2, 0, S.armour, { bevel: 0.2 }); };
const sheet = (w, d, fn, z = 3) => ({ kind: 'vehicle', real: true, build: (m) => { m.push().move(0, 0, z); plate(m, w, d); fn(m); m.pop(); } });

export const models = {
    RUNNING: { kind: 'vehicle', real: true, build(m) { m.part('body'); m.box(-22, -8, 4, 20, 8, 10, S.armour, { bevel: 0.3 }); G.track(m, { x0: -24.8, x1: 24.4, y: 10.56, w: 4.64, h: 9, wheels: 5, r: 3.24, teeth: 13, lift: [0.5, 0.2] }); } },
    ROLLERS: { kind: 'vehicle', real: true, build(m) { m.part('body'); m.box(-22, -8, 4, 22, 8, 10, S.armour, { bevel: 0.3 }); G.track(m, { x0: -26, x1: 26, y: 11, w: 4.8, h: 9.6, wheels: 6, r: 2.5, returns: 3, dish: 'holes', covered: false }); } },
    AXLES: { kind: 'vehicle', real: true, build(m) { m.part('body'); for (const s of [-1, 1]) m.box(-24, s * 3.4 - 0.4, 6.4, 22, s * 3.4 + 0.4, 8, S.fitting); G.wheels(m, [{ x: 16, steer: true }, { x: -8, twin: true }, { x: -18, twin: true }], { y: 7.6, r: 4.6, w: 2.4, drive: [8, 6] }); m.push().move(4, 9, 0); G.wheels(m, [{ x: 0 }], { y: 6, r: 2.52, w: 1.6, name: 'car', dish: 'spokes', spring: 'coil' }); m.pop(); } },
    HATCHES: sheet(34, 22, (m) => {
        G.hatch(m, -11, -5, 0, 2.4, { name: 'hatch0' }); G.hatch(m, -11, 5, 0, [4.4, 5.6], { name: 'hatch1', inside: 'ladder' }); G.hatch(m, -4, 5, 0, 2.2); G.cupola(m, -2.6, -5, 0, 2.4, { name: 'hatch2' });
        G.engineGrille(m, 2, 1, 8, 9, 0); G.fanGrille(m, 6, -5, 0, 2.6); for (const [i, y] of [-0.6, 0, 0.6].entries()) G.periscope(m, 11, i * 2.4 - 2.4, 0, y); G.sight(m, 14, 5, 0); G.eye(m, 13, -5, 0); G.handle(m, [14, -8, 0], [14, -5.6, 0]); G.aerial(m, -15, 9, 0);
        m.both(() => G.headlamp(m, 17, 7, 1.6)); G.towHook(m, 17, 0, -0.4); G.tailLamp(m, -17, 6, -0.4); G.numberPlate(m, '+x', 17, 3.6, -0.4);
    }),
    LOADS: sheet(36, 24, (m) => {
        G.fuelDrum(m, [-14, -10, 2.5], [-14, -3, 2.5]); G.jerrycan(m, -14, 3, 0); G.jerrycan(m, -14, 5, 0, 0.2); G.stowage(m, -10, -10, 0, -2, -7, 2.6, { side: '-y', lids: 2 }); G.tarpaulin(m, [-10, -5, 1], [-2, -5, 1]); G.woodenBox(m, -10, -3, 0, -4, -0.6, 2);
        G.tools(m, 'top', -10, 10, 0, ['shovel', 'axe', 'pick', 'bar', 'sledge', 'jack', 'saw', 'extinguisher'], { gap: 1.3 }); G.towCable(m, [[2, 9, 0.14], [6, 9.5, 0.14], [10, 7, 0.14], [14, 9, 0.14]], { clamps: 3 }); G.spareLinks(m, 'top', 2, 5, 0, 5);
        G.smokeLaunchers(m, 4, -8, 1.2, { yaw: -0.4 }); G.smokeLaunchers(m, 12, -8, 1.2, { yaw: 0.2, caps: false, rows: 2 }); G.exhaust(m, [[14, 0, 0], [14, 0, 5], [13, 0, 6.4]]); G.beacon(m, 8, -4, 0); G.stowage(m, 4, -4, 0, 6, 0, 3); G.towHook(m, 18, 0, -0.4, { shackle: true });
    }),
    GUNS: { kind: 'vehicle', real: true, build(m) { m.part('body'); m.box(-14, -9, 0, 2, 9, 9, S.armour, { bevel: 0.4 }); m.part('barrel', { pivot: [0, 0, 6] }); G.mantlet(m, 4, 0, 6, { canvas: 1.6 }); G.gunBarrel(m, 4, 34, 0, 6, 0.64, { recoil: true, sleeve: 0.4 }); m.part('body'); m.part('gun2', { pivot: [0, 6, 3] }); G.gunBarrel(m, 2, 22, 6.4, 3, 0.5, { evacuator: 0, brake: 'double' }); m.part('body'); G.machineGun(m, -5, -5, 9); G.machineGun(m, -5, 5, 9, { l: 9, yaw: 0.6, ring: 0 }); G.travelLock(m, -12, 0, 9, { down: false }); } },
    MINING: { kind: 'vehicle', real: true, build(m) { m.part('body'); m.box(-12, -10, 3, 6, 10, 5, S.armour); G.cuttingDrum(m, { x: 12, z: 4.6, y0: -13, y1: 13 }); G.conveyor(m, [-10, 0, 6], [4, 0, 9]); m.both(() => { G.piston(m, [-2, 8, 6], [9, 11, 6]); G.hose(m, [[-2, 9, 6.4], [2, 9.6, 8], [6, 10.6, 7]], 0.16, S.hose, { fittings: true }); }); G.heap(m, -26, -8, -13, 8, 4); m.box(-26.4, -8.4, 0.4, -12.6, 8.4, 5, S.armour, { open: true, bottom: null }); } },
    CAB: sheet(30, 24, (m) => { G.seat(m, -6, -4, 0); G.steeringWheel(m, -1.6, -4, 4.4); G.dashboard(m, 1, 0, 2.6, { w: 14 }); G.lever(m, -3, 0, 0); G.mirror(m, 4, 10, 5); G.ladder(m, '+y', -10, 9, 0); m.box(-12, 5, 0, -8, 9, 9, S.armour); m.box(6, -9, 0, 7, 9, 8, S.armour); G.wiper(m, '+x', 7, 0, 3); G.door(m, '+y', 0, 7, 0.4, 11, 11, { window: [6, 10.4] }); G.step(m, '+x', 7, 6, 2); G.visionBlock(m, '+x', 7, -5, 5); G.marking(m, '+x', 7, 4.6, 5.6, 3); G.marking(m, 'top', -11, -8, 0, 3, { text: 'A-307' }); }),
};
