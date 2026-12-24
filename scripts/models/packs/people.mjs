// Soldiers, civilians and what is left of them.
import * as OLD from '../people/looks.mjs';
import * as PEOPLE from '../people/roster.mjs';

export const models = { ...OLD.models, ...PEOPLE.models }, rigs = { ...OLD.rigs, ...PEOPLE.rigs };
