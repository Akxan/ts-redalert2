import type { GroundModel } from "../core/GroundModel";
import { Place } from "./deathPlan";
/** No crater is that deep. Below it a bridge broke. */
export const FALL_HEIGHT = 110;
interface Point {
    x: number;
    y: number;
    z: number;
}
/** Rise along x and z of what something lies on. Bridges are level. */
export function measureSlope(ground: Pick<GroundModel, "groundY" | "slope">, { x, y, z }: Point, slope: { x: number; y: number }): void {
    slope.x = slope.y = 0;
    if (y <= ground.groundY(x, z) + 1) {
        ground.slope(x, z, slope);
    }
}
/** World units from the ground to the middle of a body that lies there. Water has to be deeper than that to lift it. */
export const THICKNESS = 14;
/** Height at which a body comes to rest: on the ground, or on a pool that is deep enough to carry it. */
export function findBed(ground: Pick<GroundModel, "floorY" | "poolDepth">, x: number, z: number, y: number): number {
    return ground.floorY(x, z, y) + Math.max(0, ground.poolDepth(x, z, y) - THICKNESS);
}
/** What is below something that was on the ground or on a bridge a moment ago. */
export function findFooting(ground: GroundModel, { x, y, z }: Point): Place {
    if (y - ground.floorY(x, z, y) > FALL_HEIGHT) {
        return Place.Air;
    }
    return ground.isAwash(x, z, y) ? Place.Water : Place.Ground;
}
