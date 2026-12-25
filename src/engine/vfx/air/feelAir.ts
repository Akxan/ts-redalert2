import type { VfxContext } from "../core/VfxContext";
import type { Flow } from "./AirField";
/** What lies in the wall of a tornado feels more than the wind that is measured around it: air comes in jerks there. */
const WHIRL_FORCE = 0.75;
/**
 * The air that something loose feels which lies on the ground or flies not far above it: the whole field, and with the full force
 * of a tornado. Writes to `flow`.
 */
export function feelAir({ air, weather: { whirl } }: VfxContext, x: number, y: number, z: number, flow: Flow): Flow {
    air.at(x, y, z, flow);
    if (whirl) {
        const near = Math.max(0, 1 - Math.hypot(x - whirl.x, z - whirl.z) / whirl.radius) * whirl.strength;
        const force = 1 + WHIRL_FORCE * Math.min(1, near * 1.6);
        flow.x *= force;
        flow.y *= force;
        flow.z *= force;
    }
    return flow;
}
/**
 * The front of an explosion is a wall of pressure before it is a wind: next to the fireball it pushes so much harder on whatever
 * stands in its way than air of the same speed does, which streams around it.
 */
const WALL = 4;
/** 1, and more in the front of an explosion: what the push of the air has to be multiplied with. */
export function feelPressure({ air }: VfxContext, x: number, y: number, z: number): number {
    return 1 + WALL * air.shockAt(x, y, z);
}
