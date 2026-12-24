// Paris: squares with rows of houses, streets with cafes.
import { europe } from '../town/landmarks.mjs';
import { named } from '../town/kit.mjs';

export const models = named(europe, /^CAPARS(02|0[89]|10|1[34])$/);
