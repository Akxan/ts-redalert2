import { VfxRandom } from "../../core/VfxRandom";
import { Mover } from "../../traffic/Mover";
import type { UnitProfile } from "../../traffic/UnitProfile";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { WeatherCover } from "../../core/WeatherCover";
import type { Place } from "../../weather/places";
import { getPressure, type Elements } from "../Elements";
import { HullModel } from "./HullModel";
/** Seconds an engine needs to get hot on the road, and to cool down. */
const WARM_SECONDS = 9;
const COOL_SECONDS = 14;
const DRIVE_HEAT = 0.55;
/** World units per second squared that count as a jolt. */
const JOLT = 900;
const air: Place = { x: 0, z: 0 };
/** What the weather effects need to know about one vehicle in this frame. */
export class Craft {
    readonly id: number;
    /** The same for the same vehicle every time it comes into sight. */
    readonly random: VfxRandom;
    readonly mover: Mover;
    model?: HullModel;
    /** 0 = rolls in every gust, 1 = a heavy tank that hardly moves. */
    readonly weight: number;
    x = 0;
    y = 0;
    z = 0;
    /** The wind right there: direction as a unit vector, world units per second and pressure, 1 = one can hardly stand. */
    windX = 1;
    windZ = 0;
    airSpeed = 0;
    pressure = 0;
    /** How close the tornado is, 0 to 1. */
    whirl = 0;
    /** What lies on its model in the 3D view. The classic view counts for itself, see `SnowLoad`. */
    cover?: WeatherCover;
    /** Heat of the engine, 0 to 1. */
    warmth = 0;
    /** Change of its speed since the last frame, world units per second. */
    gainX = 0;
    gainZ = 0;
    /** Degrees per second it turns. */
    turning = 0;
    private lastX = 0;
    private lastZ = 0;
    constructor(readonly unit: any, readonly drawn: any, readonly profile: UnitProfile, private readonly models?: ModelPlaces) {
        this.id = Number(unit.id) || 0;
        this.random = VfxRandom.fromName("craft" + this.id);
        this.mover = new Mover({
            id: this.id, profile,
            get position() {
                return unit.position.worldPosition;
            },
            get direction() {
                return unit.direction ?? 0;
            },
        });
        this.model = HullModel.read(drawn);
        this.weight = profile.heft;
    }
    /** Starts, stops or turns so hard that loose things fall off. */
    get isJolted(): boolean {
        return this.mover.started || this.mover.stopped;
    }
    update(elements: Elements): void {
        const { mover } = this;
        const { dt } = elements;
        const { x, y, z } = this.drawn.getPosition();
        this.x = x;
        this.y = y;
        this.z = z;
        elements.airAt(x, z, air, y);
        this.airSpeed = Math.hypot(air.x, air.z);
        this.pressure = getPressure(this.airSpeed);
        this.windX = this.airSpeed > 1 ? air.x / this.airSpeed : elements.windX;
        this.windZ = this.airSpeed > 1 ? air.z / this.airSpeed : elements.windZ;
        this.whirl = elements.whirlAt(x, z);
        if (dt > 0) {
            mover.update(dt);
            this.turning = mover.turn.length / dt;
            const most = JOLT * 6 * dt;
            this.gainX = clamp(mover.vx - this.lastX, most);
            this.gainZ = clamp(mover.vz - this.lastZ, most);
            this.lastX = mover.vx;
            this.lastZ = mover.vz;
            this.warmth = mover.moving
                ? this.warmth + (Math.max(DRIVE_HEAT, this.warmth) - this.warmth) * (1 - Math.exp(-dt / WARM_SECONDS))
                : this.warmth * Math.exp(-dt / COOL_SECONDS);
        }
        const shown = this.models?.find(this.unit);
        // Without voxels there is nothing to measure until the model has come.
        this.model ??= shown && HullModel.around(shown);
        this.model?.refresh(shown);
    }
}
function clamp(value: number, most: number): number {
    return Math.min(most, Math.max(-most, value));
}
