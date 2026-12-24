import * as usual from "./recordings";
import * as storms from "./stormRecordings";
import * as radiation from "./radiationRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of radiation are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS, ...radiation.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...radiation.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + radiation.VERSION;
