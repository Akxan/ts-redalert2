import * as usual from "./recordings";
import * as storms from "./stormRecordings";
import * as banks from "./bankRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of the banks are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...banks.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + banks.VERSION;
