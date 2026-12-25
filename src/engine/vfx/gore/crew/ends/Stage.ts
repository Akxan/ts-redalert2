import type { VfxContext } from "../../../core/VfxContext";
import { hitsWall } from "../../../wreck/pieces/motion";
import type { HullFloor } from "../hull/HullFloor";
import type { Hangers } from "./Hangers";
import type { Situation } from "./situation";
import type { Course, Exit, Wreck } from "./Wreck";
/** Where and how somebody gets out. */
export interface Stage {
    readonly ctx: VfxContext;
    readonly wreck: Wreck;
    readonly exit: Exit;
    readonly situation: Situation;
    /** The way that he takes from there. Those who run change it to get around things. */
    readonly course: Course;
    readonly hangers: Hangers;
    /** What he falls on: the ground and the wreck. */
    readonly floor?: HullFloor;
    /** He comes last, nobody is left inside. */
    readonly isLast: boolean;
}
const DIRECTIONS = 12;
/** World units that nobody jumps down or climbs up on the way. */
const STEP = 42;
/** World units ahead of him at which somebody looks. */
const LOOK_AHEAD = 52;
/** Radians: how far he turns aside to get around something. */
const ASIDE = [0, 0.5, -0.5, 1.05, -1.05, 1.7, -1.7, 2.5, -2.5] as const;
/** Can somebody who is at this height go to a place? */
export function isFree({ ground }: VfxContext, x: number, y: number, z: number): boolean {
    return ground.indexAt(x, z) >= 0 && !hitsWall(ground, x, y, z) && Math.abs(ground.floorY(x, z, y) - y) < STEP;
}
/**
 * The best way from an exit: behind the wreck as seen from the enemy, not into a wall, and where the last one did not go.
 * @param isBurning Then water is what he looks for, otherwise he does not jump into it
 */
export function chooseCourse(ctx: VfxContext, wreck: Wreck, exit: Exit, { relief }: Situation, isBurning: boolean, last?: Course): Course {
    const { ground, random } = ctx, { loss } = wreck, from = wreck.rim(exit) ?? loss, out = exit.isDoor ? wreck.side(exit.left) : undefined;
    const start = random.next();
    let best: Course = out ?? { x: loss.headX, z: loss.headZ }, most = -Infinity;
    for (let i = 0; i < DIRECTIONS; i++) {
        const angle = ((i + start) / DIRECTIONS) * Math.PI * 2, way = { x: Math.cos(angle), z: Math.sin(angle) };
        const reach = wreck.edge(from, way) + 60, x = from.x + way.x * reach, z = from.z + way.z * reach;
        const isWet = ground.isWater(x, z, loss.y);
        const score = random.range(0, 0.9) + (way.x * loss.dirX + way.z * loss.dirZ) * 0.7 - (last ? (way.x * last.x + way.z * last.z) * 0.6 : 0) +
            (isFree(ctx, x, loss.y, z) || isWet ? 0 : -6) + (isWet ? (isBurning ? 1.5 : -3) : 0) +
            (isBurning && relief ? (way.x * relief.x + way.z * relief.z) * 1.6 : 0) + (out && way.x * out.x + way.z * out.z < 0.55 ? -4 : 0);
        if (score > most) {
            most = score;
            best = way;
        }
    }
    return { x: best.x, z: best.z };
}
/** Turns somebody who runs around what is in his way. @returns False if there is no way at all */
export function steer({ ctx, course, wreck }: Stage, { x, y, z }: { x: number; y: number; z: number }, avoidsWater: boolean): boolean {
    const angle = Math.atan2(course.z, course.x);
    for (const aside of ASIDE) {
        const wayX = Math.cos(angle + aside), wayZ = Math.sin(angle + aside), toX = x + wayX * LOOK_AHEAD, toZ = z + wayZ * LOOK_AHEAD;
        if (isFree(ctx, toX, y, toZ) && !(avoidsWater && ctx.ground.isWater(toX, toZ, y)) && !isInside(wreck, toX, toZ)) {
            course.x = wayX;
            course.z = wayZ;
            return true;
        }
    }
    return false;
}
/** Would he run into the wreck that he has left? */
function isInside(wreck: Wreck, x: number, z: number): boolean {
    const middle = wreck.at(0, 0, 0), front = wreck.at(1, 0, 0), left = wreck.at(0, 1, 0);
    if (!middle || !front || !left) {
        return false;
    }
    return [front, left].every((side) => {
        const toX = side.x - middle.x, toZ = side.z - middle.z;
        return Math.abs((x - middle.x) * toX + (z - middle.z) * toZ) < toX * toX + toZ * toZ;
    });
}
