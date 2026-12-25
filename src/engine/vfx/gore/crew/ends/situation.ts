import type { VfxContext } from "../../../core/VfxContext";
import { Surface } from "../../../core/GroundModel";
import { getGloom } from "../../../life/gloom";
import type { Loss } from "../CrewReader";
import type { Course } from "./Wreck";
/** The part of a vehicle that was hit. */
export type HitSide = "front" | "rear" | "side" | "above" | "below";
/** What puts out burning clothes: the direction to it, how far it is, and how well it does. */
export interface Relief extends Course {
    readonly distance: number;
    readonly isWater: boolean;
}
/** What matters for the way in which people get out of a wreck, and for how far they come. */
export interface Situation {
    readonly side: HitSide;
    /** Snow, mud and rain around it, 0 to 1. */
    readonly snow: number;
    readonly mud: number;
    readonly rain: number;
    /** Roads, bridges and rock: nothing to roll in, and a body leaves a smear. */
    readonly isHard: boolean;
    /** 0 = day .. 1 = night. Flames are seen from far away then. */
    readonly gloom: number;
    readonly relief?: Relief;
    /** The player looks at it from so near that he sees what a hand does. */
    readonly isClose: boolean;
    /** In the light of a nuclear explosion. */
    readonly isNuclear: boolean;
    /** Things on which the turret or the crew might land are left out: it stands between walls. */
    readonly isNarrow: boolean;
}
const DIRECTIONS = 12;
const REACHES = [90, 170, 260, 360] as const;
/** World units of water that put out a fire, and of snow and mud, 0 to 1. */
const DEEP_POOL = 7;
const DEEP_SNOW = 0.45;
const DEEP_MUD = 0.5;
/** Share of the speed of a hit along the hull from which on it came from the front or from the rear. */
const ALONG = 0.62;
/** Pixels per world pixel from which on hands and faces can be told apart. */
const CLOSE = 1.4;
export function readSituation(ctx: VfxContext, loss: Loss, isNuclear: boolean): Situation {
    const { ground, terrain, weather, view } = ctx, { x, y, z, dirX, dirZ, headX, headZ, isFromAbove, isFromBelow } = loss;
    const along = dirX * headX + dirZ * headZ, surface = ground.surfaceAt(x, z, y);
    let walls = 0;
    for (let i = 0; i < 8; i++) {
        walls += ground.roofY(x + Math.cos(i * Math.PI / 4) * 200, z + Math.sin(i * Math.PI / 4) * 200) > y + 30 ? 1 : 0;
    }
    return {
        side: isFromBelow ? "below" : isFromAbove ? "above" : along > ALONG ? "rear" : along < -ALONG ? "front" : "side",
        // A burning wreck melts what is right below it.
        snow: average((aside, ahead) => terrain.snowAt(x + aside, z + ahead)), mud: average((aside, ahead) => terrain.mudAt(x + aside, z + ahead)),
        rain: weather.rain, isHard: surface === Surface.Hard || surface === Surface.Rock, gloom: getGloom(ctx, x, z), relief: findRelief(ctx, loss),
        isClose: view.zoom > CLOSE, isNuclear, isNarrow: walls > 3,
    };
}
function average(read: (aside: number, ahead: number) => number): number {
    return (read(130, 0) + read(-130, 0) + read(0, 130) + read(0, -130)) / 4;
}
/** The nearest water, snow or mud. */
function findRelief({ ground, terrain, random }: VfxContext, { x, y, z }: Loss): Relief | undefined {
    const start = random.next();
    for (const distance of REACHES) {
        for (let i = 0; i < DIRECTIONS; i++) {
            const angle = ((i + start) / DIRECTIONS) * Math.PI * 2, wayX = Math.cos(angle), wayZ = Math.sin(angle), toX = x + wayX * distance, toZ = z + wayZ * distance;
            const isWater = ground.isWater(toX, toZ, y) || ground.poolDepth(toX, toZ, y) > DEEP_POOL;
            if (ground.indexAt(toX, toZ) >= 0 && !ground.hasRoof(toX, toZ) && (isWater || terrain.snowAt(toX, toZ) > DEEP_SNOW || terrain.mudAt(toX, toZ) > DEEP_MUD)) {
                return { x: wayX, z: wayZ, distance, isWater };
            }
        }
    }
    return undefined;
}
