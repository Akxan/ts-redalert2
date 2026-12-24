// Ground vehicles of the Allies. The keys are the image names the game looks up, the designs are our own.
import { CARRIERS } from '../vehicles-allied/carriers.mjs';
import { TANKS } from '../vehicles-allied/tanks.mjs';
import { badger } from '../vehicles-allied/badger.mjs';
import { vehicle } from '../lib/wreck.mjs';

export const models = {
    ...TANKS, ...CARRIERS,
    GTNK: vehicle(badger, { wreck: { body: { at: [0, 0, -1.9], turn: [-0.13, 0.01, 0] }, sprocketR: { at: [0, 0, -2.9] }, idlerR: { at: [0, 0, -2.8] }, turret: { at: [-1.4, 1.8, 0.7], turn: [0.15, 0.06, -0.42] }, barrel: { turn: [0, 0.07, 0] } } }),
};
