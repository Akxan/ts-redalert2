import type { VfxContext } from "../core/VfxContext";
/** Snow on a thing of the 3D view, 0..1. */
export interface SnowCover {
    snow: number;
    /** How much it can carry. */
    most: number;
    /** @param share Of everything loose that falls off */
    shake(share: number): void;
}
/** What lies on units, buildings and new walls. The 3D view keeps it, everything else is as white as the land around it. */
export function coverOf(ctx: VfxContext, thing: object): SnowCover | undefined {
    return (ctx as VfxContext & { covers?: ReadonlyMap<object, SnowCover> }).covers?.get(thing);
}
