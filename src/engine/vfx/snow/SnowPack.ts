import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { landCovers } from "../terrain/paint/LandCovers";
/** Seconds until fresh snow has settled and frozen together a little, and until snow is as wet as the ground says. */
const SETTLING_SECONDS = 150;
const CHANGE_SECONDS = 4;
/** How loose old snow is on a map where it never thaws, and where it does. */
const OLD_IN_WINTER = 0.88;
const OLD = 0.42;
/** Snow on roofs, trees and vehicles of a winter map, whatever the weather is. The models have it from `Cover`. */
const WINTER_SNOW = 0.6;
/** Share of the snow of a place that can lie there at all. */
const HOLDS: Record<Surface, number> = {
    [Surface.Soil]: 1, [Surface.Grass]: 1, [Surface.Hard]: 0.75, [Surface.Rock]: 0.6, [Surface.Sand]: 1, [Surface.Snow]: 1, [Surface.Water]: 0,
};
/** What the snow around is like right now: how much of it lies there, and whether the air can take it. */
export class SnowPack {
    /** 0..1, snow or hail where most of it lies on this map. */
    cover = 0;
    /** 0..1: 1 = fresh powder, 0 = wet or frozen, only crumbs of it come off. */
    powder = 0;
    /** 0..1, soaked: lumps of slush fly instead of powder. */
    wet = 0;
    /** What melts freezes again. */
    isCold = false;
    /** 0..1, how white everything is that has always stood there. */
    onThings = 0;
    /** 0..1, what has fallen during the match. */
    private fallen = 0;
    /** 0..1, how fresh it is. */
    private fresh = 0;
    constructor(private readonly ctx: VfxContext) { }
    update(dt: number): void {
        const { weather: { snow, snowfall, wetness, rain, ice, heat }, ground: { isSnowy } } = this.ctx;
        this.fallen = Math.max(snow, landCovers.uniforms.uCovers.value.x);
        this.onThings = Math.max(snow, isSnowy ? WINTER_SNOW : 0);
        this.cover = isSnowy ? 1 : this.fallen;
        this.isCold = isSnowy || snowfall > 0.02 || ice > 0.05;
        this.fresh = Math.min(1, Math.max(0, this.fresh + dt * (snowfall > 0.05 ? snowfall / 12 : -1 / SETTLING_SECONDS)));
        const wet = Math.min(1, Math.max(rain * 3, wetness * 1.1, heat)), old = isSnowy ? OLD_IN_WINTER : OLD;
        // Hailstones roll away, but nothing of them hangs in the air.
        const loose = (old + (1 - old) * this.fresh) * (1 - wet) * (1 - Math.min(1, ice * 1.15)) * (snow > 0.05 || isSnowy ? 1 : 0.1), take = Math.min(1, dt / CHANGE_SECONDS);
        this.wet += (wet - this.wet) * take;
        this.powder += (loose - this.powder) * take;
    }
    /** As if the weather had been like this for long. */
    settle(): void {
        this.fresh = this.ctx.weather.snowfall > 0.05 ? 1 : 0;
        this.update(CHANGE_SECONDS);
    }
    /** 0..1, how much there is at a place that can be moved. Nothing lies below a roof. */
    amountAt(x: number, z: number): number {
        const { ground } = this.ctx, tile = ground.indexAt(x, z);
        if (tile < 0) {
            return 0;
        }
        const surface = ground.surfaceOf(tile), amount = surface === Surface.Snow ? 1 : HOLDS[surface] * this.fallen;
        return amount && ground.hasRoof(x, z) ? 0 : amount;
    }
}
