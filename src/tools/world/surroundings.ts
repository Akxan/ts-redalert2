import { WeatherMode } from '@/performance/quality/VisualQuality';
/** Text key and weather, the quiet ones first. */
export const WEATHERS: readonly (readonly [label: string, mode: WeatherMode])[] = [
    ['TS:WeatherRandom', WeatherMode.Random], ['TS:WeatherClear', WeatherMode.Off], ['TS:WeatherSunShower', WeatherMode.SunShower], ['TS:WeatherRain', WeatherMode.Rain],
    ['TS:WeatherStorm', WeatherMode.Storm], ['TS:WeatherFog', WeatherMode.Fog], ['TS:WeatherSnow', WeatherMode.Snow], ['TS:WeatherBlizzard', WeatherMode.Blizzard],
    ['TS:WeatherHail', WeatherMode.Hail], ['TS:WeatherFreezingRain', WeatherMode.FreezingRain], ['TS:WeatherGale', WeatherMode.Gale], ['TS:WeatherSand', WeatherMode.Sand],
    ['TS:WeatherTornado', WeatherMode.Tornado], ['TS:WeatherHeat', WeatherMode.Heat], ['TS:WeatherAurora', WeatherMode.Aurora],
];
/** Light of a map as map files give it: brightness and the share of each colour. */
export interface MapLight {
    ambient: number;
    red: number;
    green: number;
    blue: number;
}
export const DAY_TIMES: readonly (readonly [label: string, light: MapLight])[] = [
    ['TS:WorldDay', { ambient: 1, red: 1, green: 1, blue: 1 }],
    ['TS:WorldDusk', { ambient: 0.82, red: 1.2, green: 0.92, blue: 0.75 }],
    ['TS:WorldNight', { ambient: 0.6, red: 0.75, green: 0.85, blue: 1.2 }],
];
/** Everything on the map follows at once. */
export function setMapLight(game: any, light: MapLight): void {
    const trait = game.mapLightingTrait, state = trait.getAmbient();
    Object.assign(state, light);
    trait._onChange.dispatch(trait, state);
}
