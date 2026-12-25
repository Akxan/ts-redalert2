import { WeatherMode } from '@/game/weather/WeatherMode';
/** Every weather that a player can choose for a match and the text for it, in the order of the lists. */
export const WEATHER_CHOICES: readonly (readonly [mode: WeatherMode, label: string])[] = [
    [WeatherMode.Random, 'TS:WeatherRandom'],
    [WeatherMode.Rain, 'TS:WeatherRain'],
    [WeatherMode.Storm, 'TS:WeatherStorm'],
    [WeatherMode.Fog, 'TS:WeatherFog'],
    [WeatherMode.Snow, 'TS:WeatherSnow'],
    [WeatherMode.Sand, 'TS:WeatherSand'],
    [WeatherMode.Gale, 'TS:WeatherGale'],
    [WeatherMode.Hail, 'TS:WeatherHail'],
    [WeatherMode.Blizzard, 'TS:WeatherBlizzard'],
    [WeatherMode.FreezingRain, 'TS:WeatherFreezingRain'],
    [WeatherMode.Heat, 'TS:WeatherHeat'],
    [WeatherMode.SunShower, 'TS:WeatherSunShower'],
    [WeatherMode.Tornado, 'TS:WeatherTornado'],
    [WeatherMode.Aurora, 'TS:WeatherAurora'],
    [WeatherMode.Off, 'TS:GfxQualityOff'],
];
