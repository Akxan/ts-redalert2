import { EventType } from "@/game/event/EventType";
import type { Figure } from "@/engine/view3d/model/Figure";
import { Ring, type GroundZero } from "../../core/GroundZeros";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { diesInFlames, isWood } from "../../fire/match/matchFires";
import { classifyDeath, DeathKind } from "./deathKind";
import { getPlace } from "./describe";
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
    /** One of the strongest explosions took it. In the hole nothing is left of it. */
    zero?: GroundZero;
    ring: Ring;
}
/** Tells how the trees of a match die. Fire and wrecks hear the same, so that every tree is shown by one of them. */
export class FelledTrees {
    /** In the ticks since the last frame. */
    private felled: { tree: MatchObject; attacker?: Attacker; isBurnt: boolean; figure?: Figure; zero?: GroundZero; ring: Ring }[] = [];
    /** Of them, without those that nobody sees fall. */
    private count = 0;
    private push: TreePush;
    constructor(world: VfxWorld, { signals, models, zeros }: VfxContext, private show: (felled: FelledTree) => void) {
        this.push = new TreePush(signals.blast);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: MatchObject; attackerInfo?: Attacker }) => {
            if (classifyDeath(target) !== DeathKind.Tree) {
                return;
            }
            const { x, z } = getPlace(target), zero = zeros.findFresh(x, z), ring = zero?.ringAt(x, z) ?? Ring.None;
            if (ring === Ring.Core || this.count++ < MAX_TREES) {
                this.felled.push({ tree: target, attacker: attackerInfo, isBurnt: diesInFlames(target, attackerInfo, world.game), figure: models.find(target), zero, ring });
            }
        });
    }
    /** Call it once per frame. The match reports an explosion after the trees it has felled, so the answer has to wait for the end of the tick. */
    update(): void {
        for (const { tree, attacker, isBurnt, figure, zero, ring } of this.felled) {
            const { x, z } = getPlace(tree), isHot = isBurnt || (isWood(tree) && (this.push.isStruck(tree) || ring >= Ring.Flat));
            this.show({ tree, attacker, figure, isHot, push: zero ? zero.pushAt(x, z, x + z) : this.push.find(tree, attacker), zero, ring });
        }
        this.felled.length = this.count = 0;
        this.push.clear();
    }
}
