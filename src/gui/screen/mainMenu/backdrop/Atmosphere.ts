import { WeatherKind } from "@/engine/vfx/WeatherInfo";
import { AMBER, BLUE, EARTH, FIRE, INK, LINEAR, RED, SMOKE, SNOW, STEEL, type Rgb } from "./Palette";
export enum DayTime {
    Dawn = 0,
    Day = 1,
    Dusk = 2,
    Night = 3
}
/** Everything about the air that can change slowly: sky picture, light on the ground, haze and what falls. */
export interface Look {
    /** Colours from the top of the sky to the horizon with their position 0..1. */
    readonly sky: readonly (readonly [number, number])[];
    /** Cloud tones from the shaded belly to the lit rim. */
    readonly cloud: readonly [number, number, number, number];
    /** 0 no clouds .. 1 closed ceiling */
    readonly cover: number;
    readonly stars: boolean;
    readonly disc: "sun" | "moon" | "none";
    /** Light that reaches the ground, linear, 1 = noon. */
    readonly ambient: Rgb;
    /** Colour of the air between the viewer and things far away. */
    readonly haze: Rgb;
    /** How much of it covers far, middle and near things, 0..1. */
    readonly hazeAmount: readonly [number, number, number];
    /** 0..1, how much windows, lamps and fires stand out. */
    readonly darkness: number;
}
const scale = (color: number, factor: number): Rgb => {
    const [r, g, b] = LINEAR[color];
    return [r * factor, g * factor, b * factor];
};
/** Even a stormy night leaves enough light to make out shapes. */
const DARKEST: Rgb = [0.18, 0.182, 0.25];
type Stops = Look["sky"];
const clearSky: Record<DayTime, Look> = {
    [DayTime.Dawn]: {
        sky: [[0, BLUE + 1], [0.3, BLUE + 2], [0.55, SNOW], [0.74, SNOW + 1], [0.88, RED + 5], [1, AMBER + 4]],
        cloud: [SNOW, SNOW + 1, RED + 5, AMBER + 4],
        cover: 0.4,
        stars: false,
        disc: "sun",
        ambient: [0.52, 0.42, 0.42],
        haze: scale(SNOW, 0.95),
        hazeAmount: [0.64, 0.18, 0.02],
        darkness: 0.35,
    },
    [DayTime.Day]: {
        sky: [[0, BLUE + 2], [0.35, BLUE + 3], [0.75, BLUE + 4], [1, BLUE + 5]],
        cloud: [SNOW + 1, SNOW + 2, SNOW + 3, SNOW + 4],
        cover: 0.45,
        stars: false,
        disc: "sun",
        ambient: [0.95, 0.95, 0.9],
        haze: scale(SNOW + 1, 0.95),
        hazeAmount: [0.6, 0.12, 0],
        darkness: 0,
    },
    [DayTime.Dusk]: {
        sky: [[0, BLUE], [0.2, BLUE + 1], [0.4, INK + 4], [0.52, RED + 1], [0.66, RED + 2], [0.78, FIRE + 2], [0.88, FIRE + 3], [0.96, AMBER + 3], [1, AMBER + 4]],
        cloud: [RED + 1, RED + 2, FIRE + 2, AMBER + 3],
        cover: 0.45,
        stars: false,
        disc: "sun",
        ambient: [0.5, 0.3, 0.22],
        haze: scale(FIRE + 2, 0.75),
        hazeAmount: [0.48, 0.15, 0.02],
        darkness: 0.5,
    },
    [DayTime.Night]: {
        sky: [[0, INK], [0.2, INK + 1], [0.45, BLUE], [0.8, BLUE + 1], [1, BLUE + 2]],
        cloud: [INK + 1, BLUE, BLUE + 1, SNOW],
        cover: 0.35,
        stars: true,
        disc: "moon",
        ambient: [0.13, 0.17, 0.25],
        haze: scale(BLUE, 1),
        hazeAmount: [0.62, 0.3, 0.04],
        darkness: 1,
    },
};
interface Overcast {
    readonly sky: Record<DayTime, Stops>;
    readonly cloud: Record<DayTime, Look["cloud"]>;
    readonly cover: number;
    /** Multiplies the light of a clear sky at the same hour. */
    readonly light: Rgb;
    readonly haze: Record<DayTime, Rgb>;
    readonly hazeAmount: Look["hazeAmount"];
    readonly disc?: boolean;
}
const overcast: Partial<Record<WeatherKind, Overcast>> = {
    [WeatherKind.Rain]: {
        sky: {
            [DayTime.Dawn]: [[0, INK + 4], [0.4, STEEL], [0.75, SNOW], [1, SNOW + 1]],
            [DayTime.Day]: [[0, STEEL], [0.5, STEEL + 1], [1, STEEL + 2]],
            [DayTime.Dusk]: [[0, INK + 2], [0.35, INK + 4], [0.65, SMOKE + 3], [0.85, EARTH + 2], [1, AMBER + 1]],
            [DayTime.Night]: [[0, INK + 1], [0.3, INK + 2], [0.65, INK + 4], [1, STEEL]],
        },
        cloud: {
            [DayTime.Dawn]: [INK + 4, STEEL, SNOW, SNOW + 1],
            [DayTime.Day]: [INK + 4, STEEL, STEEL + 1, STEEL + 2],
            [DayTime.Dusk]: [INK + 2, INK + 4, SMOKE + 3, EARTH + 3],
            [DayTime.Night]: [INK + 1, INK + 3, INK + 4, STEEL],
        },
        cover: 0.85,
        light: [0.62, 0.7, 0.8],
        haze: {
            [DayTime.Dawn]: scale(SNOW, 0.8),
            [DayTime.Day]: scale(STEEL + 1, 0.9),
            [DayTime.Dusk]: scale(SMOKE + 3, 0.8),
            [DayTime.Night]: scale(STEEL, 0.7),
        },
        hazeAmount: [0.6, 0.24, 0.05],
    },
    [WeatherKind.Storm]: {
        sky: {
            [DayTime.Dawn]: [[0, INK + 2], [0.4, INK + 4], [0.8, STEEL], [1, SNOW]],
            [DayTime.Day]: [[0, INK + 3], [0.45, INK + 4], [0.8, STEEL], [1, STEEL + 1]],
            [DayTime.Dusk]: [[0, INK + 2], [0.35, RED], [0.6, RED + 1], [0.8, RED + 2], [0.92, FIRE + 2], [1, FIRE + 3]],
            [DayTime.Night]: [[0, INK + 1], [0.35, BLUE], [0.7, BLUE + 1], [1, BLUE + 2]],
        },
        cloud: {
            [DayTime.Dawn]: [INK + 2, INK + 3, INK + 4, STEEL],
            [DayTime.Day]: [INK + 2, INK + 3, INK + 4, STEEL],
            [DayTime.Dusk]: [INK + 1, INK + 3, RED + 1, RED + 2],
            [DayTime.Night]: [INK + 1, INK + 2, INK + 4, STEEL],
        },
        cover: 1,
        light: [0.45, 0.52, 0.66],
        haze: {
            [DayTime.Dawn]: scale(STEEL, 0.7),
            [DayTime.Day]: scale(STEEL, 0.8),
            [DayTime.Dusk]: scale(RED + 1, 1.3),
            [DayTime.Night]: scale(BLUE + 1, 0.7),
        },
        hazeAmount: [0.56, 0.24, 0.05],
    },
    [WeatherKind.Fog]: {
        sky: {
            [DayTime.Dawn]: [[0, SNOW], [0.5, SNOW + 1], [0.85, SMOKE + 6], [1, AMBER + 5]],
            [DayTime.Day]: [[0, SNOW + 1], [0.6, SNOW + 2], [1, SNOW + 2]],
            [DayTime.Dusk]: [[0, SMOKE + 3], [0.5, SMOKE + 4], [0.8, EARTH + 3], [1, EARTH + 4]],
            [DayTime.Night]: [[0, INK + 2], [0.5, INK + 3], [1, INK + 4]],
        },
        cloud: {
            [DayTime.Dawn]: [SNOW, SNOW + 1, SMOKE + 6, AMBER + 5],
            [DayTime.Day]: [SNOW + 1, SNOW + 2, SNOW + 2, SNOW + 3],
            [DayTime.Dusk]: [SMOKE + 3, SMOKE + 4, SMOKE + 5, EARTH + 4],
            [DayTime.Night]: [INK + 2, INK + 3, INK + 4, STEEL],
        },
        cover: 0.35,
        light: [0.8, 0.82, 0.85],
        haze: {
            [DayTime.Dawn]: scale(SMOKE + 6, 0.8),
            [DayTime.Day]: scale(SNOW + 2, 0.85),
            [DayTime.Dusk]: scale(SMOKE + 4, 1),
            [DayTime.Night]: scale(INK + 4, 1),
        },
        hazeAmount: [0.86, 0.52, 0.1],
        disc: true,
    },
    [WeatherKind.Snow]: {
        sky: {
            [DayTime.Dawn]: [[0, SNOW], [0.45, SNOW + 1], [0.8, SNOW + 2], [1, RED + 5]],
            [DayTime.Day]: [[0, SNOW], [0.5, SNOW + 1], [1, SNOW + 2]],
            [DayTime.Dusk]: [[0, BLUE + 1], [0.4, INK + 4], [0.7, SNOW], [0.92, RED + 5], [1, RED + 5]],
            [DayTime.Night]: [[0, INK + 1], [0.35, BLUE], [0.7, BLUE + 1], [1, SNOW]],
        },
        cloud: {
            [DayTime.Dawn]: [SNOW, SNOW + 1, SNOW + 2, SNOW + 3],
            [DayTime.Day]: [SNOW, SNOW + 1, SNOW + 2, SNOW + 3],
            [DayTime.Dusk]: [INK + 4, STEEL, SNOW, SNOW + 1],
            [DayTime.Night]: [INK + 1, BLUE, INK + 4, STEEL],
        },
        cover: 0.75,
        light: [0.82, 0.88, 1],
        haze: {
            [DayTime.Dawn]: scale(SNOW + 2, 0.8),
            [DayTime.Day]: scale(SNOW + 2, 0.85),
            [DayTime.Dusk]: scale(SNOW, 1),
            [DayTime.Night]: scale(INK + 4, 1.1),
        },
        hazeAmount: [0.64, 0.24, 0.05],
    },
    [WeatherKind.Sand]: {
        sky: {
            [DayTime.Dawn]: [[0, EARTH + 2], [0.4, EARTH + 3], [0.75, EARTH + 4], [1, EARTH + 5]],
            [DayTime.Day]: [[0, EARTH + 3], [0.45, EARTH + 4], [1, EARTH + 5]],
            [DayTime.Dusk]: [[0, EARTH], [0.3, EARTH + 1], [0.6, AMBER + 1], [0.85, FIRE + 3], [1, AMBER + 3]],
            [DayTime.Night]: [[0, INK + 1], [0.4, EARTH], [0.75, EARTH + 1], [1, EARTH + 2]],
        },
        cloud: {
            [DayTime.Dawn]: [EARTH + 2, EARTH + 3, EARTH + 4, EARTH + 5],
            [DayTime.Day]: [EARTH + 3, EARTH + 3, EARTH + 4, EARTH + 5],
            [DayTime.Dusk]: [EARTH, EARTH + 1, EARTH + 2, AMBER + 2],
            [DayTime.Night]: [INK + 1, EARTH, EARTH + 1, EARTH + 2],
        },
        cover: 0.8,
        light: [0.95, 0.78, 0.55],
        haze: {
            [DayTime.Dawn]: scale(EARTH + 4, 0.85),
            [DayTime.Day]: scale(EARTH + 4, 1),
            [DayTime.Dusk]: scale(EARTH + 3, 0.9),
            [DayTime.Night]: scale(EARTH + 1, 1.1),
        },
        hazeAmount: [0.78, 0.46, 0.1],
        disc: true,
    },
};
/** Kinds that share the sky of another one. */
const SAME_SKY: Partial<Record<WeatherKind, WeatherKind>> = {
    [WeatherKind.Hail]: WeatherKind.Storm,
    [WeatherKind.Tornado]: WeatherKind.Storm,
    [WeatherKind.Blizzard]: WeatherKind.Snow,
    [WeatherKind.FreezingRain]: WeatherKind.Rain,
};
/** Clouds in front of a sky that stays open. */
const CLOUDINESS: Partial<Record<WeatherKind, number>> = {
    [WeatherKind.Cloudy]: 0.7,
    [WeatherKind.Gale]: 0.68,
    [WeatherKind.SunShower]: 0.6,
    [WeatherKind.Heat]: 0.2,
    [WeatherKind.Aurora]: 0.12,
};
/** Northern lights need the night, heat and a sun shower need the sun. */
export function getHour(weather: WeatherKind, time: DayTime): DayTime {
    if (weather === WeatherKind.Aurora) {
        return DayTime.Night;
    }
    return time === DayTime.Night && (weather === WeatherKind.Heat || weather === WeatherKind.SunShower) ? DayTime.Dusk : time;
}
export function getLook(weather: WeatherKind, time: DayTime): Look {
    const clear = clearSky[getHour(weather, time)];
    const closed = overcast[SAME_SKY[weather] ?? weather];
    if (!closed) {
        return { ...clear, cover: CLOUDINESS[weather] ?? clear.cover, stars: clear.stars && weather !== WeatherKind.Cloudy && weather !== WeatherKind.Gale };
    }
    return {
        sky: closed.sky[time],
        cloud: closed.cloud[time],
        cover: closed.cover,
        stars: false,
        disc: closed.disc ? clear.disc : "none",
        ambient: [
            Math.max(DARKEST[0], clear.ambient[0] * closed.light[0]),
            Math.max(DARKEST[1], clear.ambient[1] * closed.light[1]),
            Math.max(DARKEST[2], clear.ambient[2] * closed.light[2]),
        ],
        haze: closed.haze[time],
        hazeAmount: closed.hazeAmount,
        darkness: Math.min(1, clear.darkness + 0.25),
    };
}
