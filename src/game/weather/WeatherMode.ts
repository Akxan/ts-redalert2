/** What a player asks of the sky. Random keeps changing during a match; the rest pin one kind of weather. */
export enum WeatherMode {
    Random = 0,
    Off = 1,
    Rain = 2,
    Storm = 3,
    Fog = 4,
    Snow = 5,
    Sand = 6,
    Gale = 7,
    Hail = 8,
    Blizzard = 9,
    FreezingRain = 10,
    Heat = 11,
    SunShower = 12,
    Tornado = 13,
    Aurora = 14
}
/** Whether a number from outside, like an order or a recording, is one of them. */
export function isWeatherMode(value: unknown): value is WeatherMode {
    return typeof value === 'number' && WeatherMode[value] !== undefined;
}
