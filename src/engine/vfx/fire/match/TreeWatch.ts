import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { MatchArt } from "../../wreck/art/ArtSource";
import { type FelledTree, FelledTrees } from "../../wreck/match/FelledTrees";
import type { Direction } from "../../wreck/match/TreePush";
import { TreePictures } from "../tree/TreePictures";
import type { TreeFires } from "../tree/TreeFires";
import { getFires } from "./matchFires";
/** World units per second from which the wind decides where a burnt tree falls. */
const PUSHING_WIND = 60;
/** Follows what the match does to its trees. */
export class TreeWatch {
    private pictures: TreePictures;
    private felled: FelledTrees;
    constructor(private ctx: VfxContext, private world: VfxWorld, private trees: TreeFires) {
        this.pictures = new TreePictures(ctx, new MatchArt(world));
        this.felled = new FelledTrees(world, ctx, (felled) => this.fell(felled));
    }
    update(): void {
        for (const { tree, steps, stepsLeft } of getFires(this.world.game)) {
            this.trees.burn(tree, 1 - stepsLeft / steps, this.pictures);
        }
        this.felled.update();
    }
    private fell({ tree, attacker, isHot, push, figure }: FelledTree): void {
        const isBurntThrough = isHot && !attacker;
        this.trees.fell(tree, { ...(isBurntThrough ? this.blowOver() : push), isHot, isElsewhere: !isHot, figure }, this.pictures);
    }
    /** Nothing pushes it but the wind. */
    private blowOver(): Direction {
        const { wind, random } = this.ctx;
        const isWindy = Math.hypot(wind.x, wind.z) > PUSHING_WIND;
        const turn = isWindy ? Math.atan2(wind.z, wind.x) + random.spread(0.7) : random.next() * Math.PI * 2;
        return { dirX: Math.cos(turn), dirZ: Math.sin(turn) };
    }
}
