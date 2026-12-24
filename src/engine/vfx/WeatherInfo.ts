import type { WeatherKind } from '@/game/weather/WeatherKind';
import { BoxedVar } from '@/util/BoxedVar';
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
