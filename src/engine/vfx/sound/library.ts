import * as energy from "./energyRecordings";
import * as usual from "./recordings";
import * as storms from "./stormRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of the energy weapons are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS, ...energy.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...energy.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + energy.VERSION;
