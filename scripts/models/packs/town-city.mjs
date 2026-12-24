// Blocks of any big city.
import { newYork } from '../town/city.mjs';
import { named } from '../town/kit.mjs';

export const models = named(newYork, /^(CITY|CACITY|CASWST)/);
