import type { VfxContext } from "../core/VfxContext";
import type { WeatherCover } from "../core/WeatherCover";
/** Snow on a thing of the 3D view, 0..1. Whatever the air takes or brings changes it. */
export interface SnowCover extends Pick<WeatherCover, "shake"> {
    snow: number;
    /** How much it can carry. */
    readonly most: number;
}
/** What lies on units, buildings and new walls. The 3D view keeps it, everything else is as white as the land around it. */
export function coverOf(ctx: VfxContext, thing: object): SnowCover | undefined {
    return ctx.covers?.get(thing) as (WeatherCover & SnowCover) | undefined;
}
