import type { Signal } from "../../core/Signal";
import type { Blast } from "../../core/VfxSignals";
import { getPlace } from "./describe";
import type { Attacker, MatchObject } from "./matchTypes";
/** Unit vector along the ground. */
export interface Direction {
    dirX: number;
    dirZ: number;
}
const MAX_BLASTS = 16;
/** World units within which an explosion of power 1 fells a tree. */
const REACH = 420;
/** An explosion as close as this hit the trunk itself. */
const HIT = 70;
/** World units within which a bolt of lightning kills trees, a little more than two cells. */
const BOLT = 600;
/**
 * Which way a tree falls: away from the explosion that killed it, or from whoever shot at it.
 * Ask when the tick is over, it needs all explosions.
 */
export class TreePush {
    private blasts: Blast[] = [];
    constructor(blast: Signal<Blast>) {
        blast.on((blast) => {
            if (this.blasts.length < MAX_BLASTS) {
                this.blasts.push({ ...blast });
            }
        });
    }
    find(tree: MatchObject, attacker: Attacker | undefined): Direction {
        const { x, z } = getPlace(tree);
        let strongest = 0;
        let source: { x: number; z: number } | undefined = attacker?.obj?.position.worldPosition;
        for (const blast of this.blasts) {
            const distance = Math.hypot(x - blast.x, z - blast.z);
            const strength = blast.power / Math.max(HIT, distance);
            if (distance > HIT && distance < REACH * Math.sqrt(Math.max(1, blast.power)) && strength > strongest) {
                strongest = strength;
                source = blast;
            }
        }
        const dx = source ? x - source.x : 0;
        const dz = source ? z - source.z : 0;
        const distance = Math.hypot(dx, dz);
        if (distance > 1) {
            return { dirX: dx / distance, dirZ: dz / distance };
        }
        // Everyone who asks for the same tree gets the same answer.
        const turn = x * 0.0137 + z * 0.0211;
        return { dirX: Math.cos(turn), dirZ: Math.sin(turn) };
    }
    /** Lightning did it. The match reports no weapon for that. */
    isStruck(tree: MatchObject): boolean {
        const { x, z } = getPlace(tree);
        return this.blasts.some((blast) => blast.kind === "electric" && Math.hypot(x - blast.x, z - blast.z) < BOLT);
    }
    /** Forgets the explosions of this moment. */
    clear(): void {
        this.blasts.length = 0;
    }
}
