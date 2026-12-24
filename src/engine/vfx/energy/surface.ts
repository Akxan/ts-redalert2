import { NEARER_PER_DEPTH } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
/** Water this deep, in world units, carries electricity. */
const CONDUCTING_DEPTH = 2;
/** Rivers and lakes of the map have no depth of their own. */
const LAKE_DEPTH = 100;
/** From this depth on nothing burns the ground below the water. */
export const COVERING_DEPTH = 4;
/** Above every bridge. */
const HIGH_UP = 1e5;
/**
 * Height of what is seen from above: the ground with its craters, the water in them, the deck of a bridge.
 * @param y Height of the thing that is there, it can be below a bridge
 */
export function getSurfaceY({ ground }: VfxContext, x: number, z: number, y: number = HIGH_UP): number {
    const floor = ground.floorY(x, z, y);
    return floor + ground.poolDepth(x, z, floor);
}
/** Pixels that a stroke in a crater has to come nearer, or the picture of the flat map covers it. */
export function getCraterNearer({ ground }: VfxContext, x: number, y: number, z: number): number {
    return ground.depthBelow(x, y, z) * NEARER_PER_DEPTH;
}
export function getWaterDepth({ ground }: VfxContext, x: number, z: number, y: number): number {
    return ground.isWater(x, z, y) ? LAKE_DEPTH : ground.poolDepth(x, z, y);
}
/** Whether electricity runs over the ground. */
export function isWet(ctx: VfxContext, x: number, z: number, y: number): boolean {
    return getWaterDepth(ctx, x, z, y) > CONDUCTING_DEPTH || (ctx.weather.wetness > 0.6 && !ctx.ground.hasRoof(x, z));
}
/** Seconds until the last strand leaves the ground. */
const BILLOW_SECONDS = 0.8;
/** Steam or smoke that rises around a place, most of it at once. */
export class Billow implements Act {
    private age = 0;
    private risen = 0;
    constructor(private place: Point, private strands: number, private reach: number, private colors: "steam" | "smoke") { }
    play({ ctx, kinds }: Stage, dt: number): boolean {
        this.age += dt;
        const { x, y, z } = this.place;
        const { particles, random, palette } = ctx;
        for (const due = this.strands * Math.sqrt(Math.min(1, this.age / BILLOW_SECONDS)); this.risen < due; this.risen++) {
            const angle = random.next() * Math.PI * 2;
            const distance = this.reach * Math.sqrt(random.next());
            const dx = Math.cos(angle) * distance;
            const dz = Math.sin(angle) * distance;
            particles.spawn(kinds.vapor, x + dx, y, z + dz, dx * 0.7, random.range(20, 110), dz * 0.7, 1, palette.row(this.colors));
        }
        return this.age < BILLOW_SECONDS;
    }
}
