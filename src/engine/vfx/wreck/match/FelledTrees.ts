import { EventType } from "@/game/event/EventType";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import { findHold } from "../../breach/findHold";
import { Ring, type GroundZero } from "../../core/GroundZeros";
import type { ModelPlaces, Wounds } from "../../core/ModelPlaces";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { diesInFlames, isWood } from "../../fire/match/matchFires";
import { classifyDeath, DeathKind } from "./deathKind";
import { isBoxes } from "./BrokenScenery";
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
    /** The ground below it breaks away: world units up to where it stands. */
    tornAt?: number;
    /** Traces of hits on it, and where the last one was. */
    wounds?: Wounds;
}
/** Tells how the trees of a match die. Fire and wrecks hear the same, so that every tree is shown by one of them. */
export class FelledTrees {
    /** In the ticks since the last frame. */
    private felled: { tree: MatchObject; attacker?: Attacker; isBurnt: boolean; figure?: Figure; wounds?: Wounds; zero?: GroundZero; ring: Ring; torn?: { y: number; push: Direction } }[] = [];
    /** Of them, without those that nobody sees fall. */
    private count = 0;
    private push: TreePush;
    private readonly models: ModelPlaces;
    constructor(world: VfxWorld, { signals, models, zeros, random }: VfxContext, private show: (felled: FelledTree) => void) {
        this.models = models;
        this.push = new TreePush(signals.blast);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: MatchObject; attackerInfo?: Attacker }) => {
            if (classifyDeath(target) !== DeathKind.Tree) {
                return;
            }
            const { x, z } = getPlace(target), zero = zeros.findFresh(x, z), ring = zero?.ringAt(x, z) ?? Ring.None;
            if (ring === Ring.Core || this.count++ < MAX_TREES) {
                this.felled.push({ tree: target, attacker: attackerInfo, isBurnt: diesInFlames(target, attackerInfo, world.game), figure: models.find(target), wounds: models.findWounds?.(target), zero, ring });
            }
        });
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => {
            for (const felled of this.felled) {
                const hold = findHold(event, getPlace(felled.tree));
                if (hold && hold.sunk > 0) {
                    // Over the edge, whatever the explosion wanted.
                    const angle = Math.atan2(hold.outZ, hold.outX) + random.spread(0.5);
                    felled.torn = { y: hold.y, push: { dirX: Math.cos(angle), dirZ: Math.sin(angle) } };
                }
            }
        });
    }
    /** Call it once per frame. The match reports an explosion after the trees it has felled, so the answer has to wait for the end of the tick. */
    update(): void {
        for (const { tree, attacker, isBurnt, figure, wounds, zero, ring, torn } of this.felled) {
            const { x, z } = getPlace(tree), isHot = isBurnt || (isWood(tree) && !isBoxes(tree) && (this.push.isStruck(tree) || ring >= Ring.Flat));
            const push = zero ? zero.pushAt(x, z, x + z) : torn?.push ?? this.push.find(tree, attacker);
            // The shot that felled it has been reported after its end.
            const struckAt = this.models.findWounds?.(tree)?.struckAt;
            this.show({ tree, attacker, figure, wounds: { marks: wounds?.marks ?? [], lost: [], struckAt }, isHot, push, zero, ring, tornAt: torn?.y });
        }
        this.felled.length = this.count = 0;
        this.push.clear();
    }
}
