import { SUN_DIRECTION } from '@/engine/view3d/light/Sun';
import { METER } from '@/engine/view3d/things/proportions';
/** Radians between the line of sight and the place beside it. */
const ASIDE = 0.6;
/** World units between the edge of the exhibit and whoever stands there, and how tall they are. */
const GAP = 62, TALL = 1.9 * METER;
export interface Spot {
    x: number;
    z: number;
}
/**
 * A place behind a low exhibit from which nobody covers it, neither with the body nor with the shadow.
 * @param middle Middle of the exhibit
 * @param reach From its middle to its edge
 * @param yaw How far the view is turned from the classic one
 */
export function placeBehind(middle: Spot, reach: number, yaw: number): Spot {
    const away = reach + GAP, [first, second] = [ASIDE, -ASIDE].map((aside): Spot => {
        const turn = Math.PI / 4 + yaw + aside;
        return { x: middle.x - Math.sin(turn) * away, z: middle.z - Math.cos(turn) * away };
    });
    return clearance(first, middle) >= clearance(second, middle) ? first : second;
}
/** World units between the middle of the exhibit and the shadow of somebody who stands at a place. */
export function clearance({ x, z }: Spot, middle: Spot): number {
    const { x: sunX, y: sunY, z: sunZ } = SUN_DIRECTION, wayX = -sunX / sunY * TALL, wayZ = -sunZ / sunY * TALL;
    const share = Math.min(1, Math.max(0, ((middle.x - x) * wayX + (middle.z - z) * wayZ) / (wayX * wayX + wayZ * wayZ)));
    return Math.hypot(x + wayX * share - middle.x, z + wayZ * share - middle.z);
}
