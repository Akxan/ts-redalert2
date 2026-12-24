// Ground vehicles of the red and of the violet side. The keys are the image names the game looks up, the designs are our own.
import { bulwark } from '../soviet-tanks/bulwark.mjs';
import { fuse, hailer } from '../soviet-tanks/carriers.mjs';
import { CHRYSALIS_LIES, chrysalis } from '../soviet-tanks/chrysalis.mjs';
import { tick, tickClips, tickLies } from '../soviet-tanks/drones.mjs';
import { adder } from '../soviet-tanks/adder.mjs';
import { arcwright } from '../soviet-tanks/arcwright.mjs';
import { lodestone, orrery, puffball } from '../soviet-tanks/energy.mjs';
import { FOREMAN_LIES, foreman } from '../soviet-tanks/foreman.mjs';
import { LAUNCHER_LIES, launcher, rocketInFlight } from '../soviet-tanks/launcher.mjs';
import { miner } from '../soviet-tanks/miner.mjs';
import { rhino } from '../soviet-tanks/rhino.mjs';
import { burrower, crucible, crucibleYard } from '../soviet-tanks/works.mjs';
import { vehicle as real } from '../lib/wreck.mjs';
import { vehicle } from '../soviet-tanks/states.mjs';
import { thresher } from '../soviet-tanks/thresher.mjs';
import { wrecks } from '../soviet-tanks/wrecks.mjs';

const MINER_HIT = [[8.6, -12.6, 17, 3.2], [8, 13.4, 13.6, 3]];

// Wheels that hang on no other part and go down with the hull
const sunk = (names, at, lean) => Object.fromEntries(names.map((name) => [name, { at, turn: [lean, 0, 0] }]));

export const models = {
    HTNK: real(rhino, { wreck: { body: { at: [0, 0.8, -1.45], turn: [0.14, 0.01, 0] }, sprocketL: { at: [0, 0.2, -2.9], turn: [0.14, 0, 0] }, idlerL: { at: [0, 0.2, -2.9], turn: [0.14, 0, 0] }, turret: { at: [-1.8, 2.2, 1], turn: [-0.1, 0.075, 0.52] }, barrel: { turn: [0, 0.1, 0] } } }),
    MTNK: real(bulwark, { wreck: { body: { at: [0, 0, -0.45], turn: [0.032, 0, 0] }, ...sunk(['sprocketL', 'idlerL', 'rollerL0', 'rollerL1'], [0, 0, -0.9], 0.032), turret: { at: [-1.6, -1.4, 0.7], turn: [0.05, 0.05, -0.32] }, barrel: { turn: [0, 0.1, 0] } } }),
    LTNK: real(adder, { wreck: { body: { at: [0, 0, -0.45], turn: [-0.042, 0, 0] }, ...sunk(['sprocketR', 'idlerR'], [0, 0, -0.9], -0.042), turret: { at: [0.5, -0.9, 0.35], turn: [0.02, -0.03, -0.42] }, barrel: { turn: [0, 0.14, 0] } } }),
    YTNK: real(thresher),
    TTNK: real(arcwright, { wreck: { body: { at: [0, 0, -0.45], turn: [-0.042, 0, 0] }, ...sunk(['sprocketR', 'idlerR'], [0, 0, -0.9], -0.042), turret: { at: [-1.1, 0.9, 0.5], turn: [-0.03, 0.035, 0.35] }, barrel: { turn: [0, 0.44, 0] } } }),
    TELE: vehicle(lodestone, [[12, 6.4, 15.6, 3.2], [-17.6, -5.6, 14.6, 3.6], [-1, -10, 9.4, 3]], { lies: { barrel: { turn: [0, 0.14, 0] } } }),
    MIND: vehicle(orrery, [[10, 14.6, 14.4, 3.8], [-17, -14, 14.4, 4], [17.4, 4.4, 16.4, 3]], { lies: { ring0: { at: [2, 0, -8], turn: [0.24, 0.1, 0] }, ring1: { at: [-1, 5, -4], turn: [0.7, 0.5, 0] }, ring2: { at: [1, -3, -2], turn: [1, 0.6, 0.4] } } }),
    CAOS: vehicle(puffball, [[1, -5, 8.4, 2], [-6.6, -10, 8.6, 2.6]], { lies: { body: { at: [0, 0, -2.6], turn: [0.24, 0.12, 0] } } }),
    HTK: vehicle(hailer, [[4, 7.6, 12, 3.2], [-15.6, -11.8, 12, 3.2], [13.6, 2, 14.2, 2.8]], { lies: { barrel: { turn: [0, 0.2, 0] } } }),
    V3: real((m) => launcher(m), { budget: 'tank', wreck: LAUNCHER_LIES }),
    V3WO: real((m) => launcher(m, false), { budget: 'tank', wreck: LAUNCHER_LIES }),
    DTRUCK: vehicle(fuse, [[4.6, 7.4, 12.4, 3], [14, -2.4, 13.4, 2.8], [-7.6, -5.4, 16.4, 3.2]]),
    HARV: real((m) => miner(m), { wreck: { body: { at: [0, 0, -0.45], turn: [0.038, 0, 0] }, ...sunk(['sprocketL', 'idlerL', 'rollerL0', 'rollerL1'], [0, 0, -0.9], 0.038), cutter: { at: [0.3, 0, 0.3], turn: [-0.038, 0, 0.05] }, turret: { at: [-0.5, 0.7, -0.1], turn: [0.05, 0.09, 0.9] }, barrel: { turn: [0, 0.3, 0] }, load: { at: [0, 0, -3.4], turn: [0, 0.05, 0] } } }),
    HORV: vehicle((m) => burrower(m, true), MINER_HIT),
    SMCV: real(foreman, { wreck: FOREMAN_LIES }),
    PCV: real(chrysalis, { wreck: CHRYSALIS_LIES }),
    SMIN: vehicle(crucible, [[14, -14, 16, 3.4], [15.4, 13.4, 17, 3.4], [-8, -7.4, 21, 3.4]]),
    YAREFN: { kind: 'building', foundation: [2, 2], states: ['damaged'], build: crucibleYard },
    DRON: vehicle(tick, [[1.4, 4.8, 8.6, 1.9], [-4.2, -2, 9, 1.8]], { clips: tickClips, lies: tickLies }),
    V3ROCKET: { kind: 'projectile', real: true, build: rocketInFlight },
    ...wrecks,
};
