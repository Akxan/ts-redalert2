import * as usual from "./recordings";
import * as storms from "./stormRecordings";
import * as air from "./air/airRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of moving air are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS, ...air.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...air.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + air.VERSION;
