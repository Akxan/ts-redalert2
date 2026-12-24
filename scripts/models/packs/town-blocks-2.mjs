// Houses of the town for footprints of 4 and 5 cells, stand-ins for buildings of maps that nobody has modelled.
import { houses } from '../town/houses.mjs';
import { named } from '../town/kit.mjs';

export const models = named(houses, /^HOUSE_[45]x\d_2$/);
