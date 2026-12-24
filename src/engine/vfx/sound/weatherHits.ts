import type { GroundModel } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import type { Clatter } from "../core/VfxSignals";
import { floorBelow } from "../wreck/pieces/motion";
import type { SingleName } from "./levels";
/** What is struck that high above the ground and any roof did not fall there: a window, a shutter, a bough. */
const ALOFT = 40;
/** World units between a wall and what hangs on it, along both axes of the map. */
const WALL = 60;
const SIDES = [[0, 0], [WALL, 0], [-WALL, 0], [0, WALL], [0, -WALL]] as const;
/**
 * The sound for what the weather breaks or moves. Undefined for pieces that only fall: they sound like their material.
 * @param isIcy Icicles hang from the roofs
 */
export function findWeatherHit({ ground, weather: { gale, hail, whirl } }: VfxContext, { x, y, z, material }: Clatter, isIcy: boolean): SingleName | undefined {
    const isAloft = y - floorBelow(ground, x, y, z) > ALOFT;
    if (material === "glass") {
        const isPane = isAloft && (hail > 0 || !!whirl);
        return isPane ? "glassWindow" : isIcy && !isAloft ? "icicleShatter" : undefined;
    }
    if (material === "wood" && isAloft && (gale > 0 || isIcy || whirl)) {
        return isAtWall(ground, x, z) ? "shutterBang" : "boughBreak";
    }
    return undefined;
}
function isAtWall(ground: GroundModel, x: number, z: number): boolean {
    return SIDES.some(([alongX, alongZ]) => ground.hasRoof(x + alongX, z + alongZ));
}
