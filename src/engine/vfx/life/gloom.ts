import { WeatherKind } from "../WeatherInfo";
import type { VfxContext } from "../core/VfxContext";
/** Extra darkness of a sky full of clouds. */
const DARK_SKY: Partial<Record<WeatherKind, number>> = {
    [WeatherKind.Rain]: 0.3,
    [WeatherKind.Storm]: 0.55,
    [WeatherKind.Fog]: 0.4,
    [WeatherKind.Snow]: 0.2,
    [WeatherKind.Sand]: 0.35,
    [WeatherKind.Gale]: 0.15,
    [WeatherKind.Hail]: 0.45,
    [WeatherKind.Blizzard]: 0.4,
    [WeatherKind.FreezingRain]: 0.35,
    [WeatherKind.Tornado]: 0.6,
    [WeatherKind.Aurora]: 0.75,
};
const BRIGHT = 0.86;
const DARK = 0.42;
/** How dark it is at a place, 0 = bright day, 1 = night: lamps show and animals follow it. */
export function getGloom({ light, weather }: VfxContext, x: number, z: number): number {
    const tint = light.tintAt(x, z);
    const average = ((tint & 255) + ((tint >> 8) & 255) + ((tint >> 16) & 255)) / 384;
    const night = (BRIGHT - Math.pow(average, 2.2)) / (BRIGHT - DARK);
    return Math.min(1, Math.max(0, night) + (DARK_SKY[weather.kind] ?? 0) * weather.intensity);
}
