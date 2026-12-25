import { WeatherKind } from "../../WeatherInfo";
import type { VfxContext } from "../../core/VfxContext";
import { getGloom } from "../gloom";
const CALM_WIND = 170;
const ROUGH: ReadonlySet<WeatherKind> = new Set([
    WeatherKind.Storm, WeatherKind.Sand, WeatherKind.Gale, WeatherKind.Hail, WeatherKind.Blizzard, WeatherKind.FreezingRain, WeatherKind.Tornado,
]);
/** What animals and plants feel of time and weather. */
export interface Mood {
    /** 0 = bright day, 1 = night. */
    gloom: number;
    /** World units per second. */
    windSpeed: number;
    /** Nothing falls from the sky, nothing blows. */
    isCalm: boolean;
    /** Birds stay on the ground somewhere else. */
    isRough: boolean;
    /** It is only the wind: whoever is on his way fights against it. */
    isGale: boolean;
}
export function readMood(ctx: VfxContext, x: number, z: number): Mood {
    const { weather, wind } = ctx;
    const windSpeed = Math.hypot(wind.x, wind.z);
    const isRough = weather.intensity > 0.3 && (ROUGH.has(weather.kind) || (weather.kind === WeatherKind.Rain && weather.rain > 0.5));
    return {
        gloom: getGloom(ctx, x, z), windSpeed, isRough, isGale: weather.kind === WeatherKind.Gale && !weather.whirl,
        isCalm: windSpeed < CALM_WIND && weather.rain < 0.05 && weather.snowfall < 0.05 && !isRough,
    };
}
