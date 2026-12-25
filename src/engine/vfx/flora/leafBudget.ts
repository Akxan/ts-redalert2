import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
/** Leaves, blades and twigs that a device has room for. */
export interface LeafBudget {
    /** In the air at once. */
    readonly flying: number;
    /** With those that lie on the ground. */
    readonly all: number;
    /** Lying below a tree of middle size from the beginning. */
    readonly below: number;
}
export const LEAF_BUDGETS: Readonly<Record<QualityTier, LeafBudget>> = {
    [EffectsQuality.Minimal]: { flying: 60, all: 120, below: 2 },
    [EffectsQuality.Low]: { flying: 150, all: 420, below: 5 },
    [EffectsQuality.Medium]: { flying: 420, all: 1400, below: 10 },
    [EffectsQuality.High]: { flying: 900, all: 3200, below: 17 },
    [EffectsQuality.Ultra]: { flying: 1800, all: 6000, below: 26 },
};
