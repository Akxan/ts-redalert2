import { MOST_SLIDE } from "../../traction/Traction";
import type { WeatherPose } from "../../core/WeatherPose";
import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "./Craft";
/** World units aside at which the tail has swung out as far as it can, in radians. */
const WIDE = MOST_SLIDE / 3;
const MOST_TURN = 0.2;
/** On ice the back of a vehicle slides further than its nose. How far it slides itself is up to its `Traction`. */
export class Skid {
    constructor(private readonly kit: ExposureKit) { }
    step(craft: Craft, pose: WeatherPose): void {
        const { elements: { ice }, ctx: { traction } } = this.kit;
        const drift = traction.get(craft.id)?.drift ?? 0;
        pose.turn = -Math.min(1, Math.max(-1, drift / WIDE)) * MOST_TURN * ice;
    }
}
