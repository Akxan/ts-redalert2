import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { LEAF_BUDGETS, type LeafBudget } from "./leafBudget";
import { leafSwarm, type SwarmSky } from "./LeafSwarm";
import { Drifting } from "./Drifting";
import { Litter } from "./Litter";
import { isStirred, TornGrass } from "./TornGrass";
import { TreeLoss } from "./TreeLoss";
/** Steady wind that picks up the lightest things in its gusts, world units per second. */
const PICKING = 140;
/** Seconds between two looks at whether there are too many. */
const TRIM_SECONDS = 0.5;
const sky: SwarmSky = { windX: 0, windZ: 0, isWindy: false, isStirred: false, snowfall: 0, most: 0 };
/**
 * Leaves, needles, petals, blades of grass and twigs in the 3D view: what comes off the plants, where it flies and where it comes to rest.
 * The classic view has its own small pictures for that.
 */
export class FloraModule implements VfxModule {
    readonly name = "flora";
    trees!: TreeLoss;
    private litter!: Litter;
    private grass!: TornGrass;
    private drifting!: Drifting;
    private ctx!: VfxContext;
    private budget!: LeafBudget;
    private trimming = 0;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.budget = LEAF_BUDGETS[ctx.quality.tier];
        this.litter = new Litter(ctx);
        this.grass = new TornGrass(ctx);
        this.drifting = new Drifting(ctx);
        this.trees = new TreeLoss(ctx, (tree) => this.litter.lay(tree, this.budget.below), ({ home }) => leafSwarm.release(home));
        leafSwarm.onBlown = (home) => {
            const tree = this.trees.trees[home];
            if (tree) {
                tree.below = Math.max(0, tree.below - 1);
            }
        };
        ctx.signals.blast.on((blast) => {
            if (viewFrame.isSolid) {
                this.grass.blow(blast, this.budget);
            }
        });
    }
    update({ dt }: VfxFrame): void {
        const { ctx: { ground, view, wind, weather }, budget } = this;
        if (!viewFrame.isSolid) {
            if (leafSwarm.count) {
                this.clear();
            }
            return;
        }
        if (dt <= 0) {
            return;
        }
        this.trees.update(dt, budget);
        this.grass.update(dt, budget);
        this.drifting.update(dt, budget, this.trees.trees);
        this.trimming -= dt;
        if (this.trimming <= 0) {
            this.trimming = TRIM_SECONDS;
            leafSwarm.trim(budget.all);
        }
        if (leafSwarm.count) {
            sky.windX = wind.x;
            sky.windZ = wind.z;
            sky.isWindy = !!weather.whirl || Math.hypot(wind.x, wind.z) > PICKING;
            sky.isStirred = isStirred();
            sky.snowfall = weather.snowfall;
            sky.most = budget.flying;
            leafSwarm.update(dt, ground, view, sky);
        }
    }
    onQualityChange({ tier }: QualityProfile): void {
        this.budget = LEAF_BUDGETS[tier];
    }
    dispose(): void {
        this.clear();
        leafSwarm.onBlown = undefined;
    }
    private clear(): void {
        leafSwarm.clear();
        this.trees?.clear();
    }
}
