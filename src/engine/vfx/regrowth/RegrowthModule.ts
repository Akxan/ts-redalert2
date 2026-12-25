import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { YoungTrees } from "./YoungTrees";
/** Young trees on the whole map, and at one stump. */
const TREES: Record<QualityProfile["tier"], readonly [most: number, perStump: number]> = {
    [EffectsQuality.Minimal]: [0, 1],
    [EffectsQuality.Low]: [10, 1],
    [EffectsQuality.Medium]: [24, 1],
    [EffectsQuality.High]: [56, 2],
    [EffectsQuality.Ultra]: [80, 2],
};
/** What comes back where the war has gone on. The grass and all that grows in it belongs to the terrain, see `TurfMap`. */
export class RegrowthModule implements VfxModule {
    readonly name = "regrowth";
    trees!: YoungTrees;
    init(ctx: VfxContext): void {
        this.trees = new YoungTrees(ctx);
        this.onQualityChange(ctx.quality);
    }
    connect(world: VfxWorld): void {
        this.trees.connect(world);
    }
    update({ dt }: VfxFrame): void {
        this.trees.update(dt);
    }
    onQualityChange({ tier }: QualityProfile): void {
        this.trees.limit(...TREES[tier]);
    }
    dispose(): void {
        this.trees?.dispose();
    }
}
