import * as energy from "./energyRecordings";
import * as iron from "./ironRecordings";
import * as hits from "./hits/hitRecordings";
import * as usual from "./recordings";
import * as rock from "./rock/rockRecordings";
import * as ore from "./ore/oreRecordings";
import * as storms from "./stormRecordings";
import * as banks from "./bankRecordings";
import * as radiation from "./radiationRecordings";
import * as bodies from "./bodyRecordings";
import * as volt from "./voltRecordings";
import * as air from "./air/airRecordings";
import * as horde from "./horde/hordeRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather, of hits, of the banks, of radiation, of the iron curtain, of the energy weapons, of bodies, of breaking rock, of electricity in water, of moving air, of the dead who walk again and of ore are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS, ...hits.LOOPS, ...radiation.LOOPS, ...iron.LOOPS, ...energy.LOOPS, ...ore.LOOPS, ...air.LOOPS, ...horde.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...hits.SINGLES, ...banks.SINGLES, ...radiation.SINGLES, ...iron.SINGLES, ...energy.SINGLES, ...bodies.SINGLES, ...rock.SINGLES, ...volt.SINGLES, ...ore.SINGLES, ...air.SINGLES, ...horde.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + hits.VERSION + banks.VERSION + radiation.VERSION + iron.VERSION + energy.VERSION + bodies.VERSION + rock.VERSION + volt.VERSION + ore.VERSION + air.VERSION + horde.VERSION;
