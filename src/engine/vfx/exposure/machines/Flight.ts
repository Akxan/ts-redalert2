import type { WeatherPose } from "../../core/WeatherPose";
import type { Elements } from "../Elements";
import type { Craft } from "./Craft";
/** Seconds until the pilot has corrected for a gust. */
const REACTION = 1.1;
/** Radians it banks into a storm that it expects, and is thrown over by a gust. */
const BANK = 0.2;
const THROW = 0.5;
const STIFFNESS = 30;
const DAMPING = 5;
/** World units a gust carries it off, and the spring that brings it back. */
const BLOWN = 1500;
const RETURN_FORCE = 9;
const RETURN_DAMPING = 3.4;
const MOST_WAY = 46;
/** Radians and world units it is shaken close to the tornado. */
const SHAKE = 0.17;
const JUDDER = 24;
/** Something that hardly minds the wind: a big transport plane, compared to a small helicopter. */
const HEAVY_SHARE = 0.45;
/** How wind treats something that flies: it banks into the wind it expects, a gust carries it off and it comes back. */
export class Flight {
    private expected = NaN;
    private lean = 0;
    private leanSpeed = 0;
    private way = 0;
    private waySpeed = 0;
    step({ dt, time, steady }: Elements, craft: Craft, pose: WeatherPose): void {
        const { pressure, windX, windZ, id, whirl } = craft;
        const give = 1 - craft.weight * (1 - HEAVY_SHARE);
        if (Number.isNaN(this.expected)) {
            this.expected = pressure;
        }
        this.expected += (pressure - this.expected) * (1 - Math.exp(-dt / REACTION));
        const surprise = pressure - this.expected;
        const target = (surprise * THROW - this.expected * BANK) * give;
        this.leanSpeed += ((target - this.lean) * STIFFNESS - this.leanSpeed * DAMPING) * dt;
        this.lean += this.leanSpeed * dt;
        this.waySpeed += (surprise * BLOWN * give - this.way * RETURN_FORCE - this.waySpeed * RETURN_DAMPING) * dt;
        this.way = Math.min(MOST_WAY, Math.max(-MOST_WAY, this.way + this.waySpeed * dt));
        pose.leanX = windX * this.lean;
        pose.leanZ = windZ * this.lean;
        pose.wayX = windX * this.way;
        pose.wayZ = windZ * this.way;
        pose.lift = -Math.abs(this.way) * 0.25;
        pose.turn = 0;
        if (whirl > 0 && !steady) {
            const force = Math.pow(whirl, 1.4);
            pose.leanX += (Math.sin(time * 11 + id) + Math.sin(time * 17.3 + id * 2)) * SHAKE * 0.5 * force;
            pose.leanZ += (Math.sin(time * 12.7 + id * 3) + Math.sin(time * 19.1 + id)) * SHAKE * 0.5 * force;
            pose.wayX += Math.sin(time * 9.7 + id * 5) * JUDDER * force;
            pose.wayZ += Math.sin(time * 8.3 + id * 7) * JUDDER * force;
            pose.lift += Math.sin(time * 7.1 + id * 2) * JUDDER * force;
        }
    }
}
