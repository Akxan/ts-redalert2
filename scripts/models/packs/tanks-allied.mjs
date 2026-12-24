// Ground vehicles of the Allies. The keys are the image names the game looks up, the designs are our own.
import { TANKS } from '../vehicles-allied/tanks.mjs';
import { badger } from '../vehicles-allied/badger.mjs';
import { HOMESTEADER_LIES, homesteader } from '../vehicles-allied/homesteader.mjs';
import { prospector } from '../vehicles-allied/prospector.mjs';
import { terrier } from '../vehicles-allied/terrier.mjs';
import { vehicle } from '../lib/wreck.mjs';

// The left front crawler of the miner has lost its belt, the corner above it has gone down.
const MINER_LIES = { body: { at: [0, 0, -0.2], turn: [0.018, 0.013, 0] }, scoop: { turn: [0, -0.045, 0] } };

// The infantry vehicle stands on the bare wheels of its left side; its four turrets take turns.
const TURRET_LIES = { turn: [0.03, -0.03, 0.5] }, CARRIER_LIES = { body: { at: [0, 0, -0.45], turn: [0.052, 0.01, 0] }, sprocketL: { at: [0, 0, -0.9] }, idlerL: { at: [0, 0, -0.9] }, turret: TURRET_LIES, turret1: TURRET_LIES, turret2: TURRET_LIES, turret3: TURRET_LIES };

export const models = {
    ...TANKS,
    GTNK: vehicle(badger, { wreck: { body: { at: [0, 0, -1.9], turn: [-0.13, 0.01, 0] }, sprocketR: { at: [0, 0, -2.9] }, idlerR: { at: [0, 0, -2.8] }, turret: { at: [-1.4, 1.8, 0.7], turn: [0.15, 0.06, -0.42] }, barrel: { turn: [0, 0.07, 0] } } }),
    CMIN: vehicle(prospector(), { wreck: MINER_LIES }),
    CMON: vehicle(prospector({ tip: 0.42, gate: 0.8 }), { wreck: MINER_LIES }),
    // Of its four turrets only one is there at a time
    FV: vehicle(terrier, { budget: 'tank', wreck: CARRIER_LIES }),
    MCV: vehicle(homesteader, { wreck: HOMESTEADER_LIES }),
};
