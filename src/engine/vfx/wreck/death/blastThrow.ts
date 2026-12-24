import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import type { GroundZero } from "../../core/GroundZeros";
import type { VfxRandom } from "../../core/VfxRandom";
const TAU = Math.PI * 2;
/** What leaves the hole comes down at least so far from its centre, in radii of the hole. */
const BEYOND_RIM = 1.2;
/** World units per second at which it rises. Heavy things fly flat. */
const RISE = [300, 600] as const;
/** World units per second along the ground, at the end of the ring in which everything is swept away and right behind the rim. */
const SWEPT = [420, 1500] as const;
/** Nothing of that moves in quite the same direction. */
const ASIDE = 0.16;
/** Speed and turning of something thrown, the numbers are meant as `PACE` says. */
export interface Flight {
    vx: number;
    vy: number;
    vz: number;
    wx: number;
    wy: number;
    wz: number;
}
interface Spot {
    readonly x: number;
    readonly z: number;
}
/**
 * How something leaves the hole.
 * @param beyond World units behind the rim at which it comes down
 * @param turns Half turns until then: after one it lies on its back
 */
export function throwOut(zero: GroundZero, spot: Spot, random: VfxRandom, beyond: number, turns: number): Flight {
    const rise = random.range(...RISE), seconds = (2 * rise) / GRAVITY;
    const way = Math.max(0, zero.core * BEYOND_RIM - zero.distanceTo(spot.x, spot.z)) + beyond;
    return fly(zero, spot, random, way / seconds, rise, (turns * Math.PI) / seconds);
}
/**
 * How something is swept along the ground, away from the centre.
 * @param share Of the speed that is left there, for what is heavy or low
 */
export function sweepOff(zero: GroundZero, spot: Spot, random: VfxRandom, share: number, rise: number, turns: number): Flight {
    const speed = (SWEPT[0] + (SWEPT[1] - SWEPT[0]) * zero.forceAt(spot.x, spot.z)) * share * random.range(0.65, 1.2);
    return fly(zero, spot, random, speed * PACE, rise, (turns * Math.PI * GRAVITY) / (2 * Math.max(120, rise)));
}
function fly(zero: GroundZero, { x, z }: Spot, random: VfxRandom, speed: number, rise: number, turning: number): Flight {
    const { dirX, dirZ } = zero.pushAt(x, z, random.next() * TAU);
    const aside = random.spread(ASIDE) * speed, turn = (turning * random.range(0.7, 1.3)) / PACE;
    return {
        vx: (dirX * speed - dirZ * aside) / PACE, vy: rise / PACE, vz: (dirZ * speed + dirX * aside) / PACE,
        // Over its front end, as if something had hit its foot.
        wx: dirZ * turn, wy: random.spread(0.25) * turn, wz: -dirX * turn,
    };
}
/** The same in world units and radians per second, for whoever does not reckon with `PACE` himself. */
export function slowDown({ vx, vy, vz, wx, wy, wz }: Flight): Flight {
    return { vx: vx * PACE, vy: vy * PACE, vz: vz * PACE, wx: wx * PACE, wy: wy * PACE, wz: wz * PACE };
}
