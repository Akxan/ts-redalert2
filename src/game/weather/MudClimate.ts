import { WeatherKind } from "./WeatherKind";
/** What the soil feels of the weather, 0 to 1. `snow` is what lies there already. */
export interface SoilWeather {
    readonly kind: WeatherKind;
    readonly rain: number;
    readonly snowfall: number;
    readonly snow: number;
    readonly heat: number;
}
/** Rain and snowfall weaker than this do not reach the ground. */
const TRACE = 0.03;
/** Seconds of heavy rain until firm, dry ground is soaked through. */
const SOAK_SECONDS = 240;
/** Share of that water the ground swallows before it gets soft. */
const THIRST = 0.15;
/** Seconds from soaked to firm below clouds and without wind. */
const DRY_SECONDS = 420;
/** Seconds the water of a thick cover of melting snow needs to sink into the ground. Until then it is slush. */
const SINK_SECONDS = 60;
/** The ground below this much snow is frozen. */
const FREEZING_SNOW = 0.6;
/** Winter maps: seconds of sun or rain until the frost is gone, and of snowfall or a clear cold night until it is back. */
const SUN_THAW_SECONDS = 80;
const RAIN_THAW_SECONDS = 30;
const SNOW_FREEZE_SECONDS = 40;
const COLD_FREEZE_SECONDS = 200;
/** Winter maps: seconds of sunshine until the snow that always lies there has soaked the ground. */
const WINTER_MELT_SECONDS = 160;
const STRONG_WIND = 600;
/** How much sun gets through, 0 if nothing is given. */
const SUN: Partial<Record<WeatherKind, number>> = {
    [WeatherKind.Clear]: 1, [WeatherKind.Cloudy]: 0.4, [WeatherKind.Sand]: 0.8, [WeatherKind.Heat]: 1, [WeatherKind.SunShower]: 0.6,
};
/** How much sooner the ground dries in great heat. */
const HOT = 4;
/** @returns 0 below thick clouds to 1 */
export function getSunshine(kind: WeatherKind): number {
    return SUN[kind] ?? 0;
}
/**
 * How soaked untouched ground is: slow in the rain, with the melting snow, and drying over minutes. A rule as well, like
 * `GroundWeather`: nothing but + - x / here.
 */
export class MudClimate {
    /** Ground, puddles and mud are hard, fallen snow stays. */
    frozen: boolean;
    /** Water in the upper soil, 0 to 1. */
    private water = 0;
    /** Melted snow that has not sunk in yet, 1 = a thick cover. */
    private slush = 0;
    /** Depth of the frost on winter maps, 0 to 1. */
    private frost = 1;
    private snow = 0;
    private isSettled = false;
    /** @param isWinter A map where snow always lies */
    constructor(private isWinter: boolean) {
        this.frozen = isWinter;
    }
    /** 0 firm to 1 soaked. */
    get mud(): number {
        return Math.max(0, this.water - THIRST) / (1 - THIRST);
    }
    /** Makes the ground as muddy as you like, for tests and the lab. It goes on from there. */
    soak(mud: number): void {
        this.water = mud > 0 ? THIRST + Math.min(1, mud) * (1 - THIRST) : 0;
        this.isSettled = true;
    }
    /** Takes the frost out of the ground of a winter map, for tests and the lab as well. */
    thaw(): void {
        this.frost = 0;
        this.frozen = false;
    }
    /** Goes on from the ground of another one. */
    copy({ frozen, water, slush, frost, snow, isSettled }: MudClimate): this {
        this.frozen = frozen;
        this.water = water;
        this.slush = slush;
        this.frost = frost;
        this.snow = snow;
        this.isSettled = isSettled;
        return this;
    }
    /** @param wind World units per second */
    update(dt: number, weather: SoilWeather, wind: number): void {
        const { kind, snowfall, snow, heat } = weather;
        // It turns to ice where it falls, and neither soaks nor thaws the ground.
        const isFreezing = kind === WeatherKind.FreezingRain;
        const rain = isFreezing ? 0 : weather.rain;
        const sun = getSunshine(kind);
        if (!this.isSettled) {
            // Rain that falls at the start of a match has just begun: the ground is firm and gets soft bit by bit.
            this.isSettled = true;
            this.snow = snow;
            if (rain > TRACE) {
                this.frost = 0;
            }
        }
        this.updateFrost(dt, weather, rain, sun);
        if (dt <= 0) {
            return;
        }
        this.collectSlush(dt, weather, sun);
        if (this.frozen || isFreezing) {
            return;
        }
        if (rain > TRACE) {
            // Light rain cannot soak the ground completely.
            const limit = Math.min(1, 0.3 + rain);
            this.water = Math.max(this.water, Math.min(limit, this.water + (dt * (0.4 + 0.7 * rain)) / SOAK_SECONDS));
        }
        else if (snowfall <= TRACE && !this.slush) {
            this.water -= (dt * (1 - THIRST) * (1 + 0.4 * sun + (HOT - 1) * heat + 0.35 * Math.min(1, wind / STRONG_WIND))) / DRY_SECONDS;
        }
        const sunk = Math.min(this.slush, dt / SINK_SECONDS);
        this.slush -= sunk;
        this.water = Math.min(1, Math.max(0, this.water) + sunk);
    }
    private updateFrost(dt: number, { snowfall, snow }: SoilWeather, rain: number, sun: number): void {
        if (!this.isWinter) {
            this.frozen = snow > FREEZING_SNOW;
            return;
        }
        const thaw = snowfall > TRACE ? -1 / SNOW_FREEZE_SECONDS : rain > TRACE ? 1 / RAIN_THAW_SECONDS
            : sun ? sun / SUN_THAW_SECONDS : -1 / COLD_FREEZE_SECONDS;
        this.frost = Math.min(1, Math.max(0, this.frost - thaw * dt));
        this.frozen = this.frozen ? this.frost > 0.3 : this.frost > 0.7;
    }
    private collectSlush(dt: number, { snowfall, snow }: SoilWeather, sun: number): void {
        const melted = snowfall > TRACE ? 0 : Math.max(0, this.snow - snow) + (this.isWinter && !this.frozen ? (dt * sun) / WINTER_MELT_SECONDS : 0);
        this.snow = snow;
        this.slush = Math.min(1, this.slush + melted);
    }
}
