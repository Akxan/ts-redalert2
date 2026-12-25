// Structures and defences of the Soviet side, and the devices of Yuri. The walls stand in packs/walls.mjs.
import { NACLON, NARADR, NATECH } from '../soviet/base.mjs';
import { barracks } from '../soviet/barracks.mjs';
import { NABNKR, NAFLAK, NAGATE_A, NAGATE_B, NALASR, NATSLA } from '../soviet/defence.mjs';
import { NADEPT, NAINDP } from '../soviet/industry.mjs';
import { NANRCT } from '../soviet/power.mjs';
import { powerplant } from '../soviet/powerplant.mjs';
import { refinery } from '../soviet/refinery.mjs';
import { scaffold } from '../soviet/scaffold.mjs';
import { NAYARD } from '../soviet/sea.mjs';
import { NAIRON, NAMISL, NAPSIS, NAPSYA, NAPSYB } from '../soviet/super.mjs';
import { warFactory } from '../soviet/warfactory.mjs';
import { NACNST } from '../soviet/yard.mjs';

const structure = (w, h, build) => ({ kind: 'building', foundation: [w, h], states: ['damaged'], build });
export const models = {
    NACNST: structure(4, 4, NACNST),
    NAPOWR: powerplant,
    NANRCT: structure(4, 4, NANRCT),
    NAREFN: refinery,
    NAWEAP: warFactory,
    NADEPT: structure(4, 3, NADEPT),
    NAHAND: barracks,
    NARADR: structure(2, 2, NARADR),
    NAYARD: structure(4, 4, NAYARD),
    NATECH: structure(3, 3, NATECH),
    NACLON: structure(2, 2, NACLON),
    NAPSIS: structure(2, 2, NAPSIS),
    NAPSYB: structure(2, 2, NAPSYB),
    NAPSYA: structure(4, 4, NAPSYA),
    NAINDP: structure(4, 3, NAINDP),
    NAIRON: structure(3, 3, NAIRON),
    NAMISL: structure(3, 3, NAMISL),
    NATSLA: structure(1, 1, NATSLA),
    NALASR: structure(1, 1, NALASR),
    NAFLAK: structure(1, 1, NAFLAK),
    NABNKR: structure(2, 2, NABNKR),
    NAGATE_A: structure(3, 1, NAGATE_A),
    NAGATE_B: structure(1, 3, NAGATE_B),
    // Stand around a structure during its construction.
    ...Object.fromEntries([[1, 1], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4], [5, 3]].map(([w, d]) => [`SCAFFOLD_${w}x${d}`, { kind: 'building', foundation: [w, d], build: scaffold(w, d) }])),
};
