// Rigs of people: one skeleton, and for every way to hold things the clips that it needs.
import { HUMAN } from '../lib/human.mjs';
import { LAND_MOVES } from './clips.mjs';
import { DEATHS } from './deaths.mjs';
import { DUG_IN_MOVES } from './dugin.mjs';
import { GESTURES } from './gestures.mjs';
import { SKY_MOVES } from './sky.mjs';
import { WATER_MOVES } from './water.mjs';

const { Die1_2, Die1_3, Die2_2, ...ONE_DEATH_EACH } = DEATHS;
const IDLE = { Idle1: (h) => GESTURES[h.idle[0]](h), Idle2: (h) => GESTURES[h.idle[1]](h) }, { Paradrop, ...AT_HOME } = LAND_MOVES;
/** Families of clips: civilians, soldiers, soldiers with more ways to die; what else a soldier can do. */
export const CIVIL = { ...AT_HOME, ...IDLE, ...ONE_DEATH_EACH }, LAND = { ...CIVIL, Paradrop }, WAR = { ...LAND, Die1_2, Die1_3, Die2_2 };
export { DUG_IN_MOVES as DUG_IN, SKY_MOVES as SKY, WATER_MOVES as WATER };

/** The clips of a stance as [options, pose(t, i)]. */
export const movesOf = (stance, ...families) => Object.fromEntries(Object.entries(Object.assign({}, ...families)).map(([name, make]) => [name, (stance.moves?.[name] ?? make)(stance)]));
export const rigOf = (stance, ...families) => ({
    parts: HUMAN.parts,
    clips: Object.fromEntries(Object.entries(movesOf(stance, ...families)).map(([name, [options, pose]]) => [name, HUMAN.clip({ ...options, size: stance.size, broad: stance.broad, ends: stance.ends, elbow: stance.elbow }, pose)])),
});
