import { TheaterType } from "@/engine/TheaterType";
import type { Range } from "./ranges";
import { WeatherKind } from "./WeatherKind";
import { WeatherMode } from "./WeatherMode";
/** What is in the air. All values from 0 to 1 unless noted. */
export interface Air {
    /** Share of the ground in the shadow of clouds. Above 1 no gap is left. */
    clouds: number;
    /** How dark it is below the clouds. */
    gloom: number;
    rain: number;
    snowfall: number;
    fog: number;
    sand: number;
    /** Falling ice. */
    hail: number;
    /** Rain that freezes where it falls. */
    freezing: number;
    /** Hot air above the ground. */
    heat: number;
    /** Bow of light in the rain. */
    rainbow: number;
    /** Northern lights. */
    aurora: number;
    /** A tornado crosses the map. */
    whirl: number;
    /** Flashes per minute. */
    lightning: number;
    /** World units per second. */
    wind: number;
    /** How much stronger the wind gets in a gust. */
    gusts: number;
}
const VACUUM: Air = { clouds: 0, gloom: 0, rain: 0, snowfall: 0, fog: 0, sand: 0, hail: 0, freezing: 0, heat: 0, rainbow: 0, aurora: 0, whirl: 0, lightning: 0, wind: 0, gusts: 0 };
const AIR: Record<WeatherKind, Partial<Record<keyof Air, Range>>> = {
    [WeatherKind.Clear]: { clouds: [0, 0.12], gloom: [0.22, 0.22], wind: [40, 110], gusts: [0.25, 0.25] },
    [WeatherKind.Cloudy]: { clouds: [0.24, 0.48], gloom: [0.24, 0.36], wind: [90, 210], gusts: [0.4, 0.5] },
    [WeatherKind.Rain]: { clouds: [1.05, 1.25], gloom: [0.3, 0.5], rain: [0.22, 0.75], wind: [80, 250], gusts: [0.3, 0.5] },
    [WeatherKind.Storm]: {
        clouds: [1.2, 1.4], gloom: [0.6, 0.76], rain: [0.75, 1], lightning: [5, 10], wind: [330, 620], gusts: [0.7, 0.9],
    },
    [WeatherKind.Fog]: { clouds: [1.05, 1.05], gloom: [0.04, 0.1], fog: [0.3, 0.8], wind: [25, 55], gusts: [0.15, 0.15] },
    [WeatherKind.Snow]: {
        clouds: [1.05, 1.15], gloom: [0.1, 0.22], snowfall: [0.18, 1], fog: [-0.14, 0.14], wind: [50, 420], gusts: [0.3, 0.85],
    },
    [WeatherKind.Sand]: { sand: [0.2, 1], wind: [170, 820], gusts: [0.35, 0.65] },
    [WeatherKind.Gale]: { clouds: [0.44, 0.74], gloom: [0.4, 0.58], wind: [520, 1050], gusts: [0.7, 1] },
    [WeatherKind.Hail]: { clouds: [1.1, 1.35], gloom: [0.45, 0.66], rain: [0.12, 0.3], hail: [0.3, 1], lightning: [0, 5], wind: [140, 420], gusts: [0.4, 0.8] },
    [WeatherKind.Blizzard]: { clouds: [1.15, 1.3], gloom: [0.42, 0.56], snowfall: [0.8, 1], fog: [0.05, 0.22], wind: [520, 980], gusts: [0.7, 1] },
    [WeatherKind.FreezingRain]: { clouds: [1.05, 1.2], gloom: [0.3, 0.44], rain: [0.2, 0.5], freezing: [0.4, 1], wind: [60, 200], gusts: [0.3, 0.45] },
    [WeatherKind.Heat]: { clouds: [0, 0.05], gloom: [0.2, 0.2], heat: [0.4, 1], wind: [15, 60], gusts: [0.2, 0.35] },
    [WeatherKind.SunShower]: { clouds: [0.3, 0.5], gloom: [0.2, 0.26], rain: [0.2, 0.45], rainbow: [0.5, 1], wind: [60, 170], gusts: [0.3, 0.4] },
    [WeatherKind.Tornado]: { clouds: [1.2, 1.4], gloom: [0.55, 0.7], rain: [0, 0.35], whirl: [0.5, 1], lightning: [2, 6], wind: [380, 720], gusts: [0.7, 0.95] },
    [WeatherKind.Aurora]: { clouds: [0, 0.08], gloom: [0.5, 0.62], aurora: [0.5, 1], wind: [30, 90], gusts: [0.2, 0.3] },
};
export function createAir(): Air {
    return { ...VACUUM };
}
/** There is no weather on the moon, whatever somebody picks. */
export function isAirless(theater: TheaterType): boolean {
    return theater === TheaterType.Lunar;
}
/** @param strength 0 to 1 */
export function describeAir(kind: WeatherKind, strength: number, theater: TheaterType): Air {
    const air = createAir();
    if (!isAirless(theater)) {
        for (const [key, [weakest, strongest]] of Object.entries(AIR[kind]) as [keyof Air, Range][]) {
            air[key] = Math.max(0, weakest + (strongest - weakest) * strength);
        }
    }
    return air;
}
/** Kinds of weather and how likely they are. */
type Outlook = readonly (readonly [kind: WeatherKind, weight: number])[];
const MILD: Outlook = [
    [WeatherKind.Clear, 3.6], [WeatherKind.Cloudy, 1.9], [WeatherKind.Rain, 2.6], [WeatherKind.Storm, 1.3], [WeatherKind.Fog, 0.5], [WeatherKind.Snow, 0.3],
    [WeatherKind.Gale, 1.1], [WeatherKind.Hail, 0.8], [WeatherKind.FreezingRain, 0.35], [WeatherKind.Heat, 0.7], [WeatherKind.SunShower, 0.9], [WeatherKind.Tornado, 0.45],
];
const COLD: Outlook = [[WeatherKind.Clear, 2.8], [WeatherKind.Cloudy, 1.6], [WeatherKind.Snow, 4.4], [WeatherKind.Fog, 0.4],
    [WeatherKind.Gale, 0.8], [WeatherKind.Blizzard, 1.6], [WeatherKind.FreezingRain, 0.9], [WeatherKind.Hail, 0.3], [WeatherKind.Aurora, 1.1]];
const HOT: Outlook = [[WeatherKind.Clear, 3], [WeatherKind.Sand, 4], [WeatherKind.Rain, 0.15],
    [WeatherKind.Heat, 2.4], [WeatherKind.Gale, 0.8], [WeatherKind.Tornado, 0.35], [WeatherKind.SunShower, 0.1]];
const AIRLESS: Outlook = [[WeatherKind.Clear, 1]];
function getClimate(theater: TheaterType): Outlook {
    switch (theater) {
        case TheaterType.Snow:
            return COLD;
        case TheaterType.Desert:
            return HOT;
        case TheaterType.Lunar:
            return AIRLESS;
        default:
            return MILD;
    }
}
/** What tends to follow what, as a factor. Hail and tornadoes fall out of a storm, the sun comes out after a shower, a blizzard ends in blown snow. */
const SEQUELS: Partial<Record<WeatherKind, Partial<Record<WeatherKind, number>>>> = {
    [WeatherKind.Clear]: {
        [WeatherKind.Cloudy]: 2, [WeatherKind.Storm]: 0.5, [WeatherKind.Heat]: 2, [WeatherKind.Aurora]: 2.5, [WeatherKind.Blizzard]: 0.4, [WeatherKind.FreezingRain]: 0.2,
        [WeatherKind.SunShower]: 0.6, [WeatherKind.Hail]: 0.1, [WeatherKind.Tornado]: 0,
    },
    [WeatherKind.Cloudy]: {
        [WeatherKind.Rain]: 1.8, [WeatherKind.Storm]: 1.6, [WeatherKind.Snow]: 1.5, [WeatherKind.Gale]: 1.5, [WeatherKind.Blizzard]: 1.5, [WeatherKind.FreezingRain]: 1.5,
        [WeatherKind.Hail]: 0.9, [WeatherKind.Heat]: 0.4, [WeatherKind.Tornado]: 0.3, [WeatherKind.Aurora]: 0.2,
    },
    [WeatherKind.Rain]: {
        [WeatherKind.SunShower]: 3, [WeatherKind.Storm]: 1.6, [WeatherKind.Clear]: 1.5, [WeatherKind.FreezingRain]: 0.5, [WeatherKind.Tornado]: 0.3, [WeatherKind.Snow]: 0.2,
        [WeatherKind.Heat]: 0,
    },
    [WeatherKind.Storm]: {
        [WeatherKind.Hail]: 5, [WeatherKind.Tornado]: 5, [WeatherKind.SunShower]: 3, [WeatherKind.Gale]: 2, [WeatherKind.Clear]: 1.5, [WeatherKind.Rain]: 1.3,
        [WeatherKind.Snow]: 0, [WeatherKind.Heat]: 0, [WeatherKind.FreezingRain]: 0,
    },
    [WeatherKind.Fog]: {
        [WeatherKind.Clear]: 1.6, [WeatherKind.SunShower]: 0.5, [WeatherKind.Gale]: 0.5, [WeatherKind.Storm]: 0.4, [WeatherKind.Hail]: 0, [WeatherKind.Tornado]: 0,
    },
    [WeatherKind.Snow]: {
        [WeatherKind.Blizzard]: 3, [WeatherKind.Aurora]: 1.5, [WeatherKind.FreezingRain]: 1.5, [WeatherKind.Rain]: 0.3, [WeatherKind.Hail]: 0.4,
        [WeatherKind.Storm]: 0, [WeatherKind.Heat]: 0, [WeatherKind.SunShower]: 0, [WeatherKind.Tornado]: 0,
    },
    [WeatherKind.Sand]: { [WeatherKind.Gale]: 1.5, [WeatherKind.Tornado]: 2 },
    [WeatherKind.Gale]: {
        [WeatherKind.Storm]: 2, [WeatherKind.Hail]: 2, [WeatherKind.Blizzard]: 2, [WeatherKind.Tornado]: 2, [WeatherKind.Snow]: 1.5, [WeatherKind.Aurora]: 0.3,
        [WeatherKind.Heat]: 0.2,
    },
    [WeatherKind.Hail]: {
        [WeatherKind.SunShower]: 5, [WeatherKind.Tornado]: 4, [WeatherKind.Rain]: 2, [WeatherKind.Heat]: 0, [WeatherKind.Snow]: 0.5, [WeatherKind.FreezingRain]: 0,
        [WeatherKind.Aurora]: 0,
    },
    [WeatherKind.Blizzard]: {
        [WeatherKind.Gale]: 5, [WeatherKind.Snow]: 1.5, [WeatherKind.Fog]: 0.3, [WeatherKind.FreezingRain]: 0.3, [WeatherKind.Hail]: 0,
    },
    [WeatherKind.FreezingRain]: {
        [WeatherKind.Fog]: 3, [WeatherKind.Cloudy]: 3, [WeatherKind.Rain]: 2, [WeatherKind.Snow]: 0.6, [WeatherKind.SunShower]: 0.5, [WeatherKind.Blizzard]: 0.5,
        [WeatherKind.Storm]: 0, [WeatherKind.Hail]: 0, [WeatherKind.Heat]: 0, [WeatherKind.Tornado]: 0,
    },
    [WeatherKind.Heat]: {
        [WeatherKind.Storm]: 5, [WeatherKind.Tornado]: 2, [WeatherKind.Clear]: 1.5, [WeatherKind.Rain]: 0.6, [WeatherKind.Fog]: 0, [WeatherKind.Snow]: 0,
        [WeatherKind.FreezingRain]: 0,
    },
    [WeatherKind.SunShower]: {
        [WeatherKind.Clear]: 6, [WeatherKind.Heat]: 2, [WeatherKind.Rain]: 0.3, [WeatherKind.Storm]: 0.3, [WeatherKind.Fog]: 0.5, [WeatherKind.Hail]: 0, [WeatherKind.Snow]: 0,
        [WeatherKind.FreezingRain]: 0, [WeatherKind.Tornado]: 0,
    },
    [WeatherKind.Tornado]: {
        [WeatherKind.SunShower]: 4, [WeatherKind.Rain]: 3, [WeatherKind.Storm]: 1.5, [WeatherKind.Clear]: 1.5, [WeatherKind.Heat]: 0, [WeatherKind.Snow]: 0,
        [WeatherKind.FreezingRain]: 0,
    },
    [WeatherKind.Aurora]: { [WeatherKind.Clear]: 3, [WeatherKind.Snow]: 1.5, [WeatherKind.Fog]: 1.5, [WeatherKind.Gale]: 0.5, [WeatherKind.Blizzard]: 0.5, [WeatherKind.Hail]: 0 },
};
/** These come out of other weather, no match begins in the middle of them. */
const SUDDEN = new Set([WeatherKind.Hail, WeatherKind.SunShower, WeatherKind.Tornado]);
/** Seen once in a match at most. */
const UNIQUE = new Set([WeatherKind.Tornado]);
/**
 * How likely each kind is after another one. The same never comes twice in a row, as long as there is a choice.
 * @param past The kinds of this match so far, the present one last
 */
export function getOutlook(theater: TheaterType, past: readonly WeatherKind[]): Outlook {
    const climate = getClimate(theater);
    if (climate.length === 1) {
        return climate;
    }
    const last = past[past.length - 1];
    return climate
        .filter(([kind]) => (last === undefined ? !SUDDEN.has(kind) : kind !== last && !(UNIQUE.has(kind) && past.includes(kind))))
        .map(([kind, weight]) => [kind, weight * (SEQUELS[last]?.[kind] ?? 1)] as const);
}
/** Seconds of match time a kind of weather lasts, without the change to the next one. */
/** Long enough for snow to gather and for puddles to fill. */
const PHASE: Range = [110, 300];
const OWN_PHASES: Partial<Record<WeatherKind, Range>> = {
    [WeatherKind.Hail]: [35, 75],
    [WeatherKind.SunShower]: [55, 120],
    [WeatherKind.Blizzard]: [70, 180],
    // As long as one lives.
    [WeatherKind.Tornado]: [150, 190],
};
export function getPhaseSeconds(kind: WeatherKind): Range {
    return OWN_PHASES[kind] ?? PHASE;
}
/** Snow outside the winter and rain in the desert stay light. */
export function getStrongest(theater: TheaterType, kind: WeatherKind): number {
    return kind === WeatherKind.Snow && theater !== TheaterType.Snow ? 0.35
        : kind === WeatherKind.Rain && theater === TheaterType.Desert ? 0.6 : 1;
}
/** The kind a setting asks for, undefined for random weather. */
export function getPinnedKind(mode: WeatherMode): WeatherKind | undefined {
    switch (mode) {
        case WeatherMode.Rain:
            return WeatherKind.Rain;
        case WeatherMode.Storm:
            return WeatherKind.Storm;
        case WeatherMode.Fog:
            return WeatherKind.Fog;
        case WeatherMode.Snow:
            return WeatherKind.Snow;
        case WeatherMode.Sand:
            return WeatherKind.Sand;
        case WeatherMode.Gale:
            return WeatherKind.Gale;
        case WeatherMode.Hail:
            return WeatherKind.Hail;
        case WeatherMode.Blizzard:
            return WeatherKind.Blizzard;
        case WeatherMode.FreezingRain:
            return WeatherKind.FreezingRain;
        case WeatherMode.Heat:
            return WeatherKind.Heat;
        case WeatherMode.SunShower:
            return WeatherKind.SunShower;
        case WeatherMode.Tornado:
            return WeatherKind.Tornado;
        case WeatherMode.Aurora:
            return WeatherKind.Aurora;
        default:
            return undefined;
    }
}
