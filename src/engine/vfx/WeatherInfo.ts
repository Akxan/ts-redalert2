import { BoxedVar } from '@/util/BoxedVar';
export enum WeatherKind {
    Clear = 0,
    Cloudy = 1,
    Rain = 2,
    Storm = 3,
    Fog = 4,
    Snow = 5,
    Sand = 6,
    /** Dry wind that bends trees and carries away what lies loose. */
    Gale = 7,
    Hail = 8,
    Blizzard = 9,
    /** Rain that covers everything outside with ice. */
    FreezingRain = 10,
    Heat = 11,
    /** Rain out of a bright sky, with a rainbow. */
    SunShower = 12,
    Tornado = 13,
    /** Northern lights of a clear, cold night. */
    Aurora = 14
}
/** Read-only view of the weather for the HUD. Purely visual, the simulation never sees it. */
export interface WeatherInfo {
    readonly kind: WeatherKind;
    /** 0..1 */
    readonly intensity: number;
    /** -1..1, positive blows towards the right edge of the screen. */
    readonly wind: number;
}
/** Undefined outside a match or when weather is switched off. */
export const currentWeather = new BoxedVar<WeatherInfo | undefined>(undefined);
