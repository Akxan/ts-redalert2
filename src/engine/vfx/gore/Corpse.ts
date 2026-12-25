import type { Doll } from "./doll/Doll";
import type { Look, Picture } from "./SoldierArt";
import type { Tipping } from "./tipping";
export enum Pose {
    Lying = 0,
    /** Tips over where it stood. */
    Falling = 1,
    Flying = 2,
    /** On a river or lake. */
    Floating = 3,
    Sinking = 4
}
export interface Corpse extends Tipping {
    readonly look: Look;
    picture: Picture;
    image: number;
    /** Palette row, differs from the one of the picture when it is charred. */
    palette: number;
    flags: number;
    pose: Pose;
    /** Seconds in this pose. */
    since: number;
    /** Seconds since the match does not draw this body any more. */
    age: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    turn: number;
    spin: number;
    /** What runs out of it when it hits the ground or water, 1 = all. */
    blood: number;
    /** Snow that has settled on it. 1 = only a mound is left, `MOST_SNOW` = not even that. */
    snow: number;
    /** Depth of the standing water around it. */
    water: number;
    /** Height at which it comes to rest: the ground, or the surface of the water. */
    bed: number;
    /** How far the snow that fills a crater reaches above it. */
    buried: number;
    /** Seconds until its surroundings are looked at again. */
    careIn: number;
    burnt: boolean;
    /** Flattened or molten, nothing that could still fly around. */
    flat: boolean;
    /** The match still shows somebody who falls or an earlier image of the body. */
    isHidden: boolean;
    /** Seconds until it is gone. */
    left: number;
    /** Whether the match still draws the same body above this one, which must not move then. Taken away afterwards. */
    isCovered?: () => boolean;
    /** His 3D figure. As long as there is one, no picture of him is drawn. */
    doll?: Doll;
    /** It falls, slides or floats by itself, or has done so until a moment ago. */
    isLimp?: boolean;
    /** Height at which it came to rest. */
    laid: number;
    /** Nothing is left that would still look like somebody. */
    isAsh?: boolean;
    /** His figure turns to bones as soon as it lies there. */
    isMelting?: boolean;
    /** Seconds that his figure floats on open water. */
    adrift?: number;
    /** Rise of the ground below him along x and z. */
    readonly slope: { x: number; y: number };
}
const SNOW_LEVELS = [0.25, 0.55, 0.85];
export const MOST_SNOW = 2;
export const FLOATING_DEPTH = 7;
export function getSnowStage({ snow }: Corpse): number {
    return SNOW_LEVELS.filter((level) => snow >= level).length;
}
