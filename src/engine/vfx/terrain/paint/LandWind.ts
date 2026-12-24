import { Vector2, Vector4 } from "three";
import { NOISE_SIZE, NOISE_TEXEL } from "../terrainNoise";
/** World units per second at which grass bends about two thirds of what it can, and how early a light wind shows. */
const FRESH = 170;
const RESPONSE = 0.8;
/** Speed of the waves of gusts in a wind of 100. They run ahead of the air near the ground, in a storm less so. */
const RUN = 320;
const RUN_RESPONSE = 0.65;
/** The way of the wind may only wrap where the noise repeats, for every size at which the painters read it. */
export const WIND_WRAP = NOISE_SIZE * NOISE_TEXEL * 64;
/** The wind as the painters of the ground want it, see `uWind` and `uWindWay`. */
export class LandWind {
    /** Direction on the ground (x, z), strength and gust, 0 to 1. */
    readonly force = new Vector4(1, 0, 0, 0);
    /** How far the air has come, in world units. */
    readonly way = new Vector2();
    private mean = 0;
    /** @param dt Seconds, 0 while the match is paused */
    update({ x, z }: { x: number; z: number }, dt: number): void {
        const speed = Math.hypot(x, z);
        if (dt <= 0) {
            return;
        }
        this.mean += (speed - this.mean) * Math.min(1, this.mean ? dt / 6 : 1);
        if (speed > 1) {
            this.force.x = x / speed;
            this.force.y = z / speed;
        }
        const ease = Math.min(1, dt * 2);
        this.force.z += (1 - Math.exp(-((speed / FRESH) ** RESPONSE)) - this.force.z) * ease;
        this.force.w += (Math.min(1, Math.max(0, speed / Math.max(40, this.mean) - 1)) - this.force.w) * ease;
        const step = speed > 0 ? (RUN * (speed / 100) ** RUN_RESPONSE * dt) / speed : 0;
        this.way.x = wrap(this.way.x + x * step);
        this.way.y = wrap(this.way.y + z * step);
    }
}
function wrap(way: number): number {
    return way - Math.round(way / WIND_WRAP) * WIND_WRAP;
}
