// Monuments of Washington, the Pentagon, tents of the army.
import { washington } from '../town/landmarks.mjs';
import { named } from '../town/kit.mjs';

export const models = named(washington, /^CA(WASH1[3-9]|WSH|WA2|COLO|ARMY)/);
