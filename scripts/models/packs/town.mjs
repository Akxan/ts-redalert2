// Villages and farms: houses with porches and gardens, barns, silos, church, well, camp.
import { CAHSE01 } from '../town/homes/cahse01.mjs';
import { CAHSE02 } from '../town/homes/cahse02.mjs';
import { CAHSE04 } from '../town/homes/cahse04.mjs';
import { CAHSE05 } from '../town/homes/cahse05.mjs';
import { CAHSE06 } from '../town/homes/cahse06.mjs';
import { village } from '../town/village.mjs';

export const models = { ...village, CAHSE01, CAHSE02, CAHSE04, CAHSE05, CAHSE06 };
