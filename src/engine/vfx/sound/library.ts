import * as usual from "./recordings";
import * as rock from "./rock/rockRecordings";
import * as storms from "./stormRecordings";
export type { Take } from "./recordings";
/** All recordings. Those of the rarer weather are packed by themselves, each table can be renewed alone. */
export const LOOPS = { ...usual.LOOPS, ...storms.LOOPS };
export const SINGLES = { ...usual.SINGLES, ...storms.SINGLES, ...rock.SINGLES };
/** Changes with every new recording. */
export const VERSION = usual.VERSION + storms.VERSION + rock.VERSION;
