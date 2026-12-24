import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { INK } from "../core/VfxPalette";
import { BatchMode, SpriteBatch } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
/** Above units and buildings, below everything that flies. */
const RENDER_ORDER = 2.5;
const CAPACITY = 6000;
const ROOM: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0,
    [EffectsQuality.Minimal]: 0,
    [EffectsQuality.Low]: 400,
    [EffectsQuality.Medium]: 1600,
    [EffectsQuality.High]: 3600,
    [EffectsQuality.Ultra]: CAPACITY,
};
/** Everything that hits paint onto units and buildings, drawn anew in every frame because most of it moves. */
export class MarkLayer {
    private batch: SpriteBatch;
    private dot: SpriteRef;
    private white: number;
    constructor(private ctx: VfxContext) {
        this.batch = new SpriteBatch(CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER);
        this.dot = ctx.sprites.define("hits.dot", { width: 1, height: 1 }, (canvas) => canvas.set(0, 0, INK.snow[4]));
        this.white = ctx.palette.row("master");
        this.applyQuality(ctx.quality);
        ctx.root.add(this.batch.mesh);
    }
    applyQuality({ tier }: QualityProfile): void {
        this.batch.limit = ROOM[tier];
    }
    get count(): number {
        return this.batch.count;
    }
    begin(): void {
        this.batch.begin();
    }
    /** One pixel. `tint` is its colour as the sprite batches take it. */
    addDot(x: number, y: number, z: number, tint: number, nearer: number, size: number = 1): void {
        this.batch.add(this.dot, 0, this.white, x, y, z, size, 0, 1, tint, nearer);
    }
    add(sprite: SpriteRef, image: number, palette: number, x: number, y: number, z: number, tint: number, nearer: number,
        coverage: number = 1, flags: number = 0): void {
        this.batch.add(sprite, image, palette, x, y, z, 1, 0, coverage, tint, nearer, flags);
    }
    end(): void {
        this.batch.end();
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
}
/** The colour 0xRRGGBB under a light of the map, as a tint for something white. */
export function lightUp(color: number, light: number, brightness: number = 1): number {
    const red = ((color >> 16) & 255) * (light & 255) * brightness;
    const green = ((color >> 8) & 255) * ((light >> 8) & 255) * brightness;
    const blue = (color & 255) * ((light >> 16) & 255) * brightness;
    return limit(red) | (limit(green) << 8) | (limit(blue) << 16);
}
function limit(product: number): number {
    const value = product / 255;
    return value > 255 ? 255 : value | 0;
}
