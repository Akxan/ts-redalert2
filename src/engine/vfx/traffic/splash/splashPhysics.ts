import { GRAVITY } from "@/engine/view3d/things/proportions";
/** World units per second of a tank at full speed. */
const FULL_SPEED = 700;
const TOP_SPEED = 1.3;
/** Water of this depth in world units is as good as any deeper one for a wheel or a track. */
const FILLING = 8;
/** Height of the axles in world units. What turns deeper below the water only makes it boil. */
const AXLE = 28;
/** World units per second to the side and upwards that a heavy tank at full speed gives the water. */
const OUT = 180;
const RISE = 311;
/**
 * How hard something is thrown aside, 1 = by a heavy tank at full speed. The speed of the drops grows with it,
 * so the height and the reach of a splash and the amount in it (`force ** 2`) grow with the energy:
 * with the weight, the depth and the square of the speed.
 * @param heft 0.2 = a car, 1 = a heavy tank
 */
export function getForce(speed: number, heft: number, depth: number): number {
    const fast = Math.min(TOP_SPEED, speed / FULL_SPEED);
    return fast * Math.sqrt((0.45 + 0.55 * heft) * Math.min(1, depth / FILLING));
}
/** Share of the force of a throw that gets out of water of this depth. */
export function surfacing(depth: number): number {
    return AXLE / Math.max(AXLE, depth);
}
/** Speed of a drop that leaves at an angle above the ground, 0 = flat and 1 = steep. */
export function launch(force: number, steepness: number): { out: number; rise: number } {
    const angle = 0.3 + 0.8 * steepness;
    const speed = Math.hypot(OUT, RISE) * force * (0.8 + 0.2 * steepness);
    return { out: Math.cos(angle) * speed, rise: Math.sin(angle) * speed };
}
/** Seconds until a drop is back at the height it came from. */
export function getFlightTime(rise: number): number {
    return (2 * rise) / GRAVITY;
}
/** World units to the side at which the farthest drops of a sheet come down. */
export function getReach(force: number): number {
    const { out, rise } = launch(force, 0.6);
    return out * getFlightTime(rise);
}
