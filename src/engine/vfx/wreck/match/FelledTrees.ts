import { EventType } from "@/game/event/EventType";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { ModelPlaces, Wounds } from "../../core/ModelPlaces";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { diesInFlames, isWood } from "../../fire/match/matchFires";
import { classifyDeath, DeathKind } from "./deathKind";
import type { Attacker, MatchObject } from "./matchTypes";
import { type Direction, TreePush } from "./TreePush";
/** Trees that can fall in one frame. */
const MAX_TREES = 24;
export interface FelledTree {
    tree: MatchObject;
    /** Undefined for one that has burnt down. */
    attacker?: Attacker;
    /** The fire module shows its end. That of all others belongs to the wrecks. */
    isHot: boolean;
    /** Which way it falls. */
    push: Direction;
    /** The model that stood there in the 3D view. */
    figure?: Figure;
    /** Traces of hits on it, and where the last one was. */
    wounds?: Wounds;
}
/** Tells how the trees of a match die. Fire and wrecks hear the same, so that every tree is shown by one of them. */
export class FelledTrees {
    /** In the ticks since the last frame. */
    private felled: { tree: MatchObject; attacker?: Attacker; isBurnt: boolean; figure?: Figure; wounds?: Wounds }[] = [];
    private push: TreePush;
    private readonly models: ModelPlaces;
    constructor(world: VfxWorld, { signals, models }: VfxContext, private show: (felled: FelledTree) => void) {
        this.models = models;
        this.push = new TreePush(signals.blast);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: MatchObject; attackerInfo?: Attacker }) => {
            if (this.felled.length < MAX_TREES && classifyDeath(target) === DeathKind.Tree) {
                this.felled.push({ tree: target, attacker: attackerInfo, isBurnt: diesInFlames(target, attackerInfo, world.game), figure: models.find(target), wounds: models.findWounds?.(target) });
            }
        });
    }
    /** Call it once per frame. The match reports an explosion after the trees it has felled, so the answer has to wait for the end of the tick. */
    update(): void {
        for (const { tree, attacker, isBurnt, figure, wounds } of this.felled) {
            // The shot that felled it has been reported after its end.
            const struckAt = this.models.findWounds?.(tree)?.struckAt;
            this.show({ tree, attacker, figure, wounds: { marks: wounds?.marks ?? [], lost: [], struckAt }, isHot: isBurnt || (isWood(tree) && this.push.isStruck(tree)), push: this.push.find(tree, attacker) });
        }
        this.felled.length = 0;
        this.push.clear();
    }
}
