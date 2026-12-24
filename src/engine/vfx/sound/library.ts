import * as iron from "./ironRecordings";
import * as usual from "./recordings";
import * as storms from "./stormRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of the iron curtain are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS, ...iron.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...iron.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + iron.VERSION;
