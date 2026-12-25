import { Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
/** What something falls on or into. `hard`: asphalt, concrete, roofs and walls. `ice`: a pool that has frozen. */
export type Bed = "hard" | "rock" | "soil" | "sand" | "snow" | "mud" | "water" | "ice";
/** World units that a place may lie above what it belongs to. */
const NEAR = 20;
/** The same limits as in `GroundMatter`, so that one hears what one sees fly up: depth of water, share of mud and depth of snow. */
const POOL = 3;
const MUDDY = 0.3;
const COVERED = 0.3;
const FROZEN = 0.3;
/** @param surface What it touches there, that of the ground below if left out */
export function getBed({ ground, terrain }: Pick<VfxContext, "ground" | "terrain">, x: number, y: number, z: number, surface?: Surface): Bed {
    const floor = ground.floorY(x, z, y + NEAR);
    const on = surface ?? ground.surfaceAt(x, z, floor);
    if (on === Surface.Water || (surface === undefined && ground.isAwash(x, z, floor))) {
        return "water";
    }
    // A wall, a roof or a bridge above the puddles, the mud and the snow of the ground.
    const isRaised = y > floor + NEAR || floor > ground.groundY(x, z) + 1;
    if (!isRaised && terrain.iceAt(x, z) > FROZEN) {
        return "ice";
    }
    if (!isRaised && terrain.waterAt(x, z) > POOL) {
        return "water";
    }
    const isOpen = on === Surface.Grass || on === Surface.Soil || on === Surface.Snow;
    if (!isRaised && isOpen && terrain.mudAt(x, z) > MUDDY) {
        return "mud";
    }
    if (on === Surface.Snow || (!isRaised && terrain.snowAt(x, z) > COVERED)) {
        return "snow";
    }
    return on === Surface.Sand ? "sand" : on === Surface.Hard ? "hard" : on === Surface.Rock ? "rock" : "soil";
}
