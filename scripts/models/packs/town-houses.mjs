// Houses of the village for every footprint, stand-ins for buildings of maps that nobody has modelled.
import { cottage } from '../town/house1.mjs';
import { houses } from '../town/houses.mjs';
import { named } from '../town/kit.mjs';

export const models = { ...named(houses, /_1$/), HOUSE_2x2_1: cottage };
