// Ground vehicles of the red and of the violet side. The keys are the image names the game looks up, the designs are our own.
import { fuse, hailer } from '../soviet-tanks/carriers.mjs';
import { tick, tickClips, tickLies } from '../soviet-tanks/drones.mjs';
import { arcwright, lodestone, orrery, puffball } from '../soviet-tanks/energy.mjs';
import { adder, bulwark, thresher } from '../soviet-tanks/heavies.mjs';
import { LAUNCHER_LIES, launcher, rocketInFlight } from '../soviet-tanks/launcher.mjs';
import { rhino } from '../soviet-tanks/rhino.mjs';
import { burrower, chrysalis, crucible, crucibleYard, foreman } from '../soviet-tanks/works.mjs';
import { vehicle as real } from '../lib/wreck.mjs';
import { vehicle } from '../soviet-tanks/states.mjs';
import { wrecks } from '../soviet-tanks/wrecks.mjs';

const MINER_HIT = [[8.6, -12.6, 17, 3.2], [8, 13.4, 13.6, 3]];

export const models = {
    HTNK: real(rhino, { wreck: { body: { at: [0, 0.8, -1.45], turn: [0.14, 0.01, 0] }, sprocketL: { at: [0, 0.2, -2.9], turn: [0.14, 0, 0] }, idlerL: { at: [0, 0.2, -2.9], turn: [0.14, 0, 0] }, turret: { at: [-1.8, 2.2, 1], turn: [-0.1, 0.075, 0.52] }, barrel: { turn: [0, 0.1, 0] } } }),
    MTNK: vehicle(bulwark, [[3, 16.8, 13.4, 3.8], [-16, -13, 16, 3.8], [18.6, 3.6, 10.6, 3], [-7, -11.8, 21, 3, 'turret']]),
    LTNK: vehicle(adder, [[11.6, 2.6, 7.8, 2.6], [-10, -7.6, 10.8, 3], [-1, -5, 15.6, 2.6, 'barrel']]),
    YTNK: vehicle(thresher, [[-8.6, 13, 13, 3.2], [13, -3.4, 9.2, 2.8], [6, -13, 9.4, 2.8], [-2, 3.6, 18.6, 2.6, 'turret']]),
    TTNK: vehicle(arcwright, [[9, 13, 9.6, 3], [-14, -5.4, 14.6, 3.6], [14, 3.4, 9.4, 2.6], [-1, -7.4, 17, 2.8, 'turret']]),
    TELE: vehicle(lodestone, [[12, 6.4, 15.6, 3.2], [-17.6, -5.6, 14.6, 3.6], [-1, -10, 9.4, 3]], { lies: { barrel: { turn: [0, 0.14, 0] } } }),
    MIND: vehicle(orrery, [[10, 14.6, 14.4, 3.8], [-17, -14, 14.4, 4], [17.4, 4.4, 16.4, 3]], { lies: { ring0: { at: [2, 0, -8], turn: [0.24, 0.1, 0] }, ring1: { at: [-1, 5, -4], turn: [0.7, 0.5, 0] }, ring2: { at: [1, -3, -2], turn: [1, 0.6, 0.4] } } }),
    CAOS: vehicle(puffball, [[1, -5, 8.4, 2], [-6.6, -10, 8.6, 2.6]], { lies: { body: { at: [0, 0, -2.6], turn: [0.24, 0.12, 0] } } }),
    HTK: vehicle(hailer, [[4, 7.6, 12, 3.2], [-15.6, -11.8, 12, 3.2], [13.6, 2, 14.2, 2.8]], { lies: { barrel: { turn: [0, 0.2, 0] } } }),
    V3: real((m) => launcher(m), { budget: 'tank', wreck: LAUNCHER_LIES }),
    V3WO: real((m) => launcher(m, false), { budget: 'tank', wreck: LAUNCHER_LIES }),
    DTRUCK: vehicle(fuse, [[4.6, 7.4, 12.4, 3], [14, -2.4, 13.4, 2.8], [-7.6, -5.4, 16.4, 3.2]]),
    HARV: vehicle((m) => burrower(m), [[-13, 13, 18, 4], [3, -14.6, 9, 3], ...MINER_HIT]),
    HORV: vehicle((m) => burrower(m, true), MINER_HIT),
    SMCV: vehicle(foreman, [[20, 10.8, 14.4, 3.6], [-1, -10, 16, 4], [24.8, -4, 11, 3]], { lies: { crane: { turn: [0.1, 0, 0.3] }, mixer: { turn: [0.3, 0.08, 0.06] } } }),
    PCV: vehicle(chrysalis, [[13, 9, 15, 3], [-9, -9, 21, 4], [-6, 17, 10.4, 3.4]], { lies: { crane: { turn: [0.3, 0, -0.14] } } }),
    SMIN: vehicle(crucible, [[14, -14, 16, 3.4], [15.4, 13.4, 17, 3.4], [-8, -7.4, 21, 3.4]]),
    YAREFN: { kind: 'building', foundation: [2, 2], states: ['damaged'], build: crucibleYard },
    DRON: vehicle(tick, [[1.4, 4.8, 8.6, 1.9], [-4.2, -2, 9, 1.8]], { clips: tickClips, lies: tickLies }),
    V3ROCKET: { kind: 'projectile', real: true, build: rocketInFlight },
    ...wrecks,
};
