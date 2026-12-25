import type { LoadedModel } from './ModelLibrary';
import { yardOf } from './yard';
/** World units that mud of 1 covers, the most of `Figure.mud`, and how much more of it than on a tank gets on the wall of a house. */
const MUD_HEIGHT = 46;
export const MOST_MUD = 2.6;
const ON_WALLS = 2;
/** Dirt from which on it has come up over the edge of a yard. */
const OVER_THE_EDGE = 0.06;
/**
 * Mud on a house. Its walls stand on a yard, and that is where the earth comes from: counted from the ground, the yard would hide all of it.
 * @param dirt 0 to 1
 */
export function getMudOnHouse(model: LoadedModel, dirt: number): number {
    return dirt > 0 ? Math.min(MOST_MUD, dirt * ON_WALLS + yardOf(model) / MUD_HEIGHT * Math.min(1, dirt / OVER_THE_EDGE)) : 0;
}
