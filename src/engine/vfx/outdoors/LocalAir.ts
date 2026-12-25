import type { Flow } from "../air/AirField";
import type { Wind } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { describeAir } from "../weather/climate";
import { toPlace, type Place } from "../weather/places";
import type { WeatherKind } from "../WeatherInfo";
/** Gust that the wind has without its ups and downs, see `WindModel`. */
const MEAN_GUST = 0.2;
const INTENSITY_STEP = 0.15;
/** Speed that takes a bit more of what lies loose, as in `WeatherState.gale`: 0 to 1 within so many units per second. */
const GALE_START = 380;
const GALE_RANGE = 570;
/** World units above the ground at which the air is measured where nothing else is said. */
const CHEST = 40;
/** World units against the wind where the air comes from that is here a moment later. */
const AHEAD = 900;
/** How much faster it is there, in world units per second, in front of a strong gust. */
const FRONT = 160;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** The air at a place, from `airField`: gusts, the tornado, rotors, explosions, fires and what turns in the corners between walls. */
export class LocalAir {
    private kind?: WeatherKind;
    private intensity = 0;
    private gusts = 0;
    /** How much stronger or weaker than the steady wind it is in the middle of the view. */
    private middleForce = 1;
    private readonly air: Wind = { x: 0, z: 0 };
    private readonly center: Place = { x: 0, z: 0 };
    constructor(private readonly ctx: VfxContext) { }
    update(): void {
        const { center, ctx: { view, weather, source } } = this;
        if (weather.kind !== this.kind || Math.abs(weather.intensity - this.intensity) > INTENSITY_STEP) {
            this.kind = weather.kind;
            this.intensity = weather.intensity;
            this.gusts = describeAir(weather.kind, weather.intensity, source.theater).gusts;
        }
        toPlace(view.centerX, view.centerY, center);
        this.middleForce = this.forceAt(center.x, center.z);
    }
    /** World units per second at a place, near the ground if no height is given. */
    at(x: number, z: number, target: Wind = this.air, y = this.ctx.ground.groundY(x, z) + CHEST): Wind {
        this.ctx.air.at(x, y, z, flow);
        target.x = flow.x;
        target.z = flow.z;
        return target;
    }
    /** 0 to 1, how much of what lies loose goes along at this place. */
    galeAt(x: number, z: number): number {
        const { x: windX, z: windZ } = this.at(x, z);
        return toGale(Math.hypot(windX, windZ));
    }
    /** The same right above the roof of what stands there: down at its walls a house is in its own lee. */
    galeOver(x: number, z: number): number {
        const { ground } = this.ctx, { x: windX, z: windZ } = this.at(x, z, this.air, Math.max(ground.roofY(x, z), ground.groundY(x, z)) + CHEST);
        return toGale(Math.hypot(windX, windZ));
    }
    /** 0 to 1, how strong the gust is that arrives at this place right now. */
    frontAt(x: number, z: number): number {
        const { middleForce, ctx: { wind } } = this;
        const speed = Math.hypot(wind.x, wind.z), way = AHEAD / (speed || 1);
        const next = (this.forceAt(x - wind.x * way, z - wind.z * way) / middleForce) * speed;
        const rise = next - (this.forceAt(x, z) / middleForce) * speed;
        return Math.min(1, Math.max(0, rise / FRONT)) * toGale(next);
    }
    /** 0 to 1, how near the middle of the tornado is. */
    pullAt(x: number, z: number): number {
        const { whirl } = this.ctx.weather;
        return whirl ? Math.max(0, 1 - Math.hypot(x - whirl.x, z - whirl.z) / whirl.radius) * whirl.strength : 0;
    }
    /** World units per second at which the air goes up at a height. */
    riseAt(x: number, y: number, z: number): number {
        return this.ctx.air.at(x, y, z, flow).y;
    }
    private forceAt(x: number, z: number): number {
        const { gustAt } = this.ctx.weather;
        return gustAt ? 1 + this.gusts * (gustAt(x, z) - MEAN_GUST) : 1;
    }
}
/** @param speed World units per second */
export function toGale(speed: number): number {
    return Math.min(1, Math.max(0, (speed - GALE_START) / GALE_RANGE));
}
