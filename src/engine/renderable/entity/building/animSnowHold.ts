import type { AnimProps } from "@/engine/AnimProps";
import { SnowHold } from "@/engine/gfx/material/snowCover";
import { AnimationType } from "./AnimationType";
/** Shown in place of the building while its doors are open. */
const WALLS: readonly AnimationType[] = [
    AnimationType.FACTORY_DEPLOYING, AnimationType.FACTORY_ROOF_DEPLOYING, AnimationType.FACTORY_UNDER_DOOR, AnimationType.FACTORY_UNDER_ROOF_DOOR,
];
/** What an animation on a building shows: only solid things throw a shadow, all others are smoke and lights. */
export function getAnimSnowHold(type: AnimationType, { start, end, shadow }: AnimProps): SnowHold {
    // A second picture shows the damaged building.
    if (end - start < 2 || WALLS.includes(type)) {
        return SnowHold.Roofs;
    }
    return shadow ? SnowHold.Machine : SnowHold.None;
}
