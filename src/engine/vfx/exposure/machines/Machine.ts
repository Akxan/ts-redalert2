import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { CALM, type WeatherPose } from "../../core/WeatherPose";
import { ironclad } from "../../iron/ironclad";
import { Drive, type UnitProfile } from "../../traffic/UnitProfile";
import { isPosing } from "../../weather/places";
import { Detail } from "../Elements";
import type { Exposed } from "../Exposed";
import type { ExposureKit } from "../ExposureKit";
import { Craft } from "./Craft";
import { Dusting } from "./Dusting";
import { Flight } from "./Flight";
import { Glaze } from "./Glaze";
import { Hailing } from "./Hailing";
import { Headlights } from "./Headlights";
import { HeavySea } from "./HeavySea";
import type { HullModel } from "./HullModel";
import { Rigging } from "./Rigging";
import { Rocking } from "./Rocking";
import { Runoff } from "./Runoff";
import { Skid } from "./Skid";
import { Slipstream } from "./Slipstream";
import { SnowLoad } from "./SnowLoad";
import { Warmth } from "./Warmth";
/** Share of the loose snow and dust that falls off its model when it starts or stops, and when it fires. */
const JOLT_LOSS = 0.2;
const SHOT_LOSS = 0.3;
/** Everything that is drawn on the model of a vehicle. */
interface Fittings {
    readonly model: HullModel;
    readonly runoff: Runoff;
    readonly hailing: Hailing;
    readonly glaze: Glaze;
    readonly snow: SnowLoad;
    readonly dust?: Dusting;
    readonly rigging?: Rigging;
    readonly sea?: HeavySea;
}
/** One vehicle, ship or aircraft in the weather. */
export class Machine implements Exposed {
    private readonly pose: WeatherPose = { ...CALM };
    private readonly craft: Craft;
    /** Below a closed shell of iron. */
    private isIronclad = false;
    private readonly flight = new Flight();
    private readonly rocking = new Rocking();
    private readonly skid: Skid;
    private readonly warmth: Warmth;
    private readonly slipstream?: Slipstream;
    private readonly headlights?: Headlights;
    private fittings?: Fittings;
    constructor(readonly unit: any, readonly drawn: any, private readonly profile: UnitProfile, private readonly kit: ExposureKit) {
        const craft = (this.craft = new Craft(unit, drawn, profile, kit.ctx.models));
        craft.cover = kit.ctx.covers?.get(unit);
        craft.update(kit.elements);
        this.skid = new Skid(kit);
        this.warmth = new Warmth(kit, craft);
        const { drive } = profile;
        const isOnLand = drive === Drive.Tracks || drive === Drive.Wheels || drive === Drive.Hover;
        if (isOnLand) {
            this.slipstream = new Slipstream(kit, craft);
            this.headlights = new Headlights(kit, craft);
        }
        this.fit();
        kit.ctx.weatherPoses.set(craft.id, this.pose);
    }
    /** As soon as it is known how large it is. */
    private fit(): void {
        const { kit, craft, profile: { drive } } = this, { model } = craft;
        if (model) {
            const isOnLand = drive === Drive.Tracks || drive === Drive.Wheels || drive === Drive.Hover;
            this.fittings = {
                model, runoff: new Runoff(kit, craft), hailing: new Hailing(kit), glaze: new Glaze(kit, craft), snow: new SnowLoad(kit, craft),
                dust: isOnLand || drive === Drive.Legs ? new Dusting(kit) : undefined, rigging: isOnLand ? new Rigging(kit, craft, model) : undefined,
                sea: drive === Drive.Ship ? new HeavySea(kit, craft) : undefined,
            };
        }
    }
    update(): void {
        const { unit, craft, pose, kit, profile: { drive } } = this;
        const { elements } = kit;
        if (unit.warpedOutTrait?.isActive() || isPosing(unit)) {
            Object.assign(pose, CALM);
            return;
        }
        craft.cover = kit.ctx.covers?.get(unit);
        craft.update(elements);
        if (!this.fittings) {
            this.fit();
        }
        if (craft.isJolted) {
            craft.cover?.shake(JOLT_LOSS);
        }
        const isFlying = unit.zone === ZoneType.Air;
        if (isFlying) {
            this.flight.step(elements, craft, pose);
        }
        else {
            this.rocking.step(elements, craft, pose);
            if (drive === Drive.Tracks || drive === Drive.Wheels) {
                this.skid.step(craft, pose);
            }
        }
        if (elements.detail >= Detail.Gear && kit.ctx.view.contains(craft.x, craft.y, craft.z, 60)) {
            this.show(isFlying);
        }
    }
    fire(heading: number, damage: number): void {
        const { fittings, craft } = this;
        this.warmth.fire(damage);
        if (fittings) {
            fittings.snow.drop(fittings.model);
            fittings.glaze.shatter(fittings.model);
            fittings.hailing.slideOff(craft, 0.5);
            fittings.dust?.shakeOff(craft, fittings.model, 0.5);
            fittings.rigging?.fire(heading);
        }
        craft.cover?.shake(SHOT_LOSS);
    }
    shake(force: number): void {
        const { fittings, craft } = this;
        if (fittings && force > 0.25) {
            fittings.snow.drop(fittings.model);
            fittings.glaze.shatter(fittings.model);
            fittings.hailing.slideOff(craft, Math.min(1, force));
            fittings.dust?.shakeOff(craft, fittings.model, Math.min(0.8, force));
            craft.cover?.shake(Math.min(0.7, force));
        }
    }
    leave(): void {
        this.kit.ctx.weatherPoses.delete(this.craft.id);
    }
    private show(isFlying: boolean): void {
        const { craft, fittings } = this;
        this.warmth.update(craft, fittings?.model);
        if (fittings) {
            const { model, runoff, hailing, glaze, snow, dust, rigging, sea } = fittings;
            runoff.flood(sea?.update(craft, model) ?? 0);
            runoff.update(craft, model);
            const isIronclad = ironclad.has(this.unit);
            if (!isIronclad) {
                hailing.update(craft, model);
                glaze.update(craft, model);
                snow.update(craft, model);
            }
            else if (!this.isIronclad) {
                // The iron slams onto it, and nothing hangs on it any more. The snow below the shell stays where it is.
                hailing.slideOff(craft, 1);
                glaze.shatter(model);
            }
            this.isIronclad = isIronclad;
            dust?.update(craft, model);
            rigging?.update(craft, model);
        }
        if (!isFlying) {
            this.slipstream?.update(craft);
            this.headlights?.update(craft);
        }
    }
}
