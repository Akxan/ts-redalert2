import type { Flow } from "../../air/AirField";
import type { VfxContext } from "../../core/VfxContext";
import type { WeatherPose } from "../../core/WeatherPose";
import { STORM } from "../../terrain/paint/LandAir";
import type { Elements } from "../Elements";
import type { Craft } from "./Craft";
/** Half lengths in world units of a small boat and of a large ship. All pairs below belong to these two. */
const LENGTHS = [95, 330] as const;
/** Radians to which a storm lays it over that comes from the side. */
const LIST = [0.2, 0.065] as const;
/** The same when it comes from ahead or from behind, as a share of that. */
const PITCH = 0.3;
/** Seconds in which it rolls to one side and back. */
const PERIOD = [1.8, 4.2] as const;
/** What is lost of a swing on its way, 1 = it comes back without passing the middle. */
const DAMPING = 0.15;
/** World units that a storm pushes it to the lee, radians that it turns when one end is hit harder than the other, and seconds for both. */
const DRIFT = [17, 6] as const;
const YAW = [0.16, 0.05] as const;
const GIVE_SECONDS = [0.9, 2.2] as const;
/** Where bow and stern feel the wind, in half lengths. */
const ENDS = 0.6;
/** No gust pushes harder than so many storms. */
const MOST = 2.4;
/** Below that it lies still. */
const REST = 1e-5;
const flow: Flow = { x: 0, y: 0, z: 0 };
/**
 * How moving air lays a ship over: gusts, rotors, the wall of a waterspout and the front of an explosion push against its side. It gives way slowly,
 * the longer the slower, comes back past the middle and swings until it is upright again.
 */
export class Heeling {
    /** Radians to its right and to its bow, and per second. */
    private roll = 0;
    private pitch = 0;
    private rolling = 0;
    private pitching = 0;
    private wayX = 0;
    private wayZ = 0;
    private turn = 0;
    /** 0 = a small boat, 1 = a large ship. */
    private readonly size: number;
    constructor(private readonly ctx: VfxContext, { profile: { front, rear } }: Craft) {
        this.size = Math.min(1, Math.max(0, ((front + rear) / 2 - LENGTHS[0]) / (LENGTHS[1] - LENGTHS[0])));
    }
    /** It lies still, and nothing is lost if nobody looks at it for a moment. */
    get canRest(): boolean {
        return this.roll === 0 && this.rolling === 0 && this.pitch === 0 && this.pitching === 0;
    }
    step({ dt }: Elements, craft: Craft, pose: WeatherPose): void {
        const { mover: { dirX, dirZ }, profile: { front, rear } } = craft, bow = this.read(craft, dirX * front * ENDS, dirZ * front * ENDS);
        const bowX = bow.x, bowZ = bow.z, stern = this.read(craft, -dirX * rear * ENDS, -dirZ * rear * ENDS);
        const pushX = (bowX + stern.x) / 2, pushZ = (bowZ + stern.z) / 2;
        const list = this.pick(LIST), pace = (Math.PI * 2) / this.pick(PERIOD), keep = 2 * DAMPING * pace;
        this.rolling += ((list * (pushZ * dirX - pushX * dirZ) - this.roll) * pace * pace - this.rolling * keep) * dt;
        this.pitching += ((list * PITCH * (pushX * dirX + pushZ * dirZ) - this.pitch) * pace * pace * 1.7 - this.pitching * keep * 2) * dt;
        this.roll += this.rolling * dt;
        this.pitch += this.pitching * dt;
        const give = 1 - Math.exp(-dt / this.pick(GIVE_SECONDS)), drift = this.pick(DRIFT);
        this.wayX += (pushX * drift - this.wayX) * give;
        this.wayZ += (pushZ * drift - this.wayZ) * give;
        const twist = (bowZ - stern.z) * dirX - (bowX - stern.x) * dirZ;
        this.turn += (-twist * this.pick(YAW) - this.turn) * give;
        if (Math.abs(this.roll) + Math.abs(this.rolling) + Math.abs(this.pitch) + Math.abs(this.pitching) < REST) {
            this.roll = this.rolling = this.pitch = this.pitching = 0;
        }
        pose.leanX = this.pitch * dirX - this.roll * dirZ;
        pose.leanZ = this.pitch * dirZ + this.roll * dirX;
        pose.wayX = this.wayX;
        pose.wayZ = this.wayZ;
        pose.turn = this.turn;
        pose.lift = 0;
    }
    /** How hard the air pushes there, 1 = a storm: twice the speed pushes four times as hard. */
    private read({ x, y, z, profile: { top } }: Craft, offX: number, offZ: number): Flow {
        this.ctx.air.at(x + offX, y + top * 0.5, z + offZ, flow);
        const speed = Math.hypot(flow.x, flow.z), force = Math.min(MOST, (speed / STORM) ** 2) / (speed || 1);
        flow.x *= force;
        flow.z *= force;
        return flow;
    }
    private pick([small, large]: readonly [number, number]): number {
        return small + (large - small) * this.size;
    }
}
