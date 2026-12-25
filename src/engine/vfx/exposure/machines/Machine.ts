import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { CALM, type WeatherPose } from "../../core/WeatherPose";
import { ironclad } from "../../iron/ironclad";
import { Drive, type UnitProfile } from "../../traffic/UnitProfile";
import { viewFrame } from "../../core/ViewFrame";
import { isPosing } from "../../weather/places";
import { MachineAir } from "../air/MachineAir";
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
import { Heeling } from "./Heeling";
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
/** World units per second at which the top of a light car that stands sways in a wind of pressure 1, and the share of it that a heavy tank takes. */
const SWAY = 380;
const HEAVY_SHARE = 0.22;
/** World units per second below which it stands. */
const CREEP = 1;
/** Rain, hail and heat above which something happens on a hull all the time, and the longest rest while drops fall on it. */
const SHOWER = 0.04;
const HOT = 0.1;
const WET_REST = 0.03;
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
    private readonly rocking: Rocking | Heeling;
    /** In the 3D view. */
    private readonly breeze: MachineAir;
    private readonly skid: Skid;
    private readonly warmth: Warmth;
    private readonly slipstream?: Slipstream;
    private readonly headlights?: Headlights;
    private fittings?: Fittings;
    /** See `Exposed`. */
    patience = 0;
    private direction = NaN;
    private zone: ZoneType | undefined;
    /** Whether the air itself moves it, not only the weather. */
    private isFelt = false;
    constructor(readonly unit: any, readonly drawn: any, private readonly profile: UnitProfile, private readonly kit: ExposureKit) {
        const craft = (this.craft = new Craft(unit, drawn, profile, kit.ctx.models));
        craft.cover = kit.ctx.covers?.get(unit);
        craft.update(kit.elements);
        this.breeze = new MachineAir(kit, craft);
        this.skid = new Skid(kit);
        this.warmth = new Warmth(kit, craft);
        const { drive } = profile;
        this.rocking = drive === Drive.Ship ? new Heeling(kit.ctx, craft) : new Rocking();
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
    isStill(): boolean {
        const { craft, unit } = this;
        const { x, y, z } = this.drawn.getPosition();
        return x === craft.x && z === craft.z && y === craft.y && unit.direction === this.direction && unit.zone === this.zone && (!this.isFelt || this.breeze.canRest(x, z));
    }
    update(): void {
        const { unit, craft, pose, kit, profile: { drive } } = this;
        const { elements } = kit;
        this.direction = unit.direction;
        this.zone = unit.zone;
        this.patience = 0;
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
        const isFlying = unit.zone === ZoneType.Air, isFelt = this.isFelt = viewFrame.isSolid && drive !== Drive.Ship && drive !== Drive.Fins;
        if (isFelt) {
            this.breeze.step(pose, isFlying);
        }
        else if (isFlying) {
            this.flight.step(elements, craft, pose);
        }
        else {
            this.rocking.step(elements, craft, pose);
        }
        if (!isFlying) {
            if (drive === Drive.Tracks || drive === Drive.Wheels) {
                this.skid.step(craft, pose);
            }
        }
        if (elements.detail >= Detail.Gear && kit.ctx.view.contains(craft.x, craft.y, craft.z, 60)) {
            this.show(isFlying);
        }
        this.patience = isFlying ? 0 : this.getRest();
    }
    private getRest(): number {
        const { craft: { x, z, mover, pressure, weight, isJolted }, kit: { elements } } = this;
        if (this.isFelt && !this.breeze.canRest(x, z) || !this.rocking.canRest || mover.moving || mover.speed > CREEP || isJolted || elements.heat > HOT || this.warmth.isGlowing || this.headlights?.isOn) {
            return 0;
        }
        const rest = elements.restFor(SWAY * pressure * (1 - weight * (1 - HEAVY_SHARE)));
        return elements.rain > SHOWER || elements.hail > SHOWER ? Math.min(WET_REST, rest) : rest;
    }
    fire(heading: number, damage: number): void {
        const { fittings, craft } = this;
        this.patience = 0;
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
        this.patience = 0;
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
