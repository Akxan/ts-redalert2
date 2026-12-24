import type { WeatherKind } from '@/game/weather/WeatherKind';
import { WeatherMode } from '@/game/weather/WeatherMode';
import { BoxedVar } from '@/util/BoxedVar';
import type { VfxSource } from './core/VfxContext';
export { WeatherKind } from '@/game/weather/WeatherKind';
/** Read-only view of the weather for the HUD. */
export interface WeatherInfo {
    readonly kind: WeatherKind;
    /** 0..1 */
    readonly intensity: number;
    /** -1..1, positive blows towards the right edge of the screen. */
    readonly wind: number;
}
/** Undefined outside a match or when weather is switched off. */
export const currentWeather = new BoxedVar<WeatherInfo | undefined>(undefined);
/** Whether there is a weather to be heard: the match decides about it, or the setting of the player where the match has none. */
export function isWeatherOn({ weather, settings }: VfxSource): boolean {
    return (weather?.plan.mode ?? settings.weather.value) !== WeatherMode.Off;
}
