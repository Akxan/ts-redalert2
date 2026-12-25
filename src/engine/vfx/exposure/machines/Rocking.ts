import type { WeatherPose } from "../../core/WeatherPose";
import type { Elements } from "../Elements";
import type { Craft } from "./Craft";
/** Radians a light car leans away from a storm that hits its side. */
const LEAN = 0.17;
/** Share of it when the wind comes from the front. */
const HEAD_ON = 0.5;
const FLUTTER = 0.45;
/** Spring of the suspension, per second. */
const STIFFNESS = 170;
const DAMPING = 5.5;
/** Close to the tornado: radians, world units towards it, sideways and up. */
const SHAKE = 0.075;
const TUG = 26;
const JUDDER = 7;
const HOP = 9;
/** A heavy tank takes that share of all of it. */
const HEAVY_SHARE = 0.22;
/** How wind and tornado rock a hull on its springs. */
export class Rocking {
    /** It may be looked after a little less often than in every frame. */
    readonly canRest: boolean = true;
    private leanX = 0;
    private leanZ = 0;
    private speedX = 0;
    private speedZ = 0;
    step({ dt, time, steady, whirl }: Elements, craft: Craft, pose: WeatherPose): void {
        const { pressure, windX, windZ, mover, id, whirl: storm } = craft;
        const give = 1 - craft.weight * (1 - HEAVY_SHARE);
        const broadside = HEAD_ON + (1 - HEAD_ON) * Math.abs(windX * mover.dirZ - windZ * mover.dirX);
        const beat = steady ? 0 : Math.sin(time * 9.1 + id * 2.4) * Math.sin(time * 3.7 + id) * FLUTTER;
        const target = pressure * give * broadside * LEAN * (1 + beat);
        let toX = windX * target;
        let toZ = windZ * target;
        pose.wayX = pose.wayZ = pose.lift = 0;
        if (whirl && storm > 0) {
            const wayX = whirl.x - craft.x;
            const wayZ = whirl.z - craft.z;
            const distance = Math.hypot(wayX, wayZ) || 1;
            const force = Math.pow(storm, 1.4) * give;
            const tug = (TUG * force) / distance;
            pose.wayX = wayX * tug;
            pose.wayZ = wayZ * tug;
            if (!steady) {
                toX += Math.sin(time * 23 + id) * SHAKE * force;
                toZ += Math.sin(time * 19 + id * 3) * SHAKE * force;
                pose.wayX += Math.sin(time * 31 + id * 5) * JUDDER * force;
                pose.wayZ += Math.sin(time * 27 + id * 7) * JUDDER * force;
                pose.lift = Math.abs(Math.sin(time * 13 + id * 2)) * HOP * force;
            }
        }
        this.speedX += ((toX - this.leanX) * STIFFNESS - this.speedX * DAMPING) * dt;
        this.speedZ += ((toZ - this.leanZ) * STIFFNESS - this.speedZ * DAMPING) * dt;
        this.leanX += this.speedX * dt;
        this.leanZ += this.speedZ * dt;
        pose.leanX = this.leanX;
        pose.leanZ = this.leanZ;
    }
}
