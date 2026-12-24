// Structures, defences and walls of the Allies.
import { barracks } from '../allied/barracks.mjs';
import { constructionYard, powerPlant } from '../allied/base.mjs';
import { gapGenerator, grandCannon, lampPost, patriot, pillbox, prismTower } from '../allied/defence.mjs';
import { orePurifier, refinery, serviceDepot, warFactory } from '../allied/industry.mjs';
import { airfield, navalYard, radarStation } from '../allied/ports.mjs';
import { battleLab, chronosphere, robotControl, uplink, weatherControl } from '../allied/science.mjs';
import { gate, walls } from '../allied/walls.mjs';

const structure = (w, h, build) => ({ kind: 'building', foundation: [w, h], states: ['damaged'], build });

export const models = {
    GACNST: structure(4, 4, constructionYard),
    GAPOWR: structure(2, 2, powerPlant),
    GAPILE: barracks,
    GAREFN: structure(4, 3, refinery),
    GAWEAP: structure(5, 3, warFactory),
    GAOREP: structure(3, 3, orePurifier),
    GADEPT: structure(3, 3, serviceDepot),
    GAAIRC: structure(3, 2, airfield),
    GARADR: structure(2, 2, radarStation),
    GAYARD: structure(4, 4, navalYard),
    GATECH: structure(3, 2, battleLab),
    GASPST: structure(2, 2, uplink),
    GAROBO: structure(2, 2, robotControl),
    GAWETH: structure(3, 3, weatherControl),
    GACSPH: structure(4, 3, chronosphere),
    GAPILL: structure(1, 1, pillbox),
    GAPRIS: structure(1, 1, prismTower),
    NASAM: structure(1, 1, patriot),
    GTGCAN: structure(2, 2, grandCannon),
    GAGAP: structure(1, 1, gapGenerator),
    GALITE: { kind: 'prop', foundation: [1, 1], states: ['damaged'], build: lampPost },
    GAGATE_A: structure(3, 1, gate),
    ...walls,
};
