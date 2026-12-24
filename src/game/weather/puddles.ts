/** Puddles on untouched ground cover at most this share of it. */
const PUDDLE_SHARE = 0.3;
/** Hollows of soaked ground take this much more. */
const SOAKED_MORE = 0.25;
/** The ground has to be this wet before water stands on it, and this soaked before it comes up from below. */
const STANDING = 0.35;
const SOAKED = 0.4;
/** Snow this thick swallows every puddle. */
const DEEP_SNOW = 0.6;
/** All from 0 to 1, see `GroundWeather` and `MudClimate`. */
export interface GroundWater {
    readonly wetness: number;
    readonly snow: number;
    readonly mud: number;
}
/** Level up to which hollows of untouched ground are full. On soaked ground they grow, and dry up long after the rain. */
export function getPuddleLevel({ wetness, snow, mud }: GroundWater): number {
    const standing = Math.max((wetness - STANDING) / (1 - STANDING), (mud - SOAKED) * 0.8, 0) * (1 + SOAKED_MORE * mud);
    return standing * Math.max(0, 1 - snow / DEEP_SNOW) * PUDDLE_SHARE;
}
/** The same in percent of ground that can take no more water. */
export function getPuddlePercent(ground: GroundWater): number {
    return Math.min(100, Math.round((100 * getPuddleLevel(ground)) / (PUDDLE_SHARE * (1 + SOAKED_MORE))));
}
