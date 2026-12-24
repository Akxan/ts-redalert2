import * as usual from "./recordings";
import * as ore from "./ore/oreRecordings";
import * as storms from "./stormRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of ore are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS, ...ore.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...ore.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + ore.VERSION;
