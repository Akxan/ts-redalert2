import { Ring } from "../../core/GroundZeros";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { MatchArt } from "../../wreck/art/ArtSource";
import { type FelledTree, FelledTrees } from "../../wreck/match/FelledTrees";
import type { MatchObject } from "../../wreck/match/matchTypes";
import type { Direction } from "../../wreck/match/TreePush";
import { TreePictures } from "../tree/TreePictures";
import type { TreeFires } from "../tree/TreeFires";
import { getFires } from "./matchFires";
import { StrikeFires } from "./StrikeFires";
/** World units per second from which the wind decides where a burnt tree falls. */
const PUSHING_WIND = 60;
/** Follows what the match does to its trees. */
export class TreeWatch {
    private pictures: TreePictures;
    private felled: FelledTrees;
    private strikes: StrikeFires;
    /** Every tree that burns in the match, with the number of the last look at it. */
    private readonly alight = new Map<MatchObject, number>();
    private looks = 0;
    constructor(private ctx: VfxContext, private world: VfxWorld, private trees: TreeFires) {
        this.pictures = new TreePictures(ctx, new MatchArt(world));
        this.felled = new FelledTrees(world, ctx, (felled) => this.fell(felled));
        this.strikes = new StrikeFires(ctx, world, trees);
    }
    update(dt: number): void {
        this.looks++;
        for (const { tree, steps, stepsLeft } of getFires(this.world.game)) {
            this.trees.burn(tree, 1 - stepsLeft / steps, this.pictures);
            this.alight.set(tree, this.looks);
        }
        for (const [tree, look] of this.alight) {
            if (look !== this.looks) {
                this.alight.delete(tree);
                if (!tree.isDestroyed) {
                    this.trees.douse(tree);
                }
            }
        }
        this.strikes.update(dt, this.pictures);
        this.felled.update();
    }
    private fell({ tree, attacker, isHot, push, figure, ring }: FelledTree): void {
        const isBurntThrough = isHot && !attacker;
        if (ring === Ring.Core) {
            this.trees.forget(tree);
            return;
        }
        this.trees.fell(tree, { ...(isBurntThrough ? this.blowOver() : push), isHot, isElsewhere: !isHot, figure, isBlasted: ring === Ring.Flat }, this.pictures);
    }
    /** Nothing pushes it but the wind. */
    private blowOver(): Direction {
        const { wind, random } = this.ctx;
        const isWindy = Math.hypot(wind.x, wind.z) > PUSHING_WIND;
        const turn = isWindy ? Math.atan2(wind.z, wind.x) + random.spread(0.7) : random.next() * Math.PI * 2;
        return { dirX: Math.cos(turn), dirZ: Math.sin(turn) };
    }
}
