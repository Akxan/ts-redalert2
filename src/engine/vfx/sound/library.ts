import * as usual from "./recordings";
import * as storms from "./stormRecordings";
import * as bodies from "./bodyRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather and of bodies are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...bodies.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + bodies.VERSION;
