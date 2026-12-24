import { Surface } from "../core/GroundModel";
import type { Footing } from "./Footing";
import { FRESH_BLOOD } from "./splash/underfoot";
/** What a sole carries along and leaves on clean ground. The first one that is there shows. */
export enum Smear {
    Blood = 0,
    Mud = 1,
    Water = 2,
    Snow = 3
}
const KINDS = 4;
/** Share that is left after 100 world units. Mud sticks longest. */
const KEEP = [0.83, 0.88, 0.86, 0.8];
const TOO_LITTLE = 0.12;
const WASHED_OFF = 0.35;
const DRIPPING = 0.35;
/** What sticks to the two feet, tracks or rows of wheels of a unit. */
export class Soles {
    private loads = new Float32Array(KINDS * 2);
    /** Strength of the last smear, 0 to 1. */
    strength = 0;
    clean(): void {
        this.loads.fill(0);
    }
    /** Wet soles raise no dust. */
    isWet(side: number): boolean {
        return this.loads[side * KINDS + Smear.Water] > DRIPPING;
    }
    /** How much of the tread is full of mud or snow, 0 to 1. */
    get clogged(): number {
        const { loads } = this;
        return Math.min(1, 2 * Math.max(loads[Smear.Mud], loads[Smear.Snow], loads[KINDS + Smear.Mud], loads[KINDS + Smear.Snow]));
    }
    /** How much of a kind still sticks to a side, 0 to 1. */
    carries(kind: Smear, side: number): number {
        const load = this.loads[side * KINDS + kind];
        return load > TOO_LITTLE ? load : 0;
    }
    /** Leaves only this share of everything that sticks to a side. */
    shake(side: number, share: number): void {
        for (let kind = 0; kind < KINDS; kind++) {
            this.loads[side * KINDS + kind] *= share;
        }
    }
    /**
     * One contact of a sole with the ground.
     * @param side 0 or 1
     * @param spacing World units since the last contact of this side
     * @returns What the print is made of, undefined if it leaves nothing of the kind
     */
    touch(side: number, footing: Footing, spacing: number): Smear | undefined {
        const { loads } = this;
        const at = side * KINDS;
        const inWater = footing.puddle > 0 || footing.water;
        if (inWater || footing.slush) {
            loads[at + Smear.Water] = 1;
            loads[at + Smear.Snow] = 0;
            loads[at + Smear.Mud] *= WASHED_OFF;
            loads[at + Smear.Blood] *= WASHED_OFF;
        }
        if (footing.blood > FRESH_BLOOD) {
            loads[at + Smear.Blood] = 1;
            return undefined;
        }
        if (footing.muddy) {
            loads[at + Smear.Mud] = 1;
        }
        if (inWater) {
            return undefined;
        }
        if (footing.snow && !footing.slush) {
            loads[at + Smear.Snow] = 1;
        }
        for (let kind = 0; kind < KINDS; kind++) {
            const load = loads[at + kind];
            if (load > TOO_LITTLE) {
                loads[at + kind] = load * KEEP[kind] ** (spacing / 100);
                if (isVisible(kind, footing)) {
                    this.strength = load;
                    return kind;
                }
            }
        }
        return undefined;
    }
}
/** Mud shows on everything that is not brown itself, water only on dry ground. */
function isVisible(kind: Smear, footing: Footing): boolean {
    return kind === Smear.Blood || (kind === Smear.Mud ? !footing.muddy && footing.surface !== Surface.Soil
        : !footing.snow && (kind === Smear.Snow || footing.wet < 0.5));
}
