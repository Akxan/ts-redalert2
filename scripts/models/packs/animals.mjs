// Animals of land, sea and air, and the blood of everything that dies. Skeletons and gaits in animals/beast.mjs, looks and movements beside it.
import * as birds from '../animals/birds.mjs';
import * as blood from '../animals/blood.mjs';
import * as land from '../animals/land.mjs';
import * as sea from '../animals/sea.mjs';

export const models = { ...land.models, ...sea.models, ...birds.models, ...blood.models };
export const rigs = { ...land.rigs, ...sea.rigs, ...birds.rigs };
