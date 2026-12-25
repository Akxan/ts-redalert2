// Houses of the town for footprints up to 3 cells wide, stand-ins for buildings of maps that nobody has modelled.
import { houses } from '../town/houses.mjs';
import { named } from '../town/kit.mjs';

export const models = named(houses, /^HOUSE_[1-3]x\d_2$/);
