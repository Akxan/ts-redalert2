import { DecalPool } from "../core/DecalPool";
import { BatchMode, SpriteBatch } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { ANGLES } from "./trafficSprites";
const CAPACITY = 640;
/** Lumps of mud that may leave a spot per second and at once. More would push out all other prints. */
const SPOTS_PER_SECOND = 12;
const SPOTS_AT_ONCE = 8;
/** Fallen snow, 0 to 1, below which the prints in it melt, and their share per second once it is gone. */
const THIN_SNOW = 0.6;
const MELTING = 0.3;
/** Above the changed ground, below the remains of the fight. */
const RENDER_ORDER = -0.6;
/**
 * Foot prints and what wet or bloody soles leave behind. They have a pool of their own:
 * a marching column would push everything else out of the common one.
 */
export class Prints {
    private batch: SpriteBatch;
    private pool: DecalPool;
    private spots = SPOTS_AT_ONCE;
    /** Places in the pool that hold a print in snow. */
    private inSnow = new Set<number>();
    constructor(private ctx: VfxContext) {
        this.batch = new SpriteBatch(CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER, { depthWrite: false });
        this.pool = new DecalPool(this.batch, ctx.light, ctx.ground);
        ctx.root.add(this.batch.mesh);
    }
    get count(): number {
        return this.pool.count;
    }
    setQuality({ maxDecals }: QualityProfile): void {
        this.pool.setLimit(Math.min(CAPACITY, maxDecals));
    }
    /**
     * @param sprite One variant per direction, one frame per stage of wear
     * @param wear 0 = a fresh print, 1 = hardly anything left
     */
    add(sprite: SpriteRef, palette: number, x: number, y: number, z: number, dirX: number, dirZ: number,
        seconds: number, coverage: number = 1, wear: number = 0): number {
        const { frames } = sprite;
        const image = getAngle(dirX, dirZ) * frames + Math.min(frames - 1, Math.floor(wear * frames));
        const index = this.pool.add({ sprite, image, palette, x, y: y + 1, z, seconds, coverage });
        this.inSnow.delete(index);
        return index;
    }
    /** A print that melts with the snow around it. */
    addInSnow(...print: Parameters<Prints["add"]>): void {
        this.inSnow.add(this.add(...print));
    }
    clear(): void {
        this.pool.setLimit(0);
        this.inSnow.clear();
        this.setQuality(this.ctx.quality);
    }
    /** The place where a lump fell down. `sprite` has one variant per direction, all of them look different. */
    addSpot(sprite: SpriteRef, palette: number, x: number, y: number, z: number, seconds: number): void {
        if (this.spots >= 1) {
            this.spots--;
            this.add(sprite, palette, x, y, z, this.ctx.random.spread(1), this.ctx.random.spread(1), seconds);
        }
    }
    update(dt: number): void {
        this.spots = Math.min(SPOTS_AT_ONCE, this.spots + dt * SPOTS_PER_SECOND);
        const { weather, ground } = this.ctx;
        this.pool.weather.snowfall = weather.snowfall;
        this.pool.weather.snow = ground.isSnowy ? 1 : weather.snow;
        if (!ground.isSnowy && weather.snow < THIN_SNOW) {
            this.melt(MELTING * (1 - weather.snow / THIN_SNOW) * dt);
        }
        this.pool.update(dt);
    }
    /** One print after the other. All at once would catch the eye. */
    private melt(share: number): void {
        for (const index of this.inSnow) {
            if (this.ctx.random.chance(share)) {
                this.pool.remove(index);
                this.inSnow.delete(index);
            }
        }
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
}
/**
 * Number of the direction of a picture.
 * @param count `ANGLES` if both ways along it look the same, otherwise twice as many
 */
export function getAngle(dirX: number, dirZ: number, count: number = ANGLES): number {
    return ((Math.round((Math.atan2(dirZ, dirX) / Math.PI) * ANGLES) % count) + count) % count;
}
