import type { Wind } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { landAir } from "../terrain/paint/LandAir";
import { describeAir } from "../weather/climate";
import { toPlace, type Place } from "../weather/places";
import type { WeatherKind } from "../WeatherInfo";
/** Gust that the wind has without its ups and downs, see `WindModel`. */
const MEAN_GUST = 0.2;
const INTENSITY_STEP = 0.15;
/** Speed that takes a bit more of what lies loose, as in `WeatherState.gale`: 0 to 1 within so many units per second. */
const GALE_START = 380;
const GALE_RANGE = 570;
/** Air in the wall of the strongest tornado, and how fast it rises there. */
const WHIRL_SPEED = 1700;
const WHIRL_RISE = 1500;
/** Radius of the wall as a share of the reach. */
const WALL = 0.22;
/** How much of the speed around the middle points to it. */
const INFLOW = 0.45;
/** World units against the wind where the air comes from that is here a moment later. */
const AHEAD = 900;
/** How much faster it is there, in world units per second, in front of a strong gust. */
const FRONT = 160;
/** Air that turns in a corner between walls. */
export interface Eddy {
    x: number;
    z: number;
    radius: number;
    /** World units per second at half the radius, below 0 it turns to the left. */
    speed: number;
}
/** The air at a place: gusts arrive one place after the other, a tornado and corners between walls turn it, rotors drive it apart. */
export class LocalAir {
    readonly eddies: Eddy[] = [];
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
    /** World units per second at a place on the ground. */
    at(x: number, z: number, target: Wind = this.air): Wind {
        const { ctx: { wind, weather: { whirl } } } = this;
        const share = this.forceAt(x, z) / this.middleForce;
        target.x = wind.x * share;
        target.z = wind.z * share;
        if (whirl) {
            turn(x - whirl.x, z - whirl.z, whirl.radius * WALL, whirl.radius, -WHIRL_SPEED * whirl.strength, INFLOW, target);
        }
        for (const eddy of this.eddies) {
            // Between the walls it is calm but for the whirl itself.
            const rest = Math.min(1, Math.hypot(x - eddy.x, z - eddy.z) / eddy.radius);
            target.x *= rest;
            target.z *= rest;
            turn(x - eddy.x, z - eddy.z, eddy.radius / 2, eddy.radius, eddy.speed, INFLOW, target);
        }
        if (landAir.isBlowing) {
            landAir.blowAlong(x, this.ctx.ground.groundY(x, z), z, target);
        }
        return target;
    }
    /** 0 to 1, how much of what lies loose goes along at this place. */
    galeAt(x: number, z: number): number {
        const { x: windX, z: windZ } = this.at(x, z);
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
    /** World units per second at which the air goes up. */
    riseAt(x: number, z: number): number {
        return this.pullAt(x, z) ** 2 * WHIRL_RISE;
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
/** Adds air that turns around a middle. `(x, z)` is the way from there. */
function turn(x: number, z: number, wall: number, reach: number, speed: number, inflow: number, target: Wind): void {
    const distance = Math.hypot(x, z);
    if (distance >= reach || distance < 1) {
        return;
    }
    const share = distance < wall ? distance / wall : ((reach - distance) / (reach - wall)) ** 1.4;
    const around = (speed * share) / distance;
    const inwards = distance < wall ? 0 : Math.abs(around) * inflow;
    target.x += -z * around - x * inwards;
    target.z += x * around - z * inwards;
}
